/* ==========================================================================
 *  panel-finance.js — مرکزِ مالیِ مدیر/مؤسس (بخشِ ۱ از ۲)
 *  پوسته و تب‌ها + نمای کلی + شهریه‌ی دانش‌آموزان + پرونده‌ی مالیِ دانش‌آموز + تابلوی سررسیدها + مودالِ ثبتِ پرداخت.
 *  بخشِ ۲ (panel-finance2.js): درخواست‌های پرداخت، حقوق، هزینه‌ها، درآمدها، تنظیماتِ درگاه.
 *  همه‌ی تاریخ‌ها شمسی‌اند؛ ورودیِ تاریخ = انتخاب‌گرِ شمسی (hana-jalali.js).
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel, U = window.HanaUI, J = window.HanaJ;
  if (!H || !U || !J) return;
  var STATE = H.STATE, api = H.api, esc = H.escapeHtml, fa = H.fa, qs = H.qs, money = H.money, toast = H.toast, ROUTES = H.ROUTES;

  /* ---------- آیکن‌های اضافه (فقط اگر در پنل نبود) ---------- */
  var EXTRA = {
    chart: '<path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6" rx="1"/><rect x="12" y="8" width="3" height="10" rx="1"/><rect x="17" y="5" width="3" height="13" rx="1"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>',
    'wifi-off': '<line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="3"/><line x1="2" y1="10" x2="22" y2="10"/><line x1="6" y1="15" x2="10" y2="15"/>',
    back: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 19 12 12 5"/>',
    receipt: '<path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-1 .7-3-2-3 2-3-2-3 2z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="14" y2="13"/>',
    trend: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    percent: '<line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>'
  };
  window.HANA_EXTRA_ICONS = Object.assign(window.HANA_EXTRA_ICONS || {}, EXTRA); // icon() در پنل از این نقشه هم می‌خواند
  function ico(name) { return EXTRA[name] ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + EXTRA[name] + '</svg>' : H.icon(name); }

  /* ---------- سطحِ فوریتِ سررسید (هم‌نام با سرور: dueLevel) ---------- */
  var LV = {
    late3: { label: 'بیش از ۳۰ روز معوق', short: 'معوقِ شدید' },
    late2: { label: '۸ تا ۳۰ روز معوق', short: 'معوق' },
    late1: { label: 'تا ۷ روز معوق', short: 'تازه معوق' },
    today: { label: 'سررسیدِ امروز', short: 'امروز' },
    soon: { label: 'تا ۷ روزِ آینده', short: 'نزدیک' },
    upcoming: { label: 'تا ۳۰ روزِ آینده', short: 'در راه' },
    later: { label: 'بیش از ۳۰ روزِ آینده', short: 'دور' },
    nodate: { label: 'بدونِ سررسید', short: 'بدون تاریخ' },
    paid: { label: 'تسویه', short: 'تسویه' }
  };
  var LV_ORDER = ['late3', 'late2', 'late1', 'today', 'soon', 'upcoming', 'later', 'nodate'];
  function relText(item) {
    if (item.level === 'nodate') return 'بدون سررسید';
    if (item.status === 'paid' || item.level === 'paid') return 'تسویه‌شده';
    var d = item.daysLate;
    if (d > 0) return fa(d) + ' روز تأخیر';
    if (d === 0) return 'سررسیدِ امروز';
    return fa(-d) + ' روزِ دیگر';
  }
  function levelChip(item) { return '<span class="fl-chip lv-' + item.level + '">' + relText(item) + '</span>'; }
  function fullMoney(n) { return money(n); }
  function short(n, compact) {
    n = Math.round(Number(n) || 0); var a = Math.abs(n);
    // «compact» فقط برای برچسبِ محورِ نمودار (جا کم است)؛ در کاشی‌ها کلمه‌ی کامل — «۱۲ م» مبهم بود
    if (a >= 1e9) return fa((n / 1e9).toFixed(1).replace(/\.0$/, '').replace('.', '٫')) + ' میلیارد';
    if (a >= 1e6) return fa((n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '').replace('.', '٫')) + (compact ? ' م' : ' میلیون');
    if (a >= 1e3) return fa(Math.round(n / 1e3)) + ' هزار';
    return fa(n);
  }
  function v(x) { return esc(x == null ? '' : x); }
  function loading(view, text) { view.innerHTML = '<div class="loading-block"><div class="spinner"></div> ' + (text || 'در حال بارگذاری…') + '</div>'; }
  function fail(view, msg) { view.innerHTML = H.emptyState('wallet', 'خطا', msg || 'ارتباط با سرور برقرار نشد.'); }
  function again() { H.route(); }
  function initialsAv(name, url, size) { return H.avatarHtml(name, url, size); }

  /* ---------- API مشترک با بخشِ ۲ ---------- */
  var FIN = window.HanaFin = { LV: LV, LV_ORDER: LV_ORDER, relText: relText, levelChip: levelChip, ico: ico, short: short, tabs: {}, v: v, loading: loading, fail: fail, again: again };

  /* ============================== پوسته و تب‌ها ============================== */
  var TAB_LIST = [
    { key: 'overview', label: 'نمای کلی', icon: 'home' },
    { key: 'tuition', label: 'شهریه دانش‌آموزان', icon: 'users' },
    { key: 'dues', label: 'سررسید اقساط', icon: 'calendar' },
    { key: 'requests', label: 'تأیید پرداخت‌ها', icon: 'inbox' },
    { key: 'online', label: 'تراکنش‌های آنلاین', icon: 'link' },
    { key: 'teachers-pay', label: 'حقوق معلمان', icon: 'userTie' },
    { key: 'managers-pay', label: 'حقوق مدیران', icon: 'shield' },
    { key: 'expenses', label: 'هزینه‌ها', icon: 'box' },
    { key: 'income', label: 'سایر درآمدها', icon: 'plus' },
    { key: 'settings', label: 'درگاه و کارت', icon: 'settings' }
  ];
  var pendingBadge = 0;

  ROUTES.finance = function (view) {
    var role = STATE.session.role;
    if (role !== 'Founder' && role !== 'Manager') return view.innerHTML = H.emptyState('shield', 'دسترسی محدود', 'این بخش مخصوص مدیریت است.');
    var params = STATE.routeParams || [];
    var tab = params[0] || 'overview';
    if (tab === 'student') return renderLedger(view, params[1]);
    if (!TAB_LIST.some(function (t) { return t.key === tab; })) tab = 'overview';
    view.innerHTML =
      '<div class="fl-head"><div class="fl-today">' + ico('calendar') + '<span>امروز ' + esc(J.long(new Date())) + '</span></div><div class="sp"></div>' +
        '<button type="button" class="btn btn-primary" id="flNewPay">' + ico('plus') + ' ثبت پرداخت</button></div>' +
      '<div class="hs-tabs fl-tabs" id="flTabs" role="tablist">' + TAB_LIST.map(function (t) {
        return '<a class="hs-tab' + (t.key === tab ? ' on' : '') + '" role="tab" aria-selected="' + (t.key === tab) + '"' + (t.key === tab ? ' aria-current="page"' : '') + ' href="#/finance/' + t.key + '" data-key="' + t.key + '">' + ico(t.icon) + '<span>' + t.label + '</span>' +
          (t.key === 'requests' && pendingBadge ? '<i class="hs-tab-n">' + fa(pendingBadge) + '</i>' : '') + '</a>';
      }).join('') + '</div>' +
      '<div id="flBody"></div>';
    qs('flNewPay').addEventListener('click', function () { openPaymentModal({}); });
    var on = view.querySelector('.hs-tab.on'); if (on && on.scrollIntoView) { try { on.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { /* */ } }
    var body = qs('flBody');
    var fn = tab === 'overview' ? renderOverview : tab === 'tuition' ? renderTuition : tab === 'dues' ? renderDues : FIN.tabs[tab];
    if (!fn) return fail(body, 'این بخش هنوز بارگذاری نشده است.');
    fn(body, tab);
    api('payments', 'getPaymentRequestsForReview', {}).then(function (r) {
      var n = r && r.success ? (r.pending || []).length : 0;
      if (n !== pendingBadge) { pendingBadge = n; var t = view.querySelector('[data-key="requests"]'); if (t) { var i = t.querySelector('.hs-tab-n'); if (n) { if (!i) { i = document.createElement('i'); i.className = 'hs-tab-n'; t.appendChild(i); } i.textContent = fa(n); } else if (i) i.remove(); } }
    }).catch(function () {});
  };

  /* ============================== نمای کلی ============================== */
  function renderOverview(body) {
    loading(body);
    api('finance', 'getFinanceDashboard', {}).then(function (d) {
      if (!d.success) return fail(body, d.message);
      var k = d.kpis;
      body.innerHTML =
        (k.pendingRequests ? '<a class="fl-alert amber" href="#/finance/requests">' + ico('inbox') + '<span><b>' + fa(k.pendingRequests) + ' درخواستِ پرداخت</b> منتظرِ تأییدِ شماست</span><i>' + H.icon('chevron') + '</i></a>' : '') +
        (k.failedOnlineCount ? '<a class="fl-alert red" href="#/finance/online">' + ico('wifi-off') + '<span><b>' + fa(k.failedOnlineCount) + ' تراکنشِ آنلاینِ ناموفق</b> در ۷ روزِ اخیر — ممکن است نیازمندِ پیگیری با ولی باشد</span><i>' + H.icon('chevron') + '</i></a>' : '') +
        (k.overdueCount ? '<a class="fl-alert red" href="#/finance/dues">' + ico('alert') + '<span><b>' + fa(k.overdueCount) + ' سررسیدِ معوق</b> به مبلغِ ' + fullMoney(k.overdueAmount) + '</span><i>' + H.icon('chevron') + '</i></a>' : '') +
        '<div class="hs-stats">' +
          U.stat('wallet', 'sky', short(k.totalCharged), 'شهریه‌ی صادرشده', 'تومان') +
          U.stat('checkCirc', 'sage', short(k.totalCollected), 'دریافتی از شهریه', fa(k.rate) + '٪ وصول') +
          U.stat('hourglass', 'honey', short(k.outstanding), 'مانده‌ی طلب', k.soonCount ? fa(k.soonCount) + ' سررسیدِ نزدیک' : '') +
          U.stat('alert', 'coral', short(k.overdueAmount), 'معوق', fa(k.overdueCount) + ' مورد') +
        '</div>' +
        '<div class="fl-grid2">' +
          '<div class="hs-card fl-chart-card"><div class="hs-card-h"><div><h3>درآمد و هزینه — ۶ ماهِ اخیر</h3><p>درآمد = شهریه‌های دریافتی + سایر درآمدها · هزینه = هزینه‌ها + حقوق</p></div></div><div class="hs-card-b" tabindex="0" role="region" aria-label="نمودارِ درآمد و هزینه">' + chartHtml(d.series) +
            '<div class="fl-legend"><span><i class="in"></i> درآمد</span><span><i class="out"></i> هزینه</span></div></div></div>' +
          '<div class="hs-card fl-month"><div class="hs-card-h"><div><h3>' + d.monthLabel + '</h3><p>خلاصه‌ی ماهِ جاری</p></div></div><div class="hs-card-b">' +
            '<div class="fl-net ' + (k.monthNet >= 0 ? 'pos' : 'neg') + '"><span>' + (k.monthNet >= 0 ? 'سودِ خالص' : 'زیانِ خالص') + '</span><b>' + fullMoney(Math.abs(k.monthNet)) + '</b></div>' +
            '<div class="fl-mrow"><span><i class="in"></i>درآمد</span><b>' + fullMoney(k.monthIncome) + '</b></div>' +
            '<div class="fl-mrow"><span><i class="out"></i>هزینه و حقوق</span><b>' + fullMoney(k.monthOutflow) + '</b></div>' +
            donut(k.rate) + '</div></div>' +
        '</div>' +
        '<div class="fl-grid2 even">' +
          '<div class="hs-card"><div class="hs-card-h"><div><h3>سررسیدهای پیشِ رو</h3><p>به ترتیبِ فوریت</p></div><div class="sp"></div><a class="fl-link" href="#/finance/dues">همه ' + H.icon('chevron') + '</a></div><div class="hs-card-b">' +
            (d.upcoming.length ? d.upcoming.map(dueRowMini).join('') : H.emptyState('checkCirc', 'سررسیدِ بازی وجود ندارد', 'همه‌ی اقساط تسویه شده‌اند.')) + '</div></div>' +
          '<div class="hs-card"><div class="hs-card-h"><div><h3>بدهکارانِ برتر</h3><p>ابتدا طولانی‌ترین تأخیر</p></div><div class="sp"></div><a class="fl-link" href="#/finance/tuition">همه ' + H.icon('chevron') + '</a></div><div class="hs-card-b">' +
            (d.topDebtors.length ? d.topDebtors.map(function (s) {
              return '<a class="fl-mini" href="#/finance/student/' + encodeURIComponent(s.id) + '">' + initialsAv(s.name, s.imageUrl) + '<div class="t"><b>' + v(s.name) + '</b><small>' + v(s.className) + '</small></div><div class="e"><b>' + fullMoney(s.balance) + '</b>' + (s.daysLate > 0 ? '<span class="fl-chip lv-' + s.level + '">' + fa(s.daysLate) + ' روز تأخیر</span>' : '') + '</div></a>';
            }).join('') : H.emptyState('checkCirc', 'بدهکاری وجود ندارد', '')) + '</div></div>' +
        '</div>' +
        (d.expenseByCategory.length ? '<div class="hs-card"><div class="hs-card-h"><div><h3>هزینه‌ها بر اساسِ دسته</h3><p>۶ ماهِ اخیر</p></div></div><div class="hs-card-b">' + hbars(d.expenseByCategory.map(function (c) { return { label: c.category, amount: c.amount }; })) + '</div></div>' : '');
    }).catch(function (e) { fail(body, e.message); });
  }
  function dueRowMini(it) {
    return '<a class="fl-mini lvbar lv-' + it.level + '" href="#/finance/student/' + encodeURIComponent(it.studentId) + '"><div class="t"><b>' + v(it.studentName) + '</b><small>' + v(it.title) + '</small></div><div class="e"><b>' + fullMoney(it.remaining) + '</b>' + levelChip(it) + '</div></a>';
  }
  function chartHtml(series) {
    var max = 1; series.forEach(function (s) { max = Math.max(max, s.income, s.outflow); });
    var step = Math.pow(10, Math.floor(Math.log10(max))); max = Math.ceil(max / step) * step;
    var W = 560, Hh = 210, pl = 6, pb = 30, ph = Hh - pb - 12, n = series.length, gw = (W - 44) / n, bw = Math.min(26, gw / 3.2), g = '';
    for (var i = 0; i <= 4; i++) { var y = 12 + ph - (ph * i / 4); g += '<line x1="0" x2="' + (W - 40) + '" y1="' + y + '" y2="' + y + '" class="gl"/>' + (i ? '<text x="' + (W - 2) + '" y="' + (y - 4) + '" class="gt" text-anchor="start">' + short(max * i / 4, true) + '</text>' : ''); }
    series.forEach(function (s, idx) {
      var cx = W - 44 - gw * idx - gw / 2, hi = ph * s.income / max, ho = ph * s.outflow / max;
      g += '<g><title>' + s.label + ' — درآمد: ' + fullMoney(s.income) + ' | هزینه: ' + fullMoney(s.outflow) + '</title>' +
        '<rect x="' + (cx - bw - 2) + '" y="' + (12 + ph - hi) + '" width="' + bw + '" height="' + Math.max(hi, 2) + '" rx="6" class="bi"/>' +
        '<rect x="' + (cx + 2) + '" y="' + (12 + ph - ho) + '" width="' + bw + '" height="' + Math.max(ho, 2) + '" rx="6" class="bo"/>' +
        '<text x="' + cx + '" y="' + (Hh - 8) + '" class="bl" text-anchor="middle">' + s.label + '</text></g>';
    });
    var srRows = series.map(function (s) { return '<tr><th scope="row">' + s.label + '</th><td>' + fullMoney(s.income) + '</td><td>' + fullMoney(s.outflow) + '</td></tr>'; }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + Hh + '" class="fl-chart" role="img" aria-label="نمودار درآمد و هزینه — جزئیات در جدولِ زیر">' + g + '</svg>' +
      '<table class="sr-only"><caption>درآمد و هزینه به تفکیکِ ماه</caption><thead><tr><th scope="col">ماه</th><th scope="col">درآمد</th><th scope="col">هزینه</th></tr></thead><tbody>' + srRows + '</tbody></table>';
  }
  function donut(pct) {
    var r = 42, c = 2 * Math.PI * r, off = c * (1 - Math.min(100, pct) / 100);
    return '<div class="fl-donut"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="' + r + '" class="tr"/><circle cx="50" cy="50" r="' + r + '" class="fg" stroke-dasharray="' + c + '" stroke-dashoffset="' + off + '" transform="rotate(-90 50 50)"/></svg><div><b>' + fa(pct) + '٪</b><span>نرخِ وصولِ شهریه</span></div></div>';
  }
  function hbars(items) {
    var max = Math.max.apply(null, items.map(function (i) { return i.amount; })) || 1;
    var tones = ['#2F7A57', '#3F72C4', '#B57A14', '#6F5DA8', '#C4503D', '#47A379', '#E3AD45'];
    return '<div class="fl-hbars">' + items.map(function (it, i) {
      return '<div class="fl-hb"><span>' + v(it.label) + '</span><div class="bar"><i style="width:' + Math.max(3, Math.round(it.amount / max * 100)) + '%;background:' + tones[i % tones.length] + '"></i></div><b>' + fullMoney(it.amount) + '</b></div>';
    }).join('') + '</div>';
  }
  FIN.hbars = hbars; FIN.chartHtml = chartHtml;

  /* ============================== شهریه‌ی دانش‌آموزان ============================== */
  var tf = { q: '', cls: 'all', st: 'all' };
  function renderTuition(body) {
    loading(body);
    api('finance', 'getTuitionBoard', {}).then(function (d) {
      if (!d.success) return fail(body, d.message);
      var s = d.summary;
      body.innerHTML =
        '<div class="hs-stats">' +
          U.stat('wallet', 'sky', short(s.totalCharged), 'کلِ شهریه‌ها') + U.stat('checkCirc', 'sage', short(s.totalPaid), 'دریافتی', fa(s.rate) + '٪ وصول') +
          U.stat('hourglass', 'honey', short(s.totalOutstanding), 'مانده', fa(s.debtCount) + ' دانش‌آموزِ بدهکار') + U.stat('alert', 'coral', short(s.overdue), 'معوق') +
        '</div>' +
        '<div class="hs-bar"><div class="hs-search-in">' + H.icon('search') + '<input type="search" id="tfQ" placeholder="جست‌وجوی دانش‌آموز یا ولی…" value="' + v(tf.q) + '"></div>' +
          '<select class="select-chip" id="tfCls"><option value="all">همه‌ی کلاس‌ها</option>' + d.classes.map(function (c) { return '<option value="' + c.id + '"' + (tf.cls === c.id ? ' selected' : '') + '>' + v(c.name) + '</option>'; }).join('') + '</select>' +
          '<div class="pp-seg" id="tfSt">' + [['all', 'همه'], ['overdue', 'معوق'], ['debt', 'بدهکار'], ['paid', 'تسویه']].map(function (x) { return '<button type="button" data-v="' + x[0] + '" class="' + (tf.st === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
          '<div class="sp"></div>' +
          '<button type="button" class="btn btn-outline btn-sm" id="tfCharge">' + H.icon('plus') + ' ثبت شهریه</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="tfBulk">' + H.icon('users') + ' شارژ گروهی</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="tfPdf">' + ico('print') + ' گزارش PDF</button></div>' +
        '<div class="hs-card" id="tfList"></div>';
      function draw() {
        var q = tf.q.trim().toLowerCase();
        var rows = d.students.filter(function (r) {
          if (tf.cls !== 'all' && r.classId !== tf.cls) return false;
          if (tf.st === 'overdue' && !(r.overdue > 0)) return false;
          if (tf.st === 'debt' && !(r.balance > 0)) return false;
          if (tf.st === 'paid' && !(r.totalCharged > 0 && r.balance <= 0)) return false;
          if (q && (r.fullName + ' ' + r.parentName + ' ' + r.parentPhone).toLowerCase().indexOf(q) === -1) return false;
          return true;
        });
        qs('tfList').innerHTML = U.table([
          { label: 'دانش‌آموز', primary: true, render: function (r) { return '<div class="cell-name">' + initialsAv(r.fullName, r.imageUrl) + '<div class="t"><b>' + v(r.fullName) + '</b><small>' + v(r.className) + ' · ' + v(r.parentName) + '</small></div></div>'; } },
          { label: 'شهریه', cls: 'num', render: function (r) { return r.totalCharged ? fullMoney(r.totalCharged) : '—'; } },
          { label: 'پرداخت‌شده', render: function (r) { return r.totalCharged ? '<div class="fl-paid"><b>' + fullMoney(r.totalPaid) + '</b>' + U.progress(r.paidPct, r.balance <= 0 ? 'sage' : (r.overdue > 0 ? 'coral' : 'honey')) + '</div>' : '—'; } },
          { label: 'مانده', cls: 'num', render: function (r) { return r.balance > 0 ? '<span class="hs-money neg">' + fullMoney(r.balance) + '</span>' : (r.totalCharged ? '<span class="hs-money pos">تسویه</span>' : '—'); } },
          { label: 'سررسیدِ کانونی', render: function (r) { return r.focus ? '<span class="fl-chip lv-' + r.focus.level + '">' + relText(r.focus) + '</span><small class="fl-sub">' + v(r.focus.title) + '</small>' : '—'; } },
          { label: '', cls: 'act-cell', render: function (r) { return '<div class="act"><button type="button" class="hs-ib ok" title="ثبت پرداخت" data-pay="' + r.id + '">' + ico('plus') + '</button><span class="hs-ib" title="پرونده">' + H.icon('chevron') + '</span></div>'; } }
        ], rows, { icon: 'wallet', emptyTitle: 'دانش‌آموزی با این فیلتر پیدا نشد', rowAttr: function (r) { return 'class="clickable" data-go="' + r.id + '"'; } });
        qs('tfList').querySelectorAll('[data-go]').forEach(function (tr) { tr.addEventListener('click', function (e) { if (e.target.closest('[data-pay]')) return; location.hash = '#/finance/student/' + encodeURIComponent(tr.getAttribute('data-go')); }); });
        qs('tfList').querySelectorAll('[data-pay]').forEach(function (b) { b.addEventListener('click', function () { openPaymentModal({ studentId: b.getAttribute('data-pay') }); }); });
      }
      draw();
      var qi = qs('tfQ'); qi.addEventListener('input', H.debounce(function () { tf.q = qi.value; draw(); }, 150));
      qs('tfCls').addEventListener('change', function (e) { tf.cls = e.target.value; draw(); });
      qs('tfSt').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; tf.st = b.getAttribute('data-v'); qs('tfSt').querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); draw(); });
      qs('tfCharge').addEventListener('click', function () { openChargeModal({}); });
      qs('tfBulk').addEventListener('click', function () { H.openBulkChargeModal(); });
      qs('tfPdf').addEventListener('click', function (e) { U.runDocAction(e.currentTarget, function () { return api('finance', 'generateFinanceOverviewPdf', {}); }); });
    }).catch(function (e) { fail(body, e.message); });
  }

  /* ============================== پرونده‌ی مالیِ دانش‌آموز ============================== */
  var ledgerTab = 'dues';
  function renderLedger(view, studentId) {
    loading(view);
    api('finance', 'getStudentLedger', { studentId: studentId }).then(function (d) {
      if (!d.success) { view.innerHTML = H.emptyState('wallet', 'پرونده یافت نشد', d.message || ''); return; }
      var s = d.student, t = d.totals;
      var openDues = d.dues.filter(function (x) { return x.remaining > 0; });
      view.innerHTML =
        '<a href="#/finance/tuition" class="fl-back">' + ico('back') + ' بازگشت به شهریه‌ها</a>' +
        '<section class="fl-person"><div class="fl-person-main">' + initialsAv(s.fullName, s.imageUrl, 'lg') +
          '<div><h1>' + v(s.fullName) + '</h1><p>' + v(s.className) + (s.age ? ' · ' + s.age : '') + ' · ولی: ' + v(s.parentName) + '</p>' +
          '<div class="fl-person-meta"><a href="tel:' + v(s.parentPhone) + '" class="hs-chip" data-tone="sky">' + H.icon('phone') + ' <span class="num-ltr">' + fa(v(s.parentPhone)) + '</span></a>' + H.statusBadge(s.status) + '</div></div></div>' +
          '<div class="fl-person-acts"><button type="button" class="btn btn-primary" id="lgPay">' + ico('plus') + ' ثبت پرداختِ جدید</button>' +
          '<button type="button" class="btn btn-outline" id="lgCharge">' + H.icon('tag') + ' شهریه / قسطِ جدید</button>' +
          '<button type="button" class="btn btn-outline" id="lgPlan">' + H.icon('calendar') + ' برنامه‌ی اقساط</button>' +
          '<button type="button" class="btn btn-outline" id="lgPdf">' + ico('print') + ' صورت‌حساب</button></div></section>' +
        '<div class="hs-stats">' +
          U.stat('wallet', 'sky', fullMoney(t.charged), 'کلِ شهریه') +
          '<div class="hs-stat fl-ringstat" data-tone="sage">' + ring(t.paidPct) + '<div class="hs-stat-tx"><b>' + fullMoney(t.paid) + '</b><span>پرداخت‌شده</span></div></div>' +
          U.stat('hourglass', 'honey', fullMoney(t.remaining), 'مانده', t.credit ? 'اعتبار: ' + fullMoney(t.credit) : '') +
          U.stat('alert', t.overdue > 0 ? 'coral' : 'gray', fullMoney(t.overdue), 'معوق') +
        '</div>' +
        U.tabs('lgTabs', [{ key: 'dues', label: 'اقساط و سررسیدها', icon: 'calendar', count: openDues.length }, { key: 'pays', label: 'پرداخت‌ها', icon: 'wallet', count: d.payments.length }, { key: 'reqs', label: 'درخواست‌های ولی', icon: 'inbox', count: d.requests.filter(function (r) { return r.status === 'Pending'; }).length }], ledgerTab) +
        '<div id="lgBody"></div>';
      function drawTab() {
        var b = qs('lgBody');
        if (ledgerTab === 'dues') b.innerHTML = duesHtml(d);
        else if (ledgerTab === 'pays') b.innerHTML = paysHtml(d);
        else b.innerHTML = reqsHtml(d);
        wireLedger(b, d);
      }
      U.onTabs('lgTabs', function (k) { ledgerTab = k; qs('lgTabs').querySelectorAll('.hs-tab').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-tab') === k); }); drawTab(); });
      drawTab();
      qs('lgPay').addEventListener('click', function () { openPaymentModal({ studentId: s.id, ledger: d }); });
      qs('lgCharge').addEventListener('click', function () { openChargeModal({ studentId: s.id }); });
      qs('lgPlan').addEventListener('click', function () { openPlanModal(s.id, s.fullName); });
      qs('lgPdf').addEventListener('click', function (e) { U.runDocAction(e.currentTarget, function () { return api('finance', 'generateStudentStatementPdf', { studentId: s.id }); }); });
    }).catch(function (e) { fail(view, e.message); });
  }
  function ring(pct) {
    var r = 19, c = 2 * Math.PI * r;
    return '<span class="fl-ring"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="' + r + '" class="tr"/><circle cx="24" cy="24" r="' + r + '" class="fg" stroke-dasharray="' + c + '" stroke-dashoffset="' + (c * (1 - pct / 100)) + '" transform="rotate(-90 24 24)"/></svg><em>' + fa(pct) + '٪</em></span>';
  }

  function duesHtml(d) {
    if (!d.dues.length) return H.emptyState('calendar', 'هنوز شهریه‌ای ثبت نشده', 'با دکمه‌ی «شهریه / قسطِ جدید» یا «برنامه‌ی اقساط» شروع کنید.');
    return '<div class="fl-dues">' + d.dues.map(function (x) {
      var paid = x.status === 'paid';
      return '<article class="fl-due lv-' + x.level + (paid ? ' done' : '') + '">' +
        '<div class="rail"></div>' +
        '<div class="main"><div class="ttl"><h3>' + v(x.title) + '</h3>' + levelChip(x) + '</div>' +
          '<div class="dt">' + H.icon('calendar') + '<span>' + (x.dueDateJ ? fa(x.dueDateJ) + ' · ' + v(x.dueDateLong) : 'بدونِ سررسیدِ مشخص') + '</span></div>' +
          '<div class="pr">' + U.progress(x.pct, paid ? 'sage' : (x.level === 'late3' || x.level === 'late2' ? 'coral' : x.level === 'late1' || x.level === 'today' ? 'honey' : 'sky')) +
            '<span>' + fullMoney(x.paid) + ' از ' + fullMoney(x.amount) + '</span></div>' +
          (x.explicit.length ? '<div class="ex">' + x.explicit.map(function (e) { return '<span class="hs-chip" data-tone="sage">' + fullMoney(e.amount) + ' · ' + fa(e.dateJ) + '</span>'; }).join('') + '</div>' : '') + '</div>' +
        '<div class="side"><div class="rem">' + (paid ? '<span class="ok">' + H.icon('checkCirc') + ' تسویه</span>' : '<small>مانده</small><b>' + fullMoney(x.remaining) + '</b>') + '</div>' +
          '<div class="acts">' + (paid ? '' : '<button type="button" class="btn btn-primary btn-sm" data-payDue="' + x.id + '">پرداخت</button>') +
            '<button type="button" class="hs-ib" title="ویرایش" data-editDue="' + x.id + '">' + H.icon('pencil') + '</button><button type="button" class="hs-ib danger" title="حذف" data-delDue="' + x.id + '">' + H.icon('trash') + '</button></div></div></article>';
    }).join('') + '</div>';
  }
  function paysHtml(d) {
    var online = (d.onlineAttempts || []).filter(function (o) { return o.status !== 'Verified'; });
    var onlineHtml = online.length ? '<h3 class="fl-h3">تلاش‌های پرداختِ آنلاینِ ناتمام</h3><div class="hs-list">' + online.map(function (o) {
      return '<div class="fl-mini"><div class="t"><b>' + fullMoney(o.amount) + '</b><small>' + v(o.gatewayLabel) + ' · ' + fa(o.createdAtJ) + (o.refId ? ' · <span class="num-ltr">' + fa(v(o.refId)) + '</span>' : '') + '</small></div><div class="e"><span class="hs-chip" data-tone="' + o.statusInfo[0] + '">' + v(o.statusInfo[1]) + '</span></div></div>';
    }).join('') + '</div>' : '';
    if (!d.payments.length) return onlineHtml + H.emptyState('wallet', 'پرداختی ثبت نشده', '');
    return '<div class="fl-pays">' + d.payments.map(function (p) {
      return '<article class="fl-pay"><div class="ic">' + ico('receipt') + '</div><div class="mn"><div class="a">' + fullMoney(p.amount) + '</div>' +
        '<div class="m"><span>' + fa(p.dateJ) + '</span><span class="hs-chip" data-tone="' + (p.gateway ? 'lilac' : 'sky') + '">' + v(p.method || 'نقدی') + '</span>' + (p.reference ? '<span class="num-ltr ref">' + ico('link') + ' ' + fa(v(p.reference)) + '</span>' : '') + '</div>' +
        (p.allocations.length ? '<div class="al">' + p.allocations.map(function (a) { return '<span class="hs-chip" data-tone="sage">' + v(a.title) + ': ' + fullMoney(a.amount) + '</span>'; }).join('') + (p.unallocated ? '<span class="hs-chip" data-tone="gray">خودکار: ' + fullMoney(p.unallocated) + '</span>' : '') + '</div>' : '<div class="al"><span class="hs-chip" data-tone="gray">تخصیصِ خودکار (قدیمی‌ترین سررسید)</span></div>') +
        (p.note ? '<div class="nt">' + v(p.note) + '</div>' : '') + '<small>ثبت: ' + v(p.recordedBy || '—') + '</small></div>' +
        '<div class="acts"><button type="button" class="hs-ib" title="رسید" data-receipt="' + p.id + '">' + ico('print') + '</button><button type="button" class="hs-ib" title="ویرایش" data-editPay="' + p.id + '">' + H.icon('pencil') + '</button><button type="button" class="hs-ib danger" title="حذف" data-delPay="' + p.id + '">' + H.icon('trash') + '</button></div></article>';
    }).join('') + '</div>' + onlineHtml;
  }
  var REQ_ST = { Pending: ['honey', 'در انتظار تأیید'], Approved: ['sage', 'تأییدشده'], Rejected: ['coral', 'ردشده'] };
  function reqsHtml(d) {
    if (!d.requests.length) return H.emptyState('inbox', 'درخواستی ثبت نشده', 'وقتی ولی پرداختِ کارت‌به‌کارت ثبت کند این‌جا دیده می‌شود.');
    return '<div class="hs-list">' + d.requests.map(function (r) {
      var st = REQ_ST[r.status] || ['gray', r.status];
      return '<div class="fl-mini"><div class="t"><b>' + fullMoney(r.amount) + '</b><small>' + fa(r.submittedJ) + (r.trackingRef ? ' · پیگیری: ' + fa(v(r.trackingRef)) : '') + '</small></div><div class="e"><span class="hs-chip" data-tone="' + st[0] + '">' + st[1] + '</span></div></div>';
    }).join('') + '</div><p class="fl-hint"><a href="#/finance/requests">رفتن به صفِ تأییدِ پرداخت‌ها</a></p>';
  }
  function wireLedger(b, d) {
    var duesById = {}; d.dues.forEach(function (x) { duesById[x.id] = x; });
    b.querySelectorAll('[data-payDue]').forEach(function (x) { x.addEventListener('click', function () { openPaymentModal({ studentId: d.student.id, ledger: d, dueId: x.getAttribute('data-payDue') }); }); });
    b.querySelectorAll('[data-editDue]').forEach(function (x) { x.addEventListener('click', function () { openEditDueModal(duesById[x.getAttribute('data-editDue')]); }); });
    b.querySelectorAll('[data-delDue]').forEach(function (x) { x.addEventListener('click', function () {
      var due = duesById[x.getAttribute('data-delDue')];
      U.confirmBox({ title: 'حذفِ شهریه/قسط', text: '«' + due.title + '» حذف می‌شود' + (due.paid ? ' و پرداخت‌های ثبت‌شده برای آن به‌صورتِ خودکار روی بقیه‌ی اقساط می‌نشیند.' : '.'), yes: 'حذف', danger: true }).then(function (ok) {
        if (ok) api('finance', 'deleteTuitionCharge', { tuitionId: due.id }).then(function (r) { toast(r.message, r.success ? 'success' : 'error'); again(); });
      });
    }); });
    b.querySelectorAll('[data-delPay]').forEach(function (x) { x.addEventListener('click', function () {
      var id = x.getAttribute('data-delPay');
      U.confirmBox({ title: 'حذفِ پرداخت', text: 'این پرداخت از حسابِ دانش‌آموز حذف می‌شود و مانده‌ی اقساط دوباره محاسبه می‌شود.', yes: 'حذف', danger: true }).then(function (ok) {
        if (ok) api('finance', 'deletePayment', { paymentId: id }).then(function (r) { toast(r.message, r.success ? 'success' : 'error'); again(); });
      });
    }); });
    b.querySelectorAll('[data-editPay]').forEach(function (x) { x.addEventListener('click', function () { openEditPaymentModal(d.payments.filter(function (p) { return p.id === x.getAttribute('data-editPay'); })[0]); }); });
    b.querySelectorAll('[data-receipt]').forEach(function (x) { x.addEventListener('click', function () { printReceipt(d.student, d.payments.filter(function (p) { return p.id === x.getAttribute('data-receipt'); })[0]); }); });
  }

  /* ---------- رسیدِ چاپی ---------- */
  function printReceipt(stu, p) {
    var w = window.open('', '_blank'); if (!w) return toast('پنجره‌ی چاپ مسدود شد.', 'error');
    w.document.write('<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>رسید پرداخت</title><link rel="stylesheet" href="/css/fonts.css"><style>body{font-family:Vazirmatn,Tahoma;margin:0;padding:28px;color:#1B2420}.r{max-width:520px;margin:auto;border:2px dashed #C9BE9F;border-radius:22px;padding:26px}h1{margin:0 0 4px;font-size:20px}small{color:#6B6F6C}.row{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #EFE9DC;font-size:14px}.amt{font-size:26px;font-weight:800;text-align:center;margin:18px 0;color:#2F7A57}.f{margin-top:22px;text-align:center;font-size:12px;color:#6B6F6C}</style></head><body><div class="r"><h1>رسید پرداخت شهریه</h1><small>آکادمی آموزشی حانا · ' + J.long(new Date()) + '</small><div class="amt">' + fullMoney(p.amount) + '</div>' +
      '<div class="row"><span>دانش‌آموز</span><b>' + v(stu.fullName) + '</b></div><div class="row"><span>کلاس</span><b>' + v(stu.className) + '</b></div><div class="row"><span>تاریخ پرداخت</span><b>' + fa(p.dateJ) + '</b></div><div class="row"><span>روش</span><b>' + v(p.method) + '</b></div>' + (p.reference ? '<div class="row"><span>کد پیگیری</span><b>' + fa(v(p.reference)) + '</b></div>' : '') +
      (p.allocations.length ? '<div class="row"><span>بابت</span><b>' + p.allocations.map(function (a) { return v(a.title); }).join('، ') + '</b></div>' : '') + '<div class="f">این رسید به‌صورت الکترونیکی صادر شده است.</div></div></body></html>');
    w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) { /* ignore */ } }, 500); // (CSP: اسکریپتِ inline در پنجره‌ی چاپ اجرا نمی‌شود)
  }

  /* ============================== مودال‌ها ============================== */
  var METHODS = ['نقدی', 'کارت به کارت', 'انتقال بانکی', 'چک', 'آنلاین'];
  FIN.METHODS = METHODS;
  function field(id, label, inner, cls) { return '<div class="field' + (cls ? ' ' + cls : '') + '"><label>' + label + '</label>' + inner + '</div>'; }

  /**
   * ثبتِ پرداخت — opts: {studentId?, ledger?, dueId?}
   * دو حالت: «خودکار» (قدیمی‌ترین سررسید اول) یا «انتخابِ اقساط» (تخصیصِ صریح، چند قسط با هم یا مبلغِ جزئی برای هرکدام).
   */
  function openPaymentModal(opts) {
    opts = opts || {};
    var st = { dues: [], mode: opts.dueId ? 'pick' : 'auto', picks: {}, touched: false, studentId: opts.studentId || '' };
    var studentSel = opts.studentId ? '' : field('pm_student', 'دانش‌آموز *', '<select id="pm_student"><option value="">انتخاب کنید…</option>' + STATE.students.filter(function (s) { return s.status === 'Active'; }).map(function (s) { return '<option value="' + s.id + '">' + v(s.fullName) + ' — ' + v(s.className) + '</option>'; }).join('') + '</select>');
    H.openModal({
      wide: true, title: 'ثبتِ پرداخت', subtitle: opts.ledger ? v(opts.ledger.student.fullName) : 'پرداختِ نقدی، کارت‌به‌کارت یا انتقال — با تاریخِ شمسی',
      body:
        '<form id="pmForm" novalidate>' + studentSel +
          '<div class="pp-fgrid c3">' +
            field('', 'مبلغ (تومان) *', '<input type="number" id="pm_amount" class="num-ltr" min="1">') +
            field('', 'تاریخِ پرداخت', '<input type="date" id="pm_date" value="' + J.todayIso() + '">') +
            field('', 'روش', '<select id="pm_method">' + METHODS.map(function (m) { return '<option>' + m + '</option>'; }).join('') + '</select>') +
          '</div>' +
          '<div class="pp-fgrid c2">' + field('', 'کدِ پیگیری / شماره‌ی چک', '<input type="text" id="pm_ref" class="num-ltr">') + field('', 'توضیح', '<input type="text" id="pm_note">') + '</div>' +
          '<div class="fl-modes" id="pmModes"><button type="button" data-m="auto" class="' + (st.mode === 'auto' ? 'on' : '') + '"><b>خودکار</b><small>روی قدیمی‌ترین سررسیدها می‌نشیند</small></button>' +
            '<button type="button" data-m="pick" class="' + (st.mode === 'pick' ? 'on' : '') + '"><b>انتخابِ اقساط</b><small>مشخص کنید برای کدام قسط است</small></button></div>' +
          '<div id="pmPick" class="fl-pick"></div><div id="pmSum" class="fl-sum"></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary" id="pmSubmit">ثبت پرداخت</button></div></form>'
    });
    var amountEl = qs('pm_amount'); var drawAmt = U.amountPreview(amountEl) || function () {};
    function loadDues(ledger) {
      st.dues = ledger.dues.filter(function (x) { return x.remaining > 0; });
      if (opts.dueId) { var pre = st.dues.filter(function (x) { return x.id === opts.dueId; })[0]; if (pre) { st.picks[pre.id] = pre.remaining; amountEl.value = pre.remaining; st.touched = false; drawAmt(); } }
      drawPick();
    }
    function pickedSum() { return Object.keys(st.picks).reduce(function (s, k) { return s + (Number(st.picks[k]) || 0); }, 0); }
    function drawPick() {
      var box = qs('pmPick'); if (!box) return;
      if (!st.studentId) { box.innerHTML = ''; sum(); return; }
      box.hidden = st.mode !== 'pick';
      if (st.mode !== 'pick') { box.innerHTML = ''; sum(); return; }
      if (!st.dues.length) { box.innerHTML = '<div class="fl-hint">این دانش‌آموز قسطِ بازی ندارد.</div>'; sum(); return; }
      box.innerHTML = st.dues.map(function (x) {
        var on = st.picks[x.id] != null;
        return '<label class="fl-pk lv-' + x.level + (on ? ' on' : '') + '"><input type="checkbox" data-id="' + x.id + '"' + (on ? ' checked' : '') + '><span class="rail"></span><span class="tx"><b>' + v(x.title) + '</b><small>' + (x.dueDateJ ? fa(x.dueDateJ) : 'بدون سررسید') + ' · ' + relText(x) + '</small></span>' +
          '<span class="rm">مانده: ' + fullMoney(x.remaining) + '</span><input type="number" class="num-ltr amt" data-amt="' + x.id + '" min="1" max="' + x.remaining + '" value="' + (on ? st.picks[x.id] : '') + '"' + (on ? '' : ' disabled') + '></label>';
      }).join('');
      box.querySelectorAll('input[type=checkbox]').forEach(function (cb) {
        cb.addEventListener('change', function () {
          var id = cb.getAttribute('data-id'), due = st.dues.filter(function (x) { return x.id === id; })[0];
          if (cb.checked) st.picks[id] = due.remaining; else delete st.picks[id];
          var row = cb.closest('.fl-pk'); row.classList.toggle('on', cb.checked);
          var inp = row.querySelector('.amt'); inp.disabled = !cb.checked; inp.value = cb.checked ? due.remaining : '';
          syncAmount();
        });
      });
      box.querySelectorAll('.amt').forEach(function (inp) {
        inp.addEventListener('input', function () { var id = inp.getAttribute('data-amt'); var mx = Number(inp.getAttribute('max')); var n = Math.min(mx, Math.max(0, Math.round(Number(inp.value) || 0))); st.picks[id] = n; syncAmount(); });
      });
      sum();
    }
    function syncAmount() { if (!st.touched) { amountEl.value = pickedSum() || ''; drawAmt(); } sum(); }
    function sum() {
      var box = qs('pmSum'); if (!box) return;
      var amt = Math.round(Number(amountEl.value) || 0), ps = st.mode === 'pick' ? pickedSum() : 0;
      if (st.mode !== 'pick') { box.innerHTML = amt ? 'مبلغِ ' + fullMoney(amt) + ' به‌ترتیبِ سررسید روی اقساط اعمال می‌شود.' : ''; box.className = 'fl-sum'; return; }
      var extra = amt - ps;
      box.className = 'fl-sum' + (extra < 0 ? ' bad' : '');
      box.innerHTML = '<span>جمعِ اقساطِ انتخابی: <b>' + fullMoney(ps) + '</b></span><span>مبلغِ پرداخت: <b>' + fullMoney(amt) + '</b></span>' +
        (extra < 0 ? '<span class="w">مبلغِ پرداخت کمتر از جمعِ اقساط است.</span>' : (extra > 0 ? '<span>باقی‌مانده (' + fullMoney(extra) + ') خودکار روی سررسیدهای بعدی می‌نشیند.</span>' : ''));
    }
    amountEl.addEventListener('input', function () { st.touched = true; sum(); });
    qs('pmModes').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; st.mode = b.getAttribute('data-m'); qs('pmModes').querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); drawPick(); });
    var sel = qs('pm_student');
    function loadStudent(id) {
      st.studentId = id; st.picks = {}; st.dues = []; drawPick();
      if (!id) return;
      api('finance', 'getStudentLedger', { studentId: id }).then(function (r) { if (r.success && st.studentId === id) loadDues(r); });
    }
    if (sel) sel.addEventListener('change', function () { loadStudent(sel.value); });
    if (opts.ledger) loadDues(opts.ledger); else if (opts.studentId) loadStudent(opts.studentId); else drawPick();

    qs('pmForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var amount = Math.round(Number(amountEl.value) || 0);
      if (!st.studentId) return H.modalMsg('دانش‌آموز را انتخاب کنید.');
      if (!amount) return H.modalMsg('مبلغ را وارد کنید.');
      var allocations = [];
      if (st.mode === 'pick') {
        Object.keys(st.picks).forEach(function (k) { if (st.picks[k] > 0) allocations.push({ tuitionId: k, amount: st.picks[k] }); });
        if (!allocations.length) return H.modalMsg('حداقل یک قسط را انتخاب کنید یا حالتِ «خودکار» را بزنید.');
        if (amount < pickedSum()) return H.modalMsg('مبلغِ پرداخت کمتر از جمعِ اقساطِ انتخاب‌شده است.');
      }
      var btn = qs('pmSubmit'); btn.disabled = true;
      api('finance', 'addPayment', { studentId: st.studentId, amount: amount, date: J.jstr(qs('pm_date').value), method: qs('pm_method').value, reference: qs('pm_ref').value.trim(), note: qs('pm_note').value.trim(), allocations: allocations })
        .then(function (r) { btn.disabled = false; if (!r.success) return H.modalMsg(r.message || 'خطا'); H.closeModal(); toast(r.message, 'success'); H.refreshBootstrap().then(again); })
        .catch(function (err) { btn.disabled = false; H.modalMsg(err.message); });
    });
  }
  FIN.openPaymentModal = openPaymentModal;

  function openEditPaymentModal(p) {
    H.openModal({
      title: 'ویرایشِ پرداخت',
      subtitle: p.allocations.length ? 'اگر مبلغ را کمتر از جمعِ اقساطِ تخصیص‌یافته کنید، تخصیصِ صریح لغو و پرداخت خودکار اعمال می‌شود.' : '',
      body: '<form id="epForm" novalidate><div class="pp-fgrid c2">' + field('', 'مبلغ (تومان)', '<input type="number" id="ep_amount" class="num-ltr" value="' + p.amount + '">') + field('', 'تاریخ', '<input type="date" id="ep_date" value="' + J.iso(p.dateJ) + '">') + '</div>' +
        '<div class="pp-fgrid c2">' + field('', 'روش', '<select id="ep_method">' + METHODS.map(function (m) { return '<option' + (m === p.method ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select>') + field('', 'کدِ پیگیری', '<input type="text" id="ep_ref" class="num-ltr" value="' + v(p.reference) + '">') + '</div>' +
        field('', 'توضیح', '<input type="text" id="ep_note" value="' + v(p.note) + '">') +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ذخیره</button></div></form>'
    });
    qs('epForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('finance', 'updatePayment', { paymentId: p.id, amount: qs('ep_amount').value, date: J.jstr(qs('ep_date').value), method: qs('ep_method').value, reference: qs('ep_ref').value.trim(), note: qs('ep_note').value.trim() })
        .then(function (r) { if (!r.success) return H.modalMsg(r.message); H.closeModal(); toast(r.message, 'success'); H.refreshBootstrap().then(again); });
    });
  }

  function openChargeModal(opts) {
    opts = opts || {};
    H.openModal({
      title: 'ثبتِ شهریه / قسطِ جدید', subtitle: 'برای تقسیمِ یک مبلغ به چند قسط از «برنامه‌ی اقساط» استفاده کنید.',
      body: '<form id="chForm" novalidate>' + (opts.studentId ? '' : field('', 'دانش‌آموز *', '<select id="ch_student"><option value="">انتخاب کنید…</option>' + STATE.students.filter(function (s) { return s.status === 'Active'; }).map(function (s) { return '<option value="' + s.id + '">' + v(s.fullName) + ' — ' + v(s.className) + '</option>'; }).join('') + '</select>')) +
        '<div class="pp-fgrid c3">' + field('', 'عنوان *', '<input type="text" id="ch_title" placeholder="مثلاً شهریه مهر">') + field('', 'مبلغ (تومان) *', '<input type="number" id="ch_amount" class="num-ltr">') + field('', 'سررسید (شمسی)', '<input type="date" id="ch_due">') + '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ثبت</button></div></form>'
    });
    U.amountPreview(qs('ch_amount'));
    qs('chForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var sid = opts.studentId || qs('ch_student').value;
      api('finance', 'addTuitionCharge', { studentId: sid, title: qs('ch_title').value.trim(), amount: qs('ch_amount').value, dueDate: J.jstr(qs('ch_due').value) })
        .then(function (r) { if (!r.success) return H.modalMsg(r.message); H.closeModal(); toast(r.message, 'success'); H.refreshBootstrap().then(again); });
    });
  }
  function openEditDueModal(due) {
    H.openModal({
      title: 'ویرایشِ شهریه / قسط',
      body: '<form id="edForm" novalidate><div class="pp-fgrid c3">' + field('', 'عنوان', '<input type="text" id="ed_title" value="' + v(due.title) + '">') + field('', 'مبلغ', '<input type="number" id="ed_amount" class="num-ltr" value="' + due.amount + '">') + field('', 'سررسید (شمسی)', '<input type="date" id="ed_due" value="' + J.iso(due.dueDateJ) + '">') + '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ذخیره</button></div></form>'
    });
    qs('edForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('finance', 'updateTuitionCharge', { tuitionId: due.id, title: qs('ed_title').value.trim(), amount: qs('ed_amount').value, dueDate: J.jstr(qs('ed_due').value) })
        .then(function (r) { if (!r.success) return H.modalMsg(r.message); H.closeModal(); toast(r.message, 'success'); H.refreshBootstrap().then(again); });
    });
  }
  function openPlanModal(studentId, name) {
    H.openModal({
      title: 'برنامه‌ی اقساط', subtitle: esc(name) + ' — مبلغ بینِ اقساط تقسیم می‌شود و سررسیدِ هر قسط یک ماهِ شمسی بعد از قبلی است.',
      body: '<form id="plForm" novalidate><div class="pp-fgrid c2">' + field('', 'عنوان', '<input type="text" id="pl_title" value="شهریه">') + field('', 'مبلغِ کل (تومان)', '<input type="number" id="pl_total" class="num-ltr">') + field('', 'تعداد اقساط (۲ تا ۲۴)', '<input type="number" id="pl_count" class="num-ltr" value="4" min="2" max="24">') + field('', 'سررسیدِ قسطِ اول (شمسی)', '<input type="date" id="pl_start" value="' + J.todayIso() + '">') + '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ساختِ اقساط</button></div></form>'
    });
    qs('plForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('installments', 'addInstallmentPlanForStudent', { studentId: studentId, totalAmount: qs('pl_total').value, count: qs('pl_count').value, startDate: J.jstr(qs('pl_start').value), titleBase: qs('pl_title').value.trim() })
        .then(function (r) { if (!r.success) return H.modalMsg(r.message); H.closeModal(); toast(r.message, 'success'); H.refreshBootstrap().then(again); });
    });
  }

  /* ============================== سررسید اقساط ============================== */
  var df = { q: '', cls: 'all', level: 'all', month: 'all', sort: 'urgency', group: false };
  function renderDues(body) {
    loading(body);
    api('finance', 'getDuesBoard', {}).then(function (d) {
      if (!d.success) return fail(body, d.message);
      var s = d.summary;
      var classes = {}; d.items.forEach(function (i) { classes[i.className] = 1; });
      body.innerHTML =
        '<div class="hs-stats c3">' + U.stat('alert', 'coral', short(s.overdueAmount), 'معوق', fa(d.byLevel.late1.count + d.byLevel.late2.count + d.byLevel.late3.count) + ' مورد') +
          U.stat('hourglass', 'honey', short(s.next7), 'تا ۷ روزِ آینده', fa(d.byLevel.today.count + d.byLevel.soon.count) + ' مورد') + U.stat('calendar', 'sky', short(s.next30), 'تا ۳۰ روزِ آینده') + '</div>' +
        '<div class="fl-legend-row" id="dfLv">' + '<button type="button" class="lvchip' + (df.level === 'all' ? ' on' : '') + '" data-lv="all"><b>' + fa(s.count) + '</b><span>همه</span></button>' + LV_ORDER.map(function (l) {
          var x = d.byLevel[l]; return '<button type="button" class="lvchip lv-' + l + (df.level === l ? ' on' : '') + (x.count ? '' : ' empty') + '" data-lv="' + l + '"><i></i><span>' + LV[l].label + '</span><b>' + fa(x.count) + '</b></button>';
        }).join('') + '</div>' +
        (d.months.length ? '<div class="fl-months" id="dfMonths"><button type="button" class="' + (df.month === 'all' ? 'on' : '') + '" data-m="all"><span>همه‌ی ماه‌ها</span><b>' + short(s.total) + '</b></button>' + d.months.map(function (m) {
          return '<button type="button" class="' + (df.month === m.key ? 'on' : '') + '" data-m="' + m.key + '"><span>' + v(m.label) + '</span><b>' + short(m.amount) + '</b><small>' + fa(m.count) + ' قسط</small></button>';
        }).join('') + '</div>' : '') +
        '<div class="hs-bar"><div class="hs-search-in">' + H.icon('search') + '<input type="search" id="dfQ" placeholder="دانش‌آموز، ولی یا عنوانِ قسط…" value="' + v(df.q) + '"></div>' +
          '<select class="select-chip" id="dfCls"><option value="all">همه‌ی کلاس‌ها</option>' + Object.keys(classes).map(function (c) { return '<option' + (df.cls === c ? ' selected' : '') + '>' + v(c) + '</option>'; }).join('') + '</select>' +
          '<select class="select-chip" id="dfSort">' + [['urgency', 'مرتب‌سازی: فوریت'], ['date', 'تاریخ سررسید'], ['amount', 'بیشترین مبلغ'], ['name', 'نامِ دانش‌آموز']].map(function (o) { return '<option value="' + o[0] + '"' + (df.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
          '<button type="button" class="pp-toggle' + (df.group ? ' on' : '') + '" id="dfGroup">' + H.icon('layers') + ' گروه‌بندی ماهانه</button><div class="sp"></div>' +
          '<button type="button" class="btn btn-outline btn-sm" id="dfCsv">' + ico('download') + ' خروجی اکسل</button></div>' +
        '<div id="dfList"></div>';

      var cur = [];
      function draw() {
        var q = df.q.trim().toLowerCase();
        var rows = d.items.filter(function (i) {
          if (df.level !== 'all' && i.level !== df.level) return false;
          if (df.cls !== 'all' && i.className !== df.cls) return false;
          if (df.month !== 'all' && (i.dueMonthKey || 'none') !== df.month) return false;
          if (q && (i.studentName + ' ' + i.parentName + ' ' + i.title).toLowerCase().indexOf(q) === -1) return false;
          return true;
        });
        if (df.sort === 'date') rows.sort(function (a, b) { return (a.dueTs == null) - (b.dueTs == null) || a.dueTs - b.dueTs; });
        else if (df.sort === 'amount') rows.sort(function (a, b) { return b.remaining - a.remaining; });
        else if (df.sort === 'name') rows.sort(function (a, b) { return a.studentName.localeCompare(b.studentName, 'fa'); });
        cur = rows;
        var host = qs('dfList');
        if (!rows.length) { host.innerHTML = H.emptyState('checkCirc', 'سررسیدی با این فیلتر پیدا نشد', 'فیلترها را تغییر دهید.'); return; }
        var total = rows.reduce(function (s2, r) { return s2 + r.remaining; }, 0);
        var html = '<div class="pp-count">' + fa(rows.length) + ' قسط · جمعِ مانده: ' + fullMoney(total) + '</div>';
        if (df.group) {
          var groups = {}, order = [];
          rows.forEach(function (r) { var k = r.dueMonthKey || 'none'; if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(r); });
          order.sort(function (a, b) { return a === 'none' ? 1 : b === 'none' ? -1 : a < b ? -1 : 1; });
          html += order.map(function (k) { var g = groups[k]; return '<h4 class="fl-gh">' + (k === 'none' ? 'بدون سررسید' : J.monthLabel(k)) + '<small>' + fa(g.length) + ' قسط · ' + fullMoney(g.reduce(function (s3, r) { return s3 + r.remaining; }, 0)) + '</small></h4><div class="fl-dlist">' + g.map(dueCard).join('') + '</div>'; }).join('');
        } else html += '<div class="fl-dlist">' + rows.map(dueCard).join('') + '</div>';
        host.innerHTML = html;
        host.querySelectorAll('[data-pay]').forEach(function (b) { b.addEventListener('click', function () { var it = rows.filter(function (r) { return r.tuitionId === b.getAttribute('data-pay'); })[0]; openPaymentModal({ studentId: it.studentId, dueId: it.tuitionId }); }); });
        host.querySelectorAll('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { var it = rows.filter(function (r) { return r.tuitionId === b.getAttribute('data-copy'); })[0]; copyReminder(it); }); });
      }
      draw();
      qs('dfLv').addEventListener('click', function (e) { var b = e.target.closest('[data-lv]'); if (!b) return; df.level = b.getAttribute('data-lv'); qs('dfLv').querySelectorAll('.lvchip').forEach(function (x) { x.classList.toggle('on', x === b); }); draw(); });
      var mo = qs('dfMonths'); if (mo) mo.addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (!b) return; df.month = b.getAttribute('data-m'); mo.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); draw(); });
      var qi = qs('dfQ'); qi.addEventListener('input', H.debounce(function () { df.q = qi.value; draw(); }, 150));
      qs('dfCls').addEventListener('change', function (e) { df.cls = e.target.value; draw(); });
      qs('dfSort').addEventListener('change', function (e) { df.sort = e.target.value; draw(); });
      qs('dfGroup').addEventListener('click', function (e) { df.group = !df.group; e.currentTarget.classList.toggle('on', df.group); draw(); });
      qs('dfCsv').addEventListener('click', function () {
        var head = ['دانش‌آموز', 'کلاس', 'ولی', 'تلفن', 'عنوان قسط', 'مبلغ', 'پرداخت‌شده', 'مانده', 'سررسید (شمسی)', 'وضعیت'];
        var csv = [head].concat(cur.map(function (r) { return [r.studentName, r.className, r.parentName, r.parentPhone, r.title, r.amount, r.paid, r.remaining, r.dueDateJ, relText(r).replace(/[۰-۹]/g, function (c) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(c); })]; }))
          .map(function (row) { return row.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
        U.saveBlob(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }), 'سررسید-اقساط-' + J.today().replace(/\//g, '-') + '.csv');
      });
    }).catch(function (e) { fail(body, e.message); });
  }
  function dueCard(it) {
    return '<article class="fl-du lv-' + it.level + '"><div class="rail"></div>' +
      '<a class="who" href="#/finance/student/' + encodeURIComponent(it.studentId) + '">' + initialsAv(it.studentName, it.imageUrl) + '<div class="t"><b>' + v(it.studentName) + '</b><small>' + v(it.className) + ' · ' + v(it.parentName) + '</small></div></a>' +
      '<div class="what"><b>' + v(it.title) + '</b><small>' + (it.dueDateJ ? fa(it.dueDateJ) + ' · ' + v(it.dueDateLong) : 'بدونِ سررسید') + '</small></div>' +
      '<div class="when">' + levelChip(it) + '</div>' +
      '<div class="amt"><b>' + fullMoney(it.remaining) + '</b>' + (it.paid ? '<small>از ' + fullMoney(it.amount) + '</small>' : '') + '</div>' +
      '<div class="acts"><button type="button" class="btn btn-primary btn-sm" data-pay="' + it.tuitionId + '">پرداخت</button>' +
        (it.parentPhone ? '<a class="hs-ib" title="تماس با ولی" href="tel:' + v(it.parentPhone) + '">' + H.icon('phone') + '</a>' : '') +
        '<button type="button" class="hs-ib" title="کپی متنِ یادآوری" data-copy="' + it.tuitionId + '">' + ico('copy') + '</button></div></article>';
  }
  function copyReminder(it) {
    var when = it.daysLate > 0 ? 'در تاریخ ' + it.dueDateJ + ' سررسید شده' : (it.daysLate === 0 ? 'امروز سررسید می‌شود' : 'در تاریخ ' + it.dueDateJ + ' سررسید می‌شود');
    var txt = 'ولیِ گرامیِ ' + it.studentName + '، قسطِ «' + it.title + '» به مبلغ ' + Math.round(it.remaining).toLocaleString('en-US') + ' تومان ' + when + '. لطفاً از طریقِ پنلِ اولیا اقدام فرمایید. با تشکر — آکادمی حانا';
    function ok() { toast('متنِ یادآوری کپی شد.', 'success'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, function () { window.prompt('متن را کپی کنید:', txt); });
    else window.prompt('متن را کپی کنید:', txt);
  }
})();
