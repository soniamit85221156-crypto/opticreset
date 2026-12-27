/* ==========================================================================
   OpticReset — Part 6 (v2.0 Super-Audited): 60fps 2-Min Guided Eye Relief Engine
   File: js/relief-engine.js
   Exposes: window.OpticReliefEngine
   • 4 Science-Backed Phases (Exact 120s = 45s + 30s + 25s + 20s):
       1. Infinity Orbit (45s)       — Center-origin Lissajous Figure-8 smooth pursuit
       2. Slow Blink Sync (30s)      — Clinical 4-stage blink rhythm + hydration ripple
       3. Near-Far Focus Shift (25s) — 5s alternating ciliary accommodation rock + chimes
       4. 20-20-20 Dark Rest (20s)   — True #000000 OLED darkness + dimmed HUD + singing bowl
   • 3 Ergonomic Modes: Office/Study (Emerald), Gamer Reflex, Night Wind-Down (Warm Amber)
   • Screen Wake Lock API (prevents phone auto-sleep during hands-free 2-min sessions)
   • Calm Auto-Transitions (Voice Guide -> 3-2-1 inline countdown, zero stuck numbers)
   • HiDPI DPR scaling, ResizeObserver, orientation-safe trails, reduced-motion aware
   • Instant clean stop on Exit, Back, or Offline disconnect (zero voice/overlay leaks)
   ========================================================================== */
(function (global) {
  'use strict';

  /* 4-Phase Clinical Blueprint (Exact Total = 120s) */
  var PHASES = [
    { number: 1, key: 'orbit', durationSec: 45, titleKey: 'step_1_title', cueKey: 'step_1_cue' },
    { number: 2, key: 'blink', durationSec: 30, titleKey: 'step_2_title', cueKey: 'step_2_cue' },
    { number: 3, key: 'focus', durationSec: 25, titleKey: 'step_3_title', cueKey: 'step_3_cue' },
    { number: 4, key: 'dark',  durationSec: 20, titleKey: 'step_4_title', cueKey: 'step_4_cue' }
  ];

  var TOTAL_DURATION_SEC = 120;

  /* Ergonomic Mode Profiles (Zero-Glare Palettes & Calibrated Angular Velocities) */
  var MODE_PROFILES = {
    office: {
      theme: 'office',
      accentHex: '#2DD4BF',
      accentStrong: '#34D399',
      accentCore: '#D1FAE5',
      glowRgb: '45, 212, 191',
      orbitPeriodSec: 8.8,
      orbitRadiusX: 0.36,
      orbitRadiusY: 0.25,
      orbitTilt: 0,
      blinkCycleSec: 6.0,
      focusSegmentSec: 5.0,
      haloAlpha: 0.40
    },
    gamer: {
      theme: 'gamer',
      accentHex: '#2DD4BF',
      accentStrong: '#5EEAD4',
      accentCore: '#ECFDF5',
      glowRgb: '45, 212, 191',
      orbitPeriodSec: 7.2,
      orbitRadiusX: 0.40,
      orbitRadiusY: 0.29,
      orbitTilt: 0.14, /* Subtle diagonal sweep engages oblique extraocular muscles */
      blinkCycleSec: 6.0,
      focusSegmentSec: 5.0,
      haloAlpha: 0.44
    },
    night: {
      theme: 'night',
      accentHex: '#F59E0B',
      accentStrong: '#FBBF24',
      accentCore: '#FEF3C7',
      glowRgb: '245, 158, 11',
      orbitPeriodSec: 10.8,
      orbitRadiusX: 0.33,
      orbitRadiusY: 0.23,
      orbitTilt: 0,
      blinkCycleSec: 6.0,
      focusSegmentSec: 5.0,
      haloAlpha: 0.30 /* Extra-soft luminance for melatonin-safe night wind-down */
    }
  };

  /* Runtime State */
  var state = {
    running: false,
    paused: false,
    inTransition: false,
    mode: 'office',
    phaseIndex: 0,
    completedPhasesMs: 0,
    phaseElapsedMs: 0,
    totalElapsedMs: 0,
    lastFrameTs: 0,
    rafId: null,
    sessionId: 0,
    canvas: null,
    ctx: null,
    width: 320,
    height: 320,
    dpr: 1,
    resizeObserver: null,
    wakeLockSentinel: null,
    trailPoints: [],
    lastBlinkState: '',
    lastFocusCueState: '',
    lastFocusChimeSeg: -1,
    reducedMotion: false,
    onCompleteCallback: null,
    onAbortCallback: null,
    lastRenderedEntry: null,
    initialized: false
  };

  /* ------------------------------------------------------------------------
     1. DOM, I18N, ACCESSIBILITY & FORMATTING HELPERS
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

  function getModeProfile(mode) {
    return MODE_PROFILES[mode] || MODE_PROFILES.office;
  }

  function detectReducedMotion() {
    try {
      return Boolean(
        global.matchMedia &&
        global.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    } catch (e) {
      return false;
    }
  }

  function getModeBadgeText(mode) {
    if (mode === 'gamer') return t('mode_gamer_short');
    if (mode === 'night') return t('mode_night_short');
    return t('mode_office_short');
  }

  function getModeFullText(mode) {
    if (global.OpticI18n && typeof global.OpticI18n.getModeLabel === 'function') {
      return global.OpticI18n.getModeLabel(mode, getLang());
    }
    return getModeBadgeText(mode);
  }

  function formatMMSS(remainingSec) {
    var s = Math.max(0, Math.ceil(remainingSec));
    var mm = Math.floor(s / 60);
    var ss = s % 60;
    return (mm < 10 ? '0' + mm : String(mm)) + ':' + (ss < 10 ? '0' + ss : String(ss));
  }

  /* Smooth cubic ease-in-out helper */
  function easeInOutSine(u) {
    var x = Math.max(0, Math.min(1, u));
    return -(Math.cos(Math.PI * x) - 1) / 2;
  }

  /* ------------------------------------------------------------------------
     2. SCREEN WAKE LOCK API (KEEPS MOBILE SCREEN AWAKE HANDS-FREE)
     ------------------------------------------------------------------------ */
  function acquireWakeLock() {
    if (!global.navigator || !global.navigator.wakeLock || typeof global.navigator.wakeLock.request !== 'function') {
      return;
    }
    if (state.wakeLockSentinel) return;
    try {
      global.navigator.wakeLock.request('screen').then(function (sentinel) {
        if (!state.running) {
          try { sentinel.release(); } catch (e) { /* ignore */ }
          return;
        }
        state.wakeLockSentinel = sentinel;
        sentinel.addEventListener('release', function () {
          if (state.wakeLockSentinel === sentinel) {
            state.wakeLockSentinel = null;
          }
        });
      }).catch(function () {
        /* Silently ignore if OS denies wake lock (e.g. battery saver mode) */
      });
    } catch (e) { /* ignore */ }
  }

  function releaseWakeLock() {
    if (!state.wakeLockSentinel) return;
    var sentinel = state.wakeLockSentinel;
    state.wakeLockSentinel = null;
    try {
      sentinel.release();
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------------
     3. THEME, DARK REST DIMMING & HIDPI CANVAS SIZING
     ------------------------------------------------------------------------ */
  function applyModeTheme(mode) {
    var view = $('view-relief');
    var isNight = mode === 'night';
    if (global.document && global.document.body) {
      global.document.body.classList.toggle('theme-night', isNight);
    }
    if (view) {
      view.setAttribute('data-relief-theme', isNight ? 'night' : 'office');
    }
  }

  function setDarkRestDimming(active) {
    var view = $('view-relief');
    if (view) {
      view.classList.toggle('is-dark-rest', Boolean(active));
      var hud = view.querySelector('.stage-hud');
      var hdr = view.querySelector('.relief-step-header');
      var track = view.querySelector('.relief-progress-track');
      if (hud) {
        hud.style.transition = 'opacity 700ms ease';
        hud.style.opacity = active ? '0.36' : '';
      }
      if (hdr) {
        hdr.style.transition = 'opacity 700ms ease';
        hdr.style.opacity = active ? '0.42' : '';
      }
      if (track) {
        track.style.transition = 'opacity 700ms ease';
        track.style.opacity = active ? '0.28' : '';
      }
    }
  }

  function clearModeTheme() {
    setDarkRestDimming(false);
    var view = $('view-relief');
    if (global.document && global.document.body) {
      global.document.body.classList.remove('theme-night');
    }
    if (view) {
      view.removeAttribute('data-relief-theme');
    }
  }

  function resizeCanvas() {
    var canvas = state.canvas || $('relief-canvas');
    if (!canvas) return;
    var parent = canvas.parentElement;
    if (!parent) return;

    var rect = parent.getBoundingClientRect();
    var w = Math.max(200, Math.round(rect.width));
    var h = Math.max(240, Math.round(rect.height));
    var dpr = Math.min(2, global.devicePixelRatio || 1);

    var sizeChanged = (w !== state.width || h !== state.height);

    state.canvas = canvas;
    state.ctx = canvas.getContext('2d');
    state.width = w;
    state.height = h;
    state.dpr = dpr;

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    if (state.ctx) {
      state.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /* Prevent stale diagonal trail streaks after phone portrait/landscape flip */
    if (sizeChanged) {
      state.trailPoints = [];
    }
  }

  function clearCanvas() {
    if (!state.ctx) return;
    state.ctx.clearRect(0, 0, state.width, state.height);
  }

  /* ------------------------------------------------------------------------
     4. HUD & PHASE HEADER SYNC
     ------------------------------------------------------------------------ */
  function updateHud() {
    var phase = PHASES[state.phaseIndex] || PHASES[0];
    var badgeEl = $('relief-mode-badge');
    var counterEl = $('relief-step-counter');
    var timerEl = $('relief-timer');
    var barEl = $('relief-progress-bar');

    if (badgeEl) badgeEl.textContent = getModeBadgeText(state.mode);
    if (counterEl) counterEl.textContent = phase.number + ' / ' + PHASES.length;

    var remSec = Math.max(0, TOTAL_DURATION_SEC - (state.totalElapsedMs / 1000));
    if (timerEl) timerEl.textContent = formatMMSS(remSec);

    if (barEl) {
      var pct = Math.min(100, Math.max(0, (state.totalElapsedMs / (TOTAL_DURATION_SEC * 1000)) * 100));
      barEl.style.width = pct.toFixed(1) + '%';
    }
  }

  function updatePhaseHeader(phase, customCue) {
    var titleEl = $('relief-step-title');
    var cueEl = $('relief-cue-text');
    if (titleEl) titleEl.textContent = t(phase.titleKey);
    if (cueEl) cueEl.textContent = customCue || t(phase.cueKey);
  }

  function setCueText(text) {
    var cueEl = $('relief-cue-text');
    if (cueEl && cueEl.textContent !== text) {
      cueEl.textContent = text;
    }
  }

  /* ------------------------------------------------------------------------
     5. 60FPS CLINICAL VISUAL RENDERERS (4 SCIENCE-BACKED PHASES)
     ------------------------------------------------------------------------ */
  function getStageGeometry() {
    var w = state.width;
    var h = state.height;
    /* Reserve comfortable top margin so visuals never collide with step title */
    var headerPad = Math.min(82, Math.max(58, h * 0.16));
    var usableH = Math.max(160, h - headerPad);
    return {
      w: w,
      h: h,
      cx: w / 2,
      cy: headerPad + usableH / 2,
      usableH: usableH
    };
  }

  /* Smooth Lissajous Figure-8: starts at exact center (cx, cy) with calm constant pursuit feel */
  function getInfinityPoint(theta, cx, cy, rx, ry, tiltRad) {
    var lx = rx * Math.sin(theta);
    var ly = ry * Math.sin(2 * theta);
    if (!tiltRad) {
      return { x: cx + lx, y: cy + ly };
    }
    var cosT = Math.cos(tiltRad);
    var sinT = Math.sin(tiltRad);
    return {
      x: cx + (lx * cosT - ly * sinT),
      y: cy + (lx * sinT + ly * cosT)
    };
  }

  /* PHASE 1: Infinity Orbit (45s) — Smooth Pursuit Extraocular Stretch */
  function renderOrbitPhase(ctx, prof, elapsedMs) {
    var g = getStageGeometry();
    var rx = Math.min(g.w * prof.orbitRadiusX, 260);
    var ry = Math.min(g.usableH * prof.orbitRadiusY, 132);

    /* Gently ease into motion during first 1.2s so gaze picks up the orb effortlessly */
    var sec = elapsedMs / 1000;
    var period = state.reducedMotion ? prof.orbitPeriodSec * 1.32 : prof.orbitPeriodSec;
    var rampSec = 1.2;
    var effectiveSec = sec < rampSec
      ? (sec * sec) / (2 * rampSec)
      : (sec - rampSec * 0.5);

    /* Gamer mode gently oscillates subtle diagonal tilt across the 45s phase */
    var tilt = prof.orbitTilt ? Math.sin(sec * 0.14) * prof.orbitTilt : 0;

    ctx.save();

    /* Soft dotted infinity guide track */
    ctx.beginPath();
    for (var s = 0; s <= 128; s++) {
      var a = (s / 128) * Math.PI * 2;
      var gp = getInfinityPoint(a, g.cx, g.cy, rx, ry, tilt);
      if (s === 0) ctx.moveTo(gp.x, gp.y);
      else ctx.lineTo(gp.x, gp.y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(' + prof.glowRgb + ', 0.11)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 9]);
    ctx.stroke();
    ctx.setLineDash([]);

    /* Center reference anchor */
    ctx.beginPath();
    ctx.arc(g.cx, g.cy, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(' + prof.glowRgb + ', 0.24)';
    ctx.fill();

    /* Current orb coordinates (at sec = 0, sin(0)=0 -> EXACT CENTER!) */
    var theta = (effectiveSec / period) * Math.PI * 2;
    var pos = getInfinityPoint(theta, g.cx, g.cy, rx, ry, tilt);

    /* Tapered luminous comet trail */
    var maxTrail = state.reducedMotion ? 14 : 28;
    state.trailPoints.push({ x: pos.x, y: pos.y });
    if (state.trailPoints.length > maxTrail) {
      state.trailPoints.shift();
    }

    for (var i = 0; i < state.trailPoints.length; i++) {
      var pt = state.trailPoints[i];
      var frac = (i + 1) / state.trailPoints.length;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.5 + frac * 11.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + prof.glowRgb + ', ' + (frac * frac * 0.22).toFixed(3) + ')';
      ctx.fill();
    }

    /* Soft radial halo */
    var haloR = state.mode === 'night' ? 46 : 54;
    var halo = ctx.createRadialGradient(pos.x, pos.y, 4, pos.x, pos.y, haloR);
    halo.addColorStop(0, 'rgba(' + prof.glowRgb + ', ' + prof.haloAlpha + ')');
    halo.addColorStop(0.52, 'rgba(' + prof.glowRgb + ', 0.12)');
    halo.addColorStop(1, 'rgba(' + prof.glowRgb + ', 0)');
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();

    /* Main luminous orb */
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 16, 0, Math.PI * 2);
    ctx.fillStyle = prof.accentHex;
    ctx.shadowColor = prof.accentHex;
    ctx.shadowBlur = state.mode === 'night' ? 14 : 20;
    ctx.fill();

    /* Clinical fixation core + crisp micro-dot (prevents accommodative blur) */
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 7.2, 0, Math.PI * 2);
    ctx.fillStyle = prof.accentCore;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#0B0F14';
    ctx.fill();

    ctx.restore();
  }

  /* PHASE 2: Slow Blink Sync (30s) — Clinical 4-Stage Complete Blink & Hydration Ripple */
  function renderBlinkPhase(ctx, prof, elapsedMs) {
    var g = getStageGeometry();
    var baseR = Math.min(g.w, g.usableH) * 0.23;

    var cycleMs = prof.blinkCycleSec * 1000;
    var totalCycles = Math.max(1, Math.round((PHASES[1].durationSec * 1000) / cycleMs));
    var currentCycle = Math.min(totalCycles, Math.floor(elapsedMs / cycleMs) + 1);
    var pos = (elapsedMs % cycleMs) / cycleMs; /* 0..1 */

    /* Clinical 4-stage blink curve:
       0.00–0.40: Soft open rest
       0.40–0.58: Gentle ease-in-out closing
       0.58–0.80: Full comfortable lid seal (~1.3s lipid/tear spread)
       0.80–1.00: Smooth opening + hydration ripple */
    var openness = 1;
    var isClosedPhase = false;
    var openRipple = 0;

    if (pos < 0.40) {
      openness = 1;
      isClosedPhase = false;
    } else if (pos < 0.58) {
      openness = 1 - easeInOutSine((pos - 0.40) / 0.18);
      isClosedPhase = true;
    } else if (pos < 0.80) {
      openness = 0.015;
      isClosedPhase = true;
    } else {
      var openFrac = (pos - 0.80) / 0.20;
      openness = easeInOutSine(openFrac);
      isClosedPhase = false;
      openRipple = openFrac;
    }

    var blinkKey = isClosedPhase ? 'close' : 'open';
    if (blinkKey !== state.lastBlinkState) {
      state.lastBlinkState = blinkKey;
      setCueText(t(isClosedPhase ? 'relief_cue_blink_close' : 'relief_cue_blink_open'));
    }

    ctx.save();

    /* Subtle breathing aura */
    var auraR = baseR * (0.95 + openness * 0.42);
    var aura = ctx.createRadialGradient(g.cx, g.cy, auraR * 0.18, g.cx, g.cy, auraR * 1.4);
    aura.addColorStop(0, 'rgba(' + prof.glowRgb + ', ' + (0.06 + openness * 0.14).toFixed(3) + ')');
    aura.addColorStop(1, 'rgba(' + prof.glowRgb + ', 0)');
    ctx.beginPath();
    ctx.arc(g.cx, g.cy, auraR * 1.4, 0, Math.PI * 2);
    ctx.fillStyle = aura;
    ctx.fill();

    /* Expanding tear-film hydration ripple as eyelids open */
    if (openRipple > 0.02) {
      var ripR = baseR * (0.95 + openRipple * 0.65);
      ctx.beginPath();
      ctx.arc(g.cx, g.cy, ripR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(' + prof.glowRgb + ', ' + ((1 - openRipple) * 0.34).toFixed(3) + ')';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    /* Outer calm reference ring */
    ctx.beginPath();
    ctx.arc(g.cx, g.cy, baseR * 1.08, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(' + prof.glowRgb + ', 0.15)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    /* Symbolic eyelid contour (smooth cubic curves) */
    var eyeHalfW = baseR * 1.18;
    var eyeHalfH = Math.max(2, baseR * 0.60 * openness);

    ctx.beginPath();
    ctx.moveTo(g.cx - eyeHalfW, g.cy);
    ctx.bezierCurveTo(
      g.cx - eyeHalfW * 0.48, g.cy - eyeHalfH * 1.45,
      g.cx + eyeHalfW * 0.48, g.cy - eyeHalfH * 1.45,
      g.cx + eyeHalfW, g.cy
    );
    ctx.bezierCurveTo(
      g.cx + eyeHalfW * 0.48, g.cy + eyeHalfH * 1.45,
      g.cx - eyeHalfW * 0.48, g.cy + eyeHalfH * 1.45,
      g.cx - eyeHalfW, g.cy
    );
    ctx.closePath();

    ctx.fillStyle = 'rgba(' + prof.glowRgb + ', ' + (0.05 + openness * 0.12).toFixed(3) + ')';
    ctx.fill();
    ctx.strokeStyle = prof.accentHex;
    ctx.lineWidth = 2.6;
    ctx.shadowColor = prof.accentHex;
    ctx.shadowBlur = 12 * openness;
    ctx.stroke();

    /* Inner luminous iris & core (gently disappears when lids seal) */
    ctx.shadowBlur = 0;
    if (openness > 0.14) {
      var irisR = baseR * 0.34 * Math.min(1, openness * 1.08);
      ctx.beginPath();
      ctx.arc(g.cx, g.cy, irisR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + prof.glowRgb + ', ' + (0.30 + openness * 0.52).toFixed(3) + ')';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(g.cx, g.cy, irisR * 0.40, 0, Math.PI * 2);
      ctx.fillStyle = prof.accentCore;
      ctx.fill();
    }

    /* Calm blink progress indicator beneath eye */
    var fontStack = getLang() === 'hi'
      ? '"Noto Sans Devanagari", "Inter", sans-serif'
      : '"Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    ctx.font = '600 13px ' + fontStack;
    ctx.fillText(currentCycle + ' / ' + totalCycles, g.cx, g.cy + baseR * 1.38);

    ctx.restore();
  }

  /* PHASE 3: Near-Far Focus Shift (25s) — 5s Alternating Ciliary Muscle Release */
  function renderFocusPhase(ctx, prof, elapsedMs) {
    var g = getStageGeometry();
    var maxR = Math.min(g.w, g.usableH) * 0.33;

    var segMs = prof.focusSegmentSec * 1000;
    var segIdx = Math.floor(elapsedMs / segMs);
    var segElapsed = elapsedMs % segMs;
    var segProgress = segElapsed / segMs; /* 0..1 */
    var segRemSec = Math.max(1, Math.ceil((segMs - segElapsed) / 1000));
    var isNear = (segIdx % 2 === 0);

    /* Update live cue text cleanly (separate from chime trigger) */
    var cueKey = isNear ? 'near' : 'far';
    if (cueKey !== state.lastFocusCueState) {
      state.lastFocusCueState = cueKey;
      setCueText(t(isNear ? 'relief_cue_focus_near' : 'relief_cue_focus_far'));
    }

    /* Play gentle Near/Far chime strictly ONCE per 5s segment */
    if (segIdx !== state.lastFocusChimeSeg) {
      state.lastFocusChimeSeg = segIdx;
      if (global.OpticAudio && typeof global.OpticAudio.playChime === 'function') {
        global.OpticAudio.playChime(isNear ? 'focus_near' : 'focus_far');
      }
    }

    ctx.save();

    /* Outer horizon boundary ring */
    ctx.beginPath();
    ctx.arc(g.cx, g.cy, maxR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(' + prof.glowRgb + ', ' + (isNear ? '0.13' : '0.36') + ')';
    ctx.lineWidth = isNear ? 1.5 : 2.4;
    ctx.setLineDash([7, 8]);
    ctx.stroke();
    ctx.setLineDash([]);

    /* Converging (Near) or Expanding (Far) depth ring */
    var depthR = isNear
      ? maxR * (0.94 - easeInOutSine(segProgress) * 0.64)
      : maxR * (0.28 + easeInOutSine(segProgress) * 0.72);

    ctx.beginPath();
    ctx.arc(g.cx, g.cy, depthR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(' + prof.glowRgb + ', ' + (isNear ? '0.46' : '0.32') + ')';
    ctx.lineWidth = 2;
    ctx.stroke();

    /* 5-second progress arc */
    var arcR = maxR * 0.48;
    ctx.beginPath();
    ctx.arc(g.cx, g.cy, arcR, -Math.PI / 2, -Math.PI / 2 + segProgress * Math.PI * 2);
    ctx.strokeStyle = prof.accentHex;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.stroke();

    if (isNear) {
      /* Crisp near fixation anchor with subtle 4-tick clinical reticle */
      var nearGlow = ctx.createRadialGradient(g.cx, g.cy, 4, g.cx, g.cy, 46);
      nearGlow.addColorStop(0, 'rgba(' + prof.glowRgb + ', 0.45)');
      nearGlow.addColorStop(1, 'rgba(' + prof.glowRgb + ', 0)');
      ctx.beginPath();
      ctx.arc(g.cx, g.cy, 46, 0, Math.PI * 2);
      ctx.fillStyle = nearGlow;
      ctx.fill();

      /* 4 subtle alignment ticks around focal dot */
      ctx.strokeStyle = 'rgba(' + prof.glowRgb + ', 0.52)';
      ctx.lineWidth = 1.6;
      var tIn = 21;
      var tOut = 28;
      ctx.beginPath();
      ctx.moveTo(g.cx - tOut, g.cy); ctx.lineTo(g.cx - tIn, g.cy);
      ctx.moveTo(g.cx + tIn, g.cy);  ctx.lineTo(g.cx + tOut, g.cy);
      ctx.moveTo(g.cx, g.cy - tOut); ctx.lineTo(g.cx, g.cy - tIn);
      ctx.moveTo(g.cx, g.cy + tIn);  ctx.lineTo(g.cx, g.cy + tOut);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(g.cx, g.cy, 14, 0, Math.PI * 2);
      ctx.fillStyle = prof.accentHex;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(g.cx, g.cy, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = prof.accentCore;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(g.cx, g.cy, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = '#0B0F14';
      ctx.fill();
    } else {
      /* Soft open center encourages eyes to lift away to a distant point across the room */
      ctx.beginPath();
      ctx.arc(g.cx, g.cy, 10, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(' + prof.glowRgb + ', 0.30)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    /* Calm segment timer beneath circle */
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.68)';
    ctx.font = '600 13px "Inter", sans-serif';
    ctx.fillText(segRemSec + 's', g.cx, g.cy + maxR + 24);

    ctx.restore();
  }

  /* PHASE 4: 20-20-20 Dark Rest (20s) — True OLED Black + Ultra-Dim Breathing Ring */
  function renderDarkRestPhase(ctx, prof, elapsedMs) {
    var g = getStageGeometry();
    var phaseMs = PHASES[3].durationSec * 1000;
    var remainingRatio = Math.max(0, 1 - (elapsedMs / phaseMs));
    var pulse = 0.5 + 0.5 * Math.sin((elapsedMs / 1000) * 1.1);

    ctx.save();

    /* Ultra-dim breathing aura (barely visible if peeking, zero glare on closed lids) */
    var r = 46 + pulse * 14;
    ctx.beginPath();
    ctx.arc(g.cx, g.cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(' + prof.glowRgb + ', ' + (0.035 + pulse * 0.045).toFixed(3) + ')';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(g.cx, g.cy, 46, -Math.PI / 2, -Math.PI / 2 + remainingRatio * Math.PI * 2);
    ctx.strokeStyle = 'rgba(' + prof.glowRgb + ', 0.12)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     6. MAIN 60FPS LOOP & CALM AUTO-TRANSITION OVERLAY
     ------------------------------------------------------------------------ */
  function syncTransitionOverlayText(phase) {
    var stepEl = $('relief-transition-step');
    var titleEl = $('relief-transition-title');
    var descEl = $('relief-transition-desc');
    if (stepEl) stepEl.textContent = t('next_phase') + ' • ' + phase.number + ' / ' + PHASES.length;
    if (titleEl) titleEl.textContent = t(phase.titleKey);
    if (descEl) descEl.textContent = t(phase.cueKey);
  }

  function showTransitionOverlay(phase, onReadyToResume) {
    state.inTransition = true;
    var mySid = state.sessionId;
    var ov = $('relief-transition-overlay');
    var countEl = $('relief-transition-count');

    syncTransitionOverlayText(phase);

    /* Show calm breathing dot while assistant speaks — reveal 3-2-1 ONLY when countdown starts */
    if (countEl) {
      countEl.textContent = '•';
      countEl.style.opacity = '0.65';
    }
    if (ov) ov.hidden = false;

    /* Pre-shift to pure black darkness smoothly as Step 4 begins */
    if (phase.key === 'dark') {
      setDarkRestDimming(true);
    }

    clearCanvas();

    function beginInlineCountdown() {
      if (!state.running || mySid !== state.sessionId) return;
      if (countEl) countEl.style.opacity = '1';

      if (global.OpticAudio && typeof global.OpticAudio.runCountdown === 'function') {
        global.OpticAudio.runCountdown(function () {
          if (!state.running || mySid !== state.sessionId) return;
          if (ov) ov.hidden = true;
          state.inTransition = false;
          state.lastFrameTs = global.performance ? global.performance.now() : Date.now();
          if (typeof onReadyToResume === 'function') onReadyToResume();
        }, {
          overlay: false,
          targetEl: countEl,
          stepMs: 900
        });
      } else {
        if (ov) ov.hidden = true;
        state.inTransition = false;
        state.lastFrameTs = global.performance ? global.performance.now() : Date.now();
        if (typeof onReadyToResume === 'function') onReadyToResume();
      }
    }

    if (global.OpticAudio && typeof global.OpticAudio.speakReliefStepTransition === 'function') {
      global.OpticAudio.speakReliefStepTransition(phase.number, beginInlineCountdown);
    } else {
      beginInlineCountdown();
    }
  }

  function advanceToNextPhase() {
    var prevPhase = PHASES[state.phaseIndex];
    if (prevPhase) {
      state.completedPhasesMs += prevPhase.durationSec * 1000;
    }

    state.phaseIndex += 1;
    state.phaseElapsedMs = 0;
    state.totalElapsedMs = Math.min(TOTAL_DURATION_SEC * 1000, state.completedPhasesMs);
    state.trailPoints = [];
    state.lastBlinkState = '';
    state.lastFocusCueState = '';
    state.lastFocusChimeSeg = -1;

    if (state.phaseIndex >= PHASES.length) {
      updateHud();
      finishSession();
      return;
    }

    var nextPhase = PHASES[state.phaseIndex];
    updatePhaseHeader(nextPhase, nextPhase.key === 'dark' ? t('relief_cue_dark_rest') : t(nextPhase.cueKey));
    updateHud();

    showTransitionOverlay(nextPhase, function () {
      if (!state.running) return;
      state.rafId = global.requestAnimationFrame(tickFrame);
    });
  }

  function tickFrame(ts) {
    if (!state.running || state.inTransition) return;

    if (!state.paused) {
      if (!state.lastFrameTs) state.lastFrameTs = ts;
      /* Clamp frame delta to prevent clock jump on wake or lag spikes */
      var dt = Math.min(100, Math.max(0, ts - state.lastFrameTs));
      state.lastFrameTs = ts;

      var phase = PHASES[state.phaseIndex];
      var phaseLimitMs = phase.durationSec * 1000;

      state.phaseElapsedMs = Math.min(phaseLimitMs, state.phaseElapsedMs + dt);
      state.totalElapsedMs = Math.min(TOTAL_DURATION_SEC * 1000, state.completedPhasesMs + state.phaseElapsedMs);

      var prof = getModeProfile(state.mode);
      if (state.ctx) {
        clearCanvas();
        if (phase.key === 'orbit') renderOrbitPhase(state.ctx, prof, state.phaseElapsedMs);
        else if (phase.key === 'blink') renderBlinkPhase(state.ctx, prof, state.phaseElapsedMs);
        else if (phase.key === 'focus') renderFocusPhase(state.ctx, prof, state.phaseElapsedMs);
        else if (phase.key === 'dark') renderDarkRestPhase(state.ctx, prof, state.phaseElapsedMs);
      }

      updateHud();

      if (state.phaseElapsedMs >= phaseLimitMs) {
        advanceToNextPhase();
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
    } else {
      if (state.paused) {
        state.paused = false;
        state.lastFrameTs = global.performance ? global.performance.now() : Date.now();
      }
      acquireWakeLock();
    }
  }

  /* ------------------------------------------------------------------------
     7. LIFECYCLE: START, STOP, COMPLETE & COMPLETION SUMMARY RENDER
     ------------------------------------------------------------------------ */
  function start(mode, callbacks) {
    stop(true);

    var cbs = callbacks || {};
    state.sessionId += 1;
    state.mode = (mode === 'gamer' || mode === 'night') ? mode : 'office';
    state.running = true;
    state.paused = false;
    state.inTransition = false;
    state.phaseIndex = 0;
    state.completedPhasesMs = 0;
    state.phaseElapsedMs = 0;
    state.totalElapsedMs = 0;
    state.lastFrameTs = 0;
    state.trailPoints = [];
    state.lastBlinkState = '';
    state.lastFocusCueState = '';
    state.lastFocusChimeSeg = -1;
    state.reducedMotion = detectReducedMotion();
    state.onCompleteCallback = typeof cbs.onComplete === 'function' ? cbs.onComplete : null;
    state.onAbortCallback = typeof cbs.onAbort === 'function' ? cbs.onAbort : null;

    var ov = $('relief-transition-overlay');
    if (ov) ov.hidden = true;

    setDarkRestDimming(false);
    applyModeTheme(state.mode);
    acquireWakeLock();

    resizeCanvas();
    updatePhaseHeader(PHASES[0]);
    updateHud();

    state.rafId = global.requestAnimationFrame(tickFrame);
  }

  function stop(silent) {
    var wasRunning = state.running;
    state.sessionId += 1;
    state.running = false;
    state.paused = false;
    state.inTransition = false;

    if (state.rafId) {
      global.cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }

    var ov = $('relief-transition-overlay');
    if (ov) ov.hidden = true;

    /* Immediately stop any mid-transition speech or countdown so audio never leaks */
    if (wasRunning && global.OpticAudio && typeof global.OpticAudio.stopAll === 'function') {
      global.OpticAudio.stopAll();
    }

    releaseWakeLock();
    clearModeTheme();
    clearCanvas();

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

  function finishSession() {
    if (!state.running) return;
    var finishedMode = state.mode;
    var completeCb = state.onCompleteCallback;

    state.sessionId += 1;
    state.running = false;
    state.paused = false;
    state.inTransition = false;
    if (state.rafId) {
      global.cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }

    var ov = $('relief-transition-overlay');
    if (ov) ov.hidden = true;

    releaseWakeLock();
    clearModeTheme();

    var savedEntry = null;
    if (global.OpticStorage && typeof global.OpticStorage.recordActivity === 'function') {
      savedEntry = global.OpticStorage.recordActivity({
        type: 'relief',
        mode: finishedMode,
        durationSec: TOTAL_DURATION_SEC
      });
    } else {
      savedEntry = {
        id: 'relief_local',
        type: 'relief',
        mode: finishedMode,
        durationSec: TOTAL_DURATION_SEC,
        timestamp: Date.now()
      };
    }

    state.onCompleteCallback = null;
    state.onAbortCallback = null;

    renderCompletionResult(savedEntry, { silent: false });

    if (typeof completeCb === 'function') {
      completeCb(savedEntry);
    }
  }

  function renderCompletionResult(entry, options) {
    if (!entry) return;
    var opts = options || {};
    var lang = getLang();
    state.lastRenderedEntry = entry;

    var pillEl = $('result-type-pill');
    var testBlock = $('result-test-block');
    var reliefBlock = $('result-relief-block');
    if (pillEl) pillEl.textContent = t('result_pill_relief');
    if (testBlock) testBlock.hidden = true;
    if (reliefBlock) reliefBlock.hidden = false;

    var modeMeta = $('relief-done-mode');
    if (modeMeta) {
      modeMeta.textContent = t('relief_done_meta_tpl', { mode: getModeFullText(entry.mode) });
    }

    var streakEl = $('relief-done-streak');
    if (streakEl) {
      var streak = global.OpticStorage ? global.OpticStorage.getStats().currentStreak : 1;
      streakEl.textContent = streak === 1
        ? t('streak_days_singular')
        : t('streak_days_plural', { n: streak });
    }

    var noteEl = $('relief-assistant-note');
    var spokenLine = '';
    if (!opts.silent && global.OpticAudio && typeof global.OpticAudio.speakReliefComplete === 'function') {
      spokenLine = global.OpticAudio.speakReliefComplete();
    } else if (global.OpticI18n) {
      var prof = global.OpticStorage ? global.OpticStorage.getProfile() : { callName: '' };
      spokenLine = global.OpticI18n.getVoiceScript('relief_complete', { callName: prof.callName || '' }, lang);
    }
    if (noteEl && spokenLine) {
      noteEl.textContent = spokenLine;
    }

    /* Defer Ad & Affiliate rendering by 1 frame so #view-result has live layout width */
    global.requestAnimationFrame(function () {
      if (global.OpticAds) {
        if (typeof global.OpticAds.refreshSlot === 'function') {
          global.OpticAds.refreshSlot('result_native');
        }
        if (typeof global.OpticAds.renderAffiliates === 'function') {
          global.OpticAds.renderAffiliates();
        }
      }
    });
  }

  function refreshResultLanguage() {
    var reliefBlock = $('result-relief-block');
    if (state.lastRenderedEntry && reliefBlock && !reliefBlock.hidden) {
      renderCompletionResult(state.lastRenderedEntry, { silent: true });
    }
    if (state.running) {
      var phase = PHASES[state.phaseIndex] || PHASES[0];
      /* Reset cue caches so live Blink / Focus cue re-renders immediately in new language without extra chime */
      state.lastBlinkState = '';
      state.lastFocusCueState = '';
      updatePhaseHeader(phase, phase.key === 'dark' ? t('relief_cue_dark_rest') : t(phase.cueKey));
      updateHud();
      if (state.inTransition) {
        syncTransitionOverlayText(phase);
      }
    }
  }

  /* ------------------------------------------------------------------------
     8. INITIALIZATION & CLEAN LISTENERS
     ------------------------------------------------------------------------ */
  function init() {
    if (state.initialized) return;
    state.initialized = true;

    state.canvas = $('relief-canvas');
    if (state.canvas) {
      state.ctx = state.canvas.getContext('2d');
      if (typeof global.ResizeObserver === 'function' && state.canvas.parentElement) {
        state.resizeObserver = new global.ResizeObserver(function () {
          if (state.running) resizeCanvas();
        });
        state.resizeObserver.observe(state.canvas.parentElement);
      }
    }

    global.addEventListener('resize', function () {
      if (state.running) resizeCanvas();
    });

    if (global.document) {
      global.document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    /* Strict Online-Only integration: abort active session immediately if data drops */
    if (global.OpticNetwork && typeof global.OpticNetwork.onDisconnect === 'function') {
      global.OpticNetwork.onDisconnect(function () {
        if (state.running) {
          stop(false);
        }
      });
    }
  }

  global.OpticReliefEngine = {
    init: init,
    start: start,
    stop: stop,
    renderCompletionResult: renderCompletionResult,
    refreshResultLanguage: refreshResultLanguage,
    isRunning: function () { return state.running; },
    getCurrentMode: function () { return state.mode; },
    getPhases: function () { return PHASES.slice(); }
  };
})(window);
