/* Quan Way - Lazy module loader.
   Loads below-the-fold feature modules when their section approaches the
   viewport. Works in local and static-export modes. */
(function () {
  "use strict";

  var base = window.QUANWAY_STATIC === true ? "" : "/static/";
  var modules = [
    { selector: "#leaderboard", src: "leaderboard.js" },
    { selector: "#hndl", src: "hndl.js" },
    { selector: "#agent-trace", src: "trace.js" },
    { selector: "#patches", src: "patches.js" },
    { selector: "#github-action", src: "action.js" }
  ];
  var loaded = {};
  var observer = null;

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
    if (typeof IntersectionObserver !== "function") {
      for (var i = 0; i < modules.length; i++) load(modules[i]);
      return;
    }
    observer = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        var target = entries[i].target;
        load(target._lazyModule);
        observer.unobserve(target);
      }
    }, { rootMargin: "400px 0px" });
    for (var j = 0; j < modules.length; j++) {
      var el = document.querySelector(modules[j].selector);
      if (!el) continue;
      el._lazyModule = modules[j];
      observer.observe(el);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
