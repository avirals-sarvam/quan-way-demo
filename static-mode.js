"use strict";
window.QUANWAY_STATIC = true;
(function () {
  var DISMISS_KEY = "quanway-static-banner-dismissed";
  function wasDismissed() {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === "1";
    } catch (err) {
      return false;
    }
  }
  function rememberDismissed() {
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch (err) {
      /* Storage can be unavailable; the bar still closes for this page view. */
    }
  }
  function addBanner() {
    var main = document.getElementById("main");
    if (!main || wasDismissed()) return;
    var banner = document.createElement("div");
    banner.className = "static-banner glass";
    banner.setAttribute("role", "note");
    var text = document.createElement("span");
    text.className = "static-banner-text";
    text.textContent = "Public static demo: recorded previews, no live scans.";
    var close = document.createElement("button");
    close.type = "button";
    close.className = "static-banner-close";
    close.setAttribute("aria-label", "Dismiss demo notice");
    close.setAttribute("title", "Dismiss demo notice");
    close.textContent = "\u00d7";
    close.addEventListener("click", function () {
      banner.hidden = true;
      rememberDismissed();
    });
    banner.appendChild(text);
    banner.appendChild(close);
    main.insertBefore(banner, main.firstChild);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", addBanner);
  } else {
    addBanner();
  }
})();
