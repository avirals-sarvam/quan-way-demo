"use strict";
window.QUANWAY_STATIC = true;
(function () {
  function addBanner() {
    var main = document.getElementById("main");
    if (!main) return;
    var banner = document.createElement("div");
    banner.className = "static-banner glass";
    banner.setAttribute("role", "note");
    banner.textContent =
      "Public static demo: leaderboard, scorecards, HNDL visualizer, recorded agent trace, patches, GitHub Action, cost comparison, CBOM, red-team report, recorded PQ benchmark, Quint sabotage replays, recorded live-scan and audit previews, and sample copilot queries are live. The local watcher runs in the local dashboard.";
    main.insertBefore(banner, main.firstChild);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", addBanner);
  } else {
    addBanner();
  }
})();
