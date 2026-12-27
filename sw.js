/* ==========================================================================
   OpticReset — Part 8B: Strict Network-Only PWA Service Worker
   File: sw.js (Place in project root beside index.html)
   • ZERO offline asset caching (purges any stale caches on activate)
   • Always serves fresh files from live network (Online-Only enforcement)
   • Clean clinical dark offline lock screen if opened while mobile data is off
   • Smart notificationclick handler (focuses/opens app & resets ignoredCount)
   • IndexedDB config bridge + periodicsync hook (100% Pure EN / Pure HI)
   ========================================================================== */
'use strict';

var SW_VERSION = 'opticreset-netonly-v1';
var IDB_NAME = 'opticreset_sw_store';
var IDB_STORE = 'meta';
var IDB_KEY_CFG = 'notif_config';
var IDB_KEY_LAST_SENT = 'last_periodic_sent_at';

var QUIET_START_MINS = 22 * 60 + 30; /* 10:30 PM */
var QUIET_END_MINS = 8 * 60 + 30;    /* 8:30 AM */
var MIN_GAP_MS = 3 * 60 * 60 * 1000; /* 3 hours */
var PERIODIC_WINDOW_MINS = 35;

var cachedConfig = null;

/* --------------------------------------------------------------------------
   1. TINY INDEXEDDB HELPER (PERSISTS REMINDER SETTINGS WITHOUT CACHING APP)
   -------------------------------------------------------------------------- */
function openMetaDB() {
  return new Promise(function (resolve, reject) {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    var req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = function (e) {
      var db = e.target.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
}

function idbSet(key, value) {
  return openMetaDB().then(function (db) {
    if (!db) return;
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(value, key);
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { db.close(); resolve(); };
      } catch (e) {
        try { db.close(); } catch (err) { /* ignore */ }
        resolve();
      }
    });
  }).catch(function () { /* safe no-op */ });
}

function idbGet(key) {
  return openMetaDB().then(function (db) {
    if (!db) return null;
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(IDB_STORE, 'readonly');
        var req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = function () { db.close(); resolve(req.result || null); };
        req.onerror = function () { db.close(); resolve(null); };
      } catch (e) {
        try { db.close(); } catch (err) { /* ignore */ }
        resolve(null);
      }
    });
  }).catch(function () { return null; });
}

/* --------------------------------------------------------------------------
   2. SELF-CONTAINED OFFLINE NAVIGATION FALLBACK (ZERO CACHE STORAGE USED)
   -------------------------------------------------------------------------- */
function buildOfflineFallbackResponse() {
  var html =
    '<!DOCTYPE html>' +
    '<html lang="en">' +
    '<head>' +
    '<meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<meta name="theme-color" content="#0B0F14">' +
    '<title>OpticReset — Internet Connection Required</title>' +
    '<style>' +
    '*{box-sizing:border-box;margin:0;padding:0}' +
    'body{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;' +
    'background:#0B0F14;color:#E2E8F0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;text-align:center}' +
    '.card{width:100%;max-width:410px;background:#131B26;border:1px solid rgba(245,158,11,.36);' +
    'border-radius:22px;padding:32px 24px;box-shadow:0 24px 60px rgba(0,0,0,.55)}' +
    '.ico{width:58px;height:58px;margin:0 auto 18px;border-radius:50%;display:grid;place-items:center;' +
    'background:rgba(245,158,11,.14);border:1px solid rgba(245,158,11,.34);color:#F59E0B}' +
    'h1{font-size:1.3rem;margin-bottom:10px;color:#E2E8F0}' +
    'p{font-size:.92rem;line-height:1.58;color:#94A3B8;margin-bottom:14px}' +
    '.hi{font-size:.86rem;color:#64748B;margin-bottom:22px}' +
    'button{width:100%;min-height:48px;border:none;border-radius:12px;font:600 .95rem inherit;cursor:pointer;' +
    'background:linear-gradient(135deg,#2DD4BF,#34D399);color:#051311}' +
    'button:active{transform:scale(.98)}' +
    '</style>' +
    '</head>' +
    '<body>' +
    '<main class="card">' +
    '<div class="ico" aria-hidden="true">' +
    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
    '<line x1="2" y1="2" x2="22" y2="22"></line>' +
    '<path d="M8.5 16.5a5 5 0 0 1 7 0"></path>' +
    '<path d="M2 8.82a15 15 0 0 1 4.17-2.65"></path>' +
    '<path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"></path>' +
    '<circle cx="12" cy="20" r="1"></circle>' +
    '</svg></div>' +
    '<h1>Internet Connection Required</h1>' +
    '<p>OpticReset requires an active internet connection to run guided visual eye relief and voice assistance.</p>' +
    '<p class="hi">इंटरनेट कनेक्शन आवश्यक है — कृपया मोबाइल डेटा या वाई-फ़ाई चालू करके पुनः प्रयास करें।</p>' +
    '<button type="button" onclick="location.reload()">Check Connection &amp; Retry</button>' +
    '</main>' +
    '</body>' +
    '</html>';

  return new Response(html, {
    status: 503,
    statusText: 'Service Unavailable',
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

/* --------------------------------------------------------------------------
   3. INSTALL & ACTIVATE (PURGE ALL CACHES -> STRICT NETWORK-ONLY)
   -------------------------------------------------------------------------- */
self.addEventListener('install', function (event) {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          return caches.delete(key);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

/* --------------------------------------------------------------------------
   4. FETCH HANDLER (STRICT NETWORK-ONLY — NEVER SERVES CACHED APP FILES)
   -------------------------------------------------------------------------- */
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (!req || req.method !== 'GET') return;

  var url = null;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  /* Leave cross-origin requests (AdSense, Fonts, external pings) untouched */
  if (url.origin !== self.location.origin) {
    return;
  }

  /* Navigation requests: always live network, clean offline blocker page if offline */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(function () {
        return buildOfflineFallbackResponse();
      })
    );
    return;
  }

  /* All other same-origin requests (JS, CSS, manifest ping, SVG): strictly live network */
  event.respondWith(fetch(req));
});

/* --------------------------------------------------------------------------
   5. MESSAGE BRIDGE FROM js/notifications.js
   -------------------------------------------------------------------------- */
self.addEventListener('message', function (event) {
  var data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SYNC_NOTIFICATION_CONFIG' && data.payload) {
    cachedConfig = data.payload;
    if (typeof event.waitUntil === 'function') {
      event.waitUntil(idbSet(IDB_KEY_CFG, data.payload));
    } else {
      idbSet(IDB_KEY_CFG, data.payload);
    }
  }
});

/* --------------------------------------------------------------------------
   6. NOTIFICATION CLICK HANDLER (OPEN / FOCUS APP & RESET IGNORE COOLDOWN)
   -------------------------------------------------------------------------- */
self.addEventListener('notificationclick', function (event) {
  event.notification.close();

  var targetUrl = new URL('./?source=notification', self.registration.scope).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if (client.url && client.url.indexOf(self.registration.scope) === 0) {
          if (typeof client.focus === 'function') {
            return client.focus().then(function (focused) {
              try {
                if (focused && typeof focused.navigate === 'function') {
                  /* Keeps existing state while refreshing opened timestamp */
                  focused.postMessage({ type: 'NOTIFICATION_CLICKED' });
                }
              } catch (e) { /* ignore */ }
              return focused;
            });
          }
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});

/* --------------------------------------------------------------------------
   7. PURE EN / PURE HI BACKGROUND PERIODIC REMINDER BUILDER
   -------------------------------------------------------------------------- */
function formatLocalTimeSW(dateObj, lang) {
  var h = dateObj.getHours();
  var m = dateObj.getMinutes();
  var padM = m < 10 ? '0' + m : String(m);
  var h12 = h % 12 || 12;

  if (lang === 'hi') {
    var period = 'सुबह';
    if (h >= 12 && h < 17) period = 'दोपहर';
    else if (h >= 17 && h < 21) period = 'शाम';
    else if (h >= 21 || h < 5) period = 'रात';
    return period + ' ' + h12 + ':' + padM + ' बजे';
  }
  return h12 + ':' + padM + ' ' + (h >= 12 ? 'PM' : 'AM');
}

function buildBackgroundMessage(cfg, now, slotType) {
  var lang = cfg && cfg.lang === 'hi' ? 'hi' : 'en';
  var callName = (cfg && cfg.callName && String(cfg.callName).trim())
    ? String(cfg.callName).trim()
    : (lang === 'hi' ? 'मित्र' : 'Friend');
  var timeStr = formatLocalTimeSW(now, lang);

  if (lang === 'hi') {
    if (slotType === 'morning') {
      return {
        title: 'सुप्रभात, ' + callName,
        body: 'अभी ' + timeStr + ' हो रहे हैं। दिन की शुरुआत शांत और ताज़ा आँखों के साथ करें — ऑप्टिक रीसेट में 20 सेकंड की जाँच करें।'
      };
    }
    if (slotType === 'evening') {
      return {
        title: 'शाम का शांत नेत्र विश्राम, ' + callName,
        body: 'अभी ' + timeStr + ' हो रहे हैं। दिन भर की स्क्रीन थकान को हल्का करने के लिए अभी 2 मिनट का शांत विश्राम करें।'
      };
    }
    return {
      title: 'आँखों को थोड़ा आराम दें, ' + callName,
      body: 'अभी ' + timeStr + ' हो रहे हैं। लगातार स्क्रीन से आँखों की मांसपेशियाँ थकती हैं — 2 मिनट का सौम्य विश्राम अभी लें।'
    };
  }

  if (slotType === 'morning') {
    return {
      title: 'Good morning, ' + callName,
      body: 'It is ' + timeStr + '. Start your screen day with relaxed, comfortable eye muscles — ready for a quick 20-second check?'
    };
  }
  if (slotType === 'evening') {
    return {
      title: 'Ease screen strain, ' + callName,
      body: 'It is ' + timeStr + '. Unwind evening eye fatigue with a calm 2-minute visual reset so your eyes rest deeply tonight.'
    };
  }
  return {
    title: 'Calm eye break, ' + callName,
    body: 'It is ' + timeStr + '. Long screen focus lowers your blink rate — take two quiet minutes to refresh your vision.'
  };
}

/* --------------------------------------------------------------------------
   8. PERIODIC BACKGROUND SYNC & FUTURE PUSH HOOK
   -------------------------------------------------------------------------- */
self.addEventListener('periodicsync', function (event) {
  if (event.tag !== 'opticreset-eye-reminder') return;

  event.waitUntil(
    Promise.all([
      cachedConfig ? Promise.resolve(cachedConfig) : idbGet(IDB_KEY_CFG),
      idbGet(IDB_KEY_LAST_SENT)
    ]).then(function (results) {
      var cfg = results[0];
      var lastSent = Number(results[1]) || 0;
      if (!cfg || !cfg.enabled) return;

      var now = new Date();
      var nowMs = now.getTime();
      var nowMins = now.getHours() * 60 + now.getMinutes();

      /* Respect quiet hours (10:30 PM - 8:30 AM) */
      if (nowMins >= QUIET_START_MINS || nowMins < QUIET_END_MINS) return;

      /* Respect 2-ignore pause cooldown */
      if (cfg.pausedUntil && nowMs < Number(cfg.pausedUntil)) return;

      /* Enforce minimum 3-hour spacing */
      if (lastSent && (nowMs - lastSent) < MIN_GAP_MS) return;

      /* Match one of user's learned/anchored reminder slots */
      var slots = Array.isArray(cfg.slots) ? cfg.slots : [];
      var matched = null;
      for (var i = 0; i < slots.length; i++) {
        var sm = (Number(slots[i].hour) || 0) * 60 + (Number(slots[i].minute) || 0);
        if (Math.abs(nowMins - sm) <= PERIODIC_WINDOW_MINS) {
          matched = slots[i];
          break;
        }
      }
      if (!matched) return;

      var msg = buildBackgroundMessage(cfg, now, matched.slotType);
      return self.registration.showNotification(msg.title, {
        body: msg.body,
        icon: 'assets/icon.svg',
        badge: 'assets/icon.svg',
        tag: 'opticreset-periodic-' + matched.hour,
        renotify: true,
        data: { url: './?source=notification' }
      }).then(function () {
        return idbSet(IDB_KEY_LAST_SENT, nowMs);
      });
    })
  );
});

self.addEventListener('push', function (event) {
  if (!event.data) return;
  var payload = null;
  try {
    payload = event.data.json();
  } catch (e) {
    payload = { title: 'OpticReset', body: event.data.text() };
  }
  if (!payload || !payload.body) return;

  event.waitUntil(
    self.registration.showNotification(payload.title || 'OpticReset', {
      body: payload.body,
      icon: 'assets/icon.svg',
      badge: 'assets/icon.svg',
      tag: 'opticreset-push',
      data: { url: './?source=notification' }
    })
  );
});
