/* ==========================================================================
   OpticReset — Part 5: 20-Second Screen Fatigue Check & Viral Share Card Engine
   File: js/fatigue-test.js
   Exposes: window.OpticFatigueTest
   • Eye-safe curated HSL contrast engine (zero glare, color-vision inclusive)
   • Drift-free performance.now() + rAF 20.0s timer with background pause safety
   • Fair multi-factor Visual Freshness Score (0–100%) + anti-spam penalty
   • Seamless Before vs After Relief & Previous Check comparison rendering
   • 1080×1080 Canvas PNG Shareable Score Card + Web Share / Download / Fallback
   ========================================================================== */
(function (global) {
  'use strict';

  var TEST_DURATION_MS = 20000;
  var WRONG_TAP_PENALTY_MS = 800;
  var HIT_LOCK_MS = 115;
  var RING_CIRCUMFERENCE = 376.99; /* 2 * Math.PI * 60 */

  /* Eye-safe curated base palettes (HSL) — zero neon glare on tired eyes */
  var CALM_HUES = [
    { h: 172, s: 44, l: 40 }, /* Clinical Teal */
    { h: 156, s: 40, l: 39 }, /* Calm Emerald */
    { h: 202, s: 46, l: 42 }, /* Soft Ocean Blue */
    { h: 222, s: 42, l: 44 }, /* Muted Slate Indigo */
    { h: 36,  s: 52, l: 44 }, /* Warm Soft Amber */
    { h: 188, s: 44, l: 40 }, /* Cool Cyan Slate */
    { h: 138, s: 36, l: 40 }, /* Sage Green */
    { h: 254, s: 36, l: 46 }, /* Soft Twilight Violet */
    { h: 16,  s: 48, l: 44 }  /* Muted Terracotta */
  ];

  /* Active test runtime state */
  var state = {
    running: false,
    paused: false,
    roundLocked: false,
    rafId: null,
    lockTimer: null,
    feedbackTimer: null,
    scoreAnimRaf: null,
    remainingMs: TEST_DURATION_MS,
    lastFrameTs: 0,
    level: 1,
    hits: 0,
    misses: 0,
    oddIndex: -1,
    lastHueIdx: -1,
    lastOddIndex: -1,
    roundStartTs: 0,
    reactionTimes: [],
    onCompleteCallback: null,
    onAbortCallback: null,
    lastRenderedEntry: null,
    initialized: false
  };

  /* ------------------------------------------------------------------------
     1. DOM & HELPER ACCESSORS
     ------------------------------------------------------------------------ */
  function $(id) {
    return global.document ? global.document.getElementById(id) : null;
  }

  function t(key, vars) {
    if (global.OpticI18n && typeof global.OpticI18n.t === 'function') {
      return global.OpticI18n.t(key, vars);
    }
    return key;
  }

  function getLang() {
    return global.OpticI18n ? global.OpticI18n.getLang() : 'en';
  }

  function showToast(msg, variant) {
    if (global.OpticApp && typeof global.OpticApp.showToast === 'function') {
      global.OpticApp.showToast(msg, variant);
      return;
    }
    /* Standalone safe fallback toast */
    var wrap = $('toast-container');
    if (!wrap || !msg) return;
    var el = global.document.createElement('div');
    el.className = 'toast' + (variant ? ' toast-' + variant : '');
    el.textContent = msg;
    wrap.appendChild(el);
    global.setTimeout(function () {
      el.classList.add('is-leaving');
      global.setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 220);
    }, 2600);
  }

  function formatSeconds(ms, lang) {
    var sec = Math.max(0, ms / 1000).toFixed(1);
    return (lang === 'hi') ? (sec + ' से.') : (sec + 's');
  }

  /* ------------------------------------------------------------------------
     2. ADAPTIVE CONTRAST & GRID DIFFICULTY ENGINE
     ------------------------------------------------------------------------ */
  function getLevelSpec(level) {
    var cols = 2;
    var deltaL = 16;
    var deltaS = 0;

    if (level === 1) {
      cols = 2; deltaL = 16.0;
    } else if (level === 2) {
      cols = 2; deltaL = 14.0;
    } else if (level === 3) {
      cols = 3; deltaL = 12.5;
    } else if (level === 4) {
      cols = 3; deltaL = 10.8;
    } else if (level === 5) {
      cols = 4; deltaL = 9.4;
    } else if (level === 6) {
      cols = 4; deltaL = 8.2;
    } else if (level === 7) {
      cols = 4; deltaL = 7.2;
    } else if (level === 8) {
      cols = 5; deltaL = 6.3;
    } else if (level === 9) {
      cols = 5; deltaL = 5.6;
    } else if (level === 10) {
      cols = 5; deltaL = 5.0;
    } else if (level === 11) {
      cols = 5; deltaL = 4.5;
    } else {
      cols = 6;
      /* Smoothly tightens down to a realistic perceptual floor of 2.4% lightness */
      deltaL = Math.max(2.4, 4.2 - (level - 12) * 0.32);
      deltaS = 2.0;
    }

    return { cols: cols, deltaL: deltaL, deltaS: deltaS };
  }

  function pickRoundColors(level) {
    var spec = getLevelSpec(level);

    /* Never repeat the exact same base hue family back-to-back */
    var hueIdx = Math.floor(Math.random() * CALM_HUES.length);
    if (hueIdx === state.lastHueIdx) {
      hueIdx = (hueIdx + 1 + Math.floor(Math.random() * (CALM_HUES.length - 1))) % CALM_HUES.length;
    }
    state.lastHueIdx = hueIdx;

    var base = CALM_HUES[hueIdx];
    var h = (base.h + Math.round((Math.random() - 0.5) * 10) + 360) % 360;
    var s = Math.max(28, Math.min(60, base.s + Math.round((Math.random() - 0.5) * 6)));
    var l = Math.max(33, Math.min(48, base.l + Math.round((Math.random() - 0.5) * 6)));

    /* Decide lighter vs darker shift while staying strictly within eye-safe luminance bounds */
    var canGoLighter = (l + spec.deltaL) <= 66;
    var canGoDarker = (l - spec.deltaL) >= 21;
    var dir = 1;
    if (canGoLighter && canGoDarker) {
      dir = Math.random() < 0.5 ? 1 : -1;
    } else if (!canGoLighter) {
      dir = -1;
    }

    var oddL = Number((l + dir * spec.deltaL).toFixed(2));
    var oddS = Math.max(24, Math.min(64, s + (dir > 0 ? spec.deltaS : -spec.deltaS)));

    return {
      cols: spec.cols,
      baseColor: 'hsl(' + h + ', ' + s + '%, ' + l + '%)',
      oddColor: 'hsl(' + h + ', ' + oddS + '%, ' + oddL + '%)'
    };
  }

  /* ------------------------------------------------------------------------
     3. HUD, FEEDBACK PILL & GRID RENDERING
     ------------------------------------------------------------------------ */
  function updateHud() {
    var lvlEl = $('test-level');
    var timerEl = $('test-timer');
    var accEl = $('test-accuracy');

    if (lvlEl) lvlEl.textContent = String(state.level);
    if (timerEl) timerEl.textContent = formatSeconds(state.remainingMs, getLang());

    if (accEl) {
      var total = state.hits + state.misses;
      var acc = total > 0 ? Math.round((state.hits / total) * 100) : 100;
      accEl.textContent = acc + '%';
    }
  }

  function flashFeedback(isHit) {
    var pill = $('test-feedback-pill');
    if (!pill) return;

    if (state.feedbackTimer) {
      global.clearTimeout(state.feedbackTimer);
      state.feedbackTimer = null;
    }

    pill.textContent = isHit ? t('test_hit') : t('test_miss');
    pill.classList.remove('is-good', 'is-miss', 'is-visible');
    void pill.offsetWidth;
    pill.classList.add(isHit ? 'is-good' : 'is-miss', 'is-visible');

    state.feedbackTimer = global.setTimeout(function () {
      pill.classList.remove('is-visible');
    }, 620);
  }

  function renderGrid() {
    var gridEl = $('test-grid');
    if (!gridEl) return;

    var colors = pickRoundColors(state.level);
    var totalTiles = colors.cols * colors.cols;

    /* Avoid putting the odd tile at the exact same index twice in a row */
    var oddIdx = Math.floor(Math.random() * totalTiles);
    if (totalTiles > 2 && oddIdx === state.lastOddIndex) {
      oddIdx = (oddIdx + 1 + Math.floor(Math.random() * (totalTiles - 1))) % totalTiles;
    }
    state.oddIndex = oddIdx;
    state.lastOddIndex = oddIdx;
    state.roundStartTs = global.performance ? global.performance.now() : Date.now();
    state.roundLocked = false;

    gridEl.style.setProperty('--grid-cols', String(colors.cols));
    gridEl.innerHTML = '';

    var frag = global.document.createDocumentFragment();
    var isHi = getLang() === 'hi';

    for (var i = 0; i < totalTiles; i++) {
      var btn = global.document.createElement('button');
      btn.type = 'button';
      btn.className = 'fatigue-tile';
      btn.setAttribute('role', 'gridcell');
      btn.setAttribute('data-tile-index', String(i));
      btn.setAttribute('aria-label', isHi ? ('बॉक्स ' + (i + 1)) : ('Tile ' + (i + 1)));
      btn.style.backgroundColor = (i === oddIdx) ? colors.oddColor : colors.baseColor;
      frag.appendChild(btn);
    }

    gridEl.appendChild(frag);
    updateHud();
  }

  function handleTileTap(e) {
    if (!state.running || state.paused || state.roundLocked) return;

    var tile = e.target && e.target.closest ? e.target.closest('.fatigue-tile') : null;
    if (!tile) return;

    var idx = parseInt(tile.getAttribute('data-tile-index'), 10);
    if (isNaN(idx)) return;

    var now = global.performance ? global.performance.now() : Date.now();

    if (idx === state.oddIndex) {
      state.roundLocked = true;
      state.hits += 1;

      var rt = Math.max(120, Math.min(12000, now - state.roundStartTs));
      state.reactionTimes.push(rt);

      tile.classList.add('is-correct');
      flashFeedback(true);

      if (global.OpticAudio && typeof global.OpticAudio.playChime === 'function') {
        global.OpticAudio.playChime('tick');
      }

      state.level += 1;
      updateHud();

      state.lockTimer = global.setTimeout(function () {
        if (!state.running) return;
        renderGrid();
      }, HIT_LOCK_MS);
    } else {
      state.misses += 1;
      /* Fair anti-spam penalty so frantic random tapping cannot inflate scores */
      state.remainingMs = Math.max(0, state.remainingMs - WRONG_TAP_PENALTY_MS);

      tile.classList.remove('is-wrong');
      void tile.offsetWidth;
      tile.classList.add('is-wrong');
      flashFeedback(false);
      updateHud();

      if (state.remainingMs <= 0) {
        finishTest();
      }
    }
  }

  /* ------------------------------------------------------------------------
     4. DRIFT-FREE 20-SECOND GAME LOOP & VISIBILITY SAFETY
     ------------------------------------------------------------------------ */
  function tickFrame(ts) {
    if (!state.running) return;

    if (!state.paused) {
      if (!state.lastFrameTs) state.lastFrameTs = ts;
      /* Cap single frame delta at 120ms so brief OS hiccups never drop seconds unfairly */
      var dt = Math.min(120, Math.max(0, ts - state.lastFrameTs));
      state.lastFrameTs = ts;
      state.remainingMs = Math.max(0, state.remainingMs - dt);

      var timerEl = $('test-timer');
      if (timerEl) {
        timerEl.textContent = formatSeconds(state.remainingMs, getLang());
      }

      if (state.remainingMs <= 0) {
        finishTest();
        return;
      }
    } else {
      state.lastFrameTs = ts;
    }

    state.rafId = global.requestAnimationFrame(tickFrame);
  }

  function handleVisibilityChange() {
    if (!state.running) return;
    if (global.document && global.document.hidden) {
      state.paused = true;
    } else if (state.paused) {
      state.paused = false;
      var now = global.performance ? global.performance.now() : Date.now();
      state.lastFrameTs = now;
      /* Reset round timer so background time does not distort response speed */
      state.roundStartTs = now;
    }
  }

  /* ------------------------------------------------------------------------
     5. VISUAL FRESHNESS SCORE ENGINE (0–100% SCIENTIFICALLY WEIGHTED)
     ------------------------------------------------------------------------ */
  function computeMetrics() {
    var hits = state.hits;
    var misses = state.misses;
    var totalTaps = hits + misses;
    var accuracy = totalTaps > 0 ? Math.round((hits / totalTaps) * 100) : 0;

    var avgReactionMs = 0;
    if (state.reactionTimes.length > 0) {
      var sum = 0;
      for (var i = 0; i < state.reactionTimes.length; i++) {
        sum += state.reactionTimes[i];
      }
      avgReactionMs = Math.round(sum / state.reactionTimes.length);
    } else {
      avgReactionMs = 3500;
    }

    var score = 20;
    if (hits > 0) {
      /* 1. Contrast Depth (50% weight): smooth curve reaching ~100 at 14 levels cleared */
      var depthNorm = Math.min(1, hits / 14);
      var levelScore = Math.pow(depthNorm, 0.85) * 100;

      /* 2. Response Speed (25% weight): <= 950ms sharp (100), >= 3200ms strained (25) */
      var speedNorm = 1 - Math.max(0, Math.min(1, (avgReactionMs - 950) / 2250));
      var speedScore = 25 + speedNorm * 75;

      /* 3. Precision Accuracy (25% weight) */
      var accuracyScore = accuracy;

      var raw = (levelScore * 0.50) + (speedScore * 0.25) + (accuracyScore * 0.25);

      /* Mild extra penalty for excessive random guessing */
      if (misses > 3) {
        raw -= (misses - 3) * 2.5;
      }

      /* Cap cleanly at 99% (realistic clinical wellness band: 20–99%) */
      score = Math.round(Math.max(20, Math.min(99, raw)));
    } else if (totalTaps === 0) {
      /* User did not tap at all */
      score = 22;
      accuracy = 0;
    }

    return {
      score: score,
      level: state.level,
      hits: hits,
      misses: misses,
      accuracy: accuracy,
      avgReactionMs: avgReactionMs,
      durationSec: 20
    };
  }

  /* ------------------------------------------------------------------------
     6. LIFECYCLE: START, FINISH, ABORT
     ------------------------------------------------------------------------ */
  function clearActiveTimers() {
    if (state.rafId) {
      global.cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    if (state.lockTimer) {
      global.clearTimeout(state.lockTimer);
      state.lockTimer = null;
    }
    if (state.feedbackTimer) {
      global.clearTimeout(state.feedbackTimer);
      state.feedbackTimer = null;
    }
  }

  function start(callbacks) {
    stop(true);

    var cbs = callbacks || {};
    state.onCompleteCallback = typeof cbs.onComplete === 'function' ? cbs.onComplete : null;
    state.onAbortCallback = typeof cbs.onAbort === 'function' ? cbs.onAbort : null;

    state.running = true;
    state.paused = false;
    state.roundLocked = false;
    state.remainingMs = TEST_DURATION_MS;
    state.lastFrameTs = 0;
    state.level = 1;
    state.hits = 0;
    state.misses = 0;
    state.oddIndex = -1;
    state.lastOddIndex = -1;
    state.reactionTimes = [];

    var pill = $('test-feedback-pill');
    if (pill) {
      pill.textContent = '';
      pill.classList.remove('is-visible', 'is-good', 'is-miss');
    }

    renderGrid();
    state.rafId = global.requestAnimationFrame(tickFrame);
  }

  function stop(silent) {
    var wasRunning = state.running;
    state.running = false;
    state.paused = false;
    state.roundLocked = false;
    clearActiveTimers();

    if (wasRunning && !silent && typeof state.onAbortCallback === 'function') {
      var cb = state.onAbortCallback;
      state.onAbortCallback = null;
      state.onCompleteCallback = null;
      cb();
    } else {
      state.onAbortCallback = null;
      state.onCompleteCallback = null;
    }
  }

  function finishTest() {
    if (!state.running) return;
    state.running = false;
    state.paused = false;
    state.roundLocked = true;
    clearActiveTimers();

    var metrics = computeMetrics();
    var savedEntry = null;

    if (global.OpticStorage && typeof global.OpticStorage.recordActivity === 'function') {
      savedEntry = global.OpticStorage.recordActivity({
        type: 'test',
        mode: 'standard',
        score: metrics.score,
        level: metrics.level,
        accuracy: metrics.accuracy,
        avgReactionMs: metrics.avgReactionMs,
        durationSec: metrics.durationSec
      });
    } else {
      savedEntry = Object.assign({
        id: 'test_local',
        type: 'test',
        prevScore: null,
        delta: null,
        afterRelief: false,
        preReliefScore: null,
        postReliefDelta: null,
        timestamp: Date.now()
      }, metrics);
    }

    var completeCb = state.onCompleteCallback;
    state.onCompleteCallback = null;
    state.onAbortCallback = null;

    renderResult(savedEntry, { silent: false });

    if (typeof completeCb === 'function') {
      completeCb(savedEntry);
    }
  }

  /* ------------------------------------------------------------------------
     7. RESULT SCREEN RENDERER (SVG RING, BEFORE/AFTER, DELTA & VOICE INSIGHT)
     ------------------------------------------------------------------------ */
  function animateScoreRing(score, tier) {
    var ring = $('result-ring-progress');
    var numEl = $('result-score-num');
    if (state.scoreAnimRaf) {
      global.cancelAnimationFrame(state.scoreAnimRaf);
      state.scoreAnimRaf = null;
    }

    if (ring) {
      ring.classList.remove('is-mid', 'is-low');
      if (tier === 'mid') ring.classList.add('is-mid');
      else if (tier === 'low') ring.classList.add('is-low');

      /* Reset stroke immediately, then transition cleanly to target offset */
      ring.style.transition = 'none';
      ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
      void ring.getBoundingClientRect();
      ring.style.transition = '';

      var targetOffset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(100, score)) / 100);
      global.requestAnimationFrame(function () {
        ring.style.strokeDashoffset = targetOffset.toFixed(2);
      });
    }

    if (numEl) {
      var startTs = global.performance ? global.performance.now() : Date.now();
      var dur = 760;
      function stepCount(now) {
        var progress = Math.min(1, (now - startTs) / dur);
        /* Calm ease-out cubic */
        var eased = 1 - Math.pow(1 - progress, 3);
        numEl.textContent = Math.round(eased * score) + '%';
        if (progress < 1) {
          state.scoreAnimRaf = global.requestAnimationFrame(stepCount);
        } else {
          numEl.textContent = score + '%';
          state.scoreAnimRaf = null;
        }
      }
      state.scoreAnimRaf = global.requestAnimationFrame(stepCount);
    }
  }

  function renderResult(entry, options) {
    if (!entry) return;
    var opts = options || {};
    var lang = getLang();
    state.lastRenderedEntry = entry;

    var pillEl = $('result-type-pill');
    var testBlock = $('result-test-block');
    var reliefBlock = $('result-relief-block');
    if (pillEl) pillEl.textContent = t('result_pill_check');
    if (testBlock) testBlock.hidden = false;
    if (reliefBlock) reliefBlock.hidden = true;

    var score = Math.round(Number(entry.score) || 0);
    var statusInfo = global.OpticI18n
      ? global.OpticI18n.getScoreStatusInfo(score, lang)
      : { label: 'Fresh Vision', tier: 'high' };

    /* 1. Before vs After Relief Banner */
    var baBanner = $('result-before-after-banner');
    var baText = $('result-ba-text');
    if (baBanner && baText) {
      if (entry.afterRelief) {
        baBanner.hidden = false;
        if (entry.postReliefDelta !== null && entry.postReliefDelta > 0) {
          baText.textContent = t('ba_improved', { delta: entry.postReliefDelta, score: score });
        } else if (entry.postReliefDelta !== null && entry.postReliefDelta < 0) {
          baText.textContent = t('ba_dipped', { delta: Math.abs(entry.postReliefDelta), score: score });
        } else {
          baText.textContent = t('ba_steady', { score: score });
        }
      } else {
        baBanner.hidden = true;
      }
    }

    /* 2. Animated Score Ring & Status Badge */
    var badgeEl = $('result-status-badge');
    if (badgeEl) {
      badgeEl.textContent = statusInfo.label;
      badgeEl.classList.remove('is-mid', 'is-low');
      if (statusInfo.tier === 'mid') badgeEl.classList.add('is-mid');
      else if (statusInfo.tier === 'low') badgeEl.classList.add('is-low');
    }
    animateScoreRing(score, statusInfo.tier);

    /* 3. Comparison Pill vs Previous Check */
    var deltaPill = $('result-delta-pill');
    if (deltaPill) {
      deltaPill.classList.remove('is-up', 'is-down');
      if (entry.prevScore === null || entry.prevScore === undefined || entry.delta === null) {
        deltaPill.textContent = t('delta_first');
      } else if (entry.delta > 0) {
        deltaPill.textContent = t('delta_up', { delta: entry.delta });
        deltaPill.classList.add('is-up');
      } else if (entry.delta < 0) {
        deltaPill.textContent = t('delta_down', { delta: Math.abs(entry.delta) });
        deltaPill.classList.add('is-down');
      } else {
        deltaPill.textContent = t('delta_same');
      }
    }

    /* 4. Breakdown Metrics */
    var lvlVal = $('result-level-val');
    var reactVal = $('result-reaction-val');
    var accVal = $('result-accuracy-val');
    if (lvlVal) lvlVal.textContent = String(entry.level || 1);
    if (reactVal) reactVal.textContent = formatSeconds(entry.avgReactionMs || 1500, lang);
    if (accVal) accVal.textContent = Math.round(Number(entry.accuracy) || 0) + '%';

    /* 5. Spoken + Written AI Assistant Insight (100% synced) */
    var noteEl = $('result-assistant-note');
    var spokenLine = '';
    if (!opts.silent && global.OpticAudio && typeof global.OpticAudio.speakTestResult === 'function') {
      spokenLine = global.OpticAudio.speakTestResult(entry);
    } else if (global.OpticAudio && global.OpticI18n) {
      var resolved = global.OpticAudio.resolveTestResultEvent(entry);
      var prof = global.OpticStorage ? global.OpticStorage.getProfile() : { callName: '' };
      spokenLine = global.OpticI18n.getVoiceScript(resolved.eventName, {
        callName: prof.callName || '',
        score: resolved.score,
        delta: resolved.delta
      }, lang);
    }
    if (noteEl && spokenLine) {
      noteEl.textContent = spokenLine;
    }

    /* 6. Refresh Result Ad & Contextual Affiliate Picks (Outside Exercise Zone) */
    if (global.OpticAds) {
      if (typeof global.OpticAds.refreshSlot === 'function') {
        global.OpticAds.refreshSlot('result_native');
      }
      if (typeof global.OpticAds.renderAffiliates === 'function') {
        global.OpticAds.renderAffiliates();
      }
    }

    /* 7. Pre-render 1080×1080 Share Card PNG offscreen */
    drawShareCardCanvas(entry);
  }

  function refreshResultLanguage() {
    var testBlock = $('result-test-block');
    if (state.lastRenderedEntry && testBlock && !testBlock.hidden) {
      renderResult(state.lastRenderedEntry, { silent: true });
    }
  }

  /* ------------------------------------------------------------------------
     8. VIRAL 1080×1080 SHAREABLE SCORE CARD GENERATOR (PURE EN / PURE HI)
     ------------------------------------------------------------------------ */
  function drawRoundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawBrandEyeIcon(ctx, cx, cy, scale, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-32, -32);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    /* Outer Eye Contour */
    ctx.beginPath();
    ctx.moveTo(8, 32);
    ctx.bezierCurveTo(14.5, 20.5, 22.8, 15, 32, 15);
    ctx.bezierCurveTo(41.2, 15, 49.5, 20.5, 56, 32);
    ctx.bezierCurveTo(49.5, 43.5, 41.2, 49, 32, 49);
    ctx.bezierCurveTo(22.8, 49, 14.5, 43.5, 8, 32);
    ctx.closePath();
    ctx.stroke();

    /* Inner Infinity Curve */
    ctx.beginPath();
    ctx.moveTo(21, 32);
    ctx.bezierCurveTo(21, 28.5, 24, 26, 27.2, 27.6);
    ctx.bezierCurveTo(29.5, 28.8, 34.5, 35.2, 36.8, 36.4);
    ctx.bezierCurveTo(40, 38, 43, 35.5, 43, 32);
    ctx.bezierCurveTo(43, 28.5, 40, 26, 36.8, 27.6);
    ctx.bezierCurveTo(34.5, 28.8, 29.5, 35.2, 27.2, 36.4);
    ctx.bezierCurveTo(24, 38, 21, 35.5, 21, 32);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function drawShareCardCanvas(entry) {
    var canvas = $('share-card-canvas');
    if (!canvas || !canvas.getContext || !entry) return null;

    var ctx = canvas.getContext('2d');
    var W = 1080;
    var H = 1080;
    canvas.width = W;
    canvas.height = H;

    var lang = getLang();
    var fontStack = lang === 'hi'
      ? '"Noto Sans Devanagari", "Inter", sans-serif'
      : '"Inter", -apple-system, BlinkMacSystemFont, sans-serif';

    var score = Math.round(Number(entry.score) || 0);
    var statusInfo = global.OpticI18n
      ? global.OpticI18n.getScoreStatusInfo(score, lang)
      : { label: 'Fresh Vision', tier: 'high' };

    var accent = statusInfo.tier === 'low' ? '#F87171' : (statusInfo.tier === 'mid' ? '#F59E0B' : '#2DD4BF');
    var accentGlow = statusInfo.tier === 'low'
      ? 'rgba(248, 113, 113, 0.22)'
      : (statusInfo.tier === 'mid' ? 'rgba(245, 158, 11, 0.22)' : 'rgba(45, 212, 191, 0.22)');

    /* 1. Deep Eye-Safe Clinical Dark Backdrop */
    var bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#0D131B');
    bgGrad.addColorStop(1, '#06090D');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    /* Subtle Ambient Radial Halo */
    var halo = ctx.createRadialGradient(W / 2, 410, 40, W / 2, 410, 440);
    halo.addColorStop(0, accentGlow);
    halo.addColorStop(1, 'rgba(6, 9, 13, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    /* Crisp Outer Card Border */
    drawRoundRect(ctx, 44, 44, W - 88, H - 88, 44);
    ctx.fillStyle = 'rgba(19, 27, 38, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();

    /* 2. Top Brand Bar + Timestamp */
    drawBrandEyeIcon(ctx, 128, 128, 1.15, '#2DD4BF');
    ctx.textAlign = 'left';
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 40px ' + fontStack;
    ctx.fillText('OpticReset', 176, 141);

    var dateStamp = global.OpticI18n
      ? global.OpticI18n.formatDateTime(entry.timestamp || Date.now(), lang)
      : new Date().toLocaleDateString();
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 26px ' + fontStack;
    ctx.fillText(dateStamp, W - 96, 137);

    /* 3. Card Title & Subtitle */
    ctx.textAlign = 'center';
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 42px ' + fontStack;
    ctx.fillText(t('share_title'), W / 2, 224);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 25px ' + fontStack;
    ctx.fillText(t('share_subtitle'), W / 2, 266);

    /* 4. Score Ring */
    var ringCx = W / 2;
    var ringCy = 468;
    var ringR = 148;

    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 24;
    ctx.stroke();

    var startAng = -Math.PI / 2;
    var endAng = startAng + (Math.PI * 2 * Math.max(0, Math.min(100, score)) / 100);
    ctx.save();
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR, startAng, endAng);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 24;
    ctx.stroke();
    ctx.restore();

    /* Score Percentage + Status */
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 96px ' + fontStack;
    ctx.fillText(score + '%', ringCx, ringCy + 20);

    ctx.fillStyle = accent;
    ctx.font = '600 28px ' + fontStack;
    ctx.fillText(statusInfo.label, ringCx, ringCy + 68);

    /* 5. Comparison / Before-After Pill */
    var pillText = '';
    if (entry.afterRelief && entry.postReliefDelta !== null && entry.postReliefDelta > 0) {
      pillText = t('ba_improved', { delta: entry.postReliefDelta, score: score });
    } else if (entry.prevScore !== null && entry.delta !== null) {
      if (entry.delta > 0) pillText = t('delta_up', { delta: entry.delta });
      else if (entry.delta < 0) pillText = t('delta_down', { delta: Math.abs(entry.delta) });
      else pillText = t('delta_same');
    } else {
      pillText = t('delta_first');
    }

    ctx.font = '600 25px ' + fontStack;
    var pillW = Math.min(W - 180, Math.max(360, ctx.measureText(pillText).width + 72));
    var pillX = (W - pillW) / 2;
    drawRoundRect(ctx, pillX, 654, pillW, 58, 29);
    ctx.fillStyle = 'rgba(45, 212, 191, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(pillText, W / 2, 692);

    /* 6. Three Metric Tiles */
    var metrics = [
      { label: t('share_level'), val: String(entry.level || 1) },
      { label: t('share_speed'), val: formatSeconds(entry.avgReactionMs || 1500, lang) },
      { label: t('share_accuracy'), val: Math.round(Number(entry.accuracy) || 0) + '%' }
    ];
    var tileW = 276;
    var tileH = 148;
    var gap = 28;
    var startX = (W - (tileW * 3 + gap * 2)) / 2;
    var tileY = 754;

    for (var m = 0; m < metrics.length; m++) {
      var tx = startX + m * (tileW + gap);
      drawRoundRect(ctx, tx, tileY, tileW, tileH, 24);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 22px ' + fontStack;
      ctx.fillText(metrics[m].label, tx + tileW / 2, tileY + 52);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 48px ' + fontStack;
      ctx.fillText(metrics[m].val, tx + tileW / 2, tileY + 114);
    }

    /* 7. Bottom Footer Tagline */
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748B';
    ctx.font = '500 24px ' + fontStack;
    ctx.fillText(t('share_footer'), W / 2, 976);

    return canvas;
  }

  function canvasToBlob(canvas) {
    return new Promise(function (resolve) {
      if (!canvas) {
        resolve(null);
        return;
      }
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob(function (blob) { resolve(blob); }, 'image/png', 1.0);
      } else {
        try {
          var dataUrl = canvas.toDataURL('image/png');
          var bin = global.atob(dataUrl.split(',')[1]);
          var arr = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          resolve(new Blob([arr], { type: 'image/png' }));
        } catch (e) {
          resolve(null);
        }
      }
    });
  }

  function downloadShareCard() {
    if (!state.lastRenderedEntry) return;
    var canvas = drawShareCardCanvas(state.lastRenderedEntry);
    if (!canvas) return;

    var score = Math.round(Number(state.lastRenderedEntry.score) || 0);
    var filename = 'OpticReset-Freshness-' + score + '.png';

    canvasToBlob(canvas).then(function (blob) {
      var a = global.document.createElement('a');
      a.download = filename;

      if (blob && global.URL && typeof global.URL.createObjectURL === 'function') {
        var url = global.URL.createObjectURL(blob);
        a.href = url;
        global.document.body.appendChild(a);
        a.click();
        global.document.body.removeChild(a);
        global.setTimeout(function () { global.URL.revokeObjectURL(url); }, 1500);
      } else {
        a.href = canvas.toDataURL('image/png');
        global.document.body.appendChild(a);
        a.click();
        global.document.body.removeChild(a);
      }
      showToast(t('toast_card_saved'), 'success');
    });
  }

  function shareShareCard() {
    if (!state.lastRenderedEntry) return;
    var entry = state.lastRenderedEntry;
    var score = Math.round(Number(entry.score) || 0);
    var shareText = t('share_text', { score: score, level: entry.level || 1 });
    var canvas = drawShareCardCanvas(entry);

    canvasToBlob(canvas).then(function (blob) {
      /* 1. Try native OS file share sheet (WhatsApp, Instagram, Telegram, etc.) */
      if (blob && global.navigator && typeof global.navigator.share === 'function' && typeof global.File === 'function') {
        var file = new global.File([blob], 'OpticReset-Score-' + score + '.png', { type: 'image/png' });
        var fileData = {
          title: 'OpticReset',
          text: shareText,
          files: [file]
        };
        if (typeof global.navigator.canShare === 'function' && global.navigator.canShare(fileData)) {
          return global.navigator.share(fileData).then(function () {
            showToast(t('toast_card_shared'), 'success');
          }).catch(function (err) {
            if (err && err.name === 'AbortError') return;
            downloadShareCard();
          });
        }
      }

      /* 2. Fallback: Web Share text + URL */
      if (global.navigator && typeof global.navigator.share === 'function') {
        return global.navigator.share({
          title: 'OpticReset',
          text: shareText,
          url: global.location ? global.location.href : ''
        }).then(function () {
          showToast(t('toast_card_shared'), 'success');
        }).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          copyAndSaveFallback(shareText);
        });
      }

      /* 3. Desktop / Older Browser Fallback: Copy summary + download PNG */
      copyAndSaveFallback(shareText);
    });
  }

  function copyAndSaveFallback(shareText) {
    if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function') {
      global.navigator.clipboard.writeText(shareText).then(function () {
        showToast(t('toast_share_copied'), 'success');
      }).catch(function () {
        downloadShareCard();
      });
    } else {
      downloadShareCard();
    }
  }

  /* ------------------------------------------------------------------------
     9. INITIALIZATION & EVENT BINDING
     ------------------------------------------------------------------------ */
  function init() {
    if (state.initialized) return;
    state.initialized = true;

    var gridEl = $('test-grid');
    if (gridEl) {
      gridEl.addEventListener('click', handleTileTap);
    }

    var shareBtn = $('btn-share-card');
    if (shareBtn) {
      shareBtn.addEventListener('click', shareShareCard);
    }

    var downloadBtn = $('btn-download-card');
    if (downloadBtn) {
      downloadBtn.addEventListener('click', downloadShareCard);
    }

    if (global.document) {
      global.document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    /* Strict Online-Only integration: abort active test immediately if data drops */
    if (global.OpticNetwork && typeof global.OpticNetwork.onDisconnect === 'function') {
      global.OpticNetwork.onDisconnect(function () {
        if (state.running) {
          stop(false);
        }
      });
    }
  }

  global.OpticFatigueTest = {
    init: init,
    start: start,
    stop: stop,
    renderResult: renderResult,
    refreshResultLanguage: refreshResultLanguage,
    downloadShareCard: downloadShareCard,
    shareShareCard: shareShareCard,
    isRunning: function () { return state.running; },
    getLastEntry: function () { return state.lastRenderedEntry; }
  };
})(window);
