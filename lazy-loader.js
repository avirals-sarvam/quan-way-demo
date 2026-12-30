/* Quan Way - Eager module loader.
   Loads every view module on DOMContentLoaded so switching tabs never shows a
   blank section. Works in local and static-export modes. */
(function () {
  "use strict";

  var base = window.QUANWAY_STATIC === true ? "" : "/static/";
  var modules = [
    { selector: "#leaderboard", src: "leaderboard.js" },
    { selector: "#hndl", src: "hndl.js" },
    { selector: "#copilot", src: "copilot.js" },
    { selector: "#watcher", src: "watcher.js" },
    { selector: "#intelligence", src: "intelligence.js" },
    { selector: "#agent-trace", src: "trace.js" },
    { selector: "#patches", src: "patches.js" },
    { selector: "#github-action", src: "action.js" }
  ];
  var loaded = {};

  function load(entry) {
    if (!entry || loaded[entry.src]) return;
    loaded[entry.src] = true;
    var script = document.createElement("script");
    script.src = base + entry.src;
    script.async = false;
    script.textContent = "";
    document.head.appendChild(script);
  }

  function init() {
    for (var i = 0; i < modules.length; i++) load(modules[i]);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
