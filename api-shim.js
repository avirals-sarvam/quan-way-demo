
"use strict";
(function () {
  var STATIC = {
    "/api/overview": "data/overview.json",
    "/api/leaderboard": "data/leaderboard.json",
    "/api/state-of-readiness": "data/state-of-readiness.json",
    "/api/scorecards": "data/scorecards.json",
    "/api/hndl": "data/hndl.json",
    "/api/agent-trace": "data/agent-trace.json",
    "/api/agent-trace/summary": "data/agent-trace-summary.json",
    "/api/self-improve": "data/self-improve.json",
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
    "/api/copilot/command": "data/copilot-replay.json",
    "/api/audit": "data/audit-replay.json",
    "/api/live-scan": "data/live-scan-replay.json",
    "/api/fix-loop": "data/fix-loop-replay.json",
    "/api/fix-loop/proof": "data/proof-replay.json",
    "/api/fix-loop/prove": "data/universal-proof-replay.json"
  };
  var LIVE_ONLY = [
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
  function normalizeGithubUrl(raw) {
    if (typeof raw !== "string") return null;
    var text = raw.trim();
    if (!text || text.length > 300) return null;
    if (/[\s\x00-\x1f\x7f]/.test(text)) return null;
    var q = text.indexOf("?");
    if (q !== -1) text = text.slice(0, q);
    var h = text.indexOf("#");
    if (h !== -1) text = text.slice(0, h);
    if (!text) return null;
    var rest = text;
    var scheme = text.indexOf("://");
    if (scheme !== -1) {
      var proto = text.slice(0, scheme).toLowerCase();
      if (proto !== "http" && proto !== "https") return null;
      rest = text.slice(scheme + 3);
    }
    if (rest.charAt(0) === "/") return null;
    var slash = rest.indexOf("/");
    if (slash === -1) return null;
    var authority = rest.slice(0, slash);
    var path = rest.slice(slash + 1);
    if (authority.indexOf("@") !== -1 || authority.indexOf(":") !== -1) return null;
    var host = authority.toLowerCase();
    if (host.indexOf("www.") === 0) host = host.slice(4);
    if (host !== "github.com") return null;
    var segments = path.split("/").filter(function (part) { return part.length > 0; });
    if (segments.length < 2) return null;
    var owner = segments[0];
    var repo = segments[1];
    if (repo.slice(-4) === ".git") repo = repo.slice(0, -4);
    var parts = [owner, repo];
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (!seg || seg.length > 100) return null;
      if (seg.charAt(0) === "-" || seg === "." || seg.indexOf("..") !== -1) return null;
      if (!/^[A-Za-z0-9_.-]+$/.test(seg)) return null;
    }
    return "https://github.com/" + owner + "/" + repo;
  }
  function normalizeText(text) {
    return String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
  var STOPWORDS = {
    a: 1, an: 1, the: 1, is: 1, are: 1, was: 1, were: 1, be: 1, been: 1, being: 1, am: 1,
    do: 1, does: 1, did: 1, has: 1, have: 1, had: 1, what: 1, which: 1, who: 1, whom: 1,
    whose: 1, where: 1, when: 1, why: 1, how: 1, many: 1, much: 1, there: 1, here: 1,
    of: 1, to: 1, for: 1, in: 1, on: 1, at: 1, by: 1, with: 1, from: 1, and: 1, or: 1,
    but: 1, not: 1, no: 1, yes: 1, please: 1, can: 1, could: 1, would: 1, should: 1,
    will: 1, shall: 1, may: 1, might: 1, must: 1, i: 1, me: 1, my: 1, we: 1, our: 1,
    you: 1, your: 1, it: 1, its: 1, this: 1, that: 1, these: 1, those: 1, s: 1
  };
  function meaningfulTokens(text) {
    return normalizeText(text).split(" ").filter(function (token) {
      return token && !STOPWORDS[token];
    });
  }
  function matchCopilotQuery(queries, text, confirmed) {
    var target = normalizeText(text);
    var targetMeaningful = meaningfulTokens(text);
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
        var a = targetMeaningful;
        var b = meaningfulTokens(q.text);
        if (!a.length) a = target.split(" ").filter(Boolean);
        if (!b.length) b = qText.split(" ").filter(Boolean);
        var overlap = 0;
        for (var j = 0; j < a.length; j++) if (b.indexOf(a[j]) !== -1) overlap++;
        var ratio = a.length && b.length ? overlap / Math.max(a.length, b.length) : 0;
        if (overlap >= 2 && ratio >= 0.5) score = Math.round(ratio * 60);
        else if (overlap >= 1 && ratio >= 0.75) score = Math.round(ratio * 60);
      }
      if (score > 0 && (q.confirmed === true) === (confirmed === true)) score += 10;
      if (score > bestScore) { bestScore = score; best = q; }
    }
    return bestScore >= 40 ? best : null;
  }
  function copilotAnswer(text, speech) {
    return {
      schema_version: "quanway.copilot.v1",
      source: "text",
      input_text: text,
      normalized_text: text,
      action: { type: "answer", params: {} },
      speech: speech,
      display: speech,
      ui: null,
      router: { model: "sarvam-105b", mode: "offline", fallback: true },
      needs_confirmation: false,
      policy: { decision: "allow", reason: "read-only action" },
      redaction: { counts: {}, redacted: false },
      injection_flags: []
    };
  }
  function dynamicLeaderboardAnswer(text) {
    var low = normalizeText(text);
    if (!low) return Promise.resolve(null);
    var wantsRank = /\b(?:most|highest|top|max|maximum|lowest|least|worst|best|largest|smallest)\b/.test(low);
    var hasRepoWord = /\b(?:repo|repos|repository|repositories)\b/.test(low);
    var metric = null;
    if (/\bblockers?\b/.test(low)) metric = "blockers_count";
    else if (/\bfindings?\b/.test(low)) metric = "findings_count";
    else if (/\bscore\b/.test(low)) metric = "score";
    var category = null;
    if (/\bindia stack\b/.test(low)) category = "india_stack";
    else if (/\bpublic oss\b/.test(low)) category = "public_oss";
    var wantsSummary = /\b(?:how many|count|counts|total|summary|overview|average|avg|mean)\b/.test(low);
    var wantsReady = /\bready\b/.test(low);
    var wantsBlocked = /\bblocked\b/.test(low);
    var wantsTopRules = /\b(?:top|most common)\b/.test(low) && /\bblockers?\b/.test(low);
    if (!wantsRank && !wantsSummary && !wantsReady && !wantsBlocked && !wantsTopRules) {
      return Promise.resolve(null);
    }
    return loadReplay("data/leaderboard.json").then(function (lb) {
      var entries = (lb && lb.entries) || [];
      var summary = (lb && lb.summary) || {};
      if (wantsRank && metric && (hasRepoWord || /\bwhich\b/.test(low)) && !wantsTopRules) {
        var wantsLow = /\b(?:lowest|least|worst|smallest|minimum|min)\b/.test(low);
        var pool = entries.filter(function (e) {
          if (!e || typeof e.id !== "string") return false;
          if (category && e.category !== category) return false;
          if (metric === "score" && typeof e.score !== "number") return false;
          return true;
        });
        if (pool.length) {
          pool.sort(function (a, b) {
            var av = typeof a[metric] === "number" ? a[metric] : -1;
            var bv = typeof b[metric] === "number" ? b[metric] : -1;
            return wantsLow ? av - bv : bv - av;
          });
          var top = pool[0];
          var label = metric === "blockers_count" ? "blockers" : metric === "findings_count" ? "findings" : "score";
          var scope = category === "india_stack" ? "India Stack " : category === "public_oss" ? "public OSS " : "";
          var dir = metric === "score" ? (wantsLow ? "lowest" : "highest") : (wantsLow ? "fewest" : "most");
          var speech = top.id + " has the " + dir + " " + scope + label + " (" + top[metric] + ").";
          var next = pool.slice(1, 4).map(function (e) { return e.id + " (" + e[metric] + ")"; });
          if (next.length) speech += " Next: " + next.join(", ") + ".";
          return copilotAnswer(text, speech);
        }
      }
      if (wantsTopRules) {
        var rules = (summary.top_blockers || []).slice(0, 8).map(function (item) {
          return item.rule_id + " (" + item.count + ")";
        });
        if (rules.length) return copilotAnswer(text, "Top blocker rules: " + rules.join(", ") + ".");
      }
      if (wantsReady && !wantsBlocked) {
        var readyIds = entries.filter(function (e) { return e && e.decision === "READY"; }).map(function (e) { return e.id; });
        return copilotAnswer(text, readyIds.length + " repos are READY: " + readyIds.join(", ") + ".");
      }
      if (wantsBlocked && !wantsReady) {
        var blockedEntries = entries.filter(function (e) { return e && e.decision === "BLOCKED"; });
        var names = blockedEntries.slice(0, 6).map(function (e) { return e.id + " (score " + e.score + ")"; });
        var tail = blockedEntries.length > 6 ? ", and " + (blockedEntries.length - 6) + " more." : ".";
        return copilotAnswer(text, blockedEntries.length + " repos are BLOCKED: " + names.join(", ") + tail);
      }
      if (wantsSummary || (wantsReady && wantsBlocked)) {
        var total = summary.total_repos;
        var scanned = summary.scanned_repos;
        var ready = summary.ready_count;
        var blocked = summary.blocked_count;
        var avg = summary.average_score;
        return copilotAnswer(text, total + " repos: " + scanned + " scanned, " + ready + " READY, " + blocked + " BLOCKED, " + summary.catalog_only_count + " catalog_only; average score " + (avg === null || avg === undefined ? "n/a" : avg) + ".");
      }
      return null;
    }).catch(function () { return null; });
  }
  function buildLiveScanPreview(detail, repoId, url) {
    var repo = (detail && detail.repo) || {};
    var report = (detail && detail.report) || {};
    var findings = Array.isArray(report.findings) ? report.findings : [];
    var blockers = Array.isArray(report.blockers) ? report.blockers : [];
    var parts = repoId.split("/");
    return {
      available: true,
      replay: true,
      status: "ok",
      repo: {
        id: repoId,
        url: url || repo.url || ("https://github.com/" + repoId),
        owner: parts[0] || "",
        name: parts[1] || repoId,
        commit: repo.commit || null
      },
      decision: report.release_decision || "UNKNOWN",
      score: report.score === undefined ? null : report.score,
      blockers_count: blockers.length,
      findings_count: findings.length,
      summary: report.summary || {},
      findings: findings,
      blockers: blockers,
      blast_radius: detail.blast_radius || null,
      duration_ms: 0,
      limits: { max_files: 0, max_bytes: 0 },
      note: "Static demo: recorded live-scan preview from the saved audit report. Run the local dashboard to scan a new repository."
    };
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
    if (path === "/api/audit" && method !== "GET") {
      return readJsonBody(input, init).then(function (body) {
        var repoId = body && typeof body.repo_id === "string" ? body.repo_id : "";
        return loadReplay(REPLAY[path]).then(function (replay) {
          var entry = replay && replay.repos && replay.repos[repoId];
          if (entry) return jsonResponse(entry, 200);
          return jsonResponse({
            available: true,
            replay: true,
            repo_id: repoId,
            decision: "UNKNOWN",
            score: null,
            blockers_count: 0,
            findings_count: 0,
            note: "Static demo: no recorded audit for " + repoId + ". Run the local dashboard to audit it."
          }, 200);
        });
      }).catch(function () {
        return jsonResponse({ available: true, replay: true, repo_id: "", decision: "UNKNOWN", score: null, note: "Static demo: recorded audit preview is unavailable." }, 200);
      });
    }
    if (path === "/api/live-scan" && method !== "GET") {
      return readJsonBody(input, init).then(function (body) {
        var rawUrl = body && typeof body.url === "string" ? body.url.trim() : "";
        var canonical = normalizeGithubUrl(rawUrl);
        if (!canonical) {
          return jsonResponse({ error: "bad_request", detail: "only public GitHub repository URLs like https://github.com/<owner>/<repo> are accepted" }, 400);
        }
        var repoId = canonical.slice("https://github.com/".length);
        function fetchRepoDetail(id) {
          var safe = String(id || "").replace(/[^A-Za-z0-9._-]/g, "-");
          return realFetch("data/repos/" + safe + ".json").then(function (response) {
            if (!response.ok) throw new Error("HTTP " + response.status);
            return response.json();
          });
        }
        function matchRepoByUrl() {
          return loadReplay("data/overview.json").then(function (overview) {
            var repos = (overview && overview.repos) || [];
            var wanted = canonical.toLowerCase();
            for (var i = 0; i < repos.length; i++) {
              var repo = repos[i] || {};
              var repoUrl = typeof repo.url === "string" ? repo.url.trim().toLowerCase() : "";
              if (repoUrl === wanted) return repo.id || null;
              if (typeof repo.id === "string" && repo.id.toLowerCase() === repoId.toLowerCase()) return repo.id;
            }
            return null;
          }).catch(function () { return null; });
        }
        return fetchRepoDetail(repoId).then(function (detail) {
          return { detail: detail, id: repoId };
        }).catch(function () {
          return matchRepoByUrl().then(function (matchedId) {
            if (!matchedId) throw new Error("not_in_allowlist");
            return fetchRepoDetail(matchedId).then(function (detail) {
              return { detail: detail, id: matchedId };
            });
          });
        }).then(function (found) {
          return jsonResponse(buildLiveScanPreview(found.detail, found.id, canonical), 200);
        }).catch(function () {
          return loadReplay(REPLAY[path]).then(function (preview) {
            var copy = JSON.parse(JSON.stringify(preview || {}));
            copy.replay = true;
            copy.note = "Static demo: recorded preview. " + repoId + " is not in the recorded allowlist; run the local dashboard for a live scan.";
            return jsonResponse(copy, 200);
          });
        });
      }).catch(function () {
        return jsonResponse({ available: false, replay: true, error: "replay_missing", detail: "Recorded live-scan preview is unavailable." }, 200);
      });
    }
    if (path === "/api/fix-loop/bundle") {
      var query = url.indexOf("?") !== -1 ? url.slice(url.indexOf("?") + 1) : "";
      var params = {};
      query.split("&").forEach(function (pair) {
        if (!pair) return;
        var parts = pair.split("=");
        params[decodeURIComponent(parts[0] || "")] = decodeURIComponent(parts[1] || "");
      });
      var bundleTarget = params.target || params.repo_id || "legacy-go-jwt-service";
      var bundleInject = params.inject_downgrade === "1" || params.inject_downgrade === "true";
      var bundleKey = (bundleTarget === "ondc-crypto-sdk-go" || bundleTarget === "ONDC-Official/ondc-crypto-sdk-go") ? "ondc-crypto-sdk-go" : "legacy-go-jwt-service";
      var bundleFile = "data/bundles/quanway-proof-" + bundleKey + (bundleInject ? "-downgrade" : "") + ".zip";
      return realFetch(bundleFile, init);
    }
    if (path === "/api/fix-loop/proof") {
      return readJsonBody(input, init).then(function (body) {
        var repoId = body && typeof body.repo_id === "string" ? body.repo_id.trim() : "";
        var target = body && typeof body.target === "string" ? body.target.trim() : "";
        var inject = !!(body && body.inject_downgrade === true);
        var key = repoId || target || "legacy-go-jwt-service";
        return loadReplay(REPLAY[path]).then(function (replay) {
          var bucket = inject ? replay && replay.downgrade : replay && replay.clean;
          var entry = bucket && bucket[key];
          if (!entry && (key === "legacy-go-jwt-service" || key === "golang-jwt/jwt")) {
            entry = bucket && bucket["legacy-go-jwt-service"];
          }
          if (!entry && (key === "ondc-crypto-sdk-go" || key === "ONDC-Official/ondc-crypto-sdk-go")) {
            entry = bucket && bucket["ondc-crypto-sdk-go"];
          }
          if (!entry) {
            return jsonResponse({ error: "replay_missing", replay: true, detail: "Static demo: no recorded post-fix proof replay for " + key + "." }, 200);
          }
          var copy = JSON.parse(JSON.stringify(entry));
          copy.replay = true;
          copy.inject_downgrade = inject;
          return jsonResponse(copy, 200);
        });
      }).catch(function () {
        return jsonResponse({ error: "replay_missing", replay: true, detail: "Recorded post-fix proof replay is unavailable." }, 200);
      });
    }
    if (path === "/api/fix-loop/prove") {
      return readJsonBody(input, init).then(function (body) {
        var repoId = body && typeof body.repo_id === "string" ? body.repo_id.trim() : "";
        var url = body && typeof body.url === "string" ? body.url.trim() : "";
        var key = repoId || url || "default";
        return loadReplay(REPLAY[path]).then(function (replay) {
          var entry = replay && replay.repos && replay.repos[key];
          if (!entry && url) {
            var canonical = normalizeGithubUrl(url);
            if (canonical) {
              var id = canonical.slice("https://github.com/".length);
              entry = replay && replay.repos && replay.repos[id];
            }
          }
          if (!entry) entry = replay && replay.default;
          if (!entry) {
            return jsonResponse({ error: "replay_missing", replay: true, detail: "Static demo: no recorded universal proof replay for " + key + "." }, 200);
          }
          var copy = JSON.parse(JSON.stringify(entry));
          copy.replay = true;
          copy.note = "Static demo: recorded universal fix-and-prove validation. Run the local dashboard to execute it live.";
          return jsonResponse(copy, 200);
        });
      }).catch(function () {
        return jsonResponse({ error: "replay_missing", replay: true, detail: "Recorded universal proof replay is unavailable." }, 200);
      });
    }
    if (path === "/api/fix-loop") {
      return loadReplay(REPLAY[path]).then(function (replay) {
        if (method === "GET") {
          var live = replay && replay.live;
          if (live) return jsonResponse(live, 200);
          return jsonResponse({ available: false, replay: true, needs_run: true, message: "Recorded fix-and-retest replay is unavailable." }, 200);
        }
        return readJsonBody(input, init).then(function (body) {
          var repoId = body && typeof body.repo_id === "string" ? body.repo_id.trim() : "";
          var target = body && typeof body.target === "string" ? body.target.trim() : "";
          var key = repoId || target || "legacy-go-jwt-service";
          var entry = replay && replay.repos && replay.repos[key];
          if (!entry && (key === "legacy-go-jwt-service" || key === "golang-jwt/jwt")) entry = replay && replay.live;
          if (!entry) {
            return jsonResponse({ error: "replay_missing", replay: true, detail: "Static demo: no recorded fix-and-retest replay for " + key + "." }, 200);
          }
          return jsonResponse(entry, 200);
        });
      }).catch(function () {
        return jsonResponse({ error: "replay_missing", replay: true, detail: "Recorded fix-and-retest replay is unavailable." }, 200);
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
          return dynamicLeaderboardAnswer(text).then(function (dynamic) {
            if (dynamic) return jsonResponse(dynamic, 200);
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
