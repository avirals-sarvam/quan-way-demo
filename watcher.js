"use strict";

(function () {
  var pollTimer = null;
  var lastSinceId = 0;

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
    var node = document.getElementById("watcher-status");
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
            var code = payload && typeof payload.error === "string" ? payload.error : "HTTP " + response.status;
            var detail = payload && typeof payload.detail === "string" ? " - " + payload.detail : "";
            var err = new Error(code + detail);
            err.code = code;
            err.status = response.status;
            throw err;
          }
          return payload;
        });
    });
  }

  function stat(label, value) {
    var box = el("div", "stat-box");
    box.appendChild(el("span", "stat-label", label));
    box.appendChild(el("span", "stat-value", value));
    return box;
  }

  function renderStatus(status) {
    var summary = document.getElementById("watcher-summary");
    var pill = document.getElementById("watcher-state");
    if (pill) pill.textContent = status.running ? "watching " + (status.target || ".") : "stopped";
    if (!summary) return;
    clear(summary);
    summary.appendChild(stat("Running", status.running ? "yes" : "no"));
    summary.appendChild(stat("Target", status.target || "-"));
    summary.appendChild(stat("Files tracked", status.files_tracked || 0));
    summary.appendChild(stat("Events", status.event_count || 0));
    summary.appendChild(stat("Findings", status.total_findings || 0));
    summary.appendChild(stat("Polls", status.poll_count || 0));
  }

  function renderEvents(payload) {
    var list = document.getElementById("watcher-events");
    if (!list) return;
    var events = (payload && payload.events) || [];
    if (!events.length) {
      if (!list.firstChild) list.appendChild(el("p", "muted small", "No watcher events yet. Start the watcher and edit a file under the target directory."));
      return;
    }
    clear(list);
    for (var i = events.length - 1; i >= 0; i--) {
      var event = events[i];
      if (event.id > lastSinceId) lastSinceId = event.id;
      var card = el("div", "watcher-event");
      var head = el("div", "watcher-event-head");
      head.appendChild(el("span", "meta-pill", event.kind || "event"));
      head.appendChild(el("span", "watcher-event-path", event.path || ""));
      head.appendChild(el("span", "meta-pill", event.decision || "NO_FINDINGS"));
      head.appendChild(el("span", "meta-pill", (event.finding_count || 0) + " findings"));
      card.appendChild(head);
      var findings = event.findings || [];
      if (findings.length) {
        var ul = el("ul", "watcher-event-findings");
        for (var j = 0; j < findings.length; j++) {
          var f = findings[j];
          var line = (f.rule_id || "finding") + " [" + (f.severity || "info") + "] " +
            (f.title || "") + (f.line ? " (line " + f.line + ")" : "");
          ul.appendChild(el("li", "", line));
        }
        card.appendChild(ul);
      }
      list.appendChild(card);
    }
  }

  function refresh() {
    return fetchJson("/api/watcher/status")
      .then(function (status) {
        renderStatus(status);
        return fetchJson("/api/watcher/events?since_id=0&limit=100");
      })
      .then(function (payload) {
        renderEvents(payload);
        return payload;
      })
      .catch(function (err) {
        setStatus("Watcher error: " + err.message, "error");
        return null;
      });
  }

  function schedulePoll(running) {
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
    if (!running) return;
    pollTimer = setTimeout(function () {
      refresh().then(function () {
        var pill = document.getElementById("watcher-state");
        var isRunning = pill && pill.textContent.indexOf("watching") === 0;
        schedulePoll(isRunning);
      });
    }, 2000);
  }

  function start() {
    var input = document.getElementById("watcher-target");
    var target = input && input.value ? input.value.trim() : "quanway";
    setStatus("Starting watcher on " + target + "...", "");
    fetchJson("/api/watcher/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target: target })
    })
      .then(function (status) {
        renderStatus(status);
        setStatus("Watching " + (status.target || target) + ".", "");
        schedulePoll(true);
        return refresh();
      })
      .catch(function (err) {
        setStatus("Watcher start failed: " + err.message, "error");
      });
  }

  function stop() {
    setStatus("Stopping watcher...", "");
    fetchJson("/api/watcher/stop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    })
      .then(function (status) {
        renderStatus(status);
        setStatus("Watcher stopped.", "");
        schedulePoll(false);
      })
      .catch(function (err) {
        setStatus("Watcher stop failed: " + err.message, "error");
      });
  }

  function init() {
    var startBtn = document.getElementById("watcher-start");
    var stopBtn = document.getElementById("watcher-stop");
    if (!startBtn && !stopBtn) return;
    if (startBtn) startBtn.addEventListener("click", start);
    if (stopBtn) stopBtn.addEventListener("click", stop);
    (window.QuanWayWhenVisible || function (v, fn) { fn(); })("copilot", function () {
      refresh().then(function () {
        var pill = document.getElementById("watcher-state");
        if (pill && pill.textContent.indexOf("watching") === 0) schedulePoll(true);
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
