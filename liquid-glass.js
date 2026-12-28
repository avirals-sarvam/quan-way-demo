/* Quan Way - Liquid Glass engine.
   Vanilla port of the 21st.dev LiquidGlass component: SVG feDisplacementMap
   refraction, squircle clip-path, canvas field/overlay maps, spring
   interaction, pointer glow, tone tables, dispersion, capsule slicing, and a
   shared SVG filter host.

   CSP-safe: builds SVG nodes with createElementNS, uses CSSOM styles, no HTML
   string injection, no inline style attributes, no external resources. Every
   surface degrades to the existing CSS glass when refraction is unavailable. */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var XLINK_NS = "http://www.w3.org/1999/xlink";
  var SMOOTHING = 0.8125;
  var COS_SPREAD = Math.cos(1.08);
  var COS_DIFFUSE = Math.cos(1.08 * 0.65);
  var COS_SIDE = Math.cos(0.98);
  var HOVER_QUERY = "(hover: hover) and (pointer: fine)";

  var rafFn = (typeof window !== "undefined" && window.requestAnimationFrame)
    ? window.requestAnimationFrame.bind(window)
    : function (cb) { return setTimeout(function () { cb(Date.now()); }, 16); };
  var cafFn = (typeof window !== "undefined" && window.cancelAnimationFrame)
    ? window.cancelAnimationFrame.bind(window)
    : clearTimeout;

  var MATERIALS = {
    clear: {
      light: { shadowLift: 0.18, highlightRolloff: 0 },
      dark: { shadowLift: 0.15, highlightRolloff: 0.2 }
    },
    regular: {
      blur: 4.5,
      light: { fillSigma: 15, fillOpacity: 0.34, tone: [0.36, 0.67, -0.1113, 1.1031] },
      dark: { fillSigma: 14, fillOpacity: 0.65, tone: [0.105, 0.83, -0.2091, 1.0648] }
    }
  };

  var springs = {
    press: { duration: 0.24, bounce: 0.2 },
    release: { duration: 0.5, bounce: 0.42 },
    glow: { duration: 0.42, bounce: 0 },
    track: { duration: 0.18, bounce: 0 },
    layout: { duration: 0.4, bounce: 0.16 }
  };

  function sat(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }

  function rad(d) {
    return (d * Math.PI) / 180;
  }

  function safeMatchMedia(query) {
    try {
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
      return window.matchMedia(query);
    } catch (err) {
      return null;
    }
  }

  function safeSupports(property, value) {
    try {
      return typeof CSS !== "undefined" &&
        typeof CSS.supports === "function" &&
        CSS.supports(property, value);
    } catch (err) {
      return false;
    }
  }

  var supportsBackdrop = safeSupports("backdrop-filter", "blur(1px)") ||
    safeSupports("-webkit-backdrop-filter", "blur(1px)");
  var supportsRefract = safeSupports("backdrop-filter", "url(#liquid-lens)") ||
    safeSupports("-webkit-backdrop-filter", "url(#liquid-lens)");
  var reducedMotionQuery = safeMatchMedia("(prefers-reduced-motion: reduce)");
  var reducedTransparencyQuery = safeMatchMedia("(prefers-reduced-transparency: reduce)");
  var forcedColorsQuery = safeMatchMedia("(forced-colors: active)");

  function glassOn() {
    if (!supportsBackdrop) return false;
    if (typeof document === "undefined") return false;
    if (document.documentElement.dataset.glass === "off") return false;
    if (reducedTransparencyQuery && reducedTransparencyQuery.matches) return false;
    if (forcedColorsQuery && forcedColorsQuery.matches) return false;
    return true;
  }

  /* ------------------------------------------------------------------------
     Environment detection
     ------------------------------------------------------------------------ */

  var detectedEngine = null;

  function detectEngine() {
    if (detectedEngine) return detectedEngine;
    if (typeof navigator === "undefined") return "webkit";
    var ua = navigator.userAgent || "";
    if (/Firefox\//.test(ua)) {
      detectedEngine = "gecko";
      return detectedEngine;
    }
    var brands = navigator.userAgentData && navigator.userAgentData.brands;
    if (brands && brands.length) {
      var chromium = false;
      for (var i = 0; i < brands.length; i++) {
        if (/Chromium|Google Chrome|Microsoft Edge/i.test(brands[i].brand || "")) {
          chromium = true;
          break;
        }
      }
      detectedEngine = chromium ? "chromium" : "webkit";
      return detectedEngine;
    }
    var isChromium = /(Chrome|Chromium|Edg|SamsungBrowser)\/\d+/.test(ua) && !/Firefox\//.test(ua);
    detectedEngine = isChromium ? "chromium" : "webkit";
    return detectedEngine;
  }

  var detectedMode = null;

  function detectMode() {
    if (detectedMode) return detectedMode;
    detectedMode = detectEngine() === "chromium" && supportsRefract ? "refract" : "frost";
    return detectedMode;
  }

  /* ------------------------------------------------------------------------
     Springs
     ------------------------------------------------------------------------ */

  function Spring(value, options) {
    this.value = value;
    this.velocity = 0;
    this.target = value;
    this.stiffness = 0;
    this.damping = 0;
    this.configure(options);
  }

  Spring.prototype.configure = function (options) {
    var omega = (2 * Math.PI) / options.duration;
    this.stiffness = omega * omega;
    this.damping = options.bounce >= 0
      ? (4 * Math.PI * (1 - options.bounce)) / options.duration
      : (4 * Math.PI) / (options.duration * (1 + options.bounce));
    return this;
  };

  Spring.prototype.jump = function (value) {
    this.value = this.target = value;
    this.velocity = 0;
    return this;
  };

  Spring.prototype.isSettled = function () {
    return this.value === this.target && this.velocity === 0;
  };

  Spring.prototype.step = function (dt) {
    if (this.isSettled() || !(dt > 0)) return this;
    var omega = Math.sqrt(this.stiffness);
    var zeta = this.damping / (2 * omega);
    var x0 = this.value - this.target;
    var v0 = this.velocity;
    var x;
    var v;
    if (zeta < 1) {
      var wd = omega * Math.sqrt(1 - zeta * zeta);
      var decay = Math.exp(-zeta * omega * dt);
      var a = x0;
      var b = (v0 + zeta * omega * x0) / wd;
      var cos = Math.cos(wd * dt);
      var sin = Math.sin(wd * dt);
      x = decay * (a * cos + b * sin);
      v = decay * ((b * wd - zeta * omega * a) * cos - (a * wd + zeta * omega * b) * sin);
    } else if (zeta === 1) {
      var decay2 = Math.exp(-omega * dt);
      var b2 = v0 + omega * x0;
      x = decay2 * (x0 + b2 * dt);
      v = decay2 * (b2 - omega * (x0 + b2 * dt));
    } else {
      var root = omega * Math.sqrt(zeta * zeta - 1);
      var r1 = -zeta * omega + root;
      var r2 = -zeta * omega - root;
      var c2 = (v0 - r1 * x0) / (r2 - r1);
      var c1 = x0 - c2;
      var e1 = Math.exp(r1 * dt);
      var e2 = Math.exp(r2 * dt);
      x = c1 * e1 + c2 * e2;
      v = c1 * r1 * e1 + c2 * r2 * e2;
    }
    var scale = Math.max(1, Math.abs(this.target), Math.abs(x0));
    if (Math.abs(x) < 1e-4 * scale && Math.abs(v) < 1e-3 * scale) {
      this.value = this.target;
      this.velocity = 0;
    } else {
      this.value = this.target + x;
      this.velocity = v;
    }
    return this;
  };

  function rubberBand(offset, limit, coefficient) {
    if (limit <= 0) return 0;
    var c = coefficient === undefined ? 0.55 : coefficient;
    var magnitude = Math.abs(offset);
    return Math.sign(offset) * limit * (1 - 1 / ((magnitude * c) / limit + 1));
  }

  function resolveMotion(motion) {
    if (motion === "none" || motion === "reduced") return motion;
    if (typeof matchMedia !== "function") return "full";
    if (!reducedMotionQuery) reducedMotionQuery = matchMedia("(prefers-reduced-motion: reduce)");
    return reducedMotionQuery.matches ? "reduced" : "full";
  }

  /* ------------------------------------------------------------------------
     Material presets and tone tables
     ------------------------------------------------------------------------ */

  var toneTableCache = new Map();

  function toneTable(material, appearance, nested) {
    var key = material + "|" + appearance + "|" + (nested ? "n" : "");
    var cached = toneTableCache.get(key);
    if (cached) return cached;
    var dark = appearance === "dark";
    var values = [];
    var n;
    var v;
    if (material === "regular") {
      var spec = dark ? MATERIALS.regular.dark : MATERIALS.regular.light;
      var toneWeight = dark ? 0.9 : 0.8;
      for (n = 0; n < 33; n++) {
        v = n / 32;
        values.push(toneWeight * (spec.tone[0] + spec.tone[1] * v + spec.tone[2] * v * v) + (1 - toneWeight) * v);
      }
    } else {
      var clearSpec = dark ? MATERIALS.clear.dark : MATERIALS.clear.light;
      for (n = 0; n < 33; n++) {
        v = n / 32;
        var tone = v + clearSpec.shadowLift * Math.pow(1 - v, 3) - clearSpec.highlightRolloff * Math.pow(v, 3);
        var tinted = dark ? 0.38 * v + 0.2 : 0.78 * v + 0.26;
        var tintWeight = dark ? 0.14 : 0.06;
        var layerLight = dark && nested ? 0.08 * (1 - v) : 0;
        values.push(Math.max(0, Math.min(1, (1 - tintWeight) * tone + tintWeight * tinted + layerLight)));
      }
    }
    var table = values.map(function (val) { return val.toFixed(5); }).join(" ");
    toneTableCache.set(key, table);
    return table;
  }

  function tintChannels(tint) {
    if (!tint || !/^#[\da-f]{6}$/i.test(tint)) return undefined;
    return [
      parseInt(tint.slice(1, 3), 16) / 255,
      parseInt(tint.slice(3, 5), 16) / 255,
      parseInt(tint.slice(5, 7), 16) / 255
    ];
  }

  /* ------------------------------------------------------------------------
     Lisse squircle outline
     ------------------------------------------------------------------------ */

  function cornerParams(radius, budget) {
    var e = radius;
    var p = (1 + SMOOTHING) * e;
    var o = 90 * (1 - SMOOTHING);
    var i = Math.sin(rad(o / 2)) * e * Math.SQRT2;
    var g = e * Math.tan(rad((90 - o) / 4));
    var c = g * Math.cos(rad(45 * SMOOTHING));
    var d = c * Math.tan(rad(45 * SMOOTHING));
    var u = (p - i - c - d) / 3;
    var a = 2 * u;
    if (p > budget) {
      var rem = budget - d - i - c;
      var m = rem / 6;
      var l = rem - m;
      u = Math.min(u, l);
      a = rem - u;
      p = budget;
    }
    return { a: a, b: u, c: c, d: d, p: p, i: i, radius: e };
  }

  function bezier(out, x0, y0, x1, y1, x2, y2, x3, y3, steps) {
    for (var s = 1; s <= steps; s++) {
      var t = s / steps;
      var w = 1 - t;
      out.push(
        x0 * w * w * w + 3 * w * w * t * x1 + 3 * w * t * t * x2 + t * t * t * x3,
        y0 * w * w * w + 3 * w * w * t * y1 + 3 * w * t * t * y2 + t * t * t * y3
      );
    }
  }

  var outlineCache = new Map();

  function squircleOutline(w, h, radius) {
    var key = w + "|" + h + "|" + radius;
    var cached = outlineCache.get(key);
    if (cached) return cached;
    var hw = w / 2;
    var hh = h / 2;
    var budget = Math.min(hw, hh);
    var r = Math.min(radius, budget);
    if (r < 0.5) {
      var sharp = {
        corners: [new Float64Array(0), new Float64Array(0), new Float64Array(0), new Float64Array(0)],
        extent: 0,
        polygon: "polygon(0px 0px, " + w + "px 0px, " + w + "px " + h + "px, 0px " + h + "px)",
        width: w,
        height: h,
        radius: 0
      };
      outlineCache.set(key, sharp);
      return sharp;
    }
    var cp = cornerParams(r, budget);
    var a = cp.a;
    var b = cp.b;
    var c = cp.c;
    var d = cp.d;
    var p = cp.p;
    var i = cp.i;
    var pts = [];
    var x0 = hw - p;
    var y0 = -hh;
    bezier(pts, x0, y0, x0 + a, y0, x0 + a + b, y0, x0 + a + b + c, y0 + d, 24);
    var ax = x0 + a + b + c;
    var ay = y0 + d;
    var chord = i * Math.SQRT2;
    var dx = i;
    var dy = i;
    var offset = Math.sqrt(Math.max(0, r * r - (chord * chord) / 4));
    var cx = ax + dx / 2 - (dy / chord) * offset;
    var cy = ay + dy / 2 + (dx / chord) * offset;
    var angle = Math.atan2(ay - cy, ax - cx);
    var extent = 2 * Math.asin(Math.min(1, chord / (2 * r)));
    for (var s = 1; s <= 8; s++) {
      var theta = angle + (extent * s) / 8;
      pts.push(cx + r * Math.cos(theta), cy + r * Math.sin(theta));
    }
    var qx = ax + dx;
    var qy = ay + dy;
    bezier(pts, qx, qy, qx + d, qy + c, qx + d, qy + b + c, qx + d, qy + a + b + c, 24);
    var withAnchors = [x0, y0].concat(pts, [hw, -hh + p]);
    var count = withAnchors.length / 2;
    var trPts = new Float64Array(count * 2);
    var trNormals = new Float64Array(count * 2);
    for (var k = 0; k < count; k++) {
      var px = withAnchors[2 * k];
      var py = withAnchors[2 * k + 1];
      var prevX = withAnchors[2 * Math.max(0, k - 1)];
      var prevY = withAnchors[2 * Math.max(0, k - 1) + 1];
      var nextX = withAnchors[2 * Math.min(count - 1, k + 1)];
      var nextY = withAnchors[2 * Math.min(count - 1, k + 1) + 1];
      var tdx = nextX - prevX;
      var tdy = nextY - prevY;
      if (k === 0) { tdx = 1; tdy = 0; }
      if (k === count - 1) { tdx = 0; tdy = 1; }
      var len = Math.hypot(tdx, tdy) || 1;
      trPts[2 * k] = px;
      trPts[2 * k + 1] = py;
      trNormals[2 * k] = tdy / len;
      trNormals[2 * k + 1] = -tdx / len;
    }
    function mirror(mx, my) {
      var run = new Float64Array(count * 4);
      var sx = mx ? -1 : 1;
      var sy = my ? -1 : 1;
      for (var kk = 0; kk < count; kk++) {
        run[4 * kk] = sx * trPts[2 * kk];
        run[4 * kk + 1] = sy * trPts[2 * kk + 1];
        run[4 * kk + 2] = sx * trNormals[2 * kk];
        run[4 * kk + 3] = sy * trNormals[2 * kk + 1];
      }
      return run;
    }
    var tr = mirror(false, false);
    var br = mirror(false, true);
    var bl = mirror(true, true);
    var tl = mirror(true, false);
    var poly = [];
    function push(run, step) {
      for (var kk = step > 0 ? 0 : count - 1; step > 0 ? kk < count : kk >= 0; kk += step) {
        poly.push((run[4 * kk] + hw).toFixed(2) + "px " + (run[4 * kk + 1] + hh).toFixed(2) + "px");
      }
    }
    push(tr, 1);
    push(br, -1);
    push(bl, 1);
    push(tl, -1);
    var outline = {
      corners: [tr, br, bl, tl],
      extent: p,
      polygon: "polygon(" + poly.join(", ") + ")",
      width: w,
      height: h,
      radius: r
    };
    if (outlineCache.size > 256) {
      var oldest = outlineCache.keys().next().value;
      if (oldest !== undefined) outlineCache.delete(oldest);
    }
    outlineCache.set(key, outline);
    return outline;
  }

  function outlineField(px, py, outline) {
    var hw = outline.width / 2;
    var hh = outline.height / 2;
    var p = outline.extent;
    var ax = Math.abs(px);
    var ay = Math.abs(py);
    var qx = ax - (hw - p);
    var qy = ay - (hh - p);
    if (qx > 0 && qy > 0) {
      var run = px >= 0
        ? (py < 0 ? outline.corners[0] : outline.corners[1])
        : (py < 0 ? outline.corners[3] : outline.corners[2]);
      if (run.length === 0) {
        var sdx = ax - hw;
        var sdy = ay - hh;
        var sdistance = Math.hypot(sdx, sdy);
        return { d: sdistance, nx: sdx / (sdistance || 1), ny: sdy / (sdistance || 1) };
      }
      var best2 = Infinity;
      var bx = 0;
      var by = 0;
      var bnx = 0;
      var bny = 0;
      var n = run.length / 4;
      for (var k = 0; k < n - 1; k++) {
        var x1 = run[4 * k];
        var y1 = run[4 * k + 1];
        var ex = run[4 * k + 4] - x1;
        var ey = run[4 * k + 5] - y1;
        var len2 = ex * ex + ey * ey;
        var t = len2 > 1e-12 ? sat(((px - x1) * ex + (py - y1) * ey) / len2) : 0;
        var qx2 = x1 + ex * t;
        var qy2 = y1 + ey * t;
        var dx = px - qx2;
        var dy = py - qy2;
        var d2 = dx * dx + dy * dy;
        if (d2 < best2) {
          best2 = d2;
          bx = qx2;
          by = qy2;
          bnx = run[4 * k + 2];
          bny = run[4 * k + 3];
        }
      }
      var distance = Math.sqrt(best2);
      var delta = distance > 1e-5 ? 1 / distance : 0;
      var ddx = px - bx;
      var ddy = py - by;
      var direction = ddx * bnx + ddy * bny >= 0 ? 1 : -1;
      return {
        d: distance * direction,
        nx: distance > 1e-5 ? (ddx * delta) * direction : bnx,
        ny: distance > 1e-5 ? (ddy * delta) * direction : bny
      };
    }
    if (qx > qy) return { d: qx - p, nx: Math.sign(px) || 1, ny: 0 };
    return { d: qy - p, nx: 0, ny: Math.sign(py) || 1 };
  }

  function resolveRadius(value, w, h) {
    var n = parseFloat(value);
    if (!Number.isFinite(n)) return 0;
    var r = String(value).trim().slice(-1) === "%" ? (n / 100) * Math.min(w, h) : n;
    return Math.max(0, Math.min(r, w / 2, h / 2));
  }

  /* ------------------------------------------------------------------------
     Canvas map planes
     ------------------------------------------------------------------------ */

  function pixelScale(w, h) {
    var dpr = (typeof window !== "undefined" && window.devicePixelRatio) || 1;
    var area = w * h;
    if (area > 1000000) return 0.35;
    if (area > 250000) return 0.5;
    if (area > 60000) return 1;
    return Math.min(Math.max(dpr, 1), 2);
  }

  function renderCanvases(w, h, radius, bezel, dark, tint, needField) {
    try {
      var outline = squircleOutline(w, h, radius);
      var hw = w / 2;
      var hh = h / 2;
      var p = outline.extent;
      var bz = Math.max(1, Math.min(bezel, hw, hh));
      var k = pixelScale(w, h);
      var mw = Math.max(1, Math.round(w * k));
      var mh = Math.max(1, Math.round(h * k));
      var fieldCanvas = null;
      var fctx = null;
      var fimg = null;
      if (needField !== false) {
        fieldCanvas = document.createElement("canvas");
        fieldCanvas.width = mw;
        fieldCanvas.height = mh;
        fctx = fieldCanvas.getContext("2d");
        if (!fctx) return { field: null, overlay: null };
        fimg = fctx.createImageData(mw, mh);
      }
      var pad = 2;
      var bw = w + pad * 2;
      var bh = h + pad * 2;
      var ok = pixelScale(bw, bh);
      var omw = Math.max(1, Math.round(bw * ok));
      var omh = Math.max(1, Math.round(bh * ok));
      var overlayCanvas = document.createElement("canvas");
      overlayCanvas.width = omw;
      overlayCanvas.height = omh;
      var octx = overlayCanvas.getContext("2d");
      if (!octx) return { field: null, overlay: null };
      var oimg = octx.createImageData(omw, omh);
      for (var pass = needField === false ? 1 : 0; pass < 2; pass++) {
        var isField = pass === 0;
        var cw = isField ? w : bw;
        var ch = isField ? h : bh;
        var scale = isField ? k : ok;
        var width = isField ? mw : omw;
        var height = isField ? mh : omh;
        var img = isField ? fimg : oimg;
        var data = img.data;
        var aa = 1;
        for (var j = 0; j < height; j++) {
          var py = (j + 0.5) / scale - ch / 2;
          for (var i = 0; i < width; i++) {
            var px = (i + 0.5) / scale - cw / 2;
            var field = outlineField(px, py, outline);
            var d = field.d;
            var nx = field.nx;
            var ny = field.ny;
            var o = (j * width + i) * 4;
            if (isField) {
              var coverage = sat(0.5 - d / aa);
              if (d < -(bz + 4)) {
                data[o] = 128;
                data[o + 1] = 128;
                data[o + 2] = 128;
                data[o + 3] = 255;
                continue;
              }
              var depth = sat(-d / bz);
              var edge = 1 - sat(Math.sqrt((2 - depth) * depth));
              data[o] = Math.round(255 * (0.5 - nx * edge * 0.5));
              data[o + 1] = Math.round(255 * (0.5 - ny * edge * 0.5));
              data[o + 2] = 128;
              data[o + 3] = Math.round(255 * coverage);
            } else {
              var oqx = Math.abs(px) - (hw - p);
              var oqy = Math.abs(py) - (hh - p);
              if (Math.max(oqx, oqy) - p > pad + 6) continue;
              var ocoverage = sat(0.5 - d / aa);
              var directional = Math.pow(sat((Math.abs(ny) - COS_SPREAD) / (1 - COS_SPREAD)), 1.25);
              var diffuseDir = Math.pow(sat((Math.abs(ny) - COS_DIFFUSE) / (1 - COS_DIFFUSE)), 1.25);
              var stroke = sat((d + 0.9) / aa + 0.5) * sat(0.5 - d / aa);
              var specular = directional * stroke;
              specular = specular / (1 + 0.5 * (1 - specular));
              var diffuse = diffuseDir * 0.18 * Math.pow(1 - sat(-d / 4.5), 2) * ocoverage;
              var highlight = sat(specular * (dark ? 0.82 : 1) + diffuse * (dark ? 0.4 : 1));
              var adjusted = d - 0.5;
              var falloff = 1 - sat(-adjusted / 0.5);
              var ramp = (falloff > 0 ? 1 : 0) * 0.25 + falloff * 0.75;
              var outlineBand = ramp * sat((adjusted + 0.5) / aa + 0.5) * sat(-adjusted / aa + 0.5);
              var wx = sat((nx - COS_SIDE) / (1 - COS_SIDE)) * outlineBand;
              var wy = sat((-nx - COS_SIDE) / (1 - COS_SIDE)) * outlineBand;
              var shade = (wx / (1 + 0.4 * (1 - wx)) + wy / (1 + 0.4 * (1 - wy))) * (dark ? 0.6 : 0.48);
              var alpha = highlight + shade * (1 - highlight);
              if (alpha <= 0.002) continue;
              if (tint) {
                var base = highlight / Math.max(alpha, 1e-5);
                data[o] = Math.round(255 * Math.min(1, base * (0.45 + 0.55 * tint[0])));
                data[o + 1] = Math.round(255 * Math.min(1, base * (0.45 + 0.55 * tint[1])));
                data[o + 2] = Math.round(255 * Math.min(1, base * (0.45 + 0.55 * tint[2])));
                data[o + 3] = Math.round(255 * alpha);
              } else {
                var light = ((dark ? 0.82 : 1) * highlight) / Math.max(alpha, 1e-5);
                data[o] = data[o + 1] = data[o + 2] = Math.round(255 * Math.min(1, light));
                data[o + 3] = Math.round(255 * alpha);
              }
            }
          }
        }
        (isField ? fctx : octx).putImageData(img, 0, 0);
      }
      return { field: fieldCanvas, overlay: overlayCanvas };
    } catch (err) {
      return { field: null, overlay: null };
    }
  }

  /* ------------------------------------------------------------------------
     Capsule 3-slice baking and map caches
     ------------------------------------------------------------------------ */

  var bakeCache = new Map();

  function capsuleShape(w, h, radius) {
    return radius >= Math.min(w, h) / 2 - 0.75 && w >= h * 2;
  }

  function slicedURLs(baked, w, h, plane) {
    var cap = h / 2;
    function bake(source, sourcePad, destPad) {
      var cw = w + destPad * 2;
      var ch = h + destPad * 2;
      var scale = pixelScale(cw, ch);
      var canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(cw * scale));
      canvas.height = Math.max(1, Math.round(ch * scale));
      var ctx = canvas.getContext("2d");
      if (!ctx) return canvas;
      var sh = source.height;
      var sk = sh / (h + sourcePad * 2);
      var startX = sourcePad * sk;
      var capPx = cap * sk;
      var destCap = cap * scale;
      var startDest = destPad * scale;
      var capSrc = startX + capPx;
      var capDest = Math.round(startDest + destCap);
      var midDest = Math.max(1, canvas.width - 2 * capDest);
      ctx.drawImage(source, 0, 0, capSrc, sh, 0, 0, capDest, canvas.height);
      ctx.drawImage(source, capSrc, 0, Math.max(1, source.width - 2 * capSrc), sh, capDest, 0, midDest, canvas.height);
      ctx.drawImage(source, source.width - capSrc, 0, capSrc, sh, canvas.width - capDest, 0, capDest, canvas.height);
      return canvas;
    }
    return {
      field: plane !== "overlay" && baked.field ? bake(baked.field, 0, 0).toDataURL("image/png") : "",
      overlay: plane !== "field" && baked.overlay ? bake(baked.overlay, 2, 2).toDataURL("image/png") : ""
    };
  }

  var fieldCache = new Map();
  var overlayCache = new Map();
  var CACHE_LIMIT = 64;

  function remember(cache, key, make) {
    var cached = cache.get(key);
    if (cached) return cached;
    var value = make();
    if (!value) return value;
    cache.set(key, value);
    if (cache.size > CACHE_LIMIT) {
      var oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    return value;
  }

  function capsuleBake(h, radius, o) {
    var key = "bake|h" + h + "|r" + radius + "|" + (o.dark ? "d" : "l") + "|" + (o.tint || "");
    var baked = bakeCache.get(key);
    if (!baked) {
      baked = renderCanvases(h * 3, h, radius, o.bezel, o.dark, o.tint, true);
      if (bakeCache.size > 16) {
        var oldest = bakeCache.keys().next().value;
        if (oldest !== undefined) bakeCache.delete(oldest);
      }
      bakeCache.set(key, baked);
    }
    return baked;
  }

  function fieldURL(w, h, radius, o) {
    return remember(fieldCache, w + "x" + h + "r" + radius + "b" + o.bezel, function () {
      if (capsuleShape(w, h, radius)) {
        var baked = capsuleBake(h, radius, o);
        if (baked.field) return slicedURLs(baked, w, h, "field").field;
      }
      var planes = renderCanvases(w, h, radius, o.bezel, o.dark, o.tint, true);
      return planes.field ? planes.field.toDataURL("image/png") : "";
    });
  }

  function overlayURL(w, h, radius, o) {
    return remember(overlayCache, w + "x" + h + "r" + radius + (o.dark ? "d" : "l") + (o.tint || ""), function () {
      if (capsuleShape(w, h, radius)) {
        var baked = capsuleBake(h, radius, o);
        if (baked.overlay) return slicedURLs(baked, w, h, "overlay").overlay;
      }
      var planes = renderCanvases(w, h, radius, o.bezel, o.dark, o.tint, false);
      return planes.overlay ? planes.overlay.toDataURL("image/png") : "";
    });
  }

  /* ------------------------------------------------------------------------
     Shared SVG filter host
     ------------------------------------------------------------------------ */

  var defsHost = null;
  var filterRefs = new Map();

  function host() {
    if (defsHost) return defsHost;
    if (typeof document === "undefined" || !document.body) return null;
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.style.position = "fixed";
    svg.style.width = "0";
    svg.style.height = "0";
    svg.style.overflow = "hidden";
    svg.style.pointerEvents = "none";
    document.body.appendChild(svg);
    defsHost = svg;
    return svg;
  }

  function svgEl(name, attrs) {
    var el = document.createElementNS(SVG_NS, name);
    if (attrs) {
      for (var key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key)) {
          el.setAttribute(key, String(attrs[key]));
        }
      }
    }
    return el;
  }

  function appendFilterNodes(filter, opts) {
    var w = opts.w;
    var h = opts.h;
    var field = opts.field;
    var material = opts.material;
    var appearance = opts.appearance;
    var refraction = opts.refraction;
    var dispersion = opts.dispersion;
    var tint = opts.tint;
    var nested = opts.nested;
    var dark = appearance === "dark";
    var spec = material === "regular" ? (dark ? MATERIALS.regular.dark : MATERIALS.regular.light) : null;

    var feImage = svgEl("feImage", {
      href: field,
      x: "0",
      y: "0",
      width: w,
      height: h,
      preserveAspectRatio: "none",
      result: "field"
    });
    feImage.setAttributeNS(XLINK_NS, "xlink:href", field);
    filter.appendChild(feImage);

    var base = "SourceGraphic";
    if (spec) {
      filter.appendChild(svgEl("feGaussianBlur", { in: "SourceGraphic", stdDeviation: MATERIALS.regular.blur, result: "frost" }));
      filter.appendChild(svgEl("feGaussianBlur", { in: "SourceGraphic", stdDeviation: spec.fillSigma, result: "fill" }));
      filter.appendChild(svgEl("feBlend", { in: "frost", in2: "fill", mode: dark ? "darken" : "lighten", result: "blend" }));
      filter.appendChild(svgEl("feComposite", { in: "blend", in2: "frost", operator: "arithmetic", k2: spec.fillOpacity, k3: 1 - spec.fillOpacity, result: "mix" }));
      base = "mix";
    }

    if (dispersion > 0) {
      var s = refraction * 2;
      filter.appendChild(svgEl("feDisplacementMap", { in: base, in2: "field", scale: s * (1 + dispersion), xChannelSelector: "R", yChannelSelector: "G", result: "dr" }));
      filter.appendChild(svgEl("feDisplacementMap", { in: base, in2: "field", scale: s, xChannelSelector: "R", yChannelSelector: "G", result: "dg" }));
      filter.appendChild(svgEl("feDisplacementMap", { in: base, in2: "field", scale: s * (1 - dispersion), xChannelSelector: "R", yChannelSelector: "G", result: "db" }));
      filter.appendChild(svgEl("feColorMatrix", { in: "dr", type: "matrix", values: "1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0", result: "r" }));
      filter.appendChild(svgEl("feColorMatrix", { in: "dg", type: "matrix", values: "0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0", result: "g" }));
      filter.appendChild(svgEl("feColorMatrix", { in: "db", type: "matrix", values: "0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0", result: "b" }));
      filter.appendChild(svgEl("feBlend", { in: "r", in2: "g", mode: "screen", result: "rg" }));
      filter.appendChild(svgEl("feBlend", { in: "rg", in2: "b", mode: "screen", result: "refracted" }));
    } else {
      filter.appendChild(svgEl("feDisplacementMap", { in: base, in2: "field", scale: refraction * 2, xChannelSelector: "R", yChannelSelector: "G", result: "refracted" }));
    }

    var table = toneTable(material, appearance, nested);
    var transfer = svgEl("feComponentTransfer", { in: "refracted", result: "tone" });
    transfer.appendChild(svgEl("feFuncR", { type: "table", tableValues: table }));
    transfer.appendChild(svgEl("feFuncG", { type: "table", tableValues: table }));
    transfer.appendChild(svgEl("feFuncB", { type: "table", tableValues: table }));
    filter.appendChild(transfer);

    var color = "tone";
    if (material === "regular") {
      filter.appendChild(svgEl("feColorMatrix", { in: "tone", type: "saturate", values: spec.tone[3], result: "color" }));
      color = "color";
    }

    if (tint) {
      var body = material === "regular" ? 0.78 : 0.68;
      var rest = 1 - body;
      filter.appendChild(svgEl("feColorMatrix", { in: color, type: "saturate", values: "0", result: "luminance" }));
      var tinted = svgEl("feComponentTransfer", { in: "luminance", result: "tinted" });
      tinted.appendChild(svgEl("feFuncR", { type: "linear", slope: tint[0] * rest, intercept: tint[0] * body }));
      tinted.appendChild(svgEl("feFuncG", { type: "linear", slope: tint[1] * rest, intercept: tint[1] * body }));
      tinted.appendChild(svgEl("feFuncB", { type: "linear", slope: tint[2] * rest, intercept: tint[2] * body }));
      tinted.appendChild(svgEl("feFuncA", { type: "linear", slope: rest, intercept: body }));
      filter.appendChild(tinted);
      color = "tinted";
    }

    filter.appendChild(svgEl("feComposite", { in: color, in2: "field", operator: "in" }));
  }

  function acquireFilter(id, opts) {
    var existing = filterRefs.get(id);
    if (existing) {
      existing.count++;
      return true;
    }
    var h = host();
    if (!h) return false;
    var filter = document.createElementNS(SVG_NS, "filter");
    filter.setAttribute("id", id);
    filter.setAttribute("color-interpolation-filters", "sRGB");
    appendFilterNodes(filter, opts);
    h.appendChild(filter);
    filterRefs.set(id, { el: filter, count: 1 });
    return true;
  }

  function releaseFilter(id) {
    var entry = filterRefs.get(id);
    if (!entry) return;
    entry.count--;
    if (entry.count <= 0) {
      if (entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
      filterRefs.delete(id);
    }
  }

  /* ------------------------------------------------------------------------
     Interaction: press/drag springs and pointer-tracked glow
     ------------------------------------------------------------------------ */

  var claimed = new WeakSet();

  function isDisabled(element) {
    try {
      return element.matches(":disabled, [data-disabled], [aria-disabled='true']");
    } catch (err) {
      return false;
    }
  }

  function attachInteraction(element, motion) {
    var view = element.ownerDocument && element.ownerDocument.defaultView;
    if (!view) return { dispose: function () {} };
    var rafFn = view.requestAnimationFrame
      ? view.requestAnimationFrame.bind(view)
      : function (cb) { return setTimeout(function () { cb(Date.now()); }, 16); };
    var cafFn = view.cancelAnimationFrame
      ? view.cancelAnimationFrame.bind(view)
      : clearTimeout;
    var supportsTranslate = "translate" in element.style;
    var supportsScale = "scale" in element.style;
    var saved = { translate: element.style.translate, scale: element.style.scale };
    var tx = new Spring(0, springs.track);
    var ty = new Spring(0, springs.track);
    var press = new Spring(0, springs.press);
    var glow = new Spring(0, springs.glow);
    var pointer = null;
    var keyboard = false;
    var hovering = false;
    var previous = 0;
    var written = false;
    var glowX = 0;
    var glowY = 0;
    var raf = 0;
    var awake = false;

    function writeStyle(name, value) {
      if (element.style.getPropertyValue(name) !== value) element.style.setProperty(name, value);
    }

    function size() {
      return { width: element.offsetWidth || 1, height: element.offsetHeight || 1 };
    }

    function layout() {
      var rect = element.getBoundingClientRect();
      var sz = size();
      return {
        cx: rect.left + rect.width / 2 - tx.value,
        cy: rect.top + rect.height / 2 - ty.value,
        width: sz.width,
        height: sz.height,
        rect: rect
      };
    }

    function light(x, y) {
      var l = layout();
      glowX = ((x - l.rect.left) * l.width) / (l.rect.width || 1);
      glowY = ((y - l.rect.top) * l.height) / (l.rect.height || 1);
    }

    function set(spring, target, options) {
      spring.configure(options).target = target;
    }

    function move(event) {
      if (!pointer || event.pointerId !== pointer.id) return;
      pointer.clientX = event.clientX;
      pointer.clientY = event.clientY;
    }

    function release(event) {
      if (event && (!pointer || event.pointerId !== pointer.id)) return;
      pointer = null;
      view.removeEventListener("pointermove", move);
      view.removeEventListener("pointerup", release);
      view.removeEventListener("pointercancel", release);
      set(press, 0, springs.release);
      set(tx, 0, springs.release);
      set(ty, 0, springs.release);
      set(glow, hovering ? 0.35 : 0, springs.glow);
    }

    function down(event) {
      if (!glassOn()) return;
      if (claimed.has(event) || event.button !== 0 || isDisabled(element)) return;
      claimed.add(event);
      var l = layout();
      pointer = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        cx: l.cx,
        cy: l.cy,
        clientX: event.clientX,
        clientY: event.clientY
      };
      light(event.clientX, event.clientY);
      set(press, 1, springs.press);
      set(glow, 1, springs.press);
      var sz = size();
      var follow = { duration: springs.track.duration + 0.0005 * Math.max(sz.width, sz.height), bounce: 0 };
      set(tx, 0, follow);
      set(ty, 0, follow);
      view.addEventListener("pointermove", move);
      view.addEventListener("pointerup", release);
      view.addEventListener("pointercancel", release);
    }

    function hover(event) {
      if (!glassOn()) return;
      if (event.pointerType === "touch") return;
      if (typeof view.matchMedia === "function" && !view.matchMedia(HOVER_QUERY).matches) return;
      hovering = event.type !== "pointerleave";
      if (hovering) light(event.clientX, event.clientY);
      if (!pointer && !keyboard) {
        set(glow, hovering ? 0.35 : 0, springs.glow);
        wake();
      }
    }

    function key(event) {
      if (!glassOn()) return;
      if (event.key !== " " && event.key !== "Enter") return;
      if (event.type === "keydown") {
        if (event.repeat || claimed.has(event) || isDisabled(element) || pointer) return;
        claimed.add(event);
        keyboard = true;
        var sz = size();
        glowX = sz.width / 2;
        glowY = sz.height / 2;
        set(press, 1, springs.press);
        set(glow, 1, springs.press);
      } else if (keyboard) {
        keyboard = false;
        set(press, 0, springs.release);
        set(glow, hovering ? 0.35 : 0, springs.glow);
        wake();
      }
    }

    function drag(event) {
      if (!pointer) return;
      var origin = event.target;
      var source = origin && origin.nodeType === 1 ? origin : (origin && origin.parentElement);
      if (!source || !source.closest || !source.closest('[draggable="true"]')) event.preventDefault();
    }

    function blur() {
      if (keyboard) {
        keyboard = false;
        set(press, 0, springs.release);
        set(glow, 0, springs.glow);
        wake();
      }
    }

    function frame(now) {
      var dt = previous ? Math.max(0, (now - previous) / 1000) : 1 / 60;
      previous = now;
      var level = motion();
      var sz = size();
      var width = sz.width;
      var height = sz.height;
      if (pointer) {
        var l = layout();
        var small = Math.max(width, height) <= 72;
        var ox = small
          ? pointer.clientX - pointer.x - (l.cx - pointer.cx)
          : pointer.clientX - Math.max(l.cx - width / 2, Math.min(l.cx + width / 2, pointer.clientX));
        var oy = small
          ? pointer.clientY - pointer.y - (l.cy - pointer.cy)
          : pointer.clientY - Math.max(l.cy - height / 2, Math.min(l.cy + height / 2, pointer.clientY));
        var limit = small
          ? 4 + 0.15 * Math.max(width, height)
          : Math.min(10, 3 + 0.04 * Math.max(width, height));
        tx.target = rubberBand(ox, limit);
        ty.target = rubberBand(oy, limit);
        light(pointer.clientX, pointer.clientY);
      }
      var all = [tx, ty, press, glow];
      for (var i = 0; i < all.length; i++) all[i].step(dt);
      var elastic = level === "full";
      var grow = elastic ? Math.min(0.16, 8 / Math.max(width, height)) * press.value : 0;
      var cap = Math.max(width, height) <= 72 ? 0.2 : 0.12;
      var ex = elastic ? Math.min(cap, 0.5 * Math.abs(tx.value) / width + 0.00007 * Math.abs(tx.velocity)) : 0;
      var ey = elastic ? Math.min(cap, 0.5 * Math.abs(ty.value) / height + 0.00007 * Math.abs(ty.velocity)) : 0;
      var sx = ((1 + grow) * (1 + ex)) / Math.sqrt(1 + ey);
      var sy = ((1 + grow) * (1 + ey)) / Math.sqrt(1 + ex);
      var moved = elastic && (Math.abs(tx.value) > 0.01 || Math.abs(ty.value) > 0.01);
      var scaled = Math.abs(sx - 1) > 1e-4 || Math.abs(sy - 1) > 1e-4;
      var lit = glow.value > 0.001;
      if (moved || scaled || lit || pointer || keyboard) {
        written = true;
        if (supportsTranslate) {
          writeStyle("translate", moved ? tx.value.toFixed(3) + "px " + ty.value.toFixed(3) + "px" : saved.translate);
        }
        if (supportsScale) {
          writeStyle("scale", scaled ? sx.toFixed(5) + " " + sy.toFixed(5) : saved.scale);
        }
        writeStyle("--lg-glow", lit ? glow.value.toFixed(4) : "0");
        writeStyle("--lg-glow-x", glowX.toFixed(2) + "px");
        writeStyle("--lg-glow-y", glowY.toFixed(2) + "px");
        writeStyle("--lg-glow-size", Math.max(36, Math.min(180, Math.max(width, height) * 0.9)).toFixed(1) + "px");
        if (pointer || keyboard) {
          if (element.dataset.glassPressed !== "") element.dataset.glassPressed = "";
        } else if (element.dataset.glassPressed !== undefined) {
          delete element.dataset.glassPressed;
        }
      } else if (written) {
        written = false;
        if (supportsTranslate) element.style.translate = saved.translate;
        if (supportsScale) element.style.scale = saved.scale;
        var names = ["--lg-glow", "--lg-glow-x", "--lg-glow-y", "--lg-glow-size"];
        for (var n = 0; n < names.length; n++) element.style.removeProperty(names[n]);
        delete element.dataset.glassPressed;
      }
      var active = Boolean(pointer);
      for (var a = 0; a < all.length; a++) {
        if (!all[a].isSettled()) active = true;
      }
      if (!active) previous = 0;
      return active;
    }

    function loop(now) {
      var active = frame(now);
      if (active) raf = rafFn(loop);
      else awake = false;
    }

    function wake() {
      if (!glassOn()) return;
      if (!awake) {
        awake = true;
        raf = rafFn(loop);
      }
    }

    element.addEventListener("pointerdown", down);
    element.addEventListener("dragstart", drag);
    element.addEventListener("pointerenter", hover);
    element.addEventListener("pointermove", hover);
    element.addEventListener("pointerleave", hover);
    element.addEventListener("keydown", key);
    element.addEventListener("keyup", key);
    element.addEventListener("focusout", blur);
    element.addEventListener("pointerdown", wake);
    element.addEventListener("pointerenter", wake);
    element.addEventListener("keydown", wake);

    return {
      dispose: function () {
        release();
        cafFn(raf);
        awake = false;
        element.removeEventListener("pointerdown", down);
        element.removeEventListener("dragstart", drag);
        element.removeEventListener("pointerenter", hover);
        element.removeEventListener("pointermove", hover);
        element.removeEventListener("pointerleave", hover);
        element.removeEventListener("keydown", key);
        element.removeEventListener("keyup", key);
        element.removeEventListener("focusout", blur);
        element.removeEventListener("pointerdown", wake);
        element.removeEventListener("pointerenter", wake);
        element.removeEventListener("keydown", wake);
        if (supportsTranslate) element.style.translate = saved.translate;
        if (supportsScale) element.style.scale = saved.scale;
        var names = ["--lg-glow", "--lg-glow-x", "--lg-glow-y", "--lg-glow-size"];
        for (var n = 0; n < names.length; n++) element.style.removeProperty(names[n]);
        delete element.dataset.glassPressed;
      }
    };
  }

  /* ------------------------------------------------------------------------
     Surface upgrade
     ------------------------------------------------------------------------ */

  var SURFACE_RULES = [
    { selector: ".topbar", material: "regular", interactive: false, mode: "auto" },
    { selector: ".panel", material: "regular", interactive: false, mode: "frost" },
    { selector: ".hero", material: "regular", interactive: false, mode: "auto" },
    { selector: ".scan-form", material: "regular", interactive: false, mode: "auto" },
    { selector: ".tour-card", material: "regular", interactive: false, mode: "frost" },
    { selector: ".scorecard-dialog", material: "regular", interactive: false, mode: "frost" },
    { selector: ".static-banner", material: "regular", interactive: false, mode: "frost" },
    { selector: ".site-footer", material: "regular", interactive: false, mode: "frost" },
    { selector: ".detail", material: "regular", interactive: false, mode: "frost" },
    { selector: ".table-wrap", material: "regular", interactive: false, mode: "frost" },
    { selector: ".callout", material: "regular", interactive: false, mode: "frost" },
    { selector: ".status-line", material: "regular", interactive: false, mode: "frost" },
    { selector: ".graph-wrap", material: "regular", interactive: false, mode: "frost" },
    { selector: ".stat-box", material: "regular", interactive: false, mode: "frost" },
    { selector: ".size-group", material: "regular", interactive: false, mode: "frost" },
    { selector: ".compare-card", material: "regular", interactive: false, mode: "frost" },
    { selector: ".state-card", material: "regular", interactive: false, mode: "frost" },
    { selector: ".patch-card", material: "regular", interactive: false, mode: "frost" },
    { selector: ".trace-ticker-card", material: "regular", interactive: false, mode: "frost" },
    { selector: "div.action-block", material: "regular", interactive: false, mode: "frost" },
    { selector: ".hndl-stage", material: "regular", interactive: false, mode: "frost" },
    { selector: ".hndl-timeline", material: "regular", interactive: false, mode: "frost" },
    { selector: ".hndl-detail", material: "regular", interactive: false, mode: "frost" },
    { selector: ".trace-graph", material: "regular", interactive: false, mode: "frost" },
    { selector: ".trace-events", material: "regular", interactive: false, mode: "frost" },
    { selector: ".repo-card", material: "clear", interactive: true, mode: "auto" },
    { selector: ".btn", material: "clear", interactive: true, fluid: true, mode: "auto" },
    { selector: ".chip", material: "clear", interactive: true, fluid: true, mode: "auto" },
    { selector: ".tab", material: "clear", interactive: true, fluid: true, mode: "auto" },
    { selector: ".meta-pill", material: "clear", interactive: false, mode: "auto" },
    { selector: ".loopback-pill", material: "clear", interactive: false, mode: "auto" },
    { selector: ".badge", material: "clear", interactive: false, mode: "auto" },
    { selector: ".glass-interactive", material: "clear", interactive: true, fluid: true, mode: "auto" },
    { selector: ".glass", material: "clear", interactive: false, mode: "frost" }
  ];

  var SURFACE_SELECTOR = SURFACE_RULES.map(function (r) { return r.selector; }).join(",");
  var upgraded = new WeakSet();
  var pending = new WeakSet();
  var observed = new WeakSet();
  var queued = new WeakSet();
  var surfaceState = new WeakMap();
  var queue = [];
  var processing = false;
  var visibilityObserver = null;

  function ruleFor(element) {
    for (var i = 0; i < SURFACE_RULES.length; i++) {
      try {
        if (element.matches(SURFACE_RULES[i].selector)) return SURFACE_RULES[i];
      } catch (err) {
        /* ignore selector errors */
      }
    }
    return null;
  }

  function createLayer(className) {
    var span = document.createElement("span");
    span.className = "lg-layer " + className;
    span.setAttribute("aria-hidden", "true");
    span.textContent = "";
    return span;
  }

  function buildMaps(state) {
    var element = state.element;
    if (state.disposed || !element.isConnected) return;
    var w = Math.round(element.offsetWidth);
    var h = Math.round(element.offsetHeight);
    if (w < 2 || h < 2) return;
    var style;
    try {
      style = getComputedStyle(element);
    } catch (err) {
      return;
    }
    var radius = Math.round(resolveRadius(style.borderTopLeftRadius, w, h));
    var opts = state.options;
    var nested = Boolean(element.parentElement && element.parentElement.closest("[data-liquid-glass]"));
    var amount = opts.refraction !== undefined ? opts.refraction : (nested ? 8 : 18);
    var bz = Math.round(opts.bezel !== undefined ? opts.bezel : Math.min(32, Math.min(w, h) / 2));
    if (!Number.isFinite(bz)) bz = Math.round(Math.min(32, Math.min(w, h) / 2));
    bz = Math.max(1, bz);
    var dark = opts.appearance === "dark";
    var tintRGB = tintChannels(opts.tint);
    var planes = { bezel: bz, dark: dark, tint: tintRGB };
    var outline = squircleOutline(w, h, radius);
    var mode = opts.mode === "auto" ? detectMode() : opts.mode;
    var overlay = overlayURL(w, h, radius, planes);
    var field = "";
    var filterId = "";
    if (mode === "refract") {
      field = fieldURL(w, h, radius, planes);
      if (field) {
        filterId = ("lgf" + w + "x" + h + "r" + radius + "b" + bz + "f" + Math.round(amount * 10) +
          (dark ? "d" : "l") + (opts.material === "regular" ? "R" : "C") + (opts.tint || "") +
          "p" + Math.round(opts.dispersion * 100) + (nested ? "n" : "")).replace(/[^a-zA-Z0-9-]/g, "");
        var spec = {
          w: w,
          h: h,
          field: field,
          material: opts.material,
          appearance: opts.appearance,
          refraction: amount,
          dispersion: opts.dispersion,
          tint: tintRGB,
          nested: nested
        };
        if (state.filterId !== filterId) {
          if (state.filterId) releaseFilter(state.filterId);
          if (acquireFilter(filterId, spec)) {
            state.filterId = filterId;
          } else {
            field = "";
            filterId = "";
            state.filterId = null;
          }
        }
      } else if (state.filterId) {
        releaseFilter(state.filterId);
        state.filterId = null;
      }
    } else if (state.filterId) {
      releaseFilter(state.filterId);
      state.filterId = null;
    }
    state.mode = field ? "refract" : "frost";
    state.w = w;
    state.h = h;
    state.radius = radius;
    element.dataset.liquidGlass = state.mode;

    var lens = state.lens;
    var cssTone = "saturate(" + opts.saturation + ") brightness(" + (dark ? opts.brightness * 0.88 : opts.brightness) + ")";
    var engineBlur = detectEngine() === "webkit" ? Math.min(opts.fallbackBlur, 16) : opts.fallbackBlur;
    var backdrop;
    if (state.mode === "refract") {
      backdrop = "url(#" + filterId + ")" + (opts.blur > 0 ? " blur(" + opts.blur + "px)" : "");
    } else if (opts.material === "regular") {
      backdrop = "blur(" + Math.max(2, engineBlur * 0.5) + "px) " + cssTone;
    } else {
      backdrop = "blur(" + engineBlur + "px) " + cssTone;
    }
    lens.style.setProperty("backdrop-filter", backdrop);
    lens.style.setProperty("-webkit-backdrop-filter", backdrop);
    lens.style.setProperty("clip-path", outline.polygon);
    lens.style.setProperty("-webkit-clip-path", outline.polygon);

    state.overlay.style.backgroundImage = overlay ? "url(\"" + overlay + "\")" : "none";

    var specMat = opts.material === "regular" ? (dark ? MATERIALS.regular.dark : MATERIALS.regular.light) : null;
    var fillColor = "transparent";
    if (state.mode !== "refract" && (opts.material === "regular" || dark)) {
      if (opts.material === "regular") {
        fillColor = tintRGB
          ? "rgb(" + Math.round(tintRGB[0] * 255) + " " + Math.round(tintRGB[1] * 255) + " " + Math.round(tintRGB[2] * 255) + " / " + specMat.fillOpacity + ")"
          : (dark ? "rgb(16 16 18 / " + specMat.fillOpacity + ")" : "rgb(255 255 255 / " + specMat.fillOpacity + ")");
      } else {
        fillColor = "rgb(8 8 10 / 0.16)";
      }
    } else if (state.mode === "refract" && opts.material === "clear" && dark) {
      fillColor = "rgb(8 8 10 / 0.08)";
    }
    state.fill.style.backgroundColor = fillColor;
    state.glow.style.setProperty("--lg-glow-color", dark ? "rgb(255 255 255 / 0.16)" : "rgb(255 255 255 / 0.3)");
  }

  function buildSurface(element, rule) {
    if (upgraded.has(element)) return;
    upgraded.add(element);
    var nested = Boolean(element.parentElement && element.parentElement.closest("[data-liquid-glass]"));
    var opts = {
      material: rule.material || "clear",
      appearance: "dark",
      refraction: nested ? 8 : 18,
      bezel: undefined,
      blur: 1,
      saturation: 1.0,
      brightness: 1.05,
      dispersion: 0,
      fallbackBlur: 10,
      mode: rule.mode || "auto",
      interactive: rule.interactive === true,
      motion: "full",
      fluid: rule.fluid === true,
      tint: undefined
    };
    var data = element.dataset;
    if (data.glassMaterial) opts.material = data.glassMaterial;
    if (data.glassAppearance) opts.appearance = data.glassAppearance;
    if (data.glassRefraction) opts.refraction = parseFloat(data.glassRefraction);
    if (data.glassBezel) opts.bezel = parseFloat(data.glassBezel);
    if (data.glassDispersion) opts.dispersion = parseFloat(data.glassDispersion);
    if (data.glassMode) opts.mode = data.glassMode;
    if (data.glassTint) opts.tint = data.glassTint;
    if (data.glassInteractive === "true") opts.interactive = true;
    if (data.glassInteractive === "false") opts.interactive = false;
    if (data.glassFluid === "true") opts.fluid = true;
    if (!Number.isFinite(opts.refraction) || opts.refraction < 0) opts.refraction = nested ? 8 : 18;
    if (opts.bezel !== undefined && !Number.isFinite(opts.bezel)) opts.bezel = undefined;
    if (!Number.isFinite(opts.dispersion)) opts.dispersion = 0;
    opts.dispersion = Math.max(0, Math.min(1, opts.dispersion));

    element.classList.add("lg-surface");
    element.dataset.liquidGlass = "pending";

    var lens = createLayer("lg-lens");
    var overlay = createLayer("lg-overlay");
    var fill = createLayer("lg-fill");
    var glow = createLayer("lg-glow");
    lens.style.position = "absolute";
    lens.style.inset = "0";
    lens.style.zIndex = "-1";
    lens.style.borderRadius = "inherit";
    lens.style.pointerEvents = "none";
    lens.style.transformOrigin = "0 0";
    overlay.style.position = "absolute";
    overlay.style.inset = "-2px";
    overlay.style.zIndex = "-1";
    overlay.style.pointerEvents = "none";
    overlay.style.backgroundSize = "100% 100%";
    overlay.style.backgroundRepeat = "no-repeat";
    overlay.style.transformOrigin = "0 0";
    fill.style.position = "absolute";
    fill.style.inset = "0";
    fill.style.zIndex = "-1";
    fill.style.borderRadius = "inherit";
    fill.style.pointerEvents = "none";
    glow.style.position = "absolute";
    glow.style.inset = "0";
    glow.style.zIndex = "-1";
    glow.style.borderRadius = "inherit";
    glow.style.pointerEvents = "none";

    element.insertBefore(glow, element.firstChild);
    element.insertBefore(fill, element.firstChild);
    element.insertBefore(overlay, element.firstChild);
    element.insertBefore(lens, element.firstChild);

    var state = {
      element: element,
      lens: lens,
      overlay: overlay,
      fill: fill,
      glow: glow,
      options: opts,
      mode: "frost",
      filterId: null,
      w: 0,
      h: 0,
      radius: 0,
      interaction: null,
      resizeObserver: null,
      resizeRaf: 0,
      disposed: false
    };
    surfaceState.set(element, state);
    buildMaps(state);
    if (opts.interactive) {
      state.interaction = attachInteraction(element, function () {
        return resolveMotion(opts.motion);
      });
    }
    if (typeof ResizeObserver === "function") {
      state.resizeObserver = new ResizeObserver(function () {
        if (state.resizeRaf) return;
        state.resizeRaf = rafFn(function () {
          state.resizeRaf = 0;
          if (state.disposed) return;
          buildMaps(state);
        });
      });
      state.resizeObserver.observe(element);
    }
  }

  function observePending(element) {
    if (typeof ResizeObserver !== "function") {
      setTimeout(function () {
        pending.delete(element);
        upgradeSurface(element);
      }, 120);
      return;
    }
    var ro = new ResizeObserver(function () {
      if (element.offsetWidth >= 2 && element.offsetHeight >= 2) {
        ro.disconnect();
        pending.delete(element);
        upgradeSurface(element);
      }
    });
    ro.observe(element);
  }

  function upgradeSurface(element) {
    if (upgraded.has(element) || pending.has(element)) return;
    if (!glassOn()) return;
    if (!element.isConnected) return;
    if (element.dataset.noLiquidGlass !== undefined) return;
    if (element.dataset.liquidGlass === "off") return;
    var tag = element.tagName;
    if (tag === "PRE" || tag === "CODE" || tag === "INPUT" || tag === "SELECT" ||
        tag === "TEXTAREA" || tag === "SVG" || tag === "IMG" || tag === "TABLE") {
      return;
    }
    var rule = ruleFor(element);
    if (!rule) return;
    if (element.offsetWidth < 2 || element.offsetHeight < 2) {
      pending.add(element);
      observePending(element);
      return;
    }
    buildSurface(element, rule);
  }

  function enqueue(element) {
    if (!element || element.nodeType !== 1) return;
    if (upgraded.has(element) || pending.has(element) || queued.has(element)) return;
    if (element.dataset.noLiquidGlass !== undefined) return;
    if (element.dataset.liquidGlass === "off") return;
    queued.add(element);
    queue.push(element);
  }

  function processQueue() {
    if (processing) return;
    processing = true;
    var step = function () {
      var start = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
      while (queue.length) {
        var element = queue.shift();
        queued.delete(element);
        if (!element.isConnected) continue;
        upgradeSurface(element);
        var now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
        if (now - start > 12) break;
      }
      if (queue.length) {
        if (typeof requestIdleCallback === "function") requestIdleCallback(step, { timeout: 200 });
        else setTimeout(step, 16);
      } else {
        processing = false;
      }
    };
    step();
  }

  function observeVisibility(element) {
    if (!glassOn()) return;
    if (upgraded.has(element) || pending.has(element) || observed.has(element)) return;
    if (element.dataset.noLiquidGlass !== undefined) return;
    if (element.dataset.liquidGlass === "off") return;
    if (typeof IntersectionObserver !== "function") {
      enqueue(element);
      return;
    }
    if (!visibilityObserver) {
      visibilityObserver = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          var entry = entries[i];
          if (entry.isIntersecting) {
            visibilityObserver.unobserve(entry.target);
            observed.delete(entry.target);
            enqueue(entry.target);
          }
        }
        processQueue();
      }, { rootMargin: "200px 0px" });
    }
    observed.add(element);
    visibilityObserver.observe(element);
  }

  function scan() {
    if (!glassOn()) return;
    var nodes = document.querySelectorAll(SURFACE_SELECTOR);
    for (var i = 0; i < nodes.length; i++) observeVisibility(nodes[i]);
  }

  function observeDom() {
    if (typeof MutationObserver !== "function") return;
    var mo = new MutationObserver(function (mutations) {
      var added = false;
      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        if (m.type !== "childList" || !m.addedNodes || !m.addedNodes.length) continue;
        for (var j = 0; j < m.addedNodes.length; j++) {
          var node = m.addedNodes[j];
          if (node.nodeType !== 1) continue;
          if (node.classList && node.classList.contains("lg-layer")) continue;
          if (node.matches && node.matches(SURFACE_SELECTOR)) {
            observeVisibility(node);
            added = true;
          }
          if (node.querySelectorAll) {
            var nested = node.querySelectorAll(SURFACE_SELECTOR);
            for (var k = 0; k < nested.length; k++) {
              observeVisibility(nested[k]);
              added = true;
            }
          }
        }
      }
      if (added) processQueue();
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  function observeRoot() {
    if (typeof MutationObserver !== "function") return;
    var mo = new MutationObserver(function () {
      if (glassOn()) scan();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-glass"] });
  }

  function init() {
    if (!supportsBackdrop) return;
    var start = function () {
      scan();
      observeDom();
      observeRoot();
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(function () {
        if (typeof requestIdleCallback === "function") requestIdleCallback(start, { timeout: 600 });
        else setTimeout(start, 0);
      });
    } else {
      start();
    }
    if (typeof window !== "undefined") {
      window.addEventListener("load", function () { scan(); }, { once: true });
    }
  }

  if (typeof window !== "undefined") {
    window.QuanWayLiquidGlass = {
      detectEngine: detectEngine,
      detectMode: detectMode,
      squircleOutline: squircleOutline,
      refresh: function () {
        scan();
        processQueue();
      }
    };
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }
})();
