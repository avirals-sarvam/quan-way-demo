"use strict";

(function () {
  const REDUCED_MOTION = typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const STEPS = [
    {
      target: "#live-scan",
      title: "Live scan",
      text: "Paste any public GitHub repo. Quan Way clones it read-only, scans crypto usage, maps the blast radius, and returns READY or BLOCKED with named blockers.",
      duration: 8,
    },
    {
      target: "#leaderboard",
      title: "India Stack leaderboard",
      text: "Pinned repositories ranked READY first, then BLOCKED by score. Every row links to a shareable scorecard SVG.",
      duration: 8,
    },
    {
      target: "#hndl",
      title: "Harvest Now, Decrypt Later",
      text: "Watch an adversary capture today's traffic, store it, and wait for a quantum computer. Toggle migration to see ML-KEM-768 and ML-DSA-65 hold.",
      duration: 8,
    },
    {
      target: "#pq-lab",
      title: "Post-quantum lab",
      text: "Real Go 1.27 benchmarks for ML-KEM and ML-DSA, size comparisons, and before/after migration diffs.",
      duration: 8,
    },
    {
      target: "#policy-lab",
      title: "Policy lab",
      text: "Sabotage the release policy and watch Quint model-check it, returning a counterexample for every weakened invariant.",
      duration: 8,
    },
    {
      target: "#agent-trace",
      title: "Agent trace",
      text: "A real Sarvam Code thread replayed event by event: agent graph, token usage, and INR versus US-agent cost savings.",
      duration: 8,
    },
    {
      target: "#patches",
      title: "Migration patches",
      text: "Downloadable unified diffs for the real ONDC crypto SDK and the clearly labeled legacy Go JWT fixture.",
      duration: 6,
    },
    {
      target: "#github-action",
      title: "GitHub Action",
      text: "Drop Quan Way into CI with a composite action. Scan on every pull request, upload SARIF, and fail only when you choose.",
      duration: 6,
    },
  ];

  const TOTAL_DURATION = STEPS.reduce(function (sum, step) { return sum + step.duration; }, 0);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  const state = {
    active: false,
    index: 0,
    stepElapsed: 0,
    timerId: null,
    lastTick: 0,
    previousFocus: null,
    spotlight: null,
    overlay: null,
    card: null,
    rafId: null,
    repositionTimer: null,
  };

  function getCard() {
    return document.getElementById("tour-card");
  }

  function getOverlay() {
    return document.getElementById("tour-overlay");
  }

  function ensureSpotlight() {
    if (state.spotlight) return state.spotlight;
    const overlay = getOverlay();
    const spot = el("div", "tour-spotlight");
    spot.setAttribute("aria-hidden", "true");
    spot.hidden = true;
    if (overlay) overlay.appendChild(spot);
    else document.body.appendChild(spot);
    state.spotlight = spot;
    return spot;
  }

  function updateProgress() {
    const progress = document.getElementById("tour-progress");
    if (!progress) return;
    let elapsed = 0;
    for (let i = 0; i < state.index; i++) elapsed += STEPS[i].duration;
    elapsed += Math.min(state.stepElapsed, STEPS[state.index].duration);
    const pct = clamp((elapsed / TOTAL_DURATION) * 100, 0, 100);

    if (progress.tagName === "PROGRESS") {
      progress.max = TOTAL_DURATION;
      progress.value = elapsed;
      progress.setAttribute("aria-valuetext", Math.round(pct) + "% of " + TOTAL_DURATION + "-second tour");
    } else {
      progress.setAttribute("role", "progressbar");
      progress.setAttribute("aria-valuemin", "0");
      progress.setAttribute("aria-valuemax", "100");
      progress.setAttribute("aria-valuenow", String(Math.round(pct)));
      progress.setAttribute("aria-valuetext", Math.round(pct) + "% of " + TOTAL_DURATION + "-second tour");
      let fill = progress.querySelector(".tour-progress-fill");
      if (!fill) {
        clear(progress);
        fill = el("div", "tour-progress-fill");
        progress.appendChild(fill);
      }
      fill.style.setProperty("width", pct.toFixed(1) + "%");
    }
  }

  function positionNow() {
    if (!state.active) return;
    const card = state.card || getCard();
    const overlay = state.overlay || getOverlay();
    const spot = ensureSpotlight();
    if (!card) return;

    const step = STEPS[state.index];
    const target = step && step.target ? document.querySelector(step.target) : null;
    ensureView(target);
    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = window.innerHeight || document.documentElement.clientHeight || 768;
    const cardW = card.offsetWidth || 360;
    const cardH = card.offsetHeight || 200;

    if (target) {
      const rect = target.getBoundingClientRect();
      const pad = 10;
      const top = clamp(rect.top - pad, 8, Math.max(8, vh - 8));
      const left = clamp(rect.left - pad, 8, Math.max(8, vw - 8));
      const width = clamp(rect.width + pad * 2, 0, Math.max(0, vw - left - 8));
      const height = clamp(rect.height + pad * 2, 0, Math.max(0, vh - top - 8));
      spot.hidden = false;
      spot.classList.add("is-visible");
      spot.style.setProperty("top", top.toFixed(1) + "px");
      spot.style.setProperty("left", left.toFixed(1) + "px");
      spot.style.setProperty("width", width.toFixed(1) + "px");
      spot.style.setProperty("height", height.toFixed(1) + "px");

      if (vw < 720) {
        card.style.setProperty("left", "16px");
        card.style.setProperty("right", "16px");
        card.style.setProperty("bottom", "16px");
        card.style.setProperty("top", "auto");
        card.style.setProperty("width", "auto");
      } else {
        card.style.removeProperty("right");
        card.style.removeProperty("bottom");
        card.style.setProperty("width", Math.min(380, vw - 24) + "px");
        const gap = 16;
        let cardTop = rect.bottom + gap;
        if (cardTop + cardH > vh - 12) cardTop = rect.top - cardH - gap;
        cardTop = clamp(cardTop, 12, Math.max(12, vh - cardH - 12));
        const cardLeft = clamp(rect.left, 12, Math.max(12, vw - cardW - 12));
        card.style.setProperty("top", cardTop.toFixed(1) + "px");
        card.style.setProperty("left", cardLeft.toFixed(1) + "px");
      }
    } else {
      spot.hidden = true;
      spot.classList.remove("is-visible");
      if (vw < 720) {
        card.style.setProperty("left", "16px");
        card.style.setProperty("right", "16px");
        card.style.setProperty("bottom", "16px");
        card.style.setProperty("top", "auto");
        card.style.setProperty("width", "auto");
      } else {
        card.style.removeProperty("right");
        card.style.removeProperty("bottom");
        card.style.setProperty("width", Math.min(380, vw - 24) + "px");
        card.style.setProperty("left", Math.max(12, (vw - cardW) / 2).toFixed(1) + "px");
        card.style.setProperty("top", Math.max(12, (vh - cardH) / 2).toFixed(1) + "px");
      }
    }

    if (overlay) overlay.classList.add("is-active");
  }

  function schedulePosition() {
    if (!state.active || state.rafId) return;
    state.rafId = window.requestAnimationFrame(function () {
      state.rafId = null;
      if (state.active) positionNow();
    });
  }

  function ensureView(target) {
    if (!target || typeof target.closest !== "function") return;
    const section = target.closest("[data-view]");
    const view = section ? section.getAttribute("data-view") : null;
    if (view && typeof window.QuanWayActivateView === "function") {
      window.QuanWayActivateView(view, { scroll: false });
    }
  }

  function goToStep(index) {
    if (!state.active) return;
    state.index = clamp(index, 0, STEPS.length - 1);
    state.stepElapsed = 0;
    const step = STEPS[state.index];

    const stepLabel = document.getElementById("tour-step-label");
    if (stepLabel) {
      stepLabel.textContent = "Step " + (state.index + 1) + " of " + STEPS.length + " \u00B7 " + step.duration + "s";
    }
    const title = document.getElementById("tour-title");
    if (title) title.textContent = step.title;
    const text = document.getElementById("tour-text");
    if (text) text.textContent = step.text;

    const prevBtn = document.getElementById("tour-prev");
    if (prevBtn) {
      prevBtn.disabled = state.index === 0;
      prevBtn.setAttribute("aria-label", "Previous tour step");
    }
    const nextBtn = document.getElementById("tour-next");
    if (nextBtn) {
      const last = state.index === STEPS.length - 1;
      nextBtn.textContent = last ? "Finish" : "Next";
      nextBtn.setAttribute("aria-label", last ? "Finish tour" : "Next tour step");
    }

    updateProgress();

    const target = step.target ? document.querySelector(step.target) : null;
    ensureView(target);
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({
        behavior: REDUCED_MOTION ? "auto" : "smooth",
        block: "center",
        inline: "nearest",
      });
    }

    positionNow();
    if (state.repositionTimer) clearTimeout(state.repositionTimer);
    state.repositionTimer = setTimeout(function () {
      state.repositionTimer = null;
      if (state.active) positionNow();
    }, REDUCED_MOTION ? 0 : 420);
  }

  function next() {
    if (!state.active) return;
    if (state.index >= STEPS.length - 1) {
      stop(true);
      return;
    }
    goToStep(state.index + 1);
  }

  function prev() {
    if (!state.active) return;
    if (state.index <= 0) {
      state.stepElapsed = 0;
      updateProgress();
      return;
    }
    goToStep(state.index - 1);
  }

  function tick() {
    if (!state.active) return;
    const now = typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    const delta = Math.max(0, now - state.lastTick);
    state.lastTick = now;
    state.stepElapsed += delta / 1000;
    const step = STEPS[state.index];
    if (state.stepElapsed >= step.duration) {
      if (state.index >= STEPS.length - 1) {
        stop(true);
        return;
      }
      goToStep(state.index + 1);
      return;
    }
    updateProgress();
  }

  function focusableInCard(card) {
    if (!card) return [];
    const nodes = card.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    const list = [];
    for (const node of nodes) {
      if (node.hidden) continue;
      if (node.offsetParent === null && node !== document.activeElement) continue;
      list.push(node);
    }
    return list;
  }

  function trapFocus(ev) {
    const card = state.card || getCard();
    if (!card) return;
    const focusables = focusableInCard(card);
    if (!focusables.length) {
      ev.preventDefault();
      card.focus({ preventScroll: true });
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (!card.contains(active)) {
      ev.preventDefault();
      first.focus({ preventScroll: true });
      return;
    }
    if (ev.shiftKey && active === first) {
      ev.preventDefault();
      last.focus({ preventScroll: true });
    } else if (!ev.shiftKey && active === last) {
      ev.preventDefault();
      first.focus({ preventScroll: true });
    }
  }

  function onKeydown(ev) {
    if (!state.active) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      stop(false);
      return;
    }
    if (ev.key === "Tab") {
      trapFocus(ev);
      return;
    }
    const card = state.card || getCard();
    const inCard = card && card.contains(document.activeElement);
    if (!inCard) return;
    if (ev.key === "ArrowRight") {
      ev.preventDefault();
      next();
    } else if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      prev();
    }
  }

  function start() {
    if (state.active) return;
    const card = getCard();
    const overlay = getOverlay();
    if (!card) return;

    state.active = true;
    state.index = 0;
    state.stepElapsed = 0;
    state.previousFocus = document.activeElement;
    state.card = card;
    state.overlay = overlay;

    if (overlay) {
      overlay.hidden = false;
      overlay.classList.add("is-active");
    }
    card.hidden = false;
    card.classList.add("is-active");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-labelledby", "tour-title");
    card.setAttribute("aria-describedby", "tour-text");
    if (!card.hasAttribute("tabindex")) card.setAttribute("tabindex", "-1");

    ensureSpotlight();

    document.addEventListener("keydown", onKeydown);
    window.addEventListener("resize", schedulePosition, { passive: true });
    window.addEventListener("scroll", schedulePosition, { passive: true });

    goToStep(0);

    state.lastTick = typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    state.timerId = setInterval(tick, 100);

    if (typeof card.focus === "function") {
      card.focus({ preventScroll: true });
    }
  }

  function stop(completed) {
    if (!state.active) return;
    state.active = false;

    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
    if (state.repositionTimer) {
      clearTimeout(state.repositionTimer);
      state.repositionTimer = null;
    }
    if (state.rafId) {
      window.cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }

    document.removeEventListener("keydown", onKeydown);
    window.removeEventListener("resize", schedulePosition);
    window.removeEventListener("scroll", schedulePosition);

    const card = state.card || getCard();
    const overlay = state.overlay || getOverlay();
    if (overlay) {
      overlay.classList.remove("is-active");
      overlay.hidden = true;
    }
    if (card) {
      card.classList.remove("is-active");
      card.hidden = true;
      card.style.removeProperty("top");
      card.style.removeProperty("left");
      card.style.removeProperty("right");
      card.style.removeProperty("bottom");
      card.style.removeProperty("width");
    }
    if (state.spotlight) {
      state.spotlight.classList.remove("is-visible");
      state.spotlight.hidden = true;
    }

    const previous = state.previousFocus;
    state.previousFocus = null;
    if (previous && document.contains(previous) && typeof previous.focus === "function") {
      previous.focus({ preventScroll: true });
    } else {
      const startBtn = document.getElementById("tour-start");
      if (startBtn && typeof startBtn.focus === "function") startBtn.focus({ preventScroll: true });
    }

    if (typeof CustomEvent === "function") {
      document.dispatchEvent(new CustomEvent("quanway:tour-end", { detail: { completed: !!completed } }));
    }
  }

  function init() {
    const nextBtn = document.getElementById("tour-next");
    if (nextBtn) {
      nextBtn.type = "button";
      nextBtn.addEventListener("click", next);
    }
    const prevBtn = document.getElementById("tour-prev");
    if (prevBtn) {
      prevBtn.type = "button";
      prevBtn.addEventListener("click", prev);
    }
    const skipBtn = document.getElementById("tour-skip");
    if (skipBtn) {
      skipBtn.type = "button";
      skipBtn.addEventListener("click", function () { stop(false); });
    }
    const closeBtn = document.getElementById("tour-close");
    if (closeBtn) {
      closeBtn.type = "button";
      closeBtn.addEventListener("click", function () { stop(false); });
    }

    document.addEventListener("click", function (ev) {
      const target = ev.target;
      if (!target || typeof target.closest !== "function") return;
      const trigger = target.closest("#tour-start, [data-tour-start]");
      if (!trigger) return;
      ev.preventDefault();
      start();
    });

    window.QuanWayTour = {
      start: start,
      stop: function () { stop(false); },
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
