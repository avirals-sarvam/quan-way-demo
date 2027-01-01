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

  function fmtNum(value) {
    if (typeof value !== "number" || !isFinite(value)) return "-";
    return value.toLocaleString("en-IN");
  }

  function fmtInr(value) {
    if (typeof value !== "number" || !isFinite(value)) return "-";
    const digits = Math.abs(value) < 1 && value !== 0 ? 4 : 2;
    return "\u20B9" + value.toLocaleString("en-IN", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }

  function fmtUsd(value) {
    if (typeof value !== "number" || !isFinite(value)) return "-";
    const digits = Math.abs(value) < 1 && value !== 0 ? 4 : 2;
    return "$" + value.toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }

  function fmtMs(value) {
    if (typeof value !== "number" || !isFinite(value)) return "-";
    if (value === 0) return "0 ms";
    if (value < 1) return value.toFixed(2) + " ms";
    if (value < 100) return value.toFixed(1) + " ms";
    return Math.round(value).toLocaleString("en-IN") + " ms";
  }

  function fmtTime(iso) {
    if (!iso) return "-";
    const date = new Date(iso);
    if (isNaN(date.getTime())) return String(iso).slice(11, 19) || String(iso);
    const hh = String(date.getUTCHours()).padStart(2, "0");
    const mm = String(date.getUTCMinutes()).padStart(2, "0");
    const ss = String(date.getUTCSeconds()).padStart(2, "0");
    return hh + ":" + mm + ":" + ss;
  }

  function truncateLabel(value, maxLen) {
    const text = value === undefined || value === null ? "" : String(value);
    if (text.length <= maxLen) return text;
    return text.slice(0, Math.max(1, maxLen - 1)) + "\u2026";
  }

  function usageTotal(usage) {
    if (!usage || typeof usage !== "object") return 0;
    if (typeof usage.total_tokens === "number" && isFinite(usage.total_tokens)) return usage.total_tokens;
    const input = typeof usage.input_tokens === "number" ? usage.input_tokens : 0;
    const output = typeof usage.output_tokens === "number" ? usage.output_tokens : 0;
    return input + output;
  }

  function nodeColor(node) {
    if (!node) return "#9a9a9a";
    const status = String(node.status || "").toLowerCase();
    if (status === "error" || status === "failed") return "#ffffff";
    if (status === "closed") return "#6b7280";
    const kind = String(node.kind || "").toLowerCase();
    const role = String(node.role || "").toLowerCase();
    if (kind === "root" || role === "root") return "#ffffff";
    if (kind === "guardian" || role === "guardian" || kind === "decision") return "#a3a3a3";
    if (kind === "worker" || kind === "subagent" || role === "worker" || role === "subagent") return "#d4d4d4";
    return "#9a9a9a";
  }

  function nodeTitle(node) {
    const parts = [];
    parts.push(node.nickname || node.label || node.role || node.id || "agent");
    if (node.role) parts.push("role: " + node.role);
    if (node.kind) parts.push("kind: " + node.kind);
    if (node.model) parts.push("model: " + node.model);
    if (typeof node.requests === "number") parts.push("requests: " + fmtNum(node.requests));
    if (typeof node.total_tokens === "number") parts.push("tokens: " + fmtNum(node.total_tokens));
    if (typeof node.cost_inr === "number") parts.push("cost: " + fmtInr(node.cost_inr));
    if (node.status) parts.push("status: " + node.status);
    return parts.join(" | ");
  }

  function nodeAriaLabel(node, requests) {
    const name = node.nickname || node.label || node.role || node.id || "agent";
    return "Agent " + name + ", " + fmtNum(requests) + " requests. Activate to filter events.";
  }

  function computePositions(nodes) {
    const cx = 400;
    const cy = 280;
    const positions = {};
    if (!nodes.length) return positions;

    let root = null;
    for (const node of nodes) {
      if (node && (node.depth === 0 || node.kind === "root" || node.role === "root")) {
        root = node;
        break;
      }
    }
    if (!root) root = nodes[0];
    if (root && root.id) positions[root.id] = { x: cx, y: cy };

    const byDepth = {};
    for (const node of nodes) {
      if (!node || !node.id) continue;
      if (root && node.id === root.id) continue;
      const depth = Math.max(1, typeof node.depth === "number" ? node.depth : 1);
      if (!byDepth[depth]) byDepth[depth] = [];
      byDepth[depth].push(node);
    }

    const depths = Object.keys(byDepth).map(Number).sort(function (a, b) { return a - b; });
    for (const depth of depths) {
      const group = byDepth[depth].slice().sort(function (a, b) {
        return String(a.id).localeCompare(String(b.id));
      });
      const count = group.length;
      const radius = Math.min(250, 115 + (depth - 1) * 90 + Math.max(0, count - 6) * 12);
      const offset = -Math.PI / 2 + depth * 0.35;
      for (let i = 0; i < count; i++) {
        const angle = count === 1 ? offset : offset + (2 * Math.PI * i) / count;
        positions[group[i].id] = {
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius,
        };
      }
    }
    return positions;
  }

  function pickLabelNodes(nodes, positions) {
    const ids = new Set();
    const list = (nodes || []).filter(function (node) { return node && node.id; });
    if (list.length <= 16) {
      for (const node of list) ids.add(node.id);
      return ids;
    }
    for (const node of list) {
      if (node.depth === 0 || node.kind === "root" || node.role === "root") ids.add(node.id);
    }
    const candidates = list
      .filter(function (node) { return !ids.has(node.id); })
      .slice()
      .sort(function (a, b) { return (b.requests || 0) - (a.requests || 0); });
    const chosenAngles = [];
    const minGap = (2 * Math.PI) / 18;
    for (const node of candidates) {
      if (ids.size >= 13) break;
      const pos = positions[node.id];
      if (!pos) continue;
      const angle = Math.atan2(pos.y - 280, pos.x - 400);
      let tooClose = false;
      for (const other of chosenAngles) {
        let diff = Math.abs(angle - other);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
        if (diff < minGap) { tooClose = true; break; }
      }
      if (tooClose) continue;
      chosenAngles.push(angle);
      ids.add(node.id);
    }
    return ids;
  }

  const state = {
    trace: null,
    nodes: [],
    edges: [],
    nodeById: {},
    nodeRefs: {},
    edgeRefs: [],
    allEvents: [],
    appliedEvents: [],
    appliedCount: 0,
    lastSeq: 0,
    liveStats: {},
    pulseTimers: {},
    selectedNodeId: null,
    playing: false,
    done: false,
    speed: 1,
    mode: "idle",
    eventSource: null,
    timerId: null,
    ticker: { inr: 0, usd: 0, us_inr: 0, savings: 0, savings_pct: 0, requests: 0, tokens: 0 },
    tickerRefs: null,
    summaryRefs: null,
    filterNote: null,
    clearFilterBtn: null,
  };

  function setStatus(message, kind) {
    const node = document.getElementById("trace-status");
    if (!node) return;
    node.textContent = message || "";
    node.className = "status-line" + (kind ? " is-" + kind : "");
  }

  function renderGraph() {
    const container = document.getElementById("trace-graph");
    if (!container) return;
    clear(container);
    container.classList.add("trace-graph-wrap");

    if (!state.nodes.length) {
      container.appendChild(el("p", "muted trace-empty", "No agent graph nodes in this trace."));
      state.nodeRefs = {};
      state.edgeRefs = [];
      return;
    }

    const svg = svgEl("svg", {
      class: "trace-svg",
      viewBox: "0 0 800 560",
      role: "img",
      "aria-label": "Agent trace graph: root agent with subagents around it",
    });

    const positions = computePositions(state.nodes);
    const labelIds = pickLabelNodes(state.nodes, positions);

    const edgeGroup = svgEl("g", { class: "trace-edges" });
    const edgeRefs = [];
    for (const edge of state.edges) {
      if (!edge) continue;
      const from = positions[edge.from];
      const to = positions[edge.to];
      if (!from || !to) continue;
      const line = svgEl("line", {
        class: "trace-edge",
        x1: from.x.toFixed(1),
        y1: from.y.toFixed(1),
        x2: to.x.toFixed(1),
        y2: to.y.toFixed(1),
      });
      edgeGroup.appendChild(line);
      edgeRefs.push({ node: line, from: edge.from, to: edge.to });
    }
    svg.appendChild(edgeGroup);

    const nodeGroup = svgEl("g", { class: "trace-nodes" });
    const nodeRefs = {};
    for (const node of state.nodes) {
      if (!node || !node.id) continue;
      const pos = positions[node.id];
      if (!pos) continue;
      const finalRequests = typeof node.requests === "number" ? node.requests : 0;
      const isRoot = node.kind === "root" || node.role === "root";
      const baseR = isRoot ? 12 : 9;
      const finalR = clamp(baseR + Math.sqrt(Math.max(0, finalRequests)) * 1.1, baseR, 34);
      const color = nodeColor(node);

      const g = svgEl("g", {
        class: "trace-node" + (node.status === "closed" ? " trace-node--closed" : "") + (labelIds.has(node.id) ? "" : " trace-node--label-muted"),
        tabindex: "0",
        role: "button",
        "aria-label": nodeAriaLabel(node, finalRequests),
        transform: "translate(" + pos.x.toFixed(1) + " " + pos.y.toFixed(1) + ")",
      });
      g.style.setProperty("--node-color", color);

      const title = svgEl("title", null, nodeTitle(node));
      g.appendChild(title);

      const circle = svgEl("circle", {
        class: "trace-node-circle",
        cx: 0,
        cy: 0,
        r: finalR.toFixed(1),
      });
      g.appendChild(circle);

      const labelText = truncateLabel(node.nickname || node.label || node.role || node.id || "agent", 16);
      const label = svgEl("text", {
        class: "trace-node-label",
        x: 0,
        y: (finalR + 14).toFixed(1),
        "text-anchor": "middle",
      }, labelText);
      g.appendChild(label);

      g.addEventListener("click", function () { selectNode(node.id); });
      g.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          selectNode(node.id);
        }
      });

      nodeGroup.appendChild(g);
      nodeRefs[node.id] = {
        group: g,
        circle: circle,
        label: label,
        title: title,
        baseR: baseR,
        finalR: finalR,
        finalRequests: finalRequests,
        node: node,
      };
    }
    svg.appendChild(nodeGroup);
    container.appendChild(svg);

    const legend = el("div", "trace-legend");
    const legendItems = [
      { label: "Root", color: "#ffffff" },
      { label: "Subagent", color: "#d4d4d4" },
      { label: "Guardian / decision", color: "#a3a3a3" },
      { label: "Closed", color: "#6b7280" },
    ];
    for (const item of legendItems) {
      const span = el("span", "legend-item");
      const dot = el("span", "legend-dot");
      dot.style.setProperty("background", item.color);
      span.appendChild(dot);
      span.appendChild(document.createTextNode(item.label));
      legend.appendChild(span);
    }
    if (labelIds.size < state.nodes.length) {
      legend.appendChild(el("span", "legend-item legend-item--hint", "Hover a node for its label"));
    }
    container.appendChild(legend);

    const filterRow = el("div", "trace-filter-row");
    const filterNote = el("span", "trace-filter-note", "Click a node to filter the event log.");
    const clearBtn = el("button", "btn btn-sm trace-clear-filter", "Show all events");
    clearBtn.type = "button";
    clearBtn.hidden = true;
    clearBtn.addEventListener("click", function () { selectNode(null); });
    filterRow.appendChild(filterNote);
    filterRow.appendChild(clearBtn);
    container.appendChild(filterRow);

    state.nodeRefs = nodeRefs;
    state.edgeRefs = edgeRefs;
    state.filterNote = filterNote;
    state.clearFilterBtn = clearBtn;
  }

  function renderTicker() {
    const container = document.getElementById("trace-ticker");
    if (!container) return;
    clear(container);
    container.classList.add("trace-ticker");

    const trace = state.trace || {};
    const cost = trace.cost || {};
    const usCard = cost.us_rate_card || {};

    const grid = el("div", "trace-ticker-grid");
    const refs = {};

    function addCard(kind, label, valueKey, subKey) {
      const card = el("div", "trace-ticker-card trace-ticker-card--" + kind);
      card.appendChild(el("span", "trace-ticker-label", label));
      const value = el("span", "trace-ticker-value", "-");
      card.appendChild(value);
      const sub = el("span", "trace-ticker-sub", "");
      card.appendChild(sub);
      grid.appendChild(card);
      refs[valueKey] = value;
      refs[subKey] = sub;
    }

    addCard("inr", "Sarvam Code (INR)", "inr", "inrSub");
    addCard("usd", "US frontier agent", "usd", "usdSub");
    addCard("savings", "Savings vs US agent", "savings", "savingsSub");
    container.appendChild(grid);

    const meta = el("p", "trace-ticker-meta");
    const metaParts = [];
    if (cost.rate_card_version) metaParts.push("INR rate card " + cost.rate_card_version);
    if (usCard.name) metaParts.push(usCard.name + (usCard.version ? " " + usCard.version : ""));
    if (typeof cost.usd_inr_rate === "number") metaParts.push("FX \u20B9" + cost.usd_inr_rate + " / USD");
    meta.textContent = metaParts.join(" \u00B7 ");
    container.appendChild(meta);

    const notes = el("div", "trace-ticker-notes");
    const noteTexts = [];
    if (cost.inr_rate_card_note) noteTexts.push(cost.inr_rate_card_note);
    if (usCard.note) noteTexts.push(usCard.note);
    if (cost.usd_inr_note) noteTexts.push(cost.usd_inr_note);
    if (cost.disclaimer) noteTexts.push(cost.disclaimer);
    for (const text of noteTexts) {
      notes.appendChild(el("p", "trace-ticker-note", text));
    }
    container.appendChild(notes);

    state.tickerRefs = refs;
  }

  function setTickerValues(values) {
    const refs = state.tickerRefs;
    if (!refs) return;
    if (typeof values.inr === "number") refs.inr.textContent = fmtInr(values.inr);
    if (typeof values.usd === "number") refs.usd.textContent = fmtUsd(values.usd);
    if (typeof values.us_inr === "number") refs.usdSub.textContent = "\u2248 " + fmtInr(values.us_inr);
    if (typeof values.savings === "number") refs.savings.textContent = fmtInr(values.savings);
    if (typeof values.savings_pct === "number") refs.savingsSub.textContent = values.savings_pct.toFixed(1) + "% lower";
    if (typeof values.requests === "number" || typeof values.tokens === "number") {
      const req = typeof values.requests === "number" ? fmtNum(values.requests) : "-";
      const tok = typeof values.tokens === "number" ? fmtNum(values.tokens) : "-";
      refs.inrSub.textContent = req + " requests \u00B7 " + tok + " tokens";
    }
  }

  function buildSummary() {
    const container = document.getElementById("trace-summary");
    if (!container) return;
    clear(container);
    container.classList.add("trace-summary");

    const trace = state.trace || {};
    const totals = trace.totals || {};
    const cost = trace.cost || {};
    const refs = {};

    function add(label, value, key, isText) {
      const box = el("div", "stat-box");
      box.appendChild(el("div", "label", label));
      const val = el("div", "value" + (isText ? " value--text" : ""), value);
      box.appendChild(val);
      container.appendChild(box);
      if (key) refs[key] = val;
    }

    add("Requests", fmtNum(totals.requests), "requests");
    add("Total tokens", fmtNum(totals.total_tokens), "tokens");
    add("Input tokens", fmtNum(totals.input_tokens));
    add("Cached input", fmtNum(totals.cached_input_tokens));
    add("Output tokens", fmtNum(totals.output_tokens));
    add("Reasoning output", fmtNum(totals.reasoning_output_tokens));
    add("Sarvam Code (INR)", fmtInr(cost.total_inr), "inr");
    add("US agent (USD)", fmtUsd(cost.total_us_usd), "usd");
    add("US agent (INR)", fmtInr(cost.total_us_inr), "us_inr");
    add("Savings", fmtInr(cost.savings_inr), "savings");
    add("Events", "0 / " + fmtNum(state.allEvents.length), "events");
    add("Source", trace.source || "-", null, true);
    add("Thread", trace.thread_id_short || "-", null, true);
    add("Recorded", String(trace.recorded_at || "-").replace("T", " ").replace(/Z$/, ""), null, true);
    add("Duration", fmtMs(trace.duration_ms));

    state.summaryRefs = refs;
  }

  function updateSummaryLive() {
    const refs = state.summaryRefs;
    if (!refs) return;
    const t = state.ticker;
    if (refs.requests) refs.requests.textContent = fmtNum(t.requests);
    if (refs.tokens) refs.tokens.textContent = fmtNum(t.tokens);
    if (refs.inr) refs.inr.textContent = fmtInr(t.inr);
    if (refs.usd) refs.usd.textContent = fmtUsd(t.usd);
    if (refs.us_inr) refs.us_inr.textContent = fmtInr(t.us_inr);
    if (refs.savings) refs.savings.textContent = fmtInr(t.savings);
    if (refs.events) refs.events.textContent = fmtNum(state.appliedCount) + " / " + fmtNum(state.allEvents.length);
  }

  function renderEvents() {
    const container = document.getElementById("trace-events");
    if (!container) return;
    clear(container);
    container.classList.add("trace-events-wrap");

    let events = state.appliedEvents;
    if (state.selectedNodeId) {
      events = events.filter(function (ev) { return ev && ev.thread === state.selectedNodeId; });
    }
    const latest = events.slice(-50).reverse();

    if (!latest.length) {
      container.appendChild(el("p", "muted trace-empty",
        state.selectedNodeId ? "No events for this agent yet." : "No events yet. Press Play to stream the trace."));
      return;
    }

    const wrap = el("div", "table-wrap trace-table-wrap");
    const table = el("table", "trace-event-table");
    const thead = el("thead");
    const headRow = el("tr");
    for (const heading of ["Time (UTC)", "Type", "Agent", "Model", "Tokens", "Cost (INR)", "Duration"]) {
      headRow.appendChild(el("th", null, heading));
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = el("tbody");
    for (const ev of latest) {
      const tr = el("tr");
      tr.appendChild(el("td", "mono", fmtTime(ev.at)));

      const typeTd = el("td");
      const typeText = String(ev.type || "event");
      const typeClass = typeText.replace(/[^a-z0-9_-]/gi, "-");
      typeTd.appendChild(el("span", "trace-event-type trace-event-type--" + typeClass, typeText));
      tr.appendChild(typeTd);

      tr.appendChild(el("td", null, ev.nickname || ev.thread_short || ev.role || "-"));
      tr.appendChild(el("td", "mono", ev.model || "-"));
      tr.appendChild(el("td", "mono", ev.usage ? fmtNum(usageTotal(ev.usage)) : "-"));
      tr.appendChild(el("td", "mono", typeof ev.cost_inr === "number" ? fmtInr(ev.cost_inr) : "-"));
      tr.appendChild(el("td", "mono", typeof ev.duration_ms === "number" ? fmtMs(ev.duration_ms) : "-"));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    container.appendChild(wrap);
  }

  function updateNodeVisual(id) {
    const ref = state.nodeRefs[id];
    if (!ref) return;
    const stats = state.liveStats[id] || { requests: 0, tokens: 0, cost: 0 };
    const ratio = ref.finalRequests > 0 ? Math.min(1, stats.requests / ref.finalRequests) : 0;
    const r = ref.baseR + (ref.finalR - ref.baseR) * Math.sqrt(ratio);
    ref.circle.setAttribute("r", r.toFixed(1));
    ref.label.setAttribute("y", (r + 14).toFixed(1));
    const node = ref.node;
    ref.title.textContent = nodeTitle(node) + " | live: " + fmtNum(stats.requests) + " requests, " +
      fmtNum(stats.tokens) + " tokens, " + fmtInr(stats.cost);
    ref.group.setAttribute("aria-label",
      "Agent " + (node.nickname || node.label || node.role || node.id) + ", " +
      fmtNum(stats.requests) + " of " + fmtNum(ref.finalRequests) + " requests. Activate to filter events.");
  }

  function pulseNode(id) {
    const ref = state.nodeRefs[id];
    if (!ref) return;
    ref.group.classList.add("is-active");
    for (const edge of state.edgeRefs) {
      if (edge.to === id) edge.node.classList.add("is-active");
    }
    if (state.pulseTimers[id]) clearTimeout(state.pulseTimers[id]);
    state.pulseTimers[id] = setTimeout(function () {
      ref.group.classList.remove("is-active");
      for (const edge of state.edgeRefs) {
        if (edge.to === id) edge.node.classList.remove("is-active");
      }
      delete state.pulseTimers[id];
    }, 550);
  }

  function resetGraphProgress() {
    for (const id of Object.keys(state.pulseTimers)) {
      clearTimeout(state.pulseTimers[id]);
    }
    state.pulseTimers = {};
    state.liveStats = {};
    for (const id of Object.keys(state.nodeRefs)) {
      const ref = state.nodeRefs[id];
      ref.circle.setAttribute("r", ref.baseR.toFixed(1));
      ref.label.setAttribute("y", (ref.baseR + 14).toFixed(1));
      ref.group.classList.remove("is-active");
      ref.title.textContent = nodeTitle(ref.node);
      ref.group.setAttribute("aria-label", nodeAriaLabel(ref.node, 0));
    }
    for (const edge of state.edgeRefs) edge.node.classList.remove("is-active");
  }

  function finalizeGraph() {
    for (const id of Object.keys(state.nodeRefs)) {
      const ref = state.nodeRefs[id];
      ref.circle.setAttribute("r", ref.finalR.toFixed(1));
      ref.label.setAttribute("y", (ref.finalR + 14).toFixed(1));
      ref.group.classList.remove("is-active");
      ref.title.textContent = nodeTitle(ref.node);
      ref.group.setAttribute("aria-label", nodeAriaLabel(ref.node, ref.finalRequests));
    }
    for (const edge of state.edgeRefs) edge.node.classList.remove("is-active");
  }

  function selectNode(id) {
    if (id && state.selectedNodeId === id) id = null;
    state.selectedNodeId = id || null;

    for (const nodeId of Object.keys(state.nodeRefs)) {
      const ref = state.nodeRefs[nodeId];
      const selected = state.selectedNodeId === nodeId;
      ref.group.classList.toggle("is-selected", selected);
      ref.group.classList.toggle("is-dimmed", !!state.selectedNodeId && !selected);
      ref.group.setAttribute("aria-pressed", selected ? "true" : "false");
    }
    for (const edge of state.edgeRefs) {
      const related = !!state.selectedNodeId && (edge.from === state.selectedNodeId || edge.to === state.selectedNodeId);
      edge.node.classList.toggle("is-highlighted", related);
      edge.node.classList.toggle("is-dimmed", !!state.selectedNodeId && !related);
    }

    if (state.filterNote) {
      if (state.selectedNodeId) {
        const ref = state.nodeRefs[state.selectedNodeId];
        const name = ref ? (ref.node.nickname || ref.node.label || ref.node.role || ref.node.id) : state.selectedNodeId;
        state.filterNote.textContent = "Filtered to " + name + ". Click the node again or Show all to clear.";
      } else {
        state.filterNote.textContent = "Click a node to filter the event log.";
      }
    }
    if (state.clearFilterBtn) state.clearFilterBtn.hidden = !state.selectedNodeId;
    renderEvents();
  }

  function applyEvent(event) {
    if (!event || typeof event !== "object") return;
    state.appliedEvents.push(event);
    state.appliedCount = state.appliedEvents.length;
    if (typeof event.seq === "number" && event.seq > state.lastSeq) state.lastSeq = event.seq;

    const threadId = event.thread;
    if (threadId && state.nodeRefs[threadId]) {
      const stats = state.liveStats[threadId] || (state.liveStats[threadId] = { requests: 0, tokens: 0, cost: 0 });
      if (event.type === "attempt") stats.requests += 1;
      stats.tokens += usageTotal(event.usage);
      if (typeof event.cost_inr === "number") stats.cost += event.cost_inr;
      updateNodeVisual(threadId);
      pulseNode(threadId);
    }

    const t = state.ticker;
    if (typeof event.cumulative_inr === "number") t.inr = event.cumulative_inr;
    if (typeof event.cumulative_us_usd === "number") t.usd = event.cumulative_us_usd;
    if (typeof event.cumulative_us_inr === "number") t.us_inr = event.cumulative_us_inr;
    if (typeof event.cumulative_requests === "number") t.requests = event.cumulative_requests;
    if (typeof event.cumulative_tokens === "number") t.tokens = event.cumulative_tokens;
    t.savings = Math.max(0, t.us_inr - t.inr);
    t.savings_pct = t.us_inr > 0 ? (t.savings / t.us_inr) * 100 : 0;

    setTickerValues(t);
    updateSummaryLive();
    renderEvents();
  }

  function applyFinalTicker() {
    const trace = state.trace;
    if (!trace) return;
    const cost = trace.cost || {};
    const totals = trace.totals || {};
    const t = state.ticker;
    if (typeof cost.total_inr === "number") t.inr = cost.total_inr;
    if (typeof cost.total_us_usd === "number") t.usd = cost.total_us_usd;
    if (typeof cost.total_us_inr === "number") t.us_inr = cost.total_us_inr;
    if (typeof cost.savings_inr === "number") t.savings = cost.savings_inr;
    else t.savings = Math.max(0, t.us_inr - t.inr);
    if (typeof cost.savings_pct === "number") t.savings_pct = cost.savings_pct;
    else t.savings_pct = t.us_inr > 0 ? (t.savings / t.us_inr) * 100 : 0;
    if (typeof totals.requests === "number") t.requests = totals.requests;
    if (typeof totals.total_tokens === "number") t.tokens = totals.total_tokens;
    setTickerValues(t);
    updateSummaryLive();
  }

  function closeEventSource() {
    if (state.eventSource) {
      try {
        state.eventSource.close();
      } catch (err) {
        // ignore close errors
      }
      state.eventSource = null;
    }
  }

  function clearReplayTimer() {
    if (state.timerId) {
      clearTimeout(state.timerId);
      state.timerId = null;
    }
  }

  function useSSE() {
    return window.QUANWAY_STATIC !== true && typeof window.EventSource === "function";
  }

  function updateControls() {
    const playBtn = document.getElementById("trace-play");
    if (playBtn) {
      playBtn.type = "button";
      playBtn.textContent = state.playing ? "Pause" : "Play";
      playBtn.setAttribute("aria-label", state.playing ? "Pause agent trace replay" : "Play agent trace replay");
      playBtn.setAttribute("aria-pressed", state.playing ? "true" : "false");
    }
    const resetBtn = document.getElementById("trace-reset");
    if (resetBtn) {
      resetBtn.type = "button";
      resetBtn.setAttribute("aria-label", "Reset agent trace replay");
    }
    const speedSelect = document.getElementById("trace-speed");
    if (speedSelect) {
      speedSelect.value = String(state.speed);
      speedSelect.setAttribute("aria-label", "Replay speed");
    }
  }

  function finishStream() {
    state.playing = false;
    state.done = true;
    closeEventSource();
    clearReplayTimer();
    finalizeGraph();
    applyFinalTicker();
    renderEvents();
    setStatus("Stream complete: " + fmtNum(state.appliedCount) + " events.", "ok");
    updateControls();
  }

  function scheduleReplayTick() {
    clearReplayTimer();
    if (!state.playing || state.mode !== "replay") return;
    const interval = Math.max(10, Math.round(70 / state.speed));
    state.timerId = setTimeout(function () {
      state.timerId = null;
      if (!state.playing || state.mode !== "replay") return;
      const event = state.allEvents[state.appliedCount];
      if (!event) {
        finishStream();
        return;
      }
      applyEvent(event);
      if (state.appliedCount >= state.allEvents.length) {
        finishStream();
      } else {
        scheduleReplayTick();
      }
    }, interval);
  }

  function fallbackToReplay() {
    if (!state.playing) return;
    state.mode = "replay";
    setStatus("SSE unavailable; replaying " + fmtNum(state.allEvents.length) + " events locally.", "warn");
    if (state.appliedCount >= state.allEvents.length) {
      finishStream();
      return;
    }
    scheduleReplayTick();
  }

  function openSSE() {
    closeEventSource();
    state.mode = "sse";
    const delay = clamp(Math.round(40 / state.speed), 0, 1000);
    let es;
    try {
      es = new EventSource("/api/agent-trace/stream?delay_ms=" + delay);
    } catch (err) {
      fallbackToReplay();
      return;
    }
    state.eventSource = es;

    es.addEventListener("meta", function (ev) {
      let payload = null;
      try {
        payload = JSON.parse(ev.data);
      } catch (err) {
        payload = null;
      }
      if (payload && state.trace) {
        if (payload.source) state.trace.source = payload.source;
        if (payload.thread_id_short) state.trace.thread_id_short = payload.thread_id_short;
      }
      setStatus("Streaming live trace (SSE)...", "busy");
    });

    es.addEventListener("event", function (ev) {
      if (!state.playing) return;
      let payload = null;
      try {
        payload = JSON.parse(ev.data);
      } catch (err) {
        return;
      }
      if (!payload) return;
      if (typeof payload.seq === "number" && payload.seq <= state.lastSeq) return;
      applyEvent(payload);
    });

    es.addEventListener("done", function () {
      if (state.done) return;
      finishStream();
    });

    es.onerror = function () {
      if (state.done || !state.playing) {
        closeEventSource();
        return;
      }
      closeEventSource();
      fallbackToReplay();
    };
  }

  function startReplay() {
    state.mode = "replay";
    if (state.appliedCount >= state.allEvents.length) {
      finishStream();
      return;
    }
    scheduleReplayTick();
  }

  function startStream() {
    if (!state.trace) return;
    if (state.appliedCount >= state.allEvents.length) {
      resetState();
    }
    state.playing = true;
    state.done = false;
    updateControls();
    if (useSSE()) {
      setStatus("Connecting to live trace stream...", "busy");
      openSSE();
    } else {
      setStatus(window.QUANWAY_STATIC === true
        ? "Static mode: replaying recorded events locally."
        : "Replaying recorded events locally.", "busy");
      startReplay();
    }
  }

  function pauseStream() {
    state.playing = false;
    closeEventSource();
    clearReplayTimer();
    updateControls();
    setStatus("Paused at event " + fmtNum(state.appliedCount) + " of " + fmtNum(state.allEvents.length) + ".", "");
  }

  function togglePlay() {
    if (!state.trace) return;
    if (state.playing) {
      pauseStream();
    } else {
      startStream();
    }
  }

  function resetState() {
    closeEventSource();
    clearReplayTimer();
    state.playing = false;
    state.done = false;
    state.appliedEvents = [];
    state.appliedCount = 0;
    state.lastSeq = 0;
    state.liveStats = {};
    state.ticker = { inr: 0, usd: 0, us_inr: 0, savings: 0, savings_pct: 0, requests: 0, tokens: 0 };
    resetGraphProgress();
    setTickerValues(state.ticker);
    updateSummaryLive();
    renderEvents();
    updateControls();
  }

  function disableControls() {
    for (const id of ["trace-play", "trace-speed", "trace-reset"]) {
      const node = document.getElementById(id);
      if (node) node.disabled = true;
    }
  }

  function renderSelfImprove(payload) {
    const status = document.getElementById("self-improve-status");
    const summary = document.getElementById("self-improve-summary");
    const container = document.getElementById("self-improve-optimizations");
    if (!summary || !container) return;
    clear(summary);
    clear(container);
    if (!payload || payload.available === false) {
      if (status) {
        status.textContent = "Self-improvement benchmark unavailable: " + ((payload && payload.error) || "usage_unavailable");
      }
      return;
    }
    if (status) {
      status.textContent =
        "Recorded from thread " + (payload.thread_id_short || "-") +
        " at " + (payload.recorded_at || "-") +
        ". " + (payload.note || "");
    }
    const before = payload.before || {};
    const after = payload.after || {};
    const savings = payload.savings || {};
    const beforeTokens = (before.tokens || {}).total_tokens;
    const afterTokens = (after.tokens || {}).total_tokens;

    function card(label, value, sub) {
      const box = el("div", "stat-box");
      box.appendChild(el("div", "label", label));
      box.appendChild(el("div", "value", value));
      if (sub) box.appendChild(el("div", "muted small", sub));
      return box;
    }

    summary.appendChild(card("Tokens before", fmtNum(beforeTokens)));
    summary.appendChild(card(
      "Tokens after",
      fmtNum(afterTokens),
      "\u2212" + fmtNum(savings.tokens) + " (" + (savings.tokens_pct === undefined ? "-" : savings.tokens_pct) + "%)"
    ));
    summary.appendChild(card("INR before", fmtInr(before.cost_inr)));
    summary.appendChild(card(
      "INR after",
      fmtInr(after.cost_inr),
      "\u2212" + fmtInr(savings.cost_inr) + " (" + (savings.cost_pct === undefined ? "-" : savings.cost_pct) + "%)"
    ));
    summary.appendChild(card("Latency before", fmtMs(before.latency_ms)));
    summary.appendChild(card(
      "Latency after",
      fmtMs(after.latency_ms),
      "\u2212" + fmtMs(savings.latency_ms) + " (" + (savings.latency_pct === undefined ? "-" : savings.latency_pct) + "%)"
    ));
    summary.appendChild(card(
      "Requests",
      fmtNum(before.requests) + " \u2192 " + fmtNum(after.requests),
      "\u2212" + fmtNum(savings.requests) + " failed/retracted"
    ));
    summary.appendChild(card(
      "Mean latency",
      fmtMs(before.mean_latency_ms) + " \u2192 " + fmtMs(after.mean_latency_ms),
      "p95 " + fmtMs(before.p95_latency_ms) + " \u2192 " + fmtMs(after.p95_latency_ms)
    ));

    const optimizations = Array.isArray(payload.optimizations) ? payload.optimizations : [];
    if (!optimizations.length) {
      container.appendChild(el("p", "muted", "No optimizations recorded."));
      return;
    }
    const table = el("table", "trace-event-table");
    const thead = el("thead");
    const headRow = el("tr");
    for (const heading of ["Optimization", "Events", "Tokens cut", "INR cut", "Latency cut", "Basis"]) {
      headRow.appendChild(el("th", null, heading));
    }
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = el("tbody");
    for (const item of optimizations) {
      const tr = el("tr");
      const titleTd = el("td");
      titleTd.appendChild(el("div", "mono", item.title || item.id || "-"));
      if (item.description) titleTd.appendChild(el("div", "muted small", item.description));
      tr.appendChild(titleTd);
      tr.appendChild(el("td", "mono", fmtNum(item.events)));
      tr.appendChild(el("td", "mono", fmtNum(item.tokens)));
      tr.appendChild(el("td", "mono", fmtInr(item.cost_inr)));
      const latencyText = fmtMs(item.latency_ms) + (item.latency_kind ? " (" + item.latency_kind + ")" : "");
      tr.appendChild(el("td", "mono", latencyText));
      tr.appendChild(el("td", null, item.basis || "-"));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    container.appendChild(table);
  }

  function loadSelfImprove() {
    fetchJson("/api/self-improve")
      .then(renderSelfImprove)
      .catch(function (err) {
        renderSelfImprove({ available: false, error: err && err.message ? err.message : "error" });
      });
  }

  function load() {
    setStatus("Loading agent trace...", "busy");
    loadSelfImprove();
    fetchJson("/api/agent-trace")
      .then(function (trace) {
        state.trace = trace;
        if (trace.available === false) {
          setStatus("Agent trace unavailable: " + (trace.error || "usage_unavailable"), "warn");
          const graph = document.getElementById("trace-graph");
          if (graph) {
            clear(graph);
            graph.appendChild(el("p", "muted trace-empty", "No usage trace available on this machine."));
          }
          const ticker = document.getElementById("trace-ticker");
          if (ticker) {
            clear(ticker);
            ticker.appendChild(el("p", "muted trace-empty", "Cost comparison unavailable."));
          }
          const events = document.getElementById("trace-events");
          if (events) {
            clear(events);
            events.appendChild(el("p", "muted trace-empty", "No events to replay."));
          }
          const summary = document.getElementById("trace-summary");
          if (summary) clear(summary);
          disableControls();
          return;
        }

        state.nodes = trace.graph && Array.isArray(trace.graph.nodes) ? trace.graph.nodes : [];
        state.edges = trace.graph && Array.isArray(trace.graph.edges) ? trace.graph.edges : [];
        state.nodeById = {};
        for (const node of state.nodes) {
          if (node && node.id) state.nodeById[node.id] = node;
        }
        state.allEvents = Array.isArray(trace.events) ? trace.events.slice() : [];

        renderGraph();
        renderTicker();
        buildSummary();

        state.appliedEvents = state.allEvents.slice();
        state.appliedCount = state.allEvents.length;
        state.lastSeq = state.allEvents.length
          ? (state.allEvents[state.allEvents.length - 1].seq || 0)
          : 0;
        const cost = trace.cost || {};
        const totals = trace.totals || {};
        state.ticker = {
          inr: typeof cost.total_inr === "number" ? cost.total_inr : 0,
          usd: typeof cost.total_us_usd === "number" ? cost.total_us_usd : 0,
          us_inr: typeof cost.total_us_inr === "number" ? cost.total_us_inr : 0,
          savings: typeof cost.savings_inr === "number" ? cost.savings_inr : 0,
          savings_pct: typeof cost.savings_pct === "number" ? cost.savings_pct : 0,
          requests: typeof totals.requests === "number" ? totals.requests : 0,
          tokens: typeof totals.total_tokens === "number" ? totals.total_tokens : 0,
        };
        setTickerValues(state.ticker);
        updateSummaryLive();
        renderEvents();
        updateControls();

        if (REDUCED_MOTION) {
          setStatus("Reduced motion: showing the final trace state. Press Play to replay.", "");
        } else {
          resetState();
          startStream();
        }
      })
      .catch(function (err) {
        setStatus("Failed to load agent trace: " + (err && err.message ? err.message : "error"), "error");
        disableControls();
      });
  }

  function init() {
    const section = document.getElementById("agent-trace");
    if (!section) return;

    const playBtn = document.getElementById("trace-play");
    if (playBtn) {
      playBtn.type = "button";
      playBtn.addEventListener("click", togglePlay);
    }

    const resetBtn = document.getElementById("trace-reset");
    if (resetBtn) {
      resetBtn.type = "button";
      resetBtn.addEventListener("click", function () {
        resetState();
        setStatus("Reset. Press Play to replay from the first event.", "");
      });
    }

    const speedSelect = document.getElementById("trace-speed");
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
      speedSelect.addEventListener("change", function () {
        const value = parseFloat(speedSelect.value);
        state.speed = isFinite(value) && value > 0 ? value : 1;
        if (state.playing) {
          if (state.mode === "sse") {
            openSSE();
          } else if (state.mode === "replay") {
            scheduleReplayTick();
          }
        }
      });
    }

    (window.QuanWayWhenVisible || function (v, fn) { fn(); })("evidence", load);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
