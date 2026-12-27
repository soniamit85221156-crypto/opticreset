/* ==========================================================================
   OpticReset — Part 7A: 100% Free Ad-Only Revenue & Calm Sponsor Pause Engine
   File: js/ads.js
   Exposes: window.OpticAds
   • Zero paywalls / zero subscriptions — continuous ad-supported model
   • Strict Ad-Free Exercise Zone (never loads or refreshes ads during Test/Relief/Prep)
   • Single central AD_CONFIG for instant Google AdSense / Ezoic activation
   • Calm 5-second Sponsor Unlock Pause for Gamer Reflex & Night Wind-Down modes
   • Contextual Post-Session Eye-Comfort Affiliate Picks (Pure EN / Pure HI)
   ========================================================================== */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------------
     CENTRAL MONETIZATION CONFIG (Edit only this block to go live with AdSense)
     ------------------------------------------------------------------------ */
  var AD_CONFIG = {
    enabled: false, /* Set true after Google AdSense / Ezoic approval */
    provider: 'adsense',
    publisherId: 'ca-pub-XXXXXXXXXXXXXXXX',
    slots: {
      home_banner: '1111111111',
      result_native: '2222222222',
      mode_unlock_sponsor: '3333333333'
    },
    unlockPauseSeconds: 5,
    showAffiliates: true,
    /* Replace search links with your Amazon Associates / partner URLs */
    affiliates: [
      {
        titleKey: 'aff_item1_title',
        subKey: 'aff_item1_sub',
        url: 'https://www.amazon.com/s?k=anti+glare+blue+light+blocking+glasses'
      },
      {
        titleKey: 'aff_item2_title',
        subKey: 'aff_item2_sub',
        url: 'https://www.amazon.com/s?k=preservative+free+lubricating+eye+drops'
      },
      {
        titleKey: 'aff_item3_title',
        subKey: 'aff_item3_sub',
        url: 'https://www.amazon.com/s?k=monitor+light+bar+anti+glare'
      }
    ]
  };

  var SLOT_DOM_MAP = {
    home_banner: 'ad-slot-home-inner',
    result_native: 'ad-slot-result-inner',
    mode_unlock_sponsor: 'unlock-ad-slot'
  };

  var PLACEHOLDER_COPY_MAP = {
    home_banner: { title: 'ad_placeholder_home_title', sub: 'ad_placeholder_home_sub' },
    result_native: { title: 'ad_placeholder_result_title', sub: 'ad_placeholder_result_sub' },
    mode_unlock_sponsor: { title: 'ad_placeholder_unlock_title', sub: 'ad_placeholder_unlock_sub' }
  };

  var scriptInjected = false;
  var initialized = false;

  /* Active Sponsor Pause Modal state */
  var unlockState = {
    active: false,
    timerId: null,
    rafId: null,
    ready: false,
    mode: 'gamer',
    onUnlocked: null,
    onCancel: null
  };

  /* ------------------------------------------------------------------------
     1. HELPERS & AD-FREE EXERCISE ZONE GUARD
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

  function isLiveNetworkEnabled() {
    if (!AD_CONFIG.enabled) return false;
    if (!AD_CONFIG.publisherId || AD_CONFIG.publisherId.indexOf('XXXX') !== -1) return false;
    if (global.OpticNetwork && typeof global.OpticNetwork.isOnline === 'function' && !global.OpticNetwork.isOnline()) {
      return false;
    }
    return true;
  }

  function isExerciseZoneActive() {
    if (global.OpticFatigueTest && typeof global.OpticFatigueTest.isRunning === 'function' && global.OpticFatigueTest.isRunning()) {
      return true;
    }
    if (global.OpticReliefEngine && typeof global.OpticReliefEngine.isRunning === 'function' && global.OpticReliefEngine.isRunning()) {
      return true;
    }
    if (global.document && global.document.body && global.document.body.classList.contains('is-focus-stage')) {
      return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------------
     2. AD SCRIPT LOADER & SAFE SLOT RENDERER
     ------------------------------------------------------------------------ */
  function ensureAdScriptLoaded() {
    if (scriptInjected || !isLiveNetworkEnabled() || !global.document) return;
    if (AD_CONFIG.provider !== 'adsense') return;

    scriptInjected = true;
    var s = global.document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' +
      encodeURIComponent(AD_CONFIG.publisherId);
    global.document.head.appendChild(s);
  }

  function renderPlaceholder(container, slotKey) {
    var copy = PLACEHOLDER_COPY_MAP[slotKey] || PLACEHOLDER_COPY_MAP.home_banner;
    container.innerHTML = '';

    var box = global.document.createElement('div');
    box.className = 'ad-placeholder-box';

    var title = global.document.createElement('span');
    title.className = 'ad-placeholder-title';
    title.textContent = t(copy.title);

    var sub = global.document.createElement('span');
    sub.className = 'ad-placeholder-sub';
    sub.textContent = t(copy.sub);

    box.appendChild(title);
    box.appendChild(sub);
    container.appendChild(box);
  }

  function renderLiveAdSenseSlot(container, slotKey) {
    var slotId = AD_CONFIG.slots[slotKey];
    if (!slotId) {
      renderPlaceholder(container, slotKey);
      return;
    }

    /* Prevent Google AdSense availableWidth=0 exception when section is hidden */
    if (!container.offsetWidth) {
      return;
    }

    ensureAdScriptLoaded();
    container.innerHTML = '';

    var ins = global.document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.style.width = '100%';
    ins.setAttribute('data-ad-client', AD_CONFIG.publisherId);
    ins.setAttribute('data-ad-slot', slotId);
    ins.setAttribute('data-ad-format', 'auto');
    ins.setAttribute('data-full-width-responsive', 'true');
    container.appendChild(ins);

    try {
      (global.adsbygoogle = global.adsbygoogle || []).push({});
    } catch (e) {
      renderPlaceholder(container, slotKey);
    }
  }

  function refreshSlot(slotKey) {
    var domId = SLOT_DOM_MAP[slotKey];
    if (!domId) return;
    var container = $(domId);
    if (!container) return;

    /* Strict Ad-Free Exercise Zone enforcement (except modal_unlock before entering Prep) */
    if (slotKey !== 'mode_unlock_sponsor' && isExerciseZoneActive()) {
      return;
    }

    if (isLiveNetworkEnabled()) {
      renderLiveAdSenseSlot(container, slotKey);
    } else {
      renderPlaceholder(container, slotKey);
    }
  }

  function refreshAll() {
    refreshSlot('home_banner');
    refreshSlot('result_native');
    if (unlockState.active) {
      refreshSlot('mode_unlock_sponsor');
    }
    renderAffiliates();
  }

  /* ------------------------------------------------------------------------
     3. CALM CONTEXTUAL AFFILIATE PICKS (POST-SESSION ONLY)
     ------------------------------------------------------------------------ */
  function renderAffiliates() {
    var card = $('affiliate-card-result');
    var listEl = $('affiliate-list');
    if (!card || !listEl) return;

    if (!AD_CONFIG.showAffiliates || !AD_CONFIG.affiliates || !AD_CONFIG.affiliates.length) {
      card.hidden = true;
      return;
    }

    card.hidden = false;
    listEl.innerHTML = '';

    var frag = global.document.createDocumentFragment();
    for (var i = 0; i < AD_CONFIG.affiliates.length; i++) {
      var item = AD_CONFIG.affiliates[i];
      var a = global.document.createElement('a');
      a.className = 'affiliate-item';
      a.href = item.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer sponsored';

      var info = global.document.createElement('div');
      info.className = 'affiliate-item-info';

      var title = global.document.createElement('span');
      title.className = 'affiliate-item-title';
      title.textContent = t(item.titleKey);

      var sub = global.document.createElement('span');
      sub.className = 'affiliate-item-sub';
      sub.textContent = t(item.subKey);

      info.appendChild(title);
      info.appendChild(sub);

      var cta = global.document.createElement('span');
      cta.className = 'affiliate-item-cta';
      cta.textContent = t('aff_cta_view') + ' →';

      a.appendChild(info);
      a.appendChild(cta);
      frag.appendChild(a);
    }

    listEl.appendChild(frag);
  }

  /* ------------------------------------------------------------------------
     4. VALUE-UNLOCK SPONSOR PAUSE MODAL (GAMER REFLEX & NIGHT WIND-DOWN)
     ------------------------------------------------------------------------ */
  function clearUnlockTimers() {
    if (unlockState.timerId) {
      global.clearInterval(unlockState.timerId);
      unlockState.timerId = null;
    }
    if (unlockState.rafId) {
      global.cancelAnimationFrame(unlockState.rafId);
      unlockState.rafId = null;
    }
  }

  function closeUnlockModal(invokeCancel) {
    var wasActive = unlockState.active;
    var cancelCb = unlockState.onCancel;

    clearUnlockTimers();
    unlockState.active = false;
    unlockState.ready = false;
    unlockState.onUnlocked = null;
    unlockState.onCancel = null;

    var modal = $('modal-unlock');
    if (modal) modal.hidden = true;

    if (global.document && global.document.body) {
      global.document.body.classList.remove('is-modal-open');
    }

    if (wasActive && invokeCancel && typeof cancelCb === 'function') {
      cancelCb();
    }
  }

  function needsSponsorUnlock(mode) {
    return mode === 'gamer' || mode === 'night';
  }

  function requestModeUnlock(mode, onUnlocked, onCancel) {
    if (!needsSponsorUnlock(mode)) {
      if (typeof onUnlocked === 'function') onUnlocked();
      return;
    }

    closeUnlockModal(false);

    var modal = $('modal-unlock');
    var nameEl = $('unlock-mode-name');
    var barEl = $('unlock-timer-bar');
    var countEl = $('unlock-countdown-text');
    var contBtn = $('btn-unlock-continue');

    if (!modal || !contBtn) {
      if (typeof onUnlocked === 'function') onUnlocked();
      return;
    }

    unlockState.active = true;
    unlockState.ready = false;
    unlockState.mode = mode;
    unlockState.onUnlocked = typeof onUnlocked === 'function' ? onUnlocked : null;
    unlockState.onCancel = typeof onCancel === 'function' ? onCancel : null;

    var modeLabel = global.OpticI18n ? global.OpticI18n.getModeLabel(mode) : mode;
    if (nameEl) nameEl.textContent = modeLabel;
    if (barEl) barEl.style.width = '0%';
    contBtn.disabled = true;

    var totalSec = Math.max(3, Number(AD_CONFIG.unlockPauseSeconds) || 5);
    var totalMs = totalSec * 1000;
    var startTs = global.performance ? global.performance.now() : Date.now();

    if (countEl) {
      countEl.textContent = t('unlock_counting', { sec: totalSec });
    }

    modal.hidden = false;
    if (global.document && global.document.body) {
      global.document.body.classList.add('is-modal-open');
    }

    /* Render ad slot on next frame so modal layout width is settled */
    global.requestAnimationFrame(function () {
      if (unlockState.active) {
        refreshSlot('mode_unlock_sponsor');
      }
    });

    function tickProgress(now) {
      if (!unlockState.active) return;
      var elapsed = Math.max(0, (now || Date.now()) - startTs);
      var pct = Math.min(100, (elapsed / totalMs) * 100);
      var remSec = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));

      if (barEl) barEl.style.width = pct.toFixed(1) + '%';

      if (elapsed >= totalMs) {
        unlockState.ready = true;
        if (barEl) barEl.style.width = '100%';
        if (countEl) countEl.textContent = t('unlock_ready');
        contBtn.disabled = false;
        unlockState.rafId = null;
        return;
      }

      if (countEl) {
        countEl.textContent = t('unlock_counting', { sec: remSec });
      }
      unlockState.rafId = global.requestAnimationFrame(tickProgress);
    }

    unlockState.rafId = global.requestAnimationFrame(tickProgress);
  }

  function handleContinueClick() {
    if (!unlockState.active || !unlockState.ready) return;
    var okCb = unlockState.onUnlocked;
    closeUnlockModal(false);
    if (typeof okCb === 'function') okCb();
  }

  function handleCancelClick() {
    closeUnlockModal(true);
  }

  /* ------------------------------------------------------------------------
     5. INITIALIZATION & LISTENERS
     ------------------------------------------------------------------------ */
  function init() {
    if (initialized) return;
    initialized = true;

    var contBtn = $('btn-unlock-continue');
    if (contBtn) contBtn.addEventListener('click', handleContinueClick);

    var cancelBtn = $('btn-unlock-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', handleCancelClick);

    var modal = $('modal-unlock');
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeUnlockModal(true);
      });
    }

    if (global.OpticNetwork && typeof global.OpticNetwork.onDisconnect === 'function') {
      global.OpticNetwork.onDisconnect(function () {
        if (unlockState.active) closeUnlockModal(true);
      });
    }

    refreshAll();
  }

  global.OpticAds = {
    init: init,
    refreshSlot: refreshSlot,
    refreshAll: refreshAll,
    renderAffiliates: renderAffiliates,
    needsSponsorUnlock: needsSponsorUnlock,
    requestModeUnlock: requestModeUnlock,
    closeUnlockModal: function () { closeUnlockModal(true); },
    isUnlockModalOpen: function () { return unlockState.active; },
    getConfig: function () { return Object.assign({}, AD_CONFIG); }
  };
})(window);
