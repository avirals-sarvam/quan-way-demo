"use strict";

(function () {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const SEVERITY_COLORS = {
    critical: "#ffffff",
    high: "#e5e5e5",
    medium: "#bdbdbd",
    low: "#9a9a9a",
    info: "#8f8f8f",
    blocked: "#a3a3a3",
    ready: "#ffffff",
  };
  const SEVERITY_ORDER = ["critical", "high", "medium", "low", "info", "blocked", "ready"];

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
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

  function badge(text, kind) {
    return el("span", "badge badge-" + (kind || "muted"), text);
  }

  function decisionKind(decision) {
    if (decision === "READY") return "ready";
    if (decision === "BLOCKED") return "blocked";
    if (decision === "NOT_SCANNED") return "not-scanned";
    return "unknown";
  }

  function statusKind(status) {
    if (status === "pass" || status === "ok") return "ready";
    if (status === "fail" || status === "error") return "blocked";
    if (status === "not_run" || status === "unavailable" || status === "skipped") return "muted";
    return "unknown";
  }

  function severityKind(severity) {
    if (severity === "critical") return "critical";
    if (severity === "high") return "high";
    if (severity === "medium") return "medium";
    if (severity === "low") return "low";
    if (severity === "blocked") return "blocked";
    if (severity === "ready") return "ready";
    return "muted";
  }

  function severityColor(severity) {
    return SEVERITY_COLORS[severity] || SEVERITY_COLORS.info;
  }

  function fmtNum(value) {
    if (typeof value !== "number" || !isFinite(value)) return "-";
    return value.toLocaleString("en-IN");
  }

  function fmtInr(value) {
    if (typeof value !== "number" || !isFinite(value)) return "-";
    return "\u20B9" + value.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  }

  function fmtMs(value) {
    if (typeof value !== "number" || !isFinite(value)) return "-";
    if (value === 0) return "0 ms";
    if (value < 0.01) return value.toFixed(4) + " ms";
    if (value < 1) return value.toFixed(2) + " ms";
    if (value < 100) return value.toFixed(2) + " ms";
    return value.toFixed(1) + " ms";
  }

  function fmtDuration(value) {
    if (typeof value !== "number" || !isFinite(value)) return "-";
    return fmtNum(value) + " ms";
  }

  function shortHash(value) {
    if (!value) return "-";
    const text = String(value);
    return text.length > 16 ? text.slice(0, 12) + "\u2026" : text;
  }

  function truncateLabel(value, maxLen) {
    const text = value === undefined || value === null ? "" : String(value);
    if (text.length <= maxLen) return text;
    return text.slice(0, Math.max(1, maxLen - 1)) + "\u2026";
  }

  function statBox(label, value) {
    const box = el("div", "stat-box");
    box.appendChild(el("div", "label", label));
    const val = el("div", "value");
    if (value instanceof Node) {
      val.appendChild(value);
    } else {
      val.textContent = value === undefined || value === null || value === "" ? "-" : String(value);
    }
    box.appendChild(val);
    return box;
  }

  function kvList(pairs) {
    const dl = el("dl", "kv");
    for (const [label, value] of pairs) {
      dl.appendChild(el("dt", null, label));
      const dd = el("dd", null, value === undefined || value === null || value === "" ? "-" : value);
      dl.appendChild(dd);
    }
    return dl;
  }

  function kvNodeList(pairs) {
    const dl = el("dl", "kv");
    for (const [label, value] of pairs) {
      dl.appendChild(el("dt", null, label));
      const dd = el("dd");
      if (value instanceof Node) {
        dd.appendChild(value);
      } else {
        dd.textContent = value === undefined || value === null || value === "" ? "-" : String(value);
      }
      dl.appendChild(dd);
    }
    return dl;
  }

  function buildTable(headers, rows) {
    const wrap = el("div", "table-wrap");
    const table = el("table");
    const thead = el("thead");
    const headRow = el("tr");
    for (const h of headers) headRow.appendChild(el("th", null, h));
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = el("tbody");
    for (const row of rows) {
      const tr = el("tr");
      for (const cell of row) {
        if (cell instanceof Node) {
          const td = el("td");
          td.appendChild(cell);
          tr.appendChild(td);
        } else {
          tr.appendChild(el("td", null, cell));
        }
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function errorBox(message) {
    return el("div", "error-box", message);
  }

  function setStatus(node, message, kind) {
    if (!node) return;
    node.textContent = message || "";
    node.className = "status-line" + (kind ? " is-" + kind : "");
  }

  function fetchJson(url, options) {
    return fetch(url, options).then(function (response) {
      return response
        .json()
        .catch(function () {
          return {};
        })
        .then(function (payload) {
          if (!response.ok) {
            const hasCode = payload && typeof payload.error === "string" && payload.error;
            const code = hasCode ? payload.error : "HTTP " + response.status;
            const detail = payload && typeof payload.detail === "string" && payload.detail ? " - " + payload.detail : "";
            const suffix = hasCode ? " (HTTP " + response.status + ")" : "";
            const err = new Error(code + detail + suffix);
            err.code = code;
            err.detail = payload && typeof payload.detail === "string" ? payload.detail : "";
            err.status = response.status;
            throw err;
          }
          return payload;
        });
    });
  }

  function formatAlgorithms(value) {
    if (value === undefined || value === null) return "-";
    if (Array.isArray(value)) return value.length ? value.join(", ") : "-";
    if (typeof value === "object") {
      const parts = [];
      for (const key of Object.keys(value)) {
        const item = value[key];
        if (item === undefined || item === null || item === "") continue;
        parts.push(key + ": " + (Array.isArray(item) ? item.join(", ") : String(item)));
      }
      return parts.length ? parts.join("; ") : "-";
    }
    return String(value);
  }

  function formatFileList(files) {
    if (!Array.isArray(files) || files.length === 0) return "-";
    return files
      .map(function (item) {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") return item.path || item.file || JSON.stringify(item);
        return String(item);
      })
      .join(", ");
  }

  function diffLineClass(line) {
    if (line.indexOf("+++") === 0 || line.indexOf("---") === 0) return "diff-meta";
    if (line.indexOf("@@") === 0) return "diff-hunk";
    if (line.charAt(0) === "+") return "diff-add";
    if (line.charAt(0) === "-") return "diff-del";
    return "diff-ctx";
  }

  // ------------------------------------------------------------------
  // Overview and repo cards
  // ------------------------------------------------------------------

  function overviewSignature(repos) {
    return JSON.stringify((repos || []).map(function (repo) {
      return [
        repo.id,
        repo.decision,
        repo.score,
        repo.blockers_count,
        repo.findings_count,
        repo.status,
        repo.commit,
        !!repo.migration_target,
        !!repo.scanned,
        repo.category,
      ];
    }));
  }

  function wireRepoCards() {
    const container = document.getElementById("repo-cards");
    if (!container || container.dataset.delegated === "true") return;
    container.dataset.delegated = "true";
    container.addEventListener("click", function (event) {
      const target = event.target;
      if (!target || typeof target.closest !== "function") return;
      const card = target.closest(".repo-card");
      if (!card) return;
      const repoId = card.dataset.repoId;
      if (!repoId) return;
      const auditBtn = target.closest(".audit-btn");
      if (auditBtn) {
        if (auditBtn.disabled) return;
        runAudit(repoId);
        return;
      }
      const scanBtn = target.closest(".live-scan-btn");
      if (scanBtn) {
        if (scanBtn.disabled) return;
        runCardLiveScan(repoId, scanBtn.dataset.url || ("https://github.com/" + repoId));
        return;
      }
      selectRepo(repoId);
    });
  }

  function renderRepoCards(repos) {
    const container = document.getElementById("repo-cards");
    if (!container) return;
    clear(container);
    container.dataset.overviewSig = overviewSignature(repos);
    for (const repo of repos) {
      const card = el("article", "repo-card");
      card.dataset.repoId = repo.id;
      card.dataset.decision = repo.decision || "UNKNOWN";
      card.dataset.status = repo.status || "";
      card.dataset.search = [repo.id, repo.category, repo.ecosystem, repo.decision, repo.status]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const head = el("div", "repo-card-head");
      head.appendChild(el("h3", null, repo.id));

      const badges = el("div", "badge-row");
      badges.appendChild(badge(repo.decision || "UNKNOWN", decisionKind(repo.decision)));
      if (repo.migration_target) badges.appendChild(badge("migration target", "info"));
      else if (repo.scanned) badges.appendChild(badge("public scan", "info"));
      else badges.appendChild(badge("catalog only", "muted"));
      if (repo.category) badges.appendChild(badge(repo.category, "muted"));
      head.appendChild(badges);
      card.appendChild(head);

      const metrics = el("div", "metrics");
      const score = el("span");
      score.appendChild(el("strong", null, repo.score === null || repo.score === undefined ? "-" : repo.score));
      score.appendChild(document.createTextNode(" score (sort key)"));
      metrics.appendChild(score);

      const blockers = el("span");
      blockers.appendChild(el("strong", null, fmtNum(repo.blockers_count)));
      blockers.appendChild(document.createTextNode(" blockers"));
      metrics.appendChild(blockers);

      const findings = el("span");
      findings.appendChild(el("strong", null, fmtNum(repo.findings_count)));
      findings.appendChild(document.createTextNode(" findings"));
      metrics.appendChild(findings);

      card.appendChild(metrics);

      const foot = el("div", "repo-card-foot");
      foot.appendChild(el("div", "muted mono", repo.commit ? shortHash(repo.commit) : "no commit pinned"));

      const actions = el("div", "repo-card-actions");
      const detailsBtn = el("button", "btn btn-secondary", "Details");
      detailsBtn.type = "button";
      actions.appendChild(detailsBtn);

      if (repo.status === "catalog_only") {
        const scanBtn = el("button", "btn btn-primary live-scan-btn", "Live Scan");
        scanBtn.type = "button";
        scanBtn.dataset.repoId = repo.id;
        scanBtn.dataset.url = "https://github.com/" + repo.id;
        actions.appendChild(scanBtn);
      } else {
        const auditBtn = el("button", "btn btn-primary audit-btn", "Audit now");
        auditBtn.type = "button";
        auditBtn.dataset.repoId = repo.id;
        actions.appendChild(auditBtn);
      }
      foot.appendChild(actions);
      card.appendChild(foot);

      const status = el("div", "repo-status repo-card-status");
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      status.hidden = true;
      card.appendChild(status);

      container.appendChild(card);
    }
    applyRepoFilters();
    applyAllRepoStatuses();
  }

  let repoFilter = "all";
  let repoQuery = "";
  const repoStatuses = {};
  let drawerReturnFocus = null;

  function updateRepoFilterButtons() {
    const buttons = document.querySelectorAll(".repo-filter");
    for (const btn of buttons) {
      const active = btn.dataset.repoFilter === repoFilter;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }
  }

  function applyRepoFilters() {
    const container = document.getElementById("repo-cards");
    if (!container) return;
    const cards = Array.from(container.querySelectorAll(".repo-card"));
    const query = repoQuery.trim().toLowerCase();
    let shown = 0;
    for (const card of cards) {
      const decision = (card.dataset.decision || "").toUpperCase();
      const status = card.dataset.status || "";
      let match = true;
      if (repoFilter === "blocked") match = decision === "BLOCKED";
      else if (repoFilter === "ready") match = decision === "READY";
      else if (repoFilter === "catalog") match = status === "catalog_only";
      if (match && query) {
        const haystack = (card.dataset.search || card.textContent || "").toLowerCase();
        match = haystack.indexOf(query) !== -1;
      }
      card.hidden = !match;
      if (match) shown += 1;
    }
    const empty = document.getElementById("repo-empty");
    if (empty) {
      empty.hidden = shown !== 0 || cards.length === 0;
      empty.textContent = query
        ? "No repositories match \"" + repoQuery.trim() + "\"."
        : "No repositories match this filter.";
    }
    const count = document.getElementById("repo-filter-count");
    if (count) count.textContent = "Showing " + shown + " of " + cards.length;
  }

  function updateStatusNode(node, state) {
    if (!node) return;
    node.classList.remove("is-busy", "is-ok", "is-error", "is-warn");
    clear(node);
    if (!state || !state.message) {
      node.hidden = true;
      return;
    }
    node.hidden = false;
    if (state.kind) node.classList.add("is-" + state.kind);
    if (state.busy) {
      node.classList.add("is-busy");
      const bar = el("span", "repo-progress");
      bar.setAttribute("aria-hidden", "true");
      node.appendChild(bar);
    }
    node.appendChild(el("span", "repo-status-text", state.message));
  }

  function applyRepoStatus(repoId) {
    const state = repoStatuses[repoId];
    const cards = document.querySelectorAll(".repo-card");
    for (const card of cards) {
      if (card.dataset.repoId !== repoId) continue;
      updateStatusNode(card.querySelector(".repo-card-status"), state);
    }
    if (selectedRepoId === repoId) {
      updateStatusNode(document.querySelector("#repo-detail .detail-audit-status"), state);
    }
  }

  function applyAllRepoStatuses() {
    for (const repoId of Object.keys(repoStatuses)) applyRepoStatus(repoId);
  }

  function setRepoStatus(repoId, message, kind, busy) {
    repoStatuses[repoId] = { message: message || "", kind: kind || "", busy: !!busy };
    applyRepoStatus(repoId);
  }

  function liveScanSummaryMessage(payload, fallbackId) {
    const id = (payload.repo && payload.repo.id) || fallbackId;
    return (
      (payload.replay ? "Recorded preview for " : "Scan complete for ") + id + ": " +
      (payload.decision || "UNKNOWN") +
      " (score " + (payload.score === null || payload.score === undefined ? "-" : payload.score) +
      ", " + fmtNum(payload.blockers_count) + " blockers, " + fmtNum(payload.findings_count) + " findings)."
    );
  }

  function liveScanErrorMessage(err, url) {
    const code = err && err.code ? err.code : "";
    const detail = err && err.detail ? err.detail : "";
    if (code === "repo_not_found") {
      return "Repository not found on GitHub: " + url + ". It may have been renamed, moved, or made private.";
    }
    if (code === "bad_request") {
      return "Enter a public GitHub URL like https://github.com/owner/repo.";
    }
    if (code === "scan_timeout") {
      return "Live scan timed out while cloning " + url + ". Try again or pick a smaller repository.";
    }
    if (code === "repo_too_large") {
      return "Repository is too large for a live scan" + (detail ? ": " + detail : ".");
    }
    if (code === "git_unavailable") {
      return "Live scan is unavailable because git was not found on the server.";
    }
    return "Live scan failed for " + url + ": " + (err && err.message ? err.message : "unknown error");
  }

  function setLiveScanBusy(repoId, busy) {
    const buttons = document.querySelectorAll(".live-scan-btn");
    for (const btn of buttons) {
      if (btn.dataset.repoId !== repoId) continue;
      if (busy) {
        if (!btn.dataset.idleLabel) btn.dataset.idleLabel = btn.textContent;
        btn.textContent = "Scanning...";
        btn.disabled = true;
        btn.classList.add("is-busy");
        btn.setAttribute("aria-busy", "true");
      } else {
        btn.textContent = btn.dataset.idleLabel || "Live Scan";
        btn.disabled = false;
        btn.classList.remove("is-busy");
        btn.removeAttribute("aria-busy");
      }
    }
  }

  function runCardLiveScan(repoId, url) {
    if (liveScanInProgress) {
      setRepoStatus(repoId, "A live scan is already running. Wait for it to finish.", "error", false);
      return;
    }
    setLiveScanBusy(repoId, true);
    setRepoStatus(repoId, "Cloning and scanning " + url + " read-only...", "busy", true);
    startLiveScan(url, { reveal: true })
      .then(function (payload) {
        if (payload && payload.decision) {
          setRepoStatus(repoId, liveScanSummaryMessage(payload, repoId), payload.decision === "READY" ? "ok" : "warn", false);
        }
      })
      .catch(function (err) {
        setRepoStatus(repoId, liveScanErrorMessage(err, url), "error", false);
      })
      .finally(function () {
        setLiveScanBusy(repoId, false);
      });
  }

  function runDrawerLiveScan(repoId, url) {
    if (liveScanInProgress) {
      setRepoStatus(repoId, "A live scan is already running. Wait for it to finish.", "error", false);
      return;
    }
    setLiveScanBusy(repoId, true);
    setRepoStatus(repoId, "Cloning and scanning " + url + " read-only...", "busy", true);
    startLiveScan(url, { reveal: true })
      .then(function (payload) {
        if (payload && payload.decision) {
          setRepoStatus(repoId, liveScanSummaryMessage(payload, repoId), payload.decision === "READY" ? "ok" : "warn", false);
          closeRepoDrawer();
        }
      })
      .catch(function (err) {
        setRepoStatus(repoId, liveScanErrorMessage(err, url), "error", false);
      })
      .finally(function () {
        setLiveScanBusy(repoId, false);
      });
  }

  function openRepoDrawer() {
    const drawer = document.getElementById("repo-drawer");
    if (!drawer) return;
    if (drawer.hidden) {
      drawerReturnFocus = document.activeElement;
      drawer.hidden = false;
      drawer.setAttribute("aria-hidden", "false");
      document.documentElement.classList.add("drawer-open");
      window.requestAnimationFrame(function () {
        drawer.classList.add("is-open");
      });
    }
    const panel = document.getElementById("repo-detail");
    if (panel && typeof panel.focus === "function") {
      panel.focus({ preventScroll: true });
    }
  }

  function closeRepoDrawer() {
    const drawer = document.getElementById("repo-drawer");
    if (!drawer || drawer.hidden) return;
    drawer.classList.remove("is-open");
    drawer.hidden = true;
    drawer.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("drawer-open");
    selectedRepoId = null;
    const selected = document.querySelectorAll(".repo-card.selected");
    for (const card of selected) card.classList.remove("selected");
    if (window.location.hash.indexOf("#repo=") === 0) {
      history.replaceState(null, "", "#repositories");
    }
    if (drawerReturnFocus && typeof drawerReturnFocus.focus === "function") {
      drawerReturnFocus.focus({ preventScroll: true });
    }
    drawerReturnFocus = null;
  }

  function wireRepoBrowser() {
    const search = document.getElementById("repo-search");
    if (search) {
      search.addEventListener("input", function () {
        repoQuery = search.value || "";
        applyRepoFilters();
      });
    }
    const filters = document.getElementById("repo-filters");
    if (filters) {
      filters.addEventListener("click", function (event) {
        const target = event.target;
        if (!target || typeof target.closest !== "function") return;
        const btn = target.closest(".repo-filter");
        if (!btn) return;
        repoFilter = btn.dataset.repoFilter || "all";
        updateRepoFilterButtons();
        applyRepoFilters();
      });
    }
    const drawer = document.getElementById("repo-drawer");
    if (drawer) {
      drawer.addEventListener("click", function (event) {
        const target = event.target;
        if (!target || typeof target.closest !== "function") return;
        if (target.closest("[data-drawer-close]")) {
          closeRepoDrawer();
          return;
        }
        const auditBtn = target.closest(".audit-btn");
        if (auditBtn) {
          if (auditBtn.disabled) return;
          runAudit(auditBtn.dataset.repoId || selectedRepoId);
          return;
        }
        const scanBtn = target.closest(".live-scan-btn");
        if (scanBtn) {
          if (scanBtn.disabled) return;
          const repoId = scanBtn.dataset.repoId || selectedRepoId;
          runDrawerLiveScan(repoId, scanBtn.dataset.url || ("https://github.com/" + repoId));
          return;
        }
        const fixBtn = target.closest(".fix-loop-btn");
        if (fixBtn) {
          if (fixBtn.disabled) return;
          runDrawerFixLoop(fixBtn.dataset.repoId || selectedRepoId, fixBtn);
          return;
        }
        const proofBtn = target.closest(".proof-run-btn");
        if (proofBtn) {
          if (proofBtn.disabled) return;
          runDrawerProof(proofBtn.dataset.repoId || selectedRepoId, null, proofBtn);
          return;
        }
        const universalBtn = target.closest(".universal-prove-btn");
        if (universalBtn) {
          if (universalBtn.disabled) return;
          const panel = document.getElementById("repo-detail");
          runUniversalProof({
            repoId: universalBtn.dataset.repoId || selectedRepoId,
            button: universalBtn,
            container: panel ? panel.querySelector(".detail-universal-proof") : null,
            status: panel ? panel.querySelector(".detail-universal-status") : null,
          });
          return;
        }
        const downloadBtn = target.closest(".proof-download-btn");
        if (downloadBtn) {
          if (downloadBtn.disabled) return;
          downloadProofBundle(downloadBtn);
          return;
        }
      });
      drawer.addEventListener("change", function (event) {
        const target = event.target;
        if (!target || !target.classList) return;
        if (target.classList.contains("detail-inject-downgrade")) {
          runDrawerProof(target.dataset.repoId || selectedRepoId, target.checked, null);
        }
      });
    }
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      const node = document.getElementById("repo-drawer");
      if (node && !node.hidden) {
        event.preventDefault();
        closeRepoDrawer();
      }
    });
  }

  function renderLimits(limits) {
    const list = document.getElementById("limits-list");
    clear(list);
    for (const item of limits || []) {
      list.appendChild(el("li", null, item));
    }
  }

  // ------------------------------------------------------------------
  // Repo detail
  // ------------------------------------------------------------------

  function renderBlockers(blockers) {
    const section = el("div");
    section.appendChild(el("h4", null, "What to fix first"));
    if (!blockers || blockers.length === 0) {
      section.appendChild(el("p", "muted", "No blockers. The binary decision is READY."));
      return section;
    }
    const list = el("ul", "blocker-list");
    for (const blocker of blockers) {
      const item = el("li", "blocker-item");
      const head = el("div");
      head.appendChild(badge(blocker.severity || "high", severityKind(blocker.severity || "high")));
      head.appendChild(document.createTextNode(" "));
      head.appendChild(el("strong", null, blocker.id || blocker.code || "blocker"));
      item.appendChild(head);
      item.appendChild(el("div", null, blocker.message || ""));
      const meta = [];
      if (blocker.path) meta.push(blocker.path + (blocker.line ? ":" + blocker.line : ""));
      if (blocker.rule_id) meta.push(blocker.rule_id);
      if (blocker.advisory_id) meta.push(blocker.advisory_id);
      if (meta.length) item.appendChild(el("div", "meta", meta.join(" | ")));
      list.appendChild(item);
    }
    section.appendChild(list);
    return section;
  }

  function renderScoreBreakdown(breakdown) {
    const section = el("div");
    section.appendChild(el("h4", null, "Score breakdown (sort key only)"));
    if (!breakdown) {
      section.appendChild(el("p", "muted", "No score breakdown available."));
      return section;
    }
    const parts = [
      ["dependency", breakdown.dep],
      ["crypto", breakdown.crypto],
      ["migration", breakdown.migration],
      ["evidence", breakdown.evidence],
    ];
    for (const [label, value] of parts) {
      const row = el("div", "bar-row");
      row.appendChild(el("span", null, label));
      const track = el("div", "bar-track");
      const fill = el("div", "bar-fill");
      const pct = typeof value === "number" ? Math.max(0, Math.min(100, value)) : 0;
      fill.style.width = pct + "%";
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el("span", "mono", typeof value === "number" ? String(value) : "-"));
      section.appendChild(row);
    }
    if (breakdown.note) section.appendChild(el("p", "muted", breakdown.note));
    return section;
  }

  function renderFindings(findings) {
    const section = el("div");
    section.appendChild(el("h4", null, "Findings"));
    if (!findings || findings.length === 0) {
      section.appendChild(el("p", "muted", "No findings."));
      return section;
    }

    const filters = el("div", "filters");
    const severitySelect = el("select");
    const scopeSelect = el("select");
    const categorySelect = el("select");
    const countLabel = el("span", "muted");

    function addOption(select, value, label) {
      const option = el("option", null, label);
      option.value = value;
      select.appendChild(option);
    }

    addOption(severitySelect, "", "all severities");
    addOption(scopeSelect, "", "all scopes");
    addOption(categorySelect, "", "all categories");

    const severities = new Set();
    const scopes = new Set();
    const categories = new Set();
    for (const f of findings) {
      if (f.severity) severities.add(f.severity);
      if (f.scope) scopes.add(f.scope);
      if (f.category) categories.add(f.category);
    }
    for (const s of Array.from(severities).sort()) addOption(severitySelect, s, s);
    for (const s of Array.from(scopes).sort()) addOption(scopeSelect, s, s);
    for (const s of Array.from(categories).sort()) addOption(categorySelect, s, s);

    filters.appendChild(el("span", "muted", "Filter:"));
    filters.appendChild(severitySelect);
    filters.appendChild(scopeSelect);
    filters.appendChild(categorySelect);
    filters.appendChild(countLabel);
    section.appendChild(filters);

    const list = el("ul", "finding-list");
    section.appendChild(list);

    function draw() {
      clear(list);
      const sev = severitySelect.value;
      const scope = scopeSelect.value;
      const cat = categorySelect.value;
      const filtered = findings.filter(function (f) {
        return (!sev || f.severity === sev) && (!scope || f.scope === scope) && (!cat || f.category === cat);
      });
      countLabel.textContent = filtered.length + " of " + findings.length + " findings";
      const limit = 200;
      for (const f of filtered.slice(0, limit)) {
        const item = el("li", "finding-item");
        const head = el("div");
        head.appendChild(badge(f.severity || "info", severityKind(f.severity || "info")));
        head.appendChild(document.createTextNode(" "));
        head.appendChild(el("strong", null, f.rule_id || f.advisory_id || f.id || "finding"));
        if (f.scope) {
          head.appendChild(document.createTextNode(" "));
          head.appendChild(badge(f.scope, f.scope === "runtime" ? "info" : "muted"));
        }
        if (f.category) {
          head.appendChild(document.createTextNode(" "));
          head.appendChild(badge(f.category, "muted"));
        }
        item.appendChild(head);
        const location = (f.path || "") + (f.line ? ":" + f.line : "");
        if (location) item.appendChild(el("div", "mono", location));
        if (f.evidence) item.appendChild(el("div", "meta", "evidence: " + f.evidence));
        const meta = [];
        if (f.confidence) meta.push("confidence: " + f.confidence);
        if (f.package) meta.push("package: " + f.package + (f.package_version ? "@" + f.package_version : ""));
        if (f.remediation) meta.push("remediation: " + f.remediation);
        if (meta.length) item.appendChild(el("div", "meta", meta.join(" | ")));
        list.appendChild(item);
      }
      if (filtered.length > limit) {
        list.appendChild(el("li", "muted", "Showing first " + limit + " of " + filtered.length + " findings."));
      }
    }

    severitySelect.addEventListener("change", draw);
    scopeSelect.addEventListener("change", draw);
    categorySelect.addEventListener("change", draw);
    draw();
    return section;
  }

  function renderMigrationArtifact(migration) {
    const section = el("div");
    section.appendChild(el("h4", null, "Migration evidence"));
    if (!migration) {
      section.appendChild(el("p", "muted", "No migration artifact for this repository."));
      return section;
    }
    const isReal = migration.real_repo && migration.real_repo.verified;
    const badges = el("div", "badge-row");
    badges.appendChild(badge(isReal ? "real public repo" : "clearly labeled fixture", isReal ? "ready" : "unknown"));
    if (migration.before && migration.after) {
      badges.appendChild(badge("before: " + migration.before.decision, decisionKind(migration.before.decision)));
      badges.appendChild(badge("after: " + migration.after.decision, decisionKind(migration.after.decision)));
    }
    section.appendChild(badges);

    const pairs = [];
    if (migration.real_repo) {
      pairs.push(["Real repo", migration.real_repo.repo]);
      pairs.push(["Pinned commit", migration.real_repo.commit]);
      pairs.push(["Clone dir", migration.real_repo.clone_dir]);
    }
    if (migration.fixture_label) pairs.push(["Fixture label", migration.fixture_label]);
    if (migration.patch) {
      pairs.push(["Patch", migration.patch.path]);
      pairs.push(["Patch SHA-256", migration.patch.sha256]);
      pairs.push(["Go mod bump", migration.patch.go_mod_bump]);
    }
    if (migration.before && migration.after) {
      pairs.push(["Before score", String(migration.before.score)]);
      pairs.push(["After score", String(migration.after.score)]);
      pairs.push(["After algorithms", JSON.stringify(migration.after.algorithms)]);
    }
    section.appendChild(kvList(pairs));

    if (migration.after && migration.after.exceptions && migration.after.exceptions.length) {
      section.appendChild(el("h4", null, "Time-bound exceptions"));
      const excRows = migration.after.exceptions.map(function (exc) {
        return [exc.id, exc.status, exc.expires_at, exc.approved_by, exc.reason];
      });
      section.appendChild(buildTable(["id", "status", "expires", "approved by", "reason"], excRows));
    }

    if (migration.test_runs && migration.test_runs.length) {
      section.appendChild(el("h4", null, "Go test runs (offline)"));
      const rows = migration.test_runs.map(function (run) {
        return [
          run.command,
          run.tags || "(default)",
          String(run.passed),
          String(run.failed),
          String(run.skipped),
          run.exit_code === 0 ? "pass" : "fail",
        ];
      });
      section.appendChild(buildTable(["command", "tags", "passed", "failed", "skipped", "exit"], rows));
    }
    return section;
  }

  function renderRepoDetail(detail) {
    const container = document.getElementById("repo-detail");
    clear(container);
    container.hidden = false;

    const repo = detail.repo || {};
    const report = detail.report;
    const migration = detail.migration;

    const head = el("div", "detail-head");
    const titleWrap = el("div", "detail-title");
    const title = el("h3", null, repo.id || "Repository");
    title.id = "repo-detail-title";
    titleWrap.appendChild(title);
    const badges = el("div", "badge-row");
    if (report) {
      badges.appendChild(badge(report.release_decision || "UNKNOWN", decisionKind(report.release_decision)));
    } else {
      badges.appendChild(badge("no report", "unknown"));
    }
    if (repo.category) badges.appendChild(badge(repo.category, "muted"));
    if (repo.ecosystem) badges.appendChild(badge(repo.ecosystem, "muted"));
    titleWrap.appendChild(badges);
    head.appendChild(titleWrap);

    const headActions = el("div", "detail-head-actions");
    if (repo.status === "catalog_only") {
      const scanBtn = el("button", "btn btn-primary live-scan-btn", "Live Scan");
      scanBtn.type = "button";
      scanBtn.dataset.repoId = repo.id;
      scanBtn.dataset.url = "https://github.com/" + repo.id;
      headActions.appendChild(scanBtn);
    } else {
      const auditBtn = el("button", "btn btn-primary audit-btn", "Audit now");
      auditBtn.type = "button";
      auditBtn.dataset.repoId = repo.id;
      headActions.appendChild(auditBtn);
    }
    const closeBtn = el("button", "btn btn-secondary detail-close", "Close");
    closeBtn.type = "button";
    closeBtn.dataset.drawerClose = "true";
    closeBtn.setAttribute("aria-label", "Close repository details");
    headActions.appendChild(closeBtn);
    head.appendChild(headActions);
    container.appendChild(head);

    const detailStatus = el("div", "repo-status detail-audit-status");
    detailStatus.setAttribute("role", "status");
    detailStatus.setAttribute("aria-live", "polite");
    detailStatus.hidden = true;
    container.appendChild(detailStatus);
    updateStatusNode(detailStatus, repoStatuses[repo.id]);

    if (!report) {
      container.appendChild(
        el(
          "p",
          "muted",
          repo.status === "catalog_only"
            ? "Catalog-only entry. Run a Live Scan to clone and scan it read-only."
            : "No audit report found under artifacts/audits/ for this repository."
        )
      );
      if (migration) container.appendChild(renderMigrationArtifact(migration));
      return;
    }

    const stats = el("div", "detail-grid detail-grid--6");
    stats.appendChild(statBox("Decision", badge(report.release_decision || "UNKNOWN", decisionKind(report.release_decision))));
    stats.appendChild(statBox("Score (sort key)", String(report.score)));
    stats.appendChild(statBox("Blockers", fmtNum((report.blockers || []).length)));
    stats.appendChild(statBox("Findings", fmtNum((report.findings || []).length)));
    stats.appendChild(statBox("Commit", repo.commit ? shortHash(repo.commit) : "-"));
    stats.appendChild(statBox("Report ID", shortHash(report.report_id)));
    container.appendChild(stats);

    const decision = report.release_decision || "UNKNOWN";
    if (decision === "BLOCKED" || repo.id === "golang-jwt/jwt" || repo.id === "legacy-go-jwt-service" || repo.id === "ONDC-Official/ondc-crypto-sdk-go") {
      container.appendChild(renderFixLoopSection(repo, report));
    }

    const graphSection = el("div", "detail-graph");
    graphSection.appendChild(el("h4", null, "Blast radius"));
    const graphWrap = el("div", "graph-wrap");
    graphSection.appendChild(graphWrap);
    container.appendChild(graphSection);
    renderBlastRadius(graphWrap, detail.blast_radius);

    container.appendChild(renderBlockers(report.blockers || []));
    container.appendChild(renderScoreBreakdown(report.score_breakdown));

    if (report.migration) {
      const mig = el("div");
      mig.appendChild(el("h4", null, "Migration state"));
      mig.appendChild(kvList([
        ["State", report.migration.state],
        ["Required", String(report.migration.required)],
        ["Target", report.migration.target || "-"],
        ["Verification passed", String(report.migration.verification_passed)],
        ["Next events", (report.migration.next_events || []).join(", ") || "-"],
        ["Note", report.migration.note || "-"],
      ]));
      container.appendChild(mig);
    }

    if (migration) container.appendChild(renderMigrationArtifact(migration));

    if (report.formal) {
      const formal = el("div");
      formal.appendChild(el("h4", null, "Formal verification status"));
      formal.appendChild(kvList([
        ["Formal OK", String(report.formal.formal_ok)],
        ["Python checker", (report.formal.python_checker || {}).status || "-"],
        ["ITF replay", (report.formal.itf_replay || {}).status || "-"],
        ["Quint", (report.formal.quint || {}).status || "-"],
        ["Note", report.formal.note || "-"],
      ]));
      container.appendChild(formal);
    }

    if (report.workflow_graph_hash) {
      const wf = el("div");
      wf.appendChild(el("h4", null, "Workflow graph hash"));
      wf.appendChild(el("p", "mono", report.workflow_graph_hash));
      container.appendChild(wf);
    }

    if (report.tool_runs && report.tool_runs.length) {
      const tools = el("div");
      tools.appendChild(el("h4", null, "Tool runs"));
      const rows = report.tool_runs.map(function (run) {
        return [run.tool, run.status, run.version || "-", run.required ? "yes" : "no", run.reason || "-"];
      });
      tools.appendChild(buildTable(["tool", "status", "version", "required", "reason"], rows));
      container.appendChild(tools);
    }

    container.appendChild(renderFindings(report.findings || []));

    if (report.catalog_coverage && report.catalog_coverage.entries) {
      const cov = el("div");
      cov.appendChild(el("h4", null, "India Stack catalog coverage"));
      const rows = report.catalog_coverage.entries.map(function (entry) {
        return [
          entry.id,
          entry.status,
          entry.not_scanned ? "not scanned" : (entry.scanned ? "scanned" : "unknown"),
          entry.readiness || "unknown",
          entry.commit ? shortHash(entry.commit) : "-",
        ];
      });
      cov.appendChild(buildTable(["id", "status", "coverage", "readiness", "commit"], rows));
      container.appendChild(cov);
    }
  }

  let auditInProgress = false;
  let selectedRepoId = null;

  function setAuditStatus(message, kind) {
    const status = document.getElementById("audit-status");
    if (!status) return;
    status.textContent = message || "";
    status.className = "audit-status" + (kind ? " is-" + kind : "");
  }

  function setAuditBusy(repoId, busy) {
    const buttons = document.querySelectorAll(".audit-btn");
    for (const btn of buttons) {
      if (btn.dataset.repoId !== repoId) continue;
      if (busy) {
        if (!btn.dataset.idleLabel) btn.dataset.idleLabel = btn.textContent;
        btn.textContent = "Auditing...";
        btn.disabled = true;
        btn.classList.add("is-busy");
        btn.setAttribute("aria-busy", "true");
      } else {
        btn.textContent = btn.dataset.idleLabel || "Audit now";
        btn.disabled = false;
        btn.classList.remove("is-busy");
        btn.removeAttribute("aria-busy");
      }
    }
  }

  function runAudit(repoId) {
    if (auditInProgress) {
      setAuditStatus("An audit is already running. Wait for it to finish.", "error");
      setRepoStatus(repoId, "An audit is already running. Wait for it to finish.", "error", false);
      return;
    }
    auditInProgress = true;
    setAuditBusy(repoId, true);
    setAuditStatus("Auditing " + repoId + "...", "busy");
    setRepoStatus(repoId, "Auditing " + repoId + "...", "busy", true);

    fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo_id: repoId }),
    })
      .then(function (response) {
        return response
          .json()
          .catch(function () {
            return {};
          })
          .then(function (payload) {
            if (!response.ok) {
              const code = payload && payload.error ? payload.error : "HTTP " + response.status;
              const detail = payload && payload.detail ? " (" + payload.detail + ")" : "";
              throw new Error(code + detail);
            }
            return payload;
          });
      })
      .then(function (result) {
        const summary =
          (result.replay ? "Recorded preview: audit complete for " : "Audit complete for ") + repoId + ": " + (result.decision || "UNKNOWN") +
          " (score " + (result.score === null || result.score === undefined ? "-" : result.score) + ").";
        setAuditStatus(summary, "ok");
        setRepoStatus(repoId, summary, "ok", false);
        return loadOverview().then(function () {
          if (selectedRepoId === repoId) return selectRepo(repoId);
          return null;
        });
      })
      .catch(function (err) {
        setAuditStatus("Audit failed for " + repoId + ": " + err.message, "error");
        setRepoStatus(repoId, "Audit failed for " + repoId + ": " + err.message, "error", false);
      })
      .finally(function () {
        auditInProgress = false;
        setAuditBusy(repoId, false);
      });
  }

  function selectRepo(repoId) {
    selectedRepoId = repoId;
    const cards = document.querySelectorAll(".repo-card");
    for (const card of cards) {
      card.classList.toggle("selected", card.dataset.repoId === repoId);
    }
    const container = document.getElementById("repo-detail");
    clear(container);
    container.hidden = false;
    container.appendChild(el("p", "muted", "Loading " + repoId + "..."));
    openRepoDrawer();
    return fetch("/api/repos/" + encodeURIComponent(repoId))
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (detail) {
        if (selectedRepoId !== repoId) return detail;
        renderRepoDetail(detail);
        if (window.location.hash !== "#repo=" + encodeURIComponent(repoId)) {
          history.replaceState(null, "", "#repo=" + encodeURIComponent(repoId));
        }
        return detail;
      })
      .catch(function (err) {
        if (selectedRepoId !== repoId) return;
        clear(container);
        container.appendChild(errorBox("Could not load repository detail: " + err.message));
      });
  }

  // ------------------------------------------------------------------
  // Catalog
  // ------------------------------------------------------------------

  function renderCatalog(entries) {
    const tbody = document.querySelector("#catalog-table tbody");
    clear(tbody);
    for (const entry of entries || []) {
      const tr = el("tr");
      tr.appendChild(el("td", "mono", entry.id));
      tr.appendChild(el("td", null, entry.layer || "-"));
      tr.appendChild(el("td", null, entry.category || "-"));

      const statusTd = el("td");
      statusTd.appendChild(badge(entry.status || "unknown", entry.status === "catalog_only" ? "not-scanned" : "info"));
      tr.appendChild(statusTd);

      tr.appendChild(el("td", null, entry.scanned ? "scanned" : "not scanned"));
      tr.appendChild(el("td", "mono", entry.commit ? shortHash(entry.commit) : "-"));
      tr.appendChild(el("td", null, entry.notes || "-"));
      tbody.appendChild(tr);
    }
  }

  // ------------------------------------------------------------------
  // Formal
  // ------------------------------------------------------------------

  function renderFormal(formal) {
    const container = document.getElementById("formal-body");
    clear(container);
    if (!formal || !formal.available) {
      container.appendChild(el("p", "muted", "Formal report is not available."));
      return;
    }
    const stats = el("div", "detail-grid detail-grid--7");
    stats.appendChild(statBox("Status", badge(formal.status || "-", statusKind(formal.status))));
    stats.appendChild(statBox("States checked", fmtNum(formal.states_checked)));
    stats.appendChild(statBox("Transitions checked", fmtNum(formal.transitions_checked)));
    stats.appendChild(statBox("Properties checked", fmtNum(formal.properties_checked)));
    stats.appendChild(statBox("Counterexamples", fmtNum(formal.counterexample_count)));
    const replay = formal.itf_replay || {};
    stats.appendChild(statBox("ITF replay", badge((replay.status || "-") + " (" + (replay.mismatches === undefined ? "-" : replay.mismatches) + " mismatches)", statusKind(replay.status))));
    const quint = formal.quint || {};
    stats.appendChild(statBox("Quint", badge(quint.status || "-", statusKind(quint.status))));
    container.appendChild(stats);

    if (formal.scope) container.appendChild(el("p", "muted", formal.scope));
    if (quint.note) container.appendChild(el("p", "muted", quint.note));

    if (formal.mutations && formal.mutations.length) {
      container.appendChild(el("h4", null, "Mutation tests (weakened policies must fail)"));
      const rows = formal.mutations.map(function (m) {
        return [
          m.name,
          m.caught ? "caught" : "MISSED",
          String(m.counterexample_count),
          (m.failed_properties || []).join(", "),
          m.description || "",
        ];
      });
      container.appendChild(buildTable(["mutation", "outcome", "counterexamples", "failed properties", "description"], rows));
    }
  }

  // ------------------------------------------------------------------
  // Workflow
  // ------------------------------------------------------------------

  function renderWorkflow(workflow) {
    const container = document.getElementById("workflow-body");
    clear(container);
    if (!workflow || !workflow.available) {
      container.appendChild(el("p", "muted", "Workflow artifacts are not available."));
      return;
    }
    const stats = el("div", "detail-grid detail-grid--5");
    stats.appendChild(statBox("Workflow", workflow.name || "-"));
    stats.appendChild(statBox("Visualizer status", badge(workflow.status || "-", statusKind(workflow.status))));
    stats.appendChild(statBox("Local compiler graph hash", shortHash(workflow.local_compiler_graph_hash)));
    stats.appendChild(statBox("Visualizer content hash", shortHash(workflow.content_hash)));
    stats.appendChild(statBox("Compile modes", (workflow.compile_modes || []).join(", ") || "-"));
    container.appendChild(stats);

    container.appendChild(kvList([
      ["Local compiler graph hash", workflow.local_compiler_graph_hash || "-"],
      ["Visualizer content hash", workflow.content_hash || "-"],
      ["Hash note", workflow.hash_note || "-"],
    ]));

    const nodes = el("div");
    nodes.appendChild(el("h4", null, "Nodes"));
    const pills = el("div", "pill-list");
    for (const id of workflow.node_ids || []) pills.appendChild(badge(id, "info"));
    nodes.appendChild(pills);
    container.appendChild(nodes);

    const edges = el("div");
    edges.appendChild(el("h4", null, "Edges"));
    const rows = (workflow.edges || []).map(function (edge) {
      return [edge[0], edge[1]];
    });
    edges.appendChild(buildTable(["from", "to"], rows));
    container.appendChild(edges);
  }

  // ------------------------------------------------------------------
  // Migrations
  // ------------------------------------------------------------------

  function renderMigrations(migrations) {
    const container = document.getElementById("migrations-body");
    clear(container);
    if (!migrations || !migrations.available) {
      container.appendChild(el("p", "muted", "Migration summary is not available."));
      return;
    }
    // /api/migrations nests the summary; /api/overview returns the flat summary.
    const summary = migrations.summary || migrations;
    const stats = el("div", "detail-grid detail-grid--3");
    stats.appendChild(statBox("Go version", summary.go_version || "-"));
    stats.appendChild(statBox("All tests passed", summary.all_tests_passed === undefined || summary.all_tests_passed === null ? "-" : String(summary.all_tests_passed)));
    stats.appendChild(statBox("All after READY", summary.all_after_ready === undefined || summary.all_after_ready === null ? "-" : String(summary.all_after_ready)));
    container.appendChild(stats);
    if (summary.note) container.appendChild(el("p", "muted", summary.note));

    const rows = (summary.migrations || []).map(function (m) {
      return [
        m.id,
        m.before,
        m.after,
        m.before_score === undefined || m.before_score === null ? "-" : String(m.before_score),
        m.after_score === undefined || m.after_score === null ? "-" : String(m.after_score),
        m.base_commit ? shortHash(m.base_commit) : "-",
        m.patch_sha256 ? shortHash(m.patch_sha256) : "-",
        m.tests_passed ? "pass" : "fail",
      ];
    });
    container.appendChild(buildTable(
      ["migration", "before", "after", "before score", "after score", "base commit", "patch sha256", "tests"],
      rows
    ));

    if (migrations.jwt) {
      const jwt = el("div");
      jwt.appendChild(el("h4", null, "Legacy Go JWT service (fixture)"));
      jwt.appendChild(renderMigrationArtifact(migrations.jwt));
      container.appendChild(jwt);
    }
    if (migrations.ondc) {
      const ondc = el("div");
      ondc.appendChild(el("h4", null, "ONDC crypto SDK (real public clone)"));
      ondc.appendChild(renderMigrationArtifact(migrations.ondc));
      container.appendChild(ondc);
    }
  }

  // ------------------------------------------------------------------
  // Receipts
  // ------------------------------------------------------------------

  function renderReceipts(receipts) {
    const container = document.getElementById("receipts-body");
    clear(container);
    if (!receipts || !receipts.available) {
      container.appendChild(el("p", "muted", "Receipts are not available."));
      return;
    }
    // /api/receipts nests the manifest and rows; /api/overview returns the flat manifest.
    const manifest = receipts.manifest || receipts;
    const totals = manifest.totals || {};
    const stats = el("div", "detail-grid detail-grid--6");
    stats.appendChild(statBox("Receipts", fmtNum(manifest.receipt_count)));
    stats.appendChild(statBox("Chain valid", manifest.chain_valid === undefined || manifest.chain_valid === null ? "-" : String(manifest.chain_valid)));
    stats.appendChild(statBox("Total tokens", fmtNum(totals.total_tokens)));
    stats.appendChild(statBox("Total INR (estimate)", fmtInr(manifest.total_amount_inr)));
    stats.appendChild(statBox("Scope", manifest.scope || "-"));
    stats.appendChild(statBox("Rate card version", manifest.rate_card_version || "-"));
    container.appendChild(stats);

    container.appendChild(kvList([
      ["Source", manifest.source || "-"],
      ["Thread", manifest.thread_id || "(all threads)"],
      ["Disclaimer", manifest.disclaimer || "-"],
      ["Rate card note", manifest.rate_card_note || "-"],
    ]));

    const rows = (receipts.receipts || []).map(function (r) {
      const tokens = r.token_counts || {};
      return [
        r.sequence === undefined || r.sequence === null ? "-" : String(r.sequence),
        r.receipt_id || "-",
        r.model || "-",
        r.task || "-",
        fmtNum(tokens.total_tokens),
        fmtInr(r.amount_inr),
        shortHash(r.prev_receipt_hash),
        shortHash(r.receipt_hash),
      ];
    });
    container.appendChild(buildTable(
      ["#", "receipt", "model", "task", "tokens", "amount", "prev hash", "receipt hash"],
      rows
    ));
  }

  // ------------------------------------------------------------------
  // Blast radius graph
  // ------------------------------------------------------------------

  function ringPoint(center, rx, ry, angleDeg) {
    const rad = (angleDeg * Math.PI) / 180;
    return { x: center.x + Math.cos(rad) * rx, y: center.y + Math.sin(rad) * ry };
  }

  function renderBlastRadius(container, graph, options) {
    if (!container) return;
    clear(container);
    const opts = options || {};
    const nodes = graph && Array.isArray(graph.nodes) ? graph.nodes.filter(function (n) { return n && n.id; }) : [];
    if (nodes.length === 0) {
      container.appendChild(el("p", "muted graph-empty", "No blast-radius graph available for this report."));
      return;
    }

    const edges = Array.isArray(graph.edges) ? graph.edges : [];
    const summary = graph.summary || {};
    const nodeById = new Map();
    for (const node of nodes) nodeById.set(node.id, node);

    const W = 900;
    const H = 520;
    const center = { x: 450, y: 225 };
    const innerRx = 155;
    const innerRy = 100;
    const outerRx = 300;
    const outerRy = 160;

    const repoNodes = nodes.filter(function (n) { return n.type === "repo"; });
    const decisionNodes = nodes.filter(function (n) { return n.type === "decision"; });
    const familyNodes = nodes.filter(function (n) { return n.type === "family"; });
    const outerNodes = nodes.filter(function (n) {
      return n.type !== "repo" && n.type !== "decision" && n.type !== "family";
    });

    const positions = new Map();

    repoNodes.forEach(function (node, idx) {
      if (idx === 0) {
        positions.set(node.id, { x: center.x, y: center.y });
      } else {
        const angle = -90 + (360 / Math.max(1, repoNodes.length)) * idx;
        positions.set(node.id, ringPoint(center, innerRx, innerRy, angle));
      }
    });

    familyNodes.forEach(function (node, idx) {
      const angle = -90 + (360 / Math.max(1, familyNodes.length)) * idx;
      positions.set(node.id, ringPoint(center, innerRx, innerRy, angle));
    });

    outerNodes.forEach(function (node, idx) {
      const angle = -90 + (360 / Math.max(1, outerNodes.length)) * idx;
      positions.set(node.id, ringPoint(center, outerRx, outerRy, angle));
    });

    const hasRings = familyNodes.length + outerNodes.length > 0;
    const decisionY = hasRings ? 470 : 400;
    decisionNodes.forEach(function (node, idx) {
      const offset = idx === 0 ? 0 : (idx % 2 === 0 ? 1 : -1) * 120;
      positions.set(node.id, { x: center.x + offset, y: decisionY });
    });

    for (const node of nodes) {
      if (positions.has(node.id)) continue;
      const angle = -90 + (360 / Math.max(1, nodes.length)) * positions.size;
      positions.set(node.id, ringPoint(center, outerRx, outerRy, angle));
    }

    const famCount = typeof summary.families === "number" ? summary.families : familyNodes.length;
    const fileCount = typeof summary.files === "number" ? summary.files : nodes.filter(function (n) { return n.type === "file"; }).length;
    const depCount = typeof summary.dependencies === "number" ? summary.dependencies : nodes.filter(function (n) { return n.type === "dependency"; }).length;
    const summaryText =
      famCount + (famCount === 1 ? " family" : " families") + ", " +
      fileCount + (fileCount === 1 ? " file" : " files") + ", " +
      depCount + (depCount === 1 ? " dependency" : " dependencies");

    const hasClickable = typeof opts.onSelect === "function";
    const svg = svgEl("svg", {
      viewBox: "0 0 " + W + " " + H,
      class: "blast-svg",
      role: hasClickable ? "group" : "img",
      "aria-label": "Blast radius graph: " + summaryText,
      preserveAspectRatio: "xMidYMid meet",
    });

    const edgeLayer = svgEl("g", { class: "graph-edges" });
    for (const edge of edges) {
      if (!edge) continue;
      const from = positions.get(edge.source);
      const to = positions.get(edge.target);
      if (!from || !to) continue;
      const weight = typeof edge.weight === "number" && isFinite(edge.weight) ? edge.weight : 1;
      const width = clamp(1 + Math.sqrt(Math.max(0, weight)) * 0.9, 1, 6);
      const targetNode = nodeById.get(edge.target);
      const sourceNode = nodeById.get(edge.source);
      const color = severityColor((targetNode && targetNode.severity) || (sourceNode && sourceNode.severity) || "info");
      edgeLayer.appendChild(svgEl("line", {
        x1: from.x.toFixed(1),
        y1: from.y.toFixed(1),
        x2: to.x.toFixed(1),
        y2: to.y.toFixed(1),
        stroke: color,
        "stroke-width": width.toFixed(2),
        "stroke-opacity": 0.28,
        "stroke-linecap": "round",
        class: "graph-edge",
      }));
    }
    svg.appendChild(edgeLayer);

    const nodeLayer = svgEl("g", { class: "graph-nodes" });
    let selectedId = opts.selectedId || null;

    function applySelection() {
      const all = svg.querySelectorAll(".graph-node");
      for (const g of all) {
        g.classList.toggle("is-selected", g.getAttribute("data-node-id") === selectedId);
      }
    }

    for (const node of nodes) {
      const pos = positions.get(node.id);
      if (!pos) continue;
      const weight = typeof node.weight === "number" && isFinite(node.weight) ? node.weight : 1;
      const radius = clamp(10 + Math.sqrt(Math.max(0, weight)) * 3.2, 10, 28);
      const color = severityColor(node.severity);
      const clickable = hasClickable && (node.type === "family" || node.type === "file" || node.type === "dependency");
      const g = svgEl("g", {
        class: "graph-node graph-node--" + (node.type || "other") + " sev-" + (node.severity || "info") + (clickable ? " is-clickable" : ""),
        "data-node-id": node.id,
        "data-node-type": node.type || "other",
        "data-severity": node.severity || "info",
      });
      if (clickable) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", (node.label || node.id) + (node.detail ? ": " + node.detail : ""));
      }
      g.appendChild(svgEl("title", null, (node.label || node.id) + (node.detail ? " - " + node.detail : "")));
      g.appendChild(svgEl("circle", {
        cx: pos.x.toFixed(1),
        cy: pos.y.toFixed(1),
        r: radius.toFixed(1),
        fill: color,
        "fill-opacity": node.type === "repo" || node.type === "decision" ? 0.32 : 0.2,
        stroke: color,
        "stroke-width": 2,
      }));
      g.appendChild(svgEl("text", {
        x: pos.x.toFixed(1),
        y: (pos.y + radius + 14).toFixed(1),
        "text-anchor": "middle",
        class: "graph-label",
      }, truncateLabel(node.label || node.id, 18)));
      if (clickable) {
        g.addEventListener("click", function () {
          selectedId = selectedId === node.id ? null : node.id;
          applySelection();
          opts.onSelect(selectedId ? node : null);
        });
        g.addEventListener("keydown", function (event) {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            selectedId = selectedId === node.id ? null : node.id;
            applySelection();
            opts.onSelect(selectedId ? node : null);
          }
        });
      }
      nodeLayer.appendChild(g);
    }
    svg.appendChild(nodeLayer);
    applySelection();

    container.appendChild(svg);

    const present = new Set();
    for (const node of nodes) {
      if (node.severity && SEVERITY_COLORS[node.severity]) present.add(node.severity);
    }
    if (present.size) {
      const legend = el("div", "graph-legend");
      for (const sev of SEVERITY_ORDER) {
        if (!present.has(sev)) continue;
        const item = el("span", "legend-item");
        item.appendChild(el("span", "legend-dot legend-dot--" + sev));
        item.appendChild(document.createTextNode(sev));
        legend.appendChild(item);
      }
      container.appendChild(legend);
    }

    container.appendChild(el("p", "graph-summary", summaryText));
  }

  // ------------------------------------------------------------------
  // Live scan
  // ------------------------------------------------------------------

  let liveScanInProgress = false;
  let liveScanFindings = [];
  let liveScanGraph = null;
  let liveScanFilter = null;

  function buildNodeFilter(node, graph) {
    const filter = {
      nodeId: node.id,
      type: node.type,
      label: node.label || node.id,
      detail: node.detail || "",
      rules: [],
    };
    if (node.type === "family" && graph && Array.isArray(graph.families)) {
      for (const fam of graph.families) {
        if (fam && fam.name === node.label && Array.isArray(fam.rules)) {
          filter.rules = fam.rules.slice();
          break;
        }
      }
    }
    return filter;
  }

  function matchesNodeFilter(f, filter) {
    if (!filter) return true;
    if (filter.type === "file") {
      const path = f.path || "";
      return path === filter.label || path.endsWith("/" + filter.label);
    }
    if (filter.type === "dependency") {
      if (f.advisory_id && filter.detail && f.advisory_id === filter.detail) return true;
      if (f.package) {
        const pkg = f.package + (f.package_version ? "@" + f.package_version : "");
        if (pkg === filter.label || filter.label.indexOf(f.package) === 0) return true;
      }
      return false;
    }
    if (filter.type === "family") {
      if (filter.rules.length) return filter.rules.indexOf(f.rule_id) !== -1;
      if (filter.label === "Dependency CVE") return f.category === "dependency_cve" || !!f.advisory_id;
      return true;
    }
    return true;
  }

  function renderLiveScanFindings() {
    const container = document.getElementById("live-scan-findings");
    if (!container) return;
    clear(container);

    const head = el("div", "findings-head");
    head.appendChild(el("h3", "block-title", "Findings"));
    const total = liveScanFindings.length;
    head.appendChild(el("span", "muted", fmtNum(total) + (total === 1 ? " finding" : " findings")));
    container.appendChild(head);

    if (liveScanFilter) {
      const bar = el("div", "filter-bar");
      bar.appendChild(el("span", "muted", "Filtered by " + liveScanFilter.type + ": "));
      bar.appendChild(el("span", "mono", liveScanFilter.label));
      const clearBtn = el("button", "btn btn-secondary btn-sm", "Clear filter");
      clearBtn.type = "button";
      clearBtn.addEventListener("click", function () {
        liveScanFilter = null;
        renderBlastRadius(document.getElementById("live-scan-graph"), liveScanGraph, {
          onSelect: function (node) {
            liveScanFilter = node ? buildNodeFilter(node, liveScanGraph) : null;
            renderLiveScanFindings();
          },
        });
        renderLiveScanFindings();
      });
      bar.appendChild(clearBtn);
      container.appendChild(bar);
    }

    if (total === 0) {
      container.appendChild(el("p", "muted", "No findings."));
      return;
    }

    let filtered = liveScanFindings;
    if (liveScanFilter) {
      filtered = liveScanFindings.filter(function (f) {
        return matchesNodeFilter(f, liveScanFilter);
      });
    }

    if (filtered.length === 0) {
      container.appendChild(el("p", "muted", "No findings match this filter."));
      return;
    }

    const limit = 200;
    const shown = filtered.slice(0, limit);
    const wrap = el("div", "table-wrap");
    const table = el("table", "findings-table");
    const thead = el("thead");
    const headRow = el("tr");
    for (const h of ["Severity", "Rule / advisory", "Path:line", "Evidence", "Remediation"]) {
      headRow.appendChild(el("th", null, h));
    }
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = el("tbody");
    for (const f of shown) {
      const tr = el("tr");
      const sevTd = el("td");
      sevTd.appendChild(badge(f.severity || "info", severityKind(f.severity || "info")));
      tr.appendChild(sevTd);

      const ruleTd = el("td");
      ruleTd.appendChild(el("div", "mono", f.rule_id || f.advisory_id || f.id || "finding"));
      if (f.title) ruleTd.appendChild(el("div", "muted small", f.title));
      const meta = [];
      if (f.scope) meta.push(f.scope);
      if (f.category) meta.push(f.category);
      if (meta.length) ruleTd.appendChild(el("div", "muted small", meta.join(" \u00B7 ")));
      tr.appendChild(ruleTd);

      const location = (f.path || "") + (f.line ? ":" + f.line : "");
      tr.appendChild(el("td", "mono", location || "-"));
      tr.appendChild(el("td", "mono evidence-cell", f.evidence || "-"));
      tr.appendChild(el("td", null, f.remediation || "-"));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    container.appendChild(wrap);

    if (filtered.length > limit) {
      container.appendChild(el("p", "muted", "Showing first " + limit + " of " + fmtNum(filtered.length) + " findings."));
    }
  }

  function renderLiveScanResult(payload) {
    const result = document.getElementById("live-scan-result");
    const summary = document.getElementById("live-scan-summary");
    const graphContainer = document.getElementById("live-scan-graph");
    const findingsContainer = document.getElementById("live-scan-findings");
    const proofContainer = document.getElementById("live-scan-proof");
    if (!result || !summary || !graphContainer || !findingsContainer) return;

    clear(summary);
    clear(graphContainer);
    clear(findingsContainer);
    if (proofContainer) clear(proofContainer);

    const repo = payload.repo || {};
    const decision = payload.decision || "UNKNOWN";
    const findings = Array.isArray(payload.findings) ? payload.findings : [];
    liveScanFindings = findings;
    liveScanGraph = payload.blast_radius || null;
    liveScanFilter = null;

    const stats = el("div", "detail-grid detail-grid--7");
    stats.appendChild(statBox("Decision", badge(decision, decisionKind(decision))));
    stats.appendChild(statBox("Score (sort key)", payload.score === null || payload.score === undefined ? "-" : String(payload.score)));
    stats.appendChild(statBox("Blockers", fmtNum(payload.blockers_count)));
    stats.appendChild(statBox("Findings", fmtNum(payload.findings_count === undefined ? findings.length : payload.findings_count)));
    stats.appendChild(statBox("Repository", repo.id || "-"));
    const commitBox = statBox("Commit", repo.commit ? shortHash(repo.commit) : "-");
    if (repo.commit) commitBox.title = repo.commit;
    stats.appendChild(commitBox);
    stats.appendChild(statBox("Duration", fmtDuration(payload.duration_ms)));
    summary.appendChild(stats);

    if (repo.url) {
      summary.appendChild(el("p", "muted mono scan-url", repo.url));
    }
    const scope = payload.scan_scope || {};
    if (scope.note) {
      summary.appendChild(el("p", "muted scan-scope-note", scope.note));
    }
    const proveBar = el("div", "fix-loop-bar");
    const proveBtn = el("button", "btn btn-primary live-scan-prove-btn", "Fix & prove");
    proveBtn.type = "button";
    proveBtn.dataset.url = repo.url || "";
    proveBar.appendChild(proveBtn);
    summary.appendChild(proveBar);

    renderBlastRadius(graphContainer, payload.blast_radius, {
      onSelect: function (node) {
        liveScanFilter = node ? buildNodeFilter(node, payload.blast_radius) : null;
        renderLiveScanFindings();
      },
    });

    renderLiveScanFindings();
    result.hidden = false;
  }

  function startLiveScan(rawUrl, options) {
    const opts = options || {};
    if (liveScanInProgress) {
      return Promise.reject(new Error("A live scan is already running."));
    }
    const url = (rawUrl || "").trim();
    const status = document.getElementById("live-scan-status");
    const button = document.getElementById("live-scan-button");
    const result = document.getElementById("live-scan-result");
    const input = document.getElementById("live-scan-url");

    if (!url) {
      setStatus(status, "Enter a public GitHub repository URL such as https://github.com/owner/repo.", "error");
      if (input) input.focus();
      return Promise.reject(new Error("Enter a public GitHub repository URL."));
    }

    liveScanInProgress = true;
    if (button) {
      if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent;
      button.disabled = true;
      button.classList.add("is-busy");
      button.setAttribute("aria-busy", "true");
      button.textContent = "Scanning...";
    }
    if (result) result.hidden = true;
    setStatus(status, "Cloning and scanning " + url + " read-only...", "busy");

    return fetchJson("/api/live-scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: url }),
    })
      .then(function (payload) {
        renderLiveScanResult(payload);
        const decision = payload.decision || "UNKNOWN";
        const kind = decision === "READY" ? "ok" : decision === "BLOCKED" ? "blocked" : "warn";
        setStatus(
          status,
          (payload.replay ? "Recorded preview for " : "Scan complete for ") + ((payload.repo && payload.repo.id) || url) + ": " + decision +
            " (score " + (payload.score === null || payload.score === undefined ? "-" : payload.score) +
            ", " + fmtNum(payload.blockers_count) + " blockers, " + fmtNum(payload.findings_count) +
            " findings) in " + fmtDuration(payload.duration_ms) + ".",
          kind
        );
        if (opts.reveal && result) {
          activateView("scan", { scroll: false });
          try {
            result.scrollIntoView({ behavior: "smooth", block: "start" });
          } catch (err) {
            result.scrollIntoView();
          }
        }
        return payload;
      })
      .catch(function (err) {
        setStatus(status, liveScanErrorMessage(err, url), "error");
        throw err;
      })
      .finally(function () {
        liveScanInProgress = false;
        if (button) {
          button.disabled = false;
          button.classList.remove("is-busy");
          button.removeAttribute("aria-busy");
          button.textContent = button.dataset.idleLabel || "Run live scan";
        }
      });
  }

  // ------------------------------------------------------------------
  // PQ Lab
  // ------------------------------------------------------------------

  let pqInProgress = false;
  let pqData = null;
  let migrationDiffs = null;
  let activeMigrationId = null;

  function setPqTab(tab) {
    const isSig = tab !== "kem";
    const sigTab = document.getElementById("pq-tab-signatures");
    const kemTab = document.getElementById("pq-tab-kem");
    const sigPanel = document.getElementById("pq-signatures");
    const kemPanel = document.getElementById("pq-kem");
    if (sigTab) {
      sigTab.classList.toggle("is-active", isSig);
      sigTab.setAttribute("aria-selected", isSig ? "true" : "false");
    }
    if (kemTab) {
      kemTab.classList.toggle("is-active", !isSig);
      kemTab.setAttribute("aria-selected", !isSig ? "true" : "false");
    }
    if (sigPanel) sigPanel.hidden = !isSig;
    if (kemPanel) kemPanel.hidden = isSig;
  }

  function barRow(label, pct, valueText, fillClass) {
    const row = el("div", "bar-row");
    row.appendChild(el("span", "bar-label", label));
    const track = el("div", "bar-track");
    const fill = el("div", "bar-fill" + (fillClass ? " " + fillClass : ""));
    fill.style.width = clamp(pct, 0, 100) + "%";
    track.appendChild(fill);
    row.appendChild(track);
    row.appendChild(el("span", "bar-value mono", valueText));
    return row;
  }

  function renderBars(items) {
    const wrap = el("div");
    let max = 0;
    for (const item of items) {
      if (typeof item.value === "number" && isFinite(item.value) && item.value > max) max = item.value;
    }
    for (const item of items) {
      const value = typeof item.value === "number" && isFinite(item.value) ? item.value : 0;
      let pct = max > 0 ? (value / max) * 100 : 0;
      if (pct > 0 && pct < 2) pct = 2;
      wrap.appendChild(barRow(item.label, pct, item.valueText, item.fillClass));
    }
    return wrap;
  }

  function renderBarGroup(title, items) {
    const group = el("div", "bar-group");
    group.appendChild(el("p", "bar-group-title", title));
    group.appendChild(renderBars(items));
    return group;
  }

  function familyFillClass(family) {
    return family === "post-quantum" ? "bar-fill--pq" : "bar-fill--classical";
  }

  function renderPqSignatures(container, signatures) {
    if (!container) return;
    clear(container);
    const list = Array.isArray(signatures) ? signatures : [];
    if (list.length === 0) {
      container.appendChild(el("p", "muted", "No signature benchmark data."));
      return;
    }
    const rows = list.map(function (sig) {
      const algo = el("div");
      algo.appendChild(el("div", "mono", sig.name || "-"));
      const sub = [];
      if (sig.standard) sub.push(sig.standard);
      if (sig.notes) sub.push(sig.notes);
      if (sub.length) algo.appendChild(el("div", "muted small", sub.join(" \u00B7 ")));
      const family = sig.family || "unknown";
      const sigCell = el("div");
      sigCell.appendChild(el("div", "mono", fmtNum(sig.signature_bytes) + " B"));
      if (sig.signature_bytes_note) sigCell.appendChild(el("div", "muted small", sig.signature_bytes_note));
      return [
        algo,
        badge(family, family === "post-quantum" ? "ready" : "muted"),
        fmtNum(sig.public_key_bytes),
        fmtNum(sig.private_key_bytes),
        sigCell,
        fmtMs(sig.sign_ms_median),
        fmtMs(sig.verify_ms_median),
      ];
    });
    container.appendChild(buildTable(
      ["Algorithm", "Family", "Public key (B)", "Private key (B)", "Signature (B)", "Sign ms (median)", "Verify ms (median)"],
      rows
    ));

    container.appendChild(renderBarGroup("Signature size (bytes)", list.map(function (sig) {
      return {
        label: sig.name || "-",
        value: sig.signature_bytes,
        valueText: fmtNum(sig.signature_bytes) + " B",
        fillClass: familyFillClass(sig.family),
      };
    })));

    container.appendChild(renderBarGroup("Sign latency (ms, median)", list.map(function (sig) {
      return {
        label: sig.name || "-",
        value: sig.sign_ms_median,
        valueText: fmtMs(sig.sign_ms_median),
        fillClass: familyFillClass(sig.family),
      };
    })));
  }

  function renderPqKem(container, kem) {
    if (!container) return;
    clear(container);
    const list = Array.isArray(kem) ? kem : [];
    if (list.length === 0) {
      container.appendChild(el("p", "muted", "No key-exchange benchmark data."));
      return;
    }
    const rows = list.map(function (item) {
      const algo = el("div");
      algo.appendChild(el("div", "mono", item.name || "-"));
      const sub = [];
      if (item.standard) sub.push(item.standard);
      if (item.notes) sub.push(item.notes);
      if (sub.length) algo.appendChild(el("div", "muted small", sub.join(" \u00B7 ")));
      const family = item.family || "unknown";
      return [
        algo,
        badge(family, family === "post-quantum" ? "ready" : "muted"),
        fmtNum(item.public_key_bytes),
        fmtNum(item.private_key_bytes),
        fmtNum(item.ciphertext_bytes),
        fmtNum(item.shared_secret_bytes),
        fmtMs(item.encaps_ms_median),
        fmtMs(item.decaps_ms_median),
      ];
    });
    container.appendChild(buildTable(
      ["Algorithm", "Family", "Public key (B)", "Private key (B)", "Ciphertext (B)", "Shared secret (B)", "Encaps ms (median)", "Decaps ms (median)"],
      rows
    ));

    container.appendChild(renderBarGroup("Ciphertext size (bytes)", list.map(function (item) {
      return {
        label: item.name || "-",
        value: item.ciphertext_bytes,
        valueText: fmtNum(item.ciphertext_bytes) + " B",
        fillClass: familyFillClass(item.family),
      };
    })));

    container.appendChild(renderBarGroup("Encaps latency (ms, median)", list.map(function (item) {
      return {
        label: item.name || "-",
        value: item.encaps_ms_median,
        valueText: fmtMs(item.encaps_ms_median),
        fillClass: familyFillClass(item.family),
      };
    })));

    container.appendChild(renderBarGroup("Decaps latency (ms, median)", list.map(function (item) {
      return {
        label: item.name || "-",
        value: item.decaps_ms_median,
        valueText: fmtMs(item.decaps_ms_median),
        fillClass: familyFillClass(item.family),
      };
    })));
  }

  function renderPqSizeChart(container, signatures, kem) {
    if (!container) return;
    clear(container);
    const sigs = Array.isArray(signatures) ? signatures : [];
    const kems = Array.isArray(kem) ? kem : [];
    if (sigs.length === 0 && kems.length === 0) {
      container.appendChild(el("p", "muted", "No size data available."));
      return;
    }
    const grid = el("div", "size-chart-grid");
    if (sigs.length) {
      const group = el("div", "size-group");
      group.appendChild(el("h4", "size-group-title", "Signature bytes"));
      group.appendChild(renderBars(sigs.map(function (sig) {
        return {
          label: sig.name || "-",
          value: sig.signature_bytes,
          valueText: fmtNum(sig.signature_bytes) + " B",
          fillClass: familyFillClass(sig.family),
        };
      })));
      grid.appendChild(group);
    }
    if (kems.length) {
      const group = el("div", "size-group");
      group.appendChild(el("h4", "size-group-title", "KEM ciphertext bytes"));
      group.appendChild(renderBars(kems.map(function (item) {
        return {
          label: item.name || "-",
          value: item.ciphertext_bytes,
          valueText: fmtNum(item.ciphertext_bytes) + " B",
          fillClass: familyFillClass(item.family),
        };
      })));
      grid.appendChild(group);
    }
    container.appendChild(grid);
  }

  function renderPqUnavailable(message) {
    const text = message || "Post-quantum benchmark is unavailable on this machine.";
    const sig = document.getElementById("pq-signatures");
    const kem = document.getElementById("pq-kem");
    const chart = document.getElementById("pq-size-chart");
    const meta = document.getElementById("pq-meta");
    if (sig) {
      clear(sig);
      sig.appendChild(el("p", "muted", text));
    }
    if (kem) {
      clear(kem);
      kem.appendChild(el("p", "muted", text));
    }
    if (chart) {
      clear(chart);
      chart.appendChild(el("p", "muted", text));
    }
    if (meta) meta.textContent = "";
    const rerun = document.getElementById("pq-rerun");
    if (rerun) rerun.textContent = "Run benchmark";
  }

  function renderPqDemo(payload) {
    const status = document.getElementById("pq-status");
    const meta = document.getElementById("pq-meta");
    if (!payload || payload.available === false) {
      const message = (payload && (payload.message || payload.detail)) || "Post-quantum benchmark is unavailable on this machine.";
      renderPqUnavailable(message);
      setStatus(status, message, "warn");
      return;
    }
    renderPqSignatures(document.getElementById("pq-signatures"), payload.signatures);
    renderPqKem(document.getElementById("pq-kem"), payload.kem);
    renderPqSizeChart(document.getElementById("pq-size-chart"), payload.signatures, payload.kem);

    const rerun = document.getElementById("pq-rerun");
    if (rerun) rerun.textContent = payload.replay ? "Replay benchmark" : (payload.cached ? "Re-run benchmark" : "Run benchmark");

    if (meta) {
      const parts = [];
      if (payload.go_version) parts.push("Go " + payload.go_version);
      if (payload.platform) parts.push(payload.platform);
      if (typeof payload.iterations === "number") parts.push(fmtNum(payload.iterations) + " iterations");
      if (typeof payload.duration_ms === "number") parts.push(fmtDuration(payload.duration_ms));
      parts.push(payload.cached ? "cached" : "live");
      meta.textContent = parts.join(" \u00B7 ");
    }

    if (payload.cached) {
      if (payload.replay) {
        setStatus(
          status,
          "Recorded live Go benchmark" + (payload.cached_at ? " from " + payload.cached_at : "") + ". Click Replay benchmark to replay it.",
          "ok"
        );
        return;
      }
      setStatus(
        status,
        "Cached live Go benchmark" + (payload.cached_at ? " from " + payload.cached_at : "") + ". Click Re-run benchmark to measure again.",
        "ok"
      );
      return;
    }

    const summary = [];
    if (payload.go_version) summary.push(payload.go_version);
    if (payload.platform) summary.push("on " + payload.platform);
    if (typeof payload.iterations === "number") summary.push(fmtNum(payload.iterations) + " iterations");
    if (typeof payload.duration_ms === "number") summary.push("in " + fmtDuration(payload.duration_ms));
    setStatus(
      status,
      (payload.measured_on || "Measured live on this machine") + (summary.length ? ": " + summary.join(", ") : "") + ".",
      "ok"
    );
  }

  function loadPqDemo() {
    if (pqInProgress) return Promise.resolve();
    const status = document.getElementById("pq-status");
    setStatus(status, "Loading cached Go post-quantum benchmark...", "busy");
    return fetchJson("/api/demo/pq")
      .then(function (payload) {
        if (payload && payload.needs_run) {
          pqData = null;
          const message = payload.message || "No cached benchmark yet. Click Run benchmark to measure live.";
          renderPqUnavailable(message);
          setStatus(status, message, "warn");
          return;
        }
        pqData = payload;
        renderPqDemo(payload);
      })
      .catch(function (err) {
        pqData = null;
        renderPqUnavailable("Post-quantum benchmark failed: " + err.message);
        setStatus(status, "PQ benchmark failed: " + err.message, "error");
      });
  }

  function runPqBenchmark() {
    if (pqInProgress) return Promise.resolve();
    pqInProgress = true;
    const status = document.getElementById("pq-status");
    const rerun = document.getElementById("pq-rerun");
    if (rerun) {
      rerun.disabled = true;
      rerun.classList.add("is-busy");
      rerun.setAttribute("aria-busy", "true");
    }
    setStatus(status, window.QUANWAY_STATIC ? "Replaying recorded Go post-quantum benchmark..." : "Running live Go post-quantum benchmark on demand...", "busy");
    return fetchJson("/api/demo/pq", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })
      .then(function (payload) {
        pqData = payload;
        renderPqDemo(payload);
      })
      .catch(function (err) {
        pqData = null;
        renderPqUnavailable("Post-quantum benchmark failed: " + err.message);
        setStatus(status, "PQ benchmark failed: " + err.message, "error");
      })
      .finally(function () {
        pqInProgress = false;
        if (rerun) {
          rerun.disabled = false;
          rerun.classList.remove("is-busy");
          rerun.removeAttribute("aria-busy");
        }
      });
  }

  function compareCard(label, side) {
    const card = el("div", "compare-card");
    card.appendChild(el("h4", null, label));
    const decision = side.decision || "UNKNOWN";
    const findings = Array.isArray(side.findings) ? side.findings : [];
    const blockers = Array.isArray(side.blockers) ? side.blockers : [];
    const algos = side.algorithms !== undefined ? side.algorithms : (side.pqc !== undefined ? side.pqc : null);
    card.appendChild(kvNodeList([
      ["Decision", badge(decision, decisionKind(decision))],
      ["Score", side.score === null || side.score === undefined ? "-" : String(side.score)],
      ["Algorithms", formatAlgorithms(algos)],
      ["Findings", fmtNum(findings.length)],
      ["Blockers", fmtNum(blockers.length)],
    ]));
    return card;
  }

  function renderMigrationSummary(migration) {
    const summary = document.getElementById("pq-diff-summary");
    if (!summary) return;
    clear(summary);
    if (!migration) {
      summary.appendChild(el("p", "muted", "Select a migration to view its diff."));
      return;
    }
    const head = el("div", "diff-head");
    head.appendChild(el("h3", "block-title", migration.title || migration.id || "Migration"));
    head.appendChild(migration.kind === "real_repo" ? badge("real public clone", "ready") : badge("fixture", "unknown"));
    summary.appendChild(head);

    const compare = el("div", "compare-grid");
    compare.appendChild(compareCard("Before", migration.before || {}));
    compare.appendChild(compareCard("After", migration.after || {}));
    summary.appendChild(compare);

    if (migration.real_repo) {
      summary.appendChild(el("h4", null, "Real repository"));
      summary.appendChild(kvNodeList([
        ["Repository", el("span", "mono", migration.real_repo.repo || "-")],
        ["Commit", el("span", "mono", migration.real_repo.commit || "-")],
        ["Verified", String(migration.real_repo.verified)],
      ]));
    }

    if (migration.patch) {
      summary.appendChild(el("h4", null, "Patch"));
      summary.appendChild(kvNodeList([
        ["Path", el("span", "mono", migration.patch.path || "-")],
        ["SHA-256", el("span", "mono", migration.patch.sha256 || "-")],
        ["Go mod bump", migration.patch.go_mod_bump || "-"],
        ["Files", formatFileList(migration.patch.files)],
        ["Truncated", migration.patch.truncated ? "yes" : "no"],
      ]));
    }

    if (Array.isArray(migration.test_runs) && migration.test_runs.length) {
      summary.appendChild(el("h4", null, "Test runs"));
      const rows = migration.test_runs.map(function (run) {
        return [
          run.command || "-",
          run.tags || "(default)",
          String(run.passed),
          String(run.failed),
          String(run.skipped),
          run.exit_code === 0 ? "pass" : "fail",
        ];
      });
      summary.appendChild(buildTable(["command", "tags", "passed", "failed", "skipped", "exit"], rows));
    }
  }

  function renderDiffViewer(migration) {
    const viewer = document.getElementById("pq-diff-viewer");
    const more = document.getElementById("pq-diff-more");
    if (!viewer) return;
    clear(viewer);
    if (more) clear(more);
    const patch = (migration && migration.patch) || {};
    const text = typeof patch.text === "string" ? patch.text : "";
    if (!text) {
      viewer.appendChild(el("p", "muted", "No diff text available."));
      return;
    }
    const lines = text.split("\n");
    if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
    const total = lines.length;
    const limit = 500;
    let showAll = false;
    const patchFiles = {
      "legacy-go-jwt-service": "patches/legacy-go-jwt-service-pq.patch",
      "ondc-crypto-sdk-go": "patches/ondc-crypto-sdk-go-pq.patch",
    };
    const patchFile = patchFiles[migration && migration.id];

    function draw() {
      clear(viewer);
      const count = showAll ? total : Math.min(total, limit);
      for (let i = 0; i < count; i++) {
        const line = lines[i];
        viewer.appendChild(el("div", "diff-line " + diffLineClass(line), line === "" ? " " : line));
      }
      if (more) {
        clear(more);
        if (patchFile) {
          const link = el("a", "btn btn-secondary btn-sm", "Download patch");
          link.href = patchFile;
          link.setAttribute("download", "");
          more.appendChild(link);
        }
        if (total > limit) {
          if (!showAll) {
            more.appendChild(el("span", "muted", "Showing first " + limit + " of " + fmtNum(total) + " lines."));
            const btn = el("button", "btn btn-secondary btn-sm", "Show full diff (" + fmtNum(total) + " lines)");
            btn.type = "button";
            btn.addEventListener("click", function () {
              showAll = true;
              draw();
            });
            more.appendChild(btn);
          } else {
            more.appendChild(el("span", "muted", "Showing all " + fmtNum(total) + " lines."));
            const btn = el("button", "btn btn-secondary btn-sm", "Collapse to first " + limit + " lines");
            btn.type = "button";
            btn.addEventListener("click", function () {
              showAll = false;
              draw();
              viewer.scrollTop = 0;
            });
            more.appendChild(btn);
          }
        }
        if (patch.truncated) {
          more.appendChild(el("span", "muted", "Diff text was truncated by the server."));
        }
      }
    }
    draw();
  }

  function selectMigration(id) {
    activeMigrationId = id;
    const tabs = document.querySelectorAll("#pq-diff-tabs .tab");
    for (const tab of tabs) {
      const active = tab.dataset.migrationId === id;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    }
    const list = migrationDiffs && Array.isArray(migrationDiffs.migrations) ? migrationDiffs.migrations : [];
    let migration = null;
    for (const m of list) {
      if (m && m.id === id) {
        migration = m;
        break;
      }
    }
    renderMigrationSummary(migration);
    renderDiffViewer(migration);
  }

  function renderMigrationDiffs(payload) {
    const tabs = document.getElementById("pq-diff-tabs");
    const summary = document.getElementById("pq-diff-summary");
    const viewer = document.getElementById("pq-diff-viewer");
    const more = document.getElementById("pq-diff-more");
    if (!tabs || !summary || !viewer) return;
    clear(tabs);
    clear(summary);
    clear(viewer);
    if (more) clear(more);
    const list = payload && Array.isArray(payload.migrations) ? payload.migrations : [];
    if (!payload || payload.available === false || list.length === 0) {
      summary.appendChild(el("p", "muted", "Migration diffs are not available."));
      viewer.appendChild(el("p", "muted", "No diff to display."));
      return;
    }
    for (const migration of list) {
      if (!migration || !migration.id) continue;
      const tab = el("button", "tab", migration.title || migration.id);
      tab.type = "button";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", "false");
      tab.setAttribute("aria-controls", "pq-diff-summary");
      tab.dataset.migrationId = migration.id;
      tab.addEventListener("click", function () {
        selectMigration(migration.id);
      });
      tabs.appendChild(tab);
    }
    const first = list.find(function (m) { return m && m.id; });
    if (first) selectMigration(first.id);
  }

  function loadMigrationDiffs() {
    const summary = document.getElementById("pq-diff-summary");
    const viewer = document.getElementById("pq-diff-viewer");
    const tabs = document.getElementById("pq-diff-tabs");
    const more = document.getElementById("pq-diff-more");
    if (tabs) clear(tabs);
    if (viewer) clear(viewer);
    if (more) clear(more);
    if (summary) {
      clear(summary);
      summary.appendChild(el("p", "muted", "Loading migration diffs..."));
    }
    return fetchJson("/api/demo/migrations")
      .then(function (payload) {
        migrationDiffs = payload;
        renderMigrationDiffs(payload);
        if (payload && Array.isArray(payload.migrations)) {
          updateHeroStats({ migrations: payload.migrations.length });
        }
      })
      .catch(function (err) {
        migrationDiffs = null;
        if (summary) {
          clear(summary);
          summary.appendChild(errorBox("Could not load migration diffs: " + err.message));
        }
        if (viewer) {
          clear(viewer);
          viewer.appendChild(el("p", "muted", "No diff to display."));
        }
      });
  }

  // ------------------------------------------------------------------
  // Sandboxed auto-fix and retest
  // ------------------------------------------------------------------

  let fixLoopInProgress = false;

  function renderDiffBlock(container, text, limit) {
    clear(container);
    if (typeof text !== "string" || !text) {
      container.appendChild(el("p", "muted", "No diff text available."));
      return;
    }
    const lines = text.split("\n");
    if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
    const total = lines.length;
    const cap = typeof limit === "number" && limit > 0 ? limit : 400;
    let showAll = total <= cap;
    const viewer = el("div", "diff-viewer");
    viewer.tabIndex = 0;
    viewer.setAttribute("aria-label", "Fix diff");
    const more = el("div", "diff-more");
    container.appendChild(viewer);
    container.appendChild(more);

    function draw() {
      clear(viewer);
      clear(more);
      const count = showAll ? total : Math.min(total, cap);
      for (let i = 0; i < count; i++) {
        const line = lines[i];
        viewer.appendChild(el("div", "diff-line " + diffLineClass(line), line === "" ? " " : line));
      }
      if (total > cap) {
        if (!showAll) {
          more.appendChild(el("span", "muted", "Showing first " + cap + " of " + fmtNum(total) + " lines."));
          const btn = el("button", "btn btn-secondary btn-sm", "Show full diff (" + fmtNum(total) + " lines)");
          btn.type = "button";
          btn.addEventListener("click", function () {
            showAll = true;
            draw();
          });
          more.appendChild(btn);
        } else {
          more.appendChild(el("span", "muted", "Showing all " + fmtNum(total) + " lines."));
          const btn = el("button", "btn btn-secondary btn-sm", "Collapse to first " + cap + " lines");
          btn.type = "button";
          btn.addEventListener("click", function () {
            showAll = false;
            draw();
            viewer.scrollTop = 0;
          });
          more.appendChild(btn);
        }
      }
    }
    draw();
  }

  function fixLoopKindBadge(payload) {
    if (payload.kind === "real_repo") return badge("real public repo", "ready");
    if (payload.kind === "sandbox_repair") return badge("Sarvam 105B repair attempt", "info");
    if (payload.kind === "generated_plan") return badge("generated plan (not executed)", "warn");
    if (payload.fixture) return badge("fixture", "unknown");
    return badge(payload.sandboxed ? "sandboxed" : "patch", "info");
  }

  function renderFixLoopResult(payload, container) {
    if (!container) return;
    clear(container);
    if (!payload || payload.error) {
      const detail = payload && (payload.detail || payload.error);
      container.appendChild(errorBox("Fix-and-retest failed: " + (detail || "unknown error")));
      return;
    }
    if (payload.available === false) {
      container.appendChild(el("p", "muted", payload.message || "No fix-and-retest result is available."));
      return;
    }

    const verdict = payload.verdict || {};
    const before = payload.before || {};
    const after = payload.after || {};
    const diff = payload.diff || {};

    const head = el("div", "diff-head");
    head.appendChild(
      el(
        "h3",
        "block-title",
        payload.kind === "sandbox_repair"
          ? "Sarvam 105B sandbox repair attempt"
          : payload.kind === "generated_plan"
            ? "Honest migration plan"
            : payload.kind === "real_repo"
              ? "Verified migration patch"
              : "Sandboxed auto-fix and retest"
      )
    );
    if (payload.replay) head.appendChild(badge("recorded replay", "info"));
    else head.appendChild(badge("live", "ready"));
    head.appendChild(fixLoopKindBadge(payload));
    if (payload.sandboxed) head.appendChild(badge("sandboxed", "ready"));
    if (payload.kind === "sandbox_repair" && payload.model) head.appendChild(badge("model: " + payload.model, "info"));
    if (verdict.before) head.appendChild(badge("before: " + verdict.before, decisionKind(verdict.before)));
    if (verdict.after) head.appendChild(badge("after: " + verdict.after, decisionKind(verdict.after)));
    if (verdict.fixed) head.appendChild(badge("fixed", "ready"));
    else if (payload.kind === "generated_plan" || payload.kind === "sandbox_repair") head.appendChild(badge("not fixed", "blocked"));
    container.appendChild(head);

    const stats = [];
    stats.push(statBox("Before", badge(verdict.before || before.decision || "UNKNOWN", decisionKind(verdict.before || before.decision))));
    stats.push(statBox("After", badge(verdict.after || after.decision || "UNKNOWN", decisionKind(verdict.after || after.decision))));
    if (payload.kind === "sandbox_repair") {
      const comp = payload.compilation || {};
      stats.push(statBox("Offline build", badge(comp.available ? "available" : "unavailable", comp.available ? "ready" : "muted")));
      stats.push(statBox("Rounds", fmtNum((payload.rounds || []).length) + " / " + fmtNum(payload.max_rounds || 0)));
    } else if (after.build && typeof after.build.passed === "boolean") {
      stats.push(statBox("Build", badge(after.build.passed ? "passed" : "failed", after.build.passed ? "ready" : "blocked")));
    } else if (payload.kind === "generated_plan") {
      stats.push(statBox("Build", badge("not run", "muted")));
    }
    if (payload.kind !== "sandbox_repair") {
      if (after.exploit && typeof after.exploit.passed === "boolean") {
        stats.push(statBox("Tests", fmtNum(after.exploit.passed_count) + " / " + fmtNum(after.exploit.tests_total) + " passed"));
        stats.push(statBox("Exploit", badge(after.exploit.passed ? "blocked" : "still works", after.exploit.passed ? "ready" : "blocked")));
      } else if (Array.isArray(payload.test_runs) && payload.test_runs.length) {
        let passed = 0;
        let failed = 0;
        for (const run of payload.test_runs) {
          passed += Number(run.passed) || 0;
          failed += Number(run.failed) || 0;
        }
        stats.push(statBox("Tests", fmtNum(passed) + " passed" + (failed ? ", " + fmtNum(failed) + " failed" : "")));
      } else if (payload.kind === "generated_plan") {
        stats.push(statBox("Tests", badge("not run", "muted")));
      }
    }
    if (typeof payload.verified === "boolean") {
      stats.push(statBox("Verified", badge(payload.verified ? "yes" : "no", payload.verified ? "ready" : "muted")));
    }
    if (typeof payload.executed === "boolean") {
      stats.push(statBox("Executed", badge(payload.executed ? "yes" : "no", payload.executed ? "ready" : "muted")));
    }
    if (typeof payload.duration_ms === "number") {
      stats.push(statBox("Duration", fmtDuration(payload.duration_ms)));
    }
    if (stats.length) {
      const grid = el("div", "detail-grid detail-grid--" + Math.min(7, Math.max(3, stats.length)));
      for (const box of stats) grid.appendChild(box);
      container.appendChild(grid);
    }

    if (payload.kind === "generated_plan" || payload.kind === "sandbox_repair") {
      container.appendChild(el("p", "fix-loop-note", payload.note || "Generated migration plan only. This repository was not modified, built, or tested."));
    } else if (payload.note) {
      container.appendChild(el("p", "muted", payload.note));
    }

    if (payload.kind === "sandbox_repair" && payload.compilation) {
      container.appendChild(el("h4", null, "Offline compilation"));
      container.appendChild(kvList([
        ["Ecosystem", payload.compilation.ecosystem || "unknown"],
        ["Available", payload.compilation.available ? "yes" : "no"],
        ["Reason", payload.compilation.reason || "-"],
        ["Build command", payload.compilation.build_command || "-"],
        ["Test command", payload.compilation.test_command || "-"],
        ["Tests available", payload.compilation.tests_available === undefined || payload.compilation.tests_available === null ? "not probed" : (payload.compilation.tests_available ? "yes" : "no")],
      ]));
    }
    if (payload.kind === "sandbox_repair" && payload.sarvam) {
      container.appendChild(el("h4", null, "Sarvam 105B"));
      container.appendChild(kvList([
        ["Model", payload.model || "sarvam-105b"],
        ["Available", payload.sarvam.available ? "yes" : "no"],
        ["Detail", payload.sarvam.detail || payload.sarvam.error || "-"],
      ]));
    }
    if (payload.kind === "sandbox_repair" && Array.isArray(payload.rounds) && payload.rounds.length) {
      container.appendChild(el("h4", null, "Repair rounds"));
      const rows = payload.rounds.map(function (round) {
        const build = round.build || {};
        const tests = round.tests || {};
        return [
          String(round.round),
          round.summary || "-",
          fmtNum(round.edits_applied),
          build.passed === undefined ? "-" : (build.passed ? "pass" : "fail"),
          tests.passed === undefined ? "-" : (tests.passed ? "pass" : "fail"),
          round.scan_decision || "-",
          round.fixed ? "yes" : "no",
          round.error || "-",
        ];
      });
      container.appendChild(buildTable(["round", "summary", "edits", "build", "tests", "scan", "fixed", "error"], rows));
    }
    if (payload.applied_diff && typeof payload.applied_diff.text === "string" && payload.applied_diff.text) {
      container.appendChild(el("h4", null, "Applied sandbox edits (not committed)"));
      container.appendChild(kvList([
        ["Files", (payload.applied_diff.files || []).join(", ") || "-"],
        ["SHA-256", payload.applied_diff.sha256 || "-"],
        ["Note", payload.applied_diff.note || "Sandbox-only edits; the real repository was not modified."],
      ]));
      const appliedWrap = el("div", "fix-loop-diff");
      container.appendChild(appliedWrap);
      renderDiffBlock(appliedWrap, payload.applied_diff.text, 300);
    }

    const beforeBuild = before.build;
    const afterBuild = after.build;
    if (beforeBuild || afterBuild) {
      container.appendChild(el("h4", null, "Build proof"));
      const rows = [];
      for (const [phase, build] of [["before", beforeBuild], ["after", afterBuild]]) {
        if (!build) continue;
        rows.push([
          phase,
          build.command || "go build ./...",
          build.passed ? "pass" : "fail",
          build.returncode === null || build.returncode === undefined ? "-" : String(build.returncode),
          typeof build.duration_ms === "number" ? fmtDuration(build.duration_ms) : "-",
          (build.problems || []).join("; ") || "-",
        ]);
      }
      container.appendChild(buildTable(["phase", "command", "result", "exit", "duration", "problems"], rows));
    }

    const beforeExploit = before.exploit;
    const afterExploit = after.exploit;
    const afterCompat = after.legacycompat;
    if (beforeExploit || afterExploit || afterCompat) {
      container.appendChild(el("h4", null, "Test proof"));
      const testProofRuns = [["before", beforeExploit], ["after", afterExploit]];
      if (afterCompat) testProofRuns.push(["after (legacycompat)", afterCompat]);
      const rows = [];
      for (const [phase, run] of testProofRuns) {
        if (!run) continue;
        rows.push([
          phase,
          fmtNum(run.passed_count),
          fmtNum(run.failed_count),
          fmtNum(run.skipped_count),
          fmtNum(run.tests_total),
          run.passed ? "yes" : "no",
          typeof run.duration_ms === "number" ? fmtDuration(run.duration_ms) : "-",
        ]);
      }
      container.appendChild(buildTable(["phase", "passed", "failed", "skipped", "total", "exploit blocked", "duration"], rows));

      const exploitList = el("ul", "fix-loop-exploit-list");
      for (const [phase, run] of testProofRuns) {
        if (!run || !Array.isArray(run.exploit_tests)) continue;
        for (const test of run.exploit_tests) {
          const item = el("li");
          item.appendChild(badge(phase + ": " + (test.status || "unknown"), test.status === "pass" ? "ready" : "blocked"));
          item.appendChild(document.createTextNode(" " + (test.test || "exploit test")));
          exploitList.appendChild(item);
        }
      }
      if (exploitList.childNodes.length) container.appendChild(exploitList);

      const problems = [];
      for (const [phase, run] of testProofRuns) {
        if (!run) continue;
        for (const problem of run.problems || []) problems.push(phase + ": " + problem);
      }
      if (problems.length) {
        const list = el("ul", "fix-loop-problems");
        for (const problem of problems) list.appendChild(el("li", null, problem));
        container.appendChild(list);
      }
    }

    if (Array.isArray(payload.test_runs) && payload.test_runs.length) {
      container.appendChild(el("h4", null, "Recorded offline test runs"));
      const rows = payload.test_runs.map(function (run) {
        return [
          run.command || "-",
          run.tags || "(default)",
          String(run.passed),
          String(run.failed),
          String(run.skipped),
          run.exit_code === 0 ? "pass" : "fail",
        ];
      });
      container.appendChild(buildTable(["command", "tags", "passed", "failed", "skipped", "exit"], rows));
    }

    if (Array.isArray(payload.rules) && payload.rules.length) {
      container.appendChild(el("h4", null, "Rules to address"));
      const rows = payload.rules.map(function (rule) {
        return [
          rule.rule_id || "-",
          rule.severity || "-",
          fmtNum(rule.count),
          rule.remediation || "-",
          (rule.files || []).slice(0, 3).join(", ") || "-",
        ];
      });
      container.appendChild(buildTable(["rule", "severity", "findings", "remediation", "example locations"], rows));
    }

    if (diff && typeof diff.text === "string" && diff.text) {
      container.appendChild(el("h4", null, diff.patch_kind === "plan" ? "Generated migration plan (not a diff to apply)" : "Unified diff"));
      container.appendChild(kvList([
        ["Files", (diff.files || []).join(", ") || "-"],
        ["SHA-256", diff.sha256 || "-"],
        ["Go mod bump", diff.go_mod_bump || "-"],
        ["Dependency bump", diff.dependency_bump || "-"],
        ["Applyable", diff.applyable === false ? "no (plan only)" : "yes"],
        ["Truncated", diff.truncated ? "yes" : "no"],
      ]));
      const diffWrap = el("div", "fix-loop-diff");
      container.appendChild(diffWrap);
      renderDiffBlock(diffWrap, diff.text, 400);
    }

    if (payload.kind !== "sandbox_repair" && Array.isArray(payload.rounds) && payload.rounds.length) {
      container.appendChild(el("h4", null, "Rounds"));
      const hasCompat = payload.rounds.some(function (round) { return round.legacycompat_passed !== undefined; });
      const headers = ["round", "phase", "exploit", "build"];
      if (hasCompat) headers.push("compat");
      headers.push("scan", "fixed");
      const rows = payload.rounds.map(function (round) {
        const row = [
          String(round.round),
          round.phase || "-",
          round.exploit_passed ? "pass" : "fail",
          round.build_passed === undefined ? "-" : (round.build_passed ? "pass" : "fail"),
        ];
        if (hasCompat) row.push(round.legacycompat_passed === undefined ? "-" : (round.legacycompat_passed ? "pass" : "fail"));
        row.push(round.scan_decision || "-", round.fixed === undefined ? "-" : (round.fixed ? "yes" : "no"));
        return row;
      });
      container.appendChild(buildTable(headers, rows));
    }

    if (Array.isArray(payload.notes) && payload.notes.length) {
      container.appendChild(el("h4", null, "Notes"));
      const list = el("ul", "fix-loop-notes");
      for (const note of payload.notes) list.appendChild(el("li", null, note));
      container.appendChild(list);
    }
  }

  let proofInProgress = false;
  let universalProofInProgress = false;
  let proofLastTarget = "legacy-go-jwt-service";

  function proofTargetForPayload(payload) {
    if (
      payload &&
      (payload.target === "ondc-crypto-sdk-go" ||
        payload.repo_id === "ONDC-Official/ondc-crypto-sdk-go")
    ) {
      return "ondc-crypto-sdk-go";
    }
    return "legacy-go-jwt-service";
  }

  function proofCheckList(checks) {
    const list = el("ul", "proof-check-list");
    for (const check of checks || []) {
      const item = el("li");
      item.appendChild(badge(check.passed ? "pass" : "fail", check.passed ? "ready" : "blocked"));
      item.appendChild(document.createTextNode(" " + (check.name || "check")));
      list.appendChild(item);
    }
    return list;
  }

  function renderProofCard(proof, container, options) {
    if (!container) return;
    clear(container);
    if (!proof) {
      container.appendChild(el("p", "muted", "No post-fix proof yet. Run the live fix or Run post-fix proof to generate it."));
      return;
    }
    if (proof.error) {
      container.appendChild(errorBox("Post-fix proof failed: " + (proof.detail || proof.error)));
      return;
    }
    if (proof.skipped) {
      container.appendChild(el("p", "muted", proof.reason || "Post-fix proof runs only after a sandbox fix passes."));
      return;
    }
    const checks = proof.checks || {};
    const callGraph = checks.call_graph || {};
    const quint = checks.quint_downgrade_freedom || {};
    const fips203 = checks.fips_203 || {};
    const fips204 = checks.fips_204 || {};
    const cert = proof.certificate || {};
    const passed = proof.passed === true || proof.verdict === "PASS";
    const card = el("div", "proof-card");

    const head = el("div", "proof-head");
    head.appendChild(el("h4", null, "Mathematical post-fix proof"));
    head.appendChild(badge(proof.verdict || (passed ? "PASS" : "FAIL"), passed ? "ready" : "blocked"));
    if (proof.inject_downgrade) head.appendChild(badge("downgrade attack injected", "blocked"));
    else head.appendChild(badge("clean sandbox", "ready"));
    if (cert.issued && cert.verified) head.appendChild(badge("ML-DSA-65 signed certificate", "ready"));
    else head.appendChild(badge("no certificate", "blocked"));
    if (proof.replay) head.appendChild(badge("recorded replay", "info"));
    else head.appendChild(badge("live", "ready"));
    card.appendChild(head);

    const actions = el("div", "proof-actions");
    const downloadBtn = el(
      "button",
      "btn btn-secondary btn-sm proof-download-btn",
      cert.issued && cert.verified ? "Download signed proof + diff bundle" : "Download proof + diff bundle"
    );
    downloadBtn.type = "button";
    downloadBtn.dataset.target = proofTargetForPayload(proof);
    downloadBtn.dataset.inject = proof.inject_downgrade ? "1" : "0";
    actions.appendChild(downloadBtn);
    card.appendChild(actions);

    const stats = [];
    stats.push(statBox("Call graph", badge(callGraph.weak_reachable === 0 ? "0 weak" : fmtNum(callGraph.weak_reachable) + " weak", callGraph.passed ? "ready" : "blocked")));
    stats.push(statBox("Quint", badge(quint.passed ? "downgrade-free" : "downgrade found", quint.passed ? "ready" : "blocked")));
    stats.push(statBox("FIPS 203", badge(fips203.passed ? "pass" : "fail", fips203.passed ? "ready" : "blocked")));
    stats.push(statBox("FIPS 204", badge(fips204.passed ? "pass" : "fail", fips204.passed ? "ready" : "blocked")));
    stats.push(statBox("Certificate", badge(cert.issued && cert.verified ? "verified" : "not issued", cert.issued && cert.verified ? "ready" : "blocked")));
    if (typeof proof.duration_ms === "number") stats.push(statBox("Duration", fmtDuration(proof.duration_ms)));
    const grid = el("div", "detail-grid detail-grid--" + Math.min(6, Math.max(3, stats.length)));
    for (const box of stats) grid.appendChild(box);
    card.appendChild(grid);

    card.appendChild(el("h5", null, "1. Call graph reachability (zero reachable weak crypto)"));
    card.appendChild(kvList([
      ["Entry points", fmtNum((callGraph.entry_points || []).length)],
      ["Functions", fmtNum(callGraph.functions)],
      ["Edges", fmtNum(callGraph.edges)],
      ["Reachable functions", fmtNum(callGraph.reachable_functions)],
      ["Reachable weak crypto", fmtNum(callGraph.weak_reachable)],
      ["Waived (valid exception)", fmtNum(callGraph.waived_reachable)],
      ["Excluded files", (callGraph.excluded_files || []).join(", ") || "none"],
    ]));
    if (Array.isArray(callGraph.weak_calls) && callGraph.weak_calls.length) {
      card.appendChild(buildTable(["call", "import", "algorithm", "function"], callGraph.weak_calls.map(function (c) {
        return [c.call || "-", c.import || "-", c.algorithm || "-", c.function || "-"];
      })));
    }
    if (Array.isArray(callGraph.waived_calls) && callGraph.waived_calls.length) {
      card.appendChild(el("p", "muted", "Waived by the time-bound legacy_compat exception:"));
      card.appendChild(buildTable(["call", "import", "algorithm", "function"], callGraph.waived_calls.map(function (c) {
        return [c.call || "-", c.import || "-", c.algorithm || "-", c.function || "-"];
      })));
    }
    if (callGraph.note) card.appendChild(el("p", "muted", callGraph.note));

    card.appendChild(el("h5", null, "2. Quint downgrade-freedom under a quantum attacker"));
    card.appendChild(kvList([
      ["Spec", quint.spec || "-"],
      ["Property", quint.property || "-"],
      ["Invariants", (quint.invariants || []).join(", ") || "-"],
      ["Quint version", quint.quint_version || "-"],
      ["Samples", quint.samples === undefined ? "-" : fmtNum(quint.samples)],
      ["Max steps", quint.max_steps === undefined ? "-" : fmtNum(quint.max_steps)],
      ["Seed", quint.seed === undefined ? "-" : String(quint.seed)],
      ["Downgrade found", quint.downgrade_found ? "yes" : "no"],
    ]));
    if (quint.counterexample) {
      card.appendChild(el("p", "proof-counterexample", "Counterexample: " + ((quint.counterexample.violations || []).join("; ") || "downgrade accepted")));
      const state = quint.counterexample.state || {};
      const pairs = Object.keys(state).sort().map(function (key) { return [key, String(state[key])]; });
      if (pairs.length) card.appendChild(kvList(pairs));
    }

    card.appendChild(el("h5", null, "3. NIST FIPS 203 runtime checks (" + (fips203.algorithm || "ML-KEM-768") + ")"));
    card.appendChild(kvNodeList([
      ["Result", badge(fips203.passed ? "pass" : "fail", fips203.passed ? "ready" : "blocked")],
      ["Checks", fmtNum((fips203.checks || []).length)],
    ]));
    if (fips203.error) card.appendChild(errorBox(fips203.error));
    if (Array.isArray(fips203.checks) && fips203.checks.length) card.appendChild(proofCheckList(fips203.checks));

    card.appendChild(el("h5", null, "4. NIST FIPS 204 runtime checks (" + (fips204.algorithm || "ML-DSA-65") + ")"));
    card.appendChild(kvNodeList([
      ["Result", badge(fips204.passed ? "pass" : "fail", fips204.passed ? "ready" : "blocked")],
      ["Checks", fmtNum((fips204.checks || []).length)],
    ]));
    if (fips204.error) card.appendChild(errorBox(fips204.error));
    if (Array.isArray(fips204.checks) && fips204.checks.length) card.appendChild(proofCheckList(fips204.checks));

    card.appendChild(el("h5", null, "ML-DSA-65 signed proof certificate"));
    if (cert.issued && cert.verified) {
      card.appendChild(kvList([
        ["Algorithm", cert.algorithm || "ML-DSA-65"],
        ["FIPS standard", cert.fips_standard || "FIPS 204"],
        ["Verified", "yes"],
        ["Key ID", cert.key_id || "-"],
        ["Body SHA-256", cert.body_sha256 || "-"],
        ["Issued at", (cert.body && cert.body.issued_at) || "-"],
        ["Public key", (cert.public_key || "").slice(0, 48) + (cert.public_key && cert.public_key.length > 48 ? "..." : "")],
        ["Signature", (cert.signature || "").slice(0, 48) + (cert.signature && cert.signature.length > 48 ? "..." : "")],
      ]));
      if (cert.signature) {
        const details = el("details", "proof-signature");
        details.appendChild(el("summary", null, "Full ML-DSA-65 signature (base64, " + fmtNum(cert.signature.length) + " chars)"));
        details.appendChild(el("code", "proof-sig", cert.signature));
        card.appendChild(details);
      }
    } else {
      card.appendChild(kvList([
        ["Algorithm", cert.algorithm || "ML-DSA-65"],
        ["Issued", "no"],
        ["Reason", cert.reason || "Proof checks failed."],
      ]));
    }

    if (Array.isArray(proof.notes) && proof.notes.length) {
      const list = el("ul", "fix-loop-notes");
      for (const note of proof.notes) list.appendChild(el("li", null, note));
      card.appendChild(list);
    }
    container.appendChild(card);
  }

  function downloadProofBundle(button) {
    if (!button || button.disabled) return Promise.resolve();
    const target = button.dataset.target || proofLastTarget || "legacy-go-jwt-service";
    const inject = button.dataset.inject === "1";
    const idleLabel = button.dataset.idleLabel || button.textContent;
    button.dataset.idleLabel = idleLabel;
    button.disabled = true;
    button.classList.add("is-busy");
    button.setAttribute("aria-busy", "true");
    button.textContent = "Building bundle...";
    function setDownloadStatus(message, kind) {
      const drawer = typeof button.closest === "function" ? button.closest(".detail-drawer-panel") : null;
      if (drawer) {
        const status = drawer.querySelector(".detail-proof-status");
        if (status) updateStatusNode(status, { message: message, kind: kind, busy: false });
        return;
      }
      const status = document.getElementById("proof-status");
      if (status) setStatus(status, message, kind);
    }
    const url = "/api/fix-loop/bundle?target=" + encodeURIComponent(target) + "&inject_downgrade=" + (inject ? "1" : "0");
    return fetch(url)
      .then(function (response) {
        if (!response.ok) {
          return response
            .json()
            .catch(function () { return {}; })
            .then(function (payload) {
              throw new Error((payload && (payload.detail || payload.error)) || ("HTTP " + response.status));
            });
        }
        const disposition = response.headers.get("Content-Disposition") || "";
        const match = disposition.match(/filename="([^"]+)"/);
        const filename = match ? match[1] : ("quanway-proof-" + target + (inject ? "-downgrade" : "") + ".zip");
        return response.blob().then(function (blob) {
          const objectUrl = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = objectUrl;
          link.download = filename;
          link.style.display = "none";
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);
          return filename;
        });
      })
      .then(function (filename) {
        setDownloadStatus("Downloaded " + filename + " (signed proof + diff bundle).", "ok");
      })
      .catch(function (err) {
        setDownloadStatus("Bundle download failed: " + err.message, "error");
      })
      .finally(function () {
        button.disabled = false;
        button.classList.remove("is-busy");
        button.removeAttribute("aria-busy");
        button.textContent = idleLabel;
      });
  }

  function proofSummaryMessage(proof) {
    if (!proof) return "No post-fix proof result.";
    if (proof.skipped) return proof.reason || "Post-fix proof skipped.";
    const cert = proof.certificate || {};
    const checks = proof.checks || {};
    const callGraph = checks.call_graph || {};
    const quint = checks.quint_downgrade_freedom || {};
    const prefix = proof.replay ? "Recorded replay: " : "";
    if (proof.passed) {
      return prefix + "Post-fix proof PASSED: 0 reachable weak crypto, Quint downgrade-freedom holds, FIPS 203/204 checks passed, ML-DSA-65 certificate " + (cert.key_id || "verified") + ".";
    }
    const reasons = [];
    if (!callGraph.passed) reasons.push(fmtNum(callGraph.weak_reachable) + " reachable weak crypto call(s)");
    if (!quint.passed) reasons.push("Quint found a downgrade counterexample");
    if (!(checks.fips_203 || {}).passed) reasons.push("FIPS 203 failed");
    if (!(checks.fips_204 || {}).passed) reasons.push("FIPS 204 failed");
    return prefix + "Post-fix proof FAILED" + (proof.inject_downgrade ? " (downgrade attack injected)" : "") + ": " + (reasons.join(", ") || "check failed") + ". No certificate issued.";
  }

  function setProofBusy(busy, message) {
    const runBtn = document.getElementById("proof-run");
    const toggle = document.getElementById("fix-loop-inject-downgrade");
    if (runBtn) {
      if (!runBtn.dataset.idleLabel) runBtn.dataset.idleLabel = runBtn.textContent;
      runBtn.disabled = busy;
      runBtn.classList.toggle("is-busy", busy);
      if (busy) runBtn.setAttribute("aria-busy", "true");
      else runBtn.removeAttribute("aria-busy");
      runBtn.textContent = busy ? "Running proof..." : (runBtn.dataset.idleLabel || "Run post-fix proof");
    }
    if (toggle) toggle.disabled = busy;
    const status = document.getElementById("proof-status");
    if (busy && message) setStatus(status, message, "busy");
  }

  function renderFixLoopProof(payload) {
    const container = document.getElementById("fix-loop-proof");
    const toggle = document.getElementById("fix-loop-inject-downgrade");
    const meta = document.getElementById("proof-meta");
    const status = document.getElementById("proof-status");
    if (!container) return;
    if (!payload || !payload.proof) {
      clear(container);
      container.appendChild(el("p", "muted", "No post-fix proof yet. Run the live fix or Run post-fix proof to generate it."));
      return;
    }
    proofLastTarget = proofTargetForPayload(payload);
    const proof = Object.assign({}, payload.proof, {
      replay: payload.proof.replay === true || payload.replay === true,
    });
    if (toggle) toggle.checked = proof.inject_downgrade === true;
    renderProofCard(proof, container, { context: "labs" });
    if (meta) {
      const parts = [];
      parts.push(proof.replay ? "recorded replay" : "live");
      parts.push(proof.inject_downgrade ? "downgrade injected" : "clean sandbox");
      if (typeof proof.duration_ms === "number") parts.push(fmtDuration(proof.duration_ms));
      meta.textContent = parts.join(" \u00B7 ");
    }
    if (status) setStatus(status, proofSummaryMessage(proof), proof.passed ? "ok" : "warn");
  }

  function runProof(options) {
    const opts = options || {};
    if (proofInProgress) return Promise.resolve();
    proofInProgress = true;
    const target = opts.target || proofLastTarget || "legacy-go-jwt-service";
    const inject = opts.inject === true;
    const status = document.getElementById("proof-status");
    const container = document.getElementById("fix-loop-proof");
    const meta = document.getElementById("proof-meta");
    const toggle = document.getElementById("fix-loop-inject-downgrade");
    setProofBusy(true, inject
      ? "Injecting a reachable classical RSA downgrade path into the sandbox and running the post-fix proof..."
      : "Running the post-fix proof: call graph reachability, Quint downgrade-freedom, FIPS 203/204 runtime checks, ML-DSA-65 certificate...");
    return fetchJson("/api/fix-loop/proof", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target: target, inject_downgrade: inject }),
    })
      .then(function (payload) {
        proofLastTarget = proofTargetForPayload(payload);
        if (toggle) toggle.checked = payload.inject_downgrade === true;
        renderProofCard(payload, container, { context: "labs" });
        if (meta) {
          const parts = [];
          parts.push(payload.replay ? "recorded replay" : "live");
          parts.push(payload.inject_downgrade ? "downgrade injected" : "clean sandbox");
          if (typeof payload.duration_ms === "number") parts.push(fmtDuration(payload.duration_ms));
          meta.textContent = parts.join(" \u00B7 ");
        }
        setStatus(status, proofSummaryMessage(payload), payload.passed ? "ok" : "warn");
      })
      .catch(function (err) {
        if (container) {
          clear(container);
          container.appendChild(errorBox("Post-fix proof failed: " + err.message));
        }
        setStatus(status, "Post-fix proof failed: " + err.message, "error");
      })
      .finally(function () {
        proofInProgress = false;
        setProofBusy(false);
      });
  }

  function universalProofSummaryMessage(payload) {
    const coverage = (payload.checks && payload.checks.plan_coverage) || {};
    const cert = payload.certificate || {};
    const parts = [];
    parts.push(payload.replay ? "Recorded replay" : "Universal proof");
    parts.push(payload.verdict || (payload.passed ? "PASS" : "FAIL"));
    parts.push(payload.repo_id || "unknown");
    parts.push("coverage " + fmtNum(coverage.finding_blockers_covered) + "/" + fmtNum(coverage.finding_blockers_total));
    parts.push(cert.issued && cert.verified ? "ML-DSA-65 certificate verified" : "no certificate");
    return parts.join(" \u00B7 ");
  }

  function renderUniversalProof(payload, container) {
    if (!container) return;
    clear(container);
    if (!payload) {
      container.appendChild(el("p", "muted", "No universal proof yet. Run Fix & prove to generate the migration plan and mathematical validation."));
      return;
    }
    if (payload.error) {
      container.appendChild(errorBox("Fix & prove failed: " + (payload.detail || payload.error)));
      return;
    }
    const checks = payload.checks || {};
    const coverage = checks.plan_coverage || {};
    const quint = checks.quint_downgrade_freedom || {};
    const policy = checks.quint_release_policy || {};
    const fips203 = checks.fips_203 || {};
    const fips204 = checks.fips_204 || {};
    const cert = payload.certificate || {};
    const plan = payload.plan || {};
    const passed = payload.passed === true || payload.verdict === "PASS";
    const card = el("div", "proof-card universal-proof-card");

    const head = el("div", "proof-head");
    head.appendChild(el("h4", null, "Universal fix-and-prove validation"));
    head.appendChild(badge(payload.verdict || (passed ? "PASS" : "FAIL"), passed ? "ready" : "blocked"));
    head.appendChild(badge(payload.decision || "UNKNOWN", decisionKind(payload.decision || "UNKNOWN")));
    head.appendChild(badge("migration plan (not applied)", "info"));
    if (cert.issued && cert.verified) head.appendChild(badge("ML-DSA-65 signed certificate", "ready"));
    else head.appendChild(badge("no certificate", "blocked"));
    if (payload.replay) head.appendChild(badge("recorded replay", "info"));
    else head.appendChild(badge("live", "ready"));
    card.appendChild(head);

    const stats = [];
    stats.push(statBox("Blockers", fmtNum(payload.blockers_count)));
    stats.push(statBox("Covered", badge(fmtNum(coverage.finding_blockers_covered) + "/" + fmtNum(coverage.finding_blockers_total), coverage.passed ? "ready" : "blocked")));
    stats.push(statBox("Coverage", coverage.coverage_pct === undefined ? "-" : coverage.coverage_pct + "%"));
    stats.push(statBox("Plan rules", fmtNum(coverage.rules_total)));
    stats.push(statBox("Plan files", fmtNum(coverage.files_total)));
    if (typeof payload.duration_ms === "number") stats.push(statBox("Duration", fmtDuration(payload.duration_ms)));
    const grid = el("div", "detail-grid detail-grid--" + Math.min(6, Math.max(3, stats.length)));
    for (const box of stats) grid.appendChild(box);
    card.appendChild(grid);

    card.appendChild(el("h5", null, "1. Plan coverage (every finding blocker is covered)"));
    card.appendChild(kvList([
      ["Finding blockers covered", fmtNum(coverage.finding_blockers_covered) + " / " + fmtNum(coverage.finding_blockers_total)],
      ["Coverage", coverage.coverage_pct === undefined ? "-" : coverage.coverage_pct + "%"],
      ["Rules covered", coverage.rules_covered ? "yes" : "no"],
      ["Files covered", coverage.files_covered ? "yes" : "no"],
      ["Tool blockers (not plan-fixable)", fmtNum(coverage.tool_blockers_total) + ((coverage.tool_blockers || []).length ? " (" + coverage.tool_blockers.join(", ") + ")" : "")],
      ["Plan SHA-256", plan.sha256 || "-"],
    ]));
    if ((coverage.missing_rules || []).length) card.appendChild(el("p", "muted", "Missing rules: " + coverage.missing_rules.join(", ")));
    if ((coverage.missing_files || []).length) card.appendChild(el("p", "muted", "Missing files: " + coverage.missing_files.join(", ")));

    card.appendChild(el("h5", null, "2. Quint downgrade-freedom under a quantum attacker"));
    card.appendChild(kvList([
      ["Passed", quint.passed ? "yes" : "no"],
      ["Spec", quint.spec || "-"],
      ["Property", quint.property || "-"],
      ["Quint version", quint.quint_version || "-"],
      ["Downgrade found", quint.downgrade_found ? "yes" : "no"],
    ]));

    card.appendChild(el("h5", null, "3. Quint release policy (P1..P9)"));
    card.appendChild(kvList([
      ["Passed", policy.passed ? "yes" : "no"],
      ["Properties checked", fmtNum(policy.properties_checked)],
      ["States checked", fmtNum(policy.states_checked)],
      ["Transitions checked", fmtNum(policy.transitions_checked)],
      ["Counterexamples", fmtNum(policy.counterexample_count)],
      ["Model hash", policy.model_hash || "-"],
    ]));

    card.appendChild(el("h5", null, "4. NIST FIPS 203 and 204 runtime checks"));
    card.appendChild(kvList([
      ["FIPS 203", (fips203.passed ? "pass" : "fail") + " (" + (fips203.algorithm || "ML-KEM-768") + ", " + fmtNum((fips203.checks || []).length) + " checks)"],
      ["FIPS 204", (fips204.passed ? "pass" : "fail") + " (" + (fips204.algorithm || "ML-DSA-65") + ", " + fmtNum((fips204.checks || []).length) + " checks)"],
    ]));

    card.appendChild(el("h5", null, "5. ML-DSA-65 signed certificate"));
    card.appendChild(kvList([
      ["Issued", cert.issued ? "yes" : "no"],
      ["Verified", cert.verified ? "yes" : "no"],
      ["Algorithm", cert.algorithm || "ML-DSA-65"],
      ["Key id", cert.key_id || "-"],
      ["Body SHA-256", cert.body_sha256 || "-"],
      ["Reason", cert.reason || "-"],
    ]));
    if (cert.signature) {
      const details = el("details", "proof-signature");
      details.appendChild(el("summary", null, "Signature and public key"));
      details.appendChild(el("p", "mono proof-sig", "signature: " + cert.signature));
      details.appendChild(el("p", "mono proof-sig", "public_key: " + (cert.public_key || "")));
      card.appendChild(details);
    }

    const rules = Array.isArray(plan.rules) ? plan.rules : [];
    if (rules.length) {
      card.appendChild(el("h5", null, "Migration plan rules (generated, not applied)"));
      card.appendChild(buildTable(["rule", "count", "blocking", "files", "remediation"], rules.slice(0, 20).map(function (r) {
        return [
          r.rule_id || "-",
          fmtNum(r.count),
          fmtNum(r.blocking_count),
          fmtNum((r.files || []).length),
          (r.remediation || r.title || "-").slice(0, 120),
        ];
      })));
      if (rules.length > 20) card.appendChild(el("p", "muted", "Showing first 20 of " + fmtNum(rules.length) + " rules."));
    }
    if (Array.isArray(payload.notes) && payload.notes.length) {
      const notes = el("ul", "fix-loop-notes");
      for (const note of payload.notes) notes.appendChild(el("li", null, note));
      card.appendChild(notes);
    }
    container.appendChild(card);
  }

  function setUniversalStatus(node, message, kind) {
    if (!node) return;
    if (node.classList && node.classList.contains("repo-status")) {
      updateStatusNode(node, { message: message, kind: kind, busy: kind === "busy" });
      return;
    }
    setStatus(node, message, kind);
  }

  function runUniversalProof(options) {
    const opts = options || {};
    if (universalProofInProgress) return Promise.resolve();
    universalProofInProgress = true;
    const container = opts.container || document.getElementById("live-scan-proof");
    const status = opts.status || document.getElementById("live-scan-status");
    const button = opts.button || null;
    const body = opts.url ? { url: opts.url } : { repo_id: opts.repoId };
    if (button) {
      if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent;
      button.disabled = true;
      button.classList.add("is-busy");
      button.setAttribute("aria-busy", "true");
      button.textContent = "Proving...";
    }
    setUniversalStatus(status, "Running the universal fix-and-prove validation: migration plan, Quint downgrade-freedom, Quint release policy, FIPS 203/204 runtime checks, ML-DSA-65 certificate...", "busy");
    if (container) {
      clear(container);
      container.appendChild(el("p", "muted", "Running the universal fix-and-prove validation..."));
    }
    return fetchJson("/api/fix-loop/prove", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
      .then(function (payload) {
        renderUniversalProof(payload, container);
        setUniversalStatus(status, universalProofSummaryMessage(payload), payload.passed ? "ok" : "warn");
        return payload;
      })
      .catch(function (err) {
        if (container) {
          clear(container);
          container.appendChild(errorBox("Fix & prove failed: " + err.message));
        }
        setUniversalStatus(status, "Fix & prove failed: " + err.message, "error");
      })
      .finally(function () {
        universalProofInProgress = false;
        if (button) {
          button.disabled = false;
          button.classList.remove("is-busy");
          button.removeAttribute("aria-busy");
          button.textContent = button.dataset.idleLabel || "Fix & prove";
        }
      });
  }

  function loadFixLoop() {
    const status = document.getElementById("fix-loop-status");
    const result = document.getElementById("fix-loop-result");
    const meta = document.getElementById("fix-loop-meta");
    if (!result) return Promise.resolve();
    return fetchJson("/api/fix-loop")
      .then(function (payload) {
        if (payload && payload.available === false) {
          clear(result);
          result.appendChild(el("p", "muted", payload.message || "No live fix run recorded yet. Click Run live fix to run the sandboxed loop."));
          renderFixLoopProof(null);
          if (meta) meta.textContent = "";
          setStatus(status, payload.message || "", "warn");
          return;
        }
        renderFixLoopResult(payload, result);
        renderFixLoopProof(payload);
        if (meta) {
          const parts = [];
          parts.push(payload.replay ? "recorded replay" : "live");
          if (payload.go_version) parts.push("Go " + payload.go_version);
          if (typeof payload.duration_ms === "number") parts.push(fmtDuration(payload.duration_ms));
          meta.textContent = parts.join(" \u00B7 ");
        }
        const verdict = payload.verdict || {};
        setStatus(
          status,
          (payload.replay ? "Recorded replay: " : "Last live fix: ") + (verdict.before || "UNKNOWN") + " -> " + (verdict.after || "UNKNOWN") + (verdict.fixed ? " (fixed)" : " (not fixed)") + ".",
          verdict.fixed ? "ok" : "warn"
        );
      })
      .catch(function (err) {
        clear(result);
        result.appendChild(errorBox("Could not load fix-and-retest status: " + err.message));
        setStatus(status, "Fix-and-retest status failed: " + err.message, "error");
      });
  }

  function runFixLoop() {
    if (fixLoopInProgress) return Promise.resolve();
    fixLoopInProgress = true;
    const status = document.getElementById("fix-loop-status");
    const result = document.getElementById("fix-loop-result");
    const meta = document.getElementById("fix-loop-meta");
    const button = document.getElementById("fix-loop-run");
    if (button) {
      if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent;
      button.disabled = true;
      button.classList.add("is-busy");
      button.setAttribute("aria-busy", "true");
      button.textContent = "Running live fix...";
    }
    setStatus(
      status,
      window.QUANWAY_STATIC
        ? "Replaying the recorded sandboxed fix-and-retest run..."
        : "Running sandboxed fix-and-retest loop on a temporary copy of the legacy Go JWT fixture...",
      "busy"
    );
    return fetchJson("/api/fix-loop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target: "legacy-go-jwt-service" }),
    })
      .then(function (payload) {
        renderFixLoopResult(payload, result);
        renderFixLoopProof(payload);
        const verdict = payload.verdict || {};
        if (meta) {
          const parts = [];
          parts.push(payload.replay ? "recorded replay" : "live");
          if (payload.go_version) parts.push("Go " + payload.go_version);
          if (typeof payload.duration_ms === "number") parts.push(fmtDuration(payload.duration_ms));
          meta.textContent = parts.join(" \u00B7 ");
        }
        setStatus(
          status,
          (payload.replay ? "Recorded replay: " : "Live fix complete: ") + (verdict.before || "UNKNOWN") + " -> " + (verdict.after || "UNKNOWN") + (verdict.fixed ? " (fixed)" : " (not fixed)") + ".",
          verdict.fixed ? "ok" : "warn"
        );
      })
      .catch(function (err) {
        if (result) {
          clear(result);
          result.appendChild(errorBox("Fix-and-retest failed: " + err.message));
        }
        setStatus(status, "Fix-and-retest failed: " + err.message, "error");
      })
      .finally(function () {
        fixLoopInProgress = false;
        if (button) {
          button.disabled = false;
          button.classList.remove("is-busy");
          button.removeAttribute("aria-busy");
          button.textContent = button.dataset.idleLabel || "Run live fix";
        }
      });
  }

  function fixLoopSummaryMessage(payload, repoId) {
    const verdict = payload.verdict || {};
    const prefix = payload.replay ? "Recorded replay: " : "";
    if (payload.kind === "sandbox_repair") {
      const comp = payload.compilation || {};
      const sarvam = payload.sarvam || {};
      if (!comp.available) {
        return prefix + "Sarvam 105B sandbox repair for " + repoId + " was not executed: offline compilation is unavailable (" + (comp.reason || "unknown reason") + ").";
      }
      if (!sarvam.available) {
        return prefix + "Sarvam 105B sandbox repair for " + repoId + " was not executed: " + (sarvam.detail || sarvam.error || "Sarvam 105B is unavailable") + ".";
      }
      if (payload.fixed) {
        return prefix + "Sarvam 105B sandbox repair for " + repoId + ": " + (verdict.before || "BLOCKED") + " -> " + (verdict.after || "READY") + " (fixed in sandbox).";
      }
      return prefix + "Sarvam 105B sandbox repair for " + repoId + " attempted " + (payload.rounds || []).length + " round(s); not fixed (" + (verdict.after || "BLOCKED") + ").";
    }
    if (payload.kind === "generated_plan") {
      return prefix + "Generated honest migration plan for " + repoId + " (not executed or verified; " + (verdict.after || "BLOCKED") + ").";
    }
    if (payload.kind === "real_repo") {
      if (payload.executed) {
        return prefix + "Live fix complete for " + repoId + ": " + (verdict.before || "BLOCKED") + " -> " + (verdict.after || "READY") + (verdict.fixed ? " (fixed)." : " (not fixed).");
      }
      return prefix + "Verified migration patch for " + repoId + ": " + (verdict.before || "BLOCKED") + " -> " + (verdict.after || "READY") + (payload.verified ? " (recorded offline verification)." : ".");
    }
    return prefix + "Live fix complete for " + repoId + ": " + (verdict.before || "BLOCKED") + " -> " + (verdict.after || "READY") + (verdict.fixed ? " (fixed)." : " (not fixed).");
  }

  function runDrawerFixLoop(repoId, button) {
    if (!repoId) return Promise.resolve();
    const panel = document.getElementById("repo-detail");
    const status = panel ? panel.querySelector(".detail-fix-status") : null;
    const result = panel ? panel.querySelector(".detail-fix-result") : null;
    const mode = button ? button.dataset.fixMode : "";
    const isOndcRepo = repoId === "ONDC-Official/ondc-crypto-sdk-go";
    if (button) {
      if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent;
      button.disabled = true;
      button.classList.add("is-busy");
      button.setAttribute("aria-busy", "true");
      button.textContent = mode === "live" ? "Running live fix..." : (mode === "repair" ? "Running repair attempt..." : "Generating patch...");
    }
    const busyMessage = mode === "live"
      ? (isOndcRepo
          ? "Running sandboxed fix-and-retest loop on a temporary copy of ONDC-Official/ondc-crypto-sdk-go..."
          : "Running sandboxed fix-and-retest loop on a temporary copy of the legacy Go JWT fixture...")
      : (mode === "repair"
          ? "Running iterative Sarvam 105B sandbox repair for " + repoId + "..."
          : "Generating an honest migration patch for " + repoId + "...");
    updateStatusNode(status, { message: busyMessage, kind: "busy", busy: true });
    return fetchJson("/api/fix-loop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo_id: repoId }),
    })
      .then(function (payload) {
        if (result) renderFixLoopResult(payload, result);
        const proofBox = panel ? panel.querySelector(".detail-proof") : null;
        const proofToggle = panel ? panel.querySelector(".detail-inject-downgrade") : null;
        if (proofBox && payload.proof) {
          const proof = Object.assign({}, payload.proof, {
            replay: payload.proof.replay === true || payload.replay === true,
          });
          if (proofToggle) proofToggle.checked = proof.inject_downgrade === true;
          renderProofCard(proof, proofBox, { context: "drawer" });
        }
        const message = fixLoopSummaryMessage(payload, repoId);
        const kind = payload.kind === "generated_plan" ? "warn" : (payload.fixed ? "ok" : "warn");
        updateStatusNode(status, { message: message, kind: kind, busy: false });
        setRepoStatus(repoId, message, kind, false);
      })
      .catch(function (err) {
        const message = "Fix-and-retest failed for " + repoId + ": " + err.message;
        updateStatusNode(status, { message: message, kind: "error", busy: false });
        if (result) {
          clear(result);
          result.appendChild(errorBox(message));
        }
        setRepoStatus(repoId, message, "error", false);
      })
      .finally(function () {
        if (button) {
          button.disabled = false;
          button.classList.remove("is-busy");
          button.removeAttribute("aria-busy");
          button.textContent = button.dataset.idleLabel || "Run live fix";
        }
      });
  }

  function renderFixLoopSection(repo, report) {
    const section = el("div", "fix-loop-section");
    section.appendChild(el("h4", null, "Auto-fix and retest"));
    const isFixture = repo.id === "golang-jwt/jwt" || repo.id === "legacy-go-jwt-service";
    const isOndc = repo.id === "ONDC-Official/ondc-crypto-sdk-go";
    const desc = isFixture
      ? "Run the sandboxed fix-and-retest loop on a temporary copy of the legacy Go JWT fixture: diff, build and test proof, READY verdict."
      : isOndc
        ? "Run the sandboxed fix-and-retest loop on a temporary copy of the real ONDC Go crypto SDK: classical downgrade exploit before, ML-DSA-65 patch, build and test proof, READY verdict."
        : "Attempt an iterative Sarvam 105B sandbox repair on a temporary copy of this blocked repository. Retries on build or test failures and stays honest when offline compilation is unavailable.";
    section.appendChild(el("p", "muted", desc));
    const bar = el("div", "fix-loop-bar");
    const btn = el("button", "btn btn-primary fix-loop-btn", isFixture || isOndc ? "Run live fix" : "Attempt Sarvam 105B repair");
    btn.type = "button";
    btn.dataset.repoId = repo.id;
    btn.dataset.fixMode = isFixture || isOndc ? "live" : "repair";
    bar.appendChild(btn);
    section.appendChild(bar);
    const status = el("div", "repo-status detail-fix-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.hidden = true;
    section.appendChild(status);
    const result = el("div", "fix-loop-result detail-fix-result");
    section.appendChild(result);
    if (isFixture || isOndc) {
      const proofSection = el("div", "proof-section");
      proofSection.appendChild(el("h4", null, "Mathematical post-fix proof"));
      proofSection.appendChild(el("p", "muted", "Proves zero reachable weak crypto in the call graph, Quint downgrade-freedom under a quantum attacker, NIST FIPS 203 and 204 runtime checks, and an ML-DSA-65 signed certificate. Flip Inject Downgrade Attack to watch the proof catch a classical RSA downgrade."));
      const proofBar = el("div", "proof-bar");
      const proofBtn = el("button", "btn btn-secondary proof-run-btn", "Run post-fix proof");
      proofBtn.type = "button";
      proofBtn.dataset.repoId = repo.id;
      proofBar.appendChild(proofBtn);
      const toggleLabel = el("label", "proof-toggle");
      const toggleInput = el("input", "detail-inject-downgrade");
      toggleInput.type = "checkbox";
      toggleInput.dataset.repoId = repo.id;
      toggleInput.setAttribute("aria-label", "Inject Downgrade Attack");
      toggleLabel.appendChild(toggleInput);
      toggleLabel.appendChild(el("span", null, "Inject Downgrade Attack"));
      proofBar.appendChild(toggleLabel);
      proofSection.appendChild(proofBar);
      const proofStatus = el("div", "repo-status detail-proof-status");
      proofStatus.setAttribute("role", "status");
      proofStatus.setAttribute("aria-live", "polite");
      proofStatus.hidden = true;
      proofSection.appendChild(proofStatus);
      const proofBox = el("div", "proof-card-wrap detail-proof");
      proofBox.appendChild(el("p", "muted", "No post-fix proof yet. Run the live fix or Run post-fix proof to generate it."));
      proofSection.appendChild(proofBox);
      section.appendChild(proofSection);
    } else {
      const universalSection = el("div", "proof-section");
      universalSection.appendChild(el("h4", null, "Universal fix-and-prove validation"));
      universalSection.appendChild(el("p", "muted", "Builds a deterministic migration plan and validates it with plan coverage, Quint downgrade-freedom, Quint release policy, FIPS 203/204 runtime checks, and an ML-DSA-65 signed certificate."));
      const universalBar = el("div", "proof-bar");
      const universalBtn = el("button", "btn btn-secondary universal-prove-btn", "Fix & prove");
      universalBtn.type = "button";
      universalBtn.dataset.repoId = repo.id;
      universalBar.appendChild(universalBtn);
      universalSection.appendChild(universalBar);
      const universalStatus = el("div", "repo-status detail-universal-status");
      universalStatus.setAttribute("role", "status");
      universalStatus.setAttribute("aria-live", "polite");
      universalStatus.hidden = true;
      universalSection.appendChild(universalStatus);
      const universalBox = el("div", "proof-card-wrap detail-universal-proof");
      universalBox.appendChild(el("p", "muted", "No universal proof yet. Run Fix & prove to generate the migration plan and mathematical validation."));
      universalSection.appendChild(universalBox);
      section.appendChild(universalSection);
    }
    return section;
  }

  function runDrawerProof(repoId, injectOverride, button) {
    if (!repoId) return Promise.resolve();
    const panel = document.getElementById("repo-detail");
    const status = panel ? panel.querySelector(".detail-proof-status") : null;
    const container = panel ? panel.querySelector(".detail-proof") : null;
    const toggle = panel ? panel.querySelector(".detail-inject-downgrade") : null;
    const runBtn = panel ? panel.querySelector(".proof-run-btn") : null;
    const inject = typeof injectOverride === "boolean" ? injectOverride : !!(toggle && toggle.checked);
    if (toggle) toggle.disabled = true;
    if (runBtn) {
      if (!runBtn.dataset.idleLabel) runBtn.dataset.idleLabel = runBtn.textContent;
      runBtn.disabled = true;
      runBtn.classList.add("is-busy");
      runBtn.setAttribute("aria-busy", "true");
      runBtn.textContent = "Running proof...";
    }
    if (button) {
      if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent;
      button.disabled = true;
      button.classList.add("is-busy");
      button.setAttribute("aria-busy", "true");
      button.textContent = "Running proof...";
    }
    updateStatusNode(status, {
      message: inject
        ? "Injecting a reachable classical RSA downgrade path into the sandbox and running the post-fix proof for " + repoId + "..."
        : "Running the post-fix proof for " + repoId + "...",
      kind: "busy",
      busy: true,
    });
    return fetchJson("/api/fix-loop/proof", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo_id: repoId, inject_downgrade: inject }),
    })
      .then(function (payload) {
        if (toggle) toggle.checked = payload.inject_downgrade === true;
        if (container) renderProofCard(payload, container, { context: "drawer" });
        const message = proofSummaryMessage(payload);
        const kind = payload.passed ? "ok" : "warn";
        updateStatusNode(status, { message: message, kind: kind, busy: false });
        setRepoStatus(repoId, message, kind, false);
      })
      .catch(function (err) {
        const message = "Post-fix proof failed for " + repoId + ": " + err.message;
        updateStatusNode(status, { message: message, kind: "error", busy: false });
        if (container) {
          clear(container);
          container.appendChild(errorBox(message));
        }
        setRepoStatus(repoId, message, "error", false);
      })
      .finally(function () {
        if (toggle) toggle.disabled = false;
        if (runBtn) {
          runBtn.disabled = false;
          runBtn.classList.remove("is-busy");
          runBtn.removeAttribute("aria-busy");
          runBtn.textContent = runBtn.dataset.idleLabel || "Run post-fix proof";
        }
        if (button) {
          button.disabled = false;
          button.classList.remove("is-busy");
          button.removeAttribute("aria-busy");
          button.textContent = button.dataset.idleLabel || "Run post-fix proof";
        }
      });
  }

  // ------------------------------------------------------------------
  // Policy Lab
  // ------------------------------------------------------------------

  let sabotageInfo = null;
  let sabotageBusy = false;
  let sabotageToggles = new Map();
  let sabotageLoadPromise = null;

  function isQuintAvailable() {
    return !!(sabotageInfo && sabotageInfo.available !== false && sabotageInfo.quint && sabotageInfo.quint.available === true);
  }

  function setToggleBadge(name, state) {
    const entry = sabotageToggles.get(name);
    if (!entry) return;
    const kind = state === "caught" ? "caught" : state === "missed" ? "missed" : "idle";
    entry.badgeEl.textContent = state;
    entry.badgeEl.className = "badge badge-" + kind + " state-badge";
    entry.cardEl.classList.toggle("is-caught", state === "caught");
    entry.cardEl.classList.toggle("is-missed", state === "missed");
  }

  function setSabotageControlsDisabled(disabled) {
    for (const entry of sabotageToggles.values()) {
      entry.input.disabled = disabled || !isQuintAvailable();
    }
    const restore = document.getElementById("sabotage-restore");
    if (restore) restore.disabled = disabled || !isQuintAvailable();
  }

  function anyToggleOn() {
    for (const entry of sabotageToggles.values()) {
      if (entry.input.checked) return true;
    }
    return false;
  }

  function stateCard(title, state) {
    const card = el("div", "state-card");
    card.appendChild(el("h4", null, title));
    if (!state || typeof state !== "object") {
      card.appendChild(el("p", "muted", "No state."));
      return card;
    }
    const dl = el("dl", "kv kv-compact");
    const keys = Object.keys(state).sort();
    for (const key of keys) {
      dl.appendChild(el("dt", "mono", key));
      const val = state[key];
      const dd = el("dd", "mono", val === null || val === undefined ? "-" : String(val));
      if (val === true) dd.classList.add("state-true");
      if (val === false) dd.classList.add("state-false");
      dl.appendChild(dd);
    }
    card.appendChild(dl);
    return card;
  }

  function stateSummary(state) {
    if (!state || typeof state !== "object") return "-";
    const keys = Object.keys(state).sort();
    return keys.map(function (key) { return key + "=" + String(state[key]); }).join(", ");
  }

  function rawOutput(text) {
    const details = el("details", "raw-output");
    details.appendChild(el("summary", null, "Quint output"));
    details.appendChild(el("pre", "mono", text));
    return details;
  }

  function renderSabotageResult(payload) {
    const container = document.getElementById("sabotage-result");
    if (!container) return;
    clear(container);
    if (!payload) {
      container.appendChild(errorBox("No result returned from the policy lab."));
      return;
    }

    const isNone = payload.mutation === "none" || payload.policy_intact === true;
    if (isNone) {
      const panel = el("div", "result-panel result-panel--intact");
      const head = el("div", "result-head");
      head.appendChild(badge("Policy intact", "ready"));
      head.appendChild(el("h3", "result-title", "Policy intact: no violation found"));
      panel.appendChild(head);
      const meta = el("div", "result-meta");
      meta.appendChild(el("span", "meta-pill", "Quint " + (payload.quint_version || "-")));
      meta.appendChild(el("span", "meta-pill", fmtDuration(payload.duration_ms)));
      if (payload.samples !== undefined && payload.samples !== null) {
        meta.appendChild(el("span", "meta-pill", fmtNum(payload.samples) + " samples"));
      }
      panel.appendChild(meta);
      const invariants = Array.isArray(payload.invariants) ? payload.invariants : [];
      if (invariants.length) {
        panel.appendChild(el("h4", null, "Invariants checked"));
        const list = el("ul", "invariant-list");
        for (const inv of invariants) list.appendChild(el("li", "mono", inv));
        panel.appendChild(list);
      }
      if (payload.output) panel.appendChild(rawOutput(payload.output));
      container.appendChild(panel);
      return;
    }

    if (payload.caught) {
      const panel = el("div", "result-panel result-panel--caught");
      const head = el("div", "result-head");
      head.appendChild(badge("Exploit caught by Quint", "blocked"));
      head.appendChild(el("h3", "result-title", payload.title || "Exploit caught by Quint"));
      panel.appendChild(head);
      if (payload.description) panel.appendChild(el("p", "muted", payload.description));
      const meta = el("div", "result-meta");
      meta.appendChild(el("span", "meta-pill", "property: " + (payload.property || "-")));
      meta.appendChild(el("span", "meta-pill", "Quint " + (payload.quint_version || "-")));
      meta.appendChild(el("span", "meta-pill", fmtDuration(payload.duration_ms)));
      panel.appendChild(meta);

      const ce = payload.counterexample || {};
      const compare = el("div", "state-compare");
      compare.appendChild(stateCard("State before", ce.state));
      const arrow = el("div", "event-arrow");
      arrow.appendChild(el("span", "event-label", "event"));
      arrow.appendChild(el("span", "event-name mono", ce.event || payload.event || "-"));
      arrow.appendChild(el("span", "event-glyph", "\u2192"));
      compare.appendChild(arrow);
      compare.appendChild(stateCard("State after", ce.next_state));
      panel.appendChild(compare);

      const violations = Array.isArray(ce.violations) ? ce.violations : [];
      panel.appendChild(el("h4", null, "Violations"));
      if (violations.length) {
        const list = el("ul", "violation-list");
        for (const v of violations) list.appendChild(el("li", null, v));
        panel.appendChild(list);
      } else {
        panel.appendChild(el("p", "muted", "No violation details."));
      }

      const trace = Array.isArray(payload.trace) ? payload.trace : [];
      if (trace.length) {
        panel.appendChild(el("h4", null, "Trace"));
        const list = el("ol", "trace-list");
        for (const step of trace) {
          const item = el("li", "trace-step");
          item.appendChild(el("span", "trace-index mono", "#" + (step.index === undefined || step.index === null ? "-" : step.index)));
          item.appendChild(el("span", "trace-state mono", stateSummary(step.state)));
          list.appendChild(item);
        }
        panel.appendChild(list);
      }
      if (payload.output) panel.appendChild(rawOutput(payload.output));
      container.appendChild(panel);
      return;
    }

    const missed = !!(payload.mutation && payload.mutation !== "none");
    const panel = el("div", "result-panel result-panel--intact");
    const head = el("div", "result-head");
    head.appendChild(badge(missed ? "Mutation missed" : "Policy intact", missed ? "unknown" : "ready"));
    head.appendChild(el("h3", "result-title", missed ? "Quint did not catch this mutation" : "Policy intact"));
    panel.appendChild(head);
    panel.appendChild(el("p", "muted", missed
      ? "No counterexample was produced for \"" + (payload.title || payload.mutation) + "\"."
      : "No violation found for \"" + (payload.title || payload.mutation || "mutation") + "\"."));
    const meta = el("div", "result-meta");
    meta.appendChild(el("span", "meta-pill", "property: " + (payload.property || "-")));
    meta.appendChild(el("span", "meta-pill", "Quint " + (payload.quint_version || "-")));
    meta.appendChild(el("span", "meta-pill", fmtDuration(payload.duration_ms)));
    panel.appendChild(meta);
    if (payload.output) panel.appendChild(rawOutput(payload.output));
    container.appendChild(panel);
  }

  function runSabotageMutation(name) {
    if (sabotageBusy) return;
    const entry = sabotageToggles.get(name);
    const mutation = entry ? entry.mutation : { name: name, title: name };
    sabotageBusy = true;
    setSabotageControlsDisabled(true);
    const status = document.getElementById("sabotage-status");
    const result = document.getElementById("sabotage-result");
    setStatus(status, "Running Quint on \"" + (mutation.title || name) + "\"...", "busy");
    if (result) result.setAttribute("aria-busy", "true");
    fetchJson("/api/demo/sabotage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mutation: name }),
    })
      .then(function (payload) {
        if (payload && payload.error) {
          if (entry) {
            entry.input.checked = false;
            entry.cardEl.classList.remove("is-on");
            setToggleBadge(name, "idle");
          }
          setStatus(status, "Policy lab replay unavailable: " + (payload.detail || payload.error), "warn");
          return;
        }
        renderSabotageResult(payload);
        if (payload && payload.caught) {
          setToggleBadge(name, "caught");
          setStatus(
            status,
            (payload.replay ? "Recorded Quint replay: " : "Exploit caught by Quint: ") + (payload.property || mutation.property || name) + " violated in " + fmtDuration(payload.duration_ms) + ".",
            "ok"
          );
        } else {
          setToggleBadge(name, "missed");
          setStatus(
            status,
            (payload && payload.replay ? "Recorded Quint replay: no violation for \"" : "Quint found no violation for \"") + (mutation.title || name) + "\" (missed) in " + fmtDuration(payload && payload.duration_ms) + ".",
            "warn"
          );
        }
      })
      .catch(function (err) {
        if (entry) {
          entry.input.checked = false;
          entry.cardEl.classList.remove("is-on");
          setToggleBadge(name, "idle");
        }
        setStatus(status, "Policy lab error: " + err.message, "error");
      })
      .finally(function () {
        sabotageBusy = false;
        setSabotageControlsDisabled(false);
        if (result) result.removeAttribute("aria-busy");
      });
  }

  function runSabotageNone() {
    if (sabotageBusy) return;
    sabotageBusy = true;
    setSabotageControlsDisabled(true);
    const status = document.getElementById("sabotage-status");
    const result = document.getElementById("sabotage-result");
    setStatus(status, "Restoring intact policy and running Quint...", "busy");
    if (result) result.setAttribute("aria-busy", "true");
    fetchJson("/api/demo/sabotage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mutation: "none" }),
    })
      .then(function (payload) {
        if (payload && payload.error) {
          setStatus(status, "Policy lab replay unavailable: " + (payload.detail || payload.error), "warn");
          return;
        }
        renderSabotageResult(payload);
        setStatus(
          status,
          (payload && payload.replay ? "Recorded Quint replay: policy intact" : "Policy intact") + ": no violation found (" + fmtNum(payload && payload.samples) + " samples, " + fmtDuration(payload && payload.duration_ms) + ").",
          "ok"
        );
      })
      .catch(function (err) {
        setStatus(status, "Policy lab error: " + err.message, "error");
      })
      .finally(function () {
        sabotageBusy = false;
        setSabotageControlsDisabled(false);
        if (result) result.removeAttribute("aria-busy");
      });
  }

  function restoreSabotage() {
    if (sabotageBusy || !isQuintAvailable()) return;
    for (const entry of sabotageToggles.values()) {
      entry.input.checked = false;
      entry.cardEl.classList.remove("is-on");
      setToggleBadge(entry.mutation.name, "idle");
    }
    runSabotageNone();
  }

  function onSabotageToggle(name, checked) {
    const entry = sabotageToggles.get(name);
    if (!entry) return;
    if (sabotageBusy) {
      entry.input.checked = !checked;
      return;
    }
    if (checked) {
      entry.cardEl.classList.add("is-on");
      runSabotageMutation(name);
    } else {
      entry.cardEl.classList.remove("is-on");
      setToggleBadge(name, "idle");
      if (!anyToggleOn()) {
        runSabotageNone();
      }
    }
  }

  function renderSabotageInfo(payload) {
    const toggles = document.getElementById("sabotage-toggles");
    const result = document.getElementById("sabotage-result");
    const restore = document.getElementById("sabotage-restore");
    const quintBadge = document.getElementById("sabotage-quint-badge");
    const status = document.getElementById("sabotage-status");
    if (!toggles || !result) return;
    clear(toggles);
    clear(result);
    sabotageToggles = new Map();

    const quint = (payload && payload.quint) || {};
    const available = !!(payload && payload.available !== false && quint.available === true);
    if (quintBadge) {
      quintBadge.textContent = quint.version ? "Quint " + quint.version : (available ? "Quint ready" : "Quint unavailable");
    }
    if (restore) restore.disabled = !available;

    if (!available) {
      const detail = quint.detail || (payload && payload.detail) || "";
      setStatus(status, "Quint is unavailable on this machine." + (detail ? " " + detail : "") + " Policy lab is disabled.", "warn");
    } else {
      setStatus(status, "Ready. Flip a mutation on to run Quint.", "");
      result.appendChild(el("p", "muted", "Flip a mutation on to watch Quint produce a counterexample. Restore the intact policy to confirm no violation."));
    }

    const mutations = payload && Array.isArray(payload.mutations) ? payload.mutations : [];
    if (mutations.length === 0) {
      toggles.appendChild(el("p", "muted", "No policy mutations are configured."));
      return;
    }

    for (const mutation of mutations) {
      if (!mutation || !mutation.name) continue;
      const card = el("div", "toggle-card");
      card.dataset.mutation = mutation.name;

      const head = el("label", "toggle-head");
      const input = el("input", "toggle-input");
      input.type = "checkbox";
      input.id = "sabotage-toggle-" + mutation.name;
      input.dataset.mutation = mutation.name;
      input.setAttribute("role", "switch");
      input.disabled = !available;
      head.appendChild(input);
      head.appendChild(el("span", "toggle-title", mutation.title || mutation.name));
      card.appendChild(head);

      const desc = el("p", "toggle-desc", mutation.description || "");
      desc.id = "sabotage-desc-" + mutation.name;
      input.setAttribute("aria-describedby", desc.id);
      card.appendChild(desc);

      const meta = el("div", "toggle-meta");
      meta.appendChild(el("span", "mono toggle-property", "property: " + (mutation.property || "-")));
      const stateBadge = badge("idle", "idle");
      stateBadge.classList.add("state-badge");
      meta.appendChild(stateBadge);
      card.appendChild(meta);

      toggles.appendChild(card);
      sabotageToggles.set(mutation.name, { input: input, badgeEl: stateBadge, cardEl: card, mutation: mutation });
      input.addEventListener("change", function () {
        onSabotageToggle(mutation.name, input.checked);
      });
    }
  }

  function loadSabotageInfo() {
    if (sabotageLoadPromise) return sabotageLoadPromise;
    const status = document.getElementById("sabotage-status");
    const toggles = document.getElementById("sabotage-toggles");
    const result = document.getElementById("sabotage-result");
    const restore = document.getElementById("sabotage-restore");
    const quintBadge = document.getElementById("sabotage-quint-badge");
    setStatus(status, "Loading Quint policy mutations...", "busy");
    sabotageLoadPromise = fetchJson("/api/demo/sabotage")
      .then(function (payload) {
        sabotageInfo = payload;
        renderSabotageInfo(payload);
      })
      .catch(function (err) {
        sabotageInfo = null;
        sabotageToggles = new Map();
        if (toggles) {
          clear(toggles);
          toggles.appendChild(el("p", "muted", "Policy lab is unavailable."));
        }
        if (result) clear(result);
        if (quintBadge) quintBadge.textContent = "Quint unavailable";
        if (restore) restore.disabled = true;
        setStatus(status, "Policy lab failed to load: " + err.message, "error");
      })
      .finally(function () {
        sabotageLoadPromise = null;
      });
    return sabotageLoadPromise;
  }

  // ------------------------------------------------------------------
  // Controls and boot
  // ------------------------------------------------------------------

  function wireTablistKeydown(tablist, getTabs, activate) {
    if (!tablist) return;
    tablist.addEventListener("keydown", function (event) {
      const tabs = getTabs();
      const idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      let next = -1;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (idx + 1) % tabs.length;
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (idx - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      if (next !== -1) {
        event.preventDefault();
        tabs[next].focus();
        activate(tabs[next]);
      }
    });
  }

  const VIEW_NAMES = ["scan", "leaderboard", "labs", "copilot", "evidence"];
  let activeViewName = "scan";
  const viewReadyCallbacks = {};

  // Render a hidden view only when it is first shown. Data can still be
  // fetched eagerly; this keeps the initial DOM small and the first paint fast.
  function whenVisible(view, fn) {
    if (typeof fn !== "function") return;
    if (view === activeViewName) {
      fn();
      return;
    }
    if (!viewReadyCallbacks[view]) viewReadyCallbacks[view] = [];
    viewReadyCallbacks[view].push(fn);
  }

  function flushVisible(view) {
    const list = viewReadyCallbacks[view];
    if (!list) return;
    viewReadyCallbacks[view] = null;
    for (let i = 0; i < list.length; i++) {
      try {
        list[i]();
      } catch (err) {
        /* keep the other views working */
      }
    }
  }

  window.QuanWayWhenVisible = whenVisible;

  function viewForHash(hash) {
    const id = (hash || "").replace(/^#/, "");
    if (!id) return null;
    if (VIEW_NAMES.indexOf(id) !== -1) return id;
    const section = document.getElementById(id);
    return section ? section.getAttribute("data-view") : null;
  }

  function activateView(view, options) {
    const opts = options || {};
    activeViewName = view;
    const tabs = document.querySelectorAll(".topnav-tab[data-view]");
    for (const tab of tabs) {
      const active = tab.getAttribute("data-view") === view;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
    }
    const sections = document.querySelectorAll("main [data-view]");
    for (const section of sections) {
      section.hidden = section.getAttribute("data-view") !== view;
    }
    flushVisible(view);
    if (opts.scroll) {
      const target = opts.target ? document.getElementById(opts.target) : null;
      const first = target || document.querySelector('main [data-view="' + view + '"]');
      if (first && typeof first.scrollIntoView === "function") {
        first.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  }

  function initViewTabs() {
    const tabs = Array.from(document.querySelectorAll(".topnav-tab[data-view]"));
    if (!tabs.length) return;
    for (const tab of tabs) {
      tab.addEventListener("click", function () {
        const view = tab.getAttribute("data-view");
        activateView(view, { scroll: true, target: tab.getAttribute("aria-controls") });
        if (window.history && typeof window.history.replaceState === "function") {
          window.history.replaceState(null, "", "#" + view);
        }
      });
    }
    for (let i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener("keydown", function (event) {
        let next = -1;
        if (event.key === "ArrowRight") next = (i + 1) % tabs.length;
        else if (event.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        if (next >= 0) {
          event.preventDefault();
          tabs[next].focus();
          tabs[next].click();
        }
      });
    }
    const hashView = viewForHash(window.location.hash);
    activateView(hashView || "scan", { scroll: false });
    window.addEventListener("hashchange", function () {
      const view = viewForHash(window.location.hash);
      if (!view) return;
      const id = window.location.hash.replace(/^#/, "");
      const target = document.getElementById(id) ? id : null;
      activateView(view, { scroll: true, target: target });
    });
  }

  window.QuanWayActivateView = function (view, options) {
    if (VIEW_NAMES.indexOf(view) === -1) return;
    activateView(view, options);
  };

  const SECTION_VIEW_MAP = {
    "live-scan": "scan",
    "repositories": "scan",
    "repo-detail": "scan",
    "main": "scan",
    "leaderboard": "leaderboard",
    "hndl": "leaderboard",
    "pq-lab": "labs",
    "policy-lab": "labs",
    "copilot": "copilot",
    "watcher": "copilot",
    "intelligence": "copilot",
    "cost-compare": "copilot",
    "cbom": "copilot",
    "redteam": "copilot",
    "agent-trace": "evidence",
    "patches": "evidence",
    "github-action": "evidence",
    "evidence": "evidence",
    "limits": "evidence",
  };

  function replaceHash(hash) {
    if (window.history && typeof window.history.replaceState === "function") {
      window.history.replaceState(null, "", hash);
    }
  }

  window.QuanWayOpenRepo = function (repoId) {
    if (typeof repoId !== "string" || !repoId.trim()) return Promise.resolve(null);
    const id = repoId.trim();
    activateView("scan", { scroll: true, target: "repositories" });
    return selectRepo(id);
  };

  window.QuanWayRunAudit = function (repoId) {
    if (typeof repoId !== "string" || !repoId.trim()) return null;
    const id = repoId.trim();
    activateView("scan", { scroll: true, target: "repositories" });
    runAudit(id);
    return null;
  };

  window.QuanWayLiveScan = function (url) {
    if (typeof url !== "string" || !url.trim()) return;
    const target = url.trim();
    activateView("scan", { scroll: true, target: "live-scan" });
    const input = document.getElementById("live-scan-url");
    if (input) input.value = target;
    startLiveScan(target).catch(function () {});
  };

  window.QuanWayOpenSection = function (elementId) {
    if (typeof elementId !== "string" || !elementId.trim()) return;
    const id = elementId.trim();
    const node = document.getElementById(id);
    let view = node ? node.getAttribute("data-view") : null;
    if (!view) view = SECTION_VIEW_MAP[id] || null;
    if (!view || VIEW_NAMES.indexOf(view) === -1) return;
    let targetId = id;
    if (node && node.hidden) {
      const section = node.closest ? node.closest("[data-view]") : null;
      if (section && section.id) targetId = section.id;
    }
    activateView(view, { scroll: true, target: targetId });
    replaceHash("#" + id);
  };

  window.QuanWaySabotage = function (mutation) {
    const name = typeof mutation === "string" ? mutation.trim() : "";
    if (!name) return Promise.resolve(false);
    activateView("labs", { scroll: true, target: "policy-lab" });
    replaceHash("#policy-lab");
    const apply = function () {
      if (!isQuintAvailable()) return false;
      if (name === "none" || name === "restore") {
        if (sabotageBusy) return false;
        restoreSabotage();
        return true;
      }
      const entry = sabotageToggles.get(name);
      if (!entry || sabotageBusy) return false;
      entry.input.checked = true;
      entry.cardEl.classList.add("is-on");
      runSabotageMutation(name);
      return true;
    };
    if (!sabotageInfo || sabotageToggles.size === 0) {
      return loadSabotageInfo().then(apply);
    }
    return Promise.resolve(apply());
  };

  function initControls() {
    const form = document.getElementById("live-scan-form");
    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        const input = document.getElementById("live-scan-url");
        startLiveScan(input ? input.value : "");
      });
    }

    const liveScanResult = document.getElementById("live-scan-result");
    if (liveScanResult) {
      liveScanResult.addEventListener("click", function (event) {
        const target = event.target;
        if (!target || !target.classList) return;
        const proveBtn = target.closest(".live-scan-prove-btn");
        if (proveBtn) {
          if (proveBtn.disabled) return;
          runUniversalProof({
            url: proveBtn.dataset.url || "",
            button: proveBtn,
            container: document.getElementById("live-scan-proof"),
            status: document.getElementById("live-scan-status"),
          });
        }
      });
    }

    const chips = document.querySelectorAll(".chip[data-url]");
    for (const chip of chips) {
      chip.addEventListener("click", function () {
        const input = document.getElementById("live-scan-url");
        const url = chip.getAttribute("data-url") || "";
        if (input) input.value = url;
        startLiveScan(url);
      });
    }

    const sigTab = document.getElementById("pq-tab-signatures");
    const kemTab = document.getElementById("pq-tab-kem");
    if (sigTab) sigTab.addEventListener("click", function () { setPqTab("signatures"); });
    if (kemTab) kemTab.addEventListener("click", function () { setPqTab("kem"); });
    wireTablistKeydown(
      document.querySelector("#pq-lab .tab-row"),
      function () { return [sigTab, kemTab].filter(Boolean); },
      function (tab) { setPqTab(tab === kemTab ? "kem" : "signatures"); }
    );

    const rerun = document.getElementById("pq-rerun");
    if (rerun) rerun.addEventListener("click", function () { runPqBenchmark(); });

    const fixRun = document.getElementById("fix-loop-run");
    if (fixRun) fixRun.addEventListener("click", function () { runFixLoop(); });

    const proofRun = document.getElementById("proof-run");
    if (proofRun) {
      proofRun.addEventListener("click", function () {
        const toggle = document.getElementById("fix-loop-inject-downgrade");
        runProof({ target: proofLastTarget, inject: !!(toggle && toggle.checked) });
      });
    }
    const proofToggle = document.getElementById("fix-loop-inject-downgrade");
    if (proofToggle) {
      proofToggle.addEventListener("change", function () {
        runProof({ target: proofLastTarget, inject: proofToggle.checked });
      });
    }
    const proofBox = document.getElementById("fix-loop-proof");
    if (proofBox) {
      proofBox.addEventListener("click", function (event) {
        const btn = event.target && typeof event.target.closest === "function" ? event.target.closest(".proof-download-btn") : null;
        if (btn) downloadProofBundle(btn);
      });
    }

    const diffTabs = document.getElementById("pq-diff-tabs");
    wireTablistKeydown(
      diffTabs,
      function () { return Array.from(diffTabs.querySelectorAll(".tab")); },
      function (tab) { if (tab.dataset.migrationId) selectMigration(tab.dataset.migrationId); }
    );

    const restore = document.getElementById("sabotage-restore");
    if (restore) restore.addEventListener("click", function () { restoreSabotage(); });

    window.addEventListener("hashchange", function () {
      const match = window.location.hash.match(/^#repo=(.+)$/);
      if (!match) {
        const drawer = document.getElementById("repo-drawer");
        if (drawer && !drawer.hidden) closeRepoDrawer();
        return;
      }
      const id = decodeURIComponent(match[1]);
      if (id !== selectedRepoId) selectRepo(id);
    });
  }

  // ------------------------------------------------------------------
  // Hero stat cards (real data, static fallback in index.html)
  // ------------------------------------------------------------------

  const heroStats = { repos: null, migrations: null, formal: null, trace: null };

  function updateHeroStats(patch) {
    if (patch && typeof patch === "object") {
      for (const key of Object.keys(patch)) {
        if (patch[key] !== undefined) heroStats[key] = patch[key];
      }
    }
    const reposEl = document.getElementById("hero-stat-repos");
    if (reposEl && typeof heroStats.repos === "number") {
      reposEl.textContent = String(heroStats.repos);
    }
    const migEl = document.getElementById("hero-stat-migrations");
    if (migEl && typeof heroStats.migrations === "number") {
      migEl.textContent = heroStats.migrations + " / " + heroStats.migrations;
    }
    const quintEl = document.getElementById("hero-stat-quint");
    if (quintEl && heroStats.formal && typeof heroStats.formal.states_checked === "number") {
      quintEl.textContent = heroStats.formal.states_checked.toLocaleString("en-US");
    }
    const cacheEl = document.getElementById("hero-stat-cache");
    const cacheSubEl = document.getElementById("hero-stat-cache-sub");
    if (cacheEl && heroStats.trace && heroStats.trace.totals) {
      const totals = heroStats.trace.totals;
      const input = Number(totals.input_tokens) || 0;
      const cached = Number(totals.cached_input_tokens) || 0;
      const total = Number(totals.total_tokens) || 0;
      if (input > 0) {
        cacheEl.textContent = ((cached / input) * 100).toFixed(1) + "%";
      }
      if (cacheSubEl && total > 0) {
        cacheSubEl.textContent = (total / 1e6).toFixed(1) + "M session tokens";
      }
    }
  }

  function loadHeroCacheStat() {
    return fetchJson("/api/agent-trace/summary")
      .then(function (payload) { updateHeroStats({ trace: payload }); })
      .catch(function () { /* keep the static fallback */ });
  }

  function loadEvidenceDetails(fallback) {
    // The overview carries flat summaries; fetch the full payloads so the
    // Evidence tab shows migration artifacts and receipt rows on live and static.
    const migrationsPromise = fetchJson("/api/migrations").catch(function () {
      return fallback && fallback.migrations;
    });
    const receiptsPromise = fetchJson("/api/receipts").catch(function () {
      return fallback && fallback.receipts;
    });
    return Promise.all([migrationsPromise, receiptsPromise]).then(function (results) {
      renderMigrations(results[0]);
      renderReceipts(results[1]);
    });
  }

  function loadOverview() {
    return fetch("/api/overview")
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (data) {
        const repos = data.repos || [];
        const scanned = repos.filter(function (r) { return r.has_report; }).length;
        updateHeroStats({ repos: repos.length, formal: data.formal });
        document.getElementById("overview-note").textContent =
          repos.length + " allowlisted repositories, " + scanned +
          " with local audit reports. Sorted BLOCKED first, then by score (sort key only).";
        const container = document.getElementById("repo-cards");
        if (!container || container.dataset.overviewSig !== overviewSignature(repos)) {
          renderRepoCards(repos);
        }
        whenVisible("evidence", function () {
          renderCatalog(data.catalog || []);
          renderFormal(data.formal);
          renderWorkflow(data.workflow);
          renderMigrations(data.migrations);
          renderReceipts(data.receipts);
          renderLimits(data.limits || []);
          loadEvidenceDetails(data);
        });
        if (selectedRepoId) {
          const cards = document.querySelectorAll(".repo-card");
          for (const card of cards) {
            card.classList.toggle("selected", card.dataset.repoId === selectedRepoId);
          }
        }
        return data;
      });
  }

  function boot() {
    initViewTabs();
    initControls();
    wireRepoCards();
    wireRepoBrowser();
    loadOverview()
      .then(function () {
        const match = window.location.hash.match(/^#repo=(.+)$/);
        if (match) {
          selectRepo(decodeURIComponent(match[1]));
        }
      })
      .catch(function (err) {
        document.getElementById("overview-note").textContent = "Failed to load overview: " + err.message;
      });
    whenVisible("labs", function () {
      loadPqDemo();
      loadMigrationDiffs();
      loadFixLoop();
      loadSabotageInfo();
    });
    loadHeroCacheStat();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
