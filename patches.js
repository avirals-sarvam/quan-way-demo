"use strict";

(function () {
  let patches = [];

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

  function fmtKb(bytes) {
    if (typeof bytes !== "number" || !isFinite(bytes) || bytes < 0) return "-";
    const kb = bytes / 1024;
    if (kb >= 100) return kb.toFixed(0) + " KB";
    return kb.toFixed(1) + " KB";
  }

  function shortHash(value) {
    if (!value) return "-";
    const text = String(value);
    return text.length > 16 ? text.slice(0, 12) + "\u2026" : text;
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

  function buildPatchCard(patch) {
    const card = el("article", "patch-card");
    card.dataset.patchId = patch.id || "";
    card.dataset.source = patch.source || "";

    const head = el("div", "patch-card-head");
    head.appendChild(el("h3", "patch-title", patch.title || patch.filename || patch.id || "Patch"));
    const badges = el("div", "badge-row");
    const isReal = patch.source === "real_repo";
    badges.appendChild(
      badge(isReal ? "real repo" : patch.source || "fixture", isReal ? "ready" : "unknown")
    );
    head.appendChild(badges);
    card.appendChild(head);

    const meta = el("dl", "kv kv-compact patch-meta");
    meta.appendChild(el("dt", null, "Repository"));
    meta.appendChild(el("dd", "mono", patch.repo_id || "-"));
    meta.appendChild(el("dt", null, "Size"));
    meta.appendChild(el("dd", null, fmtKb(patch.size_bytes)));
    meta.appendChild(el("dt", null, "SHA-256"));
    const shaDd = el("dd", "mono");
    const sha = el("span", null, shortHash(patch.sha256));
    if (patch.sha256) sha.title = String(patch.sha256);
    shaDd.appendChild(sha);
    meta.appendChild(shaDd);
    card.appendChild(meta);

    if (patch.apply_command) {
      const pre = el("pre", "patch-command");
      pre.appendChild(el("code", null, patch.apply_command));
      card.appendChild(pre);
    }

    const actions = el("div", "patch-card-actions");
    const filename = patch.filename || "";
    const fallbackUrl = filename ? "patches/" + filename : "";
    const downloadUrl = safeRelativeUrl(patch.url, fallbackUrl);
    if (downloadUrl) {
      const link = el("a", "btn btn-secondary btn-sm patch-download", "Download patch");
      link.href = downloadUrl;
      link.setAttribute("download", filename || "");
      link.setAttribute("aria-label", "Download patch " + (patch.title || filename));
      actions.appendChild(link);
    }
    if (patch.apply_command) {
      const copyBtn = el("button", "btn btn-secondary btn-sm patch-copy", "Copy apply command");
      copyBtn.type = "button";
      copyBtn.setAttribute(
        "aria-label",
        "Copy apply command for " + (patch.title || patch.id || "patch")
      );
      copyBtn.addEventListener("click", function () {
        const status = document.getElementById("patches-status");
        copyToClipboard(patch.apply_command).then(function (ok) {
          setStatus(
            status,
            ok
              ? "Copied apply command for " + (patch.id || patch.filename || "patch") + "."
              : "Could not copy apply command.",
            ok ? "ok" : "error"
          );
        });
      });
      actions.appendChild(copyBtn);
    }
    card.appendChild(actions);

    if (patch.note) {
      card.appendChild(el("p", "muted small patch-note", patch.note));
    }
    return card;
  }

  function renderPatches(payload) {
    const container = document.getElementById("patches-list");
    if (!container) return;
    clear(container);
    const list = payload && Array.isArray(payload.patches) ? payload.patches : [];
    if (list.length === 0) {
      container.appendChild(el("p", "muted", "No migration patches are available."));
      return;
    }
    for (const patch of list) {
      if (!patch) continue;
      container.appendChild(buildPatchCard(patch));
    }
  }

  function load() {
    const status = document.getElementById("patches-status");
    setStatus(status, "Loading patches...", "busy");
    return fetchJson("/api/patches")
      .then(function (payload) {
        patches = payload && Array.isArray(payload.patches) ? payload.patches : [];
        renderPatches(payload);
        setStatus(
          status,
          patches.length + (patches.length === 1 ? " patch" : " patches") + " available.",
          ""
        );
      })
      .catch(function (err) {
        patches = [];
        const container = document.getElementById("patches-list");
        if (container) {
          clear(container);
          container.appendChild(errorBox("Could not load patches: " + err.message));
        }
        setStatus(status, "Patches failed to load: " + err.message, "error");
      });
  }

  function init() {
    const root = document.getElementById("patches");
    const list = document.getElementById("patches-list");
    if (!root && !list) return;
    (window.QuanWayWhenVisible || function (v, fn) { fn(); })("evidence", load);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
