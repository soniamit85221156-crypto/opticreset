/* ==========================================================================
   OpticReset — Part 7D: Master Application Controller & Activity Orchestrator
   File: js/app.js
   Exposes: window.OpticApp
   • Orchestrates Breathing Iris Splash -> Online Lock -> Onboarding -> Shell
   • Manages all 7 Views (Home, Prep, Test, Relief, Result, History, Settings)
   • Enforces Voice-Briefing Prep Lock, 3-2-1 Countdown & Before/After Re-Check Loop
   • Seamless 1-tap Pure English <-> Pure Hindi switch across every live element
   • Android/Browser Back button safety, JSON Backup/Restore, Reset & 5 Trust Modals
   • Future-proof Activity Runner architecture for adding new wellness tools anytime
   ========================================================================== */
(function (global) {
  'use strict';

  var SPLASH_FIRST_VISIT_MS = 2150;
  var SPLASH_RETURNING_MS = 950;

  var appState = {
    bootCompleted: false,
    waitingForInitialOnline: false,
    currentView: 'home',
    selectedMode: 'office',
    prepSessionId: 0,
    pendingPrep: null,
    prepReady: false,
    activeTrustDoc: null,
    homeGreetedThisVisit: false
  };

  var VIEW_IDS = [
    'view-home',
    'view-prep',
    'view-test',
    'view-relief',
    'view-result',
    'view-history',
    'view-settings'
  ];

  /* ------------------------------------------------------------------------
     1. DOM, I18N & TOAST HELPERS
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
    var wrap = $('toast-container');
    if (!wrap || !msg) return;

    var el = global.document.createElement('div');
    el.className = 'toast' + (variant ? ' toast-' + variant : '');
    el.textContent = msg;
    wrap.appendChild(el);

    /* Keep stack clean (max 3 simultaneous toasts) */
    while (wrap.children.length > 3) {
      wrap.removeChild(wrap.firstChild);
    }

    global.setTimeout(function () {
      el.classList.add('is-leaving');
      global.setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 220);
    }, 2800);
  }

  /* ------------------------------------------------------------------------
     2. VIEW ROUTER & FOCUS-STAGE MANAGEMENT
     ------------------------------------------------------------------------ */
  function setFocusStage(active) {
    if (global.document && global.document.body) {
      global.document.body.classList.toggle('is-focus-stage', Boolean(active));
    }
  }

  function pushStageHistoryState(viewName) {
    try {
      if (global.history && typeof global.history.pushState === 'function') {
        global.history.pushState({ opticView: viewName }, '', '#' + viewName);
      }
    } catch (e) { /* ignore on restricted origins */ }
  }

  function showView(viewName, options) {
    var opts = options || {};
    var targetId = 'view-' + viewName;

    for (var i = 0; i < VIEW_IDS.length; i++) {
      var el = $(VIEW_IDS[i]);
      if (!el) continue;
      var isTarget = VIEW_IDS[i] === targetId;
      el.hidden = !isTarget;
      el.classList.toggle('is-active', isTarget);
    }

    appState.currentView = viewName;

    var isFocus = (viewName === 'prep' || viewName === 'test' || viewName === 'relief');
    setFocusStage(isFocus);

    /* Sync bottom navigation active tab */
    var navItems = global.document ? global.document.querySelectorAll('[data-nav]') : [];
    for (var n = 0; n < navItems.length; n++) {
      var navBtn = navItems[n];
      var match = navBtn.getAttribute('data-nav') === viewName;
      navBtn.classList.toggle('is-active', match);
      if (match) navBtn.setAttribute('aria-current', 'page');
      else navBtn.removeAttribute('aria-current');
    }

    /* Scroll to top smoothly when switching views */
    try { global.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) { global.scrollTo(0, 0); }

    if (opts.pushHistory && (isFocus || viewName === 'result')) {
      pushStageHistoryState(viewName);
    }

    /* Trigger view-specific fresh renders */
    if (viewName === 'home') {
      renderHomeDynamic();
      if (global.OpticHistoryUI) global.OpticHistoryUI.renderHomeSnapshot();
      if (global.OpticNotifications) global.OpticNotifications.maybeShowFirstSessionPrompt();
      if (global.OpticAds) global.OpticAds.refreshSlot('home_banner');
    } else if (viewName === 'history') {
      if (global.OpticHistoryUI) global.OpticHistoryUI.renderHistoryView();
    } else if (viewName === 'result') {
      /* Ensure live AdSense slot always measures non-zero width after #view-result unhides */
      global.requestAnimationFrame(function () {
        if (global.OpticAds) {
          global.OpticAds.refreshSlot('result_native');
          global.OpticAds.renderAffiliates();
        }
      });
    } else if (viewName === 'settings') {
      syncSettingsForm();
      if (global.OpticNotifications) global.OpticNotifications.syncSettingsUI();
    }
  }

  function abortActiveFlowsAndGoHome(silentStop) {
    appState.prepSessionId += 1;
    appState.pendingPrep = null;
    appState.prepReady = false;

    if (global.OpticFatigueTest && global.OpticFatigueTest.isRunning()) {
      global.OpticFatigueTest.stop(true);
    }
    if (global.OpticReliefEngine && global.OpticReliefEngine.isRunning()) {
      global.OpticReliefEngine.stop(true);
    }
    if (!silentStop && global.OpticAudio) {
      global.OpticAudio.stopAll();
    }
    if (global.document && global.document.body) {
      global.document.body.classList.remove('theme-night');
    }
    showView('home');
  }

  /* ------------------------------------------------------------------------
     3. DYNAMIC CALL-NAME CHIPS ENGINE (SHARED BY ONBOARDING & SETTINGS)
     ------------------------------------------------------------------------ */
  function renderCallNameChips(nameInputId, callInputId, chipsWrapId) {
    var nameEl = $(nameInputId);
    var callEl = $(callInputId);
    var wrap = $(chipsWrapId);
    if (!wrap) return;

    var rawName = nameEl ? nameEl.value : '';
    var currentCall = callEl ? callEl.value.trim() : '';
    var suggestions = global.OpticI18n
      ? global.OpticI18n.generateCallNameChips(rawName, getLang())
      : [rawName || 'Friend'];

    wrap.innerHTML = '';
    var frag = global.document.createDocumentFragment();

    for (var i = 0; i < suggestions.length; i++) {
      (function (label) {
        var btn = global.document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn';
        if (currentCall && currentCall.toLowerCase() === label.toLowerCase()) {
          btn.classList.add('is-active');
        }
        btn.textContent = label;
        btn.addEventListener('click', function () {
          if (callEl) {
            callEl.value = label;
            callEl.classList.remove('is-error');
          }
          var siblings = wrap.querySelectorAll('.chip-btn');
          for (var s = 0; s < siblings.length; s++) {
            siblings[s].classList.toggle('is-active', siblings[s] === btn);
          }
        });
        frag.appendChild(btn);
      })(suggestions[i]);
    }

    wrap.appendChild(frag);
  }

  function syncChipActiveHighlight(callInputId, chipsWrapId) {
    var callEl = $(callInputId);
    var wrap = $(chipsWrapId);
    if (!callEl || !wrap) return;
    var val = callEl.value.trim().toLowerCase();
    var btns = wrap.querySelectorAll('.chip-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('is-active', val && btns[i].textContent.trim().toLowerCase() === val);
    }
  }

  /* ------------------------------------------------------------------------
     4. HOME DYNAMIC GREETING, MODE SELECTOR & AUDIO CONTROLS SYNC
     ------------------------------------------------------------------------ */
  function renderHomeDynamic() {
    var titleEl = $('home-greeting-title');
    var subEl = $('home-greeting-sub');
    if (!global.OpticStorage || !global.OpticI18n) return;

    var profile = global.OpticStorage.getProfile();
    var stats = global.OpticStorage.getStats();
    var lastTest = global.OpticStorage.getLastTest();
    var callName = profile.callName || profile.name || (getLang() === 'hi' ? 'मित्र' : 'Friend');

    var tod = global.OpticI18n.getTimeOfDay();
    if (titleEl) {
      titleEl.textContent = t('greeting_' + tod, { callName: callName });
    }

    if (subEl) {
      if (lastTest && lastTest.score !== null) {
        if (lastTest.score < 75) {
          subEl.textContent = t('home_sub_returning_strain', { score: lastTest.score });
        } else {
          subEl.textContent = t('home_sub_returning_fresh', { score: lastTest.score });
        }
      } else if (stats.totalReliefs > 0) {
        subEl.textContent = t('home_sub_returning_relief', { count: stats.totalReliefs });
      } else {
        subEl.textContent = t('home_sub_default');
      }
    }

    syncModeSelectorUI();
  }

  function syncModeSelectorUI() {
    var btns = global.document ? global.document.querySelectorAll('[data-relief-mode]') : [];
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      var match = b.getAttribute('data-relief-mode') === appState.selectedMode;
      b.classList.toggle('is-selected', match);
      b.setAttribute('aria-checked', match ? 'true' : 'false');
    }
  }

  function syncVoiceControlsUI() {
    var settings = global.OpticStorage ? global.OpticStorage.getSettings() : { voiceEnabled: true, chimeEnabled: true };
    var voiceOn = settings.voiceEnabled !== false;
    var chimeOn = settings.chimeEnabled !== false;

    var pill = $('btn-voice-toggle');
    if (pill) {
      pill.classList.toggle('is-on', voiceOn);
      pill.setAttribute('aria-pressed', voiceOn ? 'true' : 'false');
      var lbl = pill.querySelector('.voice-pill-label');
      if (lbl) lbl.textContent = t(voiceOn ? 'voice_on' : 'voice_off');
    }

    var setVoice = $('set-voice-toggle');
    if (setVoice) setVoice.checked = voiceOn;

    var setChime = $('set-chime-toggle');
    if (setChime) setChime.checked = chimeOn;
  }

  function toggleVoiceEnabled(nextState) {
    if (!global.OpticStorage) return;
    var cur = global.OpticStorage.getSettings().voiceEnabled !== false;
    var target = typeof nextState === 'boolean' ? nextState : !cur;
    global.OpticStorage.updateSettings({ voiceEnabled: target });
    syncVoiceControlsUI();

    if (global.OpticAudio) {
      global.OpticAudio.unlock();
      global.OpticAudio.handleVoiceMuteToggle(target);
    }
  }

  /* ------------------------------------------------------------------------
     5. LANGUAGE SWITCH (100% PURE ENGLISH <-> 100% PURE HINDI)
     ------------------------------------------------------------------------ */
  function setLanguage(lang) {
    if (!global.OpticI18n) return;
    var cleanLang = lang === 'hi' ? 'hi' : 'en';
    var prevLang = global.OpticI18n.getLang();

    if (global.OpticStorage) {
      global.OpticStorage.updateSettings({ lang: cleanLang });
    }

    /* Stop any speech in the previous language immediately (and unlock Prep if needed) */
    if (prevLang !== cleanLang && global.OpticAudio) {
      global.OpticAudio.stopSpeech({ resolvePending: true });
    }

    global.OpticI18n.setLang(cleanLang);
    global.OpticI18n.applyToDOM();

    syncVoiceControlsUI();
    renderHomeDynamic();

    /* Refresh onboarding & settings call-name chips in pure target language */
    renderCallNameChips('onboard-name', 'onboard-callname', 'onboard-chips');
    renderCallNameChips('set-name', 'set-callname', 'set-chips');

    /* Refresh active sub-modules cleanly */
    if (global.OpticHistoryUI) global.OpticHistoryUI.renderAll();
    if (global.OpticNotifications) {
      global.OpticNotifications.syncSettingsUI();
      global.OpticNotifications.syncWithServiceWorker();
    }
    if (global.OpticAds) global.OpticAds.refreshAll();
    if (global.OpticNetwork) global.OpticNetwork.syncIndicator();
    if (global.OpticFatigueTest) global.OpticFatigueTest.refreshResultLanguage();
    if (global.OpticReliefEngine) global.OpticReliefEngine.refreshResultLanguage();

    /* Refresh Prep screen if currently open */
    if (appState.currentView === 'prep' && appState.pendingPrep) {
      refreshPrepCopyForLanguage();
    }

    /* Refresh open Trust modal if open */
    var trustModal = $('modal-trust');
    if (trustModal && !trustModal.hidden && appState.activeTrustDoc) {
      openTrustModal(appState.activeTrustDoc);
    }
  }

  function toggleLanguage() {
    setLanguage(getLang() === 'en' ? 'hi' : 'en');
  }

  /* ------------------------------------------------------------------------
     6. UNIVERSAL ACTIVITY RUNNER & PREP SCREEN (VOICE LOCK -> 3-2-1 -> GO)
     ------------------------------------------------------------------------ */
  function getPrepDisplayMeta(cfg) {
    if (cfg.type === 'test') {
      return {
        badge: t(cfg.isReCheck ? 'prep_recheck_badge' : 'prep_test_badge'),
        title: t(cfg.isReCheck ? 'prep_recheck_title' : 'prep_test_title')
      };
    }
    return {
      badge: t('prep_relief_badge') + ' • ' + (global.OpticI18n ? global.OpticI18n.getModeLabel(cfg.mode) : cfg.mode),
      title: t('prep_relief_title')
    };
  }

  function setPrepUnlockedUI(wasMuted) {
    var beginBtn = $('btn-prep-begin');
    var beginText = $('btn-prep-begin-text');
    var voiceState = $('prep-voice-state');
    var voiceLabel = $('prep-voice-label');
    var hintEl = $('prep-skip-note');

    appState.prepReady = true;

    if (beginBtn) {
      beginBtn.disabled = false;
      beginBtn.classList.remove('is-locked');
    }
    if (beginText) beginText.textContent = t('prep_begin_now');

    if (voiceState) {
      voiceState.classList.add('is-ready');
      voiceState.classList.toggle('is-muted', Boolean(wasMuted));
    }
    if (voiceLabel) {
      voiceLabel.textContent = t(wasMuted ? 'prep_muted_label' : 'prep_ready_label');
    }
    if (hintEl) {
      hintEl.textContent = t('prep_hint_ready');
    }
  }

  function refreshPrepCopyForLanguage() {
    var cfg = appState.pendingPrep;
    if (!cfg) return;
    var meta = getPrepDisplayMeta(cfg);
    var badgeEl = $('prep-badge');
    var titleEl = $('prep-title');
    var instrEl = $('prep-instruction');

    if (badgeEl) badgeEl.textContent = meta.badge;
    if (titleEl) titleEl.textContent = meta.title;

    if (instrEl && global.OpticI18n) {
      var evt = cfg.type === 'test'
        ? (cfg.isReCheck ? 'prep_recheck' : 'prep_test')
        : (cfg.mode === 'gamer' ? 'prep_relief_gamer' : (cfg.mode === 'night' ? 'prep_relief_night' : 'prep_relief_office'));
      var prof = global.OpticStorage ? global.OpticStorage.getProfile() : { callName: '' };
      instrEl.textContent = global.OpticI18n.getVoiceScript(evt, { callName: prof.callName || '' });
    }

    if (appState.prepReady) {
      setPrepUnlockedUI(!(global.OpticAudio && global.OpticAudio.isVoiceEnabled()));
    } else {
      var beginText = $('btn-prep-begin-text');
      var voiceLabel = $('prep-voice-label');
      var hintEl = $('prep-skip-note');
      if (beginText) beginText.textContent = t('prep_wait_btn');
      if (voiceLabel) voiceLabel.textContent = t('prep_listening');
      if (hintEl) hintEl.textContent = t('prep_hint');
    }
  }

  function openPrepScreen(config) {
    appState.prepSessionId += 1;
    var myPrepId = appState.prepSessionId;
    appState.pendingPrep = config;
    appState.prepReady = false;

    /* Apply warm amber preview during Night Wind-Down prep too */
    if (global.document && global.document.body) {
      global.document.body.classList.toggle('theme-night', config.type === 'relief' && config.mode === 'night');
    }

    var meta = getPrepDisplayMeta(config);
    var badgeEl = $('prep-badge');
    var titleEl = $('prep-title');
    var instrEl = $('prep-instruction');
    var beginBtn = $('btn-prep-begin');
    var beginText = $('btn-prep-begin-text');
    var voiceState = $('prep-voice-state');
    var voiceLabel = $('prep-voice-label');
    var hintEl = $('prep-skip-note');

    if (badgeEl) badgeEl.textContent = meta.badge;
    if (titleEl) titleEl.textContent = meta.title;

    if (beginBtn) {
      beginBtn.disabled = true;
      beginBtn.classList.add('is-locked');
    }
    if (beginText) beginText.textContent = t('prep_wait_btn');

    if (voiceState) {
      voiceState.classList.remove('is-ready', 'is-muted');
    }
    if (voiceLabel) voiceLabel.textContent = t('prep_listening');
    if (hintEl) hintEl.textContent = t('prep_hint');

    showView('prep', { pushHistory: true });

    if (global.OpticAudio && typeof global.OpticAudio.speakPrepBriefing === 'function') {
      var spokenLine = global.OpticAudio.speakPrepBriefing(config, function (info) {
        if (myPrepId !== appState.prepSessionId || appState.currentView !== 'prep') return;
        var muted = Boolean(info && (info.muted || info.interruptedByMute));
        setPrepUnlockedUI(muted);
      });
      if (instrEl && spokenLine) {
        instrEl.textContent = spokenLine;
      }
    } else {
      setPrepUnlockedUI(true);
    }
  }

  function handlePrepBeginClick() {
    if (!appState.prepReady || !appState.pendingPrep) return;
    var cfg = appState.pendingPrep;
    var myPrepId = appState.prepSessionId;

    if (global.OpticAudio) global.OpticAudio.unlock();

    /* Strict Online-Only check before starting session */
    var netCheck = (global.OpticNetwork && typeof global.OpticNetwork.requireOnline === 'function')
      ? global.OpticNetwork.requireOnline()
      : Promise.resolve(true);

    netCheck.then(function (online) {
      if (!online || myPrepId !== appState.prepSessionId) return;

      /* Prevent double clicks while 3-2-1 runs */
      var beginBtn = $('btn-prep-begin');
      if (beginBtn) beginBtn.disabled = true;

      if (global.OpticAudio && typeof global.OpticAudio.runCountdown === 'function') {
        global.OpticAudio.runCountdown(function () {
          if (myPrepId !== appState.prepSessionId) return;
          launchActiveActivity(cfg);
        });
      } else {
        launchActiveActivity(cfg);
      }
    });
  }

  function launchActiveActivity(cfg) {
    appState.pendingPrep = null;
    appState.prepReady = false;

    if (cfg.type === 'test') {
      showView('test', { pushHistory: false });
      if (global.OpticFatigueTest) {
        global.OpticFatigueTest.start({
          onComplete: function () {
            showView('result', { pushHistory: true });
            if (global.OpticHistoryUI) global.OpticHistoryUI.renderHomeSnapshot();
            if (global.OpticNotifications) global.OpticNotifications.maybeShowFirstSessionPrompt();
          },
          onAbort: function () {
            abortActiveFlowsAndGoHome(true);
          }
        });
      }
    } else if (cfg.type === 'relief') {
      showView('relief', { pushHistory: false });
      if (global.OpticReliefEngine) {
        global.OpticReliefEngine.start(cfg.mode, {
          onComplete: function () {
            showView('result', { pushHistory: true });
            if (global.OpticHistoryUI) global.OpticHistoryUI.renderHomeSnapshot();
            if (global.OpticNotifications) global.OpticNotifications.maybeShowFirstSessionPrompt();
          },
          onAbort: function () {
            abortActiveFlowsAndGoHome(true);
          }
        });
      }
    }
  }

  function startTestFlow(isReCheck) {
    if (global.OpticAudio) {
      global.OpticAudio.unlock();
      global.OpticAudio.stopAll();
    }

    var netCheck = (global.OpticNetwork && typeof global.OpticNetwork.requireOnline === 'function')
      ? global.OpticNetwork.requireOnline()
      : Promise.resolve(true);

    netCheck.then(function (online) {
      if (!online) return;
      var autoReCheck = typeof isReCheck === 'boolean'
        ? isReCheck
        : (global.OpticStorage ? global.OpticStorage.isPendingPostReliefReCheck() : false);
      openPrepScreen({ type: 'test', isReCheck: autoReCheck });
    });
  }

  function startReliefFlow(modeOverride) {
    var mode = modeOverride || appState.selectedMode || 'office';
    if (global.OpticAudio) {
      global.OpticAudio.unlock();
      global.OpticAudio.stopAll();
    }

    var netCheck = (global.OpticNetwork && typeof global.OpticNetwork.requireOnline === 'function')
      ? global.OpticNetwork.requireOnline()
      : Promise.resolve(true);

    netCheck.then(function (online) {
      if (!online) return;

      if (global.OpticAds && global.OpticAds.needsSponsorUnlock(mode)) {
        global.OpticAds.requestModeUnlock(mode, function onUnlocked() {
          openPrepScreen({ type: 'relief', mode: mode });
        });
      } else {
        openPrepScreen({ type: 'relief', mode: mode });
      }
    });
  }

  /* ------------------------------------------------------------------------
     7. ONBOARDING & SETTINGS PROFILE MANAGEMENT
     ------------------------------------------------------------------------ */
  function openOnboarding() {
    var shell = $('app-shell');
    var onboard = $('screen-onboarding');
    if (shell) shell.hidden = true;
    if (onboard) onboard.hidden = false;

    var nameEl = $('onboard-name');
    var callEl = $('onboard-callname');
    if (nameEl) {
      nameEl.value = '';
      nameEl.classList.remove('is-error');
    }
    if (callEl) {
      callEl.value = '';
      callEl.classList.remove('is-error');
    }
    renderCallNameChips('onboard-name', 'onboard-callname', 'onboard-chips');
  }

  function handleOnboardingSubmit(e) {
    e.preventDefault();
    var nameEl = $('onboard-name');
    var callEl = $('onboard-callname');
    var nameVal = nameEl ? nameEl.value.trim() : '';
    var callVal = callEl ? callEl.value.trim() : '';

    if (!nameVal) {
      if (nameEl) {
        nameEl.classList.add('is-error');
        nameEl.focus();
      }
      showToast(t('toast_name_required'), 'error');
      return;
    }

    if (global.OpticAudio) global.OpticAudio.unlock();

    if (global.OpticStorage) {
      global.OpticStorage.saveProfile({
        name: nameVal,
        callName: callVal || nameVal
      });
    }

    var onboard = $('screen-onboarding');
    var shell = $('app-shell');
    if (onboard) onboard.hidden = true;
    if (shell) shell.hidden = false;

    enterMainShell(true);
  }

  function syncSettingsForm() {
    if (!global.OpticStorage) return;
    var prof = global.OpticStorage.getProfile();
    var nameEl = $('set-name');
    var callEl = $('set-callname');

    if (nameEl) nameEl.value = prof.name || '';
    if (callEl) callEl.value = prof.callName || prof.name || '';

    renderCallNameChips('set-name', 'set-callname', 'set-chips');
    syncVoiceControlsUI();
  }

  function handleSaveSettingsProfile() {
    var nameEl = $('set-name');
    var callEl = $('set-callname');
    var nameVal = nameEl ? nameEl.value.trim() : '';
    var callVal = callEl ? callEl.value.trim() : '';

    if (!nameVal) {
      if (nameEl) {
        nameEl.classList.add('is-error');
        nameEl.focus();
      }
      showToast(t('toast_name_required'), 'error');
      return;
    }

    if (nameEl) nameEl.classList.remove('is-error');
    if (global.OpticStorage) {
      global.OpticStorage.saveProfile({
        name: nameVal,
        callName: callVal || nameVal
      });
    }

    renderHomeDynamic();
    if (global.OpticNotifications) global.OpticNotifications.syncWithServiceWorker();
    showToast(t('toast_profile_saved'), 'success');
  }

  /* ------------------------------------------------------------------------
     8. JSON BACKUP EXPORT / IMPORT, RESET & TRUST MODALS
     ------------------------------------------------------------------------ */
  function handleExportBackup() {
    if (!global.OpticStorage) return;
    var jsonStr = global.OpticStorage.exportBackupJSON();
    var datePart = global.OpticStorage.toLocalDateKey(Date.now());
    var filename = 'opticreset-backup-' + datePart + '.json';

    var blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    var url = global.URL.createObjectURL(blob);
    var a = global.document.createElement('a');
    a.href = url;
    a.download = filename;
    global.document.body.appendChild(a);
    a.click();
    global.document.body.removeChild(a);
    global.setTimeout(function () { global.URL.revokeObjectURL(url); }, 1500);

    showToast(t('toast_backup_exported'), 'success');
  }

  function handleImportFileSelected(e) {
    var file = e.target && e.target.files ? e.target.files[0] : null;
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function () {
      var res = global.OpticStorage
        ? global.OpticStorage.importBackupJSON(String(reader.result || ''))
        : { ok: false };

      if (!res.ok) {
        showToast(t('toast_backup_invalid'), 'error');
      } else {
        var settings = global.OpticStorage.getSettings();
        appState.selectedMode = settings.preferredMode || 'office';
        setLanguage(settings.lang || 'en');
        syncSettingsForm();
        if (global.OpticHistoryUI) global.OpticHistoryUI.renderAll();
        if (global.OpticNotifications) global.OpticNotifications.syncSettingsUI();
        showToast(t('toast_backup_imported'), 'success');
      }
      e.target.value = '';
    };
    reader.onerror = function () {
      showToast(t('toast_backup_invalid'), 'error');
      e.target.value = '';
    };
    reader.readAsText(file);
  }

  function openConfirmResetModal() {
    var modal = $('modal-confirm');
    if (!modal) return;
    modal.hidden = false;
    if (global.document && global.document.body) {
      global.document.body.classList.add('is-modal-open');
    }
  }

  function closeConfirmResetModal() {
    var modal = $('modal-confirm');
    if (modal) modal.hidden = true;
    if (global.document && global.document.body) {
      global.document.body.classList.remove('is-modal-open');
    }
  }

  function executeFullReset() {
    closeConfirmResetModal();
    if (global.OpticAudio) global.OpticAudio.stopAll();
    if (global.OpticFatigueTest) global.OpticFatigueTest.stop(true);
    if (global.OpticReliefEngine) global.OpticReliefEngine.stop(true);
    if (global.OpticStorage) global.OpticStorage.clearAll();

    appState.selectedMode = 'office';
    appState.homeGreetedThisVisit = false;
    setLanguage('en');
    showToast(t('toast_reset_done'), 'success');
    openOnboarding();
  }

  function openTrustModal(docKey) {
    if (!global.OpticI18n) return;
    var doc = global.OpticI18n.getTrustContent(docKey);
    if (!doc) return;

    var modal = $('modal-trust');
    var titleEl = $('trust-modal-title');
    var bodyEl = $('trust-modal-body');
    if (!modal || !titleEl || !bodyEl) return;

    appState.activeTrustDoc = docKey;
    titleEl.textContent = doc.title;
    bodyEl.innerHTML = doc.html;
    bodyEl.scrollTop = 0;

    modal.hidden = false;
    if (global.document && global.document.body) {
      global.document.body.classList.add('is-modal-open');
    }
  }

  function closeTrustModal() {
    var modal = $('modal-trust');
    if (modal) modal.hidden = true;
    appState.activeTrustDoc = null;
    if (global.document && global.document.body) {
      global.document.body.classList.remove('is-modal-open');
    }
  }

  function closeAnyOpenModal() {
    var closed = false;
    var trust = $('modal-trust');
    if (trust && !trust.hidden) {
      closeTrustModal();
      closed = true;
    }
    var conf = $('modal-confirm');
    if (conf && !conf.hidden) {
      closeConfirmResetModal();
      closed = true;
    }
    if (global.OpticAds && global.OpticAds.isUnlockModalOpen()) {
      global.OpticAds.closeUnlockModal();
      closed = true;
    }
    return closed;
  }

  /* ------------------------------------------------------------------------
     9. BOOT SEQUENCE ("THE BREATHING IRIS" SPLASH + ONLINE LOCK)
     ------------------------------------------------------------------------ */
  function enterMainShell(justOnboarded) {
    var shell = $('app-shell');
    if (shell) shell.hidden = false;

    if (global.OpticStorage) {
      appState.selectedMode = global.OpticStorage.getSettings().preferredMode || 'office';
    }

    syncVoiceControlsUI();
    showView('home');

    if (justOnboarded) {
      appState.homeGreetedThisVisit = true;
      if (global.OpticAudio) global.OpticAudio.speakOnboardingWelcome();
    } else if (!appState.homeGreetedThisVisit && global.OpticStorage) {
      /* Show calm contextual caption on returning visit (speech only after user gesture on mobile) */
      appState.homeGreetedThisVisit = true;
      var lastTest = global.OpticStorage.getLastTest();
      if (lastTest && lastTest.score !== null && global.OpticI18n && global.OpticAudio) {
        var prof = global.OpticStorage.getProfile();
        var evt = lastTest.score < 75 ? 'home_welcome_back_strain' : 'home_welcome_back_fresh';
        var line = global.OpticI18n.getVoiceScript(evt, {
          callName: prof.callName || prof.name || '',
          score: lastTest.score
        });
        if (line) {
          global.OpticAudio.showCaption(line, false);
          global.setTimeout(function () {
            if (!global.OpticAudio.isSpeaking()) global.OpticAudio.hideCaptionNow();
          }, 4200);
        }
      }
    }
  }

  function finishBootIntoApp() {
    if (appState.bootCompleted) return;
    appState.bootCompleted = true;
    appState.waitingForInitialOnline = false;

    if (global.OpticStorage) {
      global.OpticStorage.logAppOpen();
    }
    if (global.OpticNetwork) {
      global.OpticNetwork.setBlockerSuppressed(false);
    }

    var splash = $('screen-splash');
    var onboarded = global.OpticStorage ? global.OpticStorage.isOnboarded() : false;

    if (onboarded) {
      enterMainShell(false);
    } else {
      openOnboarding();
    }

    if (splash) {
      splash.classList.add('is-exiting');
      global.setTimeout(function () {
        splash.hidden = true;
        splash.classList.remove('is-active', 'is-exiting');
      }, 420);
    }
  }

  function runBootSplash() {
    var splash = $('screen-splash');
    var statusEl = $('splash-status');
    var isReturning = global.OpticStorage ? global.OpticStorage.isOnboarded() : false;
    var minDelay = isReturning ? SPLASH_RETURNING_MS : SPLASH_FIRST_VISIT_MS;

    if (splash) {
      splash.classList.toggle('is-returning', isReturning);
      splash.classList.remove('is-offline', 'is-exiting');
      splash.hidden = false;
    }

    if (global.OpticNetwork) {
      global.OpticNetwork.setBlockerSuppressed(true);
    }

    var minTimerPromise = new Promise(function (resolve) {
      global.setTimeout(function () {
        if (statusEl) statusEl.textContent = t('splash_checking_net');
      }, Math.floor(minDelay * 0.55));
      global.setTimeout(resolve, minDelay);
    });

    var netPromise = (global.OpticNetwork && typeof global.OpticNetwork.checkNow === 'function')
      ? global.OpticNetwork.checkNow({ force: true, silent: true })
      : Promise.resolve(true);

    Promise.all([minTimerPromise, netPromise]).then(function (results) {
      var online = results[1];
      if (online) {
        finishBootIntoApp();
      } else {
        /* Shift Breathing Iris smoothly from Calm Emerald -> Warm Amber, then show Blocker */
        appState.waitingForInitialOnline = true;
        if (splash) splash.classList.add('is-offline');
        if (statusEl) statusEl.textContent = t('splash_offline_warn');

        global.setTimeout(function () {
          if (appState.bootCompleted) return;
          if (splash) splash.hidden = true;
          if (global.OpticNetwork) global.OpticNetwork.showBlockerNow();
        }, 700);
      }
    });
  }

  function registerServiceWorker() {
    if (!global.navigator || !global.navigator.serviceWorker) return;
    if (global.location && global.location.protocol !== 'https:' && global.location.hostname !== 'localhost' && global.location.hostname !== '127.0.0.1') {
      return;
    }
    global.navigator.serviceWorker.register('sw.js').then(function () {
      if (global.OpticNotifications) global.OpticNotifications.syncWithServiceWorker();
    }).catch(function () {
      /* Safe no-op if SW unavailable */
    });
  }

  /* ------------------------------------------------------------------------
     10. EVENT WIRING & INITIALIZATION
     ------------------------------------------------------------------------ */
  function bindEvents() {
    /* Header & Onboarding Language Toggles */
    var langBtns = [$('btn-lang-toggle'), $('onboard-lang-toggle')];
    for (var l = 0; l < langBtns.length; l++) {
      if (langBtns[l]) langBtns[l].addEventListener('click', toggleLanguage);
    }

    var segLangBtns = global.document.querySelectorAll('[data-set-lang]');
    for (var sl = 0; sl < segLangBtns.length; sl++) {
      segLangBtns[sl].addEventListener('click', function () {
        setLanguage(this.getAttribute('data-set-lang'));
      });
    }

    /* Voice & Chime Controls */
    var voicePill = $('btn-voice-toggle');
    if (voicePill) voicePill.addEventListener('click', function () { toggleVoiceEnabled(); });

    var setVoice = $('set-voice-toggle');
    if (setVoice) setVoice.addEventListener('change', function () { toggleVoiceEnabled(this.checked); });

    var setChime = $('set-chime-toggle');
    if (setChime) {
      setChime.addEventListener('change', function () {
        if (global.OpticStorage) global.OpticStorage.updateSettings({ chimeEnabled: this.checked });
      });
    }

    var testVoiceBtn = $('btn-test-voice');
    if (testVoiceBtn) {
      testVoiceBtn.addEventListener('click', function () {
        if (global.OpticAudio) global.OpticAudio.previewVoiceAndChime();
      });
    }

    /* Onboarding Form & Live Chips */
    var onboardForm = $('onboard-form');
    if (onboardForm) onboardForm.addEventListener('submit', handleOnboardingSubmit);

    var onboardName = $('onboard-name');
    if (onboardName) {
      onboardName.addEventListener('input', function () {
        onboardName.classList.remove('is-error');
        renderCallNameChips('onboard-name', 'onboard-callname', 'onboard-chips');
      });
    }
    var onboardCall = $('onboard-callname');
    if (onboardCall) {
      onboardCall.addEventListener('input', function () {
        syncChipActiveHighlight('onboard-callname', 'onboard-chips');
      });
    }

    /* Settings Profile Form & Live Chips */
    var setName = $('set-name');
    if (setName) {
      setName.addEventListener('input', function () {
        setName.classList.remove('is-error');
        renderCallNameChips('set-name', 'set-callname', 'set-chips');
      });
    }
    var setCall = $('set-callname');
    if (setCall) {
      setCall.addEventListener('input', function () {
        syncChipActiveHighlight('set-callname', 'set-chips');
      });
    }
    var saveProfBtn = $('btn-save-profile');
    if (saveProfBtn) saveProfBtn.addEventListener('click', handleSaveSettingsProfile);

    /* Home Primary Actions & Mode Selector */
    var modeBtns = global.document.querySelectorAll('[data-relief-mode]');
    for (var m = 0; m < modeBtns.length; m++) {
      modeBtns[m].addEventListener('click', function () {
        appState.selectedMode = this.getAttribute('data-relief-mode') || 'office';
        if (global.OpticStorage) {
          global.OpticStorage.updateSettings({ preferredMode: appState.selectedMode });
        }
        syncModeSelectorUI();
      });
    }

    var startReliefBtn = $('btn-start-relief');
    if (startReliefBtn) startReliefBtn.addEventListener('click', function () { startReliefFlow(); });

    var startTestBtn = $('btn-start-test');
    if (startTestBtn) startTestBtn.addEventListener('click', function () { startTestFlow(); });

    var homeHistBtn = $('btn-home-view-history');
    if (homeHistBtn) {
      homeHistBtn.addEventListener('click', function () {
        if (global.OpticAudio) global.OpticAudio.stopAll();
        showView('history');
      });
    }

    /* Header Logo & Bottom Navigation */
    var logoBtn = $('header-logo-btn');
    if (logoBtn) {
      logoBtn.addEventListener('click', function () {
        abortActiveFlowsAndGoHome(false);
      });
    }

    var navBtns = global.document.querySelectorAll('[data-nav]');
    for (var n = 0; n < navBtns.length; n++) {
      navBtns[n].addEventListener('click', function () {
        var dest = this.getAttribute('data-nav');
        if (!dest) return;
        if (global.OpticAudio) global.OpticAudio.stopAll();
        if (dest === 'home') {
          abortActiveFlowsAndGoHome(false);
        } else {
          showView(dest);
        }
      });
    }

    /* Prep & Active Stage Buttons */
    var prepBackBtn = $('btn-prep-back');
    if (prepBackBtn) prepBackBtn.addEventListener('click', function () { abortActiveFlowsAndGoHome(false); });

    var prepBeginBtn = $('btn-prep-begin');
    if (prepBeginBtn) prepBeginBtn.addEventListener('click', handlePrepBeginClick);

    var testExitBtn = $('btn-test-exit');
    if (testExitBtn) testExitBtn.addEventListener('click', function () { abortActiveFlowsAndGoHome(false); });

    var reliefExitBtn = $('btn-relief-exit');
    if (reliefExitBtn) reliefExitBtn.addEventListener('click', function () { abortActiveFlowsAndGoHome(false); });

    /* Result Screen Action Bridges (Test <-> Relief <-> Re-Check Loop) */
    var resHomeBtn = $('btn-result-home');
    if (resHomeBtn) resHomeBtn.addEventListener('click', function () { abortActiveFlowsAndGoHome(false); });

    var relBackHomeBtn = $('btn-relief-back-home');
    if (relBackHomeBtn) relBackHomeBtn.addEventListener('click', function () { abortActiveFlowsAndGoHome(false); });

    var resToReliefBtn = $('btn-result-to-relief');
    if (resToReliefBtn) resToReliefBtn.addEventListener('click', function () { startReliefFlow(appState.selectedMode); });

    var retestBtn = $('btn-retest-direct');
    if (retestBtn) retestBtn.addEventListener('click', function () { startTestFlow(false); });

    var relToRecheckBtn = $('btn-relief-to-recheck');
    if (relToRecheckBtn) relToRecheckBtn.addEventListener('click', function () { startTestFlow(true); });

    /* Local Backup & Reset */
    var expBtn = $('btn-export-backup');
    if (expBtn) expBtn.addEventListener('click', handleExportBackup);

    var impBtn = $('btn-import-backup');
    var impFile = $('input-import-file');
    if (impBtn && impFile) {
      impBtn.addEventListener('click', function () { impFile.click(); });
      impFile.addEventListener('change', handleImportFileSelected);
    }

    var resetBtn = $('btn-reset-app');
    if (resetBtn) resetBtn.addEventListener('click', openConfirmResetModal);

    var confNo = $('btn-confirm-no');
    if (confNo) confNo.addEventListener('click', closeConfirmResetModal);

    var confYes = $('btn-confirm-yes');
    if (confYes) confYes.addEventListener('click', executeFullReset);

    var confModal = $('modal-confirm');
    if (confModal) {
      confModal.addEventListener('click', function (e) {
        if (e.target === confModal) closeConfirmResetModal();
      });
    }

    /* 5 Trust & Legal Modals */
    var trustBtns = global.document.querySelectorAll('[data-trust-modal]');
    for (var tb = 0; tb < trustBtns.length; tb++) {
      trustBtns[tb].addEventListener('click', function () {
        openTrustModal(this.getAttribute('data-trust-modal'));
      });
    }
    var trustClose = $('btn-trust-close');
    if (trustClose) trustClose.addEventListener('click', closeTrustModal);

    var trustModal = $('modal-trust');
    if (trustModal) {
      trustModal.addEventListener('click', function (e) {
        if (e.target === trustModal) closeTrustModal();
      });
    }

    /* Global Keyboard Escape */
    global.document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeAnyOpenModal();
      }
    });

    /* Android / Browser Hardware Back Button Support */
    global.addEventListener('popstate', function () {
      if (closeAnyOpenModal()) return;
      if (appState.currentView !== 'home') {
        abortActiveFlowsAndGoHome(false);
      }
    });

    /* Live Network State Subscriptions */
    if (global.OpticNetwork) {
      global.OpticNetwork.subscribe(function (online) {
        if (online) {
          if (appState.waitingForInitialOnline && !appState.bootCompleted) {
            finishBootIntoApp();
          } else if (appState.bootCompleted) {
            showToast(t('toast_online_restored'), 'success');
            if (global.OpticAds) global.OpticAds.refreshAll();
          }
        } else {
          /* If disconnected mid-prep or mid-exercise, cleanly reset behind offline blocker */
          if (appState.bootCompleted && (appState.currentView === 'prep' || appState.currentView === 'test' || appState.currentView === 'relief')) {
            abortActiveFlowsAndGoHome(true);
          }
        }
      });
    }
  }

  function bootstrap() {
    /* 1. Apply saved language cleanly before first paint */
    var savedLang = (global.OpticStorage && global.OpticStorage.getSettings().lang) || 'en';
    if (global.OpticI18n) {
      global.OpticI18n.setLang(savedLang);
      global.OpticI18n.applyToDOM();
    }

    /* 2. Initialize all core modules */
    if (global.OpticNetwork) global.OpticNetwork.init();
    if (global.OpticAudio) global.OpticAudio.init();
    if (global.OpticAds) global.OpticAds.init();
    if (global.OpticFatigueTest) global.OpticFatigueTest.init();
    if (global.OpticReliefEngine) global.OpticReliefEngine.init();
    if (global.OpticHistoryUI) global.OpticHistoryUI.init();
    if (global.OpticNotifications) global.OpticNotifications.init();

    /* 3. Bind UI controllers & boot splash */
    bindEvents();
    runBootSplash();
    registerServiceWorker();
  }

  /* Run safely whether script executes before or after DOMContentLoaded */
  if (global.document && global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }

  global.OpticApp = {
    showView: showView,
    showToast: showToast,
    setLanguage: setLanguage,
    toggleLanguage: toggleLanguage,
    startTestFlow: startTestFlow,
    startReliefFlow: startReliefFlow,
    openTrustModal: openTrustModal,
    abortActiveFlowsAndGoHome: abortActiveFlowsAndGoHome,
    getCurrentView: function () { return appState.currentView; }
  };
})(window);
