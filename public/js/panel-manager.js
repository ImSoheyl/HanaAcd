/* ==========================================================================
 *  panel-manager.js — بخش‌هایِ تکمیلیِ پنلِ مدیر/مؤسس
 *   «حضور و غیاب»  — وضعیتِ روز به تفکیکِ کلاس + غایب‌ها با تماسِ سریع + روندِ ۱۴ روزه
 *   «گزارش‌های روزانه» — چه کلاسی گزارش را ثبت کرده/نکرده + یادآوریِ یک‌ضربه به معلم
 *   «آمار و تحلیل» — شاخص‌ها، ظرفیتِ کلاس‌ها و خانواده‌هایِ نیازمندِ توجه
 *  داده از insights.getManagementOverview. نقش‌هایِ دیگر به روتِ قبلی می‌روند. بعد از panel.js لود می‌شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel; if (!H) return;
  var api = H.api, toast = H.toast, icon = H.icon, esc = H.escapeHtml, qs = H.qs, fa = H.fa;
  var DAYN = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
  var cache = {}, cur = {};

  function isoToday() { return window.__localIsoDate ? window.__localIsoDate() : new Date().toISOString().slice(0, 10); }
  function addDays(iso, n) { var p = iso.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)); return d.toISOString().slice(0, 10); }
  function jlabel(iso) { var d = new Date(iso + 'T12:00:00Z'); return DAYN[d.getUTCDay()] + ' ' + (window.HanaJ ? fa(window.HanaJ.show(iso)) : fa(iso)); }
  function tel(p) { return p ? '<a class="mg-call" href="tel:' + esc(String(p).replace(/\s/g, '')) + '" aria-label="تماس">' + icon('phone') + '<span class="num-ltr">' + esc(p) + '</span></a>' : '<span class="mg-muted">بدون شماره</span>'; }
  function pct(n, d) { return d ? Math.round(n / d * 100) : 0; }

  function dateBar(key) {
    var iso = cur[key];
    return '<div class="mg-datebar"><button type="button" class="mg-nav" data-step="-1" aria-label="روز قبل">' + icon('chevron') + '</button>' +
      '<div class="mg-date"><b>' + esc(jlabel(iso)) + '</b>' + (iso === isoToday() ? '<i>امروز</i>' : '<button type="button" class="mg-today" data-today="1">برو به امروز</button>') + '</div>' +
      '<button type="button" class="mg-nav prev" data-step="1" aria-label="روز بعد">' + icon('chevron') + '</button></div>';
  }
  function kpi(ic, tone, val, label, sub) { return '<div class="mg-kpi t-' + tone + '"><span class="ic">' + icon(ic) + '</span><div><b>' + val + '</b><span>' + label + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div></div>'; }
  function spark(trend, h, w) {
    var pts = trend.map(function (t, i) { return { i: i, r: t.rate }; }), ok = pts.filter(function (p) { return p.r !== null; });
    if (ok.length < 2) return '<div class="mg-empty-chart">برای رسمِ روند، حضور و غیابِ چند روز لازم است.</div>';
    var X = function (i) { return 10 + i * ((w - 20) / (trend.length - 1)); }, Y = function (r) { return h - 18 - (r / 100) * (h - 34); };
    var d = ok.map(function (p, k) { return (k ? 'L' : 'M') + X(p.i).toFixed(1) + ' ' + Y(p.r).toFixed(1); }).join(' ');
    var area = d + ' L' + X(ok[ok.length - 1].i).toFixed(1) + ' ' + (h - 18) + ' L' + X(ok[0].i).toFixed(1) + ' ' + (h - 18) + ' Z';
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" class="mg-spark" role="img" aria-label="روند حضور ۱۴ روز اخیر"><defs><linearGradient id="mgG" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--p-sage)" stop-opacity=".35"/><stop offset="1" stop-color="var(--p-sage)" stop-opacity="0"/></linearGradient></defs>' +
      [0, 50, 100].map(function (g) { return '<line x1="10" x2="' + (w - 10) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" class="g"/><text x="' + (w - 6) + '" y="' + (Y(g) - 3) + '" text-anchor="end">' + fa(g) + '</text>'; }).join('') +
      '<path d="' + area + '" fill="url(#mgG)"/><path d="' + d + '" class="ln"/>' + ok.map(function (p) { return '<circle cx="' + X(p.i).toFixed(1) + '" cy="' + Y(p.r).toFixed(1) + '" r="3.2"><title>' + fa(p.r) + '٪</title></circle>'; }).join('') + '</svg>';
  }
  function ring(p, tone) { return '<span class="mg-ring ' + (tone || '') + '" style="--p:' + p + '"><b>' + fa(p) + '٪</b></span>'; }

  function fetchOverview(key, view, render) {
    var iso = cur[key] || (cur[key] = isoToday());
    view.innerHTML = '<div class="mg"><div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div></div>';
    api('insights', 'getManagementOverview', { dateStr: iso }).then(function (r) {
      if (!r.success) { view.innerHTML = H.emptyState('users', 'خطا', r.message || ''); return; }
      cache[key] = r; render(view, r);
      view.querySelectorAll('[data-step]').forEach(function (b) { b.addEventListener('click', function () { cur[key] = addDays(cur[key], +b.getAttribute('data-step')); fetchOverview(key, view, render); }); });
      var t = view.querySelector('[data-today]'); if (t) t.addEventListener('click', function () { cur[key] = isoToday(); fetchOverview(key, view, render); });
    }).catch(function (e) { view.innerHTML = H.emptyState('users', 'خطا در ارتباط با سرور', e.message || ''); });
  }

  /* ----------------------------- حضور و غیاب ----------------------------- */
  function renderAttendance(view, r) {
    var s = r.summary;
    view.innerHTML = '<div class="mg"><div class="section-head"><div><h1>حضور و غیاب</h1><p>وضعیتِ همه‌ی کلاس‌ها در یک نگاه</p></div></div>' + dateBar('attendance') +
      '<div class="mg-kpis">' + kpi('users', 'sage', fa(s.present), 'حاضر', 'از ' + fa(s.total) + ' دانش‌آموز') + kpi('calendar', 'coral', fa(s.absent), 'غایب') + kpi('hourglass', 'honey', fa(s.unrecorded), 'ثبت‌نشده', s.unrecorded ? 'منتظرِ ثبتِ معلم' : 'همه ثبت شده') + kpi('sprout', 'sky', s.rateToday === null ? '—' : fa(s.rateToday) + '٪', 'نرخِ حضورِ امروز', s.rate14 === null ? '' : 'میانگینِ ۱۴ روز: ' + fa(s.rate14) + '٪') + '</div>' +
      '<section class="mg-card"><h3>' + icon('calendar') + ' روندِ حضور — ۱۴ روزِ اخیر</h3>' + spark(r.trend, 150, 640) + '</section>' +
      '<div class="mg-grid">' + (r.classes.length ? r.classes.map(function (c) {
        var rec = c.present + c.late + c.absent + c.excused, p = pct(c.present + c.late, rec || 1);
        return '<article class="mg-class"><header>' + ring(rec ? p : 0, rec ? (p >= 85 ? '' : p >= 65 ? 'warn' : 'bad') : 'off') + '<div><b>' + esc(c.className) + '</b><small>' + (c.teacher ? 'معلم: ' + esc(c.teacher.name) : 'بدونِ معلم') + '</small></div></header>' +
          '<div class="mg-cnt"><span class="ok"><i></i>' + fa(c.present + c.late) + ' حاضر</span><span class="no"><i></i>' + fa(c.absent) + ' غایب</span>' + (c.excused ? '<span class="ex"><i></i>' + fa(c.excused) + ' موجه</span>' : '') + (c.unrecorded ? '<span class="un"><i></i>' + fa(c.unrecorded) + ' ثبت‌نشده</span>' : '') + '</div>' +
          (c.absentList.length ? '<ul class="mg-abs">' + c.absentList.map(function (a) { return '<li><b>' + esc(a.name) + '</b><span>' + esc(a.parentName) + '</span>' + tel(a.parentPhone) + '</li>'; }).join('') + '</ul>' : (rec ? '<p class="mg-allok">' + icon('checkCirc') + ' همه حاضرند</p>' : '<p class="mg-muted">هنوز حضور و غیابِ این کلاس ثبت نشده است.</p>')) + '</article>';
      }).join('') : H.emptyState('layers', 'کلاسی تعریف نشده', '')) + '</div></div>';
  }

  /* ---------------------------- گزارش‌های روزانه ---------------------------- */
  function renderDaily(view, r) {
    var s = r.summary, p = pct(s.reportsDone, s.total);
    view.innerHTML = '<div class="mg"><div class="section-head"><div><h1>گزارش‌های روزانه</h1><p>کدام کلاس گزارشِ امروز را ثبت کرده است؟</p></div></div>' + dateBar('dailyreport') +
      '<div class="mg-kpis">' + kpi('clipboard', 'sage', fa(s.reportsDone), 'گزارشِ ثبت‌شده', 'از ' + fa(s.total) + ' دانش‌آموز') + kpi('hourglass', 'honey', fa(Math.max(0, s.total - s.reportsDone)), 'در انتظارِ ثبت') + kpi('sprout', 'sky', fa(p) + '٪', 'پوششِ گزارش') + '</div>' +
      '<div class="mg-grid">' + r.classes.map(function (c) {
        var cp = pct(c.reportsDone, c.total), miss = c.reportsMissing.length;
        return '<article class="mg-class"><header>' + ring(cp, cp === 100 ? '' : cp >= 50 ? 'warn' : 'bad') + '<div><b>' + esc(c.className) + '</b><small>' + (c.teacher ? 'معلم: ' + esc(c.teacher.name) : 'بدونِ معلم') + '</small></div></header>' +
          '<div class="mg-bar"><i style="width:' + cp + '%"></i></div><div class="mg-cnt"><span class="ok"><i></i>' + fa(c.reportsDone) + ' ثبت شد</span><span class="un"><i></i>' + fa(miss) + ' مانده</span></div>' +
          (miss ? '<div class="mg-chips">' + c.reportsMissing.slice(0, 12).map(function (m) { return '<i>' + esc(m.name) + '</i>'; }).join('') + (miss > 12 ? '<i>+' + fa(miss - 12) + '</i>' : '') + '</div>' +
            (c.teacher && c.teacher.userId ? '<button type="button" class="btn btn-soft btn-sm mg-remind" data-rm="' + esc(c.teacher.userId) + '" data-cls="' + esc(c.className) + '" data-n="' + miss + '">' + icon('send') + ' یادآوری به ' + esc(c.teacher.name.split(' ')[0]) + '</button>' : '') : '<p class="mg-allok">' + icon('checkCirc') + ' گزارشِ همه ثبت شده</p>') + '</article>';
      }).join('') + '</div></div>';
    view.querySelectorAll('[data-rm]').forEach(function (b) {
      b.addEventListener('click', function () {
        b.disabled = true;
        var body = 'سلام؛ برای ' + fa(b.getAttribute('data-n')) + ' نفر از کودکانِ کلاسِ «' + b.getAttribute('data-cls') + '» هنوز گزارشِ روزانه ثبت نشده است. لطفاً تا پایانِ امروز ثبت بفرمایید. 🙏';
        api('messages', 'sendDirectMessage', { toUserId: b.getAttribute('data-rm'), body: body, priority: 'Normal' }).then(function (x) {
          if (x.success) { toast('یادآوری برای معلم ارسال شد.', 'success'); b.innerHTML = icon('checkCirc') + ' ارسال شد'; } else { b.disabled = false; toast(x.message || 'ارسال نشد', 'error'); }
        }).catch(function (e) { b.disabled = false; toast(e.message || 'خطا', 'error'); });
      });
    });
  }

  /* ----------------------------- آمار و تحلیل ----------------------------- */
  function renderInsights(view, r) {
    var s = r.summary, cap = r.classes.filter(function (c) { return c.capacity; });
    var sumCap = cap.reduce(function (a, c) { return a + c.capacity; }, 0), sumStu = cap.reduce(function (a, c) { return a + c.total; }, 0);
    var groups = [['absence', 'غیبتِ مکرر', 'coral'], ['nologin', 'ولیِ بدونِ ورود', 'honey']];
    view.innerHTML = '<div class="mg"><div class="section-head"><div><h1>آمار و تحلیل</h1><p>تصویرِ زنده‌ی مجموعه و مواردی که نیاز به توجه دارند</p></div></div>' + dateBar('insights') +
      '<div class="mg-kpis">' + kpi('users', 'sage', fa(s.total), 'دانش‌آموزِ فعال', fa(s.classes) + ' کلاس · ' + fa(s.teachers) + ' مربی') + kpi('calendar', 'sky', s.rate14 === null ? '—' : fa(s.rate14) + '٪', 'میانگینِ حضورِ ۱۴ روز') + kpi('clipboard', 'honey', fa(pct(s.reportsDone, s.total)) + '٪', 'پوششِ گزارشِ روز') + kpi('layers', 'lilac', sumCap ? fa(pct(sumStu, sumCap)) + '٪' : '—', 'اشغالِ ظرفیت', sumCap ? fa(sumStu) + ' از ' + fa(sumCap) + ' جا' : '') + '</div>' +
      '<div class="mg-two"><section class="mg-card"><h3>' + icon('calendar') + ' روندِ حضور</h3>' + spark(r.trend, 170, 560) + '</section>' +
      '<section class="mg-card"><h3>' + icon('layers') + ' ظرفیتِ کلاس‌ها</h3>' + (cap.length ? '<div class="mg-caps">' + cap.map(function (c) { var p = pct(c.total, c.capacity); return '<div class="mg-cap"><span>' + esc(c.className) + '</span><div class="mg-bar ' + (p >= 100 ? 'full' : p >= 85 ? 'near' : '') + '"><i style="width:' + Math.min(100, p) + '%"></i></div><b>' + fa(c.total) + '/' + fa(c.capacity) + '</b></div>'; }).join('') + '</div>' : '<p class="mg-muted">ظرفیتِ کلاس‌ها ثبت نشده است.</p>') + '</section></div>' +
      '<section class="mg-card"><h3>' + icon('shield') + ' نیازمندِ توجه <small>' + fa(r.risks.length) + ' مورد</small></h3>' + (r.risks.length ? groups.map(function (g) {
        var list = r.risks.filter(function (x) { return x.kind === g[0]; }); if (!list.length) return '';
        return '<div class="mg-rg t-' + g[2] + '"><h4>' + g[1] + ' <small>' + fa(list.length) + '</small></h4><ul>' + list.map(function (x) { return '<li><div><b>' + esc(x.name) + '</b><span>' + esc(x.className) + ' · ' + esc(x.detail) + '</span></div>' + tel(x.parentPhone) + '</li>'; }).join('') + '</ul></div>';
      }).join('') : '<p class="mg-allok">' + icon('checkCirc') + ' فعلاً موردِ نگران‌کننده‌ای نیست 🌱</p>') + '</section></div>';
  }

  function wrap(key, render) {
    var prev = H.ROUTES[key];
    H.ROUTES[key] = function (view) {
      var role = H.STATE.session.role;
      if (role === 'Manager' || role === 'Founder') return fetchOverview(key, view, render);
      return prev ? prev(view) : null;
    };
  }
  wrap('attendance', renderAttendance); wrap('dailyreport', renderDaily); wrap('insights', renderInsights);
  if (H.PAGE_META) { H.PAGE_META.insights = ['آمار و تحلیل', 'شاخص‌ها و مواردِ نیازمندِ توجه']; }
})();
