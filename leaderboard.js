"use strict";

(function () {
  const FILTERS = [
    { id: "all", label: "All" },
    { id: "ready", label: "READY" },
    { id: "blocked", label: "BLOCKED" },
    { id: "india_stack", label: "India Stack" },
    { id: "public_oss", label: "Public OSS" },
  ];

  let leaderboard = null;
  let scorecards = null;
  let scorecardByRepo = new Map();
  let activeFilter = "all";

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function badge(text, kind) {
    return el("span", "badge badge-" + (kind || "muted"), text);
  }

  function fmtNum(value) {
    if (typeof value !== "number" || !isFinite(value)) return "-";
    return value.toLocaleString("en-IN");
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function decisionKind(decision) {
    if (decision === "READY") return "ready";
    if (decision === "BLOCKED") return "blocked";
    if (decision === "NOT_SCANNED") return "not-scanned";
    return "unknown";
  }

  function categoryLabel(category) {
    if (category === "india_stack") return "India Stack";
    if (category === "public_oss") return "Public OSS";
    return category ? String(category) : "unknown";
  }

  function categoryKind(category) {
    if (category === "india_stack") return "info";
    return "muted";
  }

  function statBox(label, value, extraClass) {
    const box = el("div", "stat-box" + (extraClass ? " " + extraClass : ""));
    box.appendChild(el("div", "label", label));
    box.appendChild(el("div", "value", value === undefined || value === null || value === "" ? "-" : String(value)));
    return box;
  }

  function errorBox(message) {
    return el("div", "error-box", message);
  }

  function setStatus(node, message, kind) {
    if (!node) return;
    node.textContent = message || "";
    const extras = [];
    if (node.classList) {
      for (const cls of Array.from(node.classList)) {
        if (cls !== "status-line" && cls.indexOf("is-") !== 0) extras.push(cls);
      }
    }
    node.className = "status-line" + (extras.length ? " " + extras.join(" ") : "") + (kind ? " is-" + kind : "");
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

  function legacyCopy(text) {
    const previous = document.activeElement;
    let area = null;
    try {
      area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.setAttribute("aria-hidden", "true");
      area.className = "sr-only";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      return !!ok;
    } catch (err) {
      return false;
    } finally {
      if (area && area.parentNode) area.parentNode.removeChild(area);
      if (previous && typeof previous.focus === "function") previous.focus();
    }
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).then(
        function () {
          return true;
        },
        function () {
          return legacyCopy(text);
        }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function safeRelativeUrl(url, fallback) {
    if (
      typeof url === "string" &&
      url &&
      !/^[a-z][a-z0-9+.-]*:/i.test(url) &&
      url.indexOf("//") !== 0 &&
      url.charAt(0) !== "/"
    ) {
      return url;
    }
    return fallback;
  }

  function shareUrlFor(id) {
    return window.location.origin + "/scorecards/" + encodeURIComponent(id) + ".svg";
  }

  function scorecardIdForEntry(entry) {
    const card = scorecardByRepo.get(entry.id);
    if (card && card.id) return card.id;
    const url = typeof entry.scorecard_url === "string" ? entry.scorecard_url : "";
    const match = /^scorecards\/(.+)\.svg(?:\?.*)?$/.exec(url);
    if (match && match[1]) return match[1];
    return String(entry.id || "repo").replace(/[^A-Za-z0-9._-]/g, "-");
  }

  function scorecardMetaForEntry(entry) {
    const card = scorecardByRepo.get(entry.id) || null;
    const id = scorecardIdForEntry(entry);
    const svgUrl = safeRelativeUrl(
      card && card.svg_url,
      safeRelativeUrl(entry.scorecard_url, "scorecards/" + id + ".svg")
    );
    const downloadUrl = safeRelativeUrl(card && card.download_url, svgUrl + "?download=1");
    const title = (card && card.title) || entry.name || entry.id || "Repository";
    const decision = (card && card.decision) || entry.decision || "UNKNOWN";
    const score =
      card && card.score !== undefined && card.score !== null ? card.score : entry.score;
    const blockers = typeof entry.blockers_count === "number" ? entry.blockers_count : 0;
    const scoreText = score === null || score === undefined ? "-" : String(score);
    const shareText =
      (card && card.share_text) ||
      title +
        " is " +
        decision +
        " for post-quantum release readiness (score " +
        scoreText +
        ", " +
        blockers +
        (blockers === 1 ? " blocker" : " blockers") +
        "). Scanned with Quan Way.";
    return {
      id: id,
      svgUrl: svgUrl,
      downloadUrl: downloadUrl,
      title: title,
      decision: decision,
      score: score,
      shareText: shareText,
    };
  }

  function leaderboardCardMeta() {
    const lb = scorecards && scorecards.leaderboard ? scorecards.leaderboard : {};
    const id = lb.id || "leaderboard";
    const svgUrl = safeRelativeUrl(lb.svg_url, "scorecards/leaderboard.svg");
    const downloadUrl = safeRelativeUrl(lb.download_url, svgUrl + "?download=1");
    const title = lb.title || "India Stack Quantum Readiness Leaderboard";
    const shareText = lb.share_text || title + ". Scanned with Quan Way.";
    return {
      id: id,
      svgUrl: svgUrl,
      downloadUrl: downloadUrl,
      title: title,
      shareText: shareText,
    };
  }

  function ensurePreviewBody(dialog) {
    let body = document.getElementById("scorecard-preview-body");
    if (!body && dialog) {
      body = el("div", "scorecard-preview-body");
      body.id = "scorecard-preview-body";
      dialog.appendChild(body);
    }
    return body;
  }

  function ensurePreviewContent(body) {
    let content = body.querySelector(".scorecard-preview-content");
    if (!content) {
      content = el("div", "scorecard-preview-content");
      body.appendChild(content);
    }
    return content;
  }

  function openDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
      return;
    }
    dialog.hidden = false;
    dialog.setAttribute("open", "");
    const closeBtn = document.getElementById("scorecard-preview-close");
    if (closeBtn) closeBtn.focus();
  }

  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === "function") {
      if (dialog.open) dialog.close();
      return;
    }
    dialog.hidden = true;
    dialog.removeAttribute("open");
  }

  function openPreview(meta, altText) {
    const dialog = document.getElementById("scorecard-preview");
    if (!dialog) return;
    const body = ensurePreviewBody(dialog);
    if (!body) return;
    const content = ensurePreviewContent(body);
    clear(content);

    content.appendChild(el("h3", "scorecard-preview-title", meta.title));

    const img = el("img", "scorecard-image");
    img.src = meta.svgUrl;
    img.alt = altText;
    img.width = 1200;
    img.height = 630;
    img.decoding = "async";
    content.appendChild(img);

    const shareUrl = shareUrlFor(meta.id);
    const actions = el("div", "scorecard-actions");

    const download = el("a", "btn btn-secondary btn-sm scorecard-download", "Download SVG");
    download.href = meta.downloadUrl;
    download.setAttribute("download", meta.id + ".svg");
    download.setAttribute("aria-label", "Download scorecard SVG for " + meta.title);
    actions.appendChild(download);

    const copyBtn = el("button", "btn btn-secondary btn-sm scorecard-copy", "Copy link");
    copyBtn.type = "button";
    copyBtn.setAttribute("aria-label", "Copy scorecard link for " + meta.title);
    actions.appendChild(copyBtn);

    const xLink = el("a", "btn btn-secondary btn-sm scorecard-share-x", "Share on X");
    xLink.href =
      "https://twitter.com/intent/tweet?text=" +
      encodeURIComponent(meta.shareText) +
      "&url=" +
      encodeURIComponent(shareUrl);
    xLink.target = "_blank";
    xLink.rel = "noopener noreferrer";
    actions.appendChild(xLink);

    const liLink = el("a", "btn btn-secondary btn-sm scorecard-share-linkedin", "Share on LinkedIn");
    liLink.href =
      "https://www.linkedin.com/sharing/share-offsite/?url=" + encodeURIComponent(shareUrl);
    liLink.target = "_blank";
    liLink.rel = "noopener noreferrer";
    actions.appendChild(liLink);

    content.appendChild(actions);

    const status = el("p", "status-line scorecard-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    content.appendChild(status);

    copyBtn.addEventListener("click", function () {
      copyToClipboard(shareUrl).then(function (ok) {
        setStatus(
          status,
          ok ? "Link copied to clipboard." : "Could not copy link. Copy it manually: " + shareUrl,
          ok ? "ok" : "error"
        );
      });
    });

    openDialog(dialog);
  }

  function shareEntry(meta, name) {
    const status = document.getElementById("leaderboard-status");
    const shareUrl = shareUrlFor(meta.id);
    const payload = { title: meta.title, text: meta.shareText, url: shareUrl };

    function fallbackCopy() {
      copyToClipboard(shareUrl).then(function (ok) {
        setStatus(
          status,
          ok
            ? "Link copied for " + name + "."
            : "Could not share or copy the link for " + name + ".",
          ok ? "ok" : "error"
        );
      });
    }

    if (typeof navigator.share === "function") {
      let sharePromise;
      try {
        sharePromise = navigator.share(payload);
      } catch (err) {
        sharePromise = Promise.reject(err);
      }
      sharePromise
        .then(function () {
          setStatus(status, "Shared scorecard for " + name + ".", "ok");
        })
        .catch(function (err) {
          if (err && err.name === "AbortError") return;
          fallbackCopy();
        });
      return;
    }
    fallbackCopy();
  }

  function buildScoreBar(entry) {
    const wrap = el("div", "score-bar");
    const score = typeof entry.score === "number" && isFinite(entry.score) ? entry.score : null;
    const pct = score === null ? 0 : clamp(score, 0, 100);
    const track = el("div", "score-bar-track");
    track.setAttribute("aria-hidden", "true");
    const fill = el("div", "score-bar-fill");
    fill.style.setProperty("width", pct + "%");
    if (entry.decision === "READY") fill.classList.add("is-ready");
    else if (entry.decision === "BLOCKED") fill.classList.add("is-blocked");
    else fill.classList.add("is-unknown");
    track.appendChild(fill);
    wrap.appendChild(track);
    wrap.appendChild(el("span", "score-bar-value mono", score === null ? "-" : String(score)));
    return wrap;
  }

  function buildRow(entry) {
    const tr = el("tr", "leaderboard-row");
    tr.dataset.repoId = entry.id || "";
    tr.dataset.decision = entry.decision || "UNKNOWN";
    tr.dataset.category = entry.category || "";

    tr.appendChild(
      el(
        "td",
        "mono leaderboard-rank",
        entry.rank === undefined || entry.rank === null ? "-" : String(entry.rank)
      )
    );

    const repoCell = el("td", "leaderboard-repo");
    const name = entry.name || entry.id || "repository";
    const url = typeof entry.url === "string" ? entry.url : "";
    if (/^https?:\/\//i.test(url)) {
      const link = el("a", "leaderboard-repo-link", name);
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.title = entry.id || name;
      repoCell.appendChild(link);
    } else {
      repoCell.appendChild(el("span", "leaderboard-repo-name", name));
    }
    if (entry.id && entry.id !== name) {
      repoCell.appendChild(el("div", "muted small mono", entry.id));
    }
    if (entry.top_blocker) {
      repoCell.appendChild(el("div", "muted small leaderboard-top-blocker", entry.top_blocker));
    }
    tr.appendChild(repoCell);

    const catCell = el("td", "leaderboard-category");
    const catRow = el("div", "badge-row");
    catRow.appendChild(badge(categoryLabel(entry.category), categoryKind(entry.category)));
    catCell.appendChild(catRow);
    if (entry.layer) catCell.appendChild(el("div", "muted small", entry.layer));
    tr.appendChild(catCell);

    tr.appendChild(el("td", "leaderboard-ecosystem", entry.ecosystem || "-"));

    const decisionCell = el("td", "leaderboard-decision");
    decisionCell.appendChild(badge(entry.decision || "UNKNOWN", decisionKind(entry.decision)));
    tr.appendChild(decisionCell);

    const scoreCell = el("td", "leaderboard-score");
    scoreCell.appendChild(buildScoreBar(entry));
    tr.appendChild(scoreCell);

    tr.appendChild(el("td", "mono leaderboard-blockers", fmtNum(entry.blockers_count)));
    tr.appendChild(el("td", "mono leaderboard-findings", fmtNum(entry.findings_count)));

    const famCell = el("td", "leaderboard-families");
    const families = Array.isArray(entry.crypto_families) ? entry.crypto_families : [];
    if (families.length === 0) {
      famCell.appendChild(el("span", "muted", "-"));
    } else {
      const pills = el("div", "pill-list");
      for (const family of families) {
        pills.appendChild(badge(family, "muted"));
      }
      famCell.appendChild(pills);
    }
    tr.appendChild(famCell);

    const actionsCell = el("td", "leaderboard-actions");
    const actions = el("div", "row-actions");
    const meta = scorecardMetaForEntry(entry);

    const cardBtn = el("button", "btn btn-secondary btn-sm leaderboard-scorecard-btn", "Scorecard");
    cardBtn.type = "button";
    cardBtn.setAttribute("aria-haspopup", "dialog");
    cardBtn.setAttribute("aria-label", "Open scorecard for " + name);
    cardBtn.addEventListener("click", function () {
      const scoreText =
        entry.score === null || entry.score === undefined ? "-" : String(entry.score);
      openPreview(
        meta,
        "Quan Way scorecard for " +
          name +
          ": " +
          (entry.decision || "UNKNOWN") +
          ", score " +
          scoreText +
          ", " +
          fmtNum(entry.blockers_count) +
          " blockers"
      );
    });
    actions.appendChild(cardBtn);

    const shareBtn = el("button", "btn btn-secondary btn-sm leaderboard-share-btn", "Share");
    shareBtn.type = "button";
    shareBtn.setAttribute("aria-label", "Share scorecard for " + name);
    shareBtn.addEventListener("click", function () {
      shareEntry(meta, name);
    });
    actions.appendChild(shareBtn);

    actionsCell.appendChild(actions);
    tr.appendChild(actionsCell);

    return tr;
  }

  function matchesFilter(entry, filterId) {
    if (!entry) return false;
    if (filterId === "ready") return entry.decision === "READY";
    if (filterId === "blocked") return entry.decision === "BLOCKED";
    if (filterId === "india_stack") return entry.category === "india_stack";
    if (filterId === "public_oss") return entry.category === "public_oss";
    return true;
  }

  function renderStateOfReadiness(payload) {
    const section = document.getElementById("state-of-readiness");
    if (!section) return;
    if (!payload || typeof payload !== "object" || !payload.headline) {
      section.hidden = true;
      return;
    }
    const headline = payload.headline || {};
    const tools = payload.audit_tools || {};
    const osv = tools.osv_scanner || {};
    const gov = tools.govulncheck || {};

    const meta = document.getElementById("state-readiness-meta");
    if (meta) {
      const generated = typeof payload.generated_at === "string" ? payload.generated_at : "";
      meta.textContent =
        (generated ? "Generated " + generated + ". " : "") +
        "Every number is computed from public_repos.lock.json, quanway/data/india_stack.json, and artifacts/audits/*.json.";
    }

    const verdict = document.getElementById("state-readiness-verdict");
    if (verdict) {
      const takeaways = Array.isArray(payload.takeaways) ? payload.takeaways : [];
      verdict.textContent = takeaways.length
        ? takeaways[0]
        : fmtNum(headline.ready_count) + " of " + fmtNum(headline.scanned_repos) + " scanned repositories are READY.";
    }

    const stats = document.getElementById("state-readiness-stats");
    if (stats) {
      clear(stats);
      stats.appendChild(statBox("Indexed repos", fmtNum(headline.total_repos), "stat-box--total"));
      stats.appendChild(statBox("Deep-audited", fmtNum(headline.scanned_repos), "stat-box--score"));
      stats.appendChild(statBox("READY", fmtNum(headline.ready_count), "stat-box--ready"));
      stats.appendChild(statBox("BLOCKED", fmtNum(headline.blocked_count), "stat-box--blocked"));
      stats.appendChild(statBox("Catalog-only", fmtNum(headline.catalog_only_count), "stat-box--india"));
      const avg =
        typeof headline.average_score === "number" && isFinite(headline.average_score)
          ? headline.average_score.toFixed(1)
          : "-";
      stats.appendChild(statBox("Avg score", avg, "stat-box--score"));
    }

    const rules = document.getElementById("state-readiness-rules");
    if (rules) {
      clear(rules);
      for (const item of Array.isArray(payload.top_blocker_rules) ? payload.top_blocker_rules : []) {
        const li = el("li", "state-readiness-item");
        li.appendChild(el("code", "state-readiness-rule", String(item.rule_id || "-")));
        li.appendChild(el("span", "state-readiness-count", fmtNum(item.count) + " occurrences"));
        rules.appendChild(li);
      }
    }

    const blocked = document.getElementById("state-readiness-blocked");
    if (blocked) {
      clear(blocked);
      for (const item of Array.isArray(payload.top_blocked_repos) ? payload.top_blocked_repos : []) {
        const li = el("li", "state-readiness-item");
        li.appendChild(el("span", "state-readiness-repo", String(item.id || "-")));
        li.appendChild(
          el(
            "span",
            "state-readiness-count",
            fmtNum(item.blockers_count) + " blockers / " + fmtNum(item.findings_count) + " findings"
          )
        );
        blocked.appendChild(li);
      }
    }

    const ready = document.getElementById("state-readiness-ready");
    if (ready) {
      clear(ready);
      for (const item of Array.isArray(payload.ready_repos) ? payload.ready_repos : []) {
        ready.appendChild(badge(String(item.id || "-"), "ready"));
      }
    }

    const audit = document.getElementById("state-readiness-audit");
    if (audit) {
      audit.textContent =
        fmtNum(tools.audits) + " deep audits: OSV Scanner " + fmtNum(osv.passed) + " passed / " +
        fmtNum(osv.skipped) + " skipped / " + fmtNum(osv.failed) + " failed; govulncheck " +
        fmtNum(gov.passed) + " passed / " + fmtNum(gov.skipped) + " skipped / " +
        fmtNum(gov.failed) + " failed. " + fmtNum(tools.findings_total) + " findings, " +
        fmtNum(tools.blockers_total) + " named blockers.";
    }

    section.hidden = false;
  }

  function renderSummary(payload) {
    const container = document.getElementById("leaderboard-summary");
    if (!container) return;
    clear(container);
    container.classList.add("detail-grid", "leaderboard-summary");
    const summary = payload.summary || {};
    const entries = Array.isArray(payload.entries) ? payload.entries : [];
    const categories = summary.categories || {};
    const indiaStack =
      typeof categories.india_stack === "number"
        ? categories.india_stack
        : entries.filter(function (entry) {
            return entry && entry.category === "india_stack";
          }).length;
    const avg =
      typeof summary.average_score === "number" && isFinite(summary.average_score)
        ? summary.average_score.toFixed(1)
        : "-";
    container.appendChild(statBox("Repositories", fmtNum(summary.total_repos), "stat-box--total"));
    container.appendChild(statBox("READY", fmtNum(summary.ready_count), "stat-box--ready"));
    container.appendChild(statBox("BLOCKED", fmtNum(summary.blocked_count), "stat-box--blocked"));
    container.appendChild(statBox("Average score", avg, "stat-box--score"));
    container.appendChild(statBox("India Stack", fmtNum(indiaStack), "stat-box--india"));
  }

  function updateFilterButtons() {
    const container = document.getElementById("leaderboard-filters");
    if (!container) return;
    const buttons = container.querySelectorAll(".leaderboard-filter");
    for (const btn of buttons) {
      const active = btn.dataset.filter === activeFilter;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }
  }

  function renderFilters() {
    const container = document.getElementById("leaderboard-filters");
    if (!container) return;
    clear(container);
    container.classList.add("filters", "leaderboard-filters");
    container.setAttribute("role", "group");
    container.setAttribute("aria-label", "Filter leaderboard");
    for (const filter of FILTERS) {
      const btn = el("button", "btn btn-secondary btn-sm leaderboard-filter", filter.label);
      btn.type = "button";
      btn.dataset.filter = filter.id;
      btn.setAttribute("aria-pressed", filter.id === activeFilter ? "true" : "false");
      btn.classList.toggle("is-active", filter.id === activeFilter);
      btn.addEventListener("click", function () {
        activeFilter = filter.id;
        updateFilterButtons();
        renderList();
      });
      container.appendChild(btn);
    }
  }

  function renderList() {
    const container = document.getElementById("leaderboard-list");
    if (!container) return;
    clear(container);
    const entries = leaderboard && Array.isArray(leaderboard.entries) ? leaderboard.entries : [];
    const filtered = entries.filter(function (entry) {
      return matchesFilter(entry, activeFilter);
    });
    if (filtered.length === 0) {
      container.appendChild(
        el(
          "p",
          "muted leaderboard-empty",
          entries.length === 0
            ? "No leaderboard entries available."
            : "No repositories match this filter."
        )
      );
      return;
    }
    const wrap = el("div", "table-wrap");
    const table = el("table", "leaderboard-table");
    table.setAttribute("aria-label", "Repository post-quantum readiness leaderboard");
    const thead = el("thead");
    const headRow = el("tr");
    for (const label of [
      "Rank",
      "Repository",
      "Category / layer",
      "Ecosystem",
      "Decision",
      "Score",
      "Blockers",
      "Findings",
      "Crypto families",
      "Actions",
    ]) {
      headRow.appendChild(el("th", null, label));
    }
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = el("tbody");
    for (const entry of filtered) {
      if (!entry) continue;
      tbody.appendChild(buildRow(entry));
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    container.appendChild(wrap);
  }

  function wireDialog() {
    const dialog = document.getElementById("scorecard-preview");
    const closeBtn = document.getElementById("scorecard-preview-close");
    if (dialog) dialog.classList.add("scorecard-dialog");
    if (closeBtn) {
      closeBtn.type = "button";
      closeBtn.addEventListener("click", function () {
        closeDialog(dialog);
      });
    }
    if (dialog) {
      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) closeDialog(dialog);
      });
      document.addEventListener("keydown", function (event) {
        if (event.key !== "Escape") return;
        if (typeof dialog.showModal === "function") return;
        if (dialog.hidden) return;
        closeDialog(dialog);
      });
    }
    const lbBtn = document.getElementById("leaderboard-scorecard-button");
    if (lbBtn) {
      lbBtn.type = "button";
      lbBtn.setAttribute("aria-haspopup", "dialog");
      lbBtn.addEventListener("click", function () {
        const meta = leaderboardCardMeta();
        openPreview(meta, "Quan Way leaderboard scorecard: " + meta.title);
      });
    }
  }

  function load() {
    const status = document.getElementById("leaderboard-status");
    setStatus(status, "Loading leaderboard...", "busy");
    return Promise.all([
      fetchJson("/api/leaderboard"),
      fetchJson("/api/scorecards").catch(function () {
        return null;
      }),
      fetchJson("/api/state-of-readiness").catch(function () {
        return null;
      }),
    ])
      .then(function (results) {
        leaderboard = results[0] || {};
        scorecards = results[1];
        scorecardByRepo = new Map();
        if (scorecards && Array.isArray(scorecards.scorecards)) {
          for (const card of scorecards.scorecards) {
            if (!card) continue;
            if (card.repo_id) scorecardByRepo.set(card.repo_id, card);
            if (card.id) scorecardByRepo.set(card.id, card);
          }
        }
        renderStateOfReadiness(results[2]);
        renderSummary(leaderboard);
        renderFilters();
        renderList();
        const note = typeof leaderboard.note === "string" ? leaderboard.note : "";
        const generated =
          typeof leaderboard.generated_at === "string" ? leaderboard.generated_at : "";
        const parts = [];
        if (generated) parts.push("Generated " + generated + ".");
        if (note) parts.push(note);
        setStatus(status, parts.join(" ") || "Leaderboard loaded.", parts.length ? "" : "ok");
      })
      .catch(function (err) {
        leaderboard = null;
        scorecards = null;
        scorecardByRepo = new Map();
        const summaryEl = document.getElementById("leaderboard-summary");
        const filtersEl = document.getElementById("leaderboard-filters");
        const listEl = document.getElementById("leaderboard-list");
        const readinessEl = document.getElementById("state-of-readiness");
        if (readinessEl) readinessEl.hidden = true;
        if (summaryEl) clear(summaryEl);
        if (filtersEl) clear(filtersEl);
        if (listEl) {
          clear(listEl);
          listEl.appendChild(errorBox("Could not load leaderboard: " + err.message));
        }
        setStatus(status, "Leaderboard failed to load: " + err.message, "error");
      });
  }

  function init() {
    const root = document.getElementById("leaderboard");
    const list = document.getElementById("leaderboard-list");
    if (!root && !list) return;
    wireDialog();
    (window.QuanWayWhenVisible || function (v, fn) { fn(); })("leaderboard", load);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
