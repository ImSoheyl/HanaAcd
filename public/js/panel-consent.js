/* ==========================================================================
 *  panel-consent.js — «فرم‌های رضایت» (هسته): زیرساخت، مرکزِ فرم‌ها، ماتریسِ پیشرفت، کشوی پیگیری
 *  هویتِ بصری: «دفترِ رسمی» — کاغذِ عاجی، جوهرِ سرمه‌ای، مهرِ طلایی؛ مناسبِ اسنادِ حقوقی و اعتماد
 *  ماژول‌هایِ دیگر (استودیو/قالب‌ها، ولی، انطباق/ممیزی) با HanaConsent.registerMode ثبت می‌شوند.
 *  باید بعد از panel.js و پیش از panel-consent-studio/parent/admin لود شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel;
  if (!H) return;
  var STATE = H.STATE, api = H.api, ROUTES = H.ROUTES, fa = H.fa;
  function esc(x) { return H.escapeHtml(x == null ? '' : String(x)); }
  function byId(id) { return document.getElementById(id); }
  var HC = window.HanaConsent = { modes: {}, order: [] };

  /* ------------------------------ آیکن‌ها ------------------------------ */
  var P = {
    seal: '<circle cx="12" cy="9.5" r="6"/><path d="m9 9.5 2 2 3.5-3.7"/><path d="M8.5 14.6 7 21l5-2.6 5 2.6-1.5-6.4"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M4 12.5 9 18 20 6"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', bell: '<path d="M18 16v-5a6 6 0 1 0-12 0v5l-2 2h16z"/><path d="M10 21h4"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.5A6.5 6.5 0 0 1 21.5 20"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    library: '<path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="m16.5 5.2 3.7-.9 3 15-3.7.9z" transform="translate(-2 0)"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.5 3.1 8.2 7.5 9.5 4.4-1.3 7.5-5 7.5-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 17v-4h1.5a1.5 1.5 0 0 1 0 3H9"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', pen: '<path d="M3 21c3-1 5-1.5 7-3.5L19 8.5l-3.5-3.5L6.5 14C4.5 16 4 18 3 21z"/><path d="m14 7 3 3"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.5"/>', send: '<path d="M22 2 11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    ledger: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>', flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    chev: '<path d="m15 6-6 6 6 6"/>', hash: '<path d="M5 9h14M5 15h14M10 3 8 21M16 3l-2 18"/>', ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>', filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>', sig: '<path d="M3 17c3-6 5-9 6-9s0 6 2 6 2-4 4-4 1 4 3 4 2-2 3-3"/><path d="M3 21h18"/>'
  };
  function ico(n, s) { return '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[n] || P.doc) + '</svg>'; }
  HC.ico = ico; HC.esc = esc; HC.byId = byId; HC.fa = fa;

  /* ------------------------------ ابزارهایِ مشترک ------------------------------ */
  var CATS = { Trip: 'اردو و بازدید', Photo: 'عکس و ویدئو', Health: 'سلامت و ایمنی', Pickup: 'تحویل و خروج', Activity: 'فعالیتِ ویژه', Policy: 'مقررات و تعهد', Other: 'سایر' };
  var CAT_ICO = { Trip: 'flag', Photo: 'eye', Health: 'shield', Pickup: 'users', Activity: 'star', Policy: 'ledger', Other: 'doc' };
  var STATE_LABEL = { draft: 'پیش‌نویس', pending: 'در انتظارِ تأیید', rejected: 'نیازمندِ اصلاح', active: 'در جریان', completed: 'تکمیل‌شده', expired: 'مهلت گذشته', archived: 'بایگانی' };
  var ACTION_LABEL = { Created: 'ساخته شد', Edited: 'ویرایش شد', Published: 'منتشر / ارسالِ تأیید', Approved: 'تأیید شد', Rejected: 'رد شد', ReviewUndone: 'تأیید واگرد شد', Viewed: 'مشاهده شد', Signed: 'امضا شد', Declined: 'عدمِ رضایت', Retracted: 'پاسخ پس گرفته شد', Reminded: 'یادآوری شد', Archived: 'بایگانی شد', Unarchived: 'از بایگانی درآمد', Deadline: 'مهلت تغییر کرد', Deleted: 'حذف شد', Restored: 'بازگردانی شد' };
  var ACTION_TONE = { Signed: 'ok', Approved: 'ok', Published: 'info', Created: 'info', Edited: 'info', Declined: 'bad', Rejected: 'bad', Deleted: 'bad', Retracted: 'warn', Reminded: 'warn', Deadline: 'warn', Viewed: 'mute' };
  HC.CATS = CATS; HC.CAT_ICO = CAT_ICO; HC.STATE_LABEL = STATE_LABEL; HC.ACTION_LABEL = ACTION_LABEL; HC.ACTION_TONE = ACTION_TONE;

  function dateOf(iso) { if (!iso) return null; var s = String(iso); var d = new Date(s.length <= 10 ? s + 'T12:00:00' : s); return isNaN(d.getTime()) ? null : d; }
  function pdate(iso, o) { var d = dateOf(iso); if (!d) return '—'; try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', o || { year: 'numeric', month: 'long', day: 'numeric' }).format(d); } catch (e) { return String(iso).slice(0, 10); } }
  function pshort(iso) { return pdate(iso, { month: 'short', day: 'numeric' }); }
  function ptime(iso) { var d = dateOf(iso); if (!d) return ''; try { return new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(d); } catch (e) { return ''; } }
  function ago(iso) {
    var d = dateOf(iso); if (!d) return ''; var m = Math.round((Date.now() - d.getTime()) / 60000);
    if (m < 1) return 'هم‌اکنون'; if (m < 60) return fa(m) + ' دقیقه پیش'; var h = Math.round(m / 60); if (h < 24) return fa(h) + ' ساعت پیش';
    var dd = Math.round(h / 24); if (dd < 30) return fa(dd) + ' روز پیش'; return pshort(iso);
  }
  function leftLabel(n, hasDeadline) {
    if (!hasDeadline || n == null) return 'بدونِ مهلت'; if (n < 0) return 'مهلت گذشته'; if (n === 0) return 'امروز آخرین مهلت'; if (n === 1) return 'فردا آخرین مهلت'; return fa(n) + ' روز مانده';
  }
  function dueTone(n, hasDeadline) { if (!hasDeadline || n == null) return 'none'; if (n < 0) return 'late'; if (n <= 2) return 'hot'; if (n <= 7) return 'soon'; return 'calm'; }
  function toISODate(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return toISODate(d); }
  function lsGet(k, d) { try { var v = localStorage.getItem('hcf.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem('hcf.' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  function lsDel(k) { try { localStorage.removeItem('hcf.' + k); } catch (e) { /* ignore */ } }
  function me() { return STATE.session || {}; }
  function isAdmin() { var r = me().role; return r === 'Manager' || r === 'Founder'; }
  function isParent() { return me().role === 'Parent'; }
  HC.pdate = pdate; HC.pshort = pshort; HC.ptime = ptime; HC.ago = ago; HC.leftLabel = leftLabel; HC.dueTone = dueTone; HC.addDays = addDays; HC.toISODate = toISODate;
  HC.lsGet = lsGet; HC.lsSet = lsSet; HC.lsDel = lsDel; HC.me = me; HC.isAdmin = isAdmin; HC.isParent = isParent;

  function call(fn, body) {
    return api('consentForms', fn, body || {}).catch(function (e) { return { success: false, message: (e && e.message) || 'خطای شبکه' }; });
  }
  HC.call = call;

  /* ------------------------------ پیام‌ها و واگرد ------------------------------ */
  function toasts() {
    var h = byId('cfToasts');
    if (!h) { h = document.createElement('div'); h.id = 'cfToasts'; h.className = 'cf cf-toasts'; h.setAttribute('role', 'status'); h.setAttribute('aria-live', 'polite'); document.body.appendChild(h); }
    return h;
  }
  function toast(msg, type) {
    var el = document.createElement('div'); el.className = 'cf-toast ' + (type || 'ok');
    el.innerHTML = ico(type === 'err' ? 'alert' : type === 'warn' ? 'bell' : 'check', 16) + '<span>' + esc(msg) + '</span>';
    toasts().appendChild(el); setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260); }, 3000);
  }
  function undoToast(text, onUndo, ms) {
    var el = document.createElement('div'); el.className = 'cf-toast undo'; var dur = ms || 7000;
    el.innerHTML = ico('check', 16) + '<span>' + esc(text) + '</span><button type="button" class="cf-tundo">' + ico('undo', 15) + ' واگرد</button><i class="cf-tbar" style="animation-duration:' + dur + 'ms"></i>';
    toasts().appendChild(el); var done = false;
    function kill() { if (done) return; done = true; el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260); }
    el.querySelector('.cf-tundo').addEventListener('click', function () { if (done) return; kill(); try { onUndo(); } catch (e) { /* ignore */ } });
    setTimeout(kill, dur);
  }
  HC.toast = toast; HC.undoToast = undoToast;
  function fail(r) { toast((r && r.message) || 'عملیات انجام نشد.', 'err'); }
  HC.fail = fail;

  /* ------------------------------ شیت / کشو / پرسش ------------------------------ */
  var sheetEl = null, sheetPrev = null;
  function closeSheet() {
    if (!sheetEl) return; var s = sheetEl; sheetEl = null; var cb = s._onClose;
    s.classList.add('out'); document.body.classList.remove('cf-lock');
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 190);
    if (cb) { try { cb(); } catch (e) { /* ignore */ } }
    if (sheetPrev && sheetPrev.focus && document.body.contains(sheetPrev)) { try { sheetPrev.focus(); } catch (e) { /* ignore */ } }
  }
  function openSheet(o) {
    if (sheetEl) closeSheet(); sheetPrev = document.activeElement;
    var w = document.createElement('div'); w.className = 'cf cf-sheetwrap' + (o.wide ? ' wide' : '') + (o.xwide ? ' xwide' : '') + (o.drawer ? ' drawer' : '') + (o.cls ? ' ' + o.cls : '');
    w.innerHTML = '<div class="cf-scrim" data-x></div><section class="cf-sheet" role="dialog" aria-modal="true" aria-labelledby="cfShT">' +
      '<header class="cf-sh-h"><div class="cf-sh-t"><h3 id="cfShT">' + esc(o.title || '') + '</h3>' + (o.sub ? '<p>' + esc(o.sub) + '</p>' : '') + '</div>' + (o.headExtra || '') + '<button type="button" class="cf-ib" data-x aria-label="بستن">' + ico('close') + '</button></header>' +
      '<div class="cf-sh-b" id="cfShB">' + (o.body || '') + '</div>' + (o.foot ? '<footer class="cf-sh-f" id="cfShF">' + o.foot + '</footer>' : '') + '</section>';
    document.body.appendChild(w); document.body.classList.add('cf-lock'); w._onClose = o.onClose; sheetEl = w;
    w.addEventListener('click', function (e) { if (e.target.closest('[data-x]') && !(o.persist && e.target.classList.contains('cf-scrim'))) closeSheet(); });
    w.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); if (!o.persist) closeSheet(); else if (o.onEsc) o.onEsc(); return; }
      if (e.key === 'Tab') {
        var f = w.querySelectorAll('button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"]),a[href]'); if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    if (o.onMount) o.onMount(w);
    var af = w.querySelector('[data-autofocus]'); if (af) setTimeout(function () { try { af.focus(); } catch (e) { /* ignore */ } }, 50);
    return w;
  }
  HC.openSheet = openSheet; HC.closeSheet = closeSheet;
  HC.sheetEl = function () { return sheetEl; };

  function ask(o) {
    return new Promise(function (resolve) {
      var done = false;
      openSheet({
        title: o.title, sub: o.sub,
        body: (o.text ? '<p class="cf-ask-t">' + esc(o.text) + '</p>' : '') + (o.input ? '<textarea class="cf-ta" id="cfAskIn" rows="3" maxlength="300" placeholder="' + esc(o.input) + '" data-autofocus></textarea>' : '') +
          '<div class="cf-sh-act"><button type="button" class="cf-btn" data-x>انصراف</button><button type="button" class="cf-btn ' + (o.danger ? 'danger' : 'primary') + '" id="cfAskOk">' + esc(o.ok || 'تأیید') + '</button></div>',
        onMount: function (w) {
          w.querySelector('#cfAskOk').addEventListener('click', function () {
            var v = o.input ? w.querySelector('#cfAskIn').value.trim() : true;
            if (o.input && o.required && !v) { w.querySelector('#cfAskIn').focus(); toast('این بخش لازم است.', 'warn'); return; }
            done = true; closeSheet(); resolve(v);
          });
        },
        onClose: function () { if (!done) resolve(null); }
      });
    });
  }
  HC.ask = ask;

  var menuEl = null;
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; document.removeEventListener('click', closeMenu, true); document.removeEventListener('keydown', menuKey, true); } }
  function menuKey(e) { if (e.key === 'Escape') { closeMenu(); } }
  function openMenu(anchor, items, onPick) {
    closeMenu();
    var m = document.createElement('div'); m.className = 'cf cf-menu'; m.setAttribute('role', 'menu');
    m.innerHTML = items.map(function (it) { return it === '-' ? '<hr>' : '<button type="button" role="menuitem" class="' + (it.danger ? 'danger' : '') + '" data-k="' + it.k + '">' + ico(it.i, 16) + '<span>' + esc(it.t) + '</span></button>'; }).join('');
    document.body.appendChild(m);
    var r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
    var left = Math.min(Math.max(8, r.left), window.innerWidth - mw - 8), top = r.bottom + 6; if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 6);
    m.style.left = left + 'px'; m.style.top = top + 'px'; menuEl = m;
    m.addEventListener('click', function (e) { var b = e.target.closest('button[data-k]'); if (!b) return; var k = b.getAttribute('data-k'); closeMenu(); onPick(k); });
    setTimeout(function () { document.addEventListener('click', closeMenu, true); document.addEventListener('keydown', menuKey, true); var f = m.querySelector('button'); if (f) f.focus(); }, 0);
  }
  HC.openMenu = openMenu;

  function deliver(doc) { try { if (window.HanaUI && window.HanaUI.deliverDoc) window.HanaUI.deliverDoc(doc); else if (window.HanaPDF) window.HanaPDF.deliver(doc, { toast: H.toast }); } catch (e) { toast('دانلود انجام نشد.', 'err'); } }
  HC.deliver = deliver;

  /* ------------------------------ مودها و مسیر ------------------------------ */
  HC.registerMode = function (key, def) { HC.modes[key] = def; if (HC.order.indexOf(key) < 0) HC.order.push(key); };
  var C = HC.C = { mode: 'forms', hub: null, loading: false, f: { status: 'all', cat: '', cls: '', q: '', mine: false }, sel: {}, view: null, timer: null };
  function allowedModes() {
    var r = me().role;
    return HC.order.filter(function (k) { var d = HC.modes[k]; return d && (!d.roles || d.roles.indexOf(r) > -1); });
  }

  ROUTES.consentforms = function (view) {
    C.view = view; clearInterval(C.timer);
    var role = me().role;
    if (role === 'Parent') { view.innerHTML = '<div class="cf cf-root cf-par" id="cfRoot"><div class="cf-loading"><i></i><i></i><i></i></div></div>'; if (HC.mountParent) HC.mountParent(view); return; }
    if (role !== 'Teacher' && role !== 'Manager' && role !== 'Founder') { view.innerHTML = H.emptyState('shield', 'این بخش برایِ نقشِ شما در دسترس نیست', ''); return; }
    view.innerHTML =
      '<div class="cf cf-root" id="cfRoot" data-mode="' + C.mode + '">' +
        '<header class="cf-top"><div class="cf-brand"><span class="cf-logo">' + ico('seal', 26) + '</span><div><h2>فرم‌های رضایت</h2><p id="cfSub">در حال بارگذاری…</p></div></div>' +
          '<nav class="cf-modes" id="cfModes" role="tablist" aria-label="بخش‌هایِ فرم‌های رضایت"></nav>' +
          '<div class="cf-topact"><button type="button" class="cf-btn gold" id="cfNew">' + ico('plus', 17) + '<span>فرمِ جدید</span></button></div></header>' +
        '<div class="cf-stage" id="cfStage"><div class="cf-loading"><i></i><i></i><i></i></div></div>' +
      '</div>';
    drawModes();
    byId('cfNew').addEventListener('click', function () { if (HC.openStudio) HC.openStudio({}); });
    loadHub(true, function () { setMode(C.mode, true); });
    C.timer = setInterval(function () { if (!byId('cfRoot')) { clearInterval(C.timer); return; } if (document.hidden || HC.sheetEl()) return; if (C.mode === 'forms') loadHub(false, function () { drawForms(true); }); }, 45000);
  };

  function drawModes() {
    var host = byId('cfModes'); if (!host) return; var ks = allowedModes();
    host.innerHTML = ks.map(function (k) {
      var d = HC.modes[k];
      return '<button type="button" role="tab" class="cf-mode' + (k === C.mode ? ' on' : '') + '" data-mode="' + k + '" aria-selected="' + (k === C.mode) + '">' + ico(d.icon, 18) + '<span>' + esc(d.label) + '</span>' + (d.badge ? '<b class="cf-mb" id="cfMb_' + k + '" hidden></b>' : '') + '</button>';
    }).join('');
    host.onclick = function (e) { var b = e.target.closest('.cf-mode'); if (b) setMode(b.getAttribute('data-mode')); };
    host.onkeydown = function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; var i = ks.indexOf(C.mode); i += (e.key === 'ArrowLeft' ? 1 : -1);
      if (i < 0) i = ks.length - 1; if (i >= ks.length) i = 0; setMode(ks[i]); var b = host.querySelector('.cf-mode.on'); if (b) b.focus();
    };
  }
  function setMode(k, force) {
    var ks = allowedModes(); if (ks.indexOf(k) < 0) k = ks[0]; if (!force && k === C.mode && byId('cfStage') && byId('cfStage').firstChild && !byId('cfStage').querySelector('.cf-loading')) return;
    C.mode = k; var root = byId('cfRoot'); if (root) root.setAttribute('data-mode', k); drawModes();
    var stage = byId('cfStage'); if (!stage) return; stage.onclick = null; stage.innerHTML = '<div class="cf-loading"><i></i><i></i><i></i></div>';
    var d = HC.modes[k]; if (d && d.render) d.render(stage);
  }
  HC.setMode = setMode;
  HC.reloadHub = function (cb) { loadHub(false, function () { if (C.mode === 'forms') drawForms(true); if (cb) cb(); }); };

  function loadHub(first, cb) {
    function fail(msg) {
      var sub = byId('cfSub'); if (sub && first) sub.textContent = 'بارگذاری ناموفق بود';
      if (!first) return; // خطای رفرشِ پس‌زمینه مزاحمِ صفحه‌ی در حالِ استفاده نشود
      var st = byId('cfStage'); if (!st) return;
      st.innerHTML = '<div class="cf-empty" role="alert">' + ico('alert', 30) + '<b>' + esc(msg || 'بارگذاری انجام نشد') + '</b><button type="button" class="cf-btn" id="cfRetry">تلاش دوباره</button></div>';
      var rb = byId('cfRetry'); if (rb) rb.onclick = function () { st.innerHTML = '<div class="cf-loading"><i></i><i></i><i></i></div>'; var s2 = byId('cfSub'); if (s2) s2.textContent = 'در حال بارگذاری…'; loadHub(true, cb); };
    }
    call('getConsentHub').then(function (r) {
      // پاسخِ موفق ولی بدونِ ساختارِ مورد انتظار (فرم‌ها/شاخص‌ها) نباید رندر را بشکند
      if (!r || !r.success || !r.kpis || !Array.isArray(r.forms)) { fail(r && r.message); return; }
      C.hub = r; updateSub(); badges(); if (cb) cb();
    }).catch(function (err) { fail(err && err.message); });
  }
  function updateSub() {
    var s = byId('cfSub'); if (!s || !C.hub) return; var k = C.hub.kpis;
    var bits = []; if (k.active) bits.push(fa(k.active) + ' فرمِ در جریان'); if (k.urgent) bits.push(fa(k.urgent) + ' فوری'); if (isAdmin() && k.pending) bits.push(fa(k.pending) + ' منتظرِ تأیید');
    s.textContent = bits.length ? bits.join(' · ') : (k.total ? 'همه‌چیز مرتب است' : 'هنوز فرمی نساخته‌اید');
  }
  function badges() {
    if (!C.hub) return; var k = C.hub.kpis; var n = isAdmin() ? k.pending : k.rejected; var b = byId('cfMb_forms');
    if (b) { b.hidden = !n; b.textContent = fa(n); }
    try { H.setNavBadge('consentforms', n || 0); } catch (e) { /* ignore */ }
  }

  /* ------------------------------ مودِ «فرم‌ها» ------------------------------ */
  var STATES = [['all', 'همه', 'list'], ['active', 'در جریان', 'pen'], ['urgent', 'فوری', 'alert'], ['pending', 'منتظرِ تأیید', 'clock'], ['rejected', 'نیازمندِ اصلاح', 'ban'], ['draft', 'پیش‌نویس', 'edit'], ['completed', 'تکمیل‌شده', 'check'], ['expired', 'مهلت گذشته', 'calendar'], ['archived', 'بایگانی', 'archive']];
  function matchState(f, st) { if (st === 'all') return f.state !== 'archived'; if (st === 'urgent') return !!f.urgent && f.state !== 'archived'; return f.state === st; }
  function filtered(ignore) {
    var F = C.f, q = (F.q || '').trim();
    return (C.hub ? C.hub.forms : []).filter(function (f) {
      if (ignore !== 'status' && !matchState(f, F.status)) return false;
      if (F.cat && f.category !== F.cat) return false;
      if (F.cls && (f.classIds || []).indexOf(F.cls) < 0 && !(f.scopeType === 'All')) return false;
      if (F.mine && !(f.own && String(f.createdByUserId) === String(me().userId))) return false;
      if (q && (f.title + ' ' + f.scopeLabel + ' ' + f.createdByName + ' ' + f.categoryLabel).indexOf(q) < 0) return false;
      return true;
    });
  }
  var RANK = { pending: 0, rejected: 1, active: 2, draft: 3, expired: 4, completed: 5, archived: 6 };
  function sortForms(list) {
    return list.slice().sort(function (a, b) {
      var ra = RANK[a.state] + (a.urgent ? -0.5 : 0), rb = RANK[b.state] + (b.urgent ? -0.5 : 0); if (ra !== rb) return ra - rb;
      if (a.state === 'active') return (a.deadline || '9999') < (b.deadline || '9999') ? -1 : 1;
      return a.createdAt < b.createdAt ? 1 : -1;
    });
  }

  HC.registerMode('forms', { label: 'فرم‌ها', icon: 'doc', badge: true, render: renderForms });
  function renderForms(stage) {
    if (!C.hub) { loadHub(true, function () { renderForms(stage); }); return; }
    stage.innerHTML =
      '<div class="cf-hub">' +
        '<aside class="cf-side" id="cfSide" aria-label="فیلترها"></aside>' +
        '<section class="cf-main" aria-label="فرم‌ها">' +
          '<div id="cfKpis"></div><div id="cfTimeline"></div>' +
          '<div class="cf-bar"><label class="cf-search">' + ico('search', 17) + '<input type="search" id="cfQ" placeholder="جست‌وجویِ عنوان، کلاس یا سازنده…   ( / )" value="' + esc(C.f.q) + '" autocomplete="off" aria-label="جست‌وجو"></label>' +
            '<button type="button" class="cf-ib sel" id="cfSelMode" aria-pressed="false" title="انتخابِ گروهی" aria-label="انتخابِ گروهی">' + ico('list', 18) + '</button>' +
            '<button type="button" class="cf-btn flt" id="cfFltBtn">' + ico('filter', 16) + '<span>فیلتر</span></button></div>' +
          '<div id="cfBulk"></div><div class="cf-grid" id="cfGrid" role="group" aria-label="فرم‌های رضایت‌نامه"></div></section></div>';
    var qi = byId('cfQ'); var tm = null;
    qi.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(function () { C.f.q = qi.value; drawForms(true); }, 120); });
    byId('cfSelMode').addEventListener('click', function () { C.selMode = !C.selMode; this.setAttribute('aria-pressed', C.selMode); if (!C.selMode) C.sel = {}; drawForms(true); });
    byId('cfFltBtn').addEventListener('click', openFilterSheet);
    byId('cfSide').addEventListener('click', onSideClick);
    byId('cfKpis').addEventListener('click', function (e) { var b = e.target.closest('[data-kf]'); if (b) { C.f.status = b.getAttribute('data-kf'); drawForms(true); } });
    byId('cfTimeline').addEventListener('click', function (e) { var b = e.target.closest('[data-open]'); if (b) openRoster(b.getAttribute('data-open')); });
    byId('cfGrid').addEventListener('click', onGridClick);
    byId('cfBulk').addEventListener('click', onBulkClick);
    drawForms(false);
  }

  function kpiHtml() {
    var k = C.hub.kpis, items;
    var ring = '<span class="cf-ring" style="--p:' + k.avgPct + '"><b>' + fa(k.avgPct) + '٪</b></span>';
    items = [
      { kf: 'active', n: k.active, t: 'فرمِ در جریان', i: 'pen', c: 'ink' }, { kf: 'urgent', n: k.urgent, t: 'نیازمندِ پیگیریِ فوری', i: 'alert', c: 'hot' },
      { kf: 'active', ring: ring, t: 'میانگینِ تکمیلِ پاسخ‌ها', c: 'gold' },
      isAdmin() ? { kf: 'pending', n: k.pending, t: 'منتظرِ تأییدِ شما', i: 'clock', c: 'amber' } : { kf: 'rejected', n: k.rejected, t: 'نیازمندِ اصلاح', i: 'ban', c: 'amber' }
    ];
    return '<div class="cf-kpis">' + items.map(function (x) {
      return '<button type="button" class="cf-kpi t-' + x.c + '" data-kf="' + x.kf + '">' + (x.ring || '<span class="cf-kn">' + fa(x.n) + '</span>') + '<span class="cf-kt">' + esc(x.t) + '</span>' + (x.i ? '<i class="cf-ki">' + ico(x.i, 20) + '</i>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function timelineHtml() {
    var list = (C.hub.forms || []).filter(function (f) { return f.state === 'active' && f.deadline && f.daysLeft != null && f.daysLeft <= 30; }).sort(function (a, b) { return a.daysLeft - b.daysLeft; }).slice(0, 14);
    if (!list.length) return '';
    var ticks = [0, 7, 14, 21, 30].map(function (d) { return '<i style="inset-inline-start:' + (d / 30 * 100) + '%"><span>' + (d === 0 ? 'امروز' : fa(d) + ' روز') + '</span></i>'; }).join('');
    var row = {}; var dots = list.map(function (f, i) {
      var pos = Math.max(0, Math.min(30, f.daysLeft)) / 30 * 100; var lane = i % 3;
      return '<button type="button" class="cf-tl-dot tone-' + dueTone(f.daysLeft, true) + '" data-open="' + esc(f.id) + '" style="inset-inline-start:' + pos + '%;--lane:' + lane + '" title="' + esc(f.title + ' — ' + leftLabel(f.daysLeft, true)) + '"><b>' + fa(f.progress.pct) + '٪</b><span>' + esc(f.title) + '</span></button>';
    }).join('');
    return '<section class="cf-tl" aria-label="خطِ زمانیِ مهلت‌ها"><header><b>مهلت‌هایِ پیشِ رو</b><span>۳۰ روزِ آینده</span></header><div class="cf-tl-axis"><div class="cf-tl-line"></div>' + ticks + dots + '</div></section>';
  }

  function drawSide() {
    var host = byId('cfSide'); if (!host || !C.hub) return;
    var cnt = {}; STATES.forEach(function (s) { cnt[s[0]] = filtered('status').filter(function (f) { return matchState(f, s[0]); }).length; });
    var h = '<div class="cf-sidebox"><h4>وضعیت</h4><div class="cf-states" role="group" aria-label="وضعیتِ فرم‌ها">' + STATES.filter(function (s) { return isAdmin() || s[0] !== 'pending' || true; }).map(function (s) {
      var n = cnt[s[0]]; if (!n && s[0] !== 'all' && C.f.status !== s[0] && ['archived', 'rejected', 'expired', 'completed'].indexOf(s[0]) > -1) return '';
      return '<button type="button" class="cf-st st-' + s[0] + (C.f.status === s[0] ? ' on' : '') + '" data-st="' + s[0] + '" aria-pressed="' + (C.f.status === s[0]) + '">' + ico(s[2], 16) + '<span>' + s[1] + '</span><b>' + fa(n) + '</b></button>';
    }).join('') + '</div></div>';
    h += '<div class="cf-sidebox"><h4>دسته</h4><div class="cf-chips">' + Object.keys(CATS).map(function (k) { return '<button type="button" class="cf-chip' + (C.f.cat === k ? ' on' : '') + '" data-cat="' + k + '" aria-pressed="' + (C.f.cat === k) + '">' + ico(CAT_ICO[k], 14) + CATS[k] + '</button>'; }).join('') + '</div></div>';
    var cls = C.hub.meta.classes || []; if (cls.length > 1 && isAdmin()) h += '<div class="cf-sidebox"><h4>کلاس</h4><div class="cf-chips">' + cls.map(function (c) { return '<button type="button" class="cf-chip' + (C.f.cls === c.id ? ' on' : '') + '" data-cls="' + esc(c.id) + '" aria-pressed="' + (C.f.cls === c.id) + '">' + esc(c.name) + '</button>'; }).join('') + '</div></div>';
    h += '<div class="cf-sidebox"><label class="cf-switch"><input type="checkbox" id="cfMine"' + (C.f.mine ? ' checked' : '') + '><i></i><span>فقط فرم‌هایِ ساخته‌یِ من</span></label></div>';
    h += '<div class="cf-sidehint"><kbd>/</kbd> جست‌وجو · <kbd>n</kbd> فرمِ جدید · <kbd>Esc</kbd> بستن</div>';
    host.innerHTML = h;
    var mine = byId('cfMine'); if (mine) mine.addEventListener('change', function () { C.f.mine = mine.checked; drawForms(true); });
  }
  function onSideClick(e) {
    var s = e.target.closest('[data-st]'), c = e.target.closest('[data-cat]'), k = e.target.closest('[data-cls]');
    if (s) { C.f.status = s.getAttribute('data-st'); drawForms(true); } else if (c) { var v = c.getAttribute('data-cat'); C.f.cat = C.f.cat === v ? '' : v; drawForms(true); } else if (k) { var v2 = k.getAttribute('data-cls'); C.f.cls = C.f.cls === v2 ? '' : v2; drawForms(true); }
  }
  function openFilterSheet() {
    var cls = C.hub.meta.classes || [];
    openSheet({ title: 'فیلتر', body:
      '<div class="cf-fs"><h4>وضعیت</h4><div class="cf-chips">' + STATES.map(function (s) { return '<button type="button" class="cf-chip' + (C.f.status === s[0] ? ' on' : '') + '" data-st="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</div>' +
      '<h4>دسته</h4><div class="cf-chips">' + Object.keys(CATS).map(function (k) { return '<button type="button" class="cf-chip' + (C.f.cat === k ? ' on' : '') + '" data-cat="' + k + '">' + CATS[k] + '</button>'; }).join('') + '</div>' +
      (cls.length > 1 && isAdmin() ? '<h4>کلاس</h4><div class="cf-chips">' + cls.map(function (c) { return '<button type="button" class="cf-chip' + (C.f.cls === c.id ? ' on' : '') + '" data-cls="' + esc(c.id) + '">' + esc(c.name) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="cf-sh-act"><button type="button" class="cf-btn" id="cfFReset">پاک‌کردن</button><button type="button" class="cf-btn primary" data-x>نمایش</button></div></div>',
      onMount: function (w) {
        w.addEventListener('click', function (e) {
          var s = e.target.closest('[data-st]'), c = e.target.closest('[data-cat]'), k = e.target.closest('[data-cls]');
          if (s) { C.f.status = s.getAttribute('data-st'); } else if (c) { var v = c.getAttribute('data-cat'); C.f.cat = C.f.cat === v ? '' : v; } else if (k) { var v2 = k.getAttribute('data-cls'); C.f.cls = C.f.cls === v2 ? '' : v2; } else return;
          w.querySelectorAll('.cf-chip').forEach(function (x) { var on = (x.dataset.st && x.dataset.st === C.f.status) || (x.dataset.cat && x.dataset.cat === C.f.cat) || (x.dataset.cls && x.dataset.cls === C.f.cls); x.classList.toggle('on', !!on); });
          drawForms(true);
        });
        w.querySelector('#cfFReset').addEventListener('click', function () { C.f = { status: 'all', cat: '', cls: '', q: '', mine: false }; closeSheet(); drawForms(true); });
      } });
  }

  function segBar(p) {
    var t = p.total || 1, s = p.signed / t * 100, d = p.declined / t * 100, v = p.viewed / t * 100, n = Math.max(0, 100 - s - d - v);
    return '<div class="cf-seg" role="img" aria-label="' + fa(p.signed) + ' امضا، ' + fa(p.declined) + ' عدمِ رضایت، ' + fa(p.viewed) + ' دیده‌شده، ' + fa(p.pending - p.viewed) + ' بی‌پاسخ"><i class="s" style="width:' + s + '%"></i><i class="d" style="width:' + d + '%"></i><i class="v" style="width:' + v + '%"></i><i class="n" style="width:' + n + '%"></i></div>';
  }
  function cardHtml(f) {
    var p = f.progress || { total: 0, signed: 0, declined: 0, pending: 0, viewed: 0, pct: 0 }; var st = f.state; var sel = !!C.sel[f.id];
    var live = st === 'active' || st === 'completed' || st === 'expired';
    var due = f.deadline ? '<span class="cf-due tone-' + dueTone(f.daysLeft, true) + '">' + ico('calendar', 13) + ' ' + (st === 'active' ? leftLabel(f.daysLeft, true) : pshort(f.deadline)) + '</span>' : '<span class="cf-due tone-none">' + ico('calendar', 13) + ' بدونِ مهلت</span>';
    var h = '<article class="cf-card st-' + st + (f.urgent ? ' urgent' : '') + (sel ? ' sel' : '') + '" role="listitem" data-id="' + esc(f.id) + '" cat="' + f.category + '">' +
      '<span class="cf-spine" aria-hidden="true"></span>' +
      '<header class="cf-ch">' + (C.selMode ? '<label class="cf-pick"><input type="checkbox" data-pick="' + esc(f.id) + '"' + (sel ? ' checked' : '') + ' aria-label="انتخاب"><i></i></label>' : '') +
        '<span class="cf-cat">' + ico(CAT_ICO[f.category], 14) + esc(f.categoryLabel) + '</span><span class="cf-stamp s-' + st + '">' + STATE_LABEL[st] + '</span>' +
        '<button type="button" class="cf-ib sm" data-menu="' + esc(f.id) + '" aria-label="گزینه‌هایِ بیشتر" aria-haspopup="menu">' + ico('more', 18) + '</button></header>' +
      '<button type="button" class="cf-title" data-open="' + esc(f.id) + '">' + esc(f.title) + '</button>' +
      '<p class="cf-scope">' + ico('users', 14) + '<span>' + esc(f.scopeLabel) + '</span><em>· ' + esc(f.createdByName) + '</em></p>';
    if (live) h += segBar(p) + '<div class="cf-legend"><span class="s"><b>' + fa(p.signed) + '</b> امضا</span>' + (p.declined ? '<span class="d"><b>' + fa(p.declined) + '</b> رد</span>' : '') + '<span class="v"><b>' + fa(p.viewed) + '</b> دیده</span><span class="n"><b>' + fa(p.pending - p.viewed) + '</b> بی‌پاسخ</span><strong>' + fa(p.pct) + '٪</strong></div>';
    if (st === 'rejected') h += '<div class="cf-note bad">' + ico('ban', 14) + '<span>' + esc(f.rejectionNote || 'نیازمندِ اصلاح') + '</span></div>';
    if (st === 'draft' || st === 'pending') h += '<p class="cf-excerpt">' + esc(String(f.bodyText || '').slice(0, 110)) + '…</p>';
    h += '<footer class="cf-cf">' + due + '<span class="cf-acts">';
    if (st === 'pending' && isAdmin()) h += '<button type="button" class="cf-btn sm ok" data-approve="' + esc(f.id) + '">' + ico('check', 15) + 'تأیید</button><button type="button" class="cf-btn sm" data-reject="' + esc(f.id) + '">رد</button>';
    else if ((st === 'draft' || st === 'rejected') && f.own) h += '<button type="button" class="cf-btn sm primary" data-edit="' + esc(f.id) + '">' + ico('edit', 15) + (st === 'rejected' ? 'اصلاح و ارسال' : 'ادامه') + '</button>';
    else if (st === 'active') h += '<button type="button" class="cf-btn sm" data-remind="' + esc(f.id) + '">' + ico('bell', 15) + 'یادآوری</button><button type="button" class="cf-btn sm primary" data-open="' + esc(f.id) + '">پیگیری</button>';
    else h += '<button type="button" class="cf-btn sm" data-open="' + esc(f.id) + '">مشاهده</button>';
    return h + '</span></footer></article>';
  }

  function drawForms(keepScroll) {
    var grid = byId('cfGrid'); if (!grid || !C.hub) return;
    byId('cfKpis').innerHTML = kpiHtml(); byId('cfTimeline').innerHTML = timelineHtml(); drawSide(); updateSub(); badges();
    var list = sortForms(filtered());
    if (!list.length) {
      grid.innerHTML = '<div class="cf-empty">' + ico('seal', 34) + '<b>' + (C.hub.forms.length ? 'فرمی با این فیلتر پیدا نشد' : 'هنوز فرمِ رضایتی نساخته‌اید') + '</b><span>' + (C.hub.forms.length ? 'فیلترها را تغییر دهید.' : 'با قالب‌هایِ آماده در چند ثانیه یک فرم بسازید و برایِ والدین بفرستید.') + '</span>' +
        '<div class="cf-row">' + (C.hub.forms.length ? '<button type="button" class="cf-btn" id="cfEmptyReset">پاک‌کردنِ فیلترها</button>' : '<button type="button" class="cf-btn gold" id="cfEmptyNew">' + ico('plus', 16) + ' ساختِ اولین فرم</button><button type="button" class="cf-btn" id="cfEmptyLib">' + ico('library', 16) + ' قالب‌هایِ آماده</button>') + '</div></div>';
      var r1 = byId('cfEmptyReset'); if (r1) r1.onclick = function () { C.f = { status: 'all', cat: '', cls: '', q: '', mine: false }; drawForms(true); };
      var r2 = byId('cfEmptyNew'); if (r2) r2.onclick = function () { HC.openStudio && HC.openStudio({}); };
      var r3 = byId('cfEmptyLib'); if (r3) r3.onclick = function () { setMode('library'); };
    } else grid.innerHTML = list.map(cardHtml).join('');
    drawBulk();
  }
  HC.redraw = function () { if (C.mode === 'forms') drawForms(true); };

  function onGridClick(e) {
    var t = e.target;
    var pick = t.closest('[data-pick]'); if (pick) { var id = pick.getAttribute('data-pick'); if (pick.checked) C.sel[id] = 1; else delete C.sel[id]; pick.closest('.cf-card').classList.toggle('sel', pick.checked); drawBulk(); return; }
    var m = t.closest('[data-menu]'); if (m) { cardMenu(m, m.getAttribute('data-menu')); return; }
    var o = t.closest('[data-open]'); if (o) { openRoster(o.getAttribute('data-open')); return; }
    var ed = t.closest('[data-edit]'); if (ed) { editForm(ed.getAttribute('data-edit')); return; }
    var rm = t.closest('[data-remind]'); if (rm) { remind(rm.getAttribute('data-remind'), null, rm); return; }
    var ap = t.closest('[data-approve]'); if (ap) { approve(ap.getAttribute('data-approve')); return; }
    var rj = t.closest('[data-reject]'); if (rj) { reject(rj.getAttribute('data-reject')); return; }
  }
  function formById(id) { return (C.hub && C.hub.forms || []).filter(function (f) { return f.id === id; })[0]; }
  HC.formById = formById;

  function editForm(id) {
    var f = formById(id); if (!f) return;
    call('getConsentRoster', { formId: id }).then(function (r) { if (r && r.success && HC.openStudio) HC.openStudio({ edit: r.form }); else if (HC.openStudio) HC.openStudio({ edit: f }); });
  }
  HC.editForm = editForm;

  function approve(id) {
    var btn = document.querySelector('[data-approve="' + id + '"]'); if (btn) btn.disabled = true;
    call('approveAndNotify', { formId: id }).then(function (r) {
      if (!r.success) { if (btn) btn.disabled = false; return fail(r); }
      HC.reloadHub(); undoToast('فرم تأیید و برایِ والدین ارسال شد.', function () { call('undoConsentReview', { formId: id }).then(function (u) { if (u.success) { toast('تأیید واگرد شد.', 'warn'); HC.reloadHub(); } else fail(u); }); }, 8000);
    });
  }
  function reject(id) {
    ask({ title: 'ردِ فرم', sub: (formById(id) || {}).title, input: 'دلیلِ ردِ فرم (برایِ سازنده نمایش داده می‌شود)', required: true, ok: 'ردِ فرم', danger: true }).then(function (note) {
      if (!note) return;
      call('rejectConsentForm', { formId: id, rejectionNote: note }).then(function (r) {
        if (!r.success) return fail(r); HC.reloadHub();
        undoToast('فرم رد شد.', function () { call('undoConsentReview', { formId: id }).then(function (u) { if (u.success) { toast('ردِ فرم واگرد شد.', 'warn'); HC.reloadHub(); } else fail(u); }); });
      });
    });
  }
  HC.approve = approve; HC.reject = reject;

  function remind(id, studentIds, btn) {
    if (btn) { btn.disabled = true; }
    return call('remindConsent', { formId: id, studentIds: studentIds || undefined }).then(function (r) {
      if (btn) btn.disabled = false;
      if (!r.success) { fail(r); return r; }
      var x = r.result; toast(x.sent ? fa(x.sent) + ' یادآوری ارسال شد' + (x.skipped ? ' — ' + fa(x.skipped) + ' مورد اخیراً یادآوری شده بود' : '') : (r.message || 'یادآوری ارسال نشد'), x.sent ? 'ok' : 'warn');
      HC.reloadHub(); return r;
    });
  }
  HC.remind = remind;

  function cardMenu(btn, id) {
    var f = formById(id); if (!f) return; var items = [];
    var manage = isAdmin() || f.own;
    if ((f.state === 'draft' || f.state === 'rejected' || f.state === 'pending') && f.own) items.push({ k: 'edit', i: 'edit', t: 'ویرایش' });
    items.push({ k: 'open', i: 'eye', t: 'مشاهده و پیگیری' });
    items.push({ k: 'dup', i: 'copy', t: 'ساختِ نسخه‌یِ جدید' });
    if (f.status === 'Approved' && !f.archived) items.push({ k: 'pdf', i: 'pdf', t: 'گزارشِ امضاها (PDF)' });
    if (f.status === 'Approved' && !f.archived && isAdmin()) { items.push({ k: 'ext7', i: 'calendar', t: 'تمدیدِ مهلت ۷ روزه' }); }
    if (manage) items.push('-'), items.push({ k: f.archived ? 'unarch' : 'arch', i: 'archive', t: f.archived ? 'بازگردانی از بایگانی' : 'بایگانی' });
    if (isAdmin() || (f.own && f.status !== 'Approved')) items.push({ k: 'del', i: 'trash', t: 'حذف', danger: true });
    openMenu(btn, items, function (k) {
      if (k === 'edit') editForm(id); else if (k === 'open') openRoster(id); else if (k === 'dup') duplicate(id);
      else if (k === 'pdf') pdf(id); else if (k === 'ext7') extend(id, 7); else if (k === 'arch' || k === 'unarch') archive([id], k === 'arch'); else if (k === 'del') del(id);
    });
  }
  function duplicate(id) { call('duplicateConsentForm', { formId: id }).then(function (r) { if (!r.success) return fail(r); toast(r.message); HC.reloadHub(function () { if (HC.openStudio) HC.openStudio({ edit: r.form }); }); }); }
  function pdf(id) { toast('در حال ساختِ گزارش…', 'warn'); call('generateConsentSigningStatusPdf', { formId: id }).then(function (r) { if (!r.success) return fail(r); deliver(r); }); }
  HC.pdf = pdf;
  function extend(id, days) {
    var f = formById(id); var base = f && f.deadline && f.daysLeft >= 0 ? dateOf(f.deadline) : new Date(); base.setDate(base.getDate() + days);
    call('patchConsentForm', { formId: id, patch: { deadline: toISODate(base) } }).then(function (r) {
      if (!r.success) return fail(r); HC.reloadHub();
      undoToast('مهلت تا ' + pdate(toISODate(base)) + ' تمدید شد.', function () { call('restoreConsentFormFields', { formId: id, previous: r.previous }).then(function () { HC.reloadHub(); toast('تمدید واگرد شد.', 'warn'); }); });
    });
  }
  HC.extend = extend;
  function archive(ids, on) {
    var prevs = []; var chain = Promise.resolve();
    ids.forEach(function (id) { chain = chain.then(function () { return call('patchConsentForm', { formId: id, patch: { archived: on } }).then(function (r) { if (r.success) prevs.push({ id: id, previous: r.previous }); else fail(r); }); }); });
    chain.then(function () {
      C.sel = {}; HC.reloadHub(); if (!prevs.length) return;
      undoToast(on ? fa(prevs.length) + ' فرم بایگانی شد.' : fa(prevs.length) + ' فرم بازگردانی شد.', function () { Promise.all(prevs.map(function (p) { return call('restoreConsentFormFields', { formId: p.id, previous: p.previous }); })).then(function () { HC.reloadHub(); toast('واگرد شد.', 'warn'); }); });
    });
  }
  function del(id) {
    var f = formById(id); ask({ title: 'حذفِ فرم', text: '«' + (f ? f.title : '') + '» و همه‌یِ پاسخ‌هایِ آن حذف می‌شود. تا چند ثانیه می‌توانید واگرد کنید.', ok: 'حذف', danger: true }).then(function (ok) {
      if (!ok) return;
      call('deleteConsentForm', { formId: id }).then(function (r) {
        if (!r.success) return fail(r); HC.reloadHub();
        undoToast('فرم حذف شد.', function () { call('restoreConsentForm', { snapshot: r.snapshot }).then(function (u) { if (u.success) { toast('فرم بازگردانده شد.', 'warn'); HC.reloadHub(); } else fail(u); }); }, 9000);
      });
    });
  }

  function drawBulk() {
    var host = byId('cfBulk'); if (!host) return; var ids = Object.keys(C.sel);
    if (!C.selMode || !ids.length) { host.innerHTML = ''; return; }
    host.innerHTML = '<div class="cf-bulkbar" role="toolbar" aria-label="کارهایِ گروهی"><b>' + fa(ids.length) + ' فرم انتخاب شد</b><span class="cf-sp"></span>' +
      '<button type="button" class="cf-btn sm" data-b="remind">' + ico('bell', 15) + 'یادآوریِ همه</button><button type="button" class="cf-btn sm" data-b="archive">' + ico('archive', 15) + 'بایگانی</button><button type="button" class="cf-btn sm" data-b="all">انتخابِ همه</button><button type="button" class="cf-ib sm" data-b="clear" aria-label="لغو">' + ico('close', 16) + '</button></div>';
  }
  function onBulkClick(e) {
    var b = e.target.closest('[data-b]'); if (!b) return; var k = b.getAttribute('data-b'), ids = Object.keys(C.sel);
    if (k === 'clear') { C.sel = {}; C.selMode = false; var sm = byId('cfSelMode'); if (sm) sm.setAttribute('aria-pressed', 'false'); drawForms(true); }
    else if (k === 'all') { filtered().forEach(function (f) { C.sel[f.id] = 1; }); drawForms(true); }
    else if (k === 'archive') archive(ids, true);
    else if (k === 'remind') { var act = ids.filter(function (i) { var f = formById(i); return f && f.state === 'active'; }); if (!act.length) return toast('فرمِ در جریانی انتخاب نشده است.', 'warn'); b.disabled = true; Promise.all(act.map(function (i) { return call('remindConsent', { formId: i }); })).then(function (rs) { var n = rs.reduce(function (a, r) { return a + (r.result ? r.result.sent : 0); }, 0); toast(n ? fa(n) + ' یادآوری ارسال شد' : 'کسی برایِ یادآوری باقی نمانده', n ? 'ok' : 'warn'); b.disabled = false; HC.reloadHub(); }); }
  }

  /* ------------------------------ کشویِ پیگیری (فهرستِ پاسخ‌ها) ------------------------------ */
  var R = { data: null, filter: 'all', sel: {}, tab: 'rows', q: '' };
  var DEC = { Signed: ['امضا شد', 'ok'], Declined: ['عدمِ رضایت', 'bad'], Pending: ['بی‌پاسخ', 'mute'] };
  function openRoster(id) {
    R.data = null; R.filter = 'all'; R.sel = {}; R.tab = 'rows'; R.q = '';
    openSheet({ title: 'پیگیریِ پاسخ‌ها', drawer: true, cls: 'cf-roster', body: '<div class="cf-loading"><i></i><i></i><i></i></div>' });
    loadRoster(id);
  }
  HC.openRoster = openRoster;
  function loadRoster(id) {
    call('getConsentRoster', { formId: id }).then(function (r) {
      if (!r.success) { closeSheet(); return fail(r); } R.data = r; R.id = id; drawRoster();
    });
  }
  function drawRoster() {
    var w = sheetEl; if (!w || !R.data) return; var d = R.data, f = d.form, p = f.progress;
    var title = w.querySelector('#cfShT'); if (title) title.textContent = f.title;
    var canAct = f.status === 'Approved' && !f.archived && !f.expired;
    var rows = d.rows.filter(function (x) {
      if (R.filter === 'signed' && x.decision !== 'Signed') return false; if (R.filter === 'declined' && x.decision !== 'Declined') return false;
      if (R.filter === 'pending' && x.decision !== 'Pending') return false; if (R.filter === 'unseen' && !(x.decision === 'Pending' && !x.viewedAt)) return false;
      if (R.q && (x.studentName + x.parentName + x.className).indexOf(R.q) < 0) return false; return true;
    });
    var cnt = { all: d.rows.length, signed: p.signed, declined: p.declined, pending: p.pending, unseen: p.pending - p.viewed };
    var selIds = Object.keys(R.sel);
    var body = '<div class="cf-rhead"><div class="cf-rring"><span class="cf-ring lg" style="--p:' + p.pct + '"><b>' + fa(p.pct) + '٪</b></span></div><div class="cf-rmeta">' +
      '<div class="cf-rtags"><span class="cf-cat">' + ico(CAT_ICO[f.category], 14) + esc(f.categoryLabel) + '</span><span class="cf-stamp s-' + f.state + '">' + STATE_LABEL[f.state] + '</span>' +
      (f.deadline ? '<span class="cf-due tone-' + dueTone(f.daysLeft, true) + '">' + ico('calendar', 13) + ' ' + pdate(f.deadline) + ' · ' + leftLabel(f.daysLeft, true) + '</span>' : '') + '</div>' +
      '<p class="cf-scope">' + ico('users', 14) + '<span>' + esc(f.scopeLabel) + '</span><em>· ' + esc(f.createdByName) + '</em></p>' + segBar(p) +
      '<div class="cf-legend"><span class="s"><b>' + fa(p.signed) + '</b> امضا</span><span class="d"><b>' + fa(p.declined) + '</b> رد</span><span class="v"><b>' + fa(p.viewed) + '</b> دیده، بی‌پاسخ</span><span class="n"><b>' + fa(p.pending - p.viewed) + '</b> ندیده</span></div></div></div>';
    body += '<div class="cf-rtabs" role="tablist"><button type="button" role="tab" class="' + (R.tab === 'rows' ? 'on' : '') + '" data-rt="rows">پاسخ‌ها</button><button type="button" role="tab" class="' + (R.tab === 'text' ? 'on' : '') + '" data-rt="text">متنِ فرم</button><button type="button" role="tab" class="' + (R.tab === 'log' ? 'on' : '') + '" data-rt="log">تاریخچه <b>' + fa(d.log.length) + '</b></button></div>';
    if (R.tab === 'rows') {
      body += '<div class="cf-rtools"><div class="cf-fchips">' + [['all', 'همه'], ['pending', 'بی‌پاسخ'], ['unseen', 'ندیده'], ['signed', 'امضا'], ['declined', 'رد']].map(function (x) { return '<button type="button" class="cf-chip' + (R.filter === x[0] ? ' on' : '') + '" data-rf="' + x[0] + '">' + x[1] + ' <b>' + fa(cnt[x[0]]) + '</b></button>'; }).join('') + '</div>' +
        '<label class="cf-search sm">' + ico('search', 15) + '<input type="search" id="cfRq" placeholder="نامِ دانش‌آموز یا ولی" value="' + esc(R.q) + '"></label></div>';
      body += '<div class="cf-rows" role="list">' + (rows.length ? rows.map(function (x) {
        var dc = DEC[x.decision] || DEC.Pending; var can = canAct && x.decision === 'Pending';
        return '<div class="cf-rrow dec-' + x.decision + '" role="listitem">' + (can ? '<label class="cf-pick"><input type="checkbox" data-rpick="' + esc(x.studentId) + '"' + (R.sel[x.studentId] ? ' checked' : '') + ' aria-label="انتخاب ' + esc(x.studentName) + '"><i></i></label>' : '<span class="cf-pick ph"></span>') +
          '<div class="cf-rwho"><b>' + esc(x.studentName) + '</b><span>' + esc(x.className) + (x.parentName ? ' · ' + esc(x.parentName) : '') + (x.hasParent ? '' : ' · <u>حسابِ ولی ندارد</u>') + '</span>' +
          (x.parentNote ? '<q>' + esc(x.parentNote) + '</q>' : '') + '</div>' +
          '<div class="cf-rst"><span class="cf-dec ' + dc[1] + '">' + (x.decision === 'Signed' ? ico('check', 13) : x.decision === 'Declined' ? ico('close', 13) : '') + dc[0] + '</span>' +
          '<small>' + (x.decision !== 'Pending' ? pshort(x.signedAt) : x.viewedAt ? 'دیده · ' + ago(x.viewedAt) : 'ندیده') + (x.remindCount ? ' · ' + fa(x.remindCount) + ' یادآوری' : '') + '</small></div>' +
          (can && x.hasParent ? '<button type="button" class="cf-ib sm" data-rrem="' + esc(x.studentId) + '" aria-label="یادآوری ' + esc(x.studentName) + '" title="یادآوری">' + ico('bell', 16) + '</button>' : '') + '</div>';
      }).join('') : '<div class="cf-empty sm">' + ico('users', 26) + '<span>موردی یافت نشد</span></div>') + '</div>';
    } else if (R.tab === 'text') {
      body += '<article class="cf-paper"><h4>' + esc(f.title) + '</h4><div class="cf-ptext">' + esc(f.bodyText).replace(/\n/g, '<br>') + '</div>' +
        (f.clauses && f.clauses.length ? '<ol class="cf-clauses">' + f.clauses.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ol>' : '') +
        '<p class="cf-pmeta">' + (f.allowDecline ? 'والد می‌تواند عدمِ رضایت ثبت کند.' : 'این فرم قابلِ ردکردن نیست.') + '</p></article>';
    } else {
      body += '<ol class="cf-log">' + (d.log.length ? d.log.map(logItem).join('') : '<li class="cf-empty sm"><span>رویدادی ثبت نشده</span></li>') + '</ol>';
    }
    var foot = '';
    if (R.tab === 'rows') {
      if (canAct) foot += '<button type="button" class="cf-btn primary" id="cfRemAll"' + (p.pending ? '' : ' disabled') + '>' + ico('bell', 16) + (selIds.length ? 'یادآوریِ ' + fa(selIds.length) + ' نفر' : 'یادآوریِ همه‌یِ بی‌پاسخ‌ها') + '</button>';
      foot += '<button type="button" class="cf-btn" id="cfRPdf">' + ico('pdf', 16) + 'گزارش PDF</button>';
      if (canAct && isAdmin()) foot += '<button type="button" class="cf-btn" id="cfRExt">' + ico('calendar', 16) + '+۷ روز مهلت</button>';
    } else foot = '<button type="button" class="cf-btn" id="cfRPdf">' + ico('pdf', 16) + 'گزارش PDF</button>';
    var b = w.querySelector('#cfShB'); var fEl = w.querySelector('#cfShF'); var scr = b.scrollTop;
    b.innerHTML = body;
    if (!fEl) { fEl = document.createElement('footer'); fEl.className = 'cf-sh-f'; fEl.id = 'cfShF'; w.querySelector('.cf-sheet').appendChild(fEl); } fEl.innerHTML = foot;
    b.scrollTop = scr;
    wireRoster(w, f, canAct);
  }
  function logItem(a) {
    var tone = ACTION_TONE[a.action] || 'mute';
    return '<li class="tone-' + tone + '"><i></i><div><b>' + esc(ACTION_LABEL[a.action] || a.action) + (a.studentName ? ' — ' + esc(a.studentName) : '') + '</b><span>' + esc(a.actorName || '') + (a.detail ? ' · ' + esc(a.detail) : '') + '</span></div><time>' + ago(a.at) + '</time></li>';
  }
  HC.logItem = logItem;
  function wireRoster(w, f, canAct) {
    if (w._wired) { return; } w._wired = true;
    w.addEventListener('click', function (e) {
      var t = e.target.closest('[data-rt]'); if (t) { R.tab = t.getAttribute('data-rt'); drawRoster(); return; }
      var rf = e.target.closest('[data-rf]'); if (rf) { R.filter = rf.getAttribute('data-rf'); drawRoster(); return; }
      var rp = e.target.closest('[data-rpick]'); if (rp) { var id = rp.getAttribute('data-rpick'); if (rp.checked) R.sel[id] = 1; else delete R.sel[id]; var btn = w.querySelector('#cfRemAll'); if (btn) { var n = Object.keys(R.sel).length; btn.innerHTML = ico('bell', 16) + (n ? 'یادآوریِ ' + fa(n) + ' نفر' : 'یادآوریِ همه‌یِ بی‌پاسخ‌ها'); } return; }
      var rr = e.target.closest('[data-rrem]'); if (rr) { remind(R.id, [rr.getAttribute('data-rrem')], rr).then(function () { loadRoster(R.id); }); return; }
      if (e.target.closest('#cfRemAll')) { var ids = Object.keys(R.sel); remind(R.id, ids.length ? ids : null, e.target.closest('#cfRemAll')).then(function () { R.sel = {}; loadRoster(R.id); }); return; }
      if (e.target.closest('#cfRPdf')) { pdf(R.id); return; }
      if (e.target.closest('#cfRExt')) { extend(R.id, 7); setTimeout(function () { loadRoster(R.id); }, 400); }
    });
    w.addEventListener('input', function (e) { if (e.target.id === 'cfRq') { R.q = e.target.value; var pos = e.target.selectionStart; drawRoster(); var i = w.querySelector('#cfRq'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) { /* ignore */ } } } });
  }

  /* ------------------------------ مودِ «ماتریس» ------------------------------ */
  HC.registerMode('matrix', { label: 'ماتریسِ پیشرفت', icon: 'grid', render: renderMatrix });
  var MX = { classId: '' };
  var CELL = { S: ['امضا', 'check'], D: ['رد', 'close'], V: ['دیده', 'eye'], P: ['بی‌پاسخ', ''], X: ['—', ''] };
  function renderMatrix(stage) {
    var cls = (C.hub && C.hub.meta.classes) || [];
    stage.innerHTML = '<div class="cf-mx"><div class="cf-mxbar"><div><h3>ماتریسِ دانش‌آموز × فرم</h3><p>هر ردیف یک دانش‌آموز، هر ستون یک فرمِ فعال. روی خانه‌یِ «بی‌پاسخ» بزنید تا یادآوری شود.</p></div>' +
      (isAdmin() && cls.length > 1 ? '<label class="cf-sel"><span>کلاس</span><select id="cfMxCls"><option value="">همه</option>' + cls.map(function (c) { return '<option value="' + esc(c.id) + '"' + (MX.classId === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>' : '') + '</div>' +
      '<div class="cf-mxlegend">' + ['S', 'D', 'V', 'P', 'X'].map(function (k) { return '<span><i class="c-' + k + '">' + (CELL[k][1] ? ico(CELL[k][1], 12) : '') + '</i>' + (k === 'X' ? 'شاملِ این فرم نیست' : CELL[k][0]) + '</span>'; }).join('') + '</div>' +
      '<div class="cf-mxwrap" id="cfMxWrap"><div class="cf-loading"><i></i><i></i><i></i></div></div></div>';
    var sel = byId('cfMxCls'); if (sel) sel.addEventListener('change', function () { MX.classId = sel.value; loadMatrix(); });
    loadMatrix();
  }
  function loadMatrix() {
    call('getConsentMatrix', { classId: MX.classId || undefined }).then(function (r) {
      var wrap = byId('cfMxWrap'); if (!wrap) return; if (!r.success) { wrap.innerHTML = '<div class="cf-empty">' + esc(r.message || 'خطا') + '</div>'; return; }
      if (!r.forms.length) { wrap.innerHTML = '<div class="cf-empty">' + ico('grid', 32) + '<b>فرمِ فعالی وجود ندارد</b><span>پس از انتشارِ فرم، وضعیتِ همه‌یِ دانش‌آموزان اینجا دیده می‌شود.</span></div>'; return; }
      var head = '<tr><th class="cf-mxn" scope="col">دانش‌آموز</th>' + r.forms.map(function (f) { return '<th scope="col" class="cf-mxh tone-' + dueTone(f.daysLeft, !!f.deadline) + '"><button type="button" data-open="' + esc(f.id) + '" title="' + esc(f.title) + '"><span>' + esc(f.title) + '</span><small>' + (f.deadline ? leftLabel(f.daysLeft, true) : 'بدونِ مهلت') + '</small></button></th>'; }).join('') + '</tr>';
      var lastCls = null; var body = r.rows.map(function (s) {
        var sep = s.classId !== lastCls ? '<tr class="cf-mxsep"><td colspan="' + (r.forms.length + 1) + '">' + esc(s.className) + '</td></tr>' : ''; lastCls = s.classId;
        return sep + '<tr><th scope="row" class="cf-mxn"><b>' + esc(s.name) + '</b></th>' + s.cells.map(function (c, i) {
          var lab = CELL[c][0] + ' — ' + s.name + ' — ' + r.forms[i].title;
          return '<td>' + (c === 'P' || c === 'V' ? '<button type="button" class="cf-cell c-' + c + '" data-rem="' + esc(r.forms[i].id) + '|' + esc(s.id) + '" aria-label="' + esc(lab) + ' (یادآوری)" title="یادآوری">' + (c === 'V' ? ico('eye', 13) : '') + '</button>' : '<span class="cf-cell c-' + c + '" role="img" aria-label="' + esc(lab) + '">' + (CELL[c][1] ? ico(CELL[c][1], 13) : '') + '</span>') + '</td>';
        }).join('') + '</tr>';
      }).join('');
      wrap.innerHTML = '<table class="cf-mxt"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
      wrap.onclick = function (e) {
        var o = e.target.closest('[data-open]'); if (o) return openRoster(o.getAttribute('data-open'));
        var rb = e.target.closest('[data-rem]'); if (rb) { var p = rb.getAttribute('data-rem').split('|'); rb.disabled = true; remind(p[0], [p[1]], null).then(function (x) { if (x && x.success && x.result && x.result.sent) { rb.classList.add('pulse'); } rb.disabled = false; }); }
      };
    });
  }

  /* ------------------------------ کلیدهایِ میان‌بر ------------------------------ */
  document.addEventListener('keydown', function (e) {
    if (!byId('cfRoot') || isParent() || sheetEl) return; var tg = e.target; if (tg && (/INPUT|TEXTAREA|SELECT/.test(tg.tagName) || tg.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/' && C.mode === 'forms') { e.preventDefault(); var q = byId('cfQ'); if (q) q.focus(); } else if (e.key === 'n' || e.key === 'N') { if (HC.openStudio) { e.preventDefault(); HC.openStudio({}); } }
  });
})();
