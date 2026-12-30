"use strict";
(function () {
  var STATIC = {
    "/api/overview": "data/overview.json",
    "/api/leaderboard": "data/leaderboard.json",
    "/api/scorecards": "data/scorecards.json",
    "/api/hndl": "data/hndl.json",
    "/api/agent-trace": "data/agent-trace.json",
    "/api/agent-trace/summary": "data/agent-trace-summary.json",
    "/api/patches": "data/patches.json",
    "/api/action": "data/action.json",
    "/api/formal": "data/formal.json",
    "/api/workflow": "data/workflow.json",
    "/api/migrations": "data/migrations.json",
    "/api/receipts": "data/receipts.json",
    "/api/catalog": "data/catalog.json",
    "/api/health": "data/health.json",
    "/api/demo/migrations": "data/demo-migrations.json",
    "/api/demo/sabotage": "data/sabotage.json",
    "/api/cost-compare": "data/cost-compare.json",
    "/api/cbom": "data/cbom.json",
    "/api/redteam": "data/redteam.json",
    "/api/copilot/status": "data/copilot-status.json",
    "/api/copilot/ledger": "data/copilot-ledger.json",
    "/api/watcher/status": "data/watcher-status.json",
    "/api/watcher/events": "data/watcher-events.json"
  };
  var REPLAY = {
    "/api/demo/pq": "data/pq-replay.json",
    "/api/demo/sabotage": "data/sabotage-replay.json",
    "/api/copilot/command": "data/copilot-replay.json"
  };
  var LIVE_ONLY = [
    "/api/live-scan",
    "/api/audit",
    "/api/agent-trace/stream",
    "/api/watcher/start",
    "/api/watcher/stop"
  ];
  var replayCache = {};
  function jsonResponse(payload, status) {
    return new Response(JSON.stringify(payload), {
      status: status || 200,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }
  var realFetch = window.fetch.bind(window);
  function loadReplay(path) {
    if (!replayCache[path]) {
      replayCache[path] = realFetch(path).then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      });
    }
    return replayCache[path];
  }
  function readJsonBody(input, init) {
    var body = init && init.body;
    if (body && typeof body === "string") {
      try { return Promise.resolve(JSON.parse(body)); } catch (err) { return Promise.resolve({}); }
    }
    if (input && typeof input.json === "function") {
      return input.clone().json().catch(function () { return {}; });
    }
    return Promise.resolve({});
  }
  function normalizeText(text) {
    return String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
  function matchCopilotQuery(queries, text, confirmed) {
    var target = normalizeText(text);
    var best = null;
    var bestScore = 0;
    for (var i = 0; i < queries.length; i++) {
      var q = queries[i];
      if (!q || typeof q.text !== "string") continue;
      var qText = normalizeText(q.text);
      var score = 0;
      if (qText === target) score = 100;
      else if (target && (target.indexOf(qText) !== -1 || qText.indexOf(target) !== -1)) score = 60;
      else {
        var a = target.split(" ").filter(Boolean);
        var b = qText.split(" ").filter(Boolean);
        var overlap = 0;
        for (var j = 0; j < a.length; j++) if (b.indexOf(a[j]) !== -1) overlap++;
        if (a.length && overlap) score = Math.round((overlap / Math.max(a.length, b.length)) * 50);
      }
      if (score > 0 && (q.confirmed === true) === (confirmed === true)) score += 10;
      if (score > bestScore) { bestScore = score; best = q; }
    }
    return bestScore >= 20 ? best : null;
  }
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var method = ((init && init.method) || (input && input.method) || "GET").toUpperCase();
    var path = url.split("?")[0];
    if (path.indexOf("/api/repos/") === 0) {
      var id = decodeURIComponent(path.slice("/api/repos/".length));
      id = id.replace(/[^A-Za-z0-9._-]/g, "-");
      return realFetch("data/repos/" + id + ".json", init);
    }
    if (path === "/api/demo/pq") {
      return loadReplay(REPLAY[path])
        .then(function (payload) { return jsonResponse(payload, 200); })
        .catch(function () {
          return jsonResponse({ available: false, message: "Recorded PQ benchmark is unavailable." }, 200);
        });
    }
    if (path === "/api/demo/sabotage" && method !== "GET") {
      return readJsonBody(input, init).then(function (body) {
        var mutation = (body && typeof body.mutation === "string" && body.mutation) || "none";
        return loadReplay(REPLAY[path]).then(function (replay) {
          var payload = replay && replay[mutation];
          if (!payload) payload = replay && replay["none"];
          if (!payload) {
            return jsonResponse({ error: "replay_missing", detail: "No recorded replay for " + mutation + "." }, 200);
          }
          return jsonResponse(payload, 200);
        });
      }).catch(function () {
        return jsonResponse({ error: "replay_missing", detail: "Recorded sabotage replay is unavailable." }, 200);
      });
    }
    if (path === "/api/copilot/command") {
      return readJsonBody(input, init).then(function (body) {
        var text = body && typeof body.text === "string" ? body.text : "";
        var confirmed = !!(body && body.confirmed === true);
        return loadReplay(REPLAY[path]).then(function (replay) {
          var queries = (replay && replay.queries) || [];
          var match = matchCopilotQuery(queries, text, confirmed);
          if (match && match.response) return jsonResponse(match.response, 200);
          var samples = queries.filter(function (q) { return q && q.confirmed !== true; })
            .map(function (q) { return q.text; }).slice(0, 8);
          var message = "Static demo: try a sample query such as " + samples.join(", ") + ".";
          return jsonResponse({
            schema_version: "quanway.copilot.v1",
            source: "text",
            input_text: text,
            normalized_text: text,
            action: { type: "help", params: {} },
            speech: message,
            display: message,
            ui: null,
            router: { model: "sarvam-105b", mode: "offline", fallback: true },
            needs_confirmation: false,
            policy: { decision: "allow", reason: "read-only action" },
            redaction: { counts: {}, redacted: false },
            injection_flags: []
          }, 200);
        });
      }).catch(function () {
        return jsonResponse({ error: "replay_missing", detail: "Recorded copilot replay is unavailable." }, 200);
      });
    }
    if (path === "/api/copilot/tts") {
      return readJsonBody(input, init).then(function (body) {
        return jsonResponse({
          available: false,
          offline_fallback: true,
          fallback: "browser-speech",
          kind: "tts",
          reason: "Static demo: browser speech fallback",
          text: (body && body.text) || ""
        }, 200);
      });
    }
    if (path === "/api/copilot/stt") {
      return Promise.resolve(jsonResponse({
        available: false,
        offline_fallback: true,
        fallback: "browser-speech",
        kind: "stt",
        reason: "Static demo: browser speech fallback"
      }, 200));
    }
    if (LIVE_ONLY.indexOf(path) !== -1) {
      return Promise.resolve(
        jsonResponse(
          {
            error: "static_demo",
            detail:
              "Live demos run in the local dashboard. This public page is a static export."
          },
          503
        )
      );
    }
    if (STATIC[path]) {
      return realFetch(STATIC[path], init);
    }
    return realFetch(input, init);
  };
})();
