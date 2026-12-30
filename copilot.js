"use strict";

(function () {
  var VIEW_NAMES = ["scan", "leaderboard", "labs", "copilot", "evidence"];

  var state = {
    status: null,
    statusPromise: null,
    lastReply: "",
    pendingText: "",
    recording: false,
    starting: false,
    busy: false,
    mediaRecorder: null,
    mediaStream: null,
    chunks: [],
    recognition: null,
    startedAt: 0,
    speakSeq: 0,
    audio: null,
    utterance: null
  };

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
    var node = document.getElementById("copilot-status");
    if (!node) return;
    node.textContent = message || "";
    node.className = "status-line" + (kind ? " is-" + kind : "");
  }

  function setMicState(pressed, label) {
    var mic = document.getElementById("copilot-mic");
    if (mic) {
      mic.setAttribute("aria-pressed", pressed ? "true" : "false");
      mic.textContent = label;
    }
    var top = document.getElementById("topbar-mic");
    if (top) {
      top.setAttribute("aria-pressed", pressed ? "true" : "false");
      top.textContent = pressed ? "Stop" : "Mic";
    }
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

  function chip(label, value) {
    var node = el("span", "meta-pill");
    node.textContent = label + ": " + value;
    return node;
  }

  function renderStatus() {
    var models = document.getElementById("copilot-models");
    var mode = document.getElementById("copilot-mode");
    if (!state.status) return;
    if (models) {
      models.textContent = state.status.models.stt + " / " + state.status.models.tts;
    }
    if (mode) {
      var cloud = state.status.key_configured && !state.status.local_only;
      mode.textContent = cloud ? "Sarvam cloud voice" : "browser speech fallback";
    }
  }

  function ensureStatus() {
    if (state.status) return Promise.resolve(state.status);
    if (!state.statusPromise) {
      state.statusPromise = fetchJson("/api/copilot/status")
        .then(function (payload) {
          state.status = payload;
          renderStatus();
          setStatus(
            payload.key_configured && !payload.local_only
              ? "Copilot ready with Sarvam Saaras v4 and Bulbul v4 Flash."
              : "Copilot ready in browser speech fallback mode (no Sarvam key or local-only).",
            ""
          );
          return payload;
        })
        .catch(function (err) {
          state.statusPromise = null;
          setStatus("Copilot status error: " + err.message, "error");
          return null;
        });
    }
    return state.statusPromise;
  }

  function renderLedger(summary) {
    var node = document.getElementById("copilot-ledger");
    if (!node) return;
    clear(node);
    if (!summary) return;
    var providers = summary.by_provider || {};
    var names = Object.keys(providers);
    var providerText = names.length
      ? names.map(function (name) {
          var info = providers[name] || {};
          var events = typeof info === "object" ? info.events : info;
          return name + " (" + (events || 0) + " events)";
        }).join(", ")
      : "none yet";
    node.textContent =
      "Data-flow ledger: " + (summary.total_events || 0) + " events, " +
      (summary.cloud_bytes || 0) + " cloud bytes, " + (summary.local_bytes || 0) +
      " local bytes. Providers: " + providerText + ". Metadata only; no payloads stored.";
  }

  function renderReply(payload) {
    var box = document.getElementById("copilot-reply");
    var confirmRow = document.getElementById("copilot-confirm-row");
    if (!box) return;
    clear(box);
    if (!payload) return;
    var speech = payload.speech || payload.display || payload.detail || payload.error || "";
    state.lastReply = speech;
    if (payload.transcript) {
      box.appendChild(el("p", "copilot-speech", "Heard: " + payload.transcript));
    }
    box.appendChild(el("p", "copilot-speech", speech));
    var meta = el("div", "copilot-meta");
    if (payload.action && payload.action.type) meta.appendChild(chip("action", payload.action.type));
    if (payload.policy && payload.policy.decision) meta.appendChild(chip("policy", payload.policy.decision));
    if (payload.redaction && payload.redaction.redacted) meta.appendChild(chip("redacted", "yes"));
    if (payload.injection_flags && payload.injection_flags.length) {
      meta.appendChild(chip("injection flags", payload.injection_flags.join(", ")));
    }
    if (payload.offline_fallback) meta.appendChild(chip("voice", "browser fallback"));
    if (payload.stt_model) meta.appendChild(chip("stt", payload.stt_model));
    box.appendChild(meta);
    if (confirmRow) confirmRow.hidden = !payload.needs_confirmation;
    if (payload.needs_confirmation) state.pendingText = payload.input_text || "";
  }

  function applyUiDirective(payload) {
    var ui = payload && payload.ui;
    if (!ui || typeof ui !== "object" || typeof ui.type !== "string") return;
    if (ui.type === "switch_tab") {
      if (typeof window.QuanWayActivateView === "function" && VIEW_NAMES.indexOf(ui.view) !== -1) {
        window.QuanWayActivateView(ui.view, { scroll: true });
        if (window.history && typeof window.history.replaceState === "function") {
          window.history.replaceState(null, "", "#" + ui.view);
        }
      }
      return;
    }
    if (ui.type === "open_repo") {
      if (typeof window.QuanWayOpenRepo === "function") window.QuanWayOpenRepo(ui.repo_id);
      return;
    }
    if (ui.type === "run_scan") {
      if (typeof window.QuanWayRunAudit === "function") window.QuanWayRunAudit(ui.repo_id);
      return;
    }
    if (ui.type === "live_scan") {
      if (typeof window.QuanWayLiveScan === "function") window.QuanWayLiveScan(ui.url);
      return;
    }
    if (ui.type === "open_section") {
      if (typeof window.QuanWayOpenSection === "function") window.QuanWayOpenSection(ui.element_id);
      return;
    }
    if (ui.type === "sabotage") {
      if (typeof window.QuanWaySabotage === "function") window.QuanWaySabotage(ui.mutation);
      return;
    }
  }

  function runCommand(text, confirmed) {
    if (state.busy) return Promise.resolve(null);
    state.busy = true;
    var body = { text: text, confirmed: confirmed === true };
    setStatus("Thinking...", "");
    return fetchJson("/api/copilot/command", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    })
      .then(function (payload) {
        state.busy = false;
        renderReply(payload);
        applyUiDirective(payload);
        setStatus(payload.needs_confirmation ? "Confirmation needed." : "Ready.", "");
        refreshLedger();
        if (payload.speech && !payload.needs_confirmation) speak(payload.speech);
        return payload;
      })
      .catch(function (err) {
        state.busy = false;
        setStatus("Copilot error: " + err.message, "error");
        return null;
      });
  }

  function refreshLedger() {
    return fetchJson("/api/copilot/ledger")
      .then(function (summary) {
        renderLedger(summary);
        return summary;
      })
      .catch(function () {
        return null;
      });
  }

  function stopSpeaking() {
    if (state.audio) {
      try {
        state.audio.pause();
        state.audio.currentTime = 0;
      } catch (err) {
        /* ignore */
      }
      state.audio = null;
    }
    if (typeof window.speechSynthesis !== "undefined" && typeof window.speechSynthesis.cancel === "function") {
      try {
        window.speechSynthesis.cancel();
      } catch (err) {
        /* ignore */
      }
    }
    state.utterance = null;
  }

  function browserSpeak(text) {
    if (!text || typeof window.speechSynthesis === "undefined") return false;
    try {
      stopSpeaking();
      var utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-IN";
      utterance.rate = 1.0;
      state.utterance = utterance;
      window.speechSynthesis.speak(utterance);
      return true;
    } catch (err) {
      return false;
    }
  }

  function playBase64(mime, base64) {
    try {
      stopSpeaking();
      var audio = new Audio("data:" + (mime || "audio/wav") + ";base64," + base64);
      state.audio = audio;
      var played = audio.play();
      if (played && typeof played.catch === "function") {
        played.catch(function () {});
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  function speak(text) {
    if (!text) return;
    var seq = ++state.speakSeq;
    stopSpeaking();
    ensureStatus().then(function (status) {
      if (seq !== state.speakSeq) return;
      var cloud = status && status.key_configured && !status.local_only;
      if (!cloud) {
        browserSpeak(text);
        return;
      }
      fetchJson("/api/copilot/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text })
      })
        .then(function (payload) {
          if (seq !== state.speakSeq) return;
          if (payload.audio_base64 && playBase64(payload.mime_type, payload.audio_base64)) return;
          browserSpeak(payload.text || text);
        })
        .catch(function () {
          if (seq !== state.speakSeq) return;
          browserSpeak(text);
        });
    });
  }

  function getRecognition() {
    var Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (typeof Ctor !== "function") return null;
    var rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    return rec;
  }

  function startBrowserRecognition() {
    if (state.recognition) {
      try {
        state.recognition.stop();
      } catch (err) {
        /* ignore */
      }
      state.recognition = null;
    }
    var rec = getRecognition();
    if (!rec) {
      setStatus("Browser speech recognition is not available in this browser.", "error");
      return;
    }
    state.recognition = rec;
    var handled = false;
    setMicState(true, "Listening...");
    setStatus("Listening with browser speech recognition...", "");
    rec.onresult = function (event) {
      if (handled) return;
      var transcript = "";
      if (event.results && event.results[0] && event.results[0][0]) {
        transcript = event.results[0][0].transcript || "";
      }
      var input = document.getElementById("copilot-input");
      if (input) input.value = transcript;
      if (!transcript) return;
      handled = true;
      try {
        rec.stop();
      } catch (err) {
        /* ignore */
      }
      runCommand(transcript, false);
    };
    rec.onerror = function (event) {
      handled = true;
      setStatus("Speech recognition error: " + (event.error || "unknown"), "error");
    };
    rec.onend = function () {
      if (state.recognition === rec) state.recognition = null;
      setMicState(false, "Speak");
    };
    try {
      rec.start();
    } catch (err) {
      state.recognition = null;
      setMicState(false, "Speak");
      setStatus("Could not start speech recognition.", "error");
    }
  }

  function stopRecording() {
    if (state.mediaRecorder && state.recording) {
      try {
        state.mediaRecorder.stop();
      } catch (err) {
        /* ignore */
      }
    }
  }

  function sendAudio(blob, durationS) {
    if (state.busy) return;
    state.busy = true;
    setMicState(false, "Speak");
    setStatus("Transcribing with Saaras v4...", "");
    var url = "/api/copilot/stt?mode=codemix&duration_s=" + encodeURIComponent(String(durationS || 0));
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": blob.type || "audio/webm" },
      body: blob
    })
      .then(function (response) {
        return response.json().then(function (payload) {
          return { ok: response.ok, payload: payload };
        });
      })
      .then(function (result) {
        state.busy = false;
        var payload = result.payload || {};
        if (!result.ok) {
          setStatus("STT error: " + (payload.error || "HTTP error"), "error");
          return;
        }
        if (payload.offline_fallback) {
          setStatus("Sarvam STT unavailable; switching to browser speech.", "");
          startBrowserRecognition();
          return;
        }
        renderReply(payload);
        applyUiDirective(payload);
        setStatus("Ready.", "");
        refreshLedger();
        if (payload.speech && !payload.needs_confirmation) speak(payload.speech);
      })
      .catch(function (err) {
        state.busy = false;
        setStatus("STT error: " + err.message, "error");
      });
  }

  function startRecording() {
    if (state.recording || state.starting) return;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function" || typeof window.MediaRecorder !== "function") {
      startBrowserRecognition();
      return;
    }
    state.starting = true;
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then(function (stream) {
        state.starting = false;
        if (state.recording) {
          stream.getTracks().forEach(function (track) { track.stop(); });
          return;
        }
        state.mediaStream = stream;
        state.chunks = [];
        var recorder = new MediaRecorder(stream);
        state.mediaRecorder = recorder;
        state.recording = true;
        state.startedAt = Date.now();
        setMicState(true, "Stop");
        setStatus("Recording... click Speak again to stop.", "");
        recorder.ondataavailable = function (event) {
          if (event.data && event.data.size > 0) state.chunks.push(event.data);
        };
        recorder.onstop = function () {
          state.recording = false;
          var durationS = (Date.now() - state.startedAt) / 1000;
          var blob = new Blob(state.chunks, { type: recorder.mimeType || "audio/webm" });
          if (state.mediaStream) {
            state.mediaStream.getTracks().forEach(function (track) { track.stop(); });
          }
          state.mediaStream = null;
          state.mediaRecorder = null;
          if (blob.size > 0) sendAudio(blob, durationS);
        };
        recorder.start();
      })
      .catch(function () {
        state.starting = false;
        startBrowserRecognition();
      });
  }

  function toggleMic() {
    if (state.recording) {
      stopRecording();
      return;
    }
    if (state.recognition) {
      try {
        state.recognition.stop();
      } catch (err) {
        /* ignore */
      }
      state.recognition = null;
      setMicState(false, "Speak");
      setStatus("Stopped listening.", "");
      return;
    }
    if (state.starting) return;
    ensureStatus().then(function (status) {
      var cloud = status && status.key_configured && !status.local_only;
      if (cloud) {
        startRecording();
      } else {
        startBrowserRecognition();
      }
    });
  }

  function init() {
    var form = document.getElementById("copilot-form");
    var input = document.getElementById("copilot-input");
    var mic = document.getElementById("copilot-mic");
    var speakBtn = document.getElementById("copilot-speak");
    var confirmBtn = document.getElementById("copilot-confirm");
    var cancelBtn = document.getElementById("copilot-cancel");
    if (!form) return;

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var text = input ? input.value.trim() : "";
      if (!text) {
        setStatus("Type a command first.", "error");
        return;
      }
      runCommand(text, false);
    });

    if (mic) mic.addEventListener("click", toggleMic);
    var topbarMic = document.getElementById("topbar-mic");
    if (topbarMic) {
      topbarMic.addEventListener("click", function () {
        if (window.QuanWayActivateView) {
          window.QuanWayActivateView("copilot", { scroll: true, target: "copilot" });
          if (window.history && typeof window.history.replaceState === "function") {
            window.history.replaceState(null, "", "#copilot");
          }
        }
        toggleMic();
      });
    }
    if (speakBtn) {
      speakBtn.addEventListener("click", function () {
        if (state.lastReply) speak(state.lastReply);
      });
    }
    if (confirmBtn) {
      confirmBtn.addEventListener("click", function () {
        var text = state.pendingText || (input ? input.value.trim() : "");
        if (text) runCommand(text, true);
      });
    }
    if (cancelBtn) {
      cancelBtn.addEventListener("click", function () {
        var row = document.getElementById("copilot-confirm-row");
        if (row) row.hidden = true;
        state.pendingText = "";
        setStatus("Cancelled.", "");
      });
    }

    (window.QuanWayWhenVisible || function (v, fn) { fn(); })("copilot", function () {
      ensureStatus();
      refreshLedger();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
