/* ==========================================================================
 *  panel-dashboard.js — «مرکز فرماندهی» · داشبوردِ نسلِ جدید برای چهار نقش
 *  (مؤسس · مدیر · معلم · ولی)
 *
 *  ایده: داشبورد فقط یک «گزارشِ مالی» نیست؛ نمای زنده‌ی همه‌ی بخش‌هاست:
 *  مالی، حضور و غیاب، گزارش روزانه، رشد و مهارت، حادثه و سلامت، تحویل امن،
 *  رضایت‌نامه، ثبت‌نام، قرارداد، پیام‌ها … — هر نقش فقط چیزهایی را می‌بیند که
 *  به آن‌ها دسترسی دارد. همه‌ی داده‌ها از APIهای واقعیِ موجود می‌آیند.
 *
 *  این فایل ROUTES.dashboard را (بعد از panel-overview.js) جایگزین می‌کند.
 *  هسته‌ی نمودارها در window.HanaDash برای panel-dashboard-roles.js هم در دسترس است.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel;
  if (!H) return;

  window.HANA_EXTRA_ICONS = Object.assign(window.HANA_EXTRA_ICONS || {}, {
    bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    cake: '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20"/><path d="M7 8v3M12 8v3M17 8v3"/>',
    activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    trendUp: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
    trendDown: '<polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/>',
    clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    arrowL: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    chevL: '<polyline points="15 18 9 12 15 6"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
    pie: '<path d="M21.2 15.9A10 10 0 1 1 8 2.8"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.5 13.5 17 22l-5-3-5 3 1.5-8.5"/>',
    check: '<polyline points="20 6 9 17 4 12"/>'
  });

  var STATE = H.STATE, api = H.api, esc = H.escapeHtml, fa = H.fa, icon = H.icon, money = H.money,
      initials = H.initials, ROUTES = H.ROUTES, toast = H.toast;

  /* ======================================================================
   *  ابزارهای عمومی
   * ====================================================================== */
  function n(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function pct(a, b) { return b > 0 ? Math.round((a / b) * 100) : 0; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function dec(s) { return String(s).replace(/\./g, '٫'); }
  /** مبلغِ کوتاه: «۱۲٫۵ میلیون» */
  function short(v) {
    v = n(v); var a = Math.abs(v), s = v < 0 ? '−' : '';
    function f(x) { return fa(dec((Math.round(x * 10) / 10).toString())); }
    if (a >= 1e9) return s + f(a / 1e9) + ' میلیارد';
    if (a >= 1e6) return s + f(a / 1e6) + ' میلیون';
    if (a >= 1e3) return s + f(a / 1e3) + ' هزار';
    return s + fa(Math.round(a));
  }
  function todayIso() {
    if (window.HanaJ && window.HanaJ.todayIso) return window.HanaJ.todayIso();
    var d = new Date(), p = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function isoMinus(days) {
    var d = new Date(); d.setDate(d.getDate() - days);
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function dateFa() {
    try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()); } catch (e) { return ''; }
  }
  function timeFa() {
    try { return new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()); } catch (e) { return ''; }
  }
  function greet() {
    var h = new Date().getHours();
    return h < 5 ? 'شب‌بخیر' : h < 12 ? 'صبح‌بخیر' : h < 17 ? 'ظهرتان بخیر' : h < 21 ? 'عصرتان بخیر' : 'شب‌بخیر';
  }
  function firstName() { return esc((STATE.session.fullName || '').split(' ')[0] || ''); }
  function safe(p) { return Promise.resolve(p).catch(function () { return { success: false }; }); }
  function col(c) { return c && c.charAt(0) === '#' ? c : 'var(--p-' + c + ')'; }
  var uid = 0; function nid(p) { return (p || 'dx') + (++uid); }

  /* کشِ کوتاه‌مدت: جابه‌جایی بینِ تب‌ها بدونِ بارگذاریِ دوباره */
  var CACHE = {};
  function pull(key, fn, ttl) {
    var k = (STATE.session ? STATE.session.userId : '') + '|' + key, c = CACHE[k];
    if (c && Date.now() - c.t < (ttl || 40000)) return Promise.resolve(c.v);
    return safe(fn()).then(function (v) { if (v && v.success !== false) CACHE[k] = { t: Date.now(), v: v }; return v; });
  }
  function dropCache() { CACHE = {}; }

  /* ======================================================================
   *  نمودارهای SVG (بدونِ کتابخانه)
   * ====================================================================== */
  /** مسیرِ نرم از نقاط (Catmull-Rom → Bezier) */
  function smooth(pts) {
    if (pts.length < 2) return pts.length ? 'M' + pts[0][0] + ' ' + pts[0][1] : '';
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      var c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      var c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ' C' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ',' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ',' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d;
  }

  /** نمودارِ ناحیه‌ای/خطی. series: [{name,color,values[],fill}]، values می‌تواند null داشته باشد */
  function areaChart(o) {
    var W = 640, Ht = o.h || 220, pl = 10, pr = 10, pt = 16, pb = 28, labels = o.labels || [], N = labels.length;
    var max = o.max != null ? o.max : 0, min = o.min != null ? o.min : 0;
    if (o.max == null) o.series.forEach(function (s) { s.values.forEach(function (v) { if (v != null && v > max) max = v; }); });
    if (!max) max = 1; max = max * (o.max == null ? 1.12 : 1);
    var iw = W - pl - pr, ih = Ht - pt - pb;
    function X(i) { return pl + (N > 1 ? (i / (N - 1)) * iw : iw / 2); }
    function Y(v) { return pt + ih - ((v - min) / (max - min)) * ih; }
    var out = '<svg class="dx-svg" viewBox="0 0 ' + W + ' ' + Ht + '" role="img" aria-label="' + esc(o.label || 'نمودار') + '" preserveAspectRatio="xMidYMid meet">';
    out += '<defs>';
    var ids = o.series.map(function (s, i) {
      var id = nid('ag'); out += '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" style="stop-color:' + col(s.color) + ';stop-opacity:.34"/><stop offset="100%" style="stop-color:' + col(s.color) + ';stop-opacity:0"/></linearGradient>'; return id;
    });
    out += '</defs>';
    for (var g = 0; g <= 4; g++) {
      var gy = pt + (ih * g) / 4, gv = max - ((max - min) * g) / 4;
      out += '<line class="dx-grid-l" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '"/>';
      if (o.yFmt && g < 4) out += '<text class="dx-axis" x="' + (W - pr) + '" y="' + (gy - 4).toFixed(1) + '" text-anchor="end">' + esc(o.yFmt(gv)) + '</text>';
    }
    var every = N > 9 ? Math.ceil(N / 7) : 1;
    labels.forEach(function (lb, i) { if (i % every === 0 || i === N - 1) out += '<text class="dx-axis" x="' + X(i).toFixed(1) + '" y="' + (Ht - 8) + '" text-anchor="middle">' + esc(lb) + '</text>'; });
    o.series.forEach(function (s, si) {
      var segs = [], cur = [];
      s.values.forEach(function (v, i) { if (v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([X(i), Y(v)]); });
      if (cur.length) segs.push(cur);
      segs.forEach(function (pts) {
        var d = smooth(pts);
        if (s.fill !== false && pts.length > 1) out += '<path class="dx-area" d="' + d + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (pt + ih) + ' L' + pts[0][0].toFixed(1) + ' ' + (pt + ih) + ' Z" style="fill:url(#' + ids[si] + ')"/>';
        out += '<path class="dx-line" pathLength="1" d="' + d + '" style="stroke:' + col(s.color) + '"/>';
      });
      s.values.forEach(function (v, i) { if (v != null) out += '<circle class="dx-dot" cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="3.2" style="stroke:' + col(s.color) + '"/>'; });
    });
    var cw = N > 1 ? iw / (N - 1) : iw;
    labels.forEach(function (lb, i) {
      var tip = '<b>' + esc(lb) + '</b>' + o.series.map(function (s) { var v = s.values[i]; return '<span><i style="background:' + col(s.color) + '"></i>' + esc(s.name) + ': ' + (v == null ? '—' : esc((o.tipFmt || fa)(v))) + '</span>'; }).join('');
      out += '<rect class="dx-hit" x="' + (X(i) - cw / 2).toFixed(1) + '" y="0" width="' + cw.toFixed(1) + '" height="' + Ht + '" data-tip="' + esc(tip) + '"/>';
    });
    return out + '</svg>';
  }

  /** ستونیِ گروهی + خطِ اختیاری. groups: [{name,color,values}] */
  function barsChart(o) {
    var W = 640, Ht = o.h || 230, pl = 8, pr = 8, pt = 18, pb = 28, labels = o.labels, N = labels.length;
    var max = 1; o.groups.forEach(function (g) { g.values.forEach(function (v) { if (n(v) > max) max = n(v); }); });
    var lineMax = 0, lineMin = 0; if (o.line) o.line.values.forEach(function (v) { lineMax = Math.max(lineMax, n(v)); lineMin = Math.min(lineMin, n(v)); });
    max = Math.max(max, lineMax) * 1.14;
    var iw = W - pl - pr, ih = Ht - pt - pb, slot = iw / N, gw = Math.min(slot * 0.74, 78), bw = gw / o.groups.length - 3;
    function Y(v) { return pt + ih - (clamp(n(v), lineMin, max) - lineMin) / (max - lineMin) * ih; }
    var out = '<svg class="dx-svg" viewBox="0 0 ' + W + ' ' + Ht + '" role="img" aria-label="' + esc(o.label || 'نمودار') + '">';
    for (var g = 0; g <= 4; g++) {
      var gy = pt + (ih * g) / 4;
      out += '<line class="dx-grid-l" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '"/>';
      if (o.yFmt && g < 4) out += '<text class="dx-axis" x="' + (W - pr) + '" y="' + (gy - 4).toFixed(1) + '" text-anchor="end">' + esc(o.yFmt(max - ((max - lineMin) * g) / 4)) + '</text>';
    }
    if (lineMin < 0) out += '<line class="dx-zero" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '"/>';
    labels.forEach(function (lb, i) {
      var cx = pl + slot * i + slot / 2, x0 = cx - gw / 2;
      o.groups.forEach(function (gr, gi) {
        var v = n(gr.values[i]), y = Y(v), h = Math.max(2, Y(0) - y);
        out += '<rect class="dx-bar-r" style="fill:' + col(gr.color) + ';animation-delay:' + (i * 55 + gi * 30) + 'ms;transform-origin:' + (x0 + gi * (bw + 3) + bw / 2).toFixed(1) + 'px ' + Y(0).toFixed(1) + 'px" x="' + (x0 + gi * (bw + 3)).toFixed(1) + '" y="' + (Y(0) - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="' + Math.min(6, bw / 2).toFixed(1) + '"/>';
      });
      out += '<text class="dx-axis" x="' + cx.toFixed(1) + '" y="' + (Ht - 8) + '" text-anchor="middle">' + esc(lb) + '</text>';
    });
    if (o.line) {
      var pts = o.line.values.map(function (v, i) { return [pl + slot * i + slot / 2, Y(v)]; });
      out += '<path class="dx-line" pathLength="1" d="' + smooth(pts) + '" style="stroke:' + col(o.line.color) + '"/>';
      pts.forEach(function (p) { out += '<circle class="dx-dot" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.4" style="stroke:' + col(o.line.color) + '"/>'; });
    }
    labels.forEach(function (lb, i) {
      var tip = '<b>' + esc(lb) + '</b>' + o.groups.map(function (gr) { return '<span><i style="background:' + col(gr.color) + '"></i>' + esc(gr.name) + ': ' + esc((o.tipFmt || fa)(gr.values[i])) + '</span>'; }).join('') +
        (o.line ? '<span><i style="background:' + col(o.line.color) + '"></i>' + esc(o.line.name) + ': ' + esc((o.tipFmt || fa)(o.line.values[i])) + '</span>' : '');
      out += '<rect class="dx-hit" x="' + (pl + slot * i).toFixed(1) + '" y="0" width="' + slot.toFixed(1) + '" height="' + Ht + '" data-tip="' + esc(tip) + '"/>';
    });
    return out + '</svg>';
  }

  /** دونات. items: [{label,value,color}] */
  function donut(items, o) {
    o = o || {};
    var total = items.reduce(function (s, i) { return s + n(i.value); }, 0), off = 0, arcs = '';
    var gap = items.filter(function (i) { return n(i.value) > 0; }).length > 1 ? 1.2 : 0;
    items.forEach(function (it, i) {
      var v = n(it.value); if (!v || !total) return;
      var len = (v / total) * 100;
      arcs += '<circle class="dx-arc" cx="60" cy="60" r="46" pathLength="100" style="stroke:' + col(it.color) + ';stroke-dasharray:' + Math.max(len - gap, 0.4).toFixed(2) + ' 100;stroke-dashoffset:' + (-off).toFixed(2) + ';animation-delay:' + (i * 90) + 'ms" data-tip="' + esc('<b>' + esc(it.label) + '</b><span>' + fa(v) + ' · ' + fa(Math.round(v / total * 100)) + '٪</span>') + '"/>';
      off += len;
    });
    return '<div class="dx-donut" style="--sz:' + (o.size || 150) + 'px"><svg viewBox="0 0 120 120" role="img" aria-label="' + esc(o.label || 'نمودار دایره‌ای') + '"><circle class="dx-trk" cx="60" cy="60" r="46" pathLength="100"/>' + arcs + '</svg>' +
      '<div class="dx-donut-c"><b>' + (o.center != null ? o.center : fa(total)) + '</b><small>' + esc(o.sub || '') + '</small></div></div>';
  }
  function legend(items, fmt) {
    return '<ul class="dx-leg">' + items.map(function (it) {
      return '<li><i style="background:' + col(it.color) + '"></i><span>' + esc(it.label) + '</span><b>' + (fmt ? fmt(it) : fa(it.value)) + '</b></li>';
    }).join('') + '</ul>';
  }

  /** حلقه‌های هم‌مرکز (مثلِ حلقه‌های فعالیت). rings: [{label,value(0-100|null),color,text}] */
  function rings(list, size) {
    var radii = [52, 40, 28], out = '<svg viewBox="0 0 120 120" class="dx-rings" style="--sz:' + (size || 168) + 'px" role="img" aria-label="حلقه‌های امروز">';
    list.forEach(function (r, i) {
      var rad = radii[i] || 20, v = r.value == null ? 0 : clamp(r.value, 0, 100);
      out += '<circle class="dx-rtrk" cx="60" cy="60" r="' + rad + '"/>';
      if (v > 0) out += '<circle class="dx-rarc" cx="60" cy="60" r="' + rad + '" pathLength="100" style="stroke:' + col(r.color) + ';stroke-dasharray:' + v.toFixed(1) + ' 100;animation-delay:' + (i * 140) + 'ms"/>';
    });
    return out + '</svg>';
  }

  /** نیم‌گیج */
  function gauge(p, label, color) {
    p = clamp(n(p), 0, 100);
    return '<div class="dx-gauge"><svg viewBox="0 0 120 70" role="img" aria-label="' + esc(label) + '"><path class="dx-gtrk" pathLength="100" d="M10 60 A50 50 0 0 1 110 60"/>' +
      '<path class="dx-garc" pathLength="100" d="M10 60 A50 50 0 0 1 110 60" style="stroke:' + col(color || 'sage') + ';stroke-dasharray:' + p + ' 100"/></svg>' +
      '<div class="dx-gauge-c"><b>' + fa(Math.round(p)) + '٪</b><small>' + esc(label) + '</small></div></div>';
  }

  /** رادار. labels[], values[] (۰..۱۰۰) */
  function radar(labels, values, color) {
    var cx = 110, cy = 100, R = 66, N = labels.length, out = '<svg viewBox="0 0 220 200" class="dx-svg dx-radar" role="img" aria-label="نمودار رادار">';
    function pt(i, f) { var a = -Math.PI / 2 + (i * 2 * Math.PI) / N; return [cx + Math.cos(a) * R * f, cy + Math.sin(a) * R * f]; }
    [0.25, 0.5, 0.75, 1].forEach(function (f) { out += '<polygon class="dx-grid-p" points="' + labels.map(function (_, i) { return pt(i, f).map(function (x) { return x.toFixed(1); }).join(','); }).join(' ') + '"/>'; });
    labels.forEach(function (lb, i) {
      var e = pt(i, 1), t = pt(i, 1.24);
      out += '<line class="dx-grid-l" x1="' + cx + '" y1="' + cy + '" x2="' + e[0].toFixed(1) + '" y2="' + e[1].toFixed(1) + '"/>';
      out += '<text class="dx-axis" x="' + t[0].toFixed(1) + '" y="' + (t[1] + 3).toFixed(1) + '" text-anchor="middle">' + esc(lb) + '</text>';
    });
    var poly = values.map(function (v, i) { return pt(i, clamp(n(v), 0, 100) / 100).map(function (x) { return x.toFixed(1); }).join(','); }).join(' ');
    out += '<polygon class="dx-rpoly" points="' + poly + '" style="stroke:' + col(color || 'sage') + ';fill:' + col(color || 'sage') + '"/>';
    values.forEach(function (v, i) { var p = pt(i, clamp(n(v), 0, 100) / 100); out += '<circle class="dx-dot" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.4" style="stroke:' + col(color || 'sage') + '" data-tip="' + esc('<b>' + esc(labels[i]) + '</b><span>' + fa(Math.round(n(v))) + '٪</span>') + '"/>'; });
    return out + '</svg>';
  }

  /** نمودارِ کوچکِ روندِ زمینه‌ایِ KPI */
  function spark(values, color) {
    var vals = values.map(n), W = 120, Ht = 36, max = Math.max.apply(null, vals.concat([1])), min = Math.min.apply(null, vals.concat([0]));
    if (vals.length < 2) return '';
    var pts = vals.map(function (v, i) { return [(i / (vals.length - 1)) * W, Ht - 4 - ((v - min) / ((max - min) || 1)) * (Ht - 10)]; });
    var d = smooth(pts), id = nid('sg');
    return '<svg class="dx-spark" viewBox="0 0 ' + W + ' ' + Ht + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:' + col(color) + ';stop-opacity:.3"/><stop offset="1" style="stop-color:' + col(color) + ';stop-opacity:0"/></linearGradient></defs>' +
      '<path d="' + d + ' L' + W + ' ' + Ht + ' L0 ' + Ht + ' Z" style="fill:url(#' + id + ')"/><path class="dx-line" pathLength="1" d="' + d + '" style="stroke:' + col(color) + '"/></svg>';
  }

  /** نوارِ انباشته‌ی افقی. segs: [{label,value,color}] */
  function stackBar(segs, o) {
    o = o || {};
    var total = segs.reduce(function (s, x) { return s + n(x.value); }, 0);
    if (!total) return '<div class="dx-stack empty"></div>';
    return '<div class="dx-stack' + (o.lg ? ' lg' : '') + '">' + segs.filter(function (x) { return n(x.value) > 0; }).map(function (x, i) {
      return '<i style="flex:' + n(x.value) + ';background:' + col(x.color) + ';animation-delay:' + (i * 70) + 'ms" data-tip="' + esc('<b>' + esc(x.label) + '</b><span>' + fa(x.value) + '</span>') + '"></i>';
    }).join('') + '</div>';
  }
  function bar(p, color) {
    return '<div class="dx-bar"><i style="--w:' + clamp(Math.round(p), 0, 100) + '%;background:' + col(color || 'sage') + '"></i></div>';
  }

  /* ======================================================================
   *  اجزای رابط
   * ====================================================================== */
  function skel(rows) { var s = ''; for (var i = 0; i < (rows || 3); i++) s += '<div class="dx-sk"></div>'; return '<div class="dx-skw">' + s + '</div>'; }
  function empty(ic, title, sub) { return '<div class="dx-empty"><span>' + icon(ic) + '</span><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>'; }
  function more(nav, text) { return '<button type="button" class="dx-more" data-nav="' + nav + '">' + esc(text || 'مشاهده') + icon('chevL') + '</button>'; }
  function card(o) {
    return '<section class="dx-card ' + (o.cls || '') + ' t-' + (o.tone || 'sage') + '"' + (o.id ? ' id="' + o.id + '-card"' : '') + '>' +
      '<header class="dx-ch"><span class="dx-ci">' + icon(o.icon || 'layers') + '</span><div class="dx-ct"><h3>' + esc(o.title) + '</h3>' + (o.sub ? '<p>' + esc(o.sub) + '</p>' : '') + '</div>' + (o.right || '') + '</header>' +
      '<div class="dx-cb' + (o.flush ? ' flush' : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '>' + (o.body != null ? o.body : skel(o.sk || 3)) + '</div></section>';
  }
  function row(tone, ic, title, sub, end, nav) {
    return '<' + (nav ? 'button type="button" data-nav="' + nav + '"' : 'div') + ' class="dx-row t-' + tone + (nav ? ' is-link' : '') + '"><span class="dx-ri">' + icon(ic) + '</span>' +
      '<span class="dx-rt"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + (end ? '<span class="dx-re">' + end + '</span>' : '') + '</' + (nav ? 'button' : 'div') + '>';
  }
  function pill(tone, txt) { return '<span class="dx-pill ' + tone + '">' + txt + '</span>'; }
  function av(name, url, cls) { return '<span class="dx-av ' + (cls || '') + '">' + (url ? '<img src="' + esc(url) + '" alt="" loading="lazy">' : esc(initials(name))) + '</span>'; }

  /** کارتِ KPI با روندِ زمینه */
  function kpi(tone, ic, label, value, sub, o) {
    o = o || {};
    return '<' + (o.nav ? 'button type="button" data-nav="' + o.nav + '"' : 'div') + ' class="dx-kpi t-' + tone + (o.nav ? ' is-link' : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '>' +
      '<span class="dx-kpi-top"><span class="dx-kpi-ic">' + icon(ic) + '</span><span class="dx-kpi-l">' + esc(label) + '</span></span>' +
      '<span class="dx-kpi-v' + (o.sm ? ' sm' : '') + '">' + value + '</span>' +
      '<span class="dx-kpi-s">' + (sub || '') + '</span>' + (o.spark || '') +
      '</' + (o.nav ? 'button' : 'div') + '>';
  }
  function delta(cur, prev, goodUp) {
    if (!prev) return '';
    var d = Math.round(((cur - prev) / Math.abs(prev)) * 100);
    if (!isFinite(d)) return '';
    var up = d >= 0, good = goodUp === false ? !up : up;
    return '<span class="dx-delta ' + (good ? 'good' : 'bad') + '">' + icon(up ? 'trendUp' : 'trendDown') + fa(Math.abs(d)) + '٪</span>';
  }

  /** «دسترسیِ سریع» — کاشی‌های رنگی با نشانِ تعدادِ زنده */
  function dock(items) {
    items = items.filter(function (it) { return !!ROUTES[it[0]]; });
    return '<nav class="dx-dock" aria-label="دسترسی سریع">' + items.map(function (it) {
      return '<button type="button" class="dx-tile t-' + it[3] + '" data-nav="' + it[0] + '" data-key="' + it[0] + '">' +
        '<span class="dx-tile-ic">' + icon(it[1]) + '</span><span class="dx-tile-l">' + esc(it[2]) + '</span><i class="dx-badge" hidden></i></button>';
    }).join('') + '</nav>';
  }
  function setBadge(root, key, count) {
    var b = root.querySelector('.dx-tile[data-key="' + key + '"] .dx-badge'); if (!b) return;
    count = n(count);
    if (count > 0) { b.hidden = false; b.textContent = fa(count > 99 ? '99+' : count); } else b.hidden = true;
  }

  /** هیرو: خوش‌آمد + حلقه‌های امروز */
  function hero(o) {
    return '<header class="dx-hero ' + (o.cls || '') + '"><div class="dx-hero-bg" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<div class="dx-hero-main">' +
        '<div class="dx-hero-meta"><span class="dx-live"><i></i>زنده</span><span class="dx-date">' + esc(dateFa()) + '</span><span class="dx-clock" id="dxClock">' + esc(timeFa()) + '</span></div>' +
        '<h2>' + greet() + (firstName() ? '، <em>' + firstName() + '</em>' : '') + '</h2>' +
        '<p>' + esc(o.sub) + '</p>' +
        '<div class="dx-hero-chips">' + (o.chips || []).map(function (c) { return '<span class="dx-hchip">' + icon(c[0]) + '<b>' + c[1] + '</b><small>' + esc(c[2]) + '</small></span>'; }).join('') + '</div>' +
      '</div>' +
      '<div class="dx-hero-rings" id="dxRings">' + (o.rings || '') + '</div></header>';
  }
  function heroRings(list, centerHtml) {
    return '<div class="dx-rwrap">' + rings(list) + '<div class="dx-rc">' + (centerHtml || '') + '</div></div>' +
      '<ul class="dx-rleg">' + list.map(function (r) {
        return '<li><i style="background:' + col(r.color) + '"></i><span>' + esc(r.label) + '</span><b>' + (r.text != null ? r.text : (r.value == null ? '—' : fa(Math.round(r.value)) + '٪')) + '</b></li>';
      }).join('') + '</ul>';
  }

  /* ======================================================================
   *  پس از رندر: ناوبری، شمارنده‌ی متحرک، ساعت، تولتیپ
   * ====================================================================== */
  function wire(root) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-nav]'), function (el) {
      if (el.__dx) return; el.__dx = 1;
      el.addEventListener('click', function () { location.hash = '#/' + el.getAttribute('data-nav'); });
    });
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    Array.prototype.forEach.call(root.querySelectorAll('[data-count]'), function (el) {
      if (el.__cnt) return; el.__cnt = 1;
      var to = n(el.getAttribute('data-count')), suf = el.getAttribute('data-suf') || '';
      if (reduce || to === 0) { el.textContent = fa(to) + suf; return; }
      var t0 = null, dur = 900;
      function step(t) { if (!el.isConnected) return; if (t0 === null) t0 = t; var p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3); el.textContent = fa(Math.round(to * e)) + suf; if (p < 1) requestAnimationFrame(step); }
      requestAnimationFrame(step);
    });
    Array.prototype.forEach.call(root.querySelectorAll('.dx-card, .dx-kpi, .dx-tile'), function (el, i) { el.style.setProperty('--i', Math.min(i, 14)); });
  }
  var tipEl = null;
  function ensureTip() {
    if (tipEl && tipEl.isConnected) return tipEl;
    tipEl = document.createElement('div'); tipEl.className = 'dx-tip'; tipEl.setAttribute('role', 'tooltip'); tipEl.hidden = true; document.body.appendChild(tipEl);
    document.addEventListener('pointerover', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
      if (!t || !t.closest('.dx')) { tipEl.hidden = true; return; }
      tipEl.innerHTML = t.getAttribute('data-tip'); tipEl.hidden = false; place(e);
    });
    document.addEventListener('pointermove', function (e) { if (!tipEl.hidden) place(e); });
    document.addEventListener('pointerleave', function () { tipEl.hidden = true; }, true);
    document.addEventListener('scroll', function () { tipEl.hidden = true; }, true);
    function place(e) {
      var w = tipEl.offsetWidth, h = tipEl.offsetHeight, x = e.clientX - w / 2, y = e.clientY - h - 14;
      x = clamp(x, 8, window.innerWidth - w - 8); if (y < 8) y = e.clientY + 18;
      tipEl.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    }
    return tipEl;
  }
  var clockTimer = null;
  function startClock() {
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = setInterval(function () { var c = document.getElementById('dxClock'); if (!c) { clearInterval(clockTimer); clockTimer = null; return; } c.textContent = timeFa(); }, 20000);
  }
  function fill(root, id, html) {
    var el = root.querySelector('#' + id); if (!el) return null;
    el.innerHTML = html; wire(el); return el;
  }

  /* نمایشِ شماره‌ی نسخه کنارِ «خروج از حساب» */
  (function showBuild() {
    function put(v) { var el = document.getElementById('hnBuild'); if (el && v) el.textContent = 'v' + v; }
    fetch('/api/version', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { put(j && j.version); }).catch(function () {});
  })();

  /* ======================================================================
   *  دسترسی‌ها (هم‌راستا با منوی هر نقش)
   * ====================================================================== */
  var DOCK = {
    Founder: [
      ['finance', 'wallet', 'مدیریت مالی', 'honey'], ['people', 'users', 'دانش‌آموزان و کادر', 'sage'], ['attendance', 'calendar', 'حضور و غیاب', 'sky'],
      ['dailyreport', 'clipboard', 'گزارش روزانه', 'honey'], ['enrollments', 'inbox', 'ثبت‌نام‌ها', 'lilac'], ['messages', 'chat', 'پیام‌ها', 'sage'],
      ['growthreports', 'sprout', 'کارنامه رشد', 'sage'], ['incidents', 'alert', 'حادثه و بهداشت', 'coral'], ['consentforms', 'shield', 'رضایت‌نامه‌ها', 'coral'],
      ['album', 'image', 'آلبوم', 'honey'], ['news', 'megaphone', 'اخبار', 'sky'], ['insights', 'activity', 'آمار و تحلیل', 'lilac'],
      ['contracts', 'scroll', 'قراردادها', 'lilac'], ['logs', 'scroll', 'گزارش سیستم', 'sky'], ['settings', 'settings', 'تنظیمات', 'sky']
    ],
    Manager: [
      ['attendance', 'calendar', 'حضور و غیاب', 'sky'], ['dailyreport', 'clipboard', 'گزارش روزانه', 'honey'], ['people', 'users', 'دانش‌آموزان و کادر', 'sage'],
      ['enrollments', 'inbox', 'ثبت‌نام‌ها', 'lilac'], ['messages', 'chat', 'پیام‌ها', 'sage'], ['finance', 'wallet', 'مدیریت مالی', 'honey'],
      ['pickup', 'qr', 'تحویل امن', 'sage'], ['incidents', 'alert', 'حادثه و بهداشت', 'coral'], ['growthreports', 'sprout', 'کارنامه رشد', 'sage'],
      ['consentforms', 'shield', 'رضایت‌نامه‌ها', 'coral'], ['album', 'image', 'آلبوم', 'honey'], ['news', 'megaphone', 'اخبار', 'sky'],
      ['classes', 'layers', 'کلاس‌ها', 'lilac'], ['insights', 'activity', 'آمار و تحلیل', 'lilac'], ['settings', 'settings', 'تنظیمات', 'sky']
    ]
  };

  /* ======================================================================
   *  داشبوردِ مؤسس / مدیر
   * ====================================================================== */
  function renderAdmin(view) {
    var role = STATE.session.role, founder = role === 'Founder';
    var st = STATE.stats || {}, cnt = st.counts || { classes: 0, teachers: 0, students: 0, parents: 0 };
    var classes = STATE.classes || [], students = STATE.students || [];
    var d = todayIso(), D = {};
    var seen = {};

    /* ---------- چیدمان: هر نقش ترتیبِ اولویتِ خودش ---------- */
    var W = {
      kpis: function () { return '<div class="dx-kpis dx-span" id="dxKpis">' + kpiSkeleton(founder ? 5 : 5) + '</div>'; },
      cash: function () {
        return card({ id: 'dxCash', cls: 's8', tone: 'honey', icon: 'wallet', title: 'جریانِ نقدی · ۶ ماهِ اخیر', sub: 'درآمد، هزینه و سودِ خالصِ هر ماه', right: more('finance', 'گزارشِ مالی'), sk: 4 });
      },
      gauge: function () { return card({ id: 'dxGauge', cls: 's4', tone: 'sage', icon: 'target', title: 'نرخِ وصولِ شهریه', sub: 'سهمِ پرداخت‌شده از کلِ شارژها', sk: 4 }); },
      expense: function () { return card({ id: 'dxExpense', cls: 's4', tone: 'coral', icon: 'pie', title: 'هزینه‌ها بر اساسِ دسته', sub: '۶ ماهِ اخیر', sk: 4 }); },
      attn: function () { return card({ id: 'dxAttn', cls: 's5', tone: 'coral', icon: 'bell', title: 'نیازمندِ توجه', sub: 'مواردی که الان منتظرِ تصمیمِ شماست', sk: 5 }); },
      dues: function () { return card({ id: 'dxDues', cls: 's4', tone: 'honey', icon: 'clock', title: 'سررسیدهای نزدیک', sub: 'قسط‌ها و شارژهای باز', right: more('finance', 'مالی'), flush: true, sk: 4 }); },
      debt: function () { return card({ id: 'dxDebt', cls: 's3', tone: 'coral', icon: 'inbox', title: 'بیشترین مطالبات', sub: 'به ترتیبِ تأخیر', flush: true, sk: 4 }); },
      trend: function () { return card({ id: 'dxTrend', cls: 's7', tone: 'sky', icon: 'activity', title: 'روندِ حضور · ۱۴ روز', sub: 'درصدِ حاضران در روزهای ثبت‌شده', right: more('attendance', 'حضور و غیاب'), sk: 4 }); },
      board: function () { return card({ id: 'dxBoard', cls: 's5', tone: 'sage', icon: 'layers', title: 'نبضِ کلاس‌ها · امروز', sub: 'حضور و گزارشِ روزانه به تفکیکِ کلاس', right: more('classes', 'کلاس‌ها'), sk: 4 }); },
      capacity: function () { return card({ id: 'dxCap', cls: 's4', tone: 'lilac', icon: 'users', title: 'ظرفیتِ کلاس‌ها', sub: 'اشغال در برابرِ ظرفیت', sk: 4 }); },
      enr: function () { return card({ id: 'dxEnr', cls: 's4', tone: 'lilac', icon: 'inbox', title: 'قیفِ ثبت‌نام', sub: 'درخواست‌های ثبت‌نامِ آنلاین', right: more('enrollments', 'بررسی'), sk: 3 }); },
      safety: function () { return card({ id: 'dxSafety', cls: 's4', tone: 'coral', icon: 'alert', title: 'سلامت و ایمنی', sub: '۳۰ روزِ اخیر · تحویلِ امنِ امروز', right: more('incidents', 'حوادث'), sk: 4 }); },
      consent: function () { return card({ id: 'dxCons', cls: 's4', tone: 'sage', icon: 'shield', title: 'رضایت‌نامه‌ها و قراردادها', sub: 'پیشرفتِ امضای اولیا', right: more('consentforms', 'رضایت‌نامه‌ها'), sk: 4 }); },
      top: function () { return card({ id: 'dxTop', cls: 's4', tone: 'sage', icon: 'award', title: 'حاضرینِ نمونه', sub: 'بیشترین درصدِ حضور', flush: true, sk: 3 }); },
      bday: function () { return card({ id: 'dxBday', cls: 's4', tone: 'honey', icon: 'cake', title: 'تولدهای این ماه', sub: 'دانش‌آموزانِ فعال', flush: true, sk: 3 }); },
      news: function () { return card({ id: 'dxNews', cls: 's4', tone: 'sky', icon: 'megaphone', title: 'اخبار و اطلاعیه‌ها', sub: 'صفحه‌ی اولِ سایت', right: more('news', 'مدیریت'), flush: true, sk: 3 }); },
      logs: function () { return card({ id: 'dxLogs', cls: 's4', tone: 'lilac', icon: 'scroll', title: 'آخرین رویدادهای سامانه', sub: 'فقط برای مؤسس', right: more('logs', 'همه'), flush: true, sk: 4 }); }
    };
    var ORDER = founder ?
      ['kpis', 'cash', 'gauge', 'attn', 'trend', 'dues', 'expense', 'board', 'debt', 'capacity', 'enr', 'safety', 'consent', 'logs', 'news', 'top', 'bday'] :
      ['kpis', 'board', 'attn', 'trend', 'capacity', 'safety', 'enr', 'consent', 'cash', 'gauge', 'dues', 'news', 'top', 'bday', 'expense', 'debt'];

    function attKpi() {
      var ka = root.querySelector('#dxKAtt'), o = D.ops; if (!ka || !o) return;
      if (!o.success || !o.summary) { ka.remove(); return; }
      var s = o.summary, tr = o.trend || [];
      ka.outerHTML = kpi('sage', 'checkCirc', 'حاضرِ امروز', '<span data-count="' + s.present + '">' + fa(s.present) + '</span>', 'از ' + fa(s.total) + ' دانش‌آموز · ' + fa(s.absent) + ' غایب', { nav: 'attendance', spark: spark(tr.map(function (t) { return t.rate || 0; }), 'sage') });
      wire(root);
    }
    function kpiSkeleton(k) { var s = ''; for (var i = 0; i < k; i++) s += '<div class="dx-kpi dx-kpi-sk"><div class="dx-sk"></div><div class="dx-sk"></div></div>'; return s; }

    view.innerHTML = '<div class="dx dx-' + (founder ? 'founder' : 'manager') + '">' +
      hero({
        cls: 'is-admin',
        sub: founder ? 'نمای راهبردی مجموعه: مالی، رشدِ ثبت‌نام، کیفیتِ آموزش و سلامت — در یک صفحه.' : 'اتاقِ عملیاتِ امروز: حضور، گزارش‌ها، تأییدها و موارد فوری.',
        chips: [['users', fa(cnt.students), 'دانش‌آموز'], ['userTie', fa(cnt.teachers), 'مربی'], ['layers', fa(cnt.classes), 'کلاس'], ['heart', fa(cnt.parents), 'خانواده']],
        rings: heroRings([{ label: 'حضورِ امروز', value: null, color: 'sage-2' }, { label: 'گزارشِ روزانه', value: null, color: 'honey-2' }, { label: 'وصولِ شهریه', value: null, color: 'sky' }], '<b>…</b><small>امروز</small>')
      }) +
      dock((founder ? DOCK.Founder : DOCK.Manager).filter(function (t) { return role === 'Founder' || t[0] !== 'logs'; })) +
      '<div class="dx-grid">' + ORDER.map(function (k) { return W[k](); }).join('') + '</div></div>';
    var root = view.querySelector('.dx');
    wire(root); ensureTip(); startClock();

    /* ---------- پر کردنِ بخش‌ها وقتی داده می‌رسد ---------- */
    function heroUpdate() {
      var ops = D.ops && D.ops.success ? D.ops.summary : null, fin = D.fin && D.fin.success ? D.fin.kpis : null;
      var att = ops ? ops.rateToday : null, rep = ops && ops.total ? pct(ops.reportsDone, ops.total) : null, col_ = fin ? fin.rate : null;
      var list = [{ label: 'حضورِ امروز', value: att, color: 'sage-2' }, { label: 'گزارشِ روزانه', value: rep, color: 'honey-2' }, { label: 'وصولِ شهریه', value: col_, color: 'sky' }];
      var avg = list.filter(function (x) { return x.value != null; });
      var c = avg.length ? '<b>' + fa(Math.round(avg.reduce(function (s, x) { return s + x.value; }, 0) / avg.length)) + '٪</b><small>میانگینِ امروز</small>' : '<b>—</b><small>داده‌ای نیست</small>';
      fill(root, 'dxRings', heroRings(list, c));
    }

    function attnRefresh() {
      var it = [];
      var fin = D.fin && D.fin.success ? D.fin.kpis : null, ops = D.ops && D.ops.success ? D.ops : null;
      if (fin && fin.overdueCount > 0) it.push({ s: 3, tone: 'coral', ic: 'wallet', t: fa(fin.overdueCount) + ' سررسیدِ معوق', sub: 'مجموعِ ' + money(fin.overdueAmount), nav: 'finance' });
      if (fin && fin.pendingRequests > 0) it.push({ s: 4, tone: 'honey', ic: 'inbox', t: fa(fin.pendingRequests) + ' پرداختِ منتظرِ تأیید', sub: 'کارت‌به‌کارت و رسیدهای ثبت‌شده توسطِ اولیا', nav: 'finance' });
      if (fin && fin.failedOnlineCount > 0) it.push({ s: 1, tone: 'sky', ic: 'alert', t: fa(fin.failedOnlineCount) + ' پرداختِ آنلاینِ ناموفق', sub: 'اخیراً از درگاه برگشته', nav: 'finance' });
      if (D.inc && D.inc.success && D.inc.unack > 0) it.push({ s: 3, tone: 'coral', ic: 'alert', t: fa(D.inc.unack) + ' حادثه بدونِ تأییدِ ولی', sub: 'نیازمندِ پیگیری', nav: 'incidents' });
      if (ops) {
        var s = ops.summary;
        var risks = (ops.risks || []).filter(function (r) { return r.kind === 'absence'; });
        if (risks.length) it.push({ s: 2, tone: 'coral', ic: 'calendar', t: fa(risks.length) + ' کودک با غیبتِ مکرر', sub: 'سه غیبت یا بیشتر در ۷ روز', nav: 'insights' });
        if (s.unrecorded > 0 && new Date().getHours() >= 9) it.push({ s: 2, tone: 'sky', ic: 'calendar', t: 'حضورِ ' + fa(s.unrecorded) + ' کودک ثبت نشده', sub: 'امروز', nav: 'attendance' });
        var miss = s.total - s.reportsDone;
        if (miss > 0 && new Date().getHours() >= 12) it.push({ s: 1, tone: 'honey', ic: 'clipboard', t: fa(miss) + ' گزارشِ روزانه ثبت نشده', sub: 'اولیا منتظرِ گزارش‌اند', nav: 'dailyreport' });
        var nl = (ops.risks || []).filter(function (r) { return r.kind === 'nologin'; }).length;
        if (nl) it.push({ s: 0, tone: 'lilac', ic: 'users', t: fa(nl) + ' ولی هنوز وارد پنل نشده', sub: 'پیگیریِ فعال‌سازی', nav: 'insights' });
      }
      if (D.enr && D.enr.success) { var ne = (D.enr.enrollments || []).filter(function (e) { return e.status === 'New'; }).length; if (ne) it.push({ s: 2, tone: 'lilac', ic: 'inbox', t: fa(ne) + ' درخواستِ ثبت‌نامِ جدید', sub: 'پاسخِ سریع شانسِ ثبت‌نام را بالا می‌برد', nav: 'enrollments' }); }
      if (D.gr && D.gr.success && (D.gr.pending || []).length) it.push({ s: 2, tone: 'sage', ic: 'sprout', t: fa(D.gr.pending.length) + ' کارنامه‌ی رشد منتظرِ تأیید', sub: 'ارسال‌شده توسطِ مربیان', nav: 'growthreports' });
      if (D.alb && D.alb.success && D.alb.count > 0) it.push({ s: 1, tone: 'honey', ic: 'image', t: fa(D.alb.count) + ' عکسِ آلبوم در انتظارِ انتشار', sub: 'بررسی و تأیید', nav: 'album' });
      if (D.cons && D.cons.success) { var pf = (D.cons.forms || []).filter(function (f) { return f.status === 'Pending'; }).length; if (pf) it.push({ s: 2, tone: 'coral', ic: 'shield', t: fa(pf) + ' فرمِ رضایت منتظرِ تأیید', sub: 'ساخته‌شده توسطِ مربیان', nav: 'consentforms' }); }
      if (D.msg && D.msg.success && D.msg.count > 0) it.push({ s: 1, tone: 'sage', ic: 'chat', t: fa(D.msg.count) + ' پیام/مورد خوانده‌نشده', sub: 'پیام‌ها و اعلان‌های در صف', nav: 'messages' });
      if (D.contr && D.contr.success && D.contr.summary && D.contr.summary.pending > 0) it.push({ s: 0, tone: 'lilac', ic: 'scroll', t: fa(D.contr.summary.pending) + ' قراردادِ امضانشده', sub: 'از ' + fa(D.contr.summary.totalActive) + ' دانش‌آموزِ فعال', nav: 'contracts' });
      var noT = classes.filter(function (k) { return !k.teacherId; });
      if (noT.length) it.push({ s: 2, tone: 'sky', ic: 'userTie', t: fa(noT.length) + ' کلاس بدونِ مربی', sub: noT.slice(0, 2).map(function (k) { return k.name; }).join('، '), nav: 'classes' });
      var full = classes.filter(function (k) { return n(k.capacity) && k.studentCount / k.capacity >= 0.95; });
      if (full.length) it.push({ s: 0, tone: 'honey', ic: 'layers', t: fa(full.length) + ' کلاس به ظرفیت رسیده', sub: full.slice(0, 2).map(function (k) { return k.name; }).join('، '), nav: 'classes' });
      it.sort(function (a, b) { return b.s - a.s; });
      var el = root.querySelector('#dxAttn'); if (!el) return;
      if (!it.length) { fill(root, 'dxAttn', empty('check', 'همه‌چیز مرتب است', 'موردِ فوری‌ای برای پیگیری نیست.')); return; }
      fill(root, 'dxAttn', '<div class="dx-attn">' + it.slice(0, 7).map(function (x) {
        return '<button type="button" class="dx-at t-' + x.tone + ' s' + x.s + '" data-nav="' + x.nav + '"><span class="dx-at-ic">' + icon(x.ic) + '</span><span class="dx-at-t"><b>' + x.t + '</b><small>' + esc(x.sub) + '</small></span>' + icon('chevL') + '</button>';
      }).join('') + '</div>' + (it.length > 7 ? '<p class="dx-fine">و ' + fa(it.length - 7) + ' مورد دیگر…</p>' : ''));
    }

    /* مالی */
    pull('fin', function () { return api('finance', 'getFinanceDashboard', {}); }).then(function (r) {
      D.fin = r; heroUpdate(); attnRefresh();
      if (!r.success) {
        ['dxCash', 'dxGauge', 'dxExpense', 'dxDues', 'dxDebt'].forEach(function (id) { fill(root, id, empty('wallet', 'داده‌ی مالی در دسترس نیست', r.message || '')); });
        if (founder) { var kb = root.querySelector('#dxKpis'); if (kb) kb.remove(); }
        return;
      }
      var k = r.kpis, ser = r.series || [], last = ser[ser.length - 1] || {}, prev = ser[ser.length - 2] || {};
      var kp = '';
      if (founder) {
        kp += kpi('sage', 'wallet', 'درآمدِ ' + (r.monthLabel || 'ماه'), short(k.monthIncome) + '<small class="dx-of"> تومان</small>', delta(k.monthIncome, prev.income) + ' نسبت به ماهِ قبل', { nav: 'finance', sm: true, spark: spark(ser.map(function (s) { return s.income; }), 'sage') });
        kp += kpi(k.monthNet >= 0 ? 'sky' : 'coral', 'trendUp', 'سودِ خالصِ ماه', short(k.monthNet) + '<small class="dx-of"> تومان</small>', delta(k.monthNet, (prev.income || 0) - (prev.outflow || 0)) + ' نسبت به ماهِ قبل', { nav: 'finance', sm: true, spark: spark(ser.map(function (s) { return s.income - s.outflow; }), k.monthNet >= 0 ? 'sky' : 'coral') });
        kp += kpi('honey', 'clock', 'معوق', short(k.overdueAmount) + '<small class="dx-of"> تومان</small>', fa(k.overdueCount) + ' سررسیدِ گذشته', { nav: 'finance', sm: true });
        kp += kpi('lilac', 'users', 'دانش‌آموزِ فعال', '<span data-count="' + cnt.students + '">' + fa(cnt.students) + '</span>', fa(cnt.teachers) + ' مربی · ' + fa(cnt.classes) + ' کلاس', { nav: 'people' });
        kp += '<div class="dx-kpi dx-kpi-lazy t-sage" id="dxKAtt"><span class="dx-kpi-top"><span class="dx-kpi-ic">' + icon('checkCirc') + '</span><span class="dx-kpi-l">حاضرِ امروز</span></span><span class="dx-kpi-v">…</span><span class="dx-kpi-s"></span></div>';
      }
      if (founder) { fill(root, 'dxKpis', kp); attKpi(); }
      /* جریانِ نقدی */
      fill(root, 'dxCash', '<div class="dx-legend-row"><span><i style="background:var(--p-sage)"></i>درآمد</span><span><i style="background:var(--p-coral)"></i>هزینه و حقوق</span><span><i style="background:var(--p-sky)"></i>سودِ خالص</span></div>' +
        '<div class="dx-chart">' + barsChart({ labels: ser.map(function (s) { return s.label; }), groups: [{ name: 'درآمد', color: 'sage', values: ser.map(function (s) { return s.income; }) }, { name: 'هزینه و حقوق', color: 'coral', values: ser.map(function (s) { return s.outflow; }) }],
          line: { name: 'سودِ خالص', color: 'sky', values: ser.map(function (s) { return s.income - s.outflow; }) }, yFmt: short, tipFmt: function (v) { return money(v); }, label: 'جریانِ نقدی' }) + '</div>');
      /* وصول */
      fill(root, 'dxGauge', gauge(k.rate, 'وصول‌شده', k.rate >= 80 ? 'sage' : k.rate >= 50 ? 'honey' : 'coral') +
        '<div class="dx-mini3"><div><small>کلِ شارژ</small><b>' + short(k.totalCharged) + '</b></div><div><small>وصول‌شده</small><b>' + short(k.totalCollected) + '</b></div><div><small>باقی‌مانده</small><b class="bad">' + short(k.outstanding) + '</b></div></div>');
      /* هزینه‌ها */
      var cats = (r.expenseByCategory || []), palette = ['coral', 'honey', 'lilac', 'sky', 'sage', '#9AA39D'];
      var top5 = cats.slice(0, 5).map(function (c, i) { return { label: c.category, value: c.amount, color: palette[i] }; });
      var rest = cats.slice(5).reduce(function (s, c) { return s + c.amount; }, 0); if (rest > 0) top5.push({ label: 'سایر', value: rest, color: palette[5] });
      var totEx = top5.reduce(function (s, c) { return s + c.value; }, 0);
      fill(root, 'dxExpense', top5.length ? '<div class="dx-dl">' + donut(top5, { size: 128, center: short(totEx), sub: 'تومان' }) + legend(top5, function (x) { return fa(pct(x.value, totEx)) + '٪'; }) + '</div>' : empty('pie', 'هزینه‌ای ثبت نشده', 'با ثبتِ هزینه و حقوق، نمودار این‌جا ظاهر می‌شود.'));
      /* سررسیدها */
      var up = r.upcoming || [];
      fill(root, 'dxDues', up.length ? up.slice(0, 5).map(function (u) {
        var late = u.daysLate > 0;
        return row(late ? 'coral' : 'honey', late ? 'alert' : 'clock', esc(u.studentName), esc(u.title || '') + ' · ' + esc(u.dueDateLong || u.dueDateJ || 'بدونِ سررسید'), '<span class="dx-money ' + (late ? 'bad' : '') + '">' + short(u.remaining) + '</span>' + (late ? '<small class="dx-late">' + fa(u.daysLate) + ' روز تأخیر</small>' : ''), 'finance');
      }).join('') : empty('check', 'سررسیدِ بازی نیست', 'همه‌ی شارژها تسویه‌اند.'));
      /* بدهکارانِ اصلی */
      var tdb = r.topDebtors || [];
      fill(root, 'dxDebt', tdb.length ? tdb.slice(0, 5).map(function (x) {
        return '<div class="dx-row t-coral">' + av(x.name, x.imageUrl) + '<span class="dx-rt"><b>' + esc(x.name) + '</b><small>' + esc(x.className) + '</small></span><span class="dx-re"><span class="dx-money bad">' + short(x.balance) + '</span></span></div>';
      }).join('') : empty('check', 'بدهیِ معوقه‌ای نیست', 'همه تسویه یا بدونِ مانده‌اند.'));
    });

    /* عملیاتِ امروز: حضور، گزارش، ریسک‌ها */
    pull('ops', function () { return api('insights', 'getManagementOverview', { dateStr: d }); }).then(function (r) {
      D.ops = r; heroUpdate(); attnRefresh(); if (founder) attKpi();
      if (!r.success) { fill(root, 'dxTrend', empty('activity', 'داده‌ی حضور در دسترس نیست', r.message || '')); fill(root, 'dxBoard', empty('layers', 'داده‌ای نیست', '')); if (!founder) { var kb = root.querySelector('#dxKpis'); if (kb) kb.remove(); } return; }
      var s = r.summary, tr = r.trend || [];
      if (founder) attKpi();
      /* KPI های مدیر */
      if (!founder) {
        fill(root, 'dxKpis',
          kpi('sage', 'checkCirc', 'حاضرِ امروز', '<span data-count="' + s.present + '">' + fa(s.present) + '</span>', 'از ' + fa(s.total) + ' دانش‌آموز', { nav: 'attendance', spark: spark(tr.map(function (t) { return t.rate || 0; }), 'sage') }) +
          kpi('coral', 'calendar', 'غایبِ امروز', fa(s.absent), fa(s.unrecorded) + ' نفر ثبت‌نشده', { nav: 'attendance' }) +
          kpi('honey', 'clipboard', 'گزارشِ ثبت‌شده', fa(s.reportsDone) + '<small class="dx-of">/' + fa(s.total) + '</small>', fa(pct(s.reportsDone, s.total)) + '٪ پوشش', { nav: 'dailyreport' }) +
          kpi('sky', 'activity', 'میانگینِ حضورِ ۱۴ روز', s.rate14 == null ? '—' : fa(s.rate14) + '٪', 'نرخِ امروز: ' + (s.rateToday == null ? '—' : fa(s.rateToday) + '٪'), { nav: 'insights' }) +
          '<div class="dx-kpi dx-kpi-lazy t-lilac" id="dxKEnr"><span class="dx-kpi-top"><span class="dx-kpi-ic">' + icon('inbox') + '</span><span class="dx-kpi-l">ثبت‌نامِ جدید</span></span><span class="dx-kpi-v">…</span><span class="dx-kpi-s">درخواستِ بررسی‌نشده</span></div>');
      }
      /* روندِ حضور */
      var labels = tr.map(function (t) { var p = String(t.date).split('-'); return window.HanaJ ? fa((window.HanaJ.toJ(t.date) || {}).jd || p[2]) : fa(p[2]); });
      fill(root, 'dxTrend', '<div class="dx-trend-top"><div><small>میانگینِ ۱۴ روز</small><b>' + (s.rate14 == null ? '—' : fa(s.rate14) + '٪') + '</b></div><div><small>امروز</small><b>' + (s.rateToday == null ? '—' : fa(s.rateToday) + '٪') + '</b></div><div><small>غایبِ امروز</small><b class="bad">' + fa(s.absent) + '</b></div></div>' +
        '<div class="dx-chart">' + areaChart({ labels: labels, max: 100, min: 0, h: 190, series: [{ name: 'درصدِ حضور', color: 'sky', values: tr.map(function (t) { return t.rate; }) }], yFmt: function (v) { return fa(Math.round(v)) + '٪'; }, tipFmt: function (v) { return fa(v) + '٪'; }, label: 'روندِ حضور' }) + '</div>');
      /* نبضِ کلاس‌ها */
      var cl = r.classes || [];
      fill(root, 'dxBoard', cl.length ? '<div class="dx-legend-row sm"><span><i style="background:var(--p-sage)"></i>حاضر</span><span><i style="background:var(--p-honey)"></i>تأخیر</span><span><i style="background:var(--p-sky)"></i>موجه</span><span><i style="background:var(--p-coral)"></i>غایب</span><span><i style="background:var(--p-line-2)"></i>ثبت‌نشده</span></div>' +
        '<div class="dx-board">' + cl.map(function (c) {
          return '<div class="dx-brow"><div class="dx-bh"><b>' + esc(c.className) + '</b><small>' + (c.teacher ? esc(c.teacher.name) : 'بدونِ مربی') + '</small></div>' +
            stackBar([{ label: 'حاضر', value: c.present, color: 'sage' }, { label: 'تأخیر', value: c.late, color: 'honey' }, { label: 'موجه', value: c.excused, color: 'sky' }, { label: 'غایب', value: c.absent, color: 'coral' }, { label: 'ثبت‌نشده', value: c.unrecorded, color: 'line-2' }]) +
            '<div class="dx-bf"><span>' + icon('clipboard') + 'گزارش ' + fa(c.reportsDone) + '/' + fa(c.total) + '</span><span class="' + (c.absent ? 'bad' : '') + '">' + fa(c.present + c.late) + ' حاضر · ' + fa(c.absent) + ' غایب</span></div></div>';
        }).join('') + '</div>' : empty('layers', 'کلاسی ثبت نشده', 'از بخشِ «کلاس‌ها» شروع کنید.'));
    });

    /* بقیه‌ی منابع، موازی و مستقل */
    pull('enr', function () { return api('enrollment', 'getEnrollmentsList', {}); }).then(function (r) {
      D.enr = r; attnRefresh();
      var list = (r && r.enrollments) || [], by = { New: 0, Contacted: 0, Closed: 0 };
      list.forEach(function (e) { by[e.status] = (by[e.status] || 0) + 1; });
      setBadge(root, 'enrollments', by.New);
      var k = root.querySelector('#dxKEnr .dx-kpi-v'); if (k) k.textContent = fa(by.New);
      var kk = root.querySelector('#dxKEnr'); if (kk) { kk.classList.add('is-link'); kk.setAttribute('data-nav', 'enrollments'); wire(kk.parentNode); }
      var tot = list.length, steps = [['جدید', by.New, 'lilac'], ['پیگیری‌شده', by.Contacted, 'honey'], ['بسته‌شده', by.Closed, 'sage']];
      fill(root, 'dxEnr', tot ? '<div class="dx-funnel">' + steps.map(function (s, i) {
        return '<div class="dx-fn" style="--w:' + Math.max(18, pct(s[1], tot)) + '%"><span class="dx-fn-b" style="background:' + col(s[2]) + ';animation-delay:' + (i * 90) + 'ms"></span><b>' + esc(s[0]) + '</b><em>' + fa(s[1]) + '</em></div>';
      }).join('') + '</div><p class="dx-fine">' + fa(tot) + ' درخواست در کل · ' + fa(pct(by.Closed, tot)) + '٪ بسته‌شده</p>' : empty('inbox', 'درخواستی نیست', 'ثبت‌نام‌های آنلاینِ سایت این‌جا جمع می‌شوند.'));
    });
    pull('inc', function () { return api('incidents', 'stats', {}); }).then(function (r) {
      D.inc = r; attnRefresh(); setBadge(root, 'incidents', r && r.unack);
      drawSafety();
    });
    pull('pick', function () { return api('pickup', 'board', {}); }, 20000).then(function (r) { D.pick = r; drawSafety(); });
    function drawSafety() {
      if (!D.inc || !D.pick) return;
      var i = D.inc, p = D.pick;
      if (!i.success) { fill(root, 'dxSafety', empty('shield', 'داده‌ای در دسترس نیست', '')); return; }
      var T = { Fall: 'افتادن / ضربه', Fever: 'تب / بیماری', Allergy: 'حساسیت', Medication: 'دارو', Conflict: 'درگیری', Other: 'سایر' };
      var types = Object.keys(i.byType || {}).map(function (k) { return { label: T[k] || k, value: i.byType[k] }; }).sort(function (a, b) { return b.value - a.value; });
      var mx = Math.max.apply(null, types.map(function (x) { return x.value; }).concat([1]));
      var pk = (p && p.success) ? p.pickups || [] : [], act = pk.filter(function (x) { return x.status === 'Active'; }).length;
      fill(root, 'dxSafety', '<div class="dx-mini3"><div><small>حادثه (۳۰ روز)</small><b>' + fa(i.total30) + '</b></div><div><small>باز</small><b class="' + (i.open ? 'warn' : '') + '">' + fa(i.open) + '</b></div><div><small>بدونِ تأییدِ ولی</small><b class="' + (i.unack ? 'bad' : '') + '">' + fa(i.unack) + '</b></div></div>' +
        (types.length ? '<div class="dx-hb">' + types.slice(0, 4).map(function (t) { return '<div><span>' + esc(t.label) + '</span>' + bar(t.value / mx * 100, 'coral') + '<b>' + fa(t.value) + '</b></div>'; }).join('') + '</div>' : '<p class="dx-fine ok">در ۳۰ روزِ گذشته حادثه‌ای ثبت نشده 🎉</p>') +
        '<button type="button" class="dx-strip" data-nav="pickup">' + icon('qr') + '<span>تحویلِ امنِ امروز</span><b>' + fa(pk.length) + ' مورد</b>' + (act ? pill('warn', fa(act) + ' فعال') : pill('ok', 'بدونِ مورد فعال')) + '</button>');
    }
    pull('cons', function () { return api('consentForms', 'listConsentForms', {}); }).then(function (r) {
      D.cons = r; attnRefresh();
      pull('contr', function () { return api('contracts', 'getContractsOverview', {}); }).then(function (c) {
        D.contr = c; attnRefresh();
        var forms = (r && r.forms || []).filter(function (f) { return f.status === 'Approved' && f.progress; }).slice(0, 3);
        var pf = (r && r.forms || []).filter(function (f) { return f.status === 'Pending'; }).length;
        var cs = c && c.success ? c.summary : null;
        fill(root, 'dxCons', (cs ? '<div class="dx-dl">' + donut([{ label: 'امضاشده', value: cs.fullySigned, color: 'sage' }, { label: 'امضانشده', value: cs.pending, color: 'coral-soft' }], { size: 96, center: fa(pct(cs.fullySigned, cs.totalActive)) + '٪', sub: 'قرارداد' }) + '<div class="dx-dl-t"><b>قراردادِ ثبت‌نام</b><small>' + fa(cs.fullySigned) + ' از ' + fa(cs.totalActive) + ' امضا شده</small></div></div>' : '') +
          (forms.length ? '<div class="dx-hb prog">' + forms.map(function (f) { var p = f.progress; return '<div><span title="' + esc(f.title) + '">' + esc(f.title) + '</span>' + stackBar([{ label: 'امضا', value: p.signed, color: 'sage' }, { label: 'ردشده', value: p.declined, color: 'coral' }, { label: 'منتظر', value: p.pending, color: 'line-2' }]) + '<b>' + fa(p.signed) + '/' + fa(p.total) + '</b></div>'; }).join('') + '</div>' : '<p class="dx-fine">فرمِ رضایتِ فعالی در جریان نیست.</p>') +
          (pf ? '<button type="button" class="dx-strip" data-nav="consentforms">' + icon('shield') + '<span>فرم‌های منتظرِ تأیید</span>' + pill('warn', fa(pf)) + '</button>' : ''));
      });
    });
    pull('gr', function () { return api('growthReport', 'getGrowthReportsForReview', {}); }).then(function (r) { D.gr = r; attnRefresh(); setBadge(root, 'growthreports', (r.pending || []).length); });
    pull('alb', function () { return api('album', 'getAlbumPendingCount', {}); }).then(function (r) { D.alb = r; attnRefresh(); setBadge(root, 'album', r && r.count); });
    pull('msg', function () { return api('messages', 'getUnreadMessageCount', {}); }, 20000).then(function (r) { D.msg = r; attnRefresh(); setBadge(root, 'messages', r && r.count); });
    if (!founder) pull('fin', function () { return api('finance', 'getFinanceDashboard', {}); }).then(function (r) { if (r && r.success) setBadge(root, 'finance', r.kpis.pendingRequests); });
    else pull('fin', function () { return api('finance', 'getFinanceDashboard', {}); }).then(function (r) { if (r && r.success) setBadge(root, 'finance', r.kpis.pendingRequests); });

    /* ظرفیت (از داده‌ی موجود) */
    (function () {
      var occ = classes.reduce(function (a, k) { return a + n(k.studentCount); }, 0), cap = classes.reduce(function (a, k) { return a + n(k.capacity); }, 0);
      fill(root, 'dxCap', classes.length ? '<div class="dx-capsum"><b data-count="' + pct(occ, cap) + '" data-suf="٪">' + fa(pct(occ, cap)) + '٪</b><small>' + fa(occ) + ' از ' + fa(cap) + ' ظرفیت</small></div><div class="dx-hb cap">' + classes.slice().sort(function (a, b) { return (b.studentCount / (b.capacity || 1)) - (a.studentCount / (a.capacity || 1)); }).slice(0, 6).map(function (k) {
        var p = pct(k.studentCount, k.capacity);
        return '<div><span>' + esc(k.name) + '</span>' + bar(p, p >= 95 ? 'coral' : p >= 75 ? 'honey' : 'sage') + '<b>' + fa(k.studentCount) + '/' + fa(k.capacity) + '</b></div>';
      }).join('') + '</div>' : empty('layers', 'کلاسی ثبت نشده', 'از بخشِ «کلاس‌ها» شروع کنید.'));
    })();
    /* حاضرینِ نمونه */
    fill(root, 'dxTop', (st.topStudents || []).length ? st.topStudents.map(function (t, i) {
      return '<div class="dx-row t-sage">' + '<span class="dx-medal m' + (i + 1) + '">' + fa(i + 1) + '</span>' + '<span class="dx-rt"><b>' + esc(t.fullName) + '</b><small>درصدِ حضور</small></span><span class="dx-re">' + pill('ok', fa(t.percentage) + '٪') + '</span></div>';
    }).join('') : empty('award', 'حضوری ثبت نشده', 'با ثبتِ حضور و غیاب، نفراتِ برتر این‌جا می‌آیند.'));
    /* تولدها */
    (function () {
      var jm = window.HanaJ && window.HanaJ.toJ ? window.HanaJ.toJ(new Date()) : null, list = [];
      if (jm) students.forEach(function (s) { if (s.status !== 'Active' || !s.birthDate) return; var j = window.HanaJ.toJ(s.birthDate); if (j && j.jm === jm.jm) list.push({ s: s, day: j.jd }); });
      list.sort(function (a, b) { return a.day - b.day; });
      fill(root, 'dxBday', list.length ? list.slice(0, 5).map(function (x) {
        var today = jm && x.day === jm.jd;
        return '<div class="dx-row t-honey">' + av(x.s.fullName, x.s.imageUrl) + '<span class="dx-rt"><b>' + esc(x.s.fullName) + '</b><small>' + esc(x.s.className || '') + '</small></span><span class="dx-re">' + (today ? pill('warn', '🎂 امروز') : '<small class="dx-day">' + fa(x.day) + ' ' + window.HanaJ.MONTHS[jm.jm - 1] + '</small>') + '</span></div>';
      }).join('') : empty('cake', 'تولدی در این ماه نیست', ''));
    })();
    /* اخبار */
    var news = (STATE.news || []).slice(0, 4);
    fill(root, 'dxNews', news.length ? news.map(function (x) { return row('sky', 'news', esc(x.title), esc(x.author || ''), x.status === 'Draft' ? pill('warn', 'پیش‌نویس') : pill('ok', 'منتشرشده')); }).join('') : empty('megaphone', 'خبری منتشر نشده', 'از «اخبار» یک اطلاعیه اضافه کنید.'));
    /* لاگِ مؤسس */
    if (founder) pull('logs', function () { return api('founder', 'getFounderLogs', {}); }, 30000).then(function (r) {
      var rows = (r && r.logs || r && r.rows || []);
      if (!rows.length && r && r.success && r.data) rows = r.data;
      fill(root, 'dxLogs', rows.length ? rows.slice(0, 5).map(function (x) {
        var tone = x.severity === 'danger' ? 'coral' : x.severity === 'warn' ? 'honey' : 'lilac';
        return row(tone, 'activity', esc(x.actionLabel || x.action), esc(x.actorName || '') + (x.details ? ' · ' + esc(String(x.details).slice(0, 44)) : ''), '<small class="dx-day">' + esc(x.time || '') + '</small>');
      }).join('') : empty('scroll', 'رویدادی ثبت نشده', ''));
    });
  }

  /* ======================================================================
   *  اتصال به روتر
   * ====================================================================== */
  window.HanaDash = {
    H: H, n: n, pct: pct, clamp: clamp, short: short, todayIso: todayIso, isoMinus: isoMinus, safe: safe, pull: pull, dropCache: dropCache, col: col,
    areaChart: areaChart, barsChart: barsChart, donut: donut, legend: legend, rings: rings, gauge: gauge, radar: radar, spark: spark, stackBar: stackBar, bar: bar,
    skel: skel, empty: empty, more: more, card: card, row: row, pill: pill, av: av, kpi: kpi, delta: delta, dock: dock, setBadge: setBadge, hero: hero, heroRings: heroRings,
    wire: wire, fill: fill, ensureTip: ensureTip, startClock: startClock, greet: greet, dateFa: dateFa, timeFa: timeFa, fa: fa, esc: esc, dec: dec
  };
  var prev = ROUTES.dashboard;
  ROUTES.dashboard = function (view) {
    var role = STATE.session.role;
    if (role === 'Founder' || role === 'Manager') return renderAdmin(view);
    if (window.HanaDash.renderTeacher && role === 'Teacher') return window.HanaDash.renderTeacher(view);
    if (window.HanaDash.renderParent && role === 'Parent') return window.HanaDash.renderParent(view);
    return prev ? prev(view) : null;
  };
  window.HanaDash.fallback = prev;
})();
