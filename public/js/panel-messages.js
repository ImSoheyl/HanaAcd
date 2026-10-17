/* ==========================================================================
 *  panel-messages.js — «پیام‌ها» (هسته): صندوقِ گفتگوها، رشته‌یِ پیام، نوشتن، قالب‌ها، زمان‌بندی، پیش‌نویسِ خودکار
 *  چیدمان: ریل (پوشه‌ها و فیلترها) | فهرستِ فشرده | رشته‌یِ گفتگو | ستونِ زمینه (فقط صفحه‌یِ عریض)
 *  سبکِ بصری: «مه‌یِ آرام» — آبی‌سبزِ خنک، سطوحِ مات، حباب‌هایِ نرم؛ متفاوت از آلبوم/گزارش‌ها.
 *  ماژول‌هایِ دیگر (اطلاعیه‌ها، نظارت، تحلیل) با HanaMsg.registerMode ثبت می‌شوند.
 *  باید بعد از panel.js و پیش از panel-messages-ann.js / panel-messages-admin.js لود شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel;
  if (!H) return;
  var STATE = H.STATE, api = H.api, ROUTES = H.ROUTES, fa = H.fa;
  function esc(x) { return H.escapeHtml(x == null ? '' : String(x)); }
  function byId(id) { return document.getElementById(id); }

  /* ------------------------------ آیکن‌ها ------------------------------ */
  var P = {
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    pin: '<path d="M12 17v5"/><path d="M9 3h6l-1 6 3 3v2H7v-2l3-3z"/>',
    archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 12h4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<path d="M4 12.5 9 18 20 6"/>',
    check2: '<path d="M2 12.5 6.5 17 15 8"/><path d="M8.5 12.5 13 17 21.5 8"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    back: '<path d="M9 6l6 6-6 6"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    template: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18.5 14.5A6.5 6.5 0 0 1 21.5 20"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h2l4 4V6l-4 4H4a1 1 0 0 0-1 1z"/><path d="M14.5 8a4 4 0 0 1 0 8"/><path d="M17.5 5a8 8 0 0 1 0 14"/>',
    shield: '<path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    mailopen: '<path d="M3 10 12 4l9 6v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="m3 10 9 6 9-6"/>',
    warn: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.01"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9.5v.01M15 9.5v.01"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    kbd: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    reply: '<path d="M10 9 4 14l6 5"/><path d="M4 14h10a6 6 0 0 0 6-6V5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>'
  };
  function ico(n, s) {
    s = s || 18;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (P[n] || P.chat) + '</svg>';
  }

  /* ------------------------------ ثابت‌ها ------------------------------ */
  var ROLE_FA = { Parent: 'ولی', Teacher: 'معلم', Manager: 'مدیر', Founder: 'مؤسس' };
  var PRI = { Normal: { fa: 'عادی', next: 'Important' }, Important: { fa: 'مهم', next: 'Urgent' }, Urgent: { fa: 'فوری', next: 'Normal' } };
  var REACTIONS = ['❤️', '👍', '🙏', '😊', '👏'];
  var PARENT_QUICK = ['👍 متوجه شدم', 'ممنون از اطلاع‌رسانی 🙏', 'بله، حتماً', 'امروز می‌آیم', 'لطفاً با من تماس بگیرید', 'بعداً پاسخ می‌دهم'];
  var DEFAULT_TEMPLATES = [
    { id: 'd1', title: 'روزِ خوب', category: 'تشویق', body: 'سلام {نام_ولی} عزیز 🌿 {نام_فرزند} امروز روزِ خیلی خوبی داشت و در فعالیت‌ها شاد و مشارکت‌کننده بود.', parent: true },
    { id: 'd2', title: 'لباسِ اضافه', category: 'یادآوری', body: 'سلام، لطفاً برایِ {نام_فرزند} یک دست لباسِ اضافه در کیفش بگذارید. ممنون 🙏', parent: true },
    { id: 'd3', title: 'تأخیرِ مجاز', category: 'یادآوری', body: 'سلام، ممنون که خبر دادید؛ مشکلی نیست. {نام_فرزند} را منتظریم 🌼', parent: true },
    { id: 'd4', title: 'درخواستِ تماس', category: 'عمومی', body: 'سلام، لطفاً در اولین فرصت با من تماس بگیرید تا درباره‌یِ {نام_فرزند} صحبت کنیم.', parent: true },
    { id: 'd5', title: 'بهبودی', category: 'سلامت', body: 'امیدوارم {نام_فرزند} زودتر حالش خوب شود 🌿 هر وقت آماده بود با آغوشِ باز منتظرش هستیم.', parent: true },
    { id: 'd6', title: 'ممنون', category: 'عمومی', body: 'ممنون از همکاری و حمایتِ شما 🙏', parent: false },
    { id: 'd7', title: 'دریافت شد', category: 'عمومی', body: 'پیام شما دریافت شد؛ پیگیری می‌کنم و خبر می‌دهم.', parent: false },
    { id: 'd8', title: 'هماهنگی جلسه', category: 'عمومی', body: 'سلام، برایِ هماهنگیِ زمانِ جلسه چه روز و ساعتی برایتان مناسب است؟', parent: false }
  ];
  var FOLDERS = [
    { k: 'all', fa: 'همه‌یِ گفتگوها', i: 'inbox' },
    { k: 'unread', fa: 'نخوانده', i: 'mail' },
    { k: 'await', fa: 'منتظرِ پاسخ شما', i: 'reply' },
    { k: 'urgent', fa: 'فوری', i: 'bolt' },
    { k: 'pinned', fa: 'پین‌شده', i: 'pin' },
    { k: 'draft', fa: 'پیش‌نویس', i: 'edit' },
    { k: 'sched', fa: 'زمان‌بندی‌شده', i: 'clock' },
    { k: 'archived', fa: 'آرشیو', i: 'archive' }
  ];

  /* ------------------------------ نام‌فضا و وضعیت ------------------------------ */
  var HM = window.HanaMsg = { modes: {}, order: [], ico: ico, esc: esc, fa: fa, P: P, ROLE_FA: ROLE_FA, PRI: PRI, REACTIONS: REACTIONS };
  var M = HM.M = {
    mode: 'inbox', folder: 'all', role: 'all', cls: 'all', q: '', limit: 60,
    contacts: [], meta: { policy: {}, annUnread: 0, pendingApprovals: 0, openFlags: 0 }, loaded: false,
    active: null, thread: [], threadSig: '', threadOther: null, sel: {}, templates: null,
    pri: 'Normal', schedAt: 0, sending: false, trayFor: null,
    pollC: null, pollT: null, lastDraftSaved: {}
  };
  function me() { return STATE.session || {}; }
  function isStaff() { return me().role !== 'Parent'; }
  function isAdmin() { return me().role === 'Manager' || me().role === 'Founder'; }
  HM.isStaff = isStaff; HM.isAdmin = isAdmin; HM.me = me;
  function call(fn, body) { return api('messages', fn, body || {}); }
  HM.call = call;
  function root() { return byId('mxRoot'); }
  /* ارتفاعِ واقعیِ ناحیه‌ی دید (با کیبوردِ موبایل کم می‌شود) تا کادر نوشتن زیرِ کیبورد نرود */
  (function () {
    var vv = window.visualViewport; if (!vv) return;
    function setVh() { document.documentElement.style.setProperty('--mx-vh', Math.round(vv.height) + 'px'); }
    vv.addEventListener('resize', setVh); setVh();
  })();
  function alive() { return !!root(); }
  /** عرضِ واقعیِ ناحیه‌یِ محتوا (نه پنجره): s < 760 ≤ m < 1100 ≤ l — برایِ CSS با data-w ثبت می‌شود */
  function widthClass(w) { return w < 760 ? 's' : (w < 1100 ? 'm' : 'l'); }
  function isNarrow() { var r = root(); return r ? r.getAttribute('data-w') === 's' : window.innerWidth < 760; }
  function watchWidth() {
    var r = root(); if (!r) return;
    function apply(w) { var c = widthClass(w || window.innerWidth); if (r.getAttribute('data-w') !== c) r.setAttribute('data-w', c); }
    apply(r.getBoundingClientRect().width);
    if (M.ro) { try { M.ro.disconnect(); } catch (e) { /* ignore */ } M.ro = null; }
    if (window.ResizeObserver) { M.ro = new ResizeObserver(function (en) { if (!alive()) { M.ro.disconnect(); return; } apply(en[0].contentRect.width); }); M.ro.observe(r); }
    else window.addEventListener('resize', function () { if (alive()) apply(r.getBoundingClientRect().width); });
  }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  HM.lsGet = lsGet; HM.lsSet = lsSet;

  /* ------------------------------ زمان ------------------------------ */
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function hhmm(ts) { var d = new Date(ts); return fa(pad2(d.getHours()) + ':' + pad2(d.getMinutes())); }
  function sameDay(a, b) { return a.toDateString() === b.toDateString(); }
  function jdate(d) { try { return window.HanaJ ? window.HanaJ.show(d) : new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'long', day: 'numeric' }).format(d); } catch (e) { return d.toLocaleDateString('fa-IR'); } }
  function timeShort(ts) {
    if (!ts) return '';
    var d = new Date(ts), now = new Date();
    if (sameDay(d, now)) return hhmm(ts);
    var y = new Date(now); y.setDate(y.getDate() - 1);
    if (sameDay(d, y)) return 'دیروز';
    return fa(jdate(d));
  }
  function dayLabel(ts) {
    var d = new Date(ts), now = new Date();
    if (sameDay(d, now)) return 'امروز';
    var y = new Date(now); y.setDate(y.getDate() - 1);
    if (sameDay(d, y)) return 'دیروز';
    return fa(window.HanaJ && window.HanaJ.long ? window.HanaJ.long(d) : jdate(d));
  }
  function fmtWhen(ts) {
    var d = new Date(ts), now = new Date();
    var t = hhmm(ts);
    if (sameDay(d, now)) return 'امروز ' + t;
    var tm = new Date(now); tm.setDate(tm.getDate() + 1);
    if (sameDay(d, tm)) return 'فردا ' + t;
    return fa(jdate(d)) + ' ' + t;
  }
  function span(ms) {
    var m = Math.round(ms / 60000);
    if (m < 1) return 'کمتر از یک دقیقه';
    if (m < 60) return fa(m) + ' دقیقه';
    var h = Math.round(m / 60);
    if (h < 24) return fa(h) + ' ساعت';
    return fa(Math.round(h / 24)) + ' روز';
  }
  HM.timeShort = timeShort; HM.fmtWhen = fmtWhen; HM.span = span; HM.dayLabel = dayLabel; HM.hhmm = hhmm;

  function schedulePresets() {
    var now = new Date(), out = [];
    out.push({ label: 'یک ساعت دیگر', at: now.getTime() + 3600000 });
    var tonight = new Date(now); tonight.setHours(19, 0, 0, 0);
    if (tonight.getTime() > now.getTime() + 600000) out.push({ label: 'امشب ' + fa('19:00'), at: tonight.getTime() });
    var tm = new Date(now); tm.setDate(tm.getDate() + 1); tm.setHours(7, 30, 0, 0);
    out.push({ label: 'فردا صبح ' + fa('07:30'), at: tm.getTime() });
    var tm2 = new Date(tm); tm2.setHours(16, 0, 0, 0);
    out.push({ label: 'فردا عصر ' + fa('16:00'), at: tm2.getTime() });
    return out;
  }
  HM.schedulePresets = schedulePresets;
  function inQuiet(d) {
    var pol = M.meta.policy || {}; var s = pol.quietStart || '21:00', e = pol.quietEnd || '07:00';
    var cur = d.getHours() * 60 + d.getMinutes();
    var a = parseInt(s.slice(0, 2), 10) * 60 + parseInt(s.slice(3), 10), b = parseInt(e.slice(0, 2), 10) * 60 + parseInt(e.slice(3), 10);
    return a > b ? (cur >= a || cur < b) : (cur >= a && cur < b);
  }
  function quietEndAt() {
    var pol = M.meta.policy || {}; var e = pol.quietEnd || '07:00';
    var d = new Date(); d.setHours(parseInt(e.slice(0, 2), 10), parseInt(e.slice(3), 10), 0, 0);
    if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  HM.inQuiet = inQuiet; HM.quietEndAt = quietEndAt;
  function toLocalInput(ts) { var d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  HM.toLocalInput = toLocalInput;

  /* ------------------------------ اعلان‌ها، واگرد، برگه ------------------------------ */
  function live(text) {
    var l = byId('mxLive'); if (!l) return;
    l.textContent = ''; setTimeout(function () { l.textContent = text; }, 30);
  }
  HM.live = live;
  function toasts() {
    var t = byId('mxToasts');
    if (!t) { t = document.createElement('div'); t.id = 'mxToasts'; t.className = 'mx mx-toasts'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    return t;
  }
  function toast(text, kind, ms) {
    var host = toasts(); var el = document.createElement('div');
    el.className = 'mx-toast ' + (kind || '');
    el.innerHTML = '<span>' + esc(text) + '</span>';
    host.appendChild(el); live(text);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 250); }, ms || 3200);
    return el;
  }
  HM.toast = toast;
  function undoToast(text, onUndo, ms) {
    var host = toasts(); var el = document.createElement('div');
    el.className = 'mx-toast undo';
    el.innerHTML = '<span>' + esc(text) + '</span><button type="button" class="mx-tundo">' + ico('undo', 15) + ' واگرد</button><i class="mx-tbar"></i>';
    var dur = ms || 7000;
    el.querySelector('.mx-tbar').style.animationDuration = dur + 'ms';
    host.appendChild(el); live(text);
    var done = false;
    function kill() { if (done) return; done = true; el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 250); }
    el.querySelector('.mx-tundo').addEventListener('click', function () { if (done) return; kill(); try { onUndo(); } catch (e) { /* ignore */ } });
    setTimeout(kill, dur);
    return el;
  }
  HM.undoToast = undoToast;

  var sheetEl = null, sheetPrev = null;
  function closeSheet() {
    if (!sheetEl) return;
    var s = sheetEl; sheetEl = null; var cb = s._onClose;
    s.classList.add('out'); document.body.classList.remove('mx-lock');
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 180);
    if (cb) { try { cb(); } catch (e) { /* ignore */ } }
    if (sheetPrev && sheetPrev.focus && document.body.contains(sheetPrev)) { try { sheetPrev.focus(); } catch (e) { /* ignore */ } }
  }
  function openSheet(o) {
    if (sheetEl) closeSheet();
    sheetPrev = document.activeElement;
    var w = document.createElement('div');
    w.className = 'mx mx-sheetwrap' + (o.wide ? ' wide' : '') + (o.xwide ? ' xwide' : '');
    w.innerHTML = '<div class="mx-scrim" data-x></div><section class="mx-sheet" role="dialog" aria-modal="true" aria-labelledby="mxShT">' +
      '<header class="mx-sh-h"><div><h3 id="mxShT">' + esc(o.title || '') + '</h3>' + (o.sub ? '<p>' + esc(o.sub) + '</p>' : '') + '</div><button type="button" class="mx-ib" data-x aria-label="بستن">' + ico('close') + '</button></header>' +
      '<div class="mx-sh-b" id="mxShB">' + (o.body || '') + '</div></section>';
    document.body.appendChild(w); document.body.classList.add('mx-lock');
    w._onClose = o.onClose; sheetEl = w;
    w.addEventListener('click', function (e) { if (e.target.closest('[data-x]')) closeSheet(); });
    w.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); closeSheet(); return; }
      if (e.key === 'Tab') {
        var f = w.querySelectorAll('button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"]),a[href]');
        if (!f.length) return; var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    if (o.onMount) o.onMount(w);
    var af = w.querySelector('[data-autofocus]') || w.querySelector('textarea,input,select,button.mx-btn');
    if (af) setTimeout(function () { try { af.focus(); } catch (e) { /* ignore */ } }, 40);
    return w;
  }
  HM.openSheet = openSheet; HM.closeSheet = closeSheet;
  function ask(o) {
    return new Promise(function (resolve) {
      var done = false;
      openSheet({
        title: o.title, sub: o.sub,
        body: (o.text ? '<p class="mx-ask-t">' + esc(o.text) + '</p>' : '') + (o.input ? '<textarea class="mx-ta" id="mxAskIn" rows="3" maxlength="300" placeholder="' + esc(o.input) + '" data-autofocus></textarea>' : '') +
          '<div class="mx-sh-act"><button type="button" class="mx-btn" data-x>انصراف</button><button type="button" class="mx-btn ' + (o.danger ? 'danger' : 'primary') + '" id="mxAskOk">' + esc(o.ok || 'تأیید') + '</button></div>',
        onMount: function (w) {
          w.querySelector('#mxAskOk').addEventListener('click', function () {
            var v = o.input ? w.querySelector('#mxAskIn').value.trim() : true;
            if (o.input && o.required && !v) { w.querySelector('#mxAskIn').focus(); toast('این بخش لازم است.', 'warn'); return; }
            done = true; closeSheet(); resolve(v);
          });
        },
        onClose: function () { if (!done) resolve(null); }
      });
    });
  }
  HM.ask = ask;

  /* ------------------------------ ثبتِ حالت‌ها و پوسته ------------------------------ */
  HM.registerMode = function (key, def) {
    HM.modes[key] = def;
    if (HM.order.indexOf(key) < 0) HM.order.push(key);
    HM.order.sort(function (a, b) { return (HM.modes[a].order || 50) - (HM.modes[b].order || 50); });
  };
  HM.registerMode('inbox', { label: 'گفتگوها', icon: 'chat', order: 10, badge: function () { return totalUnread(); }, render: renderInbox });

  function allowedModes() {
    return HM.order.filter(function (k) { var d = HM.modes[k]; return !d.roles || d.roles.indexOf(me().role) > -1; });
  }
  function totalUnread() {
    var n = 0; M.contacts.forEach(function (c) { if (!c.archived) n += (c.unreadCount || 0) + (c.markedUnread && !c.unreadCount ? 1 : 0); });
    return n;
  }
  function refreshBadges() {
    allowedModes().forEach(function (k) {
      var b = document.querySelector('[data-mode="' + k + '"] .mx-mb'); if (!b) return;
      var n = HM.modes[k].badge ? HM.modes[k].badge() : 0;
      b.textContent = n > 99 ? fa('99+') : fa(n); b.hidden = !n;
    });
    var total = totalUnread() + (M.meta.annUnread || 0) + (M.meta.pendingApprovals || 0) + (M.meta.openFlags || 0);
    try { H.setNavBadge('messages', total); } catch (e) { /* ignore */ }
    try { if (navigator.setAppBadge) { if (total > 0) navigator.setAppBadge(total); else navigator.clearAppBadge(); } } catch (e) { /* ignore */ }
    var sub = byId('mxSub');
    if (sub) {
      var aw = M.contacts.filter(function (c) { return !c.archived && c.awaitingSince; }).length, un = totalUnread();
      sub.textContent = un || aw ? (un ? fa(un) + ' پیامِ نخوانده' : '') + (un && aw ? ' · ' : '') + (aw ? fa(aw) + ' گفتگو منتظرِ پاسخ' : '') : 'همه‌چیز مرتب است — پیامِ بی‌پاسخ ندارید ✨';
    }
  }
  HM.refreshBadges = refreshBadges;

  ROUTES.messages = function (view) {
    HM.view = view; stopPolling();
    view.innerHTML =
      '<div class="mx mx-root" id="mxRoot" data-mode="' + M.mode + '">' +
        '<header class="mx-top"><div class="mx-brand"><span class="mx-logo">' + ico('chat', 22) + '</span><div><h2>پیام‌ها</h2><p id="mxSub">در حال بارگذاری…</p></div></div>' +
          '<nav class="mx-modes" id="mxModes" role="tablist" aria-label="بخش‌هایِ پیام"></nav>' +
          '<div class="mx-topact" id="mxTopAct"></div></header>' +
        '<div class="mx-stage" id="mxStage"><div class="mx-loading"><i></i><i></i><i></i></div></div>' +
        '<div class="mx-sr" id="mxLive" aria-live="polite"></div>' +
      '</div>';
    watchWidth(); drawModes(); drawTopActions();
    loadContacts(true, function () { setMode(M.mode, true); });
    initSocket(); startPolling();
  };
  function drawModes() {
    var host = byId('mxModes'); if (!host) return;
    host.innerHTML = allowedModes().map(function (k) {
      var d = HM.modes[k];
      return '<button type="button" role="tab" class="mx-mode' + (k === M.mode ? ' on' : '') + '" data-mode="' + k + '" aria-selected="' + (k === M.mode) + '">' + ico(d.icon, 19) + '<span>' + esc(d.label) + '</span><b class="mx-mb" hidden></b></button>';
    }).join('');
    host.onclick = function (e) { var b = e.target.closest('.mx-mode'); if (b) setMode(b.getAttribute('data-mode')); };
    host.onkeydown = function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var ks = allowedModes(), i = ks.indexOf(M.mode); i += (e.key === 'ArrowLeft' ? 1 : -1); // RTL
      if (i < 0) i = ks.length - 1; if (i >= ks.length) i = 0; setMode(ks[i]);
      var b = host.querySelector('.mx-mode.on'); if (b) b.focus();
    };
    refreshBadges();
  }
  function drawTopActions() {
    var host = byId('mxTopAct'); if (!host) return;
    host.innerHTML = '<button type="button" class="mx-btn primary" id="mxNewMsg">' + ico('edit', 17) + '<span>پیامِ جدید</span></button>' +
      (isStaff() ? '<button type="button" class="mx-btn" id="mxNewAnn">' + ico('megaphone', 17) + '<span>اطلاعیه</span></button>' : '');
    byId('mxNewMsg').addEventListener('click', function () { newMessage(); });
    var na = byId('mxNewAnn'); if (na) na.addEventListener('click', function () { if (HM.openStudio) HM.openStudio(); });
  }
  function setMode(key, force) {
    if (!HM.modes[key]) key = 'inbox';
    if (key !== M.mode || force) { if (M.mode === 'inbox' && key !== 'inbox') { /* نگه‌داریِ گفتگوی فعال */ } }
    M.mode = key;
    var r = root(); if (r) { r.setAttribute('data-mode', key); r.classList.remove('has-active'); }
    drawModes();
    var stage = byId('mxStage'); if (!stage) return;
    stage.innerHTML = '';
    HM.modes[key].render(stage);
    if (key !== 'inbox') { M.active = null; }
    refreshBadges();
  }
  HM.setMode = setMode;

  /* ------------------------------ بارگذاری ------------------------------ */
  function loadContacts(first, cb) {
    call('getMessageableContacts', {}).then(function (res) {
      if (!alive()) return;
      if (!res.success) { if (first) byId('mxStage').innerHTML = H.emptyState('chat', 'خطا در بارگذاری', res.message || ''); return; }
      M.contacts = res.contacts || []; M.meta = res.meta || M.meta; M.loaded = true;
      refreshBadges();
      if (cb) cb(true);
    }).catch(function (e) { if (first && alive()) byId('mxStage').innerHTML = H.emptyState('chat', 'خطا در ارتباط با سرور', e.message || ''); });
  }
  HM.loadContacts = loadContacts;
  function contact(id) { for (var i = 0; i < M.contacts.length; i++) if (String(M.contacts[i].id) === String(id)) return M.contacts[i]; return null; }
  HM.contact = contact;
  function loadTemplates(cb) {
    if (M.templates) return cb && cb(M.templates);
    call('getMessageTemplates', {}).then(function (r) { M.templates = (r && r.templates) || []; cb && cb(M.templates); }).catch(function () { M.templates = []; cb && cb([]); });
  }
  HM.loadTemplates = loadTemplates;
  function startPolling() {
    stopPolling();
    M.pollC = setInterval(function () {
      if (!alive()) return stopPolling();
      if (document.hidden) return;
      loadContacts(false, function () { if (M.mode === 'inbox') { drawRail(); drawRows(); drawCtx(); } });
    }, 12000);
    M.pollT = setInterval(function () {
      if (!alive()) return stopPolling();
      if (document.hidden || !M.active || M.mode !== 'inbox') return;
      if (socket && socket.connected && Math.random() > 0.15) return; // با سوکتِ زنده، فقط گاهی برایِ اطمینان
      loadThread(M.active, false);
    }, 4000);
  }
  function stopPolling() { if (M.pollC) clearInterval(M.pollC); if (M.pollT) clearInterval(M.pollT); M.pollC = M.pollT = null; }

  /* ------------------------------ سوکتِ زنده ------------------------------ */
  var socket = null, typingTimers = {}, typingSend = null;
  function initSocket() {
    if (socket || typeof window.io !== 'function' || !STATE.token) return;
    try { socket = window.io({ path: '/socket.io', auth: { token: STATE.token }, transports: ['websocket', 'polling'] }); } catch (e) { socket = null; return; }
    socket.on('dm:new', function (m) {
      if (!alive()) return;
      var mine = String(m.fromUserId) === String(me().userId);
      var otherId = mine ? m.toUserId : m.fromUserId;
      var c = contact(otherId);
      if (!c) { loadContacts(false, function () { drawRail(); drawRows(); }); return; }
      c.lastMessage = m.deleted ? 'پیام پس گرفته شد' : m.body; c.lastAt = m.createdAt; c.lastMine = mine; c.lastPriority = m.priority || 'Normal'; c.archived = false;
      c.awaitingSince = mine ? 0 : m.createdAt;
      var viewing = M.mode === 'inbox' && String(M.active) === String(otherId) && !document.hidden;
      if (!mine && !viewing) { c.unreadCount = (c.unreadCount || 0) + 1; if (m.priority === 'Urgent') c.urgentUnread = (c.urgentUnread || 0) + 1; }
      if (viewing) {
        if (!M.thread.some(function (t) { return String(t.id) === String(m.id); })) {
          // جایگزینی پیامِ موقتِ خودم اگر همین است
          M.thread = M.thread.filter(function (t) { return !(t.pending && mine && t.body === m.body); });
          M.thread.push(m); renderThread(false);
        }
        if (!mine) call('getConversationThread', { otherUserId: otherId, limit: 20 });
      } else if (!mine) {
        toast((m.fromName || 'پیامِ جدید') + ': ' + String(m.body || '').slice(0, 60), 'info');
        live('پیامِ جدید از ' + (m.fromName || ''));
      }
      refreshBadges();
      if (M.mode === 'inbox') { drawRows(); drawRail(); }
    });
    socket.on('dm:read', function () {
      var ch = false; M.thread.forEach(function (m) { if (m.mine && !m.isRead && m.status !== 'Scheduled') { m.isRead = true; ch = true; } });
      if (ch && M.mode === 'inbox') renderThread(false);
    });
    socket.on('dm:update', function (p) {
      if (!alive() || !p) return;
      var other = String(p.fromUserId) === String(me().userId) ? p.toUserId : p.fromUserId;
      if (M.mode === 'inbox' && String(M.active) === String(other)) loadThread(other, false);
      else loadContacts(false, function () { if (M.mode === 'inbox') drawRows(); });
    });
    socket.on('typing:update', function (p) {
      var st = byId('mxHeadSt'); if (!st || String(M.active) !== String(p.fromUserId)) return;
      clearTimeout(typingTimers[p.fromUserId]);
      if (p.typing) {
        st.textContent = 'در حال نوشتن…'; st.classList.add('typing');
        typingTimers[p.fromUserId] = setTimeout(function () { st.classList.remove('typing'); st.textContent = statusLabel(contact(p.fromUserId)); }, 4000);
      } else { st.classList.remove('typing'); st.textContent = statusLabel(contact(p.fromUserId)); }
    });
    socket.on('presence:update', function (p) {
      var c = contact(p.userId); if (!c) return;
      c.online = !!p.online; if (p.lastActiveAt) c.lastActiveAt = p.lastActiveAt;
      if (M.mode === 'inbox') { drawRows(); var d = byId('mxHeadDot'); if (d && String(M.active) === String(p.userId)) d.hidden = !p.online; }
    });
  }
  function sendTyping(to, on) { if (socket) socket.emit(on ? 'typing:start' : 'typing:stop', { toUserId: to }); }

  function statusLabel(c) {
    if (!c) return '';
    if (c.online) return 'آنلاین';
    if (!c.lastActiveAt) return roleLine(c);
    var mins = Math.round((Date.now() - new Date(c.lastActiveAt).getTime()) / 60000);
    if (mins < 1) return 'همین الان آنلاین بود';
    if (mins < 60) return 'بازدید ' + fa(mins) + ' دقیقه پیش';
    var hrs = Math.round(mins / 60);
    if (hrs < 24) return 'بازدید ' + fa(hrs) + ' ساعت پیش';
    return 'آخرین بازدید ' + fa(jdate(new Date(c.lastActiveAt)));
  }
  function roleLine(c) { return (c.subLabel || ROLE_FA[c.role] || '') + (c.className && c.role === 'Parent' ? ' · ' + c.className : ''); }

  /* ======================================================================
   *  صندوق (Inbox)
   * ====================================================================== */
  function renderInbox(host) {
    host.innerHTML =
      '<div class="mx-inbox' + (M.active ? ' has-active' : '') + '" id="mxInbox">' +
        '<section class="mx-list" id="mxList" aria-label="فهرستِ گفتگوها">' +
          '<div class="mx-lhead"><label class="mx-search">' + ico('search', 17) + '<input type="search" id="mxQ" placeholder="جست‌وجوی افراد، فرزند، کلاس یا متن…" value="' + esc(M.q) + '" autocomplete="off" aria-label="جست‌وجو در گفتگوها"></label>' +
            '<button type="button" class="mx-ib" id="mxSelMode" title="انتخابِ گروهی" aria-label="انتخابِ گروهی" aria-pressed="false">' + ico('list', 18) + '</button>' +
            (isStaff() ? '<button type="button" class="mx-ib" id="mxTpl" title="قالب‌هایِ پیام" aria-label="قالب‌هایِ پیام">' + ico('template', 18) + '</button>' : '') +
            '<button type="button" class="mx-ib mx-keysbtn" id="mxKeys" title="میانبرهایِ صفحه‌کلید" aria-label="میانبرهایِ صفحه‌کلید">' + ico('kbd', 18) + '</button></div>' +
          '<aside class="mx-rail" id="mxRail" aria-label="پوشه‌ها و فیلترها"></aside>' +
          '<div id="mxBulk"></div><div class="mx-rows" id="mxRows" role="list"></div>' +
        '</section>' +
        '<section class="mx-pane" id="mxPane" aria-label="گفتگو"></section>' +
        '<div class="mx-ctxscrim" id="mxCtxScrim"></div>' +
        '<aside class="mx-ctx" id="mxCtx" aria-label="جزئیاتِ گفتگو"></aside>' +
      '</div>';
    var q = byId('mxQ');
    q.addEventListener('input', H.debounce(function () { M.q = q.value; M.limit = 60; drawRows(); }, 120));
    byId('mxSelMode').addEventListener('click', function () {
      var on = !byId('mxInbox').classList.contains('selmode'); byId('mxInbox').classList.toggle('selmode', on); this.setAttribute('aria-pressed', on);
      if (!on) { M.sel = {}; drawRows(); drawBulk(); }
    });
    wireRows();
    var tb = byId('mxTpl'); if (tb) tb.addEventListener('click', function () { openTemplates(); });
    byId('mxKeys').addEventListener('click', function () { showKeys(); });
    byId('mxCtxScrim').addEventListener('click', function () { setCtx(false); });
    drawRail(); drawRows(); drawBulk();
    if (M.active && contact(M.active)) openThread(M.active, true); else { M.active = null; drawWelcome(); drawCtx(); }
    loadTemplates();
  }

  /* ---- ریل: پوشه‌ها و فیلترها ---- */
  function inFolder(c, k) {
    switch (k) {
      case 'all': return !c.archived;
      case 'unread': return !c.archived && (c.unreadCount > 0 || c.markedUnread);
      case 'pinned': return !c.archived && c.pinned;
      case 'await': return !c.archived && !!c.awaitingSince;
      case 'urgent': return !c.archived && (c.urgentUnread > 0 || (c.lastPriority === 'Urgent' && c.awaitingSince));
      case 'draft': return !!c.draft;
      case 'sched': return c.scheduledCount > 0;
      case 'archived': return !!c.archived;
    }
    return true;
  }
  function folderCounts() {
    var o = {}; FOLDERS.forEach(function (f) { o[f.k] = 0; });
    M.contacts.forEach(function (c) { if (!hasThread(c)) return; FOLDERS.forEach(function (f) { if (inFolder(c, f.k)) o[f.k] += 1; }); });
    return o;
  }
  function classList() {
    var s = {}; M.contacts.forEach(function (c) { if (c.className) s[c.className] = (s[c.className] || 0) + 1; });
    return Object.keys(s).sort();
  }
  function drawRail() {
    var rail = byId('mxRail'); if (!rail) return;
    var cnt = folderCounts(), staff = isStaff();
    var folders = FOLDERS.filter(function (f) { return staff || (f.k !== 'urgent' || cnt.urgent) ; });
    var html = '<div class="mx-folders" role="group" aria-label="پوشه‌ها">' + folders.map(function (f) {
      var n = cnt[f.k];
      return '<button type="button" class="mx-fold' + (M.folder === f.k ? ' on' : '') + (f.k === 'urgent' && n ? ' hot' : '') + '" data-f="' + f.k + '" aria-pressed="' + (M.folder === f.k) + '">' + ico(f.i, 17) + '<span>' + esc(f.k === 'await' && !staff ? 'منتظرِ پاسخ شما' : f.fa) + '</span>' + (n ? '<b>' + fa(n > 99 ? '99+' : n) + '</b>' : '') + '</button>';
    }).join('') + '</div>';
    if (staff) {
      var roles = [['all', 'همه'], ['Parent', 'اولیا'], ['Teacher', 'معلمان'], ['Mgmt', 'مدیریت']];
      html += '<div class="mx-fgroup"><span class="mx-flab">نقش</span><div class="mx-chipset" role="group" aria-label="فیلتر نقش">' + roles.map(function (r) {
        return '<button type="button" class="mx-chip' + (M.role === r[0] ? ' on' : '') + '" data-r="' + r[0] + '" aria-pressed="' + (M.role === r[0]) + '">' + r[1] + '</button>';
      }).join('') + '</div></div>';
      var cls = classList();
      if (cls.length > 1) {
        html += '<div class="mx-fgroup"><span class="mx-flab">کلاس</span><div class="mx-chipset" role="group" aria-label="فیلتر کلاس"><button type="button" class="mx-chip' + (M.cls === 'all' ? ' on' : '') + '" data-c="all">همه</button>' +
          cls.map(function (n) { return '<button type="button" class="mx-chip' + (M.cls === n ? ' on' : '') + '" data-c="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div></div>';
      }
    }
    rail.innerHTML = html;
    rail.onclick = function (e) {
      var f = e.target.closest('[data-f]'), r = e.target.closest('[data-r]'), c = e.target.closest('[data-c]');
      if (f) { M.folder = f.getAttribute('data-f'); M.limit = 60; drawRail(); drawRows(); }
      else if (r) { M.role = r.getAttribute('data-r'); M.limit = 60; drawRail(); drawRows(); }
      else if (c) { M.cls = c.getAttribute('data-c'); M.limit = 60; drawRail(); drawRows(); }
    };
  }

  /* ---- فهرست ---- */
  /** فقط افرادی که پیش‌تر گفتگو/پیش‌نویس/پیامِ زمان‌بندی‌شده دارند در فهرست می‌آیند؛ بقیه‌ی افراد با جست‌وجو پیدا می‌شوند */
  function hasThread(c) { return !!(c.lastAt > 0 || c.scheduledCount > 0 || c.draft || c.pinned || c.markedUnread || c.unreadCount > 0); }
  function filtered() {
    var q = M.q.trim().toLowerCase();
    var list = M.contacts.filter(function (c) {
      if (!q && !hasThread(c)) return false;
      if (!inFolder(c, M.folder)) return false;
      if (M.role === 'Parent' && c.role !== 'Parent') return false;
      if (M.role === 'Teacher' && c.role !== 'Teacher') return false;
      if (M.role === 'Mgmt' && c.role !== 'Manager' && c.role !== 'Founder') return false;
      if (M.cls !== 'all' && c.className !== M.cls) return false;
      if (q && (c.name + ' ' + (c.subLabel || '') + ' ' + (c.childName || '') + ' ' + (c.className || '') + ' ' + (c.lastMessage || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    if (M.folder === 'await') list.sort(function (a, b) { return a.awaitingSince - b.awaitingSince; });
    return list;
  }
  function tickHtml(c) {
    if (!c.lastMine) return '';
    return '<span class="mx-tk' + (c.lastRead ? ' read' : '') + '" title="' + (c.lastRead ? 'دیده شد' : 'ارسال شد') + '">' + ico(c.lastRead ? 'check2' : 'check', 14) + '</span>';
  }
  function rowHtml(c) {
    var sel = !!M.sel[c.id], act = String(M.active) === String(c.id);
    var unread = c.unreadCount > 0 || c.markedUnread;
    var prev;
    if (c.draft && !act) prev = '<span class="mx-pd">پیش‌نویس:</span> ' + esc(c.draft.slice(0, 60));
    else if (c.lastMessage) prev = tickHtml(c) + esc(String(c.lastMessage).replace(/\s+/g, ' ').slice(0, 70));
    else prev = '<span class="mx-muted">' + esc(roleLine(c)) + '</span>';
    var wait = c.awaitingSince && isStaff() ? '<span class="mx-wait" title="منتظرِ پاسخ">' + ico('clock', 12) + fa(span(Date.now() - c.awaitingSince)) + '</span>' : '';
    return '<div class="mx-row' + (act ? ' on' : '') + (unread ? ' unread' : '') + (sel ? ' sel' : '') + ' pri-' + (c.urgentUnread ? 'Urgent' : (c.unreadCount && c.lastPriority === 'Important' ? 'Important' : 'Normal')) + '" role="listitem" data-id="' + esc(c.id) + '">' +
      '<div class="mx-swbg a">' + ico(c.archived ? 'inbox' : 'archive', 20) + '<span>' + (c.archived ? 'بازگردانی' : 'آرشیو') + '</span></div>' +
      '<div class="mx-swbg b">' + ico('pin', 20) + '<span>' + (c.pinned ? 'برداشتنِ پین' : 'پین') + '</span></div>' +
      '<div class="mx-rowin">' +
        '<button type="button" class="mx-sel" aria-pressed="' + sel + '" aria-label="انتخابِ ' + esc(c.name) + '"><span class="mx-av r-' + c.role + '">' + H.avatarHtml(c.name, c.avatarUrl) + (c.online ? '<i class="mx-dot"></i>' : '') + '<em class="mx-tickbox">' + ico('check', 15) + '</em></span></button>' +
        '<button type="button" class="mx-open"><span class="mx-r1"><b>' + esc(c.name) + '</b><span class="mx-rl r-' + c.role + '">' + (ROLE_FA[c.role] || '') + '</span>' + (c.pinned ? '<span class="mx-pinned" aria-label="پین‌شده">' + ico('pin', 13) + '</span>' : '') + '<time>' + esc(timeShort(c.lastAt)) + '</time></span>' +
        '<span class="mx-r2"><span class="mx-pv">' + prev + '</span>' + wait + (c.scheduledCount ? '<span class="mx-sc" title="زمان‌بندی‌شده">' + ico('clock', 13) + fa(c.scheduledCount) + '</span>' : '') +
        (c.unreadCount ? '<span class="mx-bd' + (c.urgentUnread ? ' hot' : '') + '">' + fa(c.unreadCount > 9 ? '9+' : c.unreadCount) + '</span>' : (c.markedUnread ? '<span class="mx-bd dotonly" aria-label="علامت‌خورده"></span>' : '')) + '</span></button>' +
      '</div></div>';
  }
  function drawRows() {
    var host = byId('mxRows'); if (!host) return;
    var list = filtered();
    if (!M.loaded) { host.innerHTML = '<div class="mx-loading"><i></i><i></i><i></i></div>'; return; }
    if (!list.length) {
      var msgs = { all: ['هنوز گفتگویی ندارید', 'نامِ هر فرد را در کادرِ جست‌وجو بنویسید یا «پیامِ جدید» را بزنید تا گفتگو شروع شود.'], unread: ['همه را خوانده‌اید 🎉', 'پیامِ نخوانده‌ای ندارید.'], await: ['کسی منتظرِ پاسخ نیست ✨', 'همه‌یِ پیام‌ها پاسخ داده شده‌اند.'], urgent: ['پیامِ فوری نیست', 'پیام‌هایی که «فوری» علامت بخورند این‌جا می‌آیند.'], pinned: ['چیزی پین نشده', 'گفتگوهایِ مهم را با پین بالا نگه دارید.'], draft: ['پیش‌نویسی ندارید', 'متن‌هایِ نیمه‌کاره به‌طور خودکار ذخیره می‌شوند.'], sched: ['پیامِ زمان‌بندی‌شده‌ای نیست', 'از دکمه‌یِ ساعت کنارِ ارسال استفاده کنید.'], archived: ['آرشیو خالی است', 'گفتگوهایِ بایگانی‌شده این‌جا می‌مانند.'] };
      var m = M.q ? ['فردی با این نام پیدا نشد', 'نام، نامِ فرزند یا کلاس را امتحان کنید.'] : (msgs[M.folder] || msgs.all);
      host.innerHTML = '<div class="mx-empty small">' + ico(M.q ? 'search' : 'chat', 30) + '<b>' + m[0] + '</b><span>' + m[1] + '</span></div>';
      return;
    }
    var shown = list.slice(0, M.limit);
    host.innerHTML = shown.map(rowHtml).join('') + (list.length > shown.length ? '<button type="button" class="mx-more" id="mxMore">نمایشِ ' + fa(list.length - shown.length) + ' گفتگویِ دیگر</button>' : '');
    var more = byId('mxMore'); if (more) more.addEventListener('click', function () { M.limit += 60; drawRows(); });
  }
  function wireRows() {
    var host = byId('mxRows');
    host.addEventListener('click', function (e) {
      var row = e.target.closest('.mx-row'); if (!row) return;
      var id = row.getAttribute('data-id');
      if (e.target.closest('.mx-sel') || byId('mxInbox').classList.contains('selmode')) { toggleSel(id); return; }
      if (e.target.closest('.mx-open')) openThread(id);
    });
    host.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var cur = e.target.closest('.mx-row'); if (!cur) return;
      var nx = e.key === 'ArrowDown' ? cur.nextElementSibling : cur.previousElementSibling;
      if (nx && nx.classList.contains('mx-row')) { e.preventDefault(); nx.querySelector('.mx-open').focus(); }
    });
    // کشیدنِ انگشت: راست = آرشیو، چپ = پین
    var sw = null;
    host.addEventListener('touchstart', function (e) {
      var row = e.target.closest('.mx-row'); if (!row || e.touches.length !== 1) return;
      sw = { row: row, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, lock: false };
    }, { passive: true });
    host.addEventListener('touchmove', function (e) {
      if (!sw) return;
      var dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
      if (!sw.lock) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) sw.lock = true; else if (Math.abs(dy) > 12) { sw = null; return; } else return; }
      sw.dx = dx; sw.row.classList.add('swiping'); sw.row.style.setProperty('--sx', dx + 'px'); sw.row.setAttribute('data-sw', dx > 0 ? 'a' : 'b');
    }, { passive: true });
    host.addEventListener('touchend', function () {
      if (!sw) return; var s = sw; sw = null;
      s.row.classList.remove('swiping'); s.row.style.removeProperty('--sx'); s.row.removeAttribute('data-sw');
      if (!s.lock) return;
      var id = s.row.getAttribute('data-id'), c = contact(id); if (!c) return;
      if (s.dx > 90) bulkDo('archive_toggle', [id]); else if (s.dx < -90) bulkDo('pin_toggle', [id]);
    });
  }
  function toggleSel(id) {
    if (M.sel[id]) delete M.sel[id]; else M.sel[id] = true;
    drawRows(); drawBulk();
  }
  function selIds() { return Object.keys(M.sel); }
  function drawBulk() {
    var host = byId('mxBulk'); if (!host) return;
    var ids = selIds();
    if (!ids.length) { host.innerHTML = ''; return; }
    var arch = M.folder === 'archived';
    host.innerHTML = '<div class="mx-bulk" role="toolbar" aria-label="عملیاتِ گروهی"><b>' + fa(ids.length) + ' انتخاب</b>' +
      '<button type="button" class="mx-ib" data-b="read" title="علامتِ خوانده" aria-label="علامتِ خوانده">' + ico('mailopen', 18) + '</button>' +
      '<button type="button" class="mx-ib" data-b="unread" title="علامتِ نخوانده" aria-label="علامتِ نخوانده">' + ico('mail', 18) + '</button>' +
      '<button type="button" class="mx-ib" data-b="pin" title="پین" aria-label="پین">' + ico('pin', 18) + '</button>' +
      '<button type="button" class="mx-ib" data-b="' + (arch ? 'unarchive' : 'archive') + '" title="' + (arch ? 'بازگردانی' : 'آرشیو') + '" aria-label="' + (arch ? 'بازگردانی' : 'آرشیو') + '">' + ico(arch ? 'inbox' : 'archive', 18) + '</button>' +
      (isStaff() ? '<button type="button" class="mx-ib acc" data-b="send" title="ارسالِ پیام به انتخاب‌شده‌ها" aria-label="ارسالِ پیام به انتخاب‌شده‌ها">' + ico('send', 18) + '</button>' : '') +
      '<button type="button" class="mx-ib" data-b="all" title="انتخابِ همه‌یِ نمایش‌داده‌شده‌ها" aria-label="انتخابِ همه">' + ico('layers', 18) + '</button>' +
      '<button type="button" class="mx-ib" data-b="clear" title="لغو" aria-label="لغوِ انتخاب">' + ico('close', 18) + '</button></div>';
    host.onclick = function (e) {
      var b = e.target.closest('[data-b]'); if (!b) return; var k = b.getAttribute('data-b');
      if (k === 'clear') { M.sel = {}; byId('mxInbox').classList.remove('selmode'); byId('mxSelMode').setAttribute('aria-pressed', 'false'); drawRows(); drawBulk(); }
      else if (k === 'all') { filtered().slice(0, M.limit).forEach(function (c) { M.sel[c.id] = true; }); drawRows(); drawBulk(); }
      else if (k === 'send') newMessage(selIds());
      else bulkDo(k, selIds());
    };
  }
  /* عملیاتِ گروهی با به‌روزرسانیِ خوش‌بینانه و واگرد */
  function bulkDo(action, ids) {
    var actions = [];
    if (action === 'archive_toggle') { ids.forEach(function (id) { var c = contact(id); actions.push([id, c && c.archived ? 'unarchive' : 'archive']); }); }
    else if (action === 'pin_toggle' || action === 'pin') { var allPinned = ids.every(function (id) { var c = contact(id); return c && c.pinned; }); ids.forEach(function (id) { actions.push([id, action === 'pin_toggle' ? ((contact(id) || {}).pinned ? 'unpin' : 'pin') : (allPinned ? 'unpin' : 'pin')]); }); }
    else ids.forEach(function (id) { actions.push([id, action]); });
    var prev = [];
    actions.forEach(function (a) {
      var c = contact(a[0]); if (!c) return;
      prev.push({ id: c.id, pinned: c.pinned, archived: c.archived, markedUnread: c.markedUnread, unreadCount: c.unreadCount });
      applyLocal(c, a[1]);
    });
    M.sel = {}; var ib = byId('mxInbox'); if (ib) ib.classList.remove('selmode'); var sm = byId('mxSelMode'); if (sm) sm.setAttribute('aria-pressed', 'false');
    drawRows(); drawBulk(); drawRail(); refreshBadges();
    var grouped = {}; actions.forEach(function (a) { (grouped[a[1]] = grouped[a[1]] || []).push(a[0]); });
    var calls = Object.keys(grouped).map(function (k) { return call('bulkConversationState', { ids: grouped[k], action: k }); });
    Promise.all(calls).then(function (rs) {
      var bad = rs.filter(function (r) { return !r.success; })[0];
      if (bad) { toast(bad.message || 'خطا', 'error'); loadContacts(false, function () { drawRows(); drawRail(); }); return; }
      var label = { archive: 'آرشیو شد', unarchive: 'بازگردانی شد', pin: 'پین شد', unpin: 'پین برداشته شد', read: 'خوانده علامت خورد', unread: 'نخوانده علامت خورد' }[actions[0] && actions[0][1]] || 'انجام شد';
      undoToast(fa(prev.length) + ' گفتگو ' + label, function () {
        prev.forEach(function (p) { var c = contact(p.id); if (c) { c.pinned = p.pinned; c.archived = p.archived; c.markedUnread = p.markedUnread; c.unreadCount = p.unreadCount; } });
        drawRows(); drawRail(); refreshBadges();
        call('restoreConversationStates', { previous: prev });
      });
    }).catch(function (e) { toast(e.message || 'خطا', 'error'); });
  }
  function applyLocal(c, action) {
    if (action === 'archive') { c.archived = true; c.pinned = false; }
    else if (action === 'unarchive') c.archived = false;
    else if (action === 'pin') c.pinned = true;
    else if (action === 'unpin') c.pinned = false;
    else if (action === 'read') { c.unreadCount = 0; c.markedUnread = false; c.urgentUnread = 0; }
    else if (action === 'unread') c.markedUnread = true;
  }
  HM.bulkDo = bulkDo;

  /* ---- ریختنِ حالتِ یک گفتگو (پین/آرشیو/نخوانده) از سرصفحه ---- */
  function toggleState(id, key) {
    var c = contact(id); if (!c) return;
    bulkDo(key === 'pinned' ? 'pin_toggle' : key === 'archived' ? 'archive_toggle' : 'unread', [id]);
    if (key === 'archived' || key === 'markedUnread') { if (key === 'markedUnread') c.markedUnread = true; closeThread(); }
  }

  /* ======================================================================
   *  گفتگو (Thread)
   * ====================================================================== */
  function setCtx(on) {
    var ib = byId('mxInbox'); if (!ib) return;
    ib.classList.toggle('ctx-open', !!on);
    var b = byId('mxHInfo'); if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
  }
  function closeThread() {
    setCtx(false);
    M.active = null; M.thread = []; M.threadSig = '';
    var ib = byId('mxInbox'); if (ib) ib.classList.remove('has-active');
    var r = root(); if (r) r.classList.remove('has-active');
    drawRows(); drawWelcome(); drawCtx();
  }
  function openThread(id, silent) {
    var c = contact(id); if (!c) return;
    if (M.active && String(M.active) !== String(id)) flushDraft(M.active);
    M.active = id; M.thread = []; M.threadSig = ''; M.pri = 'Normal'; M.schedAt = 0; M.trayFor = null; setCtx(false);
    var ib = byId('mxInbox'); if (ib) ib.classList.add('has-active');
    var r = root(); if (r) r.classList.add('has-active');
    drawRows();
    var pane = byId('mxPane'); if (!pane) return;
    var blocked = me().role === 'Parent' && c.role === 'Teacher' && M.meta.policy && M.meta.policy.parentToTeacher === false;
    pane.innerHTML =
      '<header class="mx-head"><button type="button" class="mx-ib mx-backbtn" id="mxBack" aria-label="بازگشت به فهرست">' + ico('back', 20) + '</button>' +
        '<span class="mx-av lg r-' + c.role + '">' + H.avatarHtml(c.name, c.avatarUrl) + '<i class="mx-dot" id="mxHeadDot"' + (c.online ? '' : ' hidden') + '></i></span>' +
        '<div class="mx-hinfo"><b>' + esc(c.name) + '</b><span id="mxHeadSt">' + esc(statusLabel(c)) + '</span></div>' +
        '<div class="mx-hact"><button type="button" class="mx-ib" id="mxHInfo" title="اطلاعاتِ گفتگو" aria-label="اطلاعاتِ گفتگو" aria-expanded="false" aria-controls="mxCtx">' + ico('info', 18) + '</button><button type="button" class="mx-ib' + (c.pinned ? ' on' : '') + '" id="mxHPin" title="پین" aria-label="پین" aria-pressed="' + !!c.pinned + '">' + ico('pin', 18) + '</button>' +
        '<button type="button" class="mx-ib" id="mxHUnread" title="علامت‌گذاری به‌عنوان نخوانده" aria-label="علامت‌گذاری به‌عنوان نخوانده">' + ico('mail', 18) + '</button>' +
        '<button type="button" class="mx-ib" id="mxHArch" title="' + (c.archived ? 'بازگردانی' : 'آرشیو') + '" aria-label="' + (c.archived ? 'بازگردانی' : 'آرشیو') + '">' + ico(c.archived ? 'inbox' : 'archive', 18) + '</button></div></header>' +
      '<div class="mx-msgs" id="mxMsgs" role="log" aria-live="off" aria-label="پیام‌ها" tabindex="-1"><div class="mx-loading"><i></i><i></i><i></i></div></div>' +
      '<div class="mx-comp" id="mxComp">' + (blocked
        ? '<div class="mx-closed">' + ico('shield', 20) + '<span>ارسالِ پیام به معلم موقتاً از طرفِ مدیریت بسته است. برایِ موردِ ضروری به مدیر پیام بدهید.</span></div>'
        : '<div class="mx-chips" id="mxChips" aria-label="پاسخ‌هایِ سریع"></div><div class="mx-hint" id="mxHint" hidden></div>' +
          '<form class="mx-cbox" id="mxForm"><div class="mx-ctools">' +
            '<button type="button" class="mx-tool" id="mxPri" aria-label="اولویت: عادی" title="اولویتِ پیام">' + ico('flag', 17) + '<span>عادی</span></button>' +
            '<button type="button" class="mx-tool" id="mxSch" aria-label="زمان‌بندیِ ارسال" title="زمان‌بندی">' + ico('clock', 17) + '</button>' +
            '<button type="button" class="mx-tool" id="mxEmo" aria-label="شکلک" title="شکلک">' + ico('smile', 17) + '</button></div>' +
            '<textarea id="mxInput" rows="1" maxlength="' + ((M.meta.policy && M.meta.policy.maxLen) || 2000) + '" placeholder="پیام خود را بنویسید…" aria-label="متنِ پیام" autocomplete="off"></textarea>' +
            '<button type="submit" class="mx-send" id="mxSend" aria-label="ارسال" disabled>' + ico('send', 19) + '</button></form>' +
          '<div class="mx-dst" id="mxDst" aria-live="polite"></div>') + '</div>';
    byId('mxBack').addEventListener('click', function () { if (isNarrow() && history.state && history.state.mx) history.back(); else closeThread(); });
    byId('mxHInfo').addEventListener('click', function () { setCtx(!byId('mxInbox').classList.contains('ctx-open')); });
    byId('mxHPin').addEventListener('click', function () { toggleState(id, 'pinned'); var cc = contact(id); this.classList.toggle('on', !!(cc && cc.pinned)); });
    byId('mxHUnread').addEventListener('click', function () { toggleState(id, 'markedUnread'); });
    byId('mxHArch').addEventListener('click', function () { toggleState(id, 'archived'); });
    if (!silent && isNarrow()) { try { history.pushState({ mx: id }, ''); } catch (e) { /* ignore */ } }
    wireMsgs();
    if (!blocked) wireComposer(id);
    drawCtx(); loadThread(id, true);
    c.unreadCount = 0; c.markedUnread = false; c.urgentUnread = 0; refreshBadges(); drawRows(); drawRail();
  }
  window.addEventListener('popstate', function () {
    if (alive() && M.active && isNarrow()) closeThread();
  });

  function loadThread(id, first) {
    call('getConversationThread', { otherUserId: id }).then(function (res) {
      if (String(M.active) !== String(id) || !alive()) return;
      if (!res.success) { if (first) { var h = byId('mxMsgs'); if (h) h.innerHTML = H.emptyState('chat', 'خطا', res.message || ''); } return; }
      var pend = M.thread.filter(function (m) { return m.pending || m.failed; });
      M.thread = (res.messages || []).concat(pend);
      var c = contact(id);
      if (c && res.other) { c.online = res.other.online; c.lastActiveAt = res.other.lastActiveAt; var st = byId('mxHeadSt'); if (st && !st.classList.contains('typing')) st.textContent = statusLabel(c); var dt = byId('mxHeadDot'); if (dt) dt.hidden = !c.online; }
      if (c && res.state) { c.pinned = res.state.pinned; c.archived = res.state.archived; }
      if (first) restoreDraft(id, res.state && res.state.draft);
      renderThread(first);
      drawCtx();
    }).catch(function () { /* پس‌زمینه */ });
  }
  function msgSig() {
    return M.thread.map(function (m) { return [m.id, m.isRead ? 1 : 0, m.deleted ? 1 : 0, m.status, m.pending ? 1 : 0, m.failed ? 1 : 0, JSON.stringify(m.reactions || {}), m.scheduledAt].join(':'); }).join('|') + '#' + (M.trayFor || '');
  }
  function renderThread(first) {
    var el = byId('mxMsgs'); if (!el) return;
    var sig = msgSig();
    if (!first && sig === M.threadSig) return;
    M.threadSig = sig;
    var nearBottom = first || el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (!M.thread.length) {
      var c = contact(M.active);
      el.innerHTML = '<div class="mx-empty">' + ico('sparkle', 34) + '<b>شروعِ گفتگو با ' + esc(c ? c.name : '') + '</b><span>اولین پیام را بفرستید یا از پاسخ‌هایِ سریعِ پایین استفاده کنید.</span></div>';
      return;
    }
    var html = '', lastDay = '', prev = null, sched = [];
    var list = M.thread.filter(function (m) { if (m.status === 'Scheduled') { sched.push(m); return false; } return true; });
    list.forEach(function (m, i) {
      var day = dayLabel(m.createdAt);
      if (day !== lastDay) { html += '<div class="mx-day"><span>' + esc(day) + '</span></div>'; lastDay = day; prev = null; }
      var nx = list[i + 1];
      var gs = !prev || prev.mine !== m.mine || prev.deleted !== m.deleted;
      var ge = !nx || nx.mine !== m.mine || dayLabel(nx.createdAt) !== day;
      html += msgHtml(m, gs, ge); prev = m;
    });
    if (sched.length) {
      html += '<div class="mx-day sch"><span>' + ico('clock', 13) + ' در انتظارِ ارسال</span></div>';
      sched.forEach(function (m) { html += msgHtml(m, true, true); });
    }
    el.innerHTML = html;
    if (nearBottom) el.scrollTop = el.scrollHeight;
  }
  function msgHtml(m, gs, ge) {
    var cls = 'mx-msg ' + (m.mine ? 'mine' : 'theirs') + (gs ? ' gs' : '') + (ge ? ' ge' : '') + (m.priority && m.priority !== 'Normal' ? ' pri-' + m.priority : '') +
      (m.status === 'Scheduled' ? ' sched' : '') + (m.deleted ? ' del' : '') + (m.pending ? ' pend' : '') + (m.failed ? ' fail' : '') + (M.trayFor === m.id ? ' on' : '');
    var body;
    if (m.deleted) body = '<div class="mx-txt gone">' + ico('close', 13) + ' ' + (m.moderated ? 'این پیام توسطِ مدیریت حذف شد' : (m.mine ? 'شما این پیام را پس گرفتید' : 'این پیام پس گرفته شد')) + '</div>';
    else body = (m.priority && m.priority !== 'Normal' && gs ? '<div class="mx-ptag p-' + m.priority + '">' + ico(m.priority === 'Urgent' ? 'bolt' : 'flag', 12) + ' ' + PRI[m.priority].fa + '</div>' : '') + '<div class="mx-txt">' + esc(m.body).replace(/\n/g, '<br>') + '</div>';
    var meta = '';
    if (m.status === 'Scheduled') meta = '<span class="mx-schmeta">' + ico('clock', 13) + ' ارسال: ' + esc(fmtWhen(m.scheduledAt)) + '</span>';
    else meta = '<time>' + hhmm(m.createdAt) + '</time>' + (m.mine && !m.deleted ? (m.failed ? '<span class="mx-tk bad" title="ناموفق">' + ico('warn', 13) + '</span>' : m.pending ? '<span class="mx-tk">' + ico('clock', 13) + '</span>' : '<span class="mx-tk' + (m.isRead ? ' read' : '') + '" title="' + (m.isRead ? 'دیده شد' : 'ارسال شد') + '">' + ico(m.isRead ? 'check2' : 'check', 14) + '</span>') : '');
    var rx = '';
    var keys = Object.keys(m.reactions || {});
    if (keys.length && !m.deleted) { var cnt = {}; keys.forEach(function (k) { cnt[m.reactions[k]] = (cnt[m.reactions[k]] || 0) + 1; }); rx = '<div class="mx-rx">' + Object.keys(cnt).map(function (e) { return '<button type="button" class="mx-rxc' + (m.myReaction === e ? ' me' : '') + '" data-rx="' + e + '" aria-label="واکنش ' + e + '">' + e + (cnt[e] > 1 ? '<i>' + fa(cnt[e]) + '</i>' : '') + '</button>'; }).join('') + '</div>'; }
    var fail = m.failed ? '<div class="mx-retry"><button type="button" class="mx-link" data-retry="' + esc(m.id) + '">ارسالِ مجدد</button><button type="button" class="mx-link" data-drop="' + esc(m.id) + '">حذف</button></div>' : '';
    var tray = M.trayFor === m.id ? trayHtml(m) : '';
    return '<div class="' + cls + '" data-mid="' + esc(m.id) + '"><div class="mx-bub" tabindex="0" role="button" aria-label="گزینه‌هایِ پیام">' + body + '<div class="mx-meta">' + meta + '</div></div>' + rx + fail + tray + '</div>';
  }
  function trayHtml(m) {
    var h = '<div class="mx-tray" role="toolbar" aria-label="گزینه‌هایِ پیام">';
    if (m.status === 'Scheduled') {
      h += '<button type="button" class="mx-tbtn" data-act="sendnow">' + ico('send', 15) + ' ارسالِ الان</button><button type="button" class="mx-tbtn" data-act="resched">' + ico('clock', 15) + ' تغییرِ زمان</button><button type="button" class="mx-tbtn danger" data-act="cancel">' + ico('trash', 15) + ' لغو</button>';
    } else if (!m.deleted) {
      h += '<span class="mx-rxpick">' + REACTIONS.map(function (e) { return '<button type="button" class="mx-rxb' + (m.myReaction === e ? ' me' : '') + '" data-react="' + e + '" aria-label="واکنش ' + e + '">' + e + '</button>'; }).join('') + '</span>' +
        '<button type="button" class="mx-tbtn" data-act="copy">' + ico('copy', 15) + ' کپی</button>' +
        (m.mine ? '<button type="button" class="mx-tbtn danger" data-act="unsend">' + ico('undo', 15) + ' پس‌گرفتن</button>' : '<button type="button" class="mx-tbtn" data-act="report">' + ico('flag', 15) + ' گزارش</button>');
    } else if (!m.mine && !m.moderated) h += '<span class="mx-muted">پیامِ پس‌گرفته‌شده</span>';
    return h + '</div>';
  }
  function findMsg(id) { for (var i = 0; i < M.thread.length; i++) if (String(M.thread[i].id) === String(id)) return M.thread[i]; return null; }
  function wireMsgs() {
    var el = byId('mxMsgs');
    el.addEventListener('click', function (e) {
      var row = e.target.closest('.mx-msg'); if (!row) return;
      var id = row.getAttribute('data-mid'), m = findMsg(id); if (!m) return;
      var rb = e.target.closest('[data-react]'); if (rb) { react(m, rb.getAttribute('data-react')); return; }
      var rc = e.target.closest('[data-rx]'); if (rc) { react(m, rc.getAttribute('data-rx')); return; }
      var ab = e.target.closest('[data-act]'); if (ab) { msgAction(m, ab.getAttribute('data-act')); return; }
      var rt = e.target.closest('[data-retry]'); if (rt) { retrySend(m); return; }
      var dr = e.target.closest('[data-drop]'); if (dr) { M.thread = M.thread.filter(function (x) { return x !== m; }); renderThread(false); return; }
      if (e.target.closest('.mx-bub') && !m.pending) { M.trayFor = M.trayFor === id ? null : id; renderThread(false); }
    });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.classList.contains('mx-bub')) { e.preventDefault(); e.target.click(); }
      if (e.key === 'Escape' && M.trayFor) { M.trayFor = null; renderThread(false); }
    });
  }
  function react(m, emoji) {
    var meId = String(me().userId); var prev = JSON.stringify(m.reactions || {}), prevMine = m.myReaction;
    var r = Object.assign({}, m.reactions || {});
    if (r[meId] === emoji) { delete r[meId]; m.myReaction = ''; } else { r[meId] = emoji; m.myReaction = emoji; }
    m.reactions = r; M.trayFor = null; renderThread(false);
    call('reactToMessage', { messageId: m.id, emoji: m.myReaction || '' }).then(function (res) {
      if (!res.success) { m.reactions = JSON.parse(prev); m.myReaction = prevMine; renderThread(false); toast(res.message || 'خطا', 'error'); }
      else { m.reactions = res.reactions; m.myReaction = res.myReaction; renderThread(false); }
    });
  }
  function msgAction(m, act) {
    if (act === 'copy') {
      try { navigator.clipboard.writeText(m.body).then(function () { toast('کپی شد', 'ok'); }); } catch (e) { toast('کپی ممکن نشد', 'warn'); }
      M.trayFor = null; renderThread(false);
    } else if (act === 'unsend') {
      M.trayFor = null; m.deleted = true; renderThread(false);
      call('deleteDirectMessage', { messageId: m.id }).then(function (r) {
        if (!r.success) { m.deleted = false; renderThread(false); return toast(r.message || 'خطا', 'error'); }
        undoToast('پیام پس گرفته شد', function () { m.deleted = false; renderThread(false); call('restoreDirectMessage', { messageId: m.id }); });
      });
    } else if (act === 'report') {
      M.trayFor = null; renderThread(false); reportMessage(m);
    } else if (act === 'sendnow') {
      M.trayFor = null; call('updateScheduledMessage', { messageId: m.id, now: true }).then(function (r) { if (!r.success) toast(r.message || 'خطا', 'error'); else toast('ارسال شد', 'ok'); loadThread(M.active, false); loadContacts(false, function () { drawRows(); }); });
    } else if (act === 'cancel') {
      M.trayFor = null; call('deleteDirectMessage', { messageId: m.id }).then(function (r) {
        if (!r.success) return toast(r.message || 'خطا', 'error');
        M.thread = M.thread.filter(function (x) { return x !== m; }); renderThread(false);
        undoToast('ارسالِ زمان‌بندی‌شده لغو شد', function () { resendText(m.body, m.priority, m.scheduledAt); });
        loadContacts(false, function () { drawRows(); });
      });
    } else if (act === 'resched') {
      M.trayFor = null; renderThread(false); schedulePicker(m.scheduledAt, function (at) {
        call('updateScheduledMessage', { messageId: m.id, scheduledAt: new Date(at).toISOString() }).then(function (r) { if (!r.success) toast(r.message || 'خطا', 'error'); else { toast('زمانِ ارسال تغییر کرد', 'ok'); loadThread(M.active, false); } });
      });
    }
  }
  function resendText(text, pri, at) {
    var c = contact(M.active); if (!c) return;
    call('sendDirectMessage', { toUserId: c.id, body: text, priority: pri, scheduledAt: at ? new Date(at).toISOString() : '' }).then(function (r) { if (r.success) { loadThread(c.id, false); loadContacts(false, function () { drawRows(); }); } });
  }
  function reportMessage(m) {
    var reasons = ['محتوایِ نامناسب', 'لحنِ توهین‌آمیز', 'اسپم یا تبلیغ', 'اطلاعاتِ نادرست', 'دیگر'];
    openSheet({
      title: 'گزارشِ پیام به مدیریت', sub: 'مدیریت فقط همین پیام و چند پیامِ اطرافش را بررسی می‌کند.',
      body: '<blockquote class="mx-quote">' + esc(m.body).slice(0, 220) + '</blockquote><div class="mx-chipset" id="mxRsn">' + reasons.map(function (r, i) { return '<button type="button" class="mx-chip' + (i === 0 ? ' on' : '') + '" data-r="' + esc(r) + '">' + r + '</button>'; }).join('') + '</div>' +
        '<textarea class="mx-ta" id="mxRsnT" rows="2" maxlength="250" placeholder="توضیحِ بیشتر (اختیاری)"></textarea><div class="mx-sh-act"><button type="button" class="mx-btn" data-x>انصراف</button><button type="button" class="mx-btn danger" id="mxRsnGo">' + ico('flag', 16) + ' ارسالِ گزارش</button></div>',
      onMount: function (w) {
        var cur = reasons[0];
        w.querySelector('#mxRsn').addEventListener('click', function (e) { var b = e.target.closest('.mx-chip'); if (!b) return; cur = b.getAttribute('data-r'); w.querySelectorAll('#mxRsn .mx-chip').forEach(function (x) { x.classList.toggle('on', x === b); }); });
        w.querySelector('#mxRsnGo').addEventListener('click', function () {
          var t = w.querySelector('#mxRsnT').value.trim();
          call('flagMessage', { messageId: m.id, reason: cur + (t ? ' — ' + t : '') }).then(function (r) { if (!r.success) return toast(r.message || 'خطا', 'error'); closeSheet(); toast(r.message || 'گزارش ثبت شد', 'ok'); });
        });
      }
    });
  }

  /* ---- نوشتن ---- */
  function fill(text, c) {
    return String(text).replace(/\{نام_ولی\}/g, c && c.role === 'Parent' ? c.name : '').replace(/\{نام_فرزند\}/g, (c && c.childName) || '').replace(/\{نام\}/g, (c && c.name) || '').replace(/\s{2,}/g, ' ').replace(/\s+([،,.!؟])/g, '$1').trim();
  }
  HM.fill = fill;
  function chipsFor(c) {
    if (!isStaff()) return PARENT_QUICK.map(function (t) { return { text: t, quick: true }; });
    var tpls = (M.templates || []).map(function (t) { return { id: t.id, title: t.title, body: t.body, parent: /\{نام_(ولی|فرزند)\}/.test(t.body) }; });
    DEFAULT_TEMPLATES.forEach(function (d) { if (!tpls.some(function (t) { return t.body === d.body; })) tpls.push(d); });
    return tpls.filter(function (t) { return c.role === 'Parent' ? true : !t.parent; }).slice(0, 7).map(function (t) { return { text: fill(t.body, c), raw: t.body, title: t.title, id: t.id }; });
  }
  function drawChips() {
    var host = byId('mxChips'); var c = contact(M.active); if (!host || !c) return;
    var chips = chipsFor(c);
    host.innerHTML = chips.map(function (k, i) {
      return '<button type="button" class="mx-qc' + (k.quick ? ' quick' : '') + '" data-i="' + i + '" title="' + esc(k.text) + '">' + (k.quick ? ico('bolt', 13) : ico('template', 13)) + '<span>' + esc(k.title || k.text) + '</span></button>';
    }).join('') + (isStaff() ? '<button type="button" class="mx-qc more" id="mxChipMore">' + ico('plus', 13) + '<span>قالب‌ها</span></button>' : '');
    host.onclick = function (e) {
      var b = e.target.closest('.mx-qc'); if (!b) return;
      if (b.id === 'mxChipMore') return openTemplates(true);
      var k = chips[+b.getAttribute('data-i')]; if (!k) return;
      if (k.quick) sendText(k.text, 'Normal', 0); else insertText(k.text, k.id);
    };
  }
  var tplUsed = null;
  function insertText(t, tplId) {
    var ta = byId('mxInput'); if (!ta) return;
    ta.value = (ta.value ? ta.value.replace(/\s+$/, '') + ' ' : '') + t; tplUsed = tplId || null;
    ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  }
  HM.insertText = insertText;
  function wireComposer(id) {
    var ta = byId('mxInput'), send = byId('mxSend'), form = byId('mxForm');
    loadTemplates(function () { drawChips(); }); drawChips();
    function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(150, ta.scrollHeight) + 'px'; send.disabled = !ta.value.trim(); }
    ta.addEventListener('input', function () {
      grow(); sendTyping(id, true); clearTimeout(typingSend); typingSend = setTimeout(function () { sendTyping(id, false); }, 2000);
      saveDraftSoon(id); updateHint();
    });
    ta.addEventListener('blur', function () { clearTimeout(typingSend); sendTyping(id, false); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
    form.addEventListener('submit', function (e) { e.preventDefault(); var t = ta.value.trim(); if (!t) return; sendText(t, M.pri, M.schedAt, tplUsed); });
    byId('mxPri').addEventListener('click', function () { M.pri = PRI[M.pri].next; drawPri(); ta.focus(); });
    byId('mxSch').addEventListener('click', function () { if (M.schedAt) { M.schedAt = 0; updateHint(); } else schedulePicker(0, function (at) { M.schedAt = at; updateHint(); ta.focus(); }); });
    byId('mxEmo').addEventListener('click', function () { emojiPop(this, function (e) { insertText(e); }); });
    drawPri(); updateHint();
    form.addEventListener('dragover', function (e) { e.preventDefault(); });
  }
  function drawPri() {
    var b = byId('mxPri'); if (!b) return;
    b.className = 'mx-tool p-' + M.pri; b.setAttribute('aria-label', 'اولویت: ' + PRI[M.pri].fa);
    b.innerHTML = ico(M.pri === 'Urgent' ? 'bolt' : 'flag', 17) + '<span>' + PRI[M.pri].fa + '</span>';
  }
  function updateHint() {
    var h = byId('mxHint'); if (!h) return;
    var c = contact(M.active), html = '';
    if (M.schedAt) html = '<span class="mx-hchip sch">' + ico('clock', 14) + ' ارسال: ' + esc(fmtWhen(M.schedAt)) + '<button type="button" class="mx-hx" data-hx="sch" aria-label="حذفِ زمان‌بندی">' + ico('close', 12) + '</button></span>';
    else if (isStaff() && c && c.role === 'Parent' && inQuiet(new Date())) html = '<span class="mx-hchip quiet">' + ico('moon', 14) + ' ساعتِ آرامشِ اولیاست. <button type="button" class="mx-link" data-hx="morning">ارسال برای ' + esc(fmtWhen(quietEndAt())) + '</button></span>';
    h.hidden = !html; h.innerHTML = html;
    var send = byId('mxSend'); if (send) { send.classList.toggle('sch', !!M.schedAt); send.setAttribute('aria-label', M.schedAt ? 'زمان‌بندیِ ارسال' : 'ارسال'); send.innerHTML = ico(M.schedAt ? 'clock' : 'send', 19); }
    h.onclick = function (e) {
      var b = e.target.closest('[data-hx]'); if (!b) return;
      if (b.getAttribute('data-hx') === 'sch') M.schedAt = 0; else M.schedAt = quietEndAt();
      updateHint();
    };
  }
  function emojiPop(anchor, pick) {
    var old = document.querySelector('.mx-emopop'); if (old) { old.remove(); return; }
    var list = ['😊', '🌿', '🙏', '❤️', '👍', '👏', '🌼', '⭐', '🎨', '📚', '🍎', '🧸', '☀️', '🌈', '✅', '🎉'];
    var pop = document.createElement('div'); pop.className = 'mx mx-emopop'; pop.setAttribute('role', 'menu');
    pop.innerHTML = list.map(function (e) { return '<button type="button" role="menuitem">' + e + '</button>'; }).join('');
    anchor.parentNode.appendChild(pop);
    pop.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { pick(b.textContent); pop.remove(); } });
    setTimeout(function () { document.addEventListener('click', function off(ev) { if (!pop.contains(ev.target)) { pop.remove(); document.removeEventListener('click', off); } }); }, 0);
  }
  function schedulePicker(current, done) {
    var presets = schedulePresets();
    openSheet({
      title: 'زمان‌بندیِ ارسال', sub: 'پیام در زمانِ انتخاب‌شده برایِ گیرنده می‌رسد؛ تا آن موقع می‌توانید لغو یا زودتر ارسالش کنید.',
      body: '<div class="mx-presets">' + presets.map(function (p, i) { return '<button type="button" class="mx-preset" data-i="' + i + '">' + ico('clock', 16) + '<b>' + esc(p.label) + '</b><span>' + esc(fmtWhen(p.at)) + '</span></button>'; }).join('') + '</div>' +
        '<label class="mx-lab">زمانِ دلخواه<input type="datetime-local" class="mx-in" id="mxSchIn" min="' + toLocalInput(Date.now() + 120000) + '" value="' + toLocalInput(current && current > Date.now() ? current : Date.now() + 3600000) + '"></label>' +
        '<div class="mx-sh-act"><button type="button" class="mx-btn" data-x>انصراف</button><button type="button" class="mx-btn primary" id="mxSchGo">' + ico('check', 16) + ' تأیید</button></div>',
      onMount: function (w) {
        w.querySelector('.mx-presets').addEventListener('click', function (e) { var b = e.target.closest('.mx-preset'); if (!b) return; var at = presets[+b.getAttribute('data-i')].at; closeSheet(); done(at); });
        w.querySelector('#mxSchGo').addEventListener('click', function () {
          var v = w.querySelector('#mxSchIn').value; var t = v ? new Date(v).getTime() : 0;
          if (!t || t < Date.now() + 60000) { toast('زمانی در آینده انتخاب کنید.', 'warn'); return; }
          closeSheet(); done(t);
        });
      }
    });
  }
  HM.schedulePicker = schedulePicker;

  /* ---- پیش‌نویسِ خودکار ---- */
  var draftTimer = null, draftSrv = null;
  function draftKey(id) { return 'mx_draft_' + me().userId + '_' + id; }
  function saveDraftSoon(id) {
    var ta = byId('mxInput'); if (!ta) return;
    var st = byId('mxDst'); if (st) st.textContent = 'در حال ذخیره…';
    clearTimeout(draftTimer);
    draftTimer = setTimeout(function () {
      lsSet(draftKey(id), ta.value);
      var c = contact(id); if (c) c.draft = ta.value; drawRows();
      var s2 = byId('mxDst'); if (s2) s2.textContent = ta.value ? 'پیش‌نویس ذخیره شد ✓' : '';
      clearTimeout(draftSrv);
      draftSrv = setTimeout(function () { call('setConversationState', { otherUserId: id, patch: { draft: ta.value } }); }, 1200);
    }, 500);
  }
  function flushDraft(id) {
    var ta = byId('mxInput'); if (!ta) return;
    clearTimeout(draftTimer); lsSet(draftKey(id), ta.value);
    var c = contact(id); if (c) c.draft = ta.value;
    call('setConversationState', { otherUserId: id, patch: { draft: ta.value } });
  }
  function restoreDraft(id, serverDraft) {
    var ta = byId('mxInput'); if (!ta || ta.value) return;
    var local = lsGet(draftKey(id)); var d = local || serverDraft || '';
    if (d) { ta.value = d; ta.dispatchEvent(new Event('input')); var s = byId('mxDst'); if (s) s.textContent = 'پیش‌نویسِ شما بازیابی شد'; }
  }

  /* ---- ارسال ---- */
  var tmpSeq = 0;
  function sendText(text, pri, schedAt, tplId) {
    var c = contact(M.active); if (!c || M.sending) return;
    var ta = byId('mxInput');
    var tmp = { id: 'tmp' + (++tmpSeq), mine: true, body: text, createdAt: Date.now(), pending: true, priority: pri || 'Normal', status: schedAt ? 'Scheduled' : 'Sent', scheduledAt: schedAt || 0, isRead: false, reactions: {}, myReaction: '' };
    M.thread.push(tmp);
    var keepText = ta ? ta.value : '';
    if (ta && ta.value.trim() === text) { ta.value = ''; ta.style.height = 'auto'; var sb = byId('mxSend'); if (sb) sb.disabled = true; lsSet(draftKey(c.id), ''); c.draft = ''; }
    M.pri = 'Normal'; M.schedAt = 0; tplUsed = null; drawPri(); updateHint(); renderThread(true);
    clearTimeout(draftTimer); clearTimeout(draftSrv);
    doSend(tmp, c, tplId, keepText);
  }
  function doSend(tmp, c, tplId, keepText) {
    tmp.pending = true; tmp.failed = false;
    call('sendDirectMessage', { toUserId: c.id, body: tmp.body, priority: tmp.priority, scheduledAt: tmp.scheduledAt ? new Date(tmp.scheduledAt).toISOString() : '', templateId: tplId || '' }).then(function (res) {
      if (!res.success) { tmp.pending = false; tmp.failed = true; renderThread(false); toast(res.message || 'ارسال نشد', 'error'); return; }
      var idx = M.thread.indexOf(tmp);
      var real = res.message;
      // اگر سوکت همین پیام را زودتر آورده باشد، تکراری نشود
      if (M.thread.some(function (m) { return String(m.id) === String(real.id); })) { if (idx > -1) M.thread.splice(idx, 1); }
      else if (idx > -1) M.thread[idx] = real; else M.thread.push(real);
      if (real.status !== 'Scheduled') { c.lastMessage = real.body; c.lastAt = real.createdAt; c.lastMine = true; c.lastRead = false; c.awaitingSince = 0; c.draft = ''; }
      else c.scheduledCount = (c.scheduledCount || 0) + 1;
      renderThread(true); drawRows(); drawRail(); drawCtx(); refreshBadges();
      if (real.status === 'Scheduled') toast('زمان‌بندی شد: ' + fmtWhen(real.scheduledAt), 'ok');
      else undoToast('پیام ارسال شد', function () {
        real.deleted = true; renderThread(false);
        call('deleteDirectMessage', { messageId: real.id }).then(function (r) {
          if (r.success) { var ta = byId('mxInput'); if (ta && !ta.value) { ta.value = real.body; ta.dispatchEvent(new Event('input')); ta.focus(); } }
          else { real.deleted = false; renderThread(false); toast(r.message || 'خطا', 'error'); }
        });
      }, 5000);
    }).catch(function (e) { tmp.pending = false; tmp.failed = true; renderThread(false); toast(e.message || 'خطا در ارتباط', 'error'); });
  }
  function retrySend(m) { var c = contact(M.active); if (c) { m.failed = false; m.pending = true; renderThread(false); doSend(m, c); } }

  /* ---- ستونِ زمینه و صفحه‌یِ خوش‌آمد ---- */
  function drawCtx() {
    var host = byId('mxCtx'); if (!host) return;
    var c = contact(M.active);
    if (!c) {
      var top = M.contacts.filter(function (x) { return x.pinned && !x.archived; }).slice(0, 5);
      host.innerHTML = '<div class="mx-cc"><h4>' + ico('pin', 15) + ' پین‌شده‌ها</h4>' + (top.length ? top.map(function (x) { return '<button type="button" class="mx-mini" data-open="' + esc(x.id) + '"><span class="mx-av sm r-' + x.role + '">' + H.avatarHtml(x.name, x.avatarUrl) + '</span><b>' + esc(x.name) + '</b></button>'; }).join('') : '<p class="mx-muted">گفتگوهایِ مهم را پین کنید تا همیشه دم‌دست باشند.</p>') + '</div>';
    } else {
      var sched = M.thread.filter(function (m) { return m.status === 'Scheduled'; });
      var tp = (M.templates || []).slice(0, 4);
      host.innerHTML =
        '<div class="mx-cc cardc"><span class="mx-av xl r-' + c.role + '">' + H.avatarHtml(c.name, c.avatarUrl) + '</span><b>' + esc(c.name) + '</b><span class="mx-rl r-' + c.role + '">' + (ROLE_FA[c.role] || '') + '</span>' +
          '<dl>' + (c.childName ? '<dt>فرزند</dt><dd>' + esc(c.childName) + '</dd>' : '') + (c.className ? '<dt>کلاس</dt><dd>' + esc(c.className) + '</dd>' : '') + '<dt>وضعیت</dt><dd>' + esc(statusLabel(c)) + '</dd></dl></div>' +
        (sched.length ? '<div class="mx-cc"><h4>' + ico('clock', 15) + ' در انتظارِ ارسال</h4>' + sched.map(function (m) { return '<div class="mx-sline"><span>' + esc(m.body.slice(0, 40)) + '</span><time>' + esc(fmtWhen(m.scheduledAt)) + '</time></div>'; }).join('') + '</div>' : '') +
        (isStaff() && tp.length ? '<div class="mx-cc"><h4>' + ico('template', 15) + ' قالب‌هایِ پرکاربرد</h4>' + tp.map(function (t) { return '<button type="button" class="mx-mini tpl" data-tpl="' + esc(t.id) + '"><b>' + esc(t.title) + '</b></button>'; }).join('') + '</div>' : '');

    }
    host.insertAdjacentHTML('afterbegin', '<button type="button" class="mx-ib mx-ctxx" data-ctxclose aria-label="بستنِ اطلاعات">' + ico('close', 18) + '</button>');
    host.onclick = function (e) {
      if (e.target.closest('[data-ctxclose]')) return setCtx(false);
      var o = e.target.closest('[data-open]'); if (o) { setCtx(false); return openThread(o.getAttribute('data-open')); }
      var t = e.target.closest('[data-tpl]'); if (t) { var tt = (M.templates || []).filter(function (x) { return x.id === t.getAttribute('data-tpl'); })[0]; if (tt) insertText(fill(tt.body, contact(M.active)), tt.id); }
    };
  }
  function drawWelcome() {
    var pane = byId('mxPane'); if (!pane) return;
    var un = totalUnread(), aw = M.contacts.filter(function (c) { return !c.archived && c.awaitingSince; }).sort(function (a, b) { return a.awaitingSince - b.awaitingSince; });
    var h = new Date().getHours(); var greet = h < 5 ? 'شبتان آرام' : h < 12 ? 'صبح‌بخیر' : h < 17 ? 'ظهرتان بخیر' : h < 20 ? 'عصر‌بخیر' : 'شب‌بخیر';
    pane.innerHTML = '<div class="mx-welcome"><div class="mx-wh"><span class="mx-wlogo">' + ico('chat', 30) + '</span><h3>' + greet + (me().fullName ? '، ' + esc(String(me().fullName).split(' ')[0]) : '') + '</h3>' +
      '<p>' + (un ? fa(un) + ' پیامِ نخوانده دارید.' : 'پیامِ نخوانده‌ای ندارید.') + ' یک گفتگو را انتخاب کنید یا گفتگوی تازه‌ای شروع کنید.</p></div>' +
      '<div class="mx-wstats"><div><b>' + fa(un) + '</b><span>نخوانده</span></div><div><b>' + fa(aw.length) + '</b><span>منتظرِ پاسخ</span></div><div><b>' + fa(M.contacts.filter(function (c) { return c.online; }).length) + '</b><span>آنلاین</span></div></div>' +
      (aw.length ? '<div class="mx-wl"><h4>' + ico('reply', 16) + ' اول به این‌ها پاسخ دهید</h4>' + aw.slice(0, 4).map(function (c) { return '<button type="button" class="mx-mini big" data-open="' + esc(c.id) + '"><span class="mx-av sm r-' + c.role + '">' + H.avatarHtml(c.name, c.avatarUrl) + '</span><span class="mx-mt"><b>' + esc(c.name) + '</b><em>' + esc(String(c.lastMessage || '').slice(0, 60)) + '</em></span><time>' + fa(span(Date.now() - c.awaitingSince)) + '</time></button>'; }).join('') + '</div>' : '<div class="mx-wl calm">' + ico('sparkle', 22) + '<span>همه‌چیز مرتب است؛ پیامِ بی‌پاسخ ندارید.</span></div>') +
      '<div class="mx-wk"><button type="button" class="mx-btn primary" id="mxWNew">' + ico('edit', 16) + ' پیامِ جدید</button>' + (isStaff() ? '<button type="button" class="mx-btn" id="mxWTpl">' + ico('template', 16) + ' قالب‌ها</button>' : '') + '</div></div>';
    pane.onclick = function (e) {
      var o = e.target.closest('[data-open]'); if (o) return openThread(o.getAttribute('data-open'));
      if (e.target.closest('#mxWNew')) newMessage(); else if (e.target.closest('#mxWTpl')) openTemplates();
    };
  }

  /* ---- پیامِ جدید (تکی یا گروهی) ---- */
  function newMessage(preIds) {
    var staff = isStaff();
    var chosen = {}; (preIds || []).forEach(function (id) { chosen[id] = true; });
    var pri = 'Normal', schedAt = 0, tplId = null;
    openSheet({
      title: 'پیامِ جدید', sub: staff ? 'یک یا چند گیرنده انتخاب کنید؛ برایِ چند گیرنده، هر نفر گفتگویِ جداگانه‌یِ خودش را می‌بیند.' : 'گیرنده را انتخاب کنید.', xwide: true,
      body: '<div class="mx-nm"><div class="mx-nm-l"><label class="mx-search">' + ico('search', 16) + '<input type="search" id="mxNmQ" placeholder="جست‌وجوی گیرنده…" data-autofocus aria-label="جست‌وجوی گیرنده"></label>' +
        (staff ? '<div class="mx-chipset" id="mxNmG"></div>' : '') + '<div class="mx-nm-list" id="mxNmList" role="listbox" aria-multiselectable="true"></div></div>' +
        '<div class="mx-nm-r"><div class="mx-nm-sel" id="mxNmSel"></div><div class="mx-chips" id="mxNmChips"></div>' +
        '<textarea class="mx-ta" id="mxNmT" rows="5" placeholder="متنِ پیام… ' + (staff ? '({نام_ولی} و {نام_فرزند} برایِ هر نفر جایگزین می‌شود)' : '') + '" maxlength="2000" aria-label="متنِ پیام"></textarea>' +
        '<div class="mx-nm-opts"><button type="button" class="mx-tool" id="mxNmPri">' + ico('flag', 16) + '<span>عادی</span></button><button type="button" class="mx-tool" id="mxNmSch">' + ico('clock', 16) + '<span id="mxNmSchT">زمان‌بندی</span></button></div>' +
        '<div class="mx-prev" id="mxNmPrev" hidden><span class="mx-prev-l">' + ico('eye', 14) + ' نمایی که گیرنده می‌بیند</span><div class="mx-msg theirs gs ge"><div class="mx-bub"><div class="mx-txt" id="mxNmPrevT"></div><div class="mx-meta"><time>' + hhmm(Date.now()) + '</time></div></div></div></div>' +
        '<div class="mx-sh-act"><button type="button" class="mx-btn" data-x>انصراف</button><button type="button" class="mx-btn primary" id="mxNmGo" disabled>' + ico('send', 16) + ' <span>ارسال</span></button></div></div></div>',
      onMount: function (w) {
        var q = w.querySelector('#mxNmQ'), list = w.querySelector('#mxNmList'), ta = w.querySelector('#mxNmT'), go = w.querySelector('#mxNmGo');
        function chosenIds() { return Object.keys(chosen); }
        function drawGroups() {
          var g = w.querySelector('#mxNmG'); if (!g) return;
          var cls = classList(), btns = [['sel:Parent', 'همه‌یِ اولیا'], ['sel:Teacher', 'همه‌یِ معلمان']];
          cls.forEach(function (n) { btns.push(['cls:' + n, 'اولیایِ ' + n]); });
          btns.push(['clr', 'پاک‌کردن']);
          g.innerHTML = btns.map(function (b) { return '<button type="button" class="mx-chip" data-g="' + esc(b[0]) + '">' + esc(b[1]) + '</button>'; }).join('');
        }
        function drawList() {
          var s = q.value.trim().toLowerCase();
          var items = M.contacts.filter(function (c) { return !s || (c.name + ' ' + (c.childName || '') + ' ' + (c.className || '') + ' ' + (c.subLabel || '')).toLowerCase().indexOf(s) > -1; });
          list.innerHTML = items.map(function (c) {
            var on = !!chosen[c.id];
            return '<button type="button" class="mx-nmi' + (on ? ' on' : '') + '" role="option" aria-selected="' + on + '" data-id="' + esc(c.id) + '"><span class="mx-av sm r-' + c.role + '">' + H.avatarHtml(c.name, c.avatarUrl) + '<em class="mx-tickbox">' + ico('check', 14) + '</em></span><span class="mx-nmt"><b>' + esc(c.name) + '</b><em>' + esc(roleLine(c)) + '</em></span></button>';
          }).join('') || '<div class="mx-empty small"><span>گیرنده‌ای پیدا نشد</span></div>';
        }
        function drawSel() {
          var ids = chosenIds(); var box = w.querySelector('#mxNmSel');
          box.innerHTML = ids.length ? ids.slice(0, 40).map(function (id) { var c = contact(id); return c ? '<span class="mx-pill">' + esc(c.name) + '<button type="button" data-rm="' + esc(id) + '" aria-label="حذفِ ' + esc(c.name) + '">' + ico('close', 11) + '</button></span>' : ''; }).join('') + (ids.length > 40 ? '<span class="mx-pill more">+' + fa(ids.length - 40) + '</span>' : '') : '<span class="mx-muted">گیرنده‌ای انتخاب نشده</span>';
          check();
          var first = contact(ids[0]);
          var chips = w.querySelector('#mxNmChips');
          if (first && staff) {
            var cs = chipsFor(first); chips.innerHTML = cs.slice(0, 6).map(function (k, i) { return '<button type="button" class="mx-qc" data-i="' + i + '" title="' + esc(k.text) + '">' + ico('template', 13) + '<span>' + esc(k.title || k.text) + '</span></button>'; }).join('');
            chips.onclick = function (e) { var b = e.target.closest('.mx-qc'); if (!b) return; var k = cs[+b.getAttribute('data-i')]; ta.value = ids.length > 1 ? (k.raw || k.text) : k.text; tplId = k.id || null; ta.dispatchEvent(new Event('input')); ta.focus(); };
          } else if (!staff) {
            chips.innerHTML = '';
          } else chips.innerHTML = '';
          prev();
        }
        function check() { go.disabled = !(chosenIds().length && ta.value.trim()); w.querySelector('#mxNmGo span').textContent = chosenIds().length > 1 ? 'ارسال به ' + fa(chosenIds().length) + ' نفر' : 'ارسال'; }
        function prev() {
          var box = w.querySelector('#mxNmPrev'), t = ta.value.trim(), first = contact(chosenIds()[0]);
          box.hidden = !(t && first); if (t && first) w.querySelector('#mxNmPrevT').innerHTML = esc(fill(t, first)).replace(/\n/g, '<br>');
        }
        ta.addEventListener('input', function () { check(); prev(); });
        q.addEventListener('input', drawList);
        list.addEventListener('click', function (e) { var b = e.target.closest('.mx-nmi'); if (!b) return; var id = b.getAttribute('data-id'); if (!staff) { chosen = {}; } if (chosen[id]) delete chosen[id]; else chosen[id] = true; drawList(); drawSel(); });
        w.querySelector('#mxNmSel').addEventListener('click', function (e) { var b = e.target.closest('[data-rm]'); if (b) { delete chosen[b.getAttribute('data-rm')]; drawList(); drawSel(); } });
        var g = w.querySelector('#mxNmG');
        if (g) g.addEventListener('click', function (e) {
          var b = e.target.closest('[data-g]'); if (!b) return; var k = b.getAttribute('data-g');
          if (k === 'clr') chosen = {};
          else M.contacts.forEach(function (c) { if ((k === 'sel:Parent' && c.role === 'Parent') || (k === 'sel:Teacher' && c.role === 'Teacher') || (k.indexOf('cls:') === 0 && c.role === 'Parent' && c.className === k.slice(4))) chosen[c.id] = true; });
          drawList(); drawSel();
        });
        w.querySelector('#mxNmPri').addEventListener('click', function () { pri = PRI[pri].next; this.className = 'mx-tool p-' + pri; this.innerHTML = ico(pri === 'Urgent' ? 'bolt' : 'flag', 16) + '<span>' + PRI[pri].fa + '</span>'; });
        w.querySelector('#mxNmSch').addEventListener('click', function () {
          if (schedAt) { schedAt = 0; w.querySelector('#mxNmSchT').textContent = 'زمان‌بندی'; return; }
          schedulePicker(0, function (at) { schedAt = at; var s = byId('mxNmSchT'); if (s) s.textContent = fmtWhen(at); });
        });
        go.addEventListener('click', function () {
          var ids = chosenIds(), body = ta.value.trim(); if (!ids.length || !body) return;
          go.disabled = true;
          var payload = { body: body, priority: pri, scheduledAt: schedAt ? new Date(schedAt).toISOString() : '', templateId: tplId || '' };
          if (ids.length === 1) {
            call('sendDirectMessage', Object.assign({ toUserId: ids[0] }, payload)).then(function (r) {
              if (!r.success) { go.disabled = false; return toast(r.message || 'خطا', 'error'); }
              closeSheet(); toast(r.message && r.message.status === 'Scheduled' ? 'زمان‌بندی شد' : 'پیام ارسال شد', 'ok');
              loadContacts(false, function () { setMode('inbox', true); openThread(ids[0]); });
            });
          } else {
            call('sendBulkDirect', Object.assign({ toUserIds: ids }, payload)).then(function (r) {
              if (!r.success) { go.disabled = false; return toast(r.message || 'ارسال نشد', 'error'); }
              closeSheet();
              var msgs = r.messages || [];
              undoToast(fa(r.sent) + ' پیام ' + (r.scheduled ? 'زمان‌بندی' : 'ارسال') + ' شد' + (r.failed && r.failed.length ? ' · ' + fa(r.failed.length) + ' ناموفق' : ''), function () {
                Promise.all(msgs.map(function (m) { return call('deleteDirectMessage', { messageId: m.id }); })).then(function () { toast('ارسال‌ها پس گرفته شد', 'ok'); loadContacts(false, function () { drawRows(); }); });
              }, 8000);
              M.sel = {}; loadContacts(false, function () { if (M.mode === 'inbox') { drawRows(); drawRail(); drawBulk(); } });
            });
          }
        });
        drawGroups(); drawList(); drawSel();
      }
    });
  }
  HM.newMessage = newMessage;

  /* ---- مدیریتِ قالب‌ها ---- */
  function openTemplates(pick) {
    loadTemplates(function () { drawT(); });
    function drawT() {
      var admin = isAdmin();
      var w = openSheet({
        title: 'قالب‌هایِ پیام', sub: 'در متن از {نام_ولی} و {نام_فرزند} استفاده کنید؛ هنگامِ ارسال برایِ هر گیرنده جایگزین می‌شوند.', wide: true,
        body: '<div class="mx-tpls" id="mxTpls"></div><form class="mx-tform" id="mxTForm"><input type="hidden" id="mxTId"><div class="mx-trow"><input class="mx-in" id="mxTTitle" placeholder="عنوانِ کوتاه" maxlength="60" required aria-label="عنوان"><input class="mx-in" id="mxTCat" placeholder="دسته (مثلاً تشویق)" maxlength="24" aria-label="دسته"></div>' +
          '<textarea class="mx-ta" id="mxTBody" rows="3" maxlength="1000" placeholder="متنِ قالب…" required aria-label="متن"></textarea><div class="mx-trow end">' + (admin ? '<label class="mx-chk"><input type="checkbox" id="mxTShared"> اشتراک با همه‌یِ همکاران</label>' : '') + '<button type="button" class="mx-btn" id="mxTVars">{نام_ولی}</button><button type="button" class="mx-btn" id="mxTVars2">{نام_فرزند}</button><button type="submit" class="mx-btn primary">' + ico('check', 16) + ' ذخیره</button></div></form>',
        onMount: function (el) {
          function list() {
            var all = (M.templates || []);
            el.querySelector('#mxTpls').innerHTML = all.length ? all.map(function (t) {
              return '<div class="mx-tpl" data-id="' + esc(t.id) + '"><div class="mx-tplt"><b>' + esc(t.title) + '</b><span class="mx-rl">' + esc(t.category) + '</span>' + (t.shared ? '<span class="mx-rl r-Manager">مشترک</span>' : '') + '<em>' + fa(t.uses) + ' بار</em></div><p>' + esc(t.body) + '</p><div class="mx-tpla">' +
                (pick && M.active ? '<button type="button" class="mx-btn sm primary" data-use>' + ico('plus', 14) + ' استفاده</button>' : '') + (t.mine || admin ? '<button type="button" class="mx-btn sm" data-edit>' + ico('edit', 14) + ' ویرایش</button><button type="button" class="mx-btn sm danger" data-del>' + ico('trash', 14) + '</button>' : '') + '</div></div>';
            }).join('') : '<div class="mx-empty small"><b>هنوز قالبی نساخته‌اید</b><span>از فرمِ پایین اولین قالب را بسازید.</span></div>';
          }
          list();
          el.querySelector('#mxTpls').addEventListener('click', function (e) {
            var row = e.target.closest('.mx-tpl'); if (!row) return; var t = (M.templates || []).filter(function (x) { return x.id === row.getAttribute('data-id'); })[0]; if (!t) return;
            if (e.target.closest('[data-use]')) { closeSheet(); insertText(fill(t.body, contact(M.active)), t.id); }
            else if (e.target.closest('[data-edit]')) { el.querySelector('#mxTId').value = t.id; el.querySelector('#mxTTitle').value = t.title; el.querySelector('#mxTCat').value = t.category; el.querySelector('#mxTBody').value = t.body; var sh = el.querySelector('#mxTShared'); if (sh) sh.checked = !!t.shared; el.querySelector('#mxTTitle').focus(); }
            else if (e.target.closest('[data-del]')) {
              call('deleteMessageTemplate', { id: t.id }).then(function (r) {
                if (!r.success) return toast(r.message || 'خطا', 'error');
                M.templates = M.templates.filter(function (x) { return x.id !== t.id; }); list();
                undoToast('قالب حذف شد', function () { call('restoreMessageTemplate', { snapshot: r.snapshot }).then(function () { M.templates = null; loadTemplates(function () { if (sheetEl) list(); }); }); });
              });
            }
          });
          function ins(s) { var ta = el.querySelector('#mxTBody'); ta.value += (ta.value && !/\s$/.test(ta.value) ? ' ' : '') + s; ta.focus(); }
          el.querySelector('#mxTVars').addEventListener('click', function () { ins('{نام_ولی}'); });
          el.querySelector('#mxTVars2').addEventListener('click', function () { ins('{نام_فرزند}'); });
          el.querySelector('#mxTForm').addEventListener('submit', function (e) {
            e.preventDefault();
            var sh = el.querySelector('#mxTShared');
            call('saveMessageTemplate', { form: { id: el.querySelector('#mxTId').value, title: el.querySelector('#mxTTitle').value, category: el.querySelector('#mxTCat').value, body: el.querySelector('#mxTBody').value, shared: sh ? sh.checked : false } }).then(function (r) {
              if (!r.success) return toast(r.message || 'خطا', 'error');
              toast('قالب ذخیره شد', 'ok'); M.templates = null;
              loadTemplates(function () { el.querySelector('#mxTForm').reset(); el.querySelector('#mxTId').value = ''; list(); drawChips(); });
            });
          });
        }
      });
      return w;
    }
  }
  HM.openTemplates = openTemplates;

  function showKeys() {
    var rows = [['/', 'جست‌وجو'], ['j / k', 'گفتگویِ بعدی / قبلی'], ['n', 'پیامِ جدید'], ['e', 'آرشیو/بازگردانیِ گفتگوی باز'], ['p', 'پین'], ['u', 'علامتِ نخوانده'], ['Enter', 'ارسال (در کادرِ پیام)'], ['Shift + Enter', 'خطِ جدید'], ['Esc', 'بستنِ گفتگو / پنجره'], ['?', 'همین راهنما']];
    openSheet({ title: 'میانبرهایِ صفحه‌کلید', body: '<dl class="mx-kl">' + rows.map(function (r) { return '<dt><kbd>' + esc(r[0]) + '</kbd></dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' });
  }

  /* ---- میانبرهایِ صفحه‌کلید ---- */
  document.addEventListener('keydown', function (e) {
    if (!alive() || sheetEl || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) {
      if (e.key === 'Escape' && tag === 'TEXTAREA' && t.id === 'mxInput') t.blur();
      return;
    }
    if (M.mode !== 'inbox') return;
    var k = e.key;
    if (k === '/') { e.preventDefault(); var q = byId('mxQ'); if (q) q.focus(); }
    else if (k === 'n') { e.preventDefault(); newMessage(); }
    else if (k === '?') { e.preventDefault(); showKeys(); }
    else if (k === 'j' || k === 'k') {
      var l = filtered(); if (!l.length) return; var i = -1; l.forEach(function (c, ix) { if (String(c.id) === String(M.active)) i = ix; });
      i = k === 'j' ? Math.min(l.length - 1, i + 1) : Math.max(0, i - 1); openThread(l[i].id, true);
    }
    else if (k === 'e' && M.active) toggleState(M.active, 'archived');
    else if (k === 'p' && M.active) { toggleState(M.active, 'pinned'); var hp = byId('mxHPin'); var cc = contact(M.active); if (hp && cc) hp.classList.toggle('on', !!cc.pinned); }
    else if (k === 'u' && M.active) toggleState(M.active, 'markedUnread');
    else if (k === 'Escape') { if (byId('mxInbox') && byId('mxInbox').classList.contains('ctx-open')) setCtx(false); else if (Object.keys(M.sel).length) { M.sel = {}; drawRows(); drawBulk(); } else if (M.active) closeThread(); }
  });

  /* ---- باز کردنِ گفتگو از ماژول‌هایِ دیگر ---- */
  HM.openThreadWith = function (userId) {
    function go() { setMode('inbox', true); if (contact(userId)) openThread(userId); else toast('گفتگو با این کاربر ممکن نیست.', 'warn'); }
    if (M.loaded) go(); else loadContacts(true, go);
  };

  window.HANA_EXTRA_ICONS = Object.assign(window.HANA_EXTRA_ICONS || {}, {});
  window.addEventListener('beforeunload', function () { if (M.active) flushDraft(M.active); });
})();
