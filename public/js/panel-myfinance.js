/* ==========================================================================
 *  panel-myfinance.js — «شهریه‌ی من» در پنلِ اولیا
 *  انتخابِ یک یا چند قسط (یا مبلغِ دلخواه) و پرداختِ آنلاین (زرین‌پال) یا کارت‌به‌کارت با ثبتِ رسید.
 *  باید بعد از panel-finance.js لود شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel, U = window.HanaUI, J = window.HanaJ, F = window.HanaFin;
  if (!H || !U || !J || !F) return;
  var api = H.api, esc = H.escapeHtml, fa = H.fa, qs = H.qs, money = H.money, toast = H.toast, v = F.v, ico = F.ico;
  var orig = H.ROUTES.myfinance;
  var mf = { child: '', mode: 'pick', sel: {}, custom: '' };

  H.ROUTES.myfinance = function (view) {
    if (H.STATE.session.role !== 'Parent') return orig ? orig(view) : undefined;
    load(view);
  };

  function load(view) {
    F.loading(view);
    api('finance', 'getMyChildrenFinanceSummary', mf.child ? { detailStudentId: mf.child } : {}).then(function (res) {
      if (!res.success) return F.fail(view, res.message);
      var kids = res.children || [];
      if (!kids.length) return (view.innerHTML = H.emptyState('wallet', 'فرزندی به حسابِ شما متصل نیست', ''));
      if (!mf.child || !kids.some(function (k) { return k.id === mf.child; })) { mf.child = (res.detail && res.detail.studentId) || kids[0].id; if (!res.detail || res.detail.studentId !== mf.child) return load(view); }
      Promise.all([
        api('installments', 'getMyInstallmentSchedule', { studentId: mf.child }),
        api('payments', 'getPaymentSettings', {}),
        api('payments', 'getMyPaymentRequests', { studentId: mf.child })
      ]).then(function (r) { draw(view, res, r[0], r[1], r[2]); }).catch(function (e) { F.fail(view, e.message); });
    }).catch(function (e) { F.fail(view, e.message); });
  }

  function draw(view, res, sch, gw, reqs) {
    var kids = res.children, kid = kids.filter(function (k) { return k.id === mf.child; })[0] || kids[0];
    var items = (sch.items || []).filter(function (i) { return i.remaining > 0; });
    var totalRem = items.reduce(function (s, i) { return s + i.remaining; }, 0);
    var overdue = items.filter(function (i) { return i.daysLate > 0; });
    var next = items.filter(function (i) { return i.level !== 'nodate'; }).sort(function (a, b) { return (a.daysLate > 0 ? -1e6 + (-a.daysLate) : -a.daysLate) - (b.daysLate > 0 ? -1e6 + (-b.daysLate) : -b.daysLate); })[0] || items[0];
    var pct = sch.totalCharged ? Math.round(sch.totalPaid / sch.totalCharged * 100) : 0;
    var canOnline = gw.zarinpalEnabled || gw.paypingEnabled, canCard = !!gw.cardNumber;
    var hasWay = canOnline || canCard;
    // انتخاب‌ها را با اقساطِ فعلی هم‌خوان کن
    Object.keys(mf.sel).forEach(function (k) { var it = items.filter(function (i) { return i.id === k; })[0]; if (!it) delete mf.sel[k]; else if (mf.sel[k] > it.remaining) mf.sel[k] = it.remaining; });

    view.innerHTML =
      '<div class="section-head"><div><h1>شهریه‌ی من</h1><p>اقساط را انتخاب کنید و همین‌جا پرداخت کنید</p></div></div>' +
      (kids.length > 1 ? '<div class="pd-child-switch">' + kids.map(function (c) { return '<button type="button" class="pd-child-chip' + (c.id === mf.child ? ' active' : '') + '" data-child="' + c.id + '">' + H.avatarHtml(c.fullName, c.imageUrl, 'sm') + '<span>' + v(c.fullName) + '</span></button>'; }).join('') + '</div>' : '') +
      '<section class="mf-hero"><div class="mf-hero-l"><span>مانده‌ی شهریه‌ی ' + v(kid.fullName) + '</span><b>' + money(totalRem) + '</b>' +
        '<div class="mf-hero-chips">' + (overdue.length ? '<span class="mf-c bad">' + F.ico('alert') + ' ' + fa(overdue.length) + ' قسطِ معوق</span>' : (items.length ? '<span class="mf-c ok">هیچ قسطِ معوقی ندارید</span>' : '<span class="mf-c ok">همه‌ی اقساط تسویه است 🎉</span>')) +
        (next ? '<span class="mf-c">' + F.ico('clock') + ' بعدی: ' + v(next.title) + ' — ' + F.relText(next) + '</span>' : '') + '</div></div>' +
        '<div class="mf-hero-r"><div class="mf-ring" style="--p:' + pct + '"><b>' + fa(pct) + '٪</b></div><small>' + money(sch.totalPaid) + ' از ' + money(sch.totalCharged) + '</small></div></section>' +
      (items.length ? '<div class="mf-modes" id="mfModes"><button type="button" data-m="pick" class="' + (mf.mode === 'pick' ? 'on' : '') + '">انتخابِ اقساط</button><button type="button" data-m="custom" class="' + (mf.mode === 'custom' ? 'on' : '') + '">مبلغِ دلخواه</button></div>' : '') +
      (items.length ? '<div class="mf-quick" id="mfQuick"' + (mf.mode === 'pick' ? '' : ' hidden') + '>' +
        (next ? '<button type="button" data-q="next">قسطِ بعدی</button>' : '') + (overdue.length ? '<button type="button" data-q="over">همه‌ی معوقات (' + fa(overdue.length) + ')</button>' : '') + '<button type="button" data-q="all">همه‌ی باقی‌مانده</button><button type="button" data-q="none">پاک کردن</button></div>' : '') +
      '<div id="mfList">' + (mf.mode === 'pick' ? duesList(items) : customBox(totalRem)) + '</div>' +
      (items.length ? '<div class="mf-bar" id="mfBar"></div>' : '') +
      '<h3 class="fl-h3">تاریخچه‌ی پرداخت‌ها</h3>' + history(res, reqs);

    view.querySelectorAll('[data-child]').forEach(function (b) { b.addEventListener('click', function () { mf.child = b.getAttribute('data-child'); mf.sel = {}; mf.custom = ''; load(view); }); });
    var modes = qs('mfModes'); if (modes) modes.addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (!b) return; mf.mode = b.getAttribute('data-m'); draw(view, res, sch, gw, reqs); });
    var quick = qs('mfQuick'); if (quick) quick.addEventListener('click', function (e) {
      var b = e.target.closest('[data-q]'); if (!b) return; var q = b.getAttribute('data-q'); mf.sel = {};
      if (q === 'next' && next) mf.sel[next.id] = next.remaining;
      if (q === 'over') overdue.forEach(function (i) { mf.sel[i.id] = i.remaining; });
      if (q === 'all') items.forEach(function (i) { mf.sel[i.id] = i.remaining; });
      draw(view, res, sch, gw, reqs);
    });
    view.querySelectorAll('.mf-due input[type=checkbox]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var id = cb.getAttribute('data-id'), it = items.filter(function (i) { return i.id === id; })[0], row = cb.closest('.mf-due');
        if (cb.checked) mf.sel[id] = it.remaining; else delete mf.sel[id];
        row.classList.toggle('on', cb.checked); var inp = row.querySelector('.amt'); inp.disabled = !cb.checked; inp.value = cb.checked ? it.remaining : ''; bar();
      });
    });
    view.querySelectorAll('.mf-due .amt').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var id = inp.getAttribute('data-amt'), it = items.filter(function (i) { return i.id === id; })[0];
        var n = Math.round(Number(inp.value) || 0); if (n > it.remaining) { n = it.remaining; inp.value = n; } mf.sel[id] = Math.max(0, n); bar();
      });
    });
    var ci = qs('mfCustom'); if (ci) ci.addEventListener('input', function () { mf.custom = ci.value; bar(); });

    function total() { return mf.mode === 'pick' ? Object.keys(mf.sel).reduce(function (s, k) { return s + (mf.sel[k] || 0); }, 0) : Math.round(Number(mf.custom) || 0); }
    function bar() {
      var b = qs('mfBar'); if (!b) return; var t = total(), n = Object.keys(mf.sel).filter(function (k) { return mf.sel[k] > 0; }).length;
      var over = mf.mode === 'custom' && t > totalRem;
      b.className = 'mf-bar' + (t > 0 ? ' on' : '');
      b.innerHTML = '<div><small>' + (mf.mode === 'pick' ? (n ? fa(n) + ' قسط انتخاب شده' : 'قسطی انتخاب نشده') : 'مبلغِ دلخواه') + '</small><b>' + money(t) + '</b>' + (over ? '<em>از مانده بیشتر است</em>' : '') + '</div>' +
        '<button type="button" class="btn btn-primary" id="mfPay"' + (t > 0 && !over && hasWay ? '' : ' disabled') + '>' + (hasWay ? 'پرداخت' : 'روشِ پرداخت تنظیم نشده') + '</button>';
      var pb = qs('mfPay'); if (pb) pb.addEventListener('click', function () { payModal(t, gw, items, canOnline, canCard, view); });
    }
    bar();
    H.hxAnimate && H.hxAnimate(view);
  }

  function duesList(items) {
    if (!items.length) return H.emptyState('checkCirc', 'قسطِ بازی ندارید', 'همه‌ی شهریه‌ها تسویه شده است.');
    return '<div class="mf-dues">' + items.map(function (i) {
      var on = mf.sel[i.id] != null;
      return '<label class="mf-due lv-' + i.level + (on ? ' on' : '') + '"><input type="checkbox" data-id="' + i.id + '"' + (on ? ' checked' : '') + '><span class="rail"></span><span class="chk">' + H.icon('checkCirc') + '</span>' +
        '<span class="tx"><b>' + v(i.title) + '</b><small>' + (i.dueDateJ ? fa(i.dueDateJ) + ' · ' + v(i.dueDateLabel) : 'بدون سررسید') + '</small><span class="fl-chip lv-' + i.level + '">' + F.relText(i) + '</span></span>' +
        '<span class="am"><small>' + (i.paidAmount ? 'مانده از ' + money(i.amount) : 'مبلغ') + '</small><b>' + money(i.remaining) + '</b>' +
        '<input type="number" class="amt num-ltr" data-amt="' + i.id + '" min="1" max="' + i.remaining + '" value="' + (on ? mf.sel[i.id] : '') + '"' + (on ? '' : ' disabled') + ' title="مبلغِ پرداختی برای این قسط"></span></label>';
    }).join('') + '</div>';
  }
  function customBox(rem) {
    if (!rem) return H.emptyState('checkCirc', 'قسطِ بازی ندارید', '');
    return '<div class="hs-card mf-custom"><div class="hs-card-b"><label>هر مبلغی تا سقفِ مانده (' + money(rem) + ')</label><input type="number" id="mfCustom" class="num-ltr" min="1000" max="' + rem + '" value="' + v(mf.custom) + '" placeholder="مثلاً ۲٬۰۰۰٬۰۰۰"><p>مبلغ به‌ترتیبِ سررسید روی قدیمی‌ترین اقساط اعمال می‌شود.</p></div></div>';
  }

  function history(res, reqs) {
    var pays = (res.detail && res.detail.payments) || [], rq = (reqs && reqs.requests) || [];
    var pend = rq.filter(function (r) { return r.status !== 'Approved'; });
    var ST = { Pending: ['honey', 'در انتظار تأیید'], Rejected: ['coral', 'ردشده'] };
    return (pend.length ? '<div class="hs-list mf-hist">' + pend.map(function (r) { var s = ST[r.status] || ['gray', r.status]; return '<div class="fl-mini"><div class="t"><b>' + money(r.amount) + '</b><small>' + fa(r.submittedAtJ) + ' · ' + v(r.methodLabel) + (r.reviewNote ? ' — ' + v(r.reviewNote) : '') + '</small></div><div class="e"><span class="hs-chip" data-tone="' + s[0] + '">' + s[1] + '</span></div></div>'; }).join('') + '</div>' : '') +
      (pays.length ? '<div class="hs-list mf-hist">' + pays.map(function (p) { return '<div class="fl-mini"><div class="t"><b>' + money(p.amount) + '</b><small>' + fa(p.dateJ) + ' · ' + v(p.method || 'نقدی') + (p.reference ? ' · پیگیری ' + fa(v(p.reference)) : '') + '</small></div><div class="e"><span class="hs-chip" data-tone="sage">ثبت‌شده</span></div></div>'; }).join('') + '</div>' : (pend.length ? '' : H.emptyState('wallet', 'پرداختی ثبت نشده', '')));
  }

  /* ---------- مودالِ پرداخت ---------- */
  function payModal(amount, gw, items, canOnline, canCard, view) {
    var allocations = mf.mode === 'pick' ? Object.keys(mf.sel).filter(function (k) { return mf.sel[k] > 0; }).map(function (k) { return { tuitionId: k, amount: mf.sel[k] }; }) : [];
    var titles = allocations.map(function (a) { var it = items.filter(function (i) { return i.id === a.tuitionId; })[0]; return v(it.title) + ' (' + money(a.amount) + ')'; });
    var methods = [];
    if (gw.zarinpalEnabled) methods.push(['zarinpal', 'پرداختِ آنلاین', 'با کارت‌های عضوِ شتاب — زرین‌پال', 'link']);
    else if (gw.paypingEnabled) methods.push(['payping', 'پرداختِ آنلاین', 'درگاهِ بانکی', 'link']);
    if (gw.cardNumber) methods.push(['card', 'کارت به کارت', 'واریز و ثبتِ رسید — پس از تأییدِ مدرسه اعمال می‌شود', 'card']);
    var sel = methods[0][0];
    H.openModal({
      wide: true, title: 'پرداختِ شهریه', subtitle: 'مبلغِ قابلِ پرداخت: ' + money(amount),
      body: '<div class="mf-sum"><b>' + money(amount) + '</b><small>' + (titles.length ? titles.join('، ') : 'به‌ترتیبِ سررسید روی اقساط اعمال می‌شود') + '</small></div>' +
        '<div class="mf-ways" id="mfWays">' + methods.map(function (m, i) { return '<button type="button" data-w="' + m[0] + '" class="' + (i === 0 ? 'on' : '') + '"><span class="ic">' + F.ico(m[3]) + '</span><span><b>' + m[1] + '</b><small>' + m[2] + '</small></span></button>'; }).join('') + '</div>' +
        '<div id="mfWayBody"></div>'
    });
    var uploaded = { base64: '', mime: '' };
    function wayBody() {
      var host = qs('mfWayBody'); if (!host) return;
      if (sel === 'card') {
        var cn = String(gw.cardNumber).replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ');
        host.innerHTML = '<div class="mf-card"><div class="cn num-ltr" id="mfCn">' + fa(cn) + '</div><div class="ch">' + v(gw.cardHolder || '') + (gw.bankName ? ' · ' + v(gw.bankName) : '') + '</div><button type="button" class="btn btn-outline btn-sm" id="mfCopy">' + F.ico('copy') + ' کپی شماره‌ی کارت</button></div>' +
          '<div class="pp-fgrid c2"><div class="field"><label>تاریخِ واریز</label><input type="date" id="mf_date" value="' + J.todayIso() + '"></div><div class="field"><label>کدِ پیگیری</label><input type="text" id="mf_ref" class="num-ltr"></div></div>' +
          '<div class="field"><label>تصویرِ رسید (اختیاری اگر کدِ پیگیری دارید)</label><label class="mf-up" id="mfUp"><input type="file" accept="image/*" id="mfFile" hidden><span>' + H.icon('image') + ' انتخابِ عکسِ رسید</span></label></div>' +
          '<div class="field"><label>توضیح</label><input type="text" id="mf_note"></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="button" class="btn btn-primary" id="mfSubmit">ثبتِ پرداخت</button></div>';
        qs('mfCopy').addEventListener('click', function () { if (navigator.clipboard) navigator.clipboard.writeText(String(gw.cardNumber).replace(/\D/g, '')).then(function () { toast('شماره‌ی کارت کپی شد.', 'success'); }); });
        qs('mfFile').addEventListener('change', function (e) {
          var f = e.target.files[0]; if (!f) return;
          if (!/^image\//.test(f.type) || f.size > 4 * 1024 * 1024) { toast('فقط تصویر تا ۴ مگابایت.', 'error'); e.target.value = ''; return; }
          var r = new FileReader(); r.onload = function () { uploaded.base64 = r.result; uploaded.mime = f.type; qs('mfUp').innerHTML = '<img src="' + r.result + '" alt="رسید">'; }; r.readAsDataURL(f);
        });
        qs('mfSubmit').addEventListener('click', function () {
          var ref = qs('mf_ref').value.trim(); if (!ref && !uploaded.base64) return H.modalMsg('کدِ پیگیری یا عکسِ رسید را وارد کنید.');
          var btn = qs('mfSubmit'); btn.disabled = true;
          api('payments', 'submitTuitionPayment', { studentId: mf.child, amount: amount, method: 'CardToCard', trackingRef: ref, note: qs('mf_note').value.trim(), paidDate: J.jstr(qs('mf_date').value), allocations: allocations, receiptBase64: uploaded.base64, receiptMime: uploaded.mime })
            .then(function (r) { btn.disabled = false; if (!r.success) return H.modalMsg(r.message); H.closeModal(); toast(r.message, 'success'); mf.sel = {}; mf.custom = ''; load(view); })
            .catch(function (e) { btn.disabled = false; H.modalMsg(e.message); });
        });
      } else {
        host.innerHTML = '<div class="fl-hint good">پس از انتقال به درگاهِ امنِ بانکی و پرداخت، به‌صورتِ خودکار به این صفحه برمی‌گردید و مبلغ بلافاصله در حسابِ شهریه ثبت می‌شود.</div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="button" class="btn btn-primary" id="mfGo">انتقال به درگاه و پرداخت ' + money(amount) + '</button></div>';
        qs('mfGo').addEventListener('click', function () {
          var btn = qs('mfGo'); btn.disabled = true; btn.textContent = 'در حال اتصال به درگاه…';
          var call = sel === 'zarinpal' ? api('payments', 'createZarinpalPayment', { studentId: mf.child, allocations: allocations, amount: amount }) : api('payments', 'createPaypingPaymentRequest', { studentId: mf.child, amount: amount });
          call.then(function (r) { if (!r.success) { btn.disabled = false; btn.textContent = 'تلاش دوباره'; return H.modalMsg(r.message || 'خطا در اتصال به درگاه'); } window.location.href = r.url; })
            .catch(function (e) { btn.disabled = false; H.modalMsg(e.message); });
        });
      }
    }
    qs('mfWays').addEventListener('click', function (e) { var b = e.target.closest('[data-w]'); if (!b) return; sel = b.getAttribute('data-w'); qs('mfWays').querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); wayBody(); });
    wayBody();
  }
})();
