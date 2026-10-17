/* ==========================================================================
 *  panel-mypayslip.js — «فیش‌های حقوقیِ من» (خودسرویس برایِ معلم)
 *  فهرستِ فیش‌های صادرشده برایِ خودِ کاربر + دانلودِ PDFِ هرکدام.
 *  از همان api/format/آیکن‌های مشترکِ پنل استفاده می‌کند (H = HanaPanel, U = HanaUI).
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel, U = window.HanaUI;
  if (!H || !U) return;
  var api = H.api, esc = H.escapeHtml, fa = H.fa, qs = H.qs, money = H.money, toast = H.toast;
  function v(s) { return esc(s == null ? '' : String(s)); }

  H.ROUTES.mypayslip = function (view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    api('teacher', 'getMyPayslips', {}).then(function (res) {
      if (!res.success) { view.innerHTML = '<div class="empty-state">' + H.icon('box') + '<b>' + v(res.message || 'خطا در دریافتِ فیش‌های حقوقی') + '</b></div>'; return; }
      var rows = res.salaries || [];
      var last = rows[0];

      view.innerHTML =
        (last
          ? '<section class="ps-hero"><div class="ps-hero-l"><span>خالصِ پرداختیِ آخرین فیش</span><b>' + money(last.amount) + '</b>' +
            '<div class="ps-hero-chips"><span class="ps-c">بابتِ ' + v(last.forMonthLabel || '—') + '</span>' + (last.dateJ ? '<span class="ps-c">' + H.icon('calendar') + ' ' + fa(last.dateJ) + '</span>' : '') + '</div></div>' +
            '<div class="ps-hero-r"><button type="button" class="btn btn-primary btn-sm" data-slip="' + last.id + '">' + H.icon('download') + ' دانلودِ همین فیش</button></div></section>'
          : '') +
        '<h3 class="fl-h3">تاریخچه‌ی فیش‌های حقوقی</h3>' +
        '<div class="hs-card" id="mpList"></div>';

      var host = qs('mpList');
      host.innerHTML = U.table([
        { label: 'ماه', primary: true, render: function (r) { return '<b>' + v(r.forMonthLabel) + '</b>'; } },
        { label: 'تاریخِ پرداخت', render: function (r) { return fa(r.dateJ); } },
        { label: 'پایه', cls: 'num', render: function (r) { return money(r.baseAmount); } },
        { label: 'پاداش / کسورات', render: function (r) { return (r.bonus ? '<span class="hs-money pos">+' + money(r.bonus) + '</span> ' : '') + (r.deduction ? '<span class="hs-money neg">−' + money(r.deduction) + '</span>' : '') || '—'; } },
        { label: 'خالصِ پرداختی', cls: 'num', render: function (r) { return '<b>' + money(r.amount) + '</b>'; } },
        { label: '', cls: 'act-cell', render: function (r) { return '<div class="act"><button type="button" class="hs-ib" data-slip="' + r.id + '" title="دانلودِ فیشِ حقوقی">' + H.icon('download') + '</button></div>'; } }
      ], rows, { icon: 'wallet', emptyTitle: 'هنوز فیشی برایِ شما صادر نشده' });

      view.querySelectorAll('[data-slip]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          U.runDocAction(e.currentTarget, function () { return api('teacher', 'generateMyPayslipPdf', { salaryId: b.getAttribute('data-slip') }); });
        });
      });
    }).catch(function (e) { view.innerHTML = '<div class="empty-state">' + H.icon('box') + '<b>' + v(e.message) + '</b></div>'; });
  };
})();
