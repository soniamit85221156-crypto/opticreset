/* ==========================================================================
   OpticReset — Part 4A (v2.0 Audited): Strict Online-Only Ping & Lock Engine
   File: js/network.js
   Exposes: window.OpticNetwork
   • Real network reachability probes (never trusts navigator.onLine alone)
   • Race-free sequence tracking + in-flight promise deduplication
   • Auto-checks on boot, visibility return, window focus, heartbeat & pre-session
   • Instant audio/session shutdown & clean blocker restoration on disconnect
   ========================================================================== */
(function (global) {
  'use strict';

  var PING_TIMEOUT_MS = 4000;
  var HEARTBEAT_MS = 18000;
  var MIN_FOCUS_RECHECK_GAP_MS = 4500;

  var isOnlineState = true;
  var blockerSuppressed = false;
  var heartbeatTimer = null;
  var checkSeq = 0;
  var inFlightPromise = null;
  var lastCheckAt = 0;
  var listeners = [];
  var disconnectHooks = [];
  var initialized = false;

  /* ------------------------------------------------------------------------
     1. ENVIRONMENT-AWARE REAL NETWORK REACHABILITY PROBE
     ------------------------------------------------------------------------ */
  function isLocalOrFileHost() {
    try {
      var loc = global.location;
      if (!loc) return true;
      if (loc.protocol === 'file:') return true;
      var host = String(loc.hostname || '').toLowerCase();
      return (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '[::1]' ||
        host === '' ||
        host.indexOf('192.168.') === 0 ||
        host.indexOf('10.') === 0
      );
    } catch (e) {
      return true;
    }
  }

  function timedFetch(url, fetchOpts, timeoutMs) {
    if (typeof global.fetch !== 'function') {
      return Promise.resolve(global.navigator ? global.navigator.onLine !== false : true);
    }

    var controller = typeof global.AbortController === 'function' ? new global.AbortController() : null;
    var timer = null;
    var opts = Object.assign({ method: 'GET', cache: 'no-store' }, fetchOpts || {});
    if (controller) opts.signal = controller.signal;

    var req = global.fetch(url, opts).then(function (res) {
      /* Opaque no-cors responses have status 0 & type 'opaque' — proves real network */
      if (!res) return false;
      if (res.type === 'opaque') return true;
      return res.status >= 200 && res.status < 500;
    }).catch(function () {
      return false;
    });

    var timeout = new Promise(function (resolve) {
      timer = global.setTimeout(function () {
        if (controller) {
          try { controller.abort(); } catch (e) { /* ignore */ }
        }
        resolve(false);
      }, timeoutMs);
    });

    return Promise.race([req, timeout]).then(function (ok) {
      if (timer) global.clearTimeout(timer);
      return Boolean(ok);
    });
  }

  function probePublicEndpoints(timeoutMs) {
    var bust = Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    var half = Math.max(1800, Math.floor(timeoutMs * 0.65));

    /* Primary lightweight 204 endpoint -> Secondary Cloudflare trace fallback */
    return timedFetch('https://clients3.google.com/generate_204?t=' + bust, { mode: 'no-cors' }, half)
      .then(function (ok) {
        if (ok) return true;
        return timedFetch('https://www.cloudflare.com/cdn-cgi/trace?t=' + bust, { mode: 'no-cors' }, half);
      });
  }

  function pingOnce(timeoutMs) {
    var ms = timeoutMs || PING_TIMEOUT_MS;

    /* Fast-fail when OS explicitly reports airplane mode / data off */
    if (typeof global.navigator !== 'undefined' && global.navigator.onLine === false) {
      return Promise.resolve(false);
    }

    var bust = Date.now() + '_' + Math.random().toString(36).slice(2, 6);

    /* On localhost or file://, same-origin cannot prove internet -> probe public directly */
    if (isLocalOrFileHost()) {
      return probePublicEndpoints(ms);
    }

    /* On live HTTPS hosting (GitHub Pages / Vercel), same-origin no-store ping proves live server reachability */
    return timedFetch('manifest.json?_ping=' + bust, { mode: 'same-origin' }, Math.max(1800, Math.floor(ms * 0.65)))
      .then(function (ok) {
        if (ok) return true;
        return probePublicEndpoints(ms);
      });
  }

  /* ------------------------------------------------------------------------
     2. UI SYNCHRONIZATION & STRICT BLOCKER LOCK
     ------------------------------------------------------------------------ */
  function isSplashVisible() {
    var splash = global.document && global.document.getElementById('screen-splash');
    return Boolean(splash && !splash.hidden && !splash.classList.contains('is-exiting'));
  }

  function syncIndicator(online) {
    var dot = global.document && global.document.getElementById('network-indicator');
    if (!dot) return;
    dot.classList.toggle('is-online', online);
    dot.classList.toggle('is-offline', !online);
    var lang = global.OpticI18n ? global.OpticI18n.getLang() : 'en';
    var titleText = online
      ? (lang === 'hi' ? 'ऑनलाइन' : 'Online')
      : (lang === 'hi' ? 'ऑफ़लाइन' : 'Offline');
    dot.setAttribute('title', titleText);
  }

  function resetOfflineCopy() {
    var msg = global.document && global.document.getElementById('offline-status-msg');
    var btn = global.document && global.document.getElementById('offline-retry-btn');
    var i18n = global.OpticI18n;
    if (msg && i18n) msg.textContent = i18n.t('offline_desc');
    if (btn && i18n) {
      btn.disabled = false;
      btn.textContent = i18n.t('offline_retry');
    }
  }

  function updateUI(online, forceShowBlocker) {
    syncIndicator(online);

    var blocker = global.document && global.document.getElementById('screen-offline');
    if (blocker) {
      var shouldShowBlocker = !online && (Boolean(forceShowBlocker) || (!blockerSuppressed && !isSplashVisible()));
      var wasHidden = blocker.hidden;
      blocker.hidden = !shouldShowBlocker;

      if (shouldShowBlocker && wasHidden) {
        resetOfflineCopy();
        var retryBtn = global.document.getElementById('offline-retry-btn');
        if (retryBtn) {
          try { retryBtn.focus(); } catch (e) { /* ignore */ }
        }
      } else if (online) {
        resetOfflineCopy();
      }
    }

    if (global.document && global.document.body) {
      global.document.body.classList.toggle('is-offline-locked', !online);
    }
  }

  function setBlockerSuppressed(suppressed) {
    blockerSuppressed = Boolean(suppressed);
    updateUI(isOnlineState, false);
  }

  function runDisconnectShutdown() {
    /* Stop voice, countdowns & chimes immediately */
    if (global.OpticAudio && typeof global.OpticAudio.stopAll === 'function') {
      try { global.OpticAudio.stopAll(); } catch (e) { /* ignore */ }
    }
    /* Notify any active exercise / test modules to abort cleanly */
    for (var i = 0; i < disconnectHooks.length; i++) {
      try { disconnectHooks[i](); } catch (e) { /* ignore */ }
    }
  }

  function emit(online, changed) {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](online, changed);
      } catch (e) {
        /* isolate listener failures */
      }
    }
  }

  /* ------------------------------------------------------------------------
     3. RACE-FREE CONNECTION CHECKING API
     ------------------------------------------------------------------------ */
  function checkNow(options) {
    var opts = options || {};
    var force = Boolean(opts.force);
    var silent = Boolean(opts.silent);

    if (inFlightPromise && !force) {
      return inFlightPromise;
    }

    checkSeq += 1;
    var mySeq = checkSeq;

    var p = pingOnce(opts.timeoutMs).then(function (online) {
      /* Ignore outdated responses if a newer forced check superseded this one */
      if (mySeq !== checkSeq) {
        return isOnlineState;
      }

      lastCheckAt = Date.now();
      var changed = online !== isOnlineState;
      isOnlineState = online;

      if (!online) {
        runDisconnectShutdown();
      }

      if (!silent || changed || !online) {
        updateUI(online, false);
      }

      if (changed) {
        emit(online, true);
      }
      return online;
    }).then(function (res) {
      if (mySeq === checkSeq) inFlightPromise = null;
      return res;
    });

    inFlightPromise = p;
    return p;
  }

  function requireOnline() {
    return checkNow({ force: true, silent: false }).then(function (online) {
      if (!online) {
        blockerSuppressed = false;
        updateUI(false, true);
        return false;
      }
      return true;
    });
  }

  function showBlockerNow() {
    blockerSuppressed = false;
    isOnlineState = false;
    runDisconnectShutdown();
    updateUI(false, true);
  }

  /* ------------------------------------------------------------------------
     4. SUBSCRIPTIONS, RETRY HANDLER & LIVE HEARTBEAT
     ------------------------------------------------------------------------ */
  function subscribe(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    return function unsubscribe() {
      var idx = listeners.indexOf(fn);
      if (idx !== -1) listeners.splice(idx, 1);
    };
  }

  function onDisconnect(fn) {
    if (typeof fn !== 'function') return function () {};
    disconnectHooks.push(fn);
    return function unregister() {
      var idx = disconnectHooks.indexOf(fn);
      if (idx !== -1) disconnectHooks.splice(idx, 1);
    };
  }

  function handleRetryClick() {
    var btn = global.document && global.document.getElementById('offline-retry-btn');
    var msg = global.document && global.document.getElementById('offline-status-msg');
    var i18n = global.OpticI18n;

    if (btn) {
      btn.disabled = true;
      btn.textContent = i18n ? i18n.t('offline_checking') : 'Checking connection...';
    }

    blockerSuppressed = false;
    checkNow({ force: true, silent: false }).then(function (online) {
      if (btn) {
        btn.disabled = false;
        btn.textContent = i18n ? i18n.t('offline_retry') : 'Check Connection & Retry';
      }
      if (!online && msg && i18n) {
        msg.textContent = i18n.t('toast_offline_still');
      } else if (online) {
        resetOfflineCopy();
      }
    });
  }

  function startHeartbeat() {
    if (heartbeatTimer) return;
    heartbeatTimer = global.setInterval(function () {
      if (global.document && global.document.hidden) return;
      checkNow({ silent: true });
    }, HEARTBEAT_MS);
  }

  function stopHeartbeat() {
    if (heartbeatTimer) {
      global.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;

    var retryBtn = global.document && global.document.getElementById('offline-retry-btn');
    if (retryBtn) {
      retryBtn.addEventListener('click', handleRetryClick);
    }

    global.addEventListener('online', function () {
      checkNow({ force: true, silent: false });
    });

    global.addEventListener('offline', function () {
      checkSeq += 1;
      inFlightPromise = null;
      var changed = isOnlineState !== false;
      isOnlineState = false;
      runDisconnectShutdown();
      updateUI(false, false);
      if (changed) emit(false, true);
    });

    /* Catch mobile data toggles made while user switched apps or pulled quick settings */
    if (global.document) {
      global.document.addEventListener('visibilitychange', function () {
        if (!global.document.hidden && (Date.now() - lastCheckAt) >= MIN_FOCUS_RECHECK_GAP_MS) {
          checkNow({ silent: true });
        }
      });
    }

    global.addEventListener('focus', function () {
      if ((Date.now() - lastCheckAt) >= MIN_FOCUS_RECHECK_GAP_MS) {
        checkNow({ silent: true });
      }
    });

    syncIndicator(isOnlineState);
    startHeartbeat();
  }

  global.OpticNetwork = {
    init: init,
    checkNow: checkNow,
    requireOnline: requireOnline,
    showBlockerNow: showBlockerNow,
    setBlockerSuppressed: setBlockerSuppressed,
    syncIndicator: function () { syncIndicator(isOnlineState); },
    isOnline: function () { return isOnlineState; },
    getLastCheckAt: function () { return lastCheckAt; },
    subscribe: subscribe,
    onDisconnect: onDisconnect,
    stopHeartbeat: stopHeartbeat
  };
})(window);
