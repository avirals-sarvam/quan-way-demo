"use strict";

(function () {
  let actionData = null;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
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

  function countItems(value) {
    if (Array.isArray(value)) return value.length;
    if (value && typeof value === "object") return Object.keys(value).length;
    return 0;
  }

  function renderPre(container, text, className) {
    if (!container) return;
    clear(container);
    if (typeof text !== "string" || text === "") {
      container.appendChild(el("p", "muted", "Not available."));
      return;
    }
    const pre = el("pre", className || "action-block");
    pre.appendChild(el("code", null, text));
    container.appendChild(pre);
  }

  function renderAction(payload) {
    const usageEl = document.getElementById("action-usage");
    const contentEl = document.getElementById("action-content");
    const workflowEl = document.getElementById("action-workflow");
    const copyBtn = document.getElementById("action-copy");

    renderPre(usageEl, payload && payload.usage, "action-block action-usage-block");
    renderPre(workflowEl, payload && payload.workflow_example, "action-block action-workflow-block");

    if (contentEl) {
      clear(contentEl);
      const links = el("div", "action-links");
      const link = el("a", "btn btn-secondary btn-sm action-file-link", "View action.yml");
      link.href = "action.yml";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      links.appendChild(link);
      contentEl.appendChild(links);

      const content = payload && typeof payload.content === "string" ? payload.content : "";
      if (!content) {
        contentEl.appendChild(el("p", "muted", "action.yml content is not available."));
      } else {
        const details = el("details", "action-details");
        details.appendChild(el("summary", null, "action.yml"));
        const pre = el("pre", "action-block action-content-block");
        pre.appendChild(el("code", null, content));
        details.appendChild(pre);
        contentEl.appendChild(details);
      }
    }

    if (copyBtn) {
      copyBtn.disabled = !(payload && typeof payload.usage === "string" && payload.usage);
    }
  }

  function wireCopy() {
    const copyBtn = document.getElementById("action-copy");
    if (!copyBtn) return;
    copyBtn.type = "button";
    copyBtn.disabled = true;
    copyBtn.addEventListener("click", function () {
      const status = document.getElementById("action-status");
      const usage = actionData && typeof actionData.usage === "string" ? actionData.usage : "";
      if (!usage) {
        setStatus(status, "Usage snippet is not available yet.", "warn");
        return;
      }
      copyToClipboard(usage).then(function (ok) {
        setStatus(
          status,
          ok ? "Copied usage snippet to clipboard." : "Could not copy usage snippet.",
          ok ? "ok" : "error"
        );
      });
    });
  }

  function load() {
    const status = document.getElementById("action-status");
    const copyBtn = document.getElementById("action-copy");
    if (copyBtn) copyBtn.disabled = true;
    setStatus(status, "Loading GitHub Action...", "busy");
    return fetchJson("/api/action")
      .then(function (payload) {
        actionData = payload || {};
        renderAction(actionData);
        const inputs = countItems(actionData.inputs);
        const outputs = countItems(actionData.outputs);
        const parts = [];
        if (inputs) parts.push(inputs + (inputs === 1 ? " input" : " inputs"));
        if (outputs) parts.push(outputs + (outputs === 1 ? " output" : " outputs"));
        setStatus(
          status,
          "Loaded action.yml" + (parts.length ? " (" + parts.join(", ") + ")" : "") + ".",
          "ok"
        );
      })
      .catch(function (err) {
        actionData = null;
        const usageEl = document.getElementById("action-usage");
        const contentEl = document.getElementById("action-content");
        const workflowEl = document.getElementById("action-workflow");
        if (usageEl) {
          clear(usageEl);
          usageEl.appendChild(errorBox("Could not load GitHub Action: " + err.message));
        }
        if (contentEl) clear(contentEl);
        if (workflowEl) clear(workflowEl);
        if (copyBtn) copyBtn.disabled = true;
        setStatus(status, "GitHub Action failed to load: " + err.message, "error");
      });
  }

  function init() {
    const root = document.getElementById("github-action");
    const usage = document.getElementById("action-usage");
    if (!root && !usage) return;
    wireCopy();
    (window.QuanWayWhenVisible || function (v, fn) { fn(); })("evidence", load);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
