/* Quan Way - Quantum particle background.
   Monochrome canvas simulation: probability clouds, observer collapse,
   entangled pairs, double-slit interference, and tunneling. */
(function () {
  "use strict";

  var canvas = document.getElementById("quantum-bg");
  if (!canvas || typeof canvas.getContext !== "function") return;
  if (typeof window.requestAnimationFrame !== "function") return;
  var ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  canvas.textContent = "";

  var reducedMotion = false;
  try {
    reducedMotion = typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (err) {
    reducedMotion = false;
  }

  var W = 0;
  var H = 0;
  var DPR = 1;
  var particles = [];
  var pairs = [];
  var slitParticles = [];
  var tunnelParticles = [];
  var tunnelBarrierX = 0;
  var tunnelTop = 0;
  var tunnelBottom = 0;
  var fringes = [];
  var pointer = { x: -9999, y: -9999, active: false };
  var running = false;
  var rafId = 0;
  var lastTime = 0;
  var time = 0;
  var glowSprite = null;
  var resizeTimer = 0;

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function makeGlowSprite() {
    var size = 64;
    var c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    var g = c.getContext("2d");
    if (!g) return null;
    var grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.25, "rgba(255,255,255,0.55)");
    grad.addColorStop(0.6, "rgba(255,255,255,0.12)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function buildScene() {
    particles = [];
    pairs = [];
    slitParticles = [];
    tunnelParticles = [];
    fringes = [];
    var area = W * H;
    var count = Math.max(48, Math.min(140, Math.round(area / 14000)));
    var i;
    for (i = 0; i < count; i++) {
      particles.push({
        x: rand(0, W),
        y: rand(0, H),
        vx: rand(-0.12, 0.12),
        vy: rand(-0.12, 0.12),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.2, 0.8),
        cloud: rand(10, 34),
        collapse: 0,
        alpha: rand(0.25, 0.7),
        size: rand(1.2, 2.6)
      });
    }
    var pairCount = Math.max(4, Math.min(10, Math.round(W / 180)));
    for (i = 0; i < pairCount; i++) {
      var ax = rand(0, W);
      var ay = rand(0, H);
      var angle = rand(0, Math.PI * 2);
      var dist = rand(60, 180);
      pairs.push({
        a: { x: ax, y: ay, vx: rand(-0.1, 0.1), vy: rand(-0.1, 0.1), spin: 1 },
        b: {
          x: ax + Math.cos(angle) * dist,
          y: ay + Math.sin(angle) * dist,
          vx: rand(-0.1, 0.1),
          vy: rand(-0.1, 0.1),
          spin: -1
        },
        phase: rand(0, Math.PI * 2),
        alpha: rand(0.25, 0.5),
        observed: false
      });
    }
    if (W >= 820) {
      var slitX = W * 0.3;
      var screenX = W * 0.78;
      var centerY = H * 0.5;
      var slitGap = Math.max(18, Math.min(36, H * 0.035));
      var screenTop = H * 0.16;
      var screenBottom = H * 0.84;
      var slitCount = Math.max(18, Math.min(42, Math.round(W / 34)));
      for (i = 0; i < slitCount; i++) {
        slitParticles.push({
          x: W * 0.08,
          y: centerY + rand(-4, 4),
          vx: rand(0.6, 1.4),
          vy: rand(-0.05, 0.05),
          slit: Math.random() < 0.5 ? -1 : 1,
          state: 0,
          alpha: rand(0.2, 0.55),
          hit: 0,
          targetY: centerY
        });
      }
      var fringeCount = 48;
      for (i = 0; i < fringeCount; i++) {
        var t = i / (fringeCount - 1);
        var y = screenTop + t * (screenBottom - screenTop);
        var theta = (y - centerY) / Math.max(1, screenX - slitX);
        var phase = (Math.PI * 2 * slitGap * theta) / 18;
        var intensity = Math.pow(Math.cos(phase), 2);
        fringes.push({ y: y, intensity: intensity });
      }
      tunnelBarrierX = W * 0.14;
      tunnelTop = H * 0.6;
      tunnelBottom = H * 0.94;
      for (i = 0; i < 8; i++) {
        tunnelParticles.push({
          x: rand(W * 0.04, tunnelBarrierX - 8),
          y: rand(tunnelTop + 8, tunnelBottom - 8),
          vx: rand(0.35, 0.8),
          state: 0,
          flash: 0,
          alpha: rand(0.25, 0.55)
        });
      }
    }
  }

  function sampleFringe() {
    if (!fringes.length) return H * 0.5;
    var total = 0;
    var i;
    for (i = 0; i < fringes.length; i++) total += fringes[i].intensity + 0.02;
    var r = Math.random() * total;
    var acc = 0;
    for (i = 0; i < fringes.length; i++) {
      acc += fringes[i].intensity + 0.02;
      if (r <= acc) return fringes[i].y;
    }
    return fringes[fringes.length - 1].y;
  }

  function updateParticle(p, dt) {
    var t = time * p.speed;
    p.x += (p.vx + Math.sin(p.phase + t) * 0.08) * dt * 60;
    p.y += (p.vy + Math.cos(p.phase * 1.3 + t) * 0.08) * dt * 60;
    if (p.x < -60) p.x = W + 60;
    else if (p.x > W + 60) p.x = -60;
    if (p.y < -60) p.y = H + 60;
    else if (p.y > H + 60) p.y = -60;
    var dx = p.x - pointer.x;
    var dy = p.y - pointer.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var target = pointer.active && dist < 150 ? 1 : 0;
    p.collapse += (target - p.collapse) * Math.min(1, dt * 6);
  }

  function drawParticle(p) {
    var cloudAlpha = p.alpha * (1 - p.collapse) * 0.28;
    var cloudSize = p.cloud * (1 - p.collapse * 0.85);
    if (glowSprite && cloudAlpha > 0.01) {
      ctx.globalAlpha = cloudAlpha;
      ctx.drawImage(glowSprite, p.x - cloudSize, p.y - cloudSize, cloudSize * 2, cloudSize * 2);
    }
    var coreAlpha = p.alpha * (0.45 + p.collapse * 0.55);
    var coreSize = p.size * (1 + p.collapse * 1.8);
    if (glowSprite) {
      ctx.globalAlpha = coreAlpha;
      ctx.drawImage(glowSprite, p.x - coreSize * 4, p.y - coreSize * 4, coreSize * 8, coreSize * 8);
    }
    ctx.globalAlpha = coreAlpha;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(p.x, p.y, coreSize, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function wrapPoint(p) {
    if (p.x < -40) p.x = W + 40;
    else if (p.x > W + 40) p.x = -40;
    if (p.y < -40) p.y = H + 40;
    else if (p.y > H + 40) p.y = -40;
  }

  function updatePair(pair, dt) {
    var t = time * 0.4 + pair.phase;
    pair.a.x += (pair.a.vx + Math.sin(t) * 0.06) * dt * 60;
    pair.a.y += (pair.a.vy + Math.cos(t) * 0.06) * dt * 60;
    pair.b.x += (pair.b.vx - Math.sin(t) * 0.06) * dt * 60;
    pair.b.y += (pair.b.vy - Math.cos(t) * 0.06) * dt * 60;
    wrapPoint(pair.a);
    wrapPoint(pair.b);
    var dax = pair.a.x - pointer.x;
    var day = pair.a.y - pointer.y;
    var dbx = pair.b.x - pointer.x;
    var dby = pair.b.y - pointer.y;
    pair.observed = pointer.active &&
      (dax * dax + day * day < 16900 || dbx * dbx + dby * dby < 16900);
  }

  function drawSpin(p, spin, alpha) {
    ctx.globalAlpha = Math.min(0.8, alpha * 1.5);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 4 * spin);
    ctx.lineTo(p.x, p.y + 4 * spin);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  }

  function drawPair(pair) {
    var alpha = pair.alpha * (pair.observed ? 2.2 : 1);
    ctx.globalAlpha = Math.min(0.6, alpha);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pair.a.x, pair.a.y);
    ctx.lineTo(pair.b.x, pair.b.y);
    ctx.stroke();
    drawSpin(pair.a, pair.a.spin, alpha);
    drawSpin(pair.b, pair.b.spin, alpha);
    ctx.globalAlpha = 1;
  }

  function updateSlitParticle(sp, dt, slitX, screenX, centerY, slitGap) {
    if (sp.state === 0) {
      sp.x += sp.vx * 1.6 * dt * 60;
      sp.y += sp.vy * dt * 60;
      if (sp.x >= slitX) {
        sp.x = slitX;
        sp.y = centerY + sp.slit * slitGap;
        sp.state = 1;
        sp.targetY = sampleFringe();
      }
    } else if (sp.state === 1) {
      var dx = screenX - sp.x;
      var dy = sp.targetY - sp.y;
      var dist = Math.sqrt(dx * dx + dy * dy) || 1;
      var speed = sp.vx * 2.2 * dt * 60;
      sp.x += (dx / dist) * speed;
      sp.y += (dy / dist) * speed;
      if (sp.x >= screenX - 1) {
        sp.x = screenX;
        sp.y = sp.targetY;
        sp.state = 2;
        sp.hit = 1;
      }
    } else {
      sp.hit -= dt * 1.8;
      if (sp.hit <= 0) {
        sp.x = W * 0.08;
        sp.y = centerY + rand(-4, 4);
        sp.vx = rand(0.6, 1.4);
        sp.vy = rand(-0.05, 0.05);
        sp.slit = Math.random() < 0.5 ? -1 : 1;
        sp.state = 0;
        sp.hit = 0;
      }
    }
  }

  function drawSlitParticle(sp) {
    if (sp.state === 2) {
      ctx.globalAlpha = Math.max(0, sp.hit) * 0.8;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.globalAlpha = sp.alpha;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDoubleSlit(dt) {
    if (!slitParticles.length) return;
    var slitX = W * 0.3;
    var screenX = W * 0.78;
    var centerY = H * 0.5;
    var slitGap = Math.max(18, Math.min(36, H * 0.035));
    var screenTop = H * 0.16;
    var screenBottom = H * 0.84;
    var slitHalf = 6;
    var i;

    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(slitX, screenTop);
    ctx.lineTo(slitX, centerY - slitGap - slitHalf);
    ctx.moveTo(slitX, centerY - slitGap + slitHalf);
    ctx.lineTo(slitX, centerY + slitGap - slitHalf);
    ctx.moveTo(slitX, centerY + slitGap + slitHalf);
    ctx.lineTo(slitX, screenBottom);
    ctx.stroke();

    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.moveTo(screenX, screenTop);
    ctx.lineTo(screenX, screenBottom);
    ctx.stroke();

    var fringeHeight = Math.max(1, (screenBottom - screenTop) / Math.max(1, fringes.length));
    for (i = 0; i < fringes.length; i++) {
      var fr = fringes[i];
      ctx.globalAlpha = 0.06 + fr.intensity * 0.32;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(screenX - 1.5, fr.y, 3, fringeHeight);
    }

    for (i = 0; i < slitParticles.length; i++) {
      var sp = slitParticles[i];
      updateSlitParticle(sp, dt, slitX, screenX, centerY, slitGap);
      drawSlitParticle(sp);
    }
    ctx.globalAlpha = 1;
  }

  function drawTunnel(dt) {
    if (!tunnelParticles.length) return;
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tunnelBarrierX, tunnelTop);
    ctx.lineTo(tunnelBarrierX, tunnelBottom);
    ctx.stroke();
    for (var i = 0; i < tunnelParticles.length; i++) {
      var p = tunnelParticles[i];
      p.x += p.vx * dt * 60;
      if (p.state === 0 && p.x >= tunnelBarrierX) {
        if (Math.random() < 0.35) {
          p.state = 1;
          p.flash = 1;
        } else {
          p.vx = -Math.abs(p.vx);
          p.x = tunnelBarrierX - 2;
        }
      }
      if (p.state === 1 && p.x > tunnelBarrierX + W * 0.08) {
        p.x = rand(W * 0.04, tunnelBarrierX - 8);
        p.y = rand(tunnelTop + 8, tunnelBottom - 8);
        p.vx = rand(0.35, 0.8);
        p.state = 0;
        p.flash = 0;
      }
      if (p.state === 0 && p.x < W * 0.03) {
        p.vx = Math.abs(p.vx);
      }
      if (p.flash > 0) {
        p.flash -= dt * 2;
        ctx.globalAlpha = Math.max(0, p.flash) * 0.6;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6 + (1 - p.flash) * 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(dt) {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    drawDoubleSlit(dt);
    drawTunnel(dt);

    var i;
    for (i = 0; i < pairs.length; i++) {
      updatePair(pairs[i], dt);
      drawPair(pairs[i]);
    }
    for (i = 0; i < particles.length; i++) {
      updateParticle(particles[i], dt);
      drawParticle(particles[i]);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth || 1280;
    H = window.innerHeight || 800;
    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, W, H);
    buildScene();
    draw(0);
  }

  function frame(now) {
    if (!running) return;
    var dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
    lastTime = now;
    time += dt;
    draw(dt);
    rafId = window.requestAnimationFrame(frame);
  }

  function start() {
    if (running || reducedMotion) return;
    running = true;
    lastTime = 0;
    rafId = window.requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function onPointerMove(event) {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;
  }

  function onPointerLeave() {
    pointer.active = false;
  }

  function onVisibility() {
    if (document.hidden) stop();
    else start();
  }

  function init() {
    glowSprite = makeGlowSprite();
    resize();
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("blur", onPointerLeave);
    window.addEventListener("resize", function () {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 120);
    }, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    if (!reducedMotion) start();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
