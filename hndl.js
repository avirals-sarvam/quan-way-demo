"use strict";

(function () {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const REDUCED_MOTION = typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function svgEl(tag, attrs, text) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const key of Object.keys(attrs)) {
        if (attrs[key] === undefined || attrs[key] === null) continue;
        node.setAttribute(key, String(attrs[key]));
      }
    }
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function setStatus(node, message, kind) {
    if (!node) return;
    node.textContent = message || "";
    node.className = "status-line" + (kind ? " is-" + kind : "");
  }

  function fetchJson(url) {
    return fetch(url).then(function (response) {
      return response
        .json()
        .catch(function () {
          return {};
        })
        .then(function (payload) {
          if (!response.ok) {
            const code = payload && typeof payload.error === "string" && payload.error
              ? payload.error
              : "HTTP " + response.status;
            const err = new Error(code);
            err.status = response.status;
            throw err;
          }
          return payload;
        });
    });
  }

  function fmtBytes(value) {
    if (typeof value !== "number" || !isFinite(value)) return "-";
    return value.toLocaleString("en-IN") + " B";
  }

  function packetRadius(bytes) {
    if (typeof bytes !== "number" || !isFinite(bytes) || bytes <= 0) return 5;
    return clamp(4 + Math.sqrt(bytes) * 0.18, 4, 15);
  }

  function findAlgorithm(algorithms, id) {
    for (const alg of algorithms) {
      if (alg && alg.id === id) return alg;
    }
    return null;
  }

  const state = {
    data: null,
    algorithms: [],
    algorithmId: null,
    lastAlgorithmId: null,
    playing: !REDUCED_MOTION,
    speed: 1,
    migrated: false,
    refs: {},
  };

  function nodeIcon(id) {
    const icon = svgEl("g", { class: "hndl-node-icon", "aria-hidden": "true" });
    if (id === "client") {
      icon.appendChild(svgEl("rect", { x: -22, y: -18, width: 44, height: 28, rx: 4 }));
      icon.appendChild(svgEl("rect", { x: -28, y: 12, width: 56, height: 6, rx: 3 }));
    } else if (id === "server") {
      icon.appendChild(svgEl("rect", { x: -24, y: -22, width: 48, height: 18, rx: 4 }));
      icon.appendChild(svgEl("rect", { x: -24, y: 2, width: 48, height: 18, rx: 4 }));
      icon.appendChild(svgEl("circle", { cx: -14, cy: -13, r: 3 }));
      icon.appendChild(svgEl("circle", { cx: -14, cy: 11, r: 3 }));
    } else if (id === "attacker") {
      icon.appendChild(svgEl("circle", { cx: 0, cy: -14, r: 11 }));
      icon.appendChild(svgEl("path", { d: "M -22 18 Q 0 -2 22 18 Z" }));
    } else if (id === "vault") {
      icon.appendChild(svgEl("rect", { x: -26, y: -24, width: 52, height: 48, rx: 8 }));
      icon.appendChild(svgEl("circle", { cx: 0, cy: 0, r: 13 }));
      icon.appendChild(svgEl("line", { x1: -8, y1: 0, x2: 8, y2: 0 }));
      icon.appendChild(svgEl("line", { x1: 0, y1: -8, x2: 0, y2: 8 }));
    } else if (id === "quantum") {
      icon.appendChild(svgEl("rect", { x: -30, y: -30, width: 60, height: 60, rx: 8 }));
      icon.appendChild(svgEl("rect", { x: -16, y: -16, width: 32, height: 32, rx: 4 }));
      for (const y of [-18, 0, 18]) {
        icon.appendChild(svgEl("line", { x1: -38, y1: y, x2: -30, y2: y }));
        icon.appendChild(svgEl("line", { x1: 30, y1: y, x2: 38, y2: y }));
      }
    }
    return icon;
  }

  function buildStage() {
    const container = document.getElementById("hndl-stage");
    if (!container) return;
    clear(container);
    container.classList.add("hndl-stage");

    const svg = svgEl("svg", {
      class: "hndl-svg",
      viewBox: "0 0 960 420",
      role: "img",
      "aria-labelledby": "hndl-svg-title hndl-svg-desc",
    });
    svg.appendChild(svgEl("title", { id: "hndl-svg-title" }, "Harvest Now, Decrypt Later"));
    svg.appendChild(svgEl("desc", { id: "hndl-svg-desc" },
      "A client sends traffic to a server. An attacker captures and stores the encrypted traffic in a vault, then waits for a quantum computer to decrypt it later."));

    const defs = svgEl("defs");
    const marker = svgEl("marker", {
      id: "hndl-arrow",
      viewBox: "0 0 10 10",
      refX: "8",
      refY: "5",
      markerWidth: "6",
      markerHeight: "6",
      orient: "auto-start-reverse",
    });
    marker.appendChild(svgEl("path", { d: "M 0 0 L 10 5 L 0 10 z", class: "hndl-arrow-head" }));
    defs.appendChild(marker);
    svg.appendChild(defs);

    const grid = svgEl("g", { class: "hndl-grid", "aria-hidden": "true" });
    for (let x = 60; x <= 900; x += 60) {
      grid.appendChild(svgEl("line", { x1: x, y1: 20, x2: x, y2: 380 }));
    }
    for (let y = 40; y <= 380; y += 60) {
      grid.appendChild(svgEl("line", { x1: 20, y1: y, x2: 940, y2: y }));
    }
    svg.appendChild(grid);

    const links = svgEl("g", { class: "hndl-links", "aria-hidden": "true" });
    const linkDefs = [
      { id: "cs", d: "M 150 150 L 286 150" },
      { id: "sa", d: "M 390 130 L 526 94" },
      { id: "av", d: "M 630 90 L 746 90" },
      { id: "vq", d: "M 800 130 L 800 251" },
    ];
    for (const def of linkDefs) {
      links.appendChild(svgEl("path", {
        class: "hndl-link hndl-link--" + def.id,
        d: def.d,
        "marker-end": "url(#hndl-arrow)",
      }));
    }
    svg.appendChild(links);

    const packetGroup = svgEl("g", { class: "hndl-packets", "aria-hidden": "true" });
    const packetDefs = [
      { id: "cs", cx: 150, cy: 150 },
      { id: "sa", cx: 390, cy: 130 },
      { id: "av", cx: 630, cy: 90 },
      { id: "vq", cx: 800, cy: 130 },
    ];
    const packets = [];
    for (const def of packetDefs) {
      for (let i = 0; i < 2; i++) {
        const delayClass = i === 1 ? " hndl-packet--delay" : "";
        const glow = svgEl("circle", {
          class: "hndl-packet hndl-packet-glow hndl-packet--" + def.id + delayClass,
          cx: def.cx,
          cy: def.cy,
          r: 10,
        });
        packetGroup.appendChild(glow);
        const packet = svgEl("circle", {
          class: "hndl-packet hndl-packet--" + def.id + delayClass,
          cx: def.cx,
          cy: def.cy,
          r: 5,
        });
        packetGroup.appendChild(packet);
        packets.push({ node: packet, link: def.id });
      }
    }
    svg.appendChild(packetGroup);

    const labelGroup = svgEl("g", { class: "hndl-packet-labels", "aria-hidden": "true" });
    const packetLabels = {};
    const labelDefs = [
      { id: "cs", x: 220, y: 132, anchor: "middle" },
      { id: "sa", x: 458, y: 92, anchor: "middle" },
      { id: "av", x: 688, y: 72, anchor: "middle" },
      { id: "vq", x: 816, y: 190, anchor: "start" },
    ];
    for (const def of labelDefs) {
      const text = svgEl("text", {
        class: "hndl-packet-label hndl-packet-label--" + def.id,
        x: def.x,
        y: def.y,
        "text-anchor": def.anchor,
      }, "");
      labelGroup.appendChild(text);
      packetLabels[def.id] = text;
    }
    svg.appendChild(labelGroup);

    const nodesGroup = svgEl("g", { class: "hndl-nodes" });

    function makeNode(id, x, y, label, sublabel) {
      const g = svgEl("g", {
        class: "hndl-node hndl-node--" + id,
        transform: "translate(" + x + " " + y + ")",
      });
      g.appendChild(svgEl("rect", { class: "hndl-node-box", x: -50, y: -40, width: 100, height: 80, rx: 12 }));
      g.appendChild(nodeIcon(id));
      const labelText = svgEl("text", {
        class: "hndl-node-label",
        x: 0,
        y: 58,
        "text-anchor": "middle",
      }, label);
      g.appendChild(labelText);
      let subText = null;
      if (sublabel) {
        subText = svgEl("text", {
          class: "hndl-node-sub",
          x: 0,
          y: 74,
          "text-anchor": "middle",
        }, sublabel);
        g.appendChild(subText);
      }
      nodesGroup.appendChild(g);
      return { group: g, label: labelText, sub: subText };
    }

    const client = makeNode("client", 100, 150, "Client", "Today's traffic");
    const server = makeNode("server", 340, 150, "Server", "TLS / signatures");
    const attacker = makeNode("attacker", 580, 90, "Attacker", "Harvest now");
    const vault = makeNode("vault", 800, 90, "Vault", "Store ciphertext");
    const quantum = makeNode("quantum", 800, 300, "Quantum computer", "2036: decrypt later");

    const shield = svgEl("g", { class: "hndl-shield", transform: "translate(34 -30)", "aria-hidden": "true" });
    shield.appendChild(svgEl("path", { d: "M 0 -16 L 14 -11 L 14 2 Q 14 13 0 19 Q -14 13 -14 2 L -14 -11 Z" }));
    shield.appendChild(svgEl("path", { class: "hndl-shield-check", d: "M -6 1 L -1 6 L 7 -4" }));
    vault.group.appendChild(shield);

    const failBadge = svgEl("g", { class: "hndl-fail-badge", "aria-hidden": "true" });
    failBadge.appendChild(svgEl("rect", { x: -46, y: -68, width: 92, height: 22, rx: 11 }));
    failBadge.appendChild(svgEl("text", { x: 0, y: -53, "text-anchor": "middle" }, "SHOR FAILS"));
    quantum.group.appendChild(failBadge);

    svg.appendChild(nodesGroup);
    container.appendChild(svg);

    const caption = el("p", "hndl-stage-caption");
    caption.setAttribute("role", "status");
    caption.setAttribute("aria-live", "polite");
    container.appendChild(caption);

    state.refs = {
      container: container,
      svg: svg,
      packets: packets,
      packetLabels: packetLabels,
      client: client,
      server: server,
      attacker: attacker,
      vault: vault,
      quantum: quantum,
      caption: caption,
    };
  }

  function renderTimeline(data) {
    const timelineNode = document.getElementById("hndl-timeline");
    if (!timelineNode) return;
    clear(timelineNode);

    const timeline = data.timeline || {};
    const harvestYear = typeof timeline.harvest_year === "number" ? timeline.harvest_year : 2026;
    const decryptYear = typeof timeline.decrypt_year === "number" ? timeline.decrypt_year : 2036;
    const minYear = Math.min(harvestYear, decryptYear);
    const maxYear = Math.max(harvestYear, decryptYear);
    const span = Math.max(1, maxYear - minYear);

    const bar = el("div", "hndl-timeline-bar");
    bar.setAttribute("aria-label", "Timeline from " + minYear + " to " + maxYear);

    const track = el("div", "hndl-timeline-track");
    track.appendChild(el("div", "hndl-timeline-fill"));
    bar.appendChild(track);

    const markers = [
      { year: harvestYear, label: "Harvest", kind: "harvest" },
      { year: timeline.deprecation_year, label: "NIST deprecates RSA/ECC", kind: "deprecation" },
      { year: timeline.disallow_year, label: "NIST disallows RSA/ECC", kind: "disallow" },
      { year: decryptYear, label: "Decrypt later", kind: "decrypt" },
    ];
    for (const marker of markers) {
      if (typeof marker.year !== "number" || !isFinite(marker.year)) continue;
      const pct = clamp(((marker.year - minYear) / span) * 100, 0, 100);
      const item = el("div", "hndl-timeline-marker hndl-timeline-marker--" + marker.kind);
      item.style.setProperty("left", pct.toFixed(2) + "%");
      item.appendChild(el("span", "hndl-timeline-dot"));
      item.appendChild(el("span", "hndl-timeline-year", String(marker.year)));
      item.appendChild(el("span", "hndl-timeline-label", marker.label));
      bar.appendChild(item);
    }
    timelineNode.appendChild(bar);

    const phases = Array.isArray(data.phases) ? data.phases : [];
    if (phases.length) {
      const phaseGrid = el("div", "hndl-phases");
      for (const phase of phases) {
        const card = el("div", "hndl-phase-card");
        card.appendChild(el("h3", "hndl-phase-title", phase.title || phase.id || "Phase"));
        if (phase.detail) card.appendChild(el("p", "hndl-phase-detail", phase.detail));
        phaseGrid.appendChild(card);
      }
      timelineNode.appendChild(phaseGrid);
    }

    const steps = Array.isArray(data.attack_steps) ? data.attack_steps : [];
    if (steps.length) {
      const stepList = el("ol", "hndl-attack-steps");
      for (const step of steps) {
        const li = el("li", "hndl-step");
        li.appendChild(el("span", "hndl-step-title", step.title || step.id || "Step"));
        if (step.detail) li.appendChild(el("span", "hndl-step-detail", step.detail));
        stepList.appendChild(li);
      }
      timelineNode.appendChild(stepList);
    }
  }

  function statCard(label, value, kind) {
    const card = el("div", "hndl-detail-card" + (kind ? " hndl-detail-card--" + kind : ""));
    card.appendChild(el("span", "hndl-detail-label", label));
    card.appendChild(el("span", "hndl-detail-value", value));
    return card;
  }

  function renderDetail() {
    const detailNode = document.getElementById("hndl-detail");
    if (!detailNode || !state.data) return;
    clear(detailNode);

    const algorithms = state.algorithms;
    const selected = findAlgorithm(algorithms, state.algorithmId);
    const kem = findAlgorithm(algorithms, "ml-kem-768");
    const dsa = findAlgorithm(algorithms, "ml-dsa-65");
    const migrated = state.migrated;
    const isProtected = migrated || (selected && selected.quantum_safe === true);

    const head = el("div", "hndl-detail-head");
    const title = migrated
      ? (state.data.migration_effect && state.data.migration_effect.title) || "Migrate to ML-KEM-768 / ML-DSA-65"
      : selected ? selected.name : "Algorithm";
    head.appendChild(el("h3", "hndl-detail-title", title));

    const badges = el("div", "badge-row");
    if (migrated) {
      badges.appendChild(el("span", "badge badge-ready", "Protected"));
      badges.appendChild(el("span", "badge badge-info", "Post-quantum"));
    } else if (selected) {
      badges.appendChild(el("span", "badge " + (selected.quantum_safe ? "badge-ready" : "badge-blocked"),
        selected.quantum_safe ? "Quantum-safe" : "Quantum-vulnerable"));
      if (selected.kind) badges.appendChild(el("span", "badge badge-muted", String(selected.kind).replace(/_/g, " ")));
    }
    head.appendChild(badges);
    detailNode.appendChild(head);

    const grid = el("div", "hndl-detail-grid");

    if (migrated) {
      if (kem) {
        grid.appendChild(statCard("ML-KEM-768 ciphertext", fmtBytes(kem.ciphertext_bytes), "ok"));
        grid.appendChild(statCard("ML-KEM-768 public key", fmtBytes(kem.public_key_bytes)));
      } else {
        grid.appendChild(statCard("ML-KEM-768 ciphertext", "1,088 B", "ok"));
      }
      if (dsa) {
        grid.appendChild(statCard("ML-DSA-65 signature", fmtBytes(dsa.signature_bytes), "ok"));
        grid.appendChild(statCard("ML-DSA-65 public key", fmtBytes(dsa.public_key_bytes)));
      } else {
        grid.appendChild(statCard("ML-DSA-65 signature", "3,309 B", "ok"));
      }
      grid.appendChild(statCard("Quantum computer", "Shor fails", "ok"));
      grid.appendChild(statCard("State", "Protected", "ok"));
    } else if (selected) {
      grid.appendChild(statCard("Public key", fmtBytes(selected.public_key_bytes)));
      grid.appendChild(statCard("Ciphertext", fmtBytes(selected.ciphertext_bytes)));
      grid.appendChild(statCard("Signature", fmtBytes(selected.signature_bytes)));
      grid.appendChild(statCard(
        "Estimated break year",
        selected.estimated_break_year === null || selected.estimated_break_year === undefined
          ? "Not broken by Shor"
          : String(selected.estimated_break_year),
        selected.quantum_safe ? "ok" : "warn"
      ));
      grid.appendChild(statCard("Migration", selected.migration || "None required", selected.quantum_safe ? "ok" : ""));
    }
    grid.classList.add("hndl-detail-grid--" + grid.children.length);
    detailNode.appendChild(grid);

    if (isProtected) {
      const note = el("p", "hndl-protected-note");
      note.appendChild(el("strong", null, "Protected. "));
      note.appendChild(document.createTextNode("Shor's algorithm does not break ML-KEM/ML-DSA."));
      detailNode.appendChild(note);
    } else if (selected) {
      const warn = el("p", "hndl-warn-note");
      warn.appendChild(el("strong", null, "Harvest now, decrypt later. "));
      warn.appendChild(document.createTextNode(
        "Traffic captured today can be decrypted once a cryptographically relevant quantum computer exists. Migrate to " +
        (selected.migration || "ML-KEM-768 / ML-DSA-65") + "."
      ));
      detailNode.appendChild(warn);
    }

    if (selected && selected.note && !migrated) {
      detailNode.appendChild(el("p", "hndl-note", selected.note));
    }

    if (migrated && state.data.migration_effect && state.data.migration_effect.detail) {
      detailNode.appendChild(el("p", "hndl-note", state.data.migration_effect.detail));
    }

    const sources = Array.isArray(state.data.sources) ? state.data.sources : [];
    if (sources.length) {
      detailNode.appendChild(el("p", "hndl-sources", "Sources: " + sources.join("; ")));
    }
  }

  function algorithmPacketLabel(alg) {
    if (!alg) return "Traffic";
    const kind = alg.kind || "";
    if (kind === "key_exchange") {
      const bytes = alg.ciphertext_bytes !== null && alg.ciphertext_bytes !== undefined
        ? alg.ciphertext_bytes
        : alg.public_key_bytes;
      return alg.name + " ct " + fmtBytes(bytes);
    }
    if (kind === "signature") {
      return alg.name + " sig " + fmtBytes(alg.signature_bytes);
    }
    if (kind === "key_exchange_and_signature") {
      return alg.name + " ct " + fmtBytes(alg.ciphertext_bytes) + " / sig " + fmtBytes(alg.signature_bytes);
    }
    return alg.name;
  }

  function updateStage() {
    const refs = state.refs;
    if (!refs.container) return;

    const selected = findAlgorithm(state.algorithms, state.algorithmId);
    const migrated = state.migrated;
    const isProtected = migrated || (selected && selected.quantum_safe === true);

    refs.container.classList.toggle("is-migrated", migrated);
    refs.container.classList.toggle("is-protected", isProtected);
    refs.container.classList.toggle("is-paused", !state.playing);
    refs.container.style.setProperty("--hndl-duration", (3 / state.speed).toFixed(2) + "s");

    if (refs.quantum) {
      refs.quantum.group.classList.toggle("is-failed", isProtected);
      if (refs.quantum.sub) {
        refs.quantum.sub.textContent = isProtected
          ? "Shor fails on ML-KEM/ML-DSA"
          : "2036: decrypt later";
      }
    }
    if (refs.vault) {
      refs.vault.group.classList.toggle("is-protected", isProtected);
    }

    let csLabel = "Traffic";
    let saLabel = "Harvested";
    let avLabel = "Stored";
    let vqLabel = "Decrypt later";
    let csBytes = 32;
    let saBytes = 32;
    let avBytes = 64;
    let vqBytes = 64;

    if (migrated) {
      const kem = findAlgorithm(state.algorithms, "ml-kem-768");
      const dsa = findAlgorithm(state.algorithms, "ml-dsa-65");
      const kemCt = kem && typeof kem.ciphertext_bytes === "number" ? kem.ciphertext_bytes : 1088;
      const dsaSig = dsa && typeof dsa.signature_bytes === "number" ? dsa.signature_bytes : 3309;
      csLabel = "ML-KEM-768 ct " + fmtBytes(kemCt);
      saLabel = "ML-KEM-768 ct " + fmtBytes(kemCt);
      avLabel = "ML-DSA-65 sig " + fmtBytes(dsaSig);
      vqLabel = "Shor fails";
      csBytes = kemCt;
      saBytes = kemCt;
      avBytes = dsaSig;
      vqBytes = dsaSig;
    } else if (selected) {
      const label = algorithmPacketLabel(selected);
      csLabel = label;
      saLabel = "Harvested: " + label;
      avLabel = "Stored: " + label;
      vqLabel = selected.quantum_safe ? "Shor fails" : "Decrypt later";
      const ct = selected.ciphertext_bytes !== null && selected.ciphertext_bytes !== undefined
        ? selected.ciphertext_bytes
        : selected.public_key_bytes;
      const sig = selected.signature_bytes !== null && selected.signature_bytes !== undefined
        ? selected.signature_bytes
        : ct;
      csBytes = ct;
      saBytes = ct;
      avBytes = sig;
      vqBytes = sig;
    }

    if (refs.packetLabels) {
      if (refs.packetLabels.cs) refs.packetLabels.cs.textContent = csLabel;
      if (refs.packetLabels.sa) refs.packetLabels.sa.textContent = saLabel;
      if (refs.packetLabels.av) refs.packetLabels.av.textContent = avLabel;
      if (refs.packetLabels.vq) refs.packetLabels.vq.textContent = vqLabel;
    }

    if (refs.packets) {
      for (const packet of refs.packets) {
        let bytes = 32;
        if (packet.link === "cs") bytes = csBytes;
        else if (packet.link === "sa") bytes = saBytes;
        else if (packet.link === "av") bytes = avBytes;
        else if (packet.link === "vq") bytes = vqBytes;
        packet.node.setAttribute("r", packetRadius(bytes).toFixed(2));
      }
    }

    if (refs.caption) {
      refs.caption.textContent = isProtected
        ? "Protected: Shor's algorithm does not break ML-KEM/ML-DSA."
        : "Classical RSA/ECC traffic is harvested now and decrypted once a cryptographically relevant quantum computer exists.";
    }

    const playBtn = document.getElementById("hndl-play");
    if (playBtn) {
      playBtn.type = "button";
      playBtn.textContent = state.playing ? "Pause" : "Play";
      playBtn.setAttribute("aria-label", state.playing ? "Pause HNDL animation" : "Play HNDL animation");
      playBtn.setAttribute("aria-pressed", state.playing ? "true" : "false");
    }

    const status = document.getElementById("hndl-status");
    if (status) {
      if (isProtected) {
        setStatus(status, "Protected: ML-KEM-768 / ML-DSA-65. Shor's algorithm does not break ML-KEM/ML-DSA.", "ok");
      } else if (selected) {
        setStatus(status, (state.playing ? "Playing: " : "Paused: ") + selected.name +
          " (break year ~" + (selected.estimated_break_year || "2035") + ")", state.playing ? "busy" : "");
      }
    }
  }

  function renderControls() {
    const algSelect = document.getElementById("hndl-algorithm");
    if (algSelect) {
      clear(algSelect);
      for (const alg of state.algorithms) {
        if (!alg || !alg.id) continue;
        const option = document.createElement("option");
        option.value = alg.id;
        option.textContent = alg.name || alg.id;
        algSelect.appendChild(option);
      }
      if (state.algorithmId) algSelect.value = state.algorithmId;
      algSelect.setAttribute("aria-label", "Algorithm to demonstrate");
    }

    const speedSelect = document.getElementById("hndl-speed");
    if (speedSelect) {
      if (!speedSelect.options || speedSelect.options.length === 0) {
        for (const value of ["0.5", "1", "2"]) {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = value + "x";
          speedSelect.appendChild(option);
        }
      }
      speedSelect.value = String(state.speed);
      speedSelect.setAttribute("aria-label", "Animation speed");
    }

    const playBtn = document.getElementById("hndl-play");
    if (playBtn) {
      playBtn.type = "button";
      playBtn.setAttribute("aria-label", state.playing ? "Pause HNDL animation" : "Play HNDL animation");
    }

    const migrateBox = document.getElementById("hndl-migrate");
    if (migrateBox) {
      migrateBox.checked = state.migrated;
      migrateBox.setAttribute("aria-label", "Migrate to ML-KEM-768 and ML-DSA-65");
    }
  }

  function load() {
    const status = document.getElementById("hndl-status");
    setStatus(status, "Loading HNDL model...", "busy");
    fetchJson("/api/hndl")
      .then(function (data) {
        state.data = data;
        state.algorithms = Array.isArray(data.algorithms) ? data.algorithms : [];

        let defaultAlg = null;
        for (const alg of state.algorithms) {
          if (alg && alg.quantum_safe === false) {
            defaultAlg = alg;
            break;
          }
        }
        if (!defaultAlg && state.algorithms.length) defaultAlg = state.algorithms[0];
        state.algorithmId = defaultAlg ? defaultAlg.id : null;
        state.lastAlgorithmId = state.algorithmId;

        renderControls();
        buildStage();
        renderTimeline(data);
        renderDetail();
        updateStage();

        const disclaimer = document.getElementById("hndl-disclaimer");
        if (disclaimer) disclaimer.textContent = data.disclaimer || "";
      })
      .catch(function (err) {
        setStatus(status, "Failed to load HNDL model: " + (err && err.message ? err.message : "error"), "error");
        const stage = document.getElementById("hndl-stage");
        if (stage) {
          clear(stage);
          stage.appendChild(el("p", "error-box", "HNDL model unavailable."));
        }
      });
  }

  function init() {
    const section = document.getElementById("hndl");
    if (!section) return;

    const algSelect = document.getElementById("hndl-algorithm");
    const playBtn = document.getElementById("hndl-play");
    const speedSelect = document.getElementById("hndl-speed");
    const migrateBox = document.getElementById("hndl-migrate");

    if (playBtn) {
      playBtn.type = "button";
      playBtn.addEventListener("click", function () {
        state.playing = !state.playing;
        updateStage();
      });
    }

    if (algSelect) {
      algSelect.addEventListener("change", function () {
        state.algorithmId = algSelect.value;
        state.lastAlgorithmId = state.algorithmId;
        if (state.migrated) {
          state.migrated = false;
          if (migrateBox) migrateBox.checked = false;
        }
        updateStage();
        renderDetail();
      });
    }

    if (speedSelect) {
      speedSelect.addEventListener("change", function () {
        const value = parseFloat(speedSelect.value);
        state.speed = isFinite(value) && value > 0 ? value : 1;
        updateStage();
      });
    }

    if (migrateBox) {
      migrateBox.addEventListener("change", function () {
        state.migrated = !!migrateBox.checked;
        if (state.migrated) {
          state.lastAlgorithmId = state.algorithmId;
          if (algSelect) {
            const hasKem = state.algorithms.some(function (alg) { return alg && alg.id === "ml-kem-768"; });
            if (hasKem) algSelect.value = "ml-kem-768";
          }
        } else if (algSelect && state.lastAlgorithmId) {
          algSelect.value = state.lastAlgorithmId;
        }
        updateStage();
        renderDetail();
      });
    }

    (window.QuanWayWhenVisible || function (v, fn) { fn(); })("leaderboard", load);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
