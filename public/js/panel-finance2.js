/* ==========================================================================
 *  panel-finance2.js — مرکزِ مالی (بخشِ ۲ از ۲)
 *  درخواست‌های پرداخت، حقوقِ معلمان/مدیران، هزینه‌ها، سایر درآمدها و تنظیماتِ درگاه/کارت.
 *  باید بعد از panel-finance.js لود شود (به window.HanaFin وصل می‌شود).
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel, U = window.HanaUI, J = window.HanaJ, F = window.HanaFin;
  if (!H || !U || !J || !F) return;
  var api = H.api, esc = H.escapeHtml, fa = H.fa, qs = H.qs, money = H.money, toast = H.toast, v = F.v, ico = F.ico, loading = F.loading, fail = F.fail, again = F.again, short = F.short;
  function field(id, label, inner, cls) { return '<div class="field' + (cls ? ' ' + cls : '') + '">' + '<label>' + label + '</label>' + inner + '</div>'; }
  function monthOptions(sel, span) {
    var cur = J.currentMonthKey(), out = '';
    for (var i = -(span || 14); i <= 2; i++) { var k = J.shiftMonth(cur, i); out += '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + J.monthLabel(k) + '</option>'; }
    return out;
  }

  /* ---------- ناوبریِ ماهِ شمسی ---------- */
  function monthNavHtml(id, key, allowAll) {
    return '<div class="fl-mnav" id="' + id + '"><button type="button" data-d="-1" aria-label="ماه قبل">' + H.icon('chevron') + '</button>' +
      '<div class="lbl">' + (key ? J.monthLabel(key) : 'همه‌ی زمان‌ها') + '</div><button type="button" data-d="1" aria-label="ماه بعد" class="nx">' + H.icon('chevron') + '</button>' +
      '<button type="button" class="now" data-d="0">ماهِ جاری</button>' + (allowAll ? '<button type="button" class="all' + (key ? '' : ' on') + '" data-d="all">همه</button>' : '') + '</div>';
  }
  function wireMonthNav(id, getKey, setKey) {
    qs(id).addEventListener('click', function (e) {
      var b = e.target.closest('[data-d]'); if (!b) return; var d = b.getAttribute('data-d'), k = getKey();
      if (d === 'all') setKey(''); else if (d === '0') setKey(J.currentMonthKey()); else setKey(J.shiftMonth(k || J.currentMonthKey(), Number(d)));
    });
  }

  /* ============================== درخواست‌های پرداخت ============================== */
  F.tabs.requests = function (body) {
    loading(body);
    api('payments', 'getPaymentRequestsForReview', {}).then(function (d) {
      if (!d.success) return fail(body, d.message);
      var pend = d.pending, rev = d.reviewed;
      var STC = { Approved: ['sage', 'تأییدشده'], Rejected: ['coral', 'ردشده'] };
      body.innerHTML =
        '<div class="hs-stats c3">' + U.stat('inbox', 'honey', fa(pend.length), 'منتظرِ تأیید', short(pend.reduce(function (s, r) { return s + r.amount; }, 0)) + ' تومان') +
          U.stat('checkCirc', 'sage', fa(rev.filter(function (r) { return r.status === 'Approved'; }).length), 'تأییدشده (اخیر)') + U.stat('x', 'coral', fa(rev.filter(function (r) { return r.status === 'Rejected'; }).length), 'ردشده (اخیر)') + '</div>' +
        '<h3 class="fl-h3">در انتظارِ بررسی</h3>' +
        (pend.length ? '<div class="fl-reqs">' + pend.map(function (r) { return reqCard(r, true); }).join('') + '</div>' : H.emptyState('checkCirc', 'درخواستِ بازی وجود ندارد', 'وقتی ولی پرداختِ کارت‌به‌کارت ثبت کند این‌جا می‌آید.')) +
        (rev.length ? '<h3 class="fl-h3">بررسی‌شده‌های اخیر</h3><div class="fl-reqs compact">' + rev.map(function (r) { return reqCard(r, false); }).join('') + '</div>' : '');
      body.querySelectorAll('[data-rev]').forEach(function (b) { b.addEventListener('click', function () { reviewModal(b.getAttribute('data-id'), b.getAttribute('data-rev'), pend.concat(rev)); }); });
      body.querySelectorAll('[data-rcp]').forEach(function (b) { b.addEventListener('click', function () { showReceipt(b.getAttribute('data-rcp')); }); });
      body.querySelectorAll('[data-go]').forEach(function (a) { a.addEventListener('click', function () { location.hash = '#/finance/student/' + encodeURIComponent(a.getAttribute('data-go')); }); });
      function reqCard(r, actions) {
        var st = STC[r.status];
        return '<article class="fl-req' + (actions ? ' pend' : '') + '"><div class="hd"><div><b class="am">' + money(r.amount) + '</b><a class="nm" data-go="' + r.studentId + '">' + v(r.studentName) + '</a></div>' +
          (st ? '<span class="hs-chip" data-tone="' + st[0] + '">' + st[1] + '</span>' : '<span class="hs-chip" data-tone="honey">جدید</span>') + '</div>' +
          '<div class="mt"><span class="hs-chip" data-tone="' + (r.method === 'CardToCard' ? 'sky' : 'lilac') + '">' + v(r.methodLabel) + '</span><span>ثبت: ' + fa(r.submittedAtJ) + '</span>' + (r.paidDateJ ? '<span>واریز: ' + fa(r.paidDateJ) + '</span>' : '') + (r.trackingRef ? '<span class="num-ltr">پیگیری: ' + fa(v(r.trackingRef)) + '</span>' : '') + '</div>' +
          (r.allocations && r.allocations.length ? '<div class="al"><small>بابت:</small>' + r.allocations.map(function (a) { return '<span class="hs-chip" data-tone="sage">' + v(a.title) + ' · ' + money(a.amount) + '</span>'; }).join('') + '</div>' : '') +
          (r.note ? '<div class="nt">' + v(r.note) + '</div>' : '') + (r.reviewNote ? '<div class="nt rv">بررسی: ' + v(r.reviewNote) + (r.reviewedBy ? ' — ' + v(r.reviewedBy) : '') + '</div>' : '') +
          '<div class="ac">' + ((r.hasReceiptImage || r.receiptUrl) ? '<button type="button" class="btn btn-outline btn-sm" data-rcp="' + r.id + '">' + H.icon('image') + ' رسید</button>' : '') +
          (actions ? '<button type="button" class="btn btn-primary btn-sm" data-id="' + r.id + '" data-rev="Approve">' + H.icon('checkCirc') + ' تأیید</button><button type="button" class="btn btn-danger-solid btn-sm" data-id="' + r.id + '" data-rev="Reject">رد</button>'
            : (r.status === 'Rejected' ? '<button type="button" class="btn btn-outline btn-sm" data-id="' + r.id + '" data-rev="Approve">تأییدِ مجدد</button>' : '<button type="button" class="btn btn-outline btn-sm" data-id="' + r.id + '" data-rev="Reject">برگشت (رد)</button>')) + '</div></article>';
      }
    }).catch(function (e) { fail(body, e.message); });
  };
  function reviewModal(id, decision, all) {
    var r = all.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    var ok = decision === 'Approve';
    H.openModal({
      title: ok ? 'تأییدِ پرداخت' : 'ردِ پرداخت', subtitle: r.studentName + ' — ' + money(r.amount),
      body: '<form id="rvForm" novalidate>' + (ok ? '<div class="fl-hint good">با تأیید، یک ردیفِ پرداخت با تاریخِ ' + (r.paidDateJ ? fa(r.paidDateJ) : 'امروز') + ' ساخته می‌شود' + (r.allocations.length ? ' و مبلغ روی اقساطِ انتخابیِ ولی می‌نشیند.' : ' و به‌ترتیبِ سررسید روی اقساط اعمال می‌شود.') + '</div>' : '<div class="fl-hint">دلیلِ رد برای ولی نمایش داده می‌شود.</div>') +
        field('', ok ? 'یادداشت (اختیاری)' : 'دلیل', '<input type="text" id="rv_note" placeholder="' + (ok ? '' : 'مثلاً رسید خوانا نیست') + '">') +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn ' + (ok ? 'btn-primary' : 'btn-danger-solid') + '">' + (ok ? 'تأیید و ثبت' : 'رد کردن') + '</button></div></form>'
    });
    qs('rvForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('payments', 'reviewPaymentRequest', { requestId: id, decision: decision, reviewNote: qs('rv_note').value.trim() }).then(function (res) {
        if (!res.success) return H.modalMsg(res.message); H.closeModal(); toast(res.message, 'success'); H.refreshBootstrap().then(again);
      });
    });
  }
  function showReceipt(id) {
    api('payments', 'getPaymentRequestReceipt', { requestId: id }).then(function (r) {
      if (!r.success || !r.url) return toast(r.message || 'رسیدی پیوست نشده.', 'error');
      H.openModal({ title: 'تصویرِ رسید', body: '<div class="fl-receipt-img"><img alt="رسید" src="' + esc(r.url) + '"></div>' });
    });
  }

  /* ============================== حقوقِ معلمان و مدیران ============================== */
  var pay = { Teacher: { monthKey: J.currentMonthKey() }, Manager: { monthKey: J.currentMonthKey() } };
  var PAY_ST = { paid: ['sage', 'پرداخت‌شده'], partial: ['honey', 'پرداخت جزئی'], unpaid: ['coral', 'پرداخت‌نشده'], nosalary: ['gray', 'حقوق تعریف نشده'] };
  function renderPayroll(body, type) {
    var st = pay[type]; loading(body);
    api('finance', 'getPayrollBoard', { payeeType: type, monthKey: st.monthKey }).then(function (d) {
      if (!d.success) return fail(body, d.message);
      var s = d.summary, label = type === 'Manager' ? 'مدیر' : 'معلم';
      body.innerHTML =
        '<div class="hs-stats">' + U.stat('wallet', 'sky', short(s.expected), 'حقوقِ توافقیِ ماه') + U.stat('checkCirc', 'sage', short(s.paid), 'پرداخت‌شده', fa(s.paidCount) + ' نفر تسویه') +
          U.stat('hourglass', 'honey', short(s.remaining), 'مانده‌ی پرداخت', fa(s.unpaidCount) + ' نفر') + U.stat(type === 'Manager' ? 'shield' : 'userTie', 'lilac', fa(d.rows.length), label + 'ِ فعال') + '</div>' +
        '<div class="hs-bar">' + monthNavHtml('pyNav', st.monthKey, false) + '<div class="sp"></div><button type="button" class="btn btn-primary btn-sm" id="pyAdd">' + H.icon('plus') + ' ثبتِ پرداختِ حقوق</button></div>' +
        (d.rows.length ? '<div class="fl-staff">' + d.rows.map(function (r) {
          var t = PAY_ST[r.status], pct = r.monthlySalary ? Math.min(100, Math.round(r.paid / r.monthlySalary * 100)) : (r.paid ? 100 : 0);
          return '<article class="fl-st st-' + r.status + '"><div class="top">' + H.avatarHtml(r.name, r.imageUrl) + '<div class="t"><b>' + v(r.name) + '</b><small>' + v(r.sub) + '</small></div><span class="hs-chip" data-tone="' + t[0] + '">' + t[1] + '</span></div>' +
            U.progress(pct, r.status === 'paid' ? 'sage' : r.status === 'partial' ? 'honey' : 'coral') +
            '<div class="nums"><div><small>حقوق ماهانه</small><b>' + (r.monthlySalary ? money(r.monthlySalary) : '—') + '</b></div><div><small>پرداخت‌شده</small><b>' + money(r.paid) + '</b></div><div><small>مانده</small><b class="' + (r.remaining ? 'neg' : 'pos') + '">' + money(r.remaining) + '</b></div></div>' +
            '<div class="meta">' + (r.payDay ? '<span>روزِ پرداخت: ' + fa(r.payDay) + ' ام</span>' : '') + (r.lastPaidJ ? '<span>آخرین پرداخت: ' + fa(r.lastPaidJ) + '</span>' : '') + (r.bank ? '<span>' + v(r.bank) + '</span>' : '') + '</div>' +
            '<div class="ac"><button type="button" class="btn btn-primary btn-sm" data-pay="' + r.id + '">پرداخت حقوق</button><button type="button" class="btn btn-outline btn-sm" data-cfg="' + r.id + '">' + H.icon('settings') + ' تنظیمِ حقوق</button></div></article>';
        }).join('') + '</div>' : H.emptyState('users', label + 'ِ فعالی وجود ندارد', '')) +
        '<h3 class="fl-h3">پرداخت‌های ثبت‌شده — ' + d.monthLabel + '</h3><div class="hs-card" id="pyHist"></div>';
      wireMonthNav('pyNav', function () { return st.monthKey; }, function (k) { st.monthKey = k; renderPayroll(body, type); });
      qs('pyAdd').addEventListener('click', function () { salaryModal({ type: type, monthKey: st.monthKey, rows: d.rows }); });
      body.querySelectorAll('[data-pay]').forEach(function (b) { b.addEventListener('click', function () { salaryModal({ type: type, monthKey: st.monthKey, rows: d.rows, payeeId: b.getAttribute('data-pay') }); }); });
      body.querySelectorAll('[data-cfg]').forEach(function (b) { b.addEventListener('click', function () { contractModal(type, d.rows.filter(function (r) { return r.id === b.getAttribute('data-cfg'); })[0]); }); });
      api('finance', 'getSalariesList', { payeeType: type, monthKey: st.monthKey }).then(function (h) {
        var host = qs('pyHist'); if (!host) return;
        host.innerHTML = U.table([
          { label: 'نام', primary: true, render: function (r) { return '<b>' + v(r.payeeName) + '</b>'; } },
          { label: 'تاریخ', render: function (r) { return fa(r.dateJ); } },
          { label: 'پایه', cls: 'num', render: function (r) { return money(r.baseAmount); } },
          { label: 'پاداش / کسورات', render: function (r) { return (r.bonus ? '<span class="hs-money pos">+' + money(r.bonus) + '</span> ' : '') + (r.deduction ? '<span class="hs-money neg">−' + money(r.deduction) + '</span>' : '') || '—'; } },
          { label: 'خالصِ پرداختی', cls: 'num', render: function (r) { return '<b>' + money(r.amount) + '</b>'; } },
          { label: 'روش', render: function (r) { return v(r.method || '—'); } },
          { label: '', cls: 'act-cell', render: function (r) { return '<div class="act"><button type="button" class="hs-ib" data-slip="' + r.id + '" title="دانلودِ فیشِ حقوقی">' + H.icon('download') + '</button><button type="button" class="hs-ib" data-e="' + r.id + '" title="ویرایش">' + H.icon('pencil') + '</button><button type="button" class="hs-ib danger" data-x="' + r.id + '" title="حذف">' + H.icon('trash') + '</button></div>'; } }
        ], h.salaries || [], { icon: 'wallet', emptyTitle: 'پرداختی برای این ماه ثبت نشده' });
        host.querySelectorAll('[data-slip]').forEach(function (b) { b.addEventListener('click', function (e) { U.runDocAction(e.currentTarget, function () { return api('finance', 'generateSalaryPayslipPdf', { salaryId: b.getAttribute('data-slip') }); }); }); });
        host.querySelectorAll('[data-e]').forEach(function (b) { b.addEventListener('click', function () { salaryModal({ type: type, monthKey: st.monthKey, rows: d.rows, salary: h.salaries.filter(function (x) { return x.id === b.getAttribute('data-e'); })[0] }); }); });
        host.querySelectorAll('[data-x]').forEach(function (b) { b.addEventListener('click', function () {
          U.confirmBox({ title: 'حذفِ پرداختِ حقوق', text: 'این ردیف حذف می‌شود.', yes: 'حذف', danger: true }).then(function (ok) { if (ok) api('finance', 'deleteSalaryPayment', { salaryId: b.getAttribute('data-x') }).then(function (r) { toast(r.message, r.success ? 'success' : 'error'); again(); }); });
        }); });
      });
    }).catch(function (e) { fail(body, e.message); });
  }
  F.tabs['teachers-pay'] = function (body) { renderPayroll(body, 'Teacher'); };
  F.tabs['managers-pay'] = function (body) { renderPayroll(body, 'Manager'); };

  function salaryModal(o) {
    var s = o.salary, row = o.rows.filter(function (r) { return r.id === (s ? s.payeeId : o.payeeId); })[0];
    var pre = s ? s.baseAmount : (row ? (row.remaining || row.monthlySalary) : '');
    H.openModal({
      wide: true, title: s ? 'ویرایشِ پرداختِ حقوق' : 'ثبتِ پرداختِ حقوق', subtitle: row ? row.name : '',
      body: '<form id="slForm" novalidate>' + (s || o.payeeId ? '' : field('', (o.type === 'Manager' ? 'مدیر' : 'معلم') + ' *', '<select id="sl_payee"><option value="">انتخاب کنید…</option>' + o.rows.map(function (r) { return '<option value="' + r.id + '" data-r="' + (r.remaining || r.monthlySalary || 0) + '">' + v(r.name) + '</option>'; }).join('') + '</select>')) +
        '<div class="pp-fgrid c3">' + field('', 'حقوقِ پایه (تومان) *', '<input type="number" id="sl_base" class="num-ltr" value="' + pre + '">') + field('', 'پاداش / اضافه‌کار', '<input type="number" id="sl_bonus" class="num-ltr" value="' + (s ? s.bonus : '') + '">') + field('', 'کسورات (بیمه، مساعده…)', '<input type="number" id="sl_ded" class="num-ltr" value="' + (s ? s.deduction : '') + '">') +
        field('', 'بابتِ ماه', '<select id="sl_month">' + monthOptions(s ? s.forMonth : o.monthKey) + '</select>') + field('', 'تاریخِ پرداخت', '<input type="date" id="sl_date" value="' + (s ? J.iso(s.dateJ) : J.todayIso()) + '">') + field('', 'روش', '<select id="sl_method">' + F.METHODS.map(function (m) { return '<option' + (s && s.method === m ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select>') + '</div>' +
        '<div class="pp-fgrid c2">' + field('', 'کدِ پیگیری', '<input type="text" id="sl_ref" class="num-ltr" value="' + (s ? v(s.reference) : '') + '">') + field('', 'توضیح', '<input type="text" id="sl_note" value="' + (s ? v(s.note) : '') + '">') + '</div>' +
        '<div class="fl-sum" id="slNet"></div><div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ثبت</button></div></form>'
    });
    function net() { var n = (Number(qs('sl_base').value) || 0) + (Number(qs('sl_bonus').value) || 0) - (Number(qs('sl_ded').value) || 0); qs('slNet').innerHTML = '<span>خالصِ پرداختی: <b>' + money(n) + '</b></span>'; }
    ['sl_base', 'sl_bonus', 'sl_ded'].forEach(function (i) { qs(i).addEventListener('input', net); }); net();
    var ps = qs('sl_payee'); if (ps) ps.addEventListener('change', function () { var op = ps.options[ps.selectedIndex]; if (op && op.getAttribute('data-r')) { qs('sl_base').value = op.getAttribute('data-r'); net(); } });
    qs('slForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var body = { baseAmount: qs('sl_base').value, bonus: qs('sl_bonus').value, deduction: qs('sl_ded').value, forMonth: qs('sl_month').value, date: J.jstr(qs('sl_date').value), method: qs('sl_method').value, reference: qs('sl_ref').value.trim(), note: qs('sl_note').value.trim() }, call;
      if (s) { body.salaryId = s.id; call = api('finance', 'updateSalaryPayment', body); }
      else { body.payeeType = o.type; body.payeeId = o.payeeId || (ps && ps.value); if (!body.payeeId) return H.modalMsg('فرد را انتخاب کنید.'); call = api('finance', 'addSalaryPayment', body); }
      call.then(function (r) { if (!r.success) return H.modalMsg(r.message); H.closeModal(); toast(r.message, 'success'); again(); });
    });
  }
  function contractModal(type, r) {
    H.openModal({
      title: 'تنظیمِ حقوقِ ماهانه', subtitle: r.name,
      body: '<form id="ctForm" novalidate><div class="pp-fgrid c2">' + field('', 'حقوقِ ماهانه (تومان)', '<input type="number" id="ct_sal" class="num-ltr" value="' + (r.monthlySalary || '') + '">') + field('', 'روزِ پرداخت در ماه (۱ تا ۳۱)', '<input type="number" id="ct_day" class="num-ltr" value="' + (r.payDay || '') + '">') +
        field('', 'بانک', '<input type="text" id="ct_bank" value="' + v(r.bank) + '">') + field('', 'شماره شبا', '<input type="text" id="ct_sheba" class="num-ltr" value="' + v(r.sheba) + '" placeholder="IR…">') + '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ذخیره</button></div></form>'
    });
    qs('ctForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('people', 'saveStaffProfile', { payeeType: type, payeeId: r.id, profile: { monthlySalary: qs('ct_sal').value, payDay: qs('ct_day').value, bankName: qs('ct_bank').value, sheba: qs('ct_sheba').value } })
        .then(function (res) { if (!res.success) return H.modalMsg(res.message); H.closeModal(); toast(res.message, 'success'); again(); });
    });
  }

  /* ============================== هزینه‌ها و سایر درآمدها ============================== */
  var CFG = {
    expenses: { title: 'هزینه', plural: 'هزینه‌ها', list: 'getExpensesList', key: 'expenses', add: 'addExpense', upd: 'updateExpense', del: 'deleteExpense', idf: 'expenseId', who: 'payee', whoLabel: 'پرداخت‌شده به', tone: 'coral', ic: 'box' },
    income: { title: 'درآمد', plural: 'سایر درآمدها', list: 'getIncomeList', key: 'incomes', add: 'addOtherIncome', upd: 'updateOtherIncome', del: 'deleteOtherIncome', idf: 'incomeId', who: 'source', whoLabel: 'دریافت‌شده از', tone: 'sage', ic: 'plus' }
  };
  var lf = { expenses: { monthKey: J.currentMonthKey(), category: 'all', q: '' }, income: { monthKey: J.currentMonthKey(), category: 'all', q: '' } };
  function renderCash(body, kind) {
    var c = CFG[kind], st = lf[kind]; loading(body);
    api('finance', c.list, { monthKey: st.monthKey, category: st.category, q: st.q }).then(function (d) {
      if (!d.success) return fail(body, d.message);
      var rows = d[c.key] || [], top = d.byCategory[0];
      body.innerHTML =
        '<div class="hs-stats c3">' + U.stat(c.ic, c.tone, short(d.total), 'جمعِ ' + c.plural, st.monthKey ? J.monthLabel(st.monthKey) : 'همه‌ی زمان‌ها') + U.stat('layers', 'sky', fa(d.count), 'تعدادِ ردیف') + U.stat('tag', 'honey', top ? v(top.category) : '—', 'پرهزینه‌ترین دسته', top ? money(top.amount) : '') + '</div>' +
        '<div class="hs-bar">' + monthNavHtml('csNav', st.monthKey, true) + '<div class="sp"></div><button type="button" class="btn btn-primary btn-sm" id="csAdd">' + H.icon('plus') + ' ثبتِ ' + c.title + '</button></div>' +
        '<div class="hs-bar"><div class="hs-search-in">' + H.icon('search') + '<input type="search" id="csQ" placeholder="جست‌وجو در عنوان، توضیح و طرفِ حساب…" value="' + v(st.q) + '"></div>' +
          '<div class="fl-cats" id="csCats"><button type="button" data-c="all" class="' + (st.category === 'all' ? 'on' : '') + '">همه</button>' + d.categories.map(function (k) { return '<button type="button" data-c="' + v(k) + '" class="' + (st.category === k ? 'on' : '') + '">' + v(k) + '</button>'; }).join('') + '</div></div>' +
        (d.byCategory.length > 1 ? '<div class="hs-card"><div class="hs-card-b">' + F.hbars(d.byCategory.map(function (x) { return { label: x.category, amount: x.amount }; })) + '</div></div>' : '') +
        '<div class="hs-card" id="csList"></div>';
      qs('csList').innerHTML = U.table([
        { label: 'عنوان', primary: true, render: function (r) { return '<b>' + v(r.title) + '</b>' + (r.note ? '<small class="fl-sub">' + v(r.note) + '</small>' : ''); } },
        { label: 'دسته', render: function (r) { return '<span class="hs-chip" data-tone="gray">' + v(r.category) + '</span>'; } },
        { label: c.whoLabel, render: function (r) { return v(r[c.who] || '—'); } },
        { label: 'تاریخ', render: function (r) { return fa(r.dateJ); } },
        { label: 'روش', render: function (r) { return v(r.payMethod || '—'); } },
        { label: 'مبلغ', cls: 'num', render: function (r) { return '<b class="hs-money ' + (kind === 'income' ? 'pos' : 'neg') + '">' + money(r.amount) + '</b>'; } },
        { label: '', cls: 'act-cell', render: function (r) { return '<div class="act"><button type="button" class="hs-ib" data-e="' + r.id + '" title="ویرایش">' + H.icon('pencil') + '</button><button type="button" class="hs-ib danger" data-x="' + r.id + '" title="حذف">' + H.icon('trash') + '</button></div>'; } }
      ], rows, { icon: c.ic, emptyTitle: 'ردیفی ثبت نشده', emptySub: 'با دکمه‌ی «ثبتِ ' + c.title + '» شروع کنید.' });
      wireMonthNav('csNav', function () { return st.monthKey; }, function (k) { st.monthKey = k; renderCash(body, kind); });
      qs('csCats').addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (b) { st.category = b.getAttribute('data-c'); renderCash(body, kind); } });
      var qi = qs('csQ'); qi.addEventListener('input', H.debounce(function () { st.q = qi.value; renderCash(body, kind); setTimeout(function () { var el = qs('csQ'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 0); }, 350));
      qs('csAdd').addEventListener('click', function () { cashModal(kind, null, d); });
      qs('csList').querySelectorAll('[data-e]').forEach(function (b) { b.addEventListener('click', function () { cashModal(kind, rows.filter(function (r) { return r.id === b.getAttribute('data-e'); })[0], d); }); });
      qs('csList').querySelectorAll('[data-x]').forEach(function (b) { b.addEventListener('click', function () {
        U.confirmBox({ title: 'حذفِ ' + c.title, text: 'این ردیف حذف می‌شود.', yes: 'حذف', danger: true }).then(function (ok) { if (ok) { var p = {}; p[c.idf] = b.getAttribute('data-x'); api('finance', c.del, p).then(function (r) { toast(r.message, r.success ? 'success' : 'error'); again(); }); } });
      }); });
    }).catch(function (e) { fail(body, e.message); });
  }
  F.tabs.expenses = function (body) { renderCash(body, 'expenses'); };
  F.tabs.income = function (body) { renderCash(body, 'income'); };

  function cashModal(kind, r, d) {
    var c = CFG[kind], e = !!r; r = r || {};
    H.openModal({
      wide: true, title: (e ? 'ویرایشِ ' : 'ثبتِ ') + c.title,
      body: '<form id="csForm" novalidate><div class="pp-fgrid c2">' + field('', 'عنوان *', '<input type="text" id="cs_title" value="' + v(r.title) + '">') + field('', 'مبلغ (تومان) *', '<input type="number" id="cs_amount" class="num-ltr" value="' + (r.amount || '') + '">') +
        field('', 'دسته', '<select id="cs_cat">' + d.categories.map(function (k) { return '<option' + (k === r.category ? ' selected' : '') + '>' + v(k) + '</option>'; }).join('') + '</select>') + field('', 'تاریخ (شمسی)', '<input type="date" id="cs_date" value="' + (r.dateJ ? J.iso(r.dateJ) : J.todayIso()) + '">') +
        field('', c.whoLabel, '<input type="text" id="cs_who" value="' + v(r[c.who]) + '">') + field('', 'روش', '<select id="cs_method"><option value="">—</option>' + d.payMethods.map(function (m) { return '<option' + (m === r.payMethod ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select>') +
        field('', 'کدِ پیگیری / شماره فاکتور', '<input type="text" id="cs_ref" class="num-ltr" value="' + v(r.reference) + '">') + field('', 'توضیح', '<input type="text" id="cs_note" value="' + v(r.note) + '">') + '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">' + (e ? 'ذخیره' : 'ثبت') + '</button></div></form>'
    });
    qs('csForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var b = { title: qs('cs_title').value.trim(), amount: qs('cs_amount').value, category: qs('cs_cat').value, date: J.jstr(qs('cs_date').value), payMethod: qs('cs_method').value, reference: qs('cs_ref').value.trim(), note: qs('cs_note').value.trim() };
      b[c.who] = qs('cs_who').value.trim(); if (e) b[c.idf] = r.id;
      api('finance', e ? c.upd : c.add, b).then(function (res) { if (!res.success) return H.modalMsg(res.message); H.closeModal(); toast(res.message, 'success'); again(); });
    });
  }

  /* ============================== تراکنش‌های آنلاین (زرین‌پال / پی‌پینگ) ============================== */
  var ONLINE_ST = { Pending: ['honey', 'در انتظارِ بازگشتِ کاربر'], Verifying: ['honey', 'در حالِ تاییدِ نهایی'], Verified: ['sage', 'موفق'], VerifyFailed: ['coral', 'ناموفق نزدِ درگاه'], Cancelled: ['gray', 'لغوشده/ناموفق در بانک'], CancelledByUser: ['gray', 'لغوِ کاربر'] };
  var ol = { gateway: 'all', status: 'all', q: '' };
  F.tabs.online = function (body) {
    loading(body);
    api('payments', 'getOnlineTransactions', { gateway: ol.gateway, status: ol.status, q: ol.q }).then(function (d) {
      if (!d.success) return fail(body, d.message);
      var s = d.summary;
      body.innerHTML =
        '<div class="hs-stats">' + U.stat('checkCirc', 'sage', fa(s.verified), 'موفق') + U.stat('link', 'honey', fa(s.pending), 'در جریان') +
          U.stat('wifi-off', 'coral', fa(s.failed), 'ناموفقِ نزدِ درگاه', s.failedAmount ? money(s.failedAmount) : '') + U.stat('x', 'gray', fa(s.cancelled), 'لغوشده') + '</div>' +
        (s.failed ? '<div class="fl-hint" style="margin-bottom:12px">تراکنشِ «ناموفق نزدِ درگاه» یعنی ممکن است مبلغ از حسابِ ولی کسر شده باشد ولی در سامانه ثبت نشده — لازم است با ولی یا درگاه پیگیری شود؛ تا ۷۲ ساعت به‌صورتِ خودکار بازمی‌گردد.</div>' : '') +
        '<div class="hs-bar"><div class="hs-search-in">' + H.icon('search') + '<input type="search" id="olQ" placeholder="نامِ دانش‌آموز یا کدِ پیگیری…" value="' + v(ol.q) + '"></div>' +
          '<select class="select-chip" id="olGw"><option value="all">همه‌ی درگاه‌ها</option><option value="Zarinpal"' + (ol.gateway === 'Zarinpal' ? ' selected' : '') + '>زرین‌پال</option><option value="Payping"' + (ol.gateway === 'Payping' ? ' selected' : '') + '>پی‌پینگ</option></select>' +
          '<select class="select-chip" id="olSt"><option value="all">همه‌ی وضعیت‌ها</option>' + Object.keys(ONLINE_ST).map(function (k) { return '<option value="' + k + '"' + (ol.status === k ? ' selected' : '') + '>' + ONLINE_ST[k][1] + '</option>'; }).join('') + '</select></div>' +
        '<div class="hs-card" id="olList"></div>';
      qs('olList').innerHTML = U.table([
        { label: 'دانش‌آموز', primary: true, render: function (r) { return '<a href="#/finance/student/' + encodeURIComponent(r.studentId) + '">' + v(r.studentName) + '</a>'; } },
        { label: 'درگاه', render: function (r) { return '<span class="hs-chip" data-tone="' + (r.gateway === 'Zarinpal' ? 'lilac' : 'sky') + '">' + v(r.gatewayLabel) + '</span>'; } },
        { label: 'مبلغ', cls: 'num', render: function (r) { return money(r.amount); } },
        { label: 'تاریخ', render: function (r) { return fa(r.createdAtJ); } },
        { label: 'کدِ پیگیری / کارت', render: function (r) { return [r.refId, r.cardPan].filter(Boolean).map(function (x) { return '<span class="num-ltr">' + fa(v(x)) + '</span>'; }).join(' · ') || '—'; } },
        { label: 'وضعیت', render: function (r) { return '<span class="hs-chip" data-tone="' + r.statusInfo[0] + '">' + v(r.statusInfo[1]) + '</span>' + (r.errorMessage ? '<small class="fl-sub">' + v(r.errorMessage) + '</small>' : ''); } }
      ], d.items, { icon: 'link', emptyTitle: 'تراکنشِ آنلاینی ثبت نشده' });
      var qi = qs('olQ'); qi.addEventListener('input', H.debounce(function () { ol.q = qi.value; F.tabs.online(body); }, 300));
      qs('olGw').addEventListener('change', function (e) { ol.gateway = e.target.value; F.tabs.online(body); });
      qs('olSt').addEventListener('change', function (e) { ol.status = e.target.value; F.tabs.online(body); });
    }).catch(function (e) { fail(body, e.message); });
  };

  /* ============================== درگاه و کارت ============================== */
  F.tabs.settings = function (body) {
    loading(body);
    api('payments', 'getPaymentSettings', {}).then(function (s) {
      if (!s.success) return fail(body, s.message);
      var cb = location.origin + '/zarinpal/callback';
      body.innerHTML =
        '<form id="gwForm" novalidate class="fl-gw">' +
          '<section class="hs-card"><div class="hs-card-h"><div><h3>' + F.ico('card') + ' کارت‌به‌کارت</h3><p>این اطلاعات در پنلِ اولیا به‌همراهِ دکمه‌ی «کپی» نمایش داده می‌شود.</p></div></div><div class="hs-card-b"><div class="pp-fgrid c3">' +
            field('', 'شماره‌ی کارت', '<input type="text" id="gw_card" class="num-ltr" inputmode="numeric" value="' + v(s.cardNumber) + '" placeholder="6037 9975 …">') + field('', 'نامِ صاحبِ کارت', '<input type="text" id="gw_holder" value="' + v(s.cardHolder) + '">') + field('', 'بانک', '<input type="text" id="gw_bank" value="' + v(s.bankName) + '">') + '</div></div></section>' +
          '<section class="hs-card"><div class="hs-card-h"><div><h3>' + F.ico('link') + ' درگاهِ آنلاین — زرین‌پال</h3><p>' + (s.zarinpalEnabled ? '<span class="hs-chip" data-tone="sage">فعال</span>' : '<span class="hs-chip" data-tone="gray">غیرفعال</span>') + (s.zarinpalSandbox ? ' <span class="hs-chip" data-tone="honey">حالتِ آزمایشی</span>' : '') + '</p></div></div><div class="hs-card-b"><div class="pp-fgrid c2">' +
            field('', 'مرچنت‌کد (۳۶ کاراکتر)', '<input type="text" id="gw_zp" class="num-ltr" value="' + v(s.zarinpalMerchant) + '" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx">') +
            field('', 'حالتِ آزمایشی', '<label class="fl-switch"><input type="checkbox" id="gw_sb"' + (s.zarinpalSandbox ? ' checked' : '') + '><i></i><span>پرداخت‌ها واقعی نیستند (برای تست)</span></label>') + '</div>' +
            '<div class="fl-hint">آدرسِ بازگشتِ درگاه (به‌صورتِ خودکار ارسال می‌شود؛ دامنه‌ی سایت باید در پنلِ زرین‌پال تأیید شده باشد):<br><code class="num-ltr" id="gwCb">' + esc(cb) + '</code> <button type="button" class="hs-ib" id="gwCopy" title="کپی">' + F.ico('copy') + '</button></div></div></section>' +
          '<section class="hs-card"><div class="hs-card-h"><div><h3>سایرِ روش‌ها (اختیاری)</h3><p>پی‌پینگ یا لینکِ ثابتِ پرداخت</p></div></div><div class="hs-card-b"><div class="pp-fgrid c2">' +
            field('', 'توکنِ API پی‌پینگ', '<input type="text" id="gw_pp" class="num-ltr" value="' + v(s.paypingApiToken) + '">') + field('', 'لینکِ ثابتِ پرداخت آنلاین', '<input type="text" id="gw_url" class="num-ltr" value="' + v(s.onlineUrl) + '" placeholder="https://…">') + '</div></div></section>' +
          '<div class="modal-actions" style="justify-content:flex-start"><button type="submit" class="btn btn-primary">ذخیره‌ی تنظیمات</button></div></form>';
      qs('gwCopy').addEventListener('click', function () { if (navigator.clipboard) navigator.clipboard.writeText(cb).then(function () { toast('کپی شد.', 'success'); }); });
      qs('gwForm').addEventListener('submit', function (e) {
        e.preventDefault();
        api('payments', 'savePaymentSettings', { cardNumber: qs('gw_card').value.trim(), cardHolder: qs('gw_holder').value.trim(), bankName: qs('gw_bank').value.trim(), zarinpalMerchant: qs('gw_zp').value.trim(), zarinpalSandbox: qs('gw_sb').checked, paypingApiToken: qs('gw_pp').value.trim(), onlineUrl: qs('gw_url').value.trim() })
          .then(function (r) { toast(r.message, r.success ? 'success' : 'error'); if (r.success) again(); });
      });
    }).catch(function (e) { fail(body, e.message); });
  };
})();
