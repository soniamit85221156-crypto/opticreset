/* ==========================================================================
   OpticReset — Part 7C: Smart Habit-Learning & Anti-Spam Notification Engine
   File: js/notifications.js
   Exposes: window.OpticNotifications
   • Gentle post-first-session prompt (zero intrusive day-1 permission popups)
   • Morning Anchor Time (09:00 / 09:30 default / 10:00 / Custom)
   • Habit-Time Learning (3–5 friendly slots spaced >= 3 hours apart)
   • Quiet Hours strictly respected (10:30 PM – 8:30 AM)
   • Anti-Spam 2-Ignore Auto-Pause Cooldown (resets to 0 on app open / tap)
   • 100% Pure English / Pure Hindi dynamic friendly reminders + SW bridge
   ========================================================================== */
(function (global) {
  'use strict';

  var CHECK_INTERVAL_MS = 60 * 1000; /* Evaluate schedule every 60s */
  var MIN_GAP_MS = 3 * 60 * 60 * 1000; /* Min 3 hours between alerts */
  var MAX_DAILY_ALERTS = 5;
  var SLOT_WINDOW_MINS = 22; /* Match scheduled slot within +-22 minutes */
  var QUIET_START_MINS = 22 * 60 + 30; /* 10:30 PM */
  var QUIET_END_MINS = 8 * 60 + 30;    /* 8:30 AM */

  var schedulerTimer = null;
  var initialized = false;

  function $(id) {
    return global.document ? global.document.getElementById(id) : null;
  }

  function t(key, vars) {
    if (global.OpticI18n && typeof global.OpticI18n.t === 'function') {
      return global.OpticI18n.t(key, vars);
    }
    return key;
  }

  function showToast(msg, variant) {
    if (global.OpticApp && typeof global.OpticApp.showToast === 'function') {
      global.OpticApp.showToast(msg, variant);
    }
  }

  function isSupported() {
    return typeof global.Notification !== 'undefined';
  }

  function getPermission() {
    if (!isSupported()) return 'unsupported';
    return global.Notification.permission || 'default';
  }

  /* ------------------------------------------------------------------------
     1. QUIET HOURS & SCHEDULING ELIGIBILITY
     ------------------------------------------------------------------------ */
  function isInQuietHours(dateObj) {
    var d = dateObj || new Date();
    var mins = d.getHours() * 60 + d.getMinutes();
    return mins >= QUIET_START_MINS || mins < QUIET_END_MINS;
  }

  function findMatchingSlot(nowDate, slots) {
    var nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
    for (var i = 0; i < slots.length; i++) {
      var slotMins = slots[i].hour * 60 + (slots[i].minute || 0);
      if (Math.abs(nowMins - slotMins) <= SLOT_WINDOW_MINS) {
        return slots[i];
      }
    }
    return null;
  }

  /* ------------------------------------------------------------------------
     2. NOTIFICATION DELIVERY (PWA SERVICE WORKER FIRST, DESKTOP FALLBACK)
     ------------------------------------------------------------------------ */
  function deliverNotification(title, body, tag) {
    var opts = {
      body: body,
      icon: 'assets/icon.svg',
      badge: 'assets/icon.svg',
      tag: tag || 'opticreset-reminder',
      renotify: true,
      silent: false,
      data: { url: './?source=notification' }
    };

    /* Android Chrome PWA requires ServiceWorkerRegistration.showNotification */
    if (global.navigator && global.navigator.serviceWorker && global.navigator.serviceWorker.ready) {
      return global.navigator.serviceWorker.ready.then(function (reg) {
        if (reg && typeof reg.showNotification === 'function') {
          return reg.showNotification(title, opts).then(function () { return true; });
        }
        return fallbackWindowNotification(title, opts);
      }).catch(function () {
        return fallbackWindowNotification(title, opts);
      });
    }

    return Promise.resolve(fallbackWindowNotification(title, opts));
  }

  function fallbackWindowNotification(title, opts) {
    if (!isSupported() || getPermission() !== 'granted') return false;
    try {
      var n = new global.Notification(title, opts);
      n.onclick = function () {
        if (global.OpticStorage) global.OpticStorage.recordNotificationOpened();
        if (typeof global.focus === 'function') global.focus();
        n.close();
        syncSettingsUI();
      };
      return true;
    } catch (e) {
      return false;
    }
  }

  function buildFriendlyPayload(slotType) {
    var profile = global.OpticStorage ? global.OpticStorage.getProfile() : { callName: '' };
    var lastTest = global.OpticStorage ? global.OpticStorage.getLastTest() : null;
    var lastAct = global.OpticStorage ? global.OpticStorage.getLastActivity() : null;
    var lastTs = lastTest ? lastTest.timestamp : (lastAct ? lastAct.timestamp : null);

    if (global.OpticI18n && typeof global.OpticI18n.buildNotificationMessage === 'function') {
      return global.OpticI18n.buildNotificationMessage({
        callName: profile.callName || profile.name || '',
        lastCheckAt: lastTs,
        slotType: slotType,
        now: new Date()
      });
    }
    return {
      title: 'OpticReset',
      body: 'Take a calm 2-minute break to relax your eyes.'
    };
  }

  /* ------------------------------------------------------------------------
     3. SMART SCHEDULER EVALUATION LOOP
     ------------------------------------------------------------------------ */
  function evaluateSchedule() {
    if (!global.OpticStorage || !isSupported()) return;
    if (getPermission() !== 'granted') return;

    var ns = global.OpticStorage.getNotificationState();
    if (!ns.enabled) return;

    var now = new Date();
    var nowMs = now.getTime();

    /* 1. Respect Quiet Hours (10:30 PM – 8:30 AM) */
    if (isInQuietHours(now)) return;

    /* 2. Respect 2-Ignore Anti-Spam Cooldown */
    if (global.OpticStorage.isNotificationPaused(nowMs)) return;

    /* 3. Respect daily cap (3 to 5 reminders/day) */
    var todayKey = global.OpticStorage.toLocalDateKey(nowMs);
    var sentToday = (ns.sentTodayDate === todayKey) ? (ns.sentTodayCount || 0) : 0;
    if (sentToday >= MAX_DAILY_ALERTS) return;

    /* 4. Enforce minimum 3-hour spacing */
    if (ns.lastSentAt && (nowMs - ns.lastSentAt) < MIN_GAP_MS) return;

    /* 5. Avoid interrupting the user while they are actively looking at the app right now */
    if (global.document && !global.document.hidden) return;

    /* 6. Check if current time matches Morning Anchor or a Learned Peak Slot */
    var slots = global.OpticStorage.getEffectiveReminderSlots();
    var matched = findMatchingSlot(now, slots);
    if (!matched) return;

    var msg = buildFriendlyPayload(matched.slotType);
    deliverNotification(msg.title, msg.body, 'opticreset-slot-' + matched.hour).then(function (ok) {
      if (ok) {
        global.OpticStorage.recordNotificationSent(nowMs);
        syncSettingsUI();
        syncWithServiceWorker();
      }
    });
  }

  function startScheduler() {
    if (schedulerTimer) return;
    schedulerTimer = global.setInterval(evaluateSchedule, CHECK_INTERVAL_MS);
  }

  /* Push lightweight schedule snapshot to Service Worker for periodic background sync */
  function syncWithServiceWorker() {
    if (!global.navigator || !global.navigator.serviceWorker || !global.OpticStorage) return;
    var ns = global.OpticStorage.getNotificationState();
    var profile = global.OpticStorage.getProfile();
    var lang = global.OpticI18n ? global.OpticI18n.getLang() : 'en';
    var payload = {
      enabled: Boolean(ns.enabled && getPermission() === 'granted'),
      lang: lang,
      callName: profile.callName || profile.name || '',
      morningAnchor: ns.morningAnchor,
      slots: global.OpticStorage.getEffectiveReminderSlots(),
      pausedUntil: ns.pausedUntil
    };

    try {
      if (global.navigator.serviceWorker.controller) {
        global.navigator.serviceWorker.controller.postMessage({
          type: 'SYNC_NOTIFICATION_CONFIG',
          payload: payload
        });
      }
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------------
     4. PERMISSION REQUEST, ENABLE/DISABLE & SAMPLE TEST NOTIFICATION
     ------------------------------------------------------------------------ */
  function enableReminders() {
    if (!isSupported()) {
      showToast(t('toast_notif_unsupported'), 'error');
      syncSettingsUI();
      return Promise.resolve(false);
    }

    var perm = getPermission();
    if (perm === 'denied') {
      if (global.OpticStorage) global.OpticStorage.updateNotificationState({ enabled: false });
      showToast(t('toast_notif_denied'), 'error');
      syncSettingsUI();
      return Promise.resolve(false);
    }

    var reqPromise = perm === 'granted'
      ? Promise.resolve('granted')
      : global.Notification.requestPermission();

    return Promise.resolve(reqPromise).then(function (result) {
      if (result === 'granted') {
        if (global.OpticStorage) {
          global.OpticStorage.updateNotificationState({
            enabled: true,
            promptDismissed: true,
            ignoredCount: 0,
            pausedUntil: null
          });
        }
        hideFirstSessionPrompt();
        showToast(t('toast_notif_enabled'), 'success');
        syncSettingsUI();
        syncWithServiceWorker();
        return true;
      }

      if (global.OpticStorage) global.OpticStorage.updateNotificationState({ enabled: false });
      showToast(t('toast_notif_denied'), 'error');
      syncSettingsUI();
      return false;
    }).catch(function () {
      if (global.OpticStorage) global.OpticStorage.updateNotificationState({ enabled: false });
      syncSettingsUI();
      return false;
    });
  }

  function disableReminders() {
    if (global.OpticStorage) {
      global.OpticStorage.updateNotificationState({ enabled: false });
    }
    syncSettingsUI();
    syncWithServiceWorker();
  }

  function sendSampleNotification() {
    if (!isSupported()) {
      showToast(t('toast_notif_unsupported'), 'error');
      return;
    }

    function fireNow() {
      var now = new Date();
      var slotType = now.getHours() < 11 ? 'morning' : (now.getHours() >= 19 ? 'evening' : 'day');
      var msg = buildFriendlyPayload(slotType);
      deliverNotification(msg.title, msg.body, 'opticreset-sample-' + Date.now()).then(function (ok) {
        if (ok) {
          showToast(t('toast_notif_sample_sent'), 'success');
        } else {
          showToast(t('toast_notif_denied'), 'error');
        }
      });
    }

    if (getPermission() === 'granted') {
      fireNow();
    } else {
      enableReminders().then(function (granted) {
        if (granted) fireNow();
      });
    }
  }

  /* ------------------------------------------------------------------------
     5. POST-FIRST-SESSION GENTLE PROMPT & SETTINGS UI SYNC
     ------------------------------------------------------------------------ */
  function hideFirstSessionPrompt() {
    var card = $('notif-prompt-card');
    if (card) card.hidden = true;
  }

  function maybeShowFirstSessionPrompt() {
    var card = $('notif-prompt-card');
    if (!card || !global.OpticStorage) return;

    if (!isSupported() || getPermission() === 'denied') {
      card.hidden = true;
      return;
    }

    var stats = global.OpticStorage.getStats();
    var ns = global.OpticStorage.getNotificationState();

    var shouldShow = Boolean(
      stats.totalSessions >= 1 &&
      !ns.enabled &&
      !ns.promptDismissed
    );
    card.hidden = !shouldShow;
  }

  function setMorningAnchor(timeStr) {
    if (!global.OpticStorage || !timeStr) return;
    global.OpticStorage.updateNotificationState({ morningAnchor: timeStr });
    syncSettingsUI();
    syncWithServiceWorker();
  }

  function syncSettingsUI() {
    if (!global.OpticStorage) return;
    var ns = global.OpticStorage.getNotificationState();
    var perm = getPermission();
    var isOn = Boolean(ns.enabled && perm === 'granted');
    var isPaused = isOn && global.OpticStorage.isNotificationPaused();

    var toggle = $('set-notif-toggle');
    if (toggle) toggle.checked = isOn;

    var statusTag = $('set-notif-status');
    if (statusTag) {
      statusTag.classList.remove('is-on', 'is-paused');
      if (perm === 'denied') {
        statusTag.textContent = t('notif_status_blocked');
      } else if (isPaused) {
        statusTag.textContent = t('notif_status_paused');
        statusTag.classList.add('is-paused');
      } else if (isOn) {
        statusTag.textContent = t('notif_status_on');
        statusTag.classList.add('is-on');
      } else {
        statusTag.textContent = t('notif_status_off');
      }
    }

    var cooldownEl = $('set-cooldown-status');
    if (cooldownEl) {
      if (isPaused) {
        cooldownEl.textContent = t('notif_cooldown_active');
      } else if (isOn) {
        cooldownEl.textContent = t('notif_cooldown_normal');
      } else {
        cooldownEl.textContent = t('set_notif_enable_desc');
      }
    }

    /* Sync Morning Anchor preset buttons & custom time picker */
    var anchor = global.OpticStorage.getMorningAnchorParts().str;
    var customInput = $('set-morning-custom');
    if (customInput && customInput.value !== anchor) {
      customInput.value = anchor;
    }
    var presetBtns = global.document ? global.document.querySelectorAll('[data-morning-time]') : [];
    for (var i = 0; i < presetBtns.length; i++) {
      var b = presetBtns[i];
      b.classList.toggle('is-active', b.getAttribute('data-morning-time') === anchor);
    }

    /* Display learned peak opening hours in Pure EN or Pure HI */
    var peakEl = $('set-peak-hours-display');
    if (peakEl) {
      var peaks = global.OpticStorage.getLearnedPeakHours(4);
      if (!peaks.length) {
        peakEl.textContent = t('set_peak_learning');
      } else {
        var labels = peaks.map(function (h) {
          return global.OpticI18n ? global.OpticI18n.formatHourLabel(h) : (h + ':00');
        });
        peakEl.textContent = labels.join(' • ');
      }
    }
  }

  /* ------------------------------------------------------------------------
     6. INITIALIZATION & EVENT BINDING
     ------------------------------------------------------------------------ */
  function init() {
    if (initialized) return;
    initialized = true;

    /* Post-first-session gentle prompt buttons */
    var enablePromptBtn = $('btn-enable-notif-prompt');
    if (enablePromptBtn) {
      enablePromptBtn.addEventListener('click', function () {
        enableReminders();
      });
    }

    var dismissPromptBtn = $('btn-dismiss-notif-prompt');
    if (dismissPromptBtn) {
      dismissPromptBtn.addEventListener('click', function () {
        if (global.OpticStorage) {
          global.OpticStorage.updateNotificationState({ promptDismissed: true });
        }
        hideFirstSessionPrompt();
      });
    }

    /* Settings switch */
    var toggle = $('set-notif-toggle');
    if (toggle) {
      toggle.addEventListener('change', function () {
        if (this.checked) {
          enableReminders();
        } else {
          disableReminders();
        }
      });
    }

    /* Morning Anchor presets */
    var presetBtns = global.document ? global.document.querySelectorAll('[data-morning-time]') : [];
    for (var i = 0; i < presetBtns.length; i++) {
      presetBtns[i].addEventListener('click', function () {
        setMorningAnchor(this.getAttribute('data-morning-time'));
      });
    }

    var customTime = $('set-morning-custom');
    if (customTime) {
      customTime.addEventListener('change', function () {
        if (this.value) setMorningAnchor(this.value);
      });
    }

    /* Sample notification test button */
    var sampleBtn = $('btn-test-notif');
    if (sampleBtn) {
      sampleBtn.addEventListener('click', sendSampleNotification);
    }

    /* Reset ignore count if launched via a notification click (?source=notification) */
    try {
      if (global.location && global.location.search && global.location.search.indexOf('source=notification') !== -1) {
        if (global.OpticStorage) global.OpticStorage.recordNotificationOpened();
        if (global.history && typeof global.history.replaceState === 'function') {
          var cleanUrl = global.location.pathname + (global.location.hash || '');
          global.history.replaceState(null, '', cleanUrl);
        }
      }
    } catch (e) { /* ignore */ }

    syncSettingsUI();
    startScheduler();
    syncWithServiceWorker();
  }

  global.OpticNotifications = {
    init: init,
    enableReminders: enableReminders,
    disableReminders: disableReminders,
    sendSampleNotification: sendSampleNotification,
    maybeShowFirstSessionPrompt: maybeShowFirstSessionPrompt,
    syncSettingsUI: syncSettingsUI,
    syncWithServiceWorker: syncWithServiceWorker,
    evaluateSchedule: evaluateSchedule
  };
})(window);
