/* ==========================================================================
   OpticReset — Part 7B: History Dashboard, 7-Day Trend Charts & Pulse Snapshot
   File: js/history-ui.js
   Exposes: window.OpticHistoryUI
   • Updates Home Relief Pulse (Streak, Today's Reliefs, Last Freshness + Mini Chart)
   • Renders full History Tab (Top 3 KPIs, 7-Day HiDPI Canvas Trend Graph, Filterable Log)
   • Highlights Before vs After Relief improvements & previous-check deltas
   • 100% Pure English / Pure Hindi localized + XSS-safe DOM rendering
   ========================================================================== */
(function (global) {
  'use strict';

  var activeFilter = 'all';
  var initialized = false;
  var resizeTimer = null;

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

  /* ------------------------------------------------------------------------
     1. HIDPI 7-DAY FRESHNESS TREND CHART (HOME MINI & HISTORY FULL)
     ------------------------------------------------------------------------ */
  function setupHiDPICanvas(canvas, fallbackW, fallbackH) {
    if (!canvas || !canvas.getContext) return null;
    var parent = canvas.parentElement;
    var rectW = parent ? Math.round(parent.getBoundingClientRect().width - 16) : 0;
    var cssW = rectW >= 180 ? rectW : fallbackW;
    var cssH = fallbackH;
    var dpr = Math.min(2, global.devicePixelRatio || 1);

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = '100%';
    canvas.style.height = cssH + 'px';

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: cssW, h: cssH };
  }

  function getScoreColor(score) {
    if (score >= 72) return '#2DD4BF';
    if (score >= 55) return '#F59E0B';
    return '#F87171';
  }

  function drawSevenDayChart(canvasId, isMini) {
    var canvas = $(canvasId);
    if (!canvas || !global.OpticStorage) return;

    var logicalH = isMini ? 116 : 198;
    var setup = setupHiDPICanvas(canvas, isMini ? 560 : 620, logicalH);
    if (!setup) return;

    var ctx = setup.ctx;
    var w = setup.w;
    var h = setup.h;
    var lang = getLang();
    var fontStack = lang === 'hi'
      ? '"Noto Sans Devanagari", "Inter", sans-serif'
      : '"Inter", -apple-system, sans-serif';

    ctx.clearRect(0, 0, w, h);

    var trend = global.OpticStorage.getSevenDayTrend();
    var padLeft = isMini ? 16 : 36;
    var padRight = 18;
    var padTop = isMini ? 22 : 24;
    var padBottom = isMini ? 26 : 32;
    var plotW = Math.max(80, w - padLeft - padRight);
    var plotH = Math.max(48, h - padTop - padBottom);

    /* Horizontal reference gridlines (0%, 50%, 100% or 25/50/75/100%) */
    var gridLines = isMini ? [0, 50, 100] : [0, 25, 50, 75, 100];
    ctx.save();
    for (var g = 0; g < gridLines.length; g++) {
      var val = gridLines[g];
      var gy = padTop + plotH * (1 - val / 100);
      ctx.beginPath();
      ctx.moveTo(padLeft, gy);
      ctx.lineTo(w - padRight, gy);
      ctx.strokeStyle = val === 0 ? 'rgba(148, 163, 184, 0.20)' : 'rgba(148, 163, 184, 0.09)';
      ctx.lineWidth = 1;
      if (val > 0 && val < 100) ctx.setLineDash([4, 5]);
      else ctx.setLineDash([]);
      ctx.stroke();

      if (!isMini) {
        ctx.fillStyle = '#64748B';
        ctx.font = '500 10.5px ' + fontStack;
        ctx.textAlign = 'right';
        ctx.fillText(val + '%', padLeft - 7, gy + 3.5);
      }
    }
    ctx.setLineDash([]);

    /* Map 7 days onto X axis */
    var stepX = trend.length > 1 ? plotW / (trend.length - 1) : 0;
    var validPoints = [];

    for (var i = 0; i < trend.length; i++) {
      var item = trend[i];
      var x = padLeft + i * stepX;

      /* Day label at bottom */
      ctx.textAlign = 'center';
      ctx.fillStyle = i === trend.length - 1 ? '#E2E8F0' : '#64748B';
      ctx.font = (i === trend.length - 1 ? '600 ' : '500 ') + (isMini ? '10.5px ' : '11.5px ') + fontStack;
      ctx.fillText(lang === 'hi' ? item.labelHi : item.labelEn, x, h - (isMini ? 7 : 10));

      /* Subtle small emerald dot along bottom baseline if relief was completed that day */
      if (item.reliefs > 0) {
        ctx.beginPath();
        ctx.arc(x, padTop + plotH - 3, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.fill();
      }

      if (item.avgScore !== null) {
        var y = padTop + plotH * (1 - Math.max(0, Math.min(100, item.avgScore)) / 100);
        validPoints.push({ x: x, y: y, score: item.avgScore });
      }
    }

    /* Empty state message inside chart if user has no checks yet */
    if (!validPoints.length) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748B';
      ctx.font = '500 ' + (isMini ? '11.5px ' : '12.5px ') + fontStack;
      ctx.fillText(t('hist_chart_empty'), padLeft + plotW / 2, padTop + plotH / 2 + 4);
      ctx.restore();
      return;
    }

    /* Soft emerald area gradient under trend line */
    if (validPoints.length >= 2) {
      var areaGrad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
      areaGrad.addColorStop(0, 'rgba(45, 212, 191, 0.24)');
      areaGrad.addColorStop(1, 'rgba(45, 212, 191, 0.0)');

      ctx.beginPath();
      ctx.moveTo(validPoints[0].x, padTop + plotH);
      for (var p = 0; p < validPoints.length; p++) {
        if (p === 0) {
          ctx.lineTo(validPoints[p].x, validPoints[p].y);
        } else {
          var prev = validPoints[p - 1];
          var curr = validPoints[p];
          var midX = (prev.x + curr.x) / 2;
          ctx.bezierCurveTo(midX, prev.y, midX, curr.y, curr.x, curr.y);
        }
      }
      ctx.lineTo(validPoints[validPoints.length - 1].x, padTop + plotH);
      ctx.closePath();
      ctx.fillStyle = areaGrad;
      ctx.fill();

      /* Smooth trend stroke */
      ctx.beginPath();
      for (var k = 0; k < validPoints.length; k++) {
        if (k === 0) {
          ctx.moveTo(validPoints[k].x, validPoints[k].y);
        } else {
          var pr = validPoints[k - 1];
          var cu = validPoints[k];
          var mx = (pr.x + cu.x) / 2;
          ctx.bezierCurveTo(mx, pr.y, mx, cu.y, cu.x, cu.y);
        }
      }
      ctx.strokeStyle = '#2DD4BF';
      ctx.lineWidth = isMini ? 2.2 : 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    /* Data nodes + crisp value labels */
    for (var n = 0; n < validPoints.length; n++) {
      var pt = validPoints[n];
      var nodeCol = getScoreColor(pt.score);

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isMini ? 4.2 : 5.2, 0, Math.PI * 2);
      ctx.fillStyle = '#0B0F14';
      ctx.fill();
      ctx.strokeStyle = nodeCol;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      /* Score label above node */
      ctx.textAlign = 'center';
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 ' + (isMini ? '10px ' : '11px ') + fontStack;
      var labelY = Math.max(12, pt.y - 10);
      ctx.fillText(pt.score + '%', pt.x, labelY);
    }

    ctx.restore();
  }

  /* ------------------------------------------------------------------------
     2. HOME SCREEN RELIEF PULSE SNAPSHOT
     ------------------------------------------------------------------------ */
  function renderHomeSnapshot() {
    if (!global.OpticStorage) return;
    var stats = global.OpticStorage.getStats();

    var streakEl = $('home-streak-val');
    var todayEl = $('home-today-reliefs');
    var lastEl = $('home-last-score');

    if (streakEl) streakEl.textContent = t('streak_unit_short', { n: stats.currentStreak });
    if (todayEl) todayEl.textContent = String(stats.todayReliefs);
    if (lastEl) lastEl.textContent = stats.lastScore !== null ? (stats.lastScore + '%') : '--';

    drawSevenDayChart('home-mini-chart', true);
  }

  /* ------------------------------------------------------------------------
     3. HISTORY TAB LIST ITEM BUILDER (XSS-SAFE DOM CREATION)
     ------------------------------------------------------------------------ */
  function createSvgIcon(type) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = global.document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    if (type === 'test') {
      var p1 = global.document.createElementNS(ns, 'path');
      p1.setAttribute('d', 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z');
      var c1 = global.document.createElementNS(ns, 'circle');
      c1.setAttribute('cx', '12');
      c1.setAttribute('cy', '12');
      c1.setAttribute('r', '3');
      svg.appendChild(p1);
      svg.appendChild(c1);
    } else {
      var poly = global.document.createElementNS(ns, 'polyline');
      poly.setAttribute('points', '20 6 9 17 4 12');
      svg.appendChild(poly);
    }
    return svg;
  }

  function buildHistoryRow(entry) {
    var lang = getLang();
    var row = global.document.createElement('article');
    row.className = 'history-item';

    var left = global.document.createElement('div');
    left.className = 'history-item-left';

    var iconWrap = global.document.createElement('div');
    iconWrap.className = 'history-item-icon' + (entry.type === 'test' ? ' is-test' : '');
    iconWrap.appendChild(createSvgIcon(entry.type));

    var main = global.document.createElement('div');
    main.className = 'history-item-main';

    var titleRow = global.document.createElement('div');
    titleRow.className = 'history-item-title';

    var titleSpan = global.document.createElement('span');
    var metaRow = global.document.createElement('div');
    metaRow.className = 'history-item-meta';

    var right = global.document.createElement('div');
    right.className = 'history-item-right';

    var dateText = global.OpticI18n
      ? global.OpticI18n.formatDateTime(entry.timestamp, lang)
      : new Date(entry.timestamp).toLocaleString();

    if (entry.type === 'test') {
      titleSpan.textContent = t('hist_type_test');
      titleRow.appendChild(titleSpan);

      /* Post-Relief Before vs After Tag */
      if (entry.afterRelief) {
        var chip = global.document.createElement('span');
        chip.className = 'history-ba-chip';
        if (entry.postReliefDelta !== null && entry.postReliefDelta !== undefined) {
          var sign = entry.postReliefDelta > 0 ? '+' : '';
          chip.textContent = t('hist_ba_tag', { sign: sign, delta: entry.postReliefDelta });
        } else {
          chip.textContent = t('ba_tag');
        }
        titleRow.appendChild(chip);
      }

      var metaParts = [dateText];
      if (entry.level) metaParts.push(t('hist_level_short', { level: entry.level }));
      if (entry.accuracy !== null && entry.accuracy !== undefined) metaParts.push(entry.accuracy + '%');
      metaRow.textContent = metaParts.join(' • ');

      var scoreEl = global.document.createElement('strong');
      scoreEl.className = 'history-item-score';
      var sVal = Math.round(Number(entry.score) || 0);
      if (sVal < 55) scoreEl.classList.add('is-low');
      else if (sVal < 72) scoreEl.classList.add('is-mid');
      scoreEl.textContent = sVal + '%';
      right.appendChild(scoreEl);

      if (entry.delta !== null && entry.delta !== undefined) {
        var deltaEl = global.document.createElement('span');
        deltaEl.className = 'history-item-delta';
        if (entry.delta > 0) {
          deltaEl.classList.add('is-up');
          deltaEl.textContent = '+' + entry.delta + '%';
        } else if (entry.delta < 0) {
          deltaEl.classList.add('is-down');
          deltaEl.textContent = entry.delta + '%';
        } else {
          deltaEl.textContent = '0%';
        }
        right.appendChild(deltaEl);
      }
    } else {
      var modeName = global.OpticI18n ? global.OpticI18n.getModeLabel(entry.mode, lang) : entry.mode;
      titleSpan.textContent = t('hist_type_relief') + ' • ' + modeName;
      titleRow.appendChild(titleSpan);

      var durLabel = lang === 'hi' ? '2 मिनट' : '2 min';
      metaRow.textContent = dateText + ' • ' + durLabel;

      var doneEl = global.document.createElement('strong');
      doneEl.className = 'history-item-score';
      doneEl.textContent = t('hist_completed');
      right.appendChild(doneEl);
    }

    main.appendChild(titleRow);
    main.appendChild(metaRow);
    left.appendChild(iconWrap);
    left.appendChild(main);
    row.appendChild(left);
    row.appendChild(right);
    return row;
  }

  /* ------------------------------------------------------------------------
     4. FULL HISTORY TAB RENDERER & FILTER SYNC
     ------------------------------------------------------------------------ */
  function renderHistoryView() {
    if (!global.OpticStorage) return;

    var stats = global.OpticStorage.getStats();
    var totEl = $('hist-total-reliefs');
    var avgEl = $('hist-avg-freshness');
    var strEl = $('hist-current-streak');

    if (totEl) totEl.textContent = String(stats.totalReliefs);
    if (avgEl) avgEl.textContent = stats.avgFreshness !== null ? (stats.avgFreshness + '%') : '--';
    if (strEl) strEl.textContent = t('streak_unit_short', { n: stats.currentStreak });

    drawSevenDayChart('history-trend-canvas', false);

    var listEl = $('history-list');
    var emptyEl = $('history-empty');
    if (!listEl) return;

    var entries = global.OpticStorage.getHistory(activeFilter, 120);
    listEl.innerHTML = '';

    if (!entries.length) {
      if (emptyEl) emptyEl.hidden = false;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    var frag = global.document.createDocumentFragment();
    for (var i = 0; i < entries.length; i++) {
      frag.appendChild(buildHistoryRow(entries[i]));
    }
    listEl.appendChild(frag);
  }

  function setFilter(filter) {
    activeFilter = (filter === 'test' || filter === 'relief') ? filter : 'all';
    if (global.document) {
      var btns = global.document.querySelectorAll('[data-hist-filter]');
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        var isMatch = b.getAttribute('data-hist-filter') === activeFilter;
        b.classList.toggle('is-active', isMatch);
        b.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      }
    }
    renderHistoryView();
  }

  function renderAll() {
    renderHomeSnapshot();
    var histView = $('view-history');
    if (histView && !histView.hidden) {
      renderHistoryView();
    }
  }

  /* ------------------------------------------------------------------------
     5. INITIALIZATION
     ------------------------------------------------------------------------ */
  function init() {
    if (initialized) return;
    initialized = true;

    if (global.document) {
      var filterBtns = global.document.querySelectorAll('[data-hist-filter]');
      for (var i = 0; i < filterBtns.length; i++) {
        filterBtns[i].addEventListener('click', function () {
          setFilter(this.getAttribute('data-hist-filter'));
        });
      }
    }

    global.addEventListener('resize', function () {
      if (resizeTimer) global.clearTimeout(resizeTimer);
      resizeTimer = global.setTimeout(renderAll, 140);
    });

    if (global.OpticStorage && typeof global.OpticStorage.subscribe === 'function') {
      global.OpticStorage.subscribe(function (changeType) {
        if (changeType === 'history' || changeType === 'import' || changeType === 'reset') {
          renderAll();
        }
      });
    }
  }

  global.OpticHistoryUI = {
    init: init,
    renderHomeSnapshot: renderHomeSnapshot,
    renderHistoryView: renderHistoryView,
    renderAll: renderAll,
    setFilter: setFilter
  };
})(window);
