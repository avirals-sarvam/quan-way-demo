/* Quan Way - Cinematic Gargantua black hole background (demo engine).
   Layer 1 (2D canvas): 2,500 cosmic particles spiral-collapse into a central
   singularity over ~1.9s, explode in a shockwave, briefly align into the
   official Sarvam emblem in saffron-gold for ~0.12s mid-explosion, then tear
   outward into the Keplerian accretion disk.
   Layer 2 (WebGL): a raymarched Schwarzschild (Gargantua) black hole with
   gravitational lensing, a Doppler-beamed fiery accretion disk, a glowing
   photon ring, and a lensed starfield. Fixed camera (no cursor parallax), a
   Replay collapse button, and reduced-motion support. */
(function () {
  "use strict";

  var container = document.getElementById("blackhole-bg");
  var glCanvas = document.getElementById("blackhole-webgl");
  var pCanvas = document.getElementById("blackhole-particles");
  if (!container || !glCanvas || !pCanvas) return;
  if (typeof pCanvas.getContext !== "function") return;
  if (typeof window.requestAnimationFrame !== "function") return;

  var pCtx = pCanvas.getContext("2d");
  if (!pCtx) return;
  glCanvas.textContent = "";
  pCanvas.textContent = "";

  var SAFFRON = "#ff8a1f";
  var GOLD = "#ffd36e";

  // Exact official 4-layer Sarvam logomark paths (261 x 258 viewBox).
  var SARVAM_CORE = "M131.075 111.773C134.299 113.945 137.361 116.453 140.211 119.3C143.062 122.146 145.574 125.203 147.748 128.421L148.139 128.999L147.748 129.577C145.574 132.794 143.061 135.853 140.21 138.699C137.36 141.545 134.297 144.055 131.076 146.226L130.5 146.614L129.923 146.226C126.7 144.054 123.639 141.544 120.788 138.697C117.937 135.852 115.425 132.794 113.251 129.577L112.86 128.999L113.251 128.421C115.426 125.202 117.938 122.145 120.789 119.298C123.64 116.453 126.701 113.943 129.922 111.773L130.499 111.384L131.075 111.773Z";
  var SARVAM_RINGS = [
        "M133.814 3.29606C152.551 10.8826 168.411 24.1969 179.128 41.3367C189.734 58.2984 194.765 78.1479 193.528 98.1037C210.889 108.021 224.721 123.12 233.08 141.295C241.527 159.66 243.953 180.225 240.012 200.052L239.94 200.417L239.647 200.646C223.708 213.079 204.248 220.157 184.046 220.869C164.054 221.573 144.348 216.004 127.684 204.955C110.415 215.032 90.4223 219.462 70.5031 217.614C50.3753 215.746 31.3526 207.565 16.1525 194.239L15.8723 193.994L15.8214 193.625C13.0232 173.605 16.6235 153.213 26.1084 135.362C35.4946 117.696 50.1684 103.414 68.0687 94.5072C67.977 74.5134 74.1377 54.9847 85.6977 38.6584C97.3792 22.1607 113.976 9.77685 133.117 3.27608L133.469 3.15624L133.814 3.29606ZM133.144 14.4895C116.139 21.0731 101.685 32.9328 91.9084 48.3345C82.0575 63.853 77.4808 82.138 78.8594 100.467L78.9139 101.19L78.2436 101.467C61.2516 108.476 46.9775 120.784 37.5445 136.56C28.1827 152.217 24.0869 170.458 25.8511 188.608C40.0552 200.043 57.5522 206.63 75.7785 207.397C94.1431 208.168 112.266 202.989 127.45 192.631L128.049 192.223L128.624 192.665C143.19 203.876 160.986 210.085 179.365 210.366C197.605 210.645 215.45 205.07 230.286 194.468C233.087 176.449 230.044 158.003 221.594 141.836C213.08 125.546 199.535 112.44 182.972 104.469L182.319 104.154L182.415 103.436C184.841 85.2156 181.318 66.6984 172.372 50.6411C163.494 34.7049 149.744 22.0363 133.144 14.4895Z",
        "M216.068 36.004C225.602 53.8294 229.258 74.2119 226.514 94.2394C223.799 114.059 214.952 132.526 201.223 147.062C208.208 165.797 209.163 186.251 203.945 205.564C198.673 225.078 187.368 242.428 171.645 255.133L171.356 255.367L170.983 255.355C150.78 254.699 131.3 247.674 115.328 235.284C99.5215 223.023 87.9514 206.127 82.2276 186.97C62.5108 183.651 44.3179 174.251 30.2018 160.077C15.9379 145.753 6.56587 127.288 3.42404 107.32L3.366 106.952L3.56301 106.636C14.2335 89.467 30.0572 76.1095 48.7733 68.472C67.2948 60.914 87.7111 59.3403 107.163 63.9618C119.896 48.5461 137.133 37.4915 156.467 32.354C176.004 27.1627 196.681 28.2787 215.546 35.5423L215.893 35.6758L216.068 36.004ZM208.386 44.1727C191.109 38.3399 172.413 38.1939 155.041 43.763C137.537 49.3745 122.313 60.4882 111.635 75.4494L111.214 76.0393L110.522 75.8227C92.9827 70.3254 74.1371 70.6389 56.7899 76.7156C39.5733 82.7465 24.7466 94.1345 14.4796 109.205C18.067 127.083 27.2877 143.347 40.7964 155.607C54.4076 167.96 71.6442 175.587 89.9399 177.354L90.661 177.424L90.8196 178.131C94.8284 196.069 104.522 212.235 118.458 224.219C132.289 236.114 149.565 243.259 167.749 244.616C181.439 232.569 190.914 216.453 194.776 198.624C198.669 180.66 196.657 161.92 189.04 145.192L188.739 144.531L189.273 144.041C202.804 131.6 211.956 115.122 215.367 97.0599C218.752 79.1343 216.304 60.5993 208.386 44.1727Z",
        "M49.8937 30.8565C69.1233 24.6236 89.8312 24.6275 109.058 30.8677C128.086 37.0432 144.699 49.0145 156.58 65.0961C176.254 61.5331 196.555 64.2081 214.641 72.7568C232.917 81.3953 247.995 95.589 257.722 113.31L257.901 113.636L257.823 114C253.606 133.769 243.249 151.701 228.232 165.232C213.37 178.622 194.695 187.024 174.828 189.272C168.076 208.092 155.609 224.337 139.163 235.726C122.544 247.233 102.713 253.194 82.5036 252.758L82.1312 252.75L81.8551 252.5C66.8425 238.963 56.492 221.028 52.2826 201.256C48.1171 181.69 50.1766 161.317 58.1633 142.988C45.2408 127.731 37.4066 108.812 35.7671 88.8745C34.1104 68.7279 38.8634 48.5729 49.3469 31.2892L49.5397 30.971L49.8937 30.8565ZM56.576 39.8613C47.7814 55.8359 44.3333 74.2117 46.7445 92.2943C49.174 110.514 57.422 127.463 70.2605 140.617L70.7667 141.136L70.4311 141.779C61.9204 158.07 58.8983 176.675 61.8133 194.823C64.7063 212.834 73.2946 229.44 86.3128 242.209C104.544 241.838 122.182 235.637 136.636 224.508C151.2 213.294 161.753 197.677 166.726 179.982L166.923 179.284L167.647 179.253C186.011 178.478 203.635 171.794 217.894 160.196C232.046 148.685 242.132 132.943 246.681 115.285C237.244 99.6817 223.056 87.5079 206.191 80.5548C189.197 73.5489 170.396 72.2167 152.585 76.7574L151.882 76.9363L151.494 76.3245C141.641 60.8077 127.039 48.8876 109.864 42.3378C92.8194 35.8375 74.1434 34.9715 56.576 39.8613Z"
  ];

  // Sample exact pixel coordinates from the 4 official Sarvam SVG paths via Path2D.
  function sampleSarvamLogo(count) {
    var off = document.createElement("canvas");
    off.width = 261;
    off.height = 258;
    var octx = off.getContext("2d");
    if (!octx || typeof Path2D !== "function") return null;
    octx.clearRect(0, 0, 261, 258);
    octx.fillStyle = "#00ff00";
    for (var r = 0; r < SARVAM_RINGS.length; r++) octx.fill(new Path2D(SARVAM_RINGS[r]));
    octx.fillStyle = "#ff0000";
    octx.fill(new Path2D(SARVAM_CORE));
    var data = octx.getImageData(0, 0, 261, 258).data;
    var ringPts = [];
    var corePts = [];
    for (var y = 0; y < 258; y += 2) {
      for (var x = 0; x < 261; x += 2) {
        var idx = (y * 261 + x) * 4;
        if (data[idx] > 100) {
          corePts.push({ nx: (x - 130.5) / 130.5, ny: (y - 129) / 129, isCore: true });
        } else if (data[idx + 1] > 100) {
          ringPts.push({ nx: (x - 130.5) / 130.5, ny: (y - 129) / 129, isCore: false });
        }
      }
    }
    if (!ringPts.length && !corePts.length) return null;
    var out = [];
    var coreTarget = Math.min(260, Math.floor(count * 0.11));
    for (var i = 0; i < count; i++) {
      var pool = (i < coreTarget && corePts.length) ? corePts : ringPts;
      var pt = pool[Math.floor(Math.random() * pool.length)] || { nx: 0, ny: 0, isCore: false };
      out.push({
        nx: pt.nx + (Math.random() - 0.5) * 0.014,
        ny: pt.ny + (Math.random() - 0.5) * 0.014,
        isCore: pt.isCore
      });
    }
    return out;
  }

  var W = window.innerWidth;
  var H = window.innerHeight;
  var pulse = 0;
  var reducedMotion = false;
  var running = false;
  var rafId = 0;
  var elapsed = 0;
  var lastFrameTime = 0;
  var MAX_DELTA = 0.1;
  var resizeTimer = 0;
  var renderScale = 0.75;

  // ---------- 1. WebGL raymarched Schwarzschild black hole shader ----------
  var gl = glCanvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
  var glReady = false;
  var softwareGL = false;
  var prog = null;
  var uRes, uTime, uEmerge, uFlash, uSteps;

  var VS = `
        attribute vec2 a_pos;
        void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
      `;

  var FS = `
        precision highp float;
        uniform vec2 u_res;
        uniform float u_time;
        uniform float u_emerge;
        uniform float u_flash;
        uniform float u_steps;

        float hash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 3; i++) {
            v += a * noise(p);
            p = rot * p * 2.07;
            a *= 0.5;
          }
          return v;
        }

        float hash3(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float noise3(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float n000 = hash3(i);
          float n100 = hash3(i + vec3(1.0, 0.0, 0.0));
          float n010 = hash3(i + vec3(0.0, 1.0, 0.0));
          float n110 = hash3(i + vec3(1.0, 1.0, 0.0));
          float n001 = hash3(i + vec3(0.0, 0.0, 1.0));
          float n101 = hash3(i + vec3(1.0, 0.0, 1.0));
          float n011 = hash3(i + vec3(0.0, 1.0, 1.0));
          float n111 = hash3(i + vec3(1.0, 1.0, 1.0));
          return mix(
            mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
            mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
            f.z
          );
        }

        float fbm3(vec3 p) {
          return noise3(p);
        }

        vec3 tonemap(vec3 col) {
          col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
          return pow(clamp(col, 0.0, 1.0), vec3(0.95));
        }

        vec3 starfield(vec3 dir) {
          // Seamless 3D direction grid: no atan/asin wrap or pole distortion.
          vec3 grid = dir * 32.0;
          vec3 id = floor(grid);
          vec3 gv = fract(grid) - 0.5;
          float n = hash3(id);
          vec3 col = vec3(0.0);
          if (n > 0.985) {
            vec3 starPos = (vec3(
              hash3(id + vec3(7.1, 1.3, 2.7)),
              hash3(id + vec3(13.7, 4.1, 9.3)),
              hash3(id + vec3(21.3, 5.9, 3.1))
            ) - 0.5) * 0.6;
            float d = length(gv - starPos);
            float twinkle = 0.7 + 0.3 * sin(u_time * 1.8 + n * 80.0);
            float b = smoothstep(0.14, 0.0, d) * twinkle * (n - 0.985) * 66.0;
            vec3 tint = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.88, 0.72), fract(n * 31.7));
            col += tint * b;
          }
          float band = exp(-abs(dir.y + dir.x * 0.22) * 5.0);
          col += vec3(0.038, 0.052, 0.092) * band * fbm3(dir * 3.5);
          return col;
        }

        vec3 blackbody(float temp) {
          vec3 cool = vec3(0.96, 0.24, 0.04);
          vec3 mid  = vec3(1.00, 0.62, 0.20);
          vec3 hot  = vec3(1.00, 0.94, 0.84);
          vec3 blue = vec3(0.86, 0.94, 1.00);
          vec3 c = mix(cool, mid, smoothstep(0.0, 0.45, temp));
          c = mix(c, hot, smoothstep(0.42, 0.82, temp));
          c = mix(c, blue, smoothstep(0.82, 1.15, temp));
          return c;
        }

        void main() {
          vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);

          float roll = 0.0;
          mat2 rMat = mat2(cos(roll), -sin(roll), sin(roll), cos(roll));
          uv = rMat * uv;

          float yaw = 0.0;
          float pitch = 0.155;
          float camDist = 7.35;
          vec3 ro = vec3(sin(yaw) * camDist, sin(pitch) * camDist, -cos(yaw) * camDist);
          vec3 fwd = normalize(-ro);
          vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
          vec3 up = cross(fwd, right);
          vec3 rd = normalize(fwd * 0.90 + right * uv.x + up * uv.y);

          float emerge = clamp(u_emerge, 0.0, 1.0);
          if (emerge <= 0.06) {
            // Collapse phase: only the starfield is visible, so skip the raymarch.
            gl_FragColor = vec4(tonemap(starfield(rd)), 1.0);
            return;
          }
          float rs = 0.98 * (0.20 + 0.80 * emerge);
          float innerR = 1.50 * rs;
          float outerR = 5.50 * rs;

          vec3 pos = ro;
          vec3 vel = rd;
          float h = length(cross(pos, vel));
          float h2 = h * h;

          vec3 accum = vec3(0.0);
          float photonGlow = 0.0;
          bool captured = false;

          for (int i = 0; i < 82; i++) {
            if (float(i) >= u_steps) break;
            float r2 = dot(pos, pos);
            float r = sqrt(r2);

            if (r < rs * 1.01) {
              captured = true;
              break;
            }
            if (r > 18.0 && dot(pos, vel) > 0.0) break;

            float pDist = abs(r - 1.50 * rs);
            float pg = max(0.0, 1.0 - pDist * 3.5);
            photonGlow += pg * pg * pg * 0.014 * emerge;

            float dt = clamp(0.045 + 0.052 * (r - rs), 0.035, 0.34);
            vec3 acc = -1.5 * h2 * pos / (r2 * r2 * r + 1e-4) * (0.12 + 0.88 * emerge);
            vec3 prevPos = pos;
            vel = normalize(vel + acc * dt);
            pos += vel * dt;

            if ((prevPos.y * pos.y <= 0.0) || abs(pos.y) < 0.055) {
              float frac = clamp(abs(prevPos.y) / (abs(prevPos.y - pos.y) + 1e-5), 0.0, 1.0);
              vec3 hit = mix(prevPos, pos, frac);
              float hr = length(hit.xz);

              if (hr > innerR && hr < outerR) {
                float normR = (hr - innerR) / (outerR - innerR);
                float ang = atan(hit.z, hit.x);
                float spin = u_time * (0.58 + 1.38 / pow(hr, 1.1));
                float spiral = ang + spin + 2.4 * log(hr + 0.5);
                // Sample on the unit circle so the atan wrap is continuous.
                vec2 sp = vec2(cos(spiral), sin(spiral));

                float ring = fbm(sp * 1.6 + vec2(hr * 2.6, 0.0));
                float streak = fbm(sp * 3.0 + vec2(hr * 6.5 - u_time * 0.35, 0.0));
                float filament = smoothstep(0.18, 0.92, ring * 0.65 + streak * 0.55);

                float radialFade = smoothstep(0.0, 0.22, normR) * pow(1.0 - normR, 1.72);
                float doppler = clamp(1.0 + 0.70 * (-hit.x / (hr + 1e-4)), 0.30, 1.88);
                float temp = clamp((1.0 - normR * 0.85) * (0.65 + 0.45 * doppler), 0.0, 1.15);

                float weight = (prevPos.y * pos.y <= 0.0) ? 0.58 : 0.07;
                accum += blackbody(temp) * filament * radialFade * doppler * weight * emerge * (1.0 + u_flash * 0.9);
              }
            }
          }

          vec3 col = vec3(0.0);
          if (!captured) col += starfield(normalize(vel));
          col += accum * 1.58;
          col += vec3(1.0, 0.85, 0.64) * pow(photonGlow, 1.32) * 1.72 * (1.0 + u_flash * 1.5);

          float centerGlow = exp(-length(uv) * 5.2) * u_flash;
          col += vec3(1.0, 0.86, 0.66) * centerGlow * 1.45;

          col = tonemap(col);
          gl_FragColor = vec4(col, 1.0);
        }
      `;

  var glInited = false;

  function initGL() {
    if (glInited || !gl) return;
    glInited = true;
    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    }
    var vs = compile(gl.VERTEX_SHADER, VS);
    var fs = compile(gl.FRAGMENT_SHADER, FS);
    if (vs && fs) {
      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.useProgram(prog);
        var buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
        var loc = gl.getAttribLocation(prog, "a_pos");
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        uRes = gl.getUniformLocation(prog, "u_res");
        uTime = gl.getUniformLocation(prog, "u_time");
        uEmerge = gl.getUniformLocation(prog, "u_emerge");
        uFlash = gl.getUniformLocation(prog, "u_flash");
        uSteps = gl.getUniformLocation(prog, "u_steps");
        glReady = true;
        try {
          var dbg = gl.getExtension("WEBGL_debug_renderer_info");
          var rendererName = dbg
            ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
            : gl.getParameter(gl.RENDERER);
          if (/swiftshader|llvmpipe|software|basic render/i.test(String(rendererName))) {
            softwareGL = true;
            renderScale = 0.4;
          }
        } catch (err) {
          /* renderer detection is best-effort */
        }
        resizeWebGL();
      }
    }
  }

  // ---------- 2. 2,500 particles -> Sarvam emblem -> implosion ----------
  var PCOUNT = 2500;
  var logoSamples = sampleSarvamLogo(PCOUNT);
  var particles = [];

  function seedParticles() {
    particles.length = 0;
    var maxR = Math.hypot(W, H) * 0.62;
    for (var i = 0; i < PCOUNT; i++) {
      var s = logoSamples && logoSamples[i] ? logoSamples[i] : { nx: 0, ny: 0, isCore: false };
      var ang = Math.random() * Math.PI * 2;
      var dist = (0.18 + Math.pow(Math.random(), 0.72) * 0.82) * maxR;
      var targetDisk = 0.96 + Math.pow(Math.random(), 1.75) * 3.15;
      particles.push({
        // Initial scattered cosmos position
        sx: Math.cos(ang) * dist,
        sy: Math.sin(ang) * dist,
        // Normalized official Sarvam logo target
        lx: s.nx,
        ly: s.ny,
        isCore: s.isCore,
        // Live position + previous for streaks
        x: W * 0.5 + Math.cos(ang) * dist,
        y: H * 0.36 + Math.sin(ang) * dist,
        px: W * 0.5 + Math.cos(ang) * dist,
        py: H * 0.36 + Math.sin(ang) * dist,
        // Final Keplerian orbit around Gargantua
        ang: Math.atan2(s.ny, s.nx) + (Math.random() - 0.5) * 0.4,
        orbitR: targetDisk,
        orbitSpeed: (0.016 / Math.pow(targetDisk, 1.3)) * (0.8 + Math.random() * 0.45),
        size: s.isCore ? (1.15 + Math.random() * 1.1) : (0.75 + Math.random() * 1.35),
        jitter: Math.random(),
        zOff: (Math.random() - 0.5) * 0.16
      });
    }
  }

  function resizeWebGL() {
    var glDpr = Math.min(window.devicePixelRatio || 1, 1.0) * renderScale;
    glCanvas.width = Math.max(1, Math.floor(W * glDpr));
    glCanvas.height = Math.max(1, Math.floor(H * glDpr));
    if (glReady) gl.viewport(0, 0, glCanvas.width, glCanvas.height);
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    resizeWebGL();
    var pDpr = Math.min(window.devicePixelRatio || 1, 1.0);
    pCanvas.width = Math.max(1, Math.floor(W * pDpr));
    pCanvas.height = Math.max(1, Math.floor(H * pDpr));
    pCtx.setTransform(pDpr, 0, 0, pDpr, 0, 0);
  }

  function smoothstep(a, b, x) {
    var t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  var tilt = 0.25;
  var roll = 0.0;
  var cosR = Math.cos(roll), sinR = Math.sin(roll);

  // Batched particle drawing: 16 color buckets x 2 size classes, reused each
  // frame so the 2,500 particles cost ~32 draw calls instead of 2,500.
  var BUCKET_COUNT = 32;
  var fillBuckets = [];
  var strokeBuckets = [];
  for (var bucketInit = 0; bucketInit < BUCKET_COUNT; bucketInit++) {
    fillBuckets.push([]);
    strokeBuckets.push([]);
  }
  var bucketColors = new Array(16);

  function drawFallback(emerge) {
    // 2D fallback when WebGL is unavailable: black shadow + glowing disk.
    var cx = W * 0.5;
    var cy = H * 0.36;
    var R = Math.min(W, H) * 0.115 * (0.35 + 0.65 * emerge);
    var diskR = R * 5.5;
    pCtx.save();
    pCtx.globalCompositeOperation = "lighter";
    var grad = pCtx.createRadialGradient(cx, cy, R * 0.95, cx, cy, diskR);
    grad.addColorStop(0, "rgba(255, 236, 200, " + (0.85 * emerge).toFixed(3) + ")");
    grad.addColorStop(0.35, "rgba(255, 150, 50, " + (0.55 * emerge).toFixed(3) + ")");
    grad.addColorStop(1, "rgba(255, 80, 10, 0)");
    pCtx.fillStyle = grad;
    pCtx.beginPath();
    pCtx.ellipse(cx, cy, diskR, diskR * 0.24, roll, 0, Math.PI * 2);
    pCtx.fill();
    pCtx.restore();
    pCtx.fillStyle = "#000000";
    pCtx.beginPath();
    pCtx.arc(cx, cy, R, 0, Math.PI * 2);
    pCtx.fill();
    pCtx.strokeStyle = "rgba(255, 226, 180, " + (0.9 * emerge).toFixed(3) + ")";
    pCtx.lineWidth = Math.max(1, R * 0.03);
    pCtx.beginPath();
    pCtx.arc(cx, cy, R * 1.02, 0, Math.PI * 2);
    pCtx.stroke();
  }

  function renderAt(t) {
    pulse *= 0.92;

    // Subliminal Easter-egg timeline:
    // 0.00 -> 1.90s: pure spiral gravitational collapse into a pinpoint singularity.
    // 1.90 -> 2.40s: violent outward explosion; around t = 2.11s (~0.12s blink)
    //                the blast particles briefly align into the exact Sarvam emblem.
    // 1.92 -> 3.35s: raymarched Gargantua black hole erupts from the blast.
    var collapseEnd = 1.90;
    var easterPeak = 2.11;
    var logoFlash = Math.exp(-Math.pow((t - easterPeak) / 0.078, 2.0));
    var bhEmerge = smoothstep(1.92, 3.25, t);
    var settle = smoothstep(2.20, 3.45, t);
    var flashPeak =
      Math.exp(-Math.pow((t - 1.94) / 0.24, 2.0)) * 1.35 +
      logoFlash * 0.35 +
      pulse * 0.65;

    // Render WebGL raymarched Gargantua black hole.
    if (glReady) {
      gl.uniform2f(uRes, glCanvas.width, glCanvas.height);
      gl.uniform1f(uTime, t);
      gl.uniform1f(uEmerge, bhEmerge);
      gl.uniform1f(uFlash, flashPeak);
      gl.uniform1f(uSteps, softwareGL ? 24.0 : QUALITY_TIERS[qualityTier].steps);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // Render particle collapse -> explosive Easter-egg flash -> accretion streams.
    pCtx.clearRect(0, 0, W, H);
    if (!glReady) drawFallback(bhEmerge);

    var cx = W * 0.5;
    var cy = H * 0.36;
    var logoScale = Math.min(W, H) * (0.21 + Math.max(0, t - collapseEnd) * 0.32);
    var diskBaseR = Math.min(W, H) * 0.115;

    pCtx.globalCompositeOperation = "lighter";

    // Soft saffron glow behind the emblem during the ~0.12s flash.
    if (logoFlash > 0.18) {
      var glowR = logoScale * 1.15;
      var glow = pCtx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
      glow.addColorStop(0, "rgba(255, 200, 120, " + (0.16 * logoFlash).toFixed(3) + ")");
      glow.addColorStop(0.55, "rgba(255, 150, 60, " + (0.08 * logoFlash).toFixed(3) + ")");
      glow.addColorStop(1, "rgba(255, 120, 30, 0)");
      pCtx.fillStyle = glow;
      pCtx.beginPath();
      pCtx.arc(cx, cy, glowR, 0, Math.PI * 2);
      pCtx.fill();
    }

    // Expanding relativistic shockwave ring at explosion.
    if (t > 1.88 && t < 3.45) {
      var st = (t - 1.88) / 1.57;
      var ringR = diskBaseR * (0.18 + st * 5.8);
      var alpha = (1.0 - st) * 0.68;
      pCtx.strokeStyle = "rgba(255, 220, 168, " + alpha.toFixed(3) + ")";
      pCtx.lineWidth = 2.8 * (1.0 - st) + 0.5;
      pCtx.beginPath();
      pCtx.arc(cx, cy, ringR, 0, Math.PI * 2);
      pCtx.stroke();
    }

    var particlePresence = 1.0 - settle * 0.56;

    // Phase-2 blast values are identical for every particle; hoist the trig out
    // of the 2,500-particle loop.
    var phase2Snap = Math.pow(smoothstep(collapseEnd, 2.13, t), 0.58);
    var phase2Spin = (t - collapseEnd) * 0.28;
    var phase2Cos = Math.cos(phase2Spin), phase2Sin = Math.sin(phase2Spin);

    // Precompute the color strings once per frame instead of per particle.
    var flashA = Math.min(1.0, 0.55 + logoFlash * 0.45).toFixed(3);
    bucketColors[0] = "rgba(255, 248, 232, " + flashA + ")";
    bucketColors[1] = "rgba(255, 132, 48, " + flashA + ")";
    bucketColors[2] = "rgba(255, 171, 74, " + flashA + ")";
    bucketColors[3] = "rgba(255, 210, 100, " + flashA + ")";
    var collapseA = (0.26 + smoothstep(0.2, collapseEnd, t) * 0.62).toFixed(3);
    bucketColors[4] = "rgba(255, 212, 160, " + collapseA + ")";
    bucketColors[5] = "rgba(175, 214, 255, " + collapseA + ")";
    for (var level = 0; level < 4; level++) {
      var dop = 0.10 + 0.90 * (level / 3);
      var a3 = ((0.15 + 0.40 * dop) * particlePresence).toFixed(3);
      bucketColors[8 + level] = "rgba(255, 210, 155, " + a3 + ")";
      bucketColors[12 + level] = "rgba(190, 222, 255, " + a3 + ")";
    }

    for (var i = 0; i < PCOUNT; i++) {
      var p = particles[i];
      p.px = p.x;
      p.py = p.y;

      // Final Keplerian Gargantua accretion disk orbit.
      p.ang += p.orbitSpeed * (1.0 + (1.0 - settle) * 2.5 + pulse * 2.0);
      var dRad = diskBaseR * p.orbitR * (1.0 - pulse * 0.08);
      var ox = Math.cos(p.ang) * dRad;
      var oy = Math.sin(p.ang) * dRad * tilt + p.zOff * diskBaseR;
      var fx = ox * cosR - oy * sinR;
      var fy = ox * sinR + oy * cosR;

      var rx, ry;
      if (t < collapseEnd) {
        // Phase 1: scattered cosmic particles spiral-collapse into a pinpoint singularity.
        var f = smoothstep(p.jitter * 0.25, collapseEnd, t);
        var ease = f * f * f;
        var twist = ease * (5.6 + p.jitter * 2.4);
        var ct = Math.cos(twist), stw = Math.sin(twist);
        var shrink = 1.0 - ease * 0.985;
        rx = (p.sx * ct - p.sy * stw) * shrink;
        ry = (p.sx * stw + p.sy * ct) * shrink;
      } else if (t < 2.24) {
        // Phase 2: explosive outward blast passing through the Sarvam emblem at ~2.11s.
        var lx = (p.lx * phase2Cos - p.ly * phase2Sin) * logoScale;
        var ly = (p.lx * phase2Sin + p.ly * phase2Cos) * logoScale;
        rx = lx * phase2Snap;
        ry = ly * phase2Snap;
      } else {
        // Phase 3: emblem shatters and flies outward into the orbiting accretion disk.
        var fly = smoothstep(2.20, 3.25 + p.jitter * 0.38, t);
        var spinOut2 = (2.24 - collapseEnd) * 0.28 + fly * 1.9;
        var cL2 = Math.cos(spinOut2), sL2 = Math.sin(spinOut2);
        var lx2 = (p.lx * cL2 - p.ly * sL2) * logoScale;
        var ly2 = (p.lx * sL2 + p.ly * cL2) * logoScale;
        var burst = 1.0 + Math.sin(fly * Math.PI) * (0.45 + p.jitter * 0.35);
        rx = (lx2 * burst) * (1.0 - fly) + fx * fly;
        ry = (ly2 * burst) * (1.0 - fly) + fy * fly;
      }

      p.x = cx + rx;
      p.y = cy + ry;

      var bucket;
      if (logoFlash > 0.18) {
        // Split-second saffron-gold Easter-egg flash mid-explosion.
        bucket = p.isCore ? 0 : (1 + Math.min(2, (p.jitter * 3) | 0));
      } else if (t < collapseEnd) {
        bucket = p.jitter > 0.38 ? 4 : 5;
      } else {
        var doppler = 0.55 + 0.45 * (-Math.cos(p.ang));
        var dopLevel = Math.max(0, Math.min(3, ((doppler - 0.10) * 3.33) | 0));
        bucket = (p.jitter > 0.32 ? 8 : 12) + dopLevel;
      }
      var sizeClass = p.size < 1.2 ? 0 : 16;
      var slot = bucket + sizeClass;

      var speedSq = (p.x - p.px) * (p.x - p.px) + (p.y - p.py) * (p.y - p.py);
      if (speedSq > 2.5 && logoFlash < 0.55 && t < 3.45) {
        var streak = strokeBuckets[slot];
        streak.push(p.px, p.py, p.x, p.y);
      } else {
        var dots = fillBuckets[slot];
        var sz = logoFlash > 0.35 ? p.size * 1.6 : p.size;
        dots.push(p.x, p.y, sz);
      }
    }

    for (var b = 0; b < BUCKET_COUNT; b++) {
      var dots = fillBuckets[b];
      if (dots.length) {
        pCtx.fillStyle = bucketColors[b & 15];
        pCtx.beginPath();
        for (var k = 0; k < dots.length; k += 3) {
          pCtx.rect(dots[k], dots[k + 1], dots[k + 2], dots[k + 2]);
        }
        pCtx.fill();
        dots.length = 0;
      }
      var streaks = strokeBuckets[b];
      if (streaks.length) {
        pCtx.strokeStyle = bucketColors[b & 15];
        pCtx.lineWidth = b >= 16 ? 1.5 : 0.95;
        pCtx.beginPath();
        for (var k2 = 0; k2 < streaks.length; k2 += 4) {
          pCtx.moveTo(streaks[k2], streaks[k2 + 1]);
          pCtx.lineTo(streaks[k2 + 2], streaks[k2 + 3]);
        }
        pCtx.stroke();
        streaks.length = 0;
      }
    }
    pCtx.globalCompositeOperation = "source-over";
  }

  // Frame pacing: measure the display refresh interval once, then render every
  // N vsyncs so frames are evenly spaced on 60/75/90/120/144/165/240 Hz panels.
  // A fixed 30 fps modulo cap alternates 2/3 vsyncs on 75 Hz and 144 Hz, which
  // reads as judder. Quality drops automatically if frames start missing.
  var QUALITY_TIERS = [
    { scale: 0.85, steps: 72 },
    { scale: 0.75, steps: 64 },
    { scale: 0.62, steps: 52 },
    { scale: 0.5, steps: 40 },
    { scale: 0.4, steps: 30 }
  ];
  var qualityTier = 1;
  var refreshMs = 1000 / 60;
  var ticksPerFrame = 2;
  var tickCount = 0;
  var lastRenderNow = 0;
  var slowFrames = 0;
  var fastFrames = 0;
  var lastDropAt = 0;

  function computeTicksPerFrame(ms) {
    // Pick an integer number of vsyncs per frame near 30 fps. Snap to the
    // nearest integer when the refresh rate is a near multiple of 30 (59.94 Hz
    // stays at 30 fps), otherwise round down so 75 Hz gets 37.5 fps and 144 Hz
    // gets 36 fps instead of dropping to 25/28.8 fps.
    var ratio = (1000 / ms) / 30;
    var nearest = Math.round(ratio);
    if (Math.abs(ratio - nearest) < 0.05) return Math.max(1, nearest);
    return Math.max(1, Math.floor(ratio));
  }

  function measureRefresh(callback) {
    var samples = [];
    var prev = 0;
    var count = 0;
    function probe(now) {
      if (prev) samples.push(now - prev);
      prev = now;
      count++;
      if (count < 14) {
        window.requestAnimationFrame(probe);
        return;
      }
      samples.sort(function (a, b) { return a - b; });
      var median = samples[Math.floor(samples.length / 2)] || 16.67;
      if (median > 4 && median < 50) refreshMs = median;
      ticksPerFrame = computeTicksPerFrame(refreshMs);
      callback();
    }
    window.requestAnimationFrame(probe);
  }

  function setQualityTier(tier) {
    qualityTier = Math.max(0, Math.min(QUALITY_TIERS.length - 1, tier));
    renderScale = QUALITY_TIERS[qualityTier].scale;
    if (glReady) resizeWebGL();
  }

  function adaptQuality(now) {
    if (softwareGL) return;
    var expected = ticksPerFrame * refreshMs;
    if (lastRenderNow) {
      var interval = now - lastRenderNow;
      if (interval > expected * 1.45) {
        slowFrames++;
        fastFrames = 0;
      } else if (interval < expected * 1.15) {
        fastFrames++;
        slowFrames = 0;
      } else {
        slowFrames = 0;
      }
    }
    lastRenderNow = now;
    if (slowFrames >= 8) {
      slowFrames = 0;
      fastFrames = 0;
      lastDropAt = now;
      if (qualityTier < QUALITY_TIERS.length - 1) {
        setQualityTier(qualityTier + 1);
      } else if (ticksPerFrame < 6) {
        ticksPerFrame += 1;
      }
    } else if (fastFrames >= 240 && qualityTier > 0 && now - lastDropAt > 30000) {
      fastFrames = 0;
      setQualityTier(qualityTier - 1);
    }
  }

  function frame(now) {
    if (!running) return;
    rafId = window.requestAnimationFrame(frame);
    tickCount++;
    if (tickCount < ticksPerFrame) return;
    tickCount = 0;
    if (!glInited) initGL();
    // Start the clock after shader compilation and advance by a clamped delta
    // so a slow first frame or tab switch cannot skip the intro timeline.
    if (!lastFrameTime) lastFrameTime = now;
    var dt = Math.min(Math.max(0, (now - lastFrameTime) * 0.001), MAX_DELTA);
    lastFrameTime = now;
    elapsed += dt;
    renderAt(elapsed);
    adaptQuality(now);
  }

  function start() {
    if (running || reducedMotion) return;
    running = true;
    tickCount = 0;
    lastFrameTime = 0;
    lastRenderNow = 0;
    slowFrames = 0;
    fastFrames = 0;
    rafId = window.requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function replay() {
    if (reducedMotion) return;
    pulse = 0;
    elapsed = 0;
    lastFrameTime = 0;
    lastRenderNow = 0;
    tickCount = 0;
    slowFrames = 0;
    fastFrames = 0;
    seedParticles();
    if (!running) start();
  }

  function renderStatic() {
    stop();
    renderAt(2.11);
  }

  function onVisibility() {
    if (document.hidden) {
      stop();
    } else if (!reducedMotion) {
      start();
    }
  }

  function onResize() {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      resize();
      seedParticles();
      lastRenderNow = 0;
      tickCount = 0;
      slowFrames = 0;
      fastFrames = 0;
      if (reducedMotion) renderStatic();
    }, 120);
  }

  function applyMotionPreference() {
    var replayBtn = document.getElementById("blackhole-replay");
    if (replayBtn) replayBtn.hidden = reducedMotion;
    if (reducedMotion) {
      renderStatic();
    } else {
      start();
    }
  }

  function init() {
    reducedMotion = typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderScale = QUALITY_TIERS[qualityTier].scale;
    resize();
    seedParticles();
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    var replayBtn = document.getElementById("blackhole-replay");
    if (replayBtn) {
      replayBtn.addEventListener("click", replay);
      if (reducedMotion) replayBtn.hidden = true;
    }
    if (typeof window.matchMedia === "function") {
      var mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", function (ev) {
          reducedMotion = !!ev.matches;
          applyMotionPreference();
        });
      }
    }
    if (reducedMotion) {
      renderStatic();
    } else {
      measureRefresh(start);
    }
  }

  init();
})();
