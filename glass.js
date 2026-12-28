/* Quan Way - Liquid Glass behavior layer.
   CSP-safe: no inline style attributes, no HTML string injection, no external
   resources. Every feature is progressive enhancement and degrades to visible,
   usable content. */
(function () {
  "use strict";

  var STORAGE_KEY = "quanway-glass";
  var GLASS_ON = "on";
  var GLASS_OFF = "off";

  function safeSupports(property, value) {
    try {
      return typeof CSS !== "undefined" &&
        typeof CSS.supports === "function" &&
        CSS.supports(property, value);
    } catch (err) {
      return false;
    }
  }

  function safeMatchMedia(query) {
    try {
      return typeof window.matchMedia === "function" ? window.matchMedia(query) : null;
    } catch (err) {
      return null;
    }
  }

  var supportsBackdrop = safeSupports("backdrop-filter", "blur(1px)") ||
    safeSupports("-webkit-backdrop-filter", "blur(1px)");
  var supportsRefract = safeSupports("backdrop-filter", "url(#liquid-lens)");

  var motionQuery = safeMatchMedia("(prefers-reduced-motion: reduce)");
  var reducedMotion = !!(motionQuery && motionQuery.matches);

  var transparencyQuery = safeMatchMedia("(prefers-reduced-transparency: reduce)");
  var reducedTransparency = !!(transparencyQuery && transparencyQuery.matches);

  function readStoredState() {
    try {
      var value = window.localStorage.getItem(STORAGE_KEY);
      return value === GLASS_ON || value === GLASS_OFF ? value : null;
    } catch (err) {
      return null;
    }
  }

  function writeStoredState(state) {
    try {
      window.localStorage.setItem(STORAGE_KEY, state);
    } catch (err) {
      /* Storage can be unavailable (private mode, file://); the toggle still works. */
    }
  }

  function applyGlassState(state, persist) {
    var root = document.documentElement;
    root.dataset.glass = state;
    var toggle = document.getElementById("glass-toggle");
    if (toggle) {
      var isOn = state === GLASS_ON;
      toggle.setAttribute("aria-pressed", isOn ? "true" : "false");
      toggle.textContent = isOn ? "Glass: on" : "Glass: off";
    }
    if (persist) {
      writeStoredState(state);
    }
  }

  function initialGlassState() {
    if (!supportsBackdrop) {
      return GLASS_OFF;
    }
    var stored = readStoredState();
    if (stored) {
      return stored;
    }
    return reducedTransparency ? GLASS_OFF : GLASS_ON;
  }

  function setupToggle() {
    var toggle = document.getElementById("glass-toggle");
    if (!toggle) {
      return;
    }
    toggle.addEventListener("click", function () {
      var current = document.documentElement.dataset.glass === GLASS_ON ? GLASS_ON : GLASS_OFF;
      applyGlassState(current === GLASS_ON ? GLASS_OFF : GLASS_ON, true);
    });
  }

  function setupPointerIllumination() {
    document.addEventListener("pointermove", function (event) {
      var target = event.target;
      if (!target || typeof target.closest !== "function") {
        return;
      }
      var el = target.closest(".glass-interactive");
      if (!el) {
        return;
      }
      var rect = el.getBoundingClientRect();
      el.style.setProperty("--mx", (event.clientX - rect.left) + "px");
      el.style.setProperty("--my", (event.clientY - rect.top) + "px");
    }, { passive: true });
  }

  function setupReveal() {
    if (reducedMotion || typeof IntersectionObserver !== "function") {
      return;
    }
    var panels = document.querySelectorAll("main > .panel, main > .evidence-group > .panel");
    if (!panels.length) {
      return;
    }
    var viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
    var observer = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      }
    }, { threshold: 0.01 });

    for (var i = 0; i < panels.length; i++) {
      var panel = panels[i];
      panel.classList.add("reveal");
      var rect = panel.getBoundingClientRect();
      if (rect.top < viewportHeight && rect.bottom > 0) {
        panel.classList.add("is-visible");
      } else {
        observer.observe(panel);
      }
    }
  }

  function setupScrolledHeader() {
    var topbar = document.querySelector(".topbar");
    if (!topbar) {
      return;
    }
    var sentinel = document.querySelector(".scroll-sentinel");
    if (sentinel && typeof IntersectionObserver === "function") {
      var observer = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          topbar.classList.toggle("scrolled", !entries[i].isIntersecting);
        }
      }, { threshold: 0 });
      observer.observe(sentinel);
      return;
    }
    var update = function () {
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      topbar.classList.toggle("scrolled", y > 8);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
  }

  function setupMotionPreference() {
    if (!motionQuery) {
      return;
    }
    var onChange = function (event) {
      reducedMotion = !!event.matches;
      if (reducedMotion) {
        var pending = document.querySelectorAll(".reveal:not(.is-visible)");
        for (var i = 0; i < pending.length; i++) {
          pending[i].classList.add("is-visible");
        }
      }
    };
    if (typeof motionQuery.addEventListener === "function") {
      motionQuery.addEventListener("change", onChange);
    } else if (typeof motionQuery.addListener === "function") {
      motionQuery.addListener(onChange);
    }
  }

  function init() {
    if (supportsRefract) {
      document.documentElement.classList.add("refract-ok");
    }
    applyGlassState(initialGlassState(), false);
    setupToggle();
    setupPointerIllumination();
    setupReveal();
    setupScrolledHeader();
    setupMotionPreference();
    /* iOS only applies :active styles when a touchstart listener exists. */
    document.addEventListener("touchstart", function () {}, { passive: true });
  }

  window.QuanWayGlass = {
    withTransition: function (fn) {
      if (typeof fn !== "function") {
        return undefined;
      }
      if (document.startViewTransition && !reducedMotion) {
        try {
          return document.startViewTransition(fn);
        } catch (err) {
          return fn();
        }
      }
      return fn();
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
