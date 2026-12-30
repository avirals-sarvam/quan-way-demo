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
  var LIVE_ONLY = [
    "/api/live-scan",
    "/api/demo/pq",
    "/api/audit",
    "/api/agent-trace/stream",
    "/api/copilot/command",
    "/api/copilot/stt",
    "/api/copilot/tts",
    "/api/watcher/start",
    "/api/watcher/stop"
  ];
  function jsonResponse(payload, status) {
    return new Response(JSON.stringify(payload), {
      status: status || 200,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }
  var realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var method = ((init && init.method) || (input && input.method) || "GET").toUpperCase();
    var path = url.split("?")[0];
    if (path.indexOf("/api/repos/") === 0) {
      var id = decodeURIComponent(path.slice("/api/repos/".length));
      id = id.replace(/[^A-Za-z0-9._-]/g, "-");
      return realFetch("data/repos/" + id + ".json", init);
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
    if (path === "/api/demo/sabotage" && method !== "GET") {
      return Promise.resolve(
        jsonResponse(
          {
            error: "static_demo",
            detail:
              "The Quint policy lab runs in the local dashboard. This public page is a static export."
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
