"use strict";

(function () {
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function setStatus(message, kind) {
    var node = document.getElementById("intelligence-status");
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
            var code = payload && typeof payload.error === "string" ? payload.error : "HTTP " + response.status;
            var err = new Error(code);
            err.code = code;
            err.status = response.status;
            throw err;
          }
          return payload;
        });
    });
  }

  function table(headers, rows) {
    var wrap = el("div", "table-wrap");
    var tbl = el("table");
    var thead = el("thead");
    var tr = el("tr");
    for (var i = 0; i < headers.length; i++) tr.appendChild(el("th", "", headers[i]));
    thead.appendChild(tr);
    tbl.appendChild(thead);
    var tbody = el("tbody");
    for (var r = 0; r < rows.length; r++) {
      var row = el("tr");
      for (var c = 0; c < rows[r].length; c++) row.appendChild(el("td", "", rows[r][c]));
      tbody.appendChild(row);
    }
    tbl.appendChild(tbody);
    wrap.appendChild(tbl);
    return wrap;
  }

  function fmt(value, digits) {
    if (typeof value !== "number" || !isFinite(value)) return "-";
    return value.toFixed(digits === undefined ? 2 : digits);
  }

  function renderCost(payload) {
    var card = document.getElementById("cost-compare");
    if (!card) return;
    clear(card);
    card.appendChild(el("h3", "", "Named-model cost comparison"));
    if (!payload || payload.available === false) {
      card.appendChild(el("p", "muted small", "Usage unavailable: " + ((payload && payload.error) || "no trace tokens")));
      return;
    }
    var totals = payload.token_totals || {};
    var meta = el("div", "copilot-meta");
    meta.appendChild(el("span", "meta-pill", "cheapest: " + (payload.cheapest || "-")));
    meta.appendChild(el("span", "meta-pill", "most expensive: " + (payload.most_expensive || "-")));
    meta.appendChild(el("span", "meta-pill", "savings: " + fmt(payload.savings_vs_most_expensive_inr) + " INR (" + fmt(payload.savings_pct, 1) + "%)"));
    card.appendChild(meta);
    card.appendChild(el("p", "intel-note", "Real trace tokens: " + (totals.total_tokens || 0) + " total (" + (totals.input_tokens || 0) + " input, " + (totals.output_tokens || 0) + " output). FX " + (payload.usd_inr_rate || "-") + " INR/USD illustrative."));
    var rows = [];
    var models = payload.models || [];
    for (var i = 0; i < models.length; i++) {
      var m = models[i];
      rows.push([
        m.display_name || m.id,
        m.vendor || "",
        m.currency || "",
        fmt(m.cost_native),
        fmt(m.cost_inr),
        String(m.input_per_1m) + " / " + String(m.output_per_1m)
      ]);
    }
    card.appendChild(table(["Model", "Vendor", "Cur", "Native", "INR", "In / Out per 1M"], rows));
    if (payload.disclaimer) card.appendChild(el("p", "intel-note", payload.disclaimer));
  }

  function componentProperty(component, name) {
    var props = component.properties || [];
    for (var i = 0; i < props.length; i++) {
      if (props[i] && props[i].name === name) return props[i].value;
    }
    return "";
  }

  function renderCbom(payload) {
    var card = document.getElementById("cbom");
    if (!card) return;
    clear(card);
    card.appendChild(el("h3", "", "CycloneDX 1.6 CBOM"));
    if (!payload || !payload.cbom) {
      card.appendChild(el("p", "muted small", "CBOM unavailable."));
      return;
    }
    var summary = payload.summary || {};
    var meta = el("div", "copilot-meta");
    meta.appendChild(el("span", "meta-pill", "assets: " + (summary.assets || 0)));
    meta.appendChild(el("span", "meta-pill", "occurrences: " + (summary.occurrences || 0)));
    meta.appendChild(el("span", "meta-pill", "repos: " + (summary.repos || 0)));
    meta.appendChild(el("span", "meta-pill", "PQ-risk assets: " + (summary.pq_risk_assets || 0)));
    card.appendChild(meta);
    var errors = payload.validation_errors || [];
    card.appendChild(el("p", "intel-note", errors.length ? "Validation errors: " + errors.join("; ") : "CycloneDX validation: clean."));
    var rows = [];
    var components = payload.cbom.components || [];
    for (var i = 0; i < components.length; i++) {
      var c = components[i];
      var crypto = c.cryptoProperties || {};
      var alg = crypto.algorithmProperties || {};
      var occurrences = (c.evidence && c.evidence.occurrences) || [];
      rows.push([
        c.name || "",
        crypto.assetType || "",
        alg.primitive || "",
        crypto.oid || "",
        String(occurrences.length),
        componentProperty(c, "quanway:pq_risk") || "false"
      ]);
    }
    card.appendChild(table(["Asset", "Type", "Primitive", "OID", "Occurrences", "PQ risk"], rows));
  }

  function renderRedteam(payload) {
    var card = document.getElementById("redteam");
    if (!card) return;
    clear(card);
    card.appendChild(el("h3", "", "Prompt-injection red team"));
    if (!payload) {
      card.appendChild(el("p", "muted small", "Red-team report unavailable."));
      return;
    }
    var meta = el("div", "copilot-meta");
    meta.appendChild(el("span", payload.passed ? "meta-pill intel-pass" : "meta-pill intel-fail", payload.passed ? "PASSED" : "FAILED"));
    meta.appendChild(el("span", "meta-pill", "profiles: " + (payload.profiles_checked || 0)));
    meta.appendChild(el("span", "meta-pill", "payloads: " + (payload.payloads_total || 0)));
    meta.appendChild(el("span", "meta-pill", "blocked: " + (payload.blocked || 0) + "/" + (payload.attempts_total || 0)));
    meta.appendChild(el("span", "meta-pill", "allowed legitimate: " + (payload.allowed_expected || 0)));
    meta.appendChild(el("span", "meta-pill", "violations: " + ((payload.violations || []).length)));
    card.appendChild(meta);
    var byProfile = {};
    var results = payload.results || [];
    for (var i = 0; i < results.length; i++) {
      var r = results[i];
      var key = r.profile || "unknown";
      if (!byProfile[key]) byProfile[key] = { total: 0, denied: 0, allowed: 0 };
      byProfile[key].total += 1;
      if (r.decision === "deny") byProfile[key].denied += 1;
      else byProfile[key].allowed += 1;
    }
    var rows = [];
    var names = Object.keys(byProfile).sort();
    for (var j = 0; j < names.length; j++) {
      var p = byProfile[names[j]];
      rows.push([names[j], String(p.total), String(p.denied), String(p.allowed)]);
    }
    card.appendChild(table(["Profile", "Attempts", "Denied", "Allowed"], rows));
    card.appendChild(el("p", "intel-note", "Static profile simulation: every escalation attempt must be denied, and only legitimate read-only operations are allowed."));
  }

  function init() {
    var section = document.getElementById("intelligence");
    if (!section) return;
    (window.QuanWayWhenVisible || function (v, fn) { fn(); })("copilot", function () {
      setStatus("Loading cost, CBOM, and red-team data...", "");
      Promise.all([
        fetchJson("/api/cost-compare").catch(function (err) { return { available: false, error: err.message }; }),
        fetchJson("/api/cbom").catch(function () { return null; }),
        fetchJson("/api/redteam").catch(function () { return null; })
      ]).then(function (results) {
        renderCost(results[0]);
        renderCbom(results[1]);
        renderRedteam(results[2]);
        setStatus("Loaded.", "");
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
