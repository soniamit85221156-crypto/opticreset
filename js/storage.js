/* ==========================================================================
   OpticReset — Part 3B: Local Profile, HistoryStore, Habit-Time & Backup Brain
   File: js/storage.js
   Exposes: window.OpticStorage
   100% On-Device Privacy • Schema-Versioned • Zero-Crash Safe Storage
   ========================================================================== */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'opticreset_state_v1';
  var SCHEMA_VERSION = 1;
  var MAX_HISTORY_ITEMS = 500;
  var OPEN_LOG_THROTTLE_MS = 20 * 60 * 1000; /* 20 min */
  var POST_RELIEF_WINDOW_MS = 30 * 60 * 1000; /* 30 min */
  var PRE_RELIEF_TEST_WINDOW_MS = 45 * 60 * 1000; /* 45 min */
  var IGNORE_COOLDOWN_MS = 10 * 60 * 60 * 1000; /* 10 hours long pause after 2 ignores */

  var memoryFallback = null;
  var storageAvailable = detectLocalStorage();
  var listeners = [];
  var state = null;

  /* ------------------------------------------------------------------------
     1. SAFE STORAGE DETECTION & DEFAULTS
     ------------------------------------------------------------------------ */
  function detectLocalStorage() {
    try {
      var testKey = '__opticreset_probe__';
      global.localStorage.setItem(testKey, '1');
      global.localStorage.removeItem(testKey);
      return true;
    } catch (e) {
      return false;
    }
  }

  function createEmptyHourCounts() {
    var arr = [];
    for (var i = 0; i < 24; i++) arr.push(0);
    return arr;
  }

  function createDefaultState() {
    return {
      app: 'OpticReset',
      schemaVersion: SCHEMA_VERSION,
      profile: {
        name: '',
        callName: '',
        onboarded: false,
        createdAt: null,
        updatedAt: null
      },
      settings: {
        lang: 'en',
        voiceEnabled: true,
        chimeEnabled: true,
        preferredMode: 'office'
      },
      history: [],
      sessionContext: {
        pendingReCheckAfterRelief: false,
        lastReliefAt: null,
        preReliefTestScore: null,
        preReliefTestAt: null
      },
      habits: {
        hourCounts: createEmptyHourCounts(),
        totalOpens: 0,
        lastOpenedAt: null,
        lastLoggedOpenAt: null,
        activeDateKeys: []
      },
      notifications: {
        enabled: false,
        promptDismissed: false,
        morningAnchor: '09:30',
        ignoredCount: 0,
        pausedUntil: null,
        sentTodayDate: null,
        sentTodayCount: 0,
        lastSentAt: null,
        lastOpenedResetAt: null
      }
    };
  }

  /* ------------------------------------------------------------------------
     2. SANITIZATION & DATE UTILITIES (LOCAL TIMEZONE SAFE)
     ------------------------------------------------------------------------ */
  function clamp(num, min, max, fallback) {
    var n = Number(num);
    if (!isFinite(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function sanitizeStr(val, maxLen) {
    if (typeof val !== 'string') return '';
    return val.trim().slice(0, maxLen || 64);
  }

  function sanitizeMorningAnchor(val) {
    if (typeof val !== 'string') return '09:30';
    var m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(val.trim());
    if (!m) return '09:30';
    var hh = parseInt(m[1], 10);
    var mm = parseInt(m[2], 10);
    /* Keep morning anchor comfortably within 06:00 - 11:59 */
    if (hh < 6) hh = 6;
    if (hh > 11) hh = 11;
    return (hh < 10 ? '0' + hh : String(hh)) + ':' + (mm < 10 ? '0' + mm : String(mm));
  }

  function toLocalDateKey(ts) {
    var d = ts instanceof Date ? ts : new Date(ts || Date.now());
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + '-' + (m < 10 ? '0' + m : String(m)) + '-' + (day < 10 ? '0' + day : String(day));
  }

  function generateId(prefix) {
    return (prefix || 'act') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function sanitizeHistoryEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var type = sanitizeStr(raw.type, 24) || 'test';
    var ts = Number(raw.timestamp);
    if (!isFinite(ts) || ts <= 0) ts = Date.now();

    var entry = {
      id: sanitizeStr(raw.id, 40) || generateId(type),
      type: type,
      mode: sanitizeStr(raw.mode, 24) || (type === 'relief' ? 'office' : 'standard'),
      score: raw.score === null || raw.score === undefined ? null : Math.round(clamp(raw.score, 0, 100, 0)),
      prevScore: raw.prevScore === null || raw.prevScore === undefined ? null : Math.round(clamp(raw.prevScore, 0, 100, 0)),
      delta: raw.delta === null || raw.delta === undefined ? null : Math.round(clamp(raw.delta, -100, 100, 0)),
      level: raw.level === null || raw.level === undefined ? null : Math.round(clamp(raw.level, 1, 99, 1)),
      accuracy: raw.accuracy === null || raw.accuracy === undefined ? null : Math.round(clamp(raw.accuracy, 0, 100, 100)),
      avgReactionMs: raw.avgReactionMs === null || raw.avgReactionMs === undefined ? null : Math.round(clamp(raw.avgReactionMs, 100, 20000, 1500)),
      afterRelief: Boolean(raw.afterRelief),
      preReliefScore: raw.preReliefScore === null || raw.preReliefScore === undefined ? null : Math.round(clamp(raw.preReliefScore, 0, 100, 0)),
      postReliefDelta: raw.postReliefDelta === null || raw.postReliefDelta === undefined ? null : Math.round(clamp(raw.postReliefDelta, -100, 100, 0)),
      durationSec: raw.durationSec === null || raw.durationSec === undefined ? null : Math.round(clamp(raw.durationSec, 1, 3600, 120)),
      timestamp: ts
    };
    return entry;
  }

  function mergeWithDefaults(raw) {
    var base = createDefaultState();
    if (!raw || typeof raw !== 'object') return base;

    if (raw.profile && typeof raw.profile === 'object') {
      base.profile.name = sanitizeStr(raw.profile.name, 32);
      base.profile.callName = sanitizeStr(raw.profile.callName, 40);
      base.profile.onboarded = Boolean(raw.profile.onboarded && base.profile.name);
      base.profile.createdAt = isFinite(Number(raw.profile.createdAt)) ? Number(raw.profile.createdAt) : null;
      base.profile.updatedAt = isFinite(Number(raw.profile.updatedAt)) ? Number(raw.profile.updatedAt) : null;
    }

    if (raw.settings && typeof raw.settings === 'object') {
      base.settings.lang = raw.settings.lang === 'hi' ? 'hi' : 'en';
      base.settings.voiceEnabled = raw.settings.voiceEnabled !== false;
      base.settings.chimeEnabled = raw.settings.chimeEnabled !== false;
      var pm = raw.settings.preferredMode;
      base.settings.preferredMode = (pm === 'office' || pm === 'gamer' || pm === 'night') ? pm : 'office';
    }

    if (Array.isArray(raw.history)) {
      var cleanHistory = [];
      for (var i = 0; i < raw.history.length && cleanHistory.length < MAX_HISTORY_ITEMS; i++) {
        var item = sanitizeHistoryEntry(raw.history[i]);
        if (item) cleanHistory.push(item);
      }
      cleanHistory.sort(function (a, b) { return b.timestamp - a.timestamp; });
      base.history = cleanHistory;
    }

    if (raw.sessionContext && typeof raw.sessionContext === 'object') {
      base.sessionContext.pendingReCheckAfterRelief = Boolean(raw.sessionContext.pendingReCheckAfterRelief);
      base.sessionContext.lastReliefAt = isFinite(Number(raw.sessionContext.lastReliefAt)) ? Number(raw.sessionContext.lastReliefAt) : null;
      base.sessionContext.preReliefTestScore =
        raw.sessionContext.preReliefTestScore === null || raw.sessionContext.preReliefTestScore === undefined
          ? null
          : Math.round(clamp(raw.sessionContext.preReliefTestScore, 0, 100, 0));
      base.sessionContext.preReliefTestAt = isFinite(Number(raw.sessionContext.preReliefTestAt)) ? Number(raw.sessionContext.preReliefTestAt) : null;
    }

    if (raw.habits && typeof raw.habits === 'object') {
      if (Array.isArray(raw.habits.hourCounts) && raw.habits.hourCounts.length === 24) {
        base.habits.hourCounts = raw.habits.hourCounts.map(function (c) {
          return Math.round(clamp(c, 0, 100000, 0));
        });
      }
      base.habits.totalOpens = Math.round(clamp(raw.habits.totalOpens, 0, 1000000, 0));
      base.habits.lastOpenedAt = isFinite(Number(raw.habits.lastOpenedAt)) ? Number(raw.habits.lastOpenedAt) : null;
      base.habits.lastLoggedOpenAt = isFinite(Number(raw.habits.lastLoggedOpenAt)) ? Number(raw.habits.lastLoggedOpenAt) : null;
      if (Array.isArray(raw.habits.activeDateKeys)) {
        base.habits.activeDateKeys = raw.habits.activeDateKeys
          .filter(function (k) { return typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k); })
          .slice(-60);
      }
    }

    if (raw.notifications && typeof raw.notifications === 'object') {
      base.notifications.enabled = Boolean(raw.notifications.enabled);
      base.notifications.promptDismissed = Boolean(raw.notifications.promptDismissed);
      base.notifications.morningAnchor = sanitizeMorningAnchor(raw.notifications.morningAnchor);
      base.notifications.ignoredCount = Math.round(clamp(raw.notifications.ignoredCount, 0, 20, 0));
      base.notifications.pausedUntil = isFinite(Number(raw.notifications.pausedUntil)) ? Number(raw.notifications.pausedUntil) : null;
      base.notifications.sentTodayDate = typeof raw.notifications.sentTodayDate === 'string' ? raw.notifications.sentTodayDate : null;
      base.notifications.sentTodayCount = Math.round(clamp(raw.notifications.sentTodayCount, 0, 50, 0));
      base.notifications.lastSentAt = isFinite(Number(raw.notifications.lastSentAt)) ? Number(raw.notifications.lastSentAt) : null;
      base.notifications.lastOpenedResetAt = isFinite(Number(raw.notifications.lastOpenedResetAt)) ? Number(raw.notifications.lastOpenedResetAt) : null;
    }

    return base;
  }

  function loadState() {
    if (state) return state;
    try {
      var rawStr = storageAvailable ? global.localStorage.getItem(STORAGE_KEY) : memoryFallback;
      if (!rawStr) {
        state = createDefaultState();
        return state;
      }
      var parsed = JSON.parse(rawStr);
      state = mergeWithDefaults(parsed);
    } catch (e) {
      state = createDefaultState();
    }
    return state;
  }

  function persist(changeType) {
    var s = loadState();
    var serialized = JSON.stringify(s);
    if (storageAvailable) {
      try {
        global.localStorage.setItem(STORAGE_KEY, serialized);
      } catch (e) {
        /* Fallback to in-memory if quota exceeded */
        memoryFallback = serialized;
      }
    } else {
      memoryFallback = serialized;
    }
    notifyListeners(changeType || 'update');
  }

  function notifyListeners(changeType) {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](changeType, state);
      } catch (e) {
        /* Isolate subscriber errors */
      }
    }
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    return function unsubscribe() {
      var idx = listeners.indexOf(fn);
      if (idx !== -1) listeners.splice(idx, 1);
    };
  }

  /* ------------------------------------------------------------------------
     3. PROFILE & SETTINGS API
     ------------------------------------------------------------------------ */
  function getProfile() {
    var p = loadState().profile;
    return Object.assign({}, p);
  }

  function isOnboarded() {
    var p = loadState().profile;
    return Boolean(p.onboarded && p.name);
  }

  function saveProfile(input) {
    var s = loadState();
    var now = Date.now();
    var cleanName = sanitizeStr(input && input.name, 32);
    var cleanCall = sanitizeStr(input && input.callName, 40) || cleanName;
    if (!cleanName) return null;

    s.profile.name = cleanName;
    s.profile.callName = cleanCall;
    s.profile.onboarded = true;
    if (!s.profile.createdAt) s.profile.createdAt = now;
    s.profile.updatedAt = now;
    persist('profile');
    return Object.assign({}, s.profile);
  }

  function getSettings() {
    return Object.assign({}, loadState().settings);
  }

  function updateSettings(partial) {
    var s = loadState();
    if (!partial || typeof partial !== 'object') return getSettings();

    if (partial.lang === 'en' || partial.lang === 'hi') {
      s.settings.lang = partial.lang;
    }
    if (typeof partial.voiceEnabled === 'boolean') {
      s.settings.voiceEnabled = partial.voiceEnabled;
    }
    if (typeof partial.chimeEnabled === 'boolean') {
      s.settings.chimeEnabled = partial.chimeEnabled;
    }
    if (partial.preferredMode === 'office' || partial.preferredMode === 'gamer' || partial.preferredMode === 'night') {
      s.settings.preferredMode = partial.preferredMode;
    }

    persist('settings');
    return getSettings();
  }

  /* ------------------------------------------------------------------------
     4. CENTRAL ACTIVITY & HISTORY STORE (FUTURE-PROOF FOR ALL MODULES)
     ------------------------------------------------------------------------ */
  function getLastByType(type) {
    var list = loadState().history;
    for (var i = 0; i < list.length; i++) {
      if (list[i].type === type) return Object.assign({}, list[i]);
    }
    return null;
  }

  function getLastTest() {
    return getLastByType('test');
  }

  function getLastRelief() {
    return getLastByType('relief');
  }

  function getLastActivity() {
    var list = loadState().history;
    return list.length ? Object.assign({}, list[0]) : null;
  }

  function isPendingPostReliefReCheck(nowTs) {
    var ctx = loadState().sessionContext;
    var now = nowTs || Date.now();
    return Boolean(
      ctx.pendingReCheckAfterRelief &&
      ctx.lastReliefAt &&
      (now - ctx.lastReliefAt) <= POST_RELIEF_WINDOW_MS
    );
  }

  function recordActivity(payload) {
    var s = loadState();
    var now = (payload && isFinite(Number(payload.timestamp))) ? Number(payload.timestamp) : Date.now();
    var type = sanitizeStr(payload && payload.type, 24) || 'test';
    var entry = null;

    if (type === 'test') {
      var score = Math.round(clamp(payload.score, 0, 100, 0));
      var prevTest = getLastTest();
      var prevScore = prevTest ? prevTest.score : null;
      var delta = prevScore !== null ? (score - prevScore) : null;

      var afterRelief = isPendingPostReliefReCheck(now);
      var preReliefScore = null;
      var postReliefDelta = null;

      if (afterRelief) {
        if (s.sessionContext.preReliefTestScore !== null) {
          preReliefScore = s.sessionContext.preReliefTestScore;
        } else if (prevScore !== null && prevTest && (now - prevTest.timestamp) <= 60 * 60 * 1000) {
          preReliefScore = prevScore;
        }
        if (preReliefScore !== null) {
          postReliefDelta = score - preReliefScore;
        }
        /* Clear pending flag once re-check is logged */
        s.sessionContext.pendingReCheckAfterRelief = false;
      }

      entry = sanitizeHistoryEntry({
        id: generateId('test'),
        type: 'test',
        mode: payload.mode || 'standard',
        score: score,
        prevScore: prevScore,
        delta: delta,
        level: payload.level,
        accuracy: payload.accuracy,
        avgReactionMs: payload.avgReactionMs,
        afterRelief: afterRelief,
        preReliefScore: preReliefScore,
        postReliefDelta: postReliefDelta,
        durationSec: payload.durationSec || 20,
        timestamp: now
      });

      /* Remember latest test so an upcoming Eye Relief has an exact Before baseline */
      s.sessionContext.preReliefTestScore = score;
      s.sessionContext.preReliefTestAt = now;
    } else if (type === 'relief') {
      var recentTest = getLastTest();
      var hasRecentBaseline = Boolean(recentTest && (now - recentTest.timestamp) <= PRE_RELIEF_TEST_WINDOW_MS);

      entry = sanitizeHistoryEntry({
        id: generateId('relief'),
        type: 'relief',
        mode: payload.mode || 'office',
        score: null,
        prevScore: null,
        delta: null,
        level: null,
        accuracy: null,
        avgReactionMs: null,
        afterRelief: false,
        preReliefScore: hasRecentBaseline ? recentTest.score : null,
        postReliefDelta: null,
        durationSec: payload.durationSec || 120,
        timestamp: now
      });

      s.sessionContext.pendingReCheckAfterRelief = true;
      s.sessionContext.lastReliefAt = now;
      s.sessionContext.preReliefTestScore = hasRecentBaseline ? recentTest.score : null;
      s.sessionContext.preReliefTestAt = hasRecentBaseline ? recentTest.timestamp : null;
    } else {
      /* Extensible future activity hook */
      entry = sanitizeHistoryEntry(Object.assign({}, payload, { timestamp: now }));
    }

    if (entry) {
      s.history.unshift(entry);
      if (s.history.length > MAX_HISTORY_ITEMS) {
        s.history.length = MAX_HISTORY_ITEMS;
      }
      persist('history');
    }

    return entry ? Object.assign({}, entry) : null;
  }

  function getHistory(filter, limit) {
    var list = loadState().history;
    var f = filter || 'all';
    var max = limit || 100;
    var out = [];
    for (var i = 0; i < list.length && out.length < max; i++) {
      if (f === 'all' || list[i].type === f) {
        out.push(Object.assign({}, list[i]));
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------------
     5. STATS, STREAK & 7-DAY VISUAL TREND ANALYTICS
     ------------------------------------------------------------------------ */
  function computeStreak() {
    var list = loadState().history;
    if (!list.length) return 0;

    var daySet = Object.create(null);
    for (var i = 0; i < list.length; i++) {
      daySet[toLocalDateKey(list[i].timestamp)] = true;
    }

    var cursor = new Date();
    cursor.setHours(12, 0, 0, 0); /* Noon avoids DST edge shifts */
    var todayKey = toLocalDateKey(cursor);

    if (!daySet[todayKey]) {
      cursor.setDate(cursor.getDate() - 1);
      if (!daySet[toLocalDateKey(cursor)]) {
        return 0;
      }
    }

    var streak = 0;
    while (daySet[toLocalDateKey(cursor)]) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function getStats() {
    var list = loadState().history;
    var todayKey = toLocalDateKey(Date.now());
    var totalReliefs = 0;
    var todayReliefs = 0;
    var totalTests = 0;
    var scoreSum = 0;
    var lastScore = null;

    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (item.type === 'relief') {
        totalReliefs++;
        if (toLocalDateKey(item.timestamp) === todayKey) {
          todayReliefs++;
        }
      } else if (item.type === 'test' && item.score !== null) {
        totalTests++;
        scoreSum += item.score;
        if (lastScore === null) {
          lastScore = item.score;
        }
      }
    }

    return {
      totalReliefs: totalReliefs,
      todayReliefs: todayReliefs,
      totalTests: totalTests,
      totalSessions: list.length,
      avgFreshness: totalTests > 0 ? Math.round(scoreSum / totalTests) : null,
      lastScore: lastScore,
      currentStreak: computeStreak()
    };
  }

  function getSevenDayTrend() {
    var list = loadState().history;
    var daysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var daysHi = ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'];
    var buckets = [];
    var bucketMap = Object.create(null);

    var base = new Date();
    base.setHours(12, 0, 0, 0);

    for (var offset = 6; offset >= 0; offset--) {
      var d = new Date(base);
      d.setDate(base.getDate() - offset);
      var key = toLocalDateKey(d);
      var b = {
        dateKey: key,
        labelEn: daysEn[d.getDay()],
        labelHi: daysHi[d.getDay()],
        scores: [],
        avgScore: null,
        tests: 0,
        reliefs: 0
      };
      buckets.push(b);
      bucketMap[key] = b;
    }

    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var dk = toLocalDateKey(item.timestamp);
      var target = bucketMap[dk];
      if (!target) continue;
      if (item.type === 'test' && item.score !== null) {
        target.tests++;
        target.scores.push(item.score);
      } else if (item.type === 'relief') {
        target.reliefs++;
      }
    }

    for (var j = 0; j < buckets.length; j++) {
      var bk = buckets[j];
      if (bk.scores.length) {
        var sum = 0;
        for (var k = 0; k < bk.scores.length; k++) sum += bk.scores[k];
        bk.avgScore = Math.round(sum / bk.scores.length);
      }
      delete bk.scores;
    }

    return buckets;
  }

  /* ------------------------------------------------------------------------
     6. HABIT-TIME LEARNING & SMART NOTIFICATION STATE ENGINE
     ------------------------------------------------------------------------ */
  function logAppOpen(nowTs) {
    var s = loadState();
    var now = nowTs || Date.now();
    var d = new Date(now);
    var hour = d.getHours();
    var dateKey = toLocalDateKey(d);

    /* Throttle hour-bin increments so quick reloads don't skew peak hours */
    var shouldCountHour = !s.habits.lastLoggedOpenAt || (now - s.habits.lastLoggedOpenAt) >= OPEN_LOG_THROTTLE_MS;
    if (shouldCountHour) {
      s.habits.hourCounts[hour] = (s.habits.hourCounts[hour] || 0) + 1;
      s.habits.totalOpens = (s.habits.totalOpens || 0) + 1;
      s.habits.lastLoggedOpenAt = now;
    }
    s.habits.lastOpenedAt = now;

    if (s.habits.activeDateKeys.indexOf(dateKey) === -1) {
      s.habits.activeDateKeys.push(dateKey);
      if (s.habits.activeDateKeys.length > 60) {
        s.habits.activeDateKeys = s.habits.activeDateKeys.slice(-60);
      }
    }

    /* Opening the app ALWAYS resets ignoredCount & lifts any 2-ignore cooldown */
    s.notifications.ignoredCount = 0;
    s.notifications.pausedUntil = null;
    s.notifications.lastOpenedResetAt = now;

    persist('habit_open');
    return Object.assign({}, s.habits);
  }

  function getMorningAnchorParts() {
    var anchor = sanitizeMorningAnchor(loadState().notifications.morningAnchor);
    var parts = anchor.split(':');
    return {
      str: anchor,
      hour: parseInt(parts[0], 10),
      minute: parseInt(parts[1], 10)
    };
  }

  /* Returns top learned peak opening hours (empty until enough usage is observed) */
  function getLearnedPeakHours(maxSlots) {
    var s = loadState();
    var limit = maxSlots || 4;
    if ((s.habits.totalOpens || 0) < 3) return [];

    /* Only consider non-quiet hours: 09:00 to 21:00 */
    var candidates = [];
    for (var h = 9; h <= 21; h++) {
      var cnt = s.habits.hourCounts[h] || 0;
      if (cnt > 0) {
        candidates.push({ hour: h, count: cnt });
      }
    }
    if (!candidates.length) return [];

    candidates.sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.hour - b.hour;
    });

    /* Enforce minimum 3-hour spacing between chosen reminder slots */
    var picked = [];
    for (var i = 0; i < candidates.length && picked.length < limit; i++) {
      var candH = candidates[i].hour;
      var tooClose = false;
      for (var j = 0; j < picked.length; j++) {
        if (Math.abs(picked[j] - candH) < 3) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) picked.push(candH);
    }

    picked.sort(function (a, b) { return a - b; });
    return picked;
  }

  /* Builds final 3 to 5 daily notification slots (always anchored to morning time) */
  function getEffectiveReminderSlots() {
    var morning = getMorningAnchorParts();
    var slots = [{ hour: morning.hour, minute: morning.minute, slotType: 'morning' }];
    var learned = getLearnedPeakHours(4);

    /* Add learned peak hours that are >= 3 hours away from morning anchor and each other */
    for (var i = 0; i < learned.length && slots.length < 5; i++) {
      var lh = learned[i];
      var fits = true;
      for (var j = 0; j < slots.length; j++) {
        if (Math.abs(slots[j].hour - lh) < 3) {
          fits = false;
          break;
        }
      }
      if (fits && lh <= 21) {
        slots.push({
          hour: lh,
          minute: 0,
          slotType: lh >= 19 ? 'evening' : 'day'
        });
      }
    }

    /* Guarantee at least 3 well-spaced daily slots (Morning, Midday, Evening) */
    var fallbackHours = [morning.hour + 4, morning.hour + 8, 20];
    for (var f = 0; f < fallbackHours.length && slots.length < 4; f++) {
      var fh = fallbackHours[f];
      if (fh < 9 || fh > 21) continue;
      var ok = true;
      for (var sIdx = 0; sIdx < slots.length; sIdx++) {
        if (Math.abs(slots[sIdx].hour - fh) < 3) {
          ok = false;
          break;
        }
      }
      if (ok) {
        slots.push({
          hour: fh,
          minute: 0,
          slotType: fh >= 19 ? 'evening' : 'day'
        });
      }
    }

    slots.sort(function (a, b) {
      return (a.hour * 60 + a.minute) - (b.hour * 60 + b.minute);
    });
    return slots.slice(0, 5);
  }

  function getNotificationState() {
    return Object.assign({}, loadState().notifications);
  }

  function updateNotificationState(partial) {
    var s = loadState();
    if (!partial || typeof partial !== 'object') return getNotificationState();

    if (typeof partial.enabled === 'boolean') s.notifications.enabled = partial.enabled;
    if (typeof partial.promptDismissed === 'boolean') s.notifications.promptDismissed = partial.promptDismissed;
    if (typeof partial.morningAnchor === 'string') {
      s.notifications.morningAnchor = sanitizeMorningAnchor(partial.morningAnchor);
    }
    if (partial.ignoredCount !== undefined) {
      s.notifications.ignoredCount = Math.round(clamp(partial.ignoredCount, 0, 20, 0));
    }
    if (partial.pausedUntil !== undefined) {
      s.notifications.pausedUntil = partial.pausedUntil === null ? null : Number(partial.pausedUntil);
    }

    persist('notifications');
    return getNotificationState();
  }

  function recordNotificationSent(nowTs) {
    var s = loadState();
    var now = nowTs || Date.now();
    var todayKey = toLocalDateKey(now);

    if (s.notifications.sentTodayDate !== todayKey) {
      s.notifications.sentTodayDate = todayKey;
      s.notifications.sentTodayCount = 0;
    }

    s.notifications.sentTodayCount += 1;
    s.notifications.lastSentAt = now;
    s.notifications.ignoredCount = (s.notifications.ignoredCount || 0) + 1;

    /* Anti-spam 1-2 ignore rule: auto-pause after 2 unopened reminders */
    if (s.notifications.ignoredCount >= 2) {
      s.notifications.pausedUntil = now + IGNORE_COOLDOWN_MS;
    }

    persist('notifications');
    return getNotificationState();
  }

  function recordNotificationOpened(nowTs) {
    var s = loadState();
    var now = nowTs || Date.now();
    s.notifications.ignoredCount = 0;
    s.notifications.pausedUntil = null;
    s.notifications.lastOpenedResetAt = now;
    persist('notifications');
    return getNotificationState();
  }

  function isNotificationPaused(nowTs) {
    var n = loadState().notifications;
    var now = nowTs || Date.now();
    if (!n.pausedUntil) return false;
    return now < n.pausedUntil;
  }

  /* ------------------------------------------------------------------------
     7. JSON BACKUP EXPORT / IMPORT & FULL RESET
     ------------------------------------------------------------------------ */
  function exportBackupJSON() {
    var s = loadState();
    var payload = Object.assign({}, s, {
      app: 'OpticReset',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString()
    });
    return JSON.stringify(payload, null, 2);
  }

  function importBackupJSON(jsonString) {
    if (typeof jsonString !== 'string' || !jsonString.trim()) {
      return { ok: false, error: 'empty' };
    }
    try {
      var parsed = JSON.parse(jsonString);
      if (!parsed || typeof parsed !== 'object' || parsed.app !== 'OpticReset') {
        return { ok: false, error: 'invalid_app' };
      }
      if (!parsed.profile || !Array.isArray(parsed.history)) {
        return { ok: false, error: 'invalid_schema' };
      }
      state = mergeWithDefaults(parsed);
      persist('import');
      return { ok: true, state: state };
    } catch (e) {
      return { ok: false, error: 'parse_error' };
    }
  }

  function clearAll() {
    state = createDefaultState();
    memoryFallback = null;
    if (storageAvailable) {
      try {
        global.localStorage.removeItem(STORAGE_KEY);
      } catch (e) {
        /* ignore */
      }
    }
    notifyListeners('reset');
  }

  /* Initialize immediately so downstream modules read clean state on boot */
  loadState();

  global.OpticStorage = {
    SCHEMA_VERSION: SCHEMA_VERSION,
    subscribe: subscribe,
    getProfile: getProfile,
    isOnboarded: isOnboarded,
    saveProfile: saveProfile,
    getSettings: getSettings,
    updateSettings: updateSettings,
    recordActivity: recordActivity,
    getHistory: getHistory,
    getLastTest: getLastTest,
    getLastRelief: getLastRelief,
    getLastActivity: getLastActivity,
    isPendingPostReliefReCheck: isPendingPostReliefReCheck,
    getStats: getStats,
    getSevenDayTrend: getSevenDayTrend,
    logAppOpen: logAppOpen,
    getMorningAnchorParts: getMorningAnchorParts,
    getLearnedPeakHours: getLearnedPeakHours,
    getEffectiveReminderSlots: getEffectiveReminderSlots,
    getNotificationState: getNotificationState,
    updateNotificationState: updateNotificationState,
    recordNotificationSent: recordNotificationSent,
    recordNotificationOpened: recordNotificationOpened,
    isNotificationPaused: isNotificationPaused,
    exportBackupJSON: exportBackupJSON,
    importBackupJSON: importBackupJSON,
    clearAll: clearAll,
    toLocalDateKey: toLocalDateKey
  };
})(window);
