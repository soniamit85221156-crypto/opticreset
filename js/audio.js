/* ==========================================================================
   OpticReset — Part 4B (v2.0 Audited): AI-Style VoiceBrain & Singing Bowl Engine
   File: js/audio.js
   Exposes: window.OpticAudio
   • Zero-MP3 Web Audio Singing Bowl / Bell Chime (warm harmonic shimmer, zero clipping)
   • Smart sentence chunking with calm breath pauses (fixes Chrome 15s cutoff + natural rhythm)
   • Strong utterance reference (fixes Chrome GC dropped-onend bug)
   • Post-cancel micro-delay (fixes Android Chrome / Safari utterance swallow bug)
   • Safe mute-unlock protocol (muting mid-briefing unlocks Prep Begin button immediately)
   • Complete context-aware speech orchestration (Onboarding, Prep, 3-2-1, Relief, Results)
   ========================================================================== */
(function (global) {
  'use strict';

  var audioCtx = null;
  var availableVoices = [];
  var currentUtterance = null; /* Strong ref prevents Chrome GC mid-speech bug */
  var speakSessionId = 0;
  var countdownSessionId = 0;

  var cancelDelayTimer = null;
  var chunkPauseTimer = null;
  var fallbackEndTimer = null;
  var countdownTimer = null;
  var captionHideTimer = null;
  var reliefBellDelayTimer = null;

  var isSpeakingNow = false;
  var pendingEndCallback = null;
  var pendingKeepCaption = false;
  var initialized = false;

  /* ------------------------------------------------------------------------
     1. WEB AUDIO SINGING BOWL / BELL CHIME ENGINE (ZERO EXTERNAL FILES)
     ------------------------------------------------------------------------ */
  function getAudioContext() {
    if (!audioCtx) {
      var Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      try {
        audioCtx = new Ctx();
      } catch (e) {
        return null;
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (e) { /* ignore */ }
    }
    return audioCtx;
  }

  function unlock() {
    getAudioContext();
    loadVoices();
  }

  function isChimeEnabled() {
    if (global.OpticStorage && typeof global.OpticStorage.getSettings === 'function') {
      return global.OpticStorage.getSettings().chimeEnabled !== false;
    }
    return true;
  }

  function isVoiceEnabled() {
    if (global.OpticStorage && typeof global.OpticStorage.getSettings === 'function') {
      return global.OpticStorage.getSettings().voiceEnabled !== false;
    }
    return true;
  }

  function playToneCluster(ctx, startTime, freqs, duration, masterPeak) {
    var master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, startTime);
    master.gain.linearRampToValueAtTime(masterPeak, startTime + 0.04);
    master.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    master.connect(ctx.destination);

    for (var i = 0; i < freqs.length; i++) {
      var item = freqs[i];
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = item.type || 'sine';
      osc.frequency.setValueAtTime(item.hz, startTime);
      g.gain.setValueAtTime(item.weight, startTime);
      osc.connect(g);
      g.connect(master);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.08);
    }
  }

  /* Chime modes: 'tick' | 'soft' | 'focus_near' | 'focus_far' | 'bell' | 'success' */
  function playChime(type, forceChime) {
    if (!forceChime && !isChimeEnabled()) return;
    var ctx = getAudioContext();
    if (!ctx) return;

    var now = ctx.currentTime + 0.01;
    var mode = type || 'soft';

    try {
      if (mode === 'tick') {
        playToneCluster(ctx, now, [
          { hz: 528, weight: 0.85 },
          { hz: 1056, weight: 0.15 }
        ], 0.24, 0.055);
        return;
      }

      if (mode === 'focus_near') {
        playToneCluster(ctx, now, [
          { hz: 396, weight: 0.82 },
          { hz: 792, weight: 0.18 }
        ], 0.85, 0.065);
        return;
      }

      if (mode === 'focus_far') {
        playToneCluster(ctx, now, [
          { hz: 528, weight: 0.8 },
          { hz: 1056, weight: 0.2 }
        ], 0.95, 0.07);
        return;
      }

      if (mode === 'success') {
        playToneCluster(ctx, now, [
          { hz: 432, weight: 0.75 },
          { hz: 648, weight: 0.25 }
        ], 1.15, 0.075);
        playToneCluster(ctx, now + 0.22, [
          { hz: 540, weight: 0.75 },
          { hz: 810, weight: 0.25 }
        ], 1.45, 0.08);
        return;
      }

      if (mode === 'bell') {
        /* Warm Tibetan Singing Bowl with natural gentle 1.6 Hz shimmer */
        playToneCluster(ctx, now, [
          { hz: 432.0, weight: 0.56 },
          { hz: 433.6, weight: 0.34 },
          { hz: 864.0, weight: 0.16 },
          { hz: 1291.0, weight: 0.07 }
        ], 3.1, 0.125);
        return;
      }

      /* Default 'soft' step transition chime */
      playToneCluster(ctx, now, [
        { hz: 528.0, weight: 0.65 },
        { hz: 529.2, weight: 0.25 },
        { hz: 1056.0, weight: 0.12 }
      ], 1.45, 0.08);
    } catch (e) {
      /* Never crash if audio node fails */
    }
  }

  /* ------------------------------------------------------------------------
     2. VOICE DISCOVERY, PURE LANGUAGE PICKER & LIVE CAPTION BAR
     ------------------------------------------------------------------------ */
  function loadVoices() {
    if (!global.speechSynthesis || typeof global.speechSynthesis.getVoices !== 'function') {
      return [];
    }
    try {
      var list = global.speechSynthesis.getVoices();
      if (list && list.length) {
        availableVoices = list;
      }
    } catch (e) { /* ignore */ }
    return availableVoices;
  }

  function pickBestVoice(lang) {
    var list = loadVoices();
    if (!list.length) return null;

    var prefix = lang === 'hi' ? 'hi' : 'en';
    var matches = [];
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (!v || !v.lang) continue;
      /* Handles both 'hi-IN' and Android WebView 'hi_IN' */
      var norm = String(v.lang).toLowerCase().replace('_', '-');
      if (norm === prefix || norm.indexOf(prefix + '-') === 0) {
        matches.push(v);
      }
    }
    if (!matches.length) {
      /* Return null so OS TTS engine selects its native synthesizer for utt.lang */
      return null;
    }

    var preferred = lang === 'hi'
      ? ['natural', 'neural', 'swara', 'madhur', 'google हिन्दी', 'google hindi', 'lekha', 'heera', 'india']
      : ['natural', 'neural', 'samantha', 'serena', 'ava', 'allison', 'google us english', 'google uk english', 'karen', 'moira', 'daniel'];

    for (var p = 0; p < preferred.length; p++) {
      var hint = preferred[p];
      for (var m = 0; m < matches.length; m++) {
        var name = String(matches[m].name || '').toLowerCase();
        if (name.indexOf(hint) !== -1) {
          return matches[m];
        }
      }
    }

    /* Prefer en-US / en-GB over obscure locales in English mode */
    if (lang === 'en') {
      for (var eIdx = 0; eIdx < matches.length; eIdx++) {
        var elang = String(matches[eIdx].lang).toLowerCase().replace('_', '-');
        if (elang === 'en-us' || elang === 'en-gb') return matches[eIdx];
      }
    }

    return matches[0];
  }

  function showCaption(text, speaking) {
    var bar = global.document && global.document.getElementById('assistant-caption-bar');
    var txtEl = global.document && global.document.getElementById('assistant-caption-text');
    var dot = global.document && global.document.getElementById('assistant-wave');
    if (!bar || !txtEl) return;

    if (captionHideTimer) {
      global.clearTimeout(captionHideTimer);
      captionHideTimer = null;
    }

    if (!text) {
      bar.hidden = true;
      if (dot) dot.classList.remove('is-speaking');
      return;
    }

    txtEl.textContent = text;
    bar.hidden = false;
    if (dot) {
      dot.classList.toggle('is-speaking', Boolean(speaking));
    }
  }

  function hideCaptionSoon(delayMs) {
    if (captionHideTimer) global.clearTimeout(captionHideTimer);
    captionHideTimer = global.setTimeout(function () {
      var bar = global.document && global.document.getElementById('assistant-caption-bar');
      var dot = global.document && global.document.getElementById('assistant-wave');
      if (dot) dot.classList.remove('is-speaking');
      if (bar) bar.hidden = true;
    }, delayMs !== undefined ? delayMs : 2600);
  }

  function hideCaptionNow() {
    if (captionHideTimer) {
      global.clearTimeout(captionHideTimer);
      captionHideTimer = null;
    }
    var bar = global.document && global.document.getElementById('assistant-caption-bar');
    var dot = global.document && global.document.getElementById('assistant-wave');
    if (dot) dot.classList.remove('is-speaking');
    if (bar) bar.hidden = true;
  }

  /* ------------------------------------------------------------------------
     3. SENTENCE CHUNKING & BULLETPROOF SPEECH PIPELINE
     ------------------------------------------------------------------------ */
  function splitCalmChunks(text) {
    var clean = String(text || '').trim().replace(/\s+/g, ' ');
    if (!clean) return [];

    /* Split on English (. ! ?) and Devanagari Purna Viram (।) while preserving punctuation */
    var rawParts = clean.match(/[^.!?।]+[.!?।]*/g) || [clean];
    var chunks = [];
    for (var i = 0; i < rawParts.length; i++) {
      var part = rawParts[i].trim();
      if (part) chunks.push(part);
    }
    return chunks.length ? chunks : [clean];
  }

  function clearSpeechTimers() {
    if (cancelDelayTimer) {
      global.clearTimeout(cancelDelayTimer);
      cancelDelayTimer = null;
    }
    if (chunkPauseTimer) {
      global.clearTimeout(chunkPauseTimer);
      chunkPauseTimer = null;
    }
    if (fallbackEndTimer) {
      global.clearTimeout(fallbackEndTimer);
      fallbackEndTimer = null;
    }
    if (reliefBellDelayTimer) {
      global.clearTimeout(reliefBellDelayTimer);
      reliefBellDelayTimer = null;
    }
  }

  /* options.resolvePending = true when user mutes mid-briefing so Prep Begin unlocks cleanly */
  function stopSpeech(options) {
    var resolvePending = Boolean(options && options.resolvePending);
    var savedCb = resolvePending ? pendingEndCallback : null;

    speakSessionId += 1;
    isSpeakingNow = false;
    currentUtterance = null;
    pendingEndCallback = null;
    clearSpeechTimers();

    if (global.speechSynthesis) {
      try {
        global.speechSynthesis.cancel();
      } catch (e) { /* ignore */ }
    }

    var dot = global.document && global.document.getElementById('assistant-wave');
    if (dot) dot.classList.remove('is-speaking');

    if (savedCb) {
      try { savedCb({ interruptedByMute: true }); } catch (e) { /* ignore */ }
    }
  }

  function stopCountdown() {
    countdownSessionId += 1;
    if (countdownTimer) {
      global.clearTimeout(countdownTimer);
      countdownTimer = null;
    }
    var ov = global.document && global.document.getElementById('overlay-countdown');
    if (ov) ov.hidden = true;
  }

  function stopAll() {
    stopSpeech({ resolvePending: false });
    stopCountdown();
    hideCaptionNow();
  }

  /* Call when user toggles Voice OFF in Header/Settings: stops sound & unlocks waiting UI */
  function handleVoiceMuteToggle(isNowEnabled) {
    if (!isNowEnabled) {
      stopSpeech({ resolvePending: true });
      if (!pendingKeepCaption) {
        hideCaptionSoon(1800);
      }
    }
  }

  function speakText(text, options) {
    var opts = options || {};
    var onEnd = typeof opts.onEnd === 'function' ? opts.onEnd : function () {};
    var keepCaption = Boolean(opts.keepCaption);
    var lang = opts.lang || (global.OpticI18n ? global.OpticI18n.getLang() : 'en');
    var cleanText = String(text || '').trim();

    /* Abort any previous utterance cleanly without firing stale callbacks */
    stopSpeech({ resolvePending: false });

    var myId = speakSessionId;
    pendingEndCallback = onEnd;
    pendingKeepCaption = keepCaption;

    if (!cleanText) {
      pendingEndCallback = null;
      onEnd({ empty: true });
      return '';
    }

    var voiceOn = opts.forceVoice ? true : isVoiceEnabled();
    var synthAvailable = Boolean(
      voiceOn &&
      global.speechSynthesis &&
      typeof global.SpeechSynthesisUtterance === 'function'
    );

    if (!synthAvailable) {
      showCaption(cleanText, false);
      if (!keepCaption) {
        hideCaptionSoon(Math.max(2600, Math.min(6500, cleanText.length * 46)));
      }
      var mutedDelay = opts.mutedDelayMs !== undefined ? opts.mutedDelayMs : 120;
      chunkPauseTimer = global.setTimeout(function () {
        if (myId !== speakSessionId) return;
        var cb = pendingEndCallback;
        pendingEndCallback = null;
        if (cb) cb({ muted: true });
      }, mutedDelay);
      return cleanText;
    }

    var chunks = opts.noChunk ? [cleanText] : splitCalmChunks(cleanText);
    var chunkIndex = 0;

    showCaption(cleanText, true);
    isSpeakingNow = true;

    function completeAll() {
      if (myId !== speakSessionId) return;
      isSpeakingNow = false;
      currentUtterance = null;
      clearSpeechTimers();

      var dot = global.document && global.document.getElementById('assistant-wave');
      if (dot) dot.classList.remove('is-speaking');
      if (!keepCaption) hideCaptionSoon(2600);

      var cb = pendingEndCallback;
      pendingEndCallback = null;
      if (cb) cb({ completed: true });
    }

    function speakNextChunk() {
      if (myId !== speakSessionId) return;
      if (chunkIndex >= chunks.length) {
        completeAll();
        return;
      }

      var segment = chunks[chunkIndex];
      chunkIndex += 1;

      var segmentFinished = false;
      function onSegmentDone() {
        if (segmentFinished || myId !== speakSessionId) return;
        segmentFinished = true;
        if (fallbackEndTimer) {
          global.clearTimeout(fallbackEndTimer);
          fallbackEndTimer = null;
        }
        if (chunkIndex < chunks.length) {
          /* Calm 160ms natural breath pause between sentences */
          chunkPauseTimer = global.setTimeout(speakNextChunk, 160);
        } else {
          completeAll();
        }
      }

      try {
        var utt = new global.SpeechSynthesisUtterance(segment);
        currentUtterance = utt; /* Keep strong reference */

        utt.lang = lang === 'hi' ? 'hi-IN' : 'en-US';
        var chosenVoice = pickBestVoice(lang);
        if (chosenVoice) utt.voice = chosenVoice;

        /* Calm wellness cadence */
        utt.rate = opts.rate !== undefined ? opts.rate : (lang === 'hi' ? 0.91 : 0.89);
        utt.pitch = opts.pitch !== undefined ? opts.pitch : 0.96;
        utt.volume = 1;

        utt.onend = onSegmentDone;
        utt.onerror = function () {
          /* Intentional cancels already incremented speakSessionId, so myId won't match */
          if (myId !== speakSessionId) return;
          /* Any error on an active session falls back cleanly without ever locking UI */
          onSegmentDone();
        };

        global.speechSynthesis.speak(utt);

        /* Safety watchdog if mobile browser silently drops onend */
        var estMs = Math.max(2000, Math.min(14000, segment.length * 105 + 1800));
        fallbackEndTimer = global.setTimeout(onSegmentDone, estMs);
      } catch (e) {
        onSegmentDone();
      }
    }

    /* 50ms post-cancel buffer prevents Android Chrome / Safari swallowing new speech */
    cancelDelayTimer = global.setTimeout(speakNextChunk, 50);
    return cleanText;
  }

  function speakEvent(eventName, ctx, options) {
    if (!global.OpticI18n) {
      if (options && typeof options.onEnd === 'function') options.onEnd({ fallback: true });
      return '';
    }
    var profile = global.OpticStorage ? global.OpticStorage.getProfile() : { callName: '' };
    var mergedCtx = Object.assign({ callName: profile.callName || '' }, ctx || {});
    var line = global.OpticI18n.getVoiceScript(eventName, mergedCtx);
    return speakText(line, options);
  }

  /* ------------------------------------------------------------------------
     4. CALM 3-2-1 COUNTDOWN (FULLSCREEN OVERLAY & INLINE STEP TRANSITIONS)
     ------------------------------------------------------------------------ */
  function runCountdown(onComplete, options) {
    stopCountdown();
    var opts = options || {};
    var myCdId = countdownSessionId;
    var useOverlay = opts.overlay !== false;

    var ov = useOverlay && global.document ? global.document.getElementById('overlay-countdown') : null;
    var numEl = opts.targetEl || (global.document ? global.document.getElementById('countdown-number') : null);
    var labelEl = useOverlay && global.document ? global.document.getElementById('countdown-label') : null;

    if (labelEl && global.OpticI18n) {
      labelEl.textContent = global.OpticI18n.t('countdown_ready');
    }
    if (ov) ov.hidden = false;

    var steps = [3, 2, 1];
    var idx = 0;

    function tick() {
      if (myCdId !== countdownSessionId) return;

      if (idx >= steps.length) {
        if (ov) ov.hidden = true;
        if (typeof onComplete === 'function') onComplete();
        return;
      }

      var n = steps[idx];
      idx += 1;

      if (numEl) {
        numEl.textContent = String(n);
        numEl.classList.remove('is-pop');
        void numEl.offsetWidth; /* Trigger CSS pop animation cleanly */
        numEl.classList.add('is-pop');
      }

      playChime('tick');
      speakEvent('countdown_' + n, {}, {
        noChunk: true,
        keepCaption: false,
        rate: 0.94,
        mutedDelayMs: 650
      });

      countdownTimer = global.setTimeout(tick, opts.stepMs || 980);
    }

    tick();
  }

  /* ------------------------------------------------------------------------
     5. HIGH-LEVEL CONTEXT-AWARE ASSISTANT ORCHESTRATION HELPERS
     ------------------------------------------------------------------------ */
  function speakOnboardingWelcome(options) {
    playChime('success');
    return speakEvent('onboarding_welcome', {}, options);
  }

  function speakHomeGreeting(stats, lastTest, options) {
    if (!lastTest || lastTest.score === null) {
      return '';
    }
    var evt = lastTest.score < 75 ? 'home_welcome_back_strain' : 'home_welcome_back_fresh';
    return speakEvent(evt, { score: lastTest.score }, options);
  }

  function speakPrepBriefing(config, onDone) {
    var cfg = config || {};
    var eventName = 'prep_relief_office';

    if (cfg.type === 'test') {
      eventName = cfg.isReCheck ? 'prep_recheck' : 'prep_test';
    } else if (cfg.type === 'relief') {
      if (cfg.mode === 'gamer') eventName = 'prep_relief_gamer';
      else if (cfg.mode === 'night') eventName = 'prep_relief_night';
      else eventName = 'prep_relief_office';
    }

    return speakEvent(eventName, {}, {
      keepCaption: true,
      mutedDelayMs: 80,
      onEnd: function (info) {
        if (typeof onDone === 'function') onDone(info);
      }
    });
  }

  function speakReliefStepTransition(stepNumber, onDone) {
    var evt = 'relief_step_' + stepNumber + '_prep';
    playChime('soft');
    return speakEvent(evt, {}, {
      keepCaption: true,
      mutedDelayMs: 650,
      onEnd: onDone
    });
  }

  function speakReliefComplete(options) {
    var opts = options || {};
    var line = '';
    if (global.OpticI18n) {
      var profile = global.OpticStorage ? global.OpticStorage.getProfile() : { callName: '' };
      line = global.OpticI18n.getVoiceScript('relief_complete', { callName: profile.callName || '' });
    }

    /* Ring warm singing bowl first so user with closed eyes wakes gently */
    playChime('bell');

    stopSpeech({ resolvePending: false });
    var myId = speakSessionId;
    reliefBellDelayTimer = global.setTimeout(function () {
      if (myId !== speakSessionId) return;
      speakText(line, Object.assign({ keepCaption: false }, opts));
    }, 850);

    return line;
  }

  function resolveTestResultEvent(entry) {
    var score = Math.round(Number(entry && entry.score) || 0);
    var isHigh = score >= 75;

    /* Priority 1: Immediate Post-Relief Re-Check (Before vs After Relief!) */
    if (entry && entry.afterRelief) {
      if (entry.postReliefDelta !== null && entry.postReliefDelta > 0) {
        return { eventName: 'test_result_after_relief_up', score: score, delta: entry.postReliefDelta };
      }
      return { eventName: 'test_result_after_relief_steady', score: score, delta: 0 };
    }

    /* Priority 2: First-ever baseline test */
    if (!entry || entry.prevScore === null || entry.prevScore === undefined) {
      return {
        eventName: isHigh ? 'test_result_first_high' : 'test_result_first_low',
        score: score,
        delta: 0
      };
    }

    var diff = Number(entry.delta) || 0;
    if (diff > 0) {
      return {
        eventName: isHigh ? 'test_result_better_high' : 'test_result_better_low',
        score: score,
        delta: Math.abs(diff)
      };
    }
    if (diff < 0) {
      return {
        eventName: isHigh ? 'test_result_worse_high' : 'test_result_worse_low',
        score: score,
        delta: Math.abs(diff)
      };
    }
    return {
      eventName: isHigh ? 'test_result_same_high' : 'test_result_same_low',
      score: score,
      delta: 0
    };
  }

  function speakTestResult(entry, options) {
    var resolved = resolveTestResultEvent(entry);
    playChime('success');
    return speakEvent(resolved.eventName, {
      score: resolved.score,
      delta: resolved.delta
    }, options);
  }

  function previewVoiceAndChime() {
    unlock();
    playChime('bell', true);
    stopSpeech({ resolvePending: false });
    var myId = speakSessionId;
    reliefBellDelayTimer = global.setTimeout(function () {
      if (myId !== speakSessionId) return;
      speakEvent('voice_preview', {}, { forceVoice: true });
    }, 650);
  }

  /* ------------------------------------------------------------------------
     6. INITIALIZATION & FIRST-GESTURE AUDIO UNLOCK
     ------------------------------------------------------------------------ */
  function bindFirstGestureUnlock() {
    var events = ['pointerdown', 'touchstart', 'keydown'];
    function onGesture() {
      unlock();
      for (var i = 0; i < events.length; i++) {
        global.document.removeEventListener(events[i], onGesture, true);
      }
    }
    if (global.document) {
      for (var j = 0; j < events.length; j++) {
        global.document.addEventListener(events[j], onGesture, true);
      }
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    loadVoices();
    if (global.speechSynthesis && 'onvoiceschanged' in global.speechSynthesis) {
      global.speechSynthesis.onvoiceschanged = loadVoices;
    }
    bindFirstGestureUnlock();
  }

  global.OpticAudio = {
    init: init,
    unlock: unlock,
    playChime: playChime,
    speakText: speakText,
    speakEvent: speakEvent,
    runCountdown: runCountdown,
    speakOnboardingWelcome: speakOnboardingWelcome,
    speakHomeGreeting: speakHomeGreeting,
    speakPrepBriefing: speakPrepBriefing,
    speakReliefStepTransition: speakReliefStepTransition,
    speakReliefComplete: speakReliefComplete,
    speakTestResult: speakTestResult,
    resolveTestResultEvent: resolveTestResultEvent,
    previewVoiceAndChime: previewVoiceAndChime,
    handleVoiceMuteToggle: handleVoiceMuteToggle,
    stopSpeech: stopSpeech,
    stopCountdown: stopCountdown,
    stopAll: stopAll,
    showCaption: showCaption,
    hideCaptionNow: hideCaptionNow,
    isSpeaking: function () { return isSpeakingNow; },
    isVoiceEnabled: isVoiceEnabled,
    isChimeEnabled: isChimeEnabled
  };
})(window);
