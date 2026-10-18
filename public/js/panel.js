/**
 * پنل مدیریت «حانا» — اپ داشبورد (جایگزینِ اسکلتِ تستیِ قبلی).
 * بدون فریم‌ورک، مبتنی بر هش‌روتینگ + fetch به همان API های Express موجود.
 */
(function () {
  'use strict';

  /* ============================================================
   *  وضعیتِ سراسری
   * ============================================================ */
  var STATE = {
    // توکنِ نشست دیگر در JS/ localStorage نیست (کوکیِ HttpOnly). مقدارِ 'cookie' فقط نشانگرِ «واردشده‌ام» است؛ توکنِ قدیمیِ localStorage فقط یک‌بار برای مهاجرت استفاده می‌شود.
    token: localStorage.getItem('token') || (localStorage.getItem('hana_in') === '1' ? 'cookie' : ''),
    session: null,
    classes: [], students: [], teachers: [], news: [], managers: [], stats: null,
    myClass: null,
    // «تغییر نقش»: مؤسس/مدیر می‌تواند موقتاً در نقشِ معلم کار کند (فقط در همین تب؛ sessionStorage). نقشِ واقعی در realRole می‌ماند.
    realRole: '', actAsTeacher: false, actClass: 'ALL',
    financeOverview: null,
    enrollments: null,
    logs: null,
    bootstrapped: false
  };

  var PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  function fa(n) { return String(n === undefined || n === null ? '' : n).replace(/[0-9]/g, function (d) { return PERSIAN_DIGITS[+d]; }); }
  /** هر تاریخِ میلادی/ISO/شمسی → «۱۴۰۵/۰۷/۱۵» (نمایش) */
  function jd(v) { return window.HanaJ ? window.HanaJ.show(v, v ? fa(v) : '—') : fa(v); }
  function escapeHtml(str) {
    if (str === undefined || str === null) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /** مبلغ با جداکننده‌ی هزارگانِ فارسی (٬) — بدونِ واحد؛ برای پیش‌نمایشِ ورودی‌ها */
  function moneyNum(n) { return fa(Math.round(Number(n) || 0).toLocaleString('en-US')).replace(/,/g, '٬'); }
  function money(n) { return moneyNum(n) + ' تومان'; }
  function initials(name) { return String(name || '؟').trim().charAt(0) || '؟'; }
  function qs(id) { return document.getElementById(id); }

  /* ============================================================
   *  فراخوانیِ API
   * ============================================================ */
  function apiCore(moduleName, fnName, body) {
    return fetch('/api/' + moduleName + '/' + fnName, {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', 'X-Hana-CSRF': '1' }, (STATE.token && STATE.token !== 'cookie') ? { Authorization: 'Bearer ' + STATE.token } : {},
        STATE.actAsTeacher ? { 'X-Hana-Act-As': 'Teacher', 'X-Hana-Act-Class': (STATE.actClass && STATE.actClass !== 'ALL') ? STATE.actClass : '' } : {}),
      body: JSON.stringify(body || {})
    }).catch(function () {
      // خطای شبکه (قطعی اینترنت، سرور در دسترس نیست و …) — پیامِ مرورگر انگلیسی است؛ فارسی نمایش می‌دهیم
      throw new Error(navigator.onLine === false ? 'اتصال اینترنت برقرار نیست. لطفاً اتصال را بررسی و دوباره تلاش کنید.' : 'ارتباط با سرور برقرار نشد. لطفاً چند لحظه بعد دوباره تلاش کنید.');
    }).then(function (r) {
      if (r.status === 401 || r.status === 403) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          var err = new Error(j.message || 'دسترسی غیرمجاز');
          err.status = r.status; err.code = j.code;
          // نشستِ منقضی/باطل‌شده (یا کاربر غیرفعال شد): پنلِ نیمه‌جان نشان نده؛ به صفحه‌ی ورود برگرد
          if (r.status === 401 && STATE.token) { sessionExpired(); }
          if (r.status === 403 && j.code === 'MUST_CHANGE_PASSWORD') { showForcedPasswordChange(); }
          throw err;
        });
      }
      var ct = r.headers.get('content-type') || '';
      if (ct.indexOf('application/json') === -1) {
        // سرور به‌جای JSON چیزِ دیگری برگردانده (صفحه‌ی خطای پیشِ‌فرضِ سرور/پراکسی، صفحه‌ی نگهداری و ...)
        return r.text().then(function () {
          throw new Error('پاسخِ نامعتبر از سرور دریافت شد (کد ' + r.status + '). احتمالاً سرور در حالِ ری‌استارت یا دچارِ خطای داخلی است — چند لحظه دیگر دوباره امتحان کنید.');
        });
      }
      return r.json().catch(function () { throw new Error('پاسخِ سرور قابل‌خواندن نبود. لطفاً دوباره تلاش کنید.'); });
    });
  }

  /** پوششِ api: خطاها را برچسب می‌زند (برای unhandledrejection) و فراخوانی‌های همزمانِ هر submit را برای قفلِ دوباره‌ارسال ردیابی می‌کند */
  var submitting = null;
  function api(moduleName, fnName, body) {
    var p = apiCore(moduleName, fnName, body).catch(function (e) { if (e && typeof e === 'object') e.__hanaApi = true; throw e; });
    if (submitting) submitting.push(p);
    return p;
  }
  /* جلوگیری از ثبتِ دوباره (دابل‌کلیک/Enter دوباره) در همه‌ی فرم‌های مودال — به‌خصوص مالی: پرداخت، شهریه، حقوق، هزینه.
     تا پایانِ درخواست دکمه‌ی ثبت غیرفعال می‌ماند و submitِ دوم نادیده گرفته می‌شود؛ اگر هیچ درخواستی شروع نشد (خطای اعتبارسنجی) فوراً آزاد می‌شود. */
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || f.tagName !== 'FORM' || !(f.closest('#activeModal') || f.hasAttribute('data-guard'))) return;
    if (f.__busy) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    f.__busy = true;
    var btns = Array.prototype.filter.call(f.querySelectorAll('[type="submit"]'), function (b) { return !b.disabled; });
    btns.forEach(function (b) { b.disabled = true; });
    var list = submitting = [];
    function release() { f.__busy = false; btns.forEach(function (b) { if (b.isConnected) b.disabled = false; }); }
    setTimeout(function () {
      if (submitting === list) submitting = null;
      if (!list.length) return release();
      var settle = function () { release(); };
      Promise.all(list.map(function (q) { return q.then(function () {}, function () {}); })).then(settle);
      setTimeout(settle, 30000); // پشتیبان
    }, 0);
  }, true);
  window.addEventListener('unhandledrejection', function (ev) {
    var err = ev.reason;
    if (!err || !err.__hanaApi || err.status === 401 || err.code === 'MUST_CHANGE_PASSWORD') return;
    ev.preventDefault();
    if (qs('modalMsg') && qs('activeModal')) modalMsg(err.message || 'خطا در ارتباط با سرور'); else toast(err.message || 'خطا در ارتباط با سرور', 'error');
  });

  /* ============================================================
   *  توست
   * ============================================================ */
  var TOAST_MAX = 4;
  function toast(msg, type) {
    var host = qs('toastHost');
    if (!host) return;
    var isErr = type === 'error';
    var el = document.createElement('div');
    el.className = 'toast' + (isErr ? ' err' : type === 'success' ? ' ok' : '');
    // خطا باید فوراً توسطِ screen reader خوانده شود (host فقط polite است)
    if (isErr) el.setAttribute('role', 'alert');
    el.textContent = msg;
    host.appendChild(el);
    while (host.children.length > TOAST_MAX) host.removeChild(host.firstChild); // جلوگیری از انباشتِ توست‌ها
    // زمانِ ماندگاری متناسب با طولِ پیام؛ خطاها طولانی‌تر (۲٫۶ ثانیه برای خواندنِ خطا کافی نبود)
    var life = Math.min(9000, Math.max(isErr ? 5000 : 2600, 1600 + String(msg || '').length * 55));
    setTimeout(function () { el.style.opacity = '0'; el.style.transition = 'opacity .25s ease'; setTimeout(function () { el.remove(); }, 250); }, life);
  }

  /* ============================================================
   *  مودال عمومی (روی همان کلاس‌های modal-overlay/modal-box لندینگ)
   * ============================================================ */
  var modalPrevFocus = null;
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function modalTrapTab(e) {
    if (e.key !== 'Tab') return;
    var m = qs('activeModal'); if (!m) return;
    var f = Array.prototype.filter.call(m.querySelectorAll(FOCUSABLE), function (x) { return x.offsetParent !== null; });
    if (!f.length) { e.preventDefault(); return; }
    var first = f[0], last = f[f.length - 1], act = document.activeElement;
    if (!m.contains(act)) { first.focus(); e.preventDefault(); }
    else if (e.shiftKey && act === first) { last.focus(); e.preventDefault(); }
    else if (!e.shiftKey && act === last) { first.focus(); e.preventDefault(); }
  }
  function openModal(opts) {
    // فوکوسِ پیش از مودال فقط وقتی ذخیره می‌شود که مودالِ دیگری باز نباشد (جایگزینیِ مودال نباید فوکوس را گم کند)
    var hadModal = !!qs('activeModal');
    if (!hadModal) modalPrevFocus = document.activeElement;
    closeModal(true);
    var host = qs('modalHost');
    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'activeModal';
    overlay.innerHTML =
      '<div class="modal-box panel-modal-box' + (opts.wide ? ' wide' : '') + '">' +
        '<button type="button" class="modal-close" data-close-modal aria-label="بستن"><svg class="modal-close-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg></button>' +
        (opts.title ? '<h2 id="activeModalTitle">' + opts.title + '</h2>' : '') +
        (opts.subtitle ? '<p class="sub">' + opts.subtitle + '</p>' : '') +
        '<div class="form-msg" id="modalMsg" role="alert"></div>' +
        '<div id="modalBody">' + opts.body + '</div>' +
      '</div>';
    host.appendChild(overlay);
    overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true');
    if (opts.title) overlay.setAttribute('aria-labelledby', 'activeModalTitle'); else overlay.setAttribute('aria-label', 'پنجره');
    if (opts.locked) {
      overlay.setAttribute('data-locked', '1');
      var xbtn = overlay.querySelector('.modal-close'); if (xbtn) xbtn.remove();
    } else {
      // بستن فقط وقتی فشردن «و» رها کردن هر دو روی پس‌زمینه باشد؛ وگرنه کشیدنِ انتخابِ متن از داخل فیلد تا بیرون مودال و داده‌های فرم را می‌پرید
      var downOnOverlay = false;
      overlay.addEventListener('mousedown', function (e) { downOnOverlay = (e.target === overlay); });
      overlay.addEventListener('mouseup', function (e) { if (downOnOverlay && e.target === overlay) closeModal(); downOnOverlay = false; });
      overlay.addEventListener('click', function (e) { if (e.target.closest('[data-close-modal]')) closeModal(); });
    }
    document.addEventListener('keydown', modalTrapTab, true);
    if (opts.onMount) opts.onMount(overlay);
    // فوکوسِ اولیه: فیلدِ دارای data-autofocus / اولین ورودی / خودِ پنجره (اگر onMount خودش فوکوس نداده باشد)
    if (!overlay.contains(document.activeElement)) {
      var t = overlay.querySelector('[data-autofocus]') || overlay.querySelector('#modalBody input:not([type="hidden"]):not([disabled]),#modalBody select,#modalBody textarea');
      var box = overlay.firstElementChild;
      if (!t) { box.setAttribute('tabindex', '-1'); t = box; }
      try { t.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }
  function closeModal(keepFocus) {
    var el = qs('activeModal');
    if (el) el.remove();
    document.removeEventListener('keydown', modalTrapTab, true);
    if (keepFocus === true) return; // جایگزینیِ مودال
    var pf = modalPrevFocus; modalPrevFocus = null;
    if (el && pf && pf.focus && document.contains(pf)) { try { pf.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function modalMsg(text, type) {
    var el = qs('modalMsg');
    if (!el) return;
    el.textContent = text;
    el.className = 'form-msg show ' + (type || 'error');
  }
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var m = qs('activeModal'); if (m && m.getAttribute('data-locked') === '1') return;
    closeModal();
  });

  /* ============================================================
   *  آیکن‌های SVG (فیدر-استایل، ساده و سبک)
   * ============================================================ */
  var ICONS = {
    camera: '<path d="M4 8h3l2-2h6l2 2h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
    menu: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    userTie: '<circle cx="12" cy="7" r="4"/><path d="M4 21c0-4 3.5-7 8-7s8 3 8 7"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    wallet: '<path d="M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z"/><path d="M16 7V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v2"/><circle cx="16" cy="14" r="1.6"/>',
    news: '<path d="M4 4h13a2 2 0 0 1 2 2v13a1 1 0 0 1-1.7.7L15 18H6a2 2 0 0 1-2-2V4Z"/><path d="M8 9h7M8 13h5"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
    scroll: '<path d="M8 3H4v18h4"/><path d="M16 3h4v18h-4"/><path d="M8 3h8v18H8z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><line x1="9" y1="12" x2="15" y2="12"/><line x1="9" y1="16" x2="15" y2="16"/>',
    upload: '<path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-2-2h-3"/><path d="M8 12H5a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h3"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    checkCirc: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="M21 2l-9.6 9.6"/><path d="M15.5 7.5 19 11l3-3"/>',
    power: '<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>',
    search: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    chevron: '<polyline points="15 18 9 12 15 6"/>',
    userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="17" y1="11" x2="23" y2="11"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92Z"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 1 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z"/>',
    box: '<path d="M21 8V21H3V8"/><path d="M1 3h22v5H1z"/><path d="M10 12h4"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    hourglass: '<path d="M5 22h14M5 2h14M5 2v5a7 7 0 0 0 7 7 7 7 0 0 0 7-7V2M5 22v-5a7 7 0 0 1 7-7 7 7 0 0 1 7 7v5"/>',
    tag: '<path d="M20.59 13.41 12 22l-9-9V3h10l9 9-1.41 1.41Z"/><circle cx="7.5" cy="7.5" r="1"/>',
    chat: '<path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5c-1.42 0-2.76-.34-3.94-.94L3 21l1.94-5.56A8.38 8.38 0 0 1 4 11.5 8.5 8.5 0 0 1 21 11.5Z"/>',
    megaphone: '<path d="M3 11v3a1 1 0 0 0 1 1h2l3.5 5.5V4.5L6 10H4a1 1 0 0 0-1 1Z"/><path d="M13 6.5a5 5 0 0 1 0 11"/><path d="M17.5 8a7 7 0 0 1 0 8"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    sprout: '<path d="M7 20h10"/><path d="M10 20c0-4.5-1-6-4-8 3-1 6 .5 6 4"/><path d="M14 20c0-6 2-8 6-10-1 5-2 7-6 8"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="1.8"/><path d="m21 15-5-5-9 9"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3m4 0v4h-4m-3-1v1m0-5v1m7-1v1"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>'
  };
  // نکته‌ی رفع‌باگ: width/height پیش‌فرض به‌عنوان attribute اضافه شد تا اگر جایی
  // در CSS اندازه‌ی svg مشخص نشده بود، آیکون به‌صورت غول‌پیکر (اندازه‌ی پیش‌فرض
  // مرورگر ~300px) رندر نشود؛ هر قانون CSS دیگر همچنان این مقدار را override می‌کند.
  function icon(name, cls) { return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || (window.HANA_EXTRA_ICONS && window.HANA_EXTRA_ICONS[name]) || '') + '</svg>'; }

  /* ============================================================
   *  تنظیمِ منوی کناری بر اساسِ نقش
   * ============================================================ */
  function navConfig(role) {
    if (role === 'Founder' || role === 'Manager') {
      var items = [
        { group: '', items: [{ key: 'dashboard', label: 'داشبورد', icon: 'home', tone: 'honey' }] },
        { group: 'مدیریت آموزشی', items: [
          { key: 'people', label: 'دانش‌آموزان و کادر', icon: 'users', tone: 'sage' },
          { key: 'classes', label: 'کلاس‌ها', icon: 'layers', tone: 'lilac' },
          { key: 'attendance', label: 'حضور و غیاب', icon: 'calendar', tone: 'sky' },
          { key: 'dailyreport', label: 'گزارش‌های روزانه', icon: 'clipboard', tone: 'honey' },
          { key: 'growthreports', label: 'کارنامه‌های رشد', icon: 'sprout', tone: 'sage' },
          { key: 'homefeedback', label: 'بازخورد خانه', icon: 'heart', tone: 'coral' },
          { key: 'pickup', label: 'تحویل امن', icon: 'qr', tone: 'sage' },
          { key: 'incidents', label: 'حادثه و بهداشت', icon: 'alert', tone: 'coral' },
          { key: 'album', label: 'آلبومِ عکس', icon: 'image', tone: 'honey' }
        ] },
        { group: 'آمار و گزارش', items: [
          { key: 'insights', label: 'آمار و تحلیل', icon: 'layers', tone: 'lilac' },
          { key: 'skillmap', label: 'نقشه‌ی مهارت', icon: 'sprout', tone: 'sage' }
        ] },
        { group: 'مالی و قرارداد', items: [
          { key: 'finance', label: 'مدیریت مالی', icon: 'wallet', tone: 'honey' },
          { key: 'contracts', label: 'قراردادها', icon: 'scroll', tone: 'lilac' }
        ] },
        { group: 'ارتباطات', items: [
          { key: 'news', label: 'اخبار و اطلاعیه‌ها', icon: 'news', tone: 'sky' },
          { key: 'sitemedia', label: 'رسانه‌ی صفحه‌ی اول', icon: 'image', tone: 'honey' },
          { key: 'messages', label: 'پیام‌ها', icon: 'chat', tone: 'sage' },
          { key: 'consentforms', label: 'فرم‌های رضایت', icon: 'shield', tone: 'coral' },
          { key: 'enrollments', label: 'درخواست‌های ثبت‌نام', icon: 'inbox', tone: 'lilac' }
        ] }
      ];
      if (role === 'Founder') {
        items.push({ group: 'مؤسس', items: [
          { key: 'logs', label: 'گزارش سیستم', icon: 'scroll', tone: 'sky' }
          // «دیتابیس» عمداً از منو حذف شده و فقط با آدرسِ #/database در دسترس است.
        ] });
      }
      items.push({ group: '', items: [{ key: 'settings', label: 'تنظیمات', icon: 'settings', tone: 'sky' }] });
      return items;
    }
    if (role === 'Teacher') {
      return [
        { group: '', items: [{ key: 'dashboard', label: 'داشبورد', icon: 'home', tone: 'honey' }] },
        { group: 'کلاس من', items: [
          { key: 'myclass', label: 'اطلاعات کلاس', icon: 'users', tone: 'sage' },
          { key: 'attendance', label: 'حضور و غیاب', icon: 'calendar', tone: 'sky' },
          { key: 'dailyreport', label: 'گزارش روزانه', icon: 'clipboard', tone: 'honey' },
          { key: 'growth', label: 'رشد و مهارت', icon: 'sprout', tone: 'sage' },
          { key: 'skillmap', label: 'نقشه‌ی مهارت', icon: 'sprout', tone: 'sage', sub: 'پیش‌نیازها و ارائه‌ی بعدی' },
          { key: 'growthreports', label: 'کارنامه و بازخورد خانه', icon: 'scroll', tone: 'lilac', sub: 'کارنامه‌هایِ رسمی، PDF و گزارشِ اولیا' },
          { key: 'pickup', label: 'تحویل امن', icon: 'qr', tone: 'sage' },
          { key: 'incidents', label: 'حادثه و بهداشت', icon: 'alert', tone: 'coral' }
        ] },
        { group: 'ارتباطات', items: [
          { key: 'album', label: 'آلبومِ عکس', icon: 'image', tone: 'honey' },
          { key: 'messages', label: 'پیام‌ها', icon: 'chat', tone: 'sage' },
          { key: 'consentforms', label: 'فرم‌های رضایت', icon: 'shield', tone: 'coral' }
        ] },
        { group: 'مالی', items: [
          { key: 'mypayslip', label: 'فیش‌های حقوقی من', icon: 'wallet', tone: 'honey' }
        ] },
        { group: '', items: [{ key: 'settings', label: 'تنظیمات', icon: 'settings', tone: 'sky' }] }
      ];
    }
    // Parent (و سایر)
    return [
      { group: '', items: [{ key: 'dashboard', label: 'داشبورد', icon: 'home', tone: 'honey' }] },
      { group: 'فرزند من', items: [
        { key: 'dailyreport', label: 'گزارش روزانه', icon: 'clipboard', tone: 'honey' },
        { key: 'growth', label: 'رشد و مهارت', icon: 'sprout', tone: 'sage' },
        { key: 'skillmap', label: 'نقشه‌ی مهارت', icon: 'sprout', tone: 'sage' },
        { key: 'growthreports', label: 'کارنامه‌های رشد', icon: 'scroll', tone: 'lilac' },
        { key: 'homefeedback', label: 'بازخورد خانه', icon: 'heart', tone: 'coral' },
        { key: 'pickup', label: 'تحویل امن', icon: 'qr', tone: 'sage' },
        { key: 'incidents', label: 'حادثه و بهداشت', icon: 'alert', tone: 'coral' }
      ] },
      { group: 'مالی و قرارداد', items: [
        { key: 'myfinance', label: 'شهریه و پرداخت', icon: 'wallet', tone: 'honey' },
        { key: 'contracts', label: 'قرارداد من', icon: 'scroll', tone: 'lilac' }
      ] },
      { group: 'ارتباطات', items: [
        { key: 'album', label: 'آلبومِ عکس', icon: 'image', tone: 'sky' },
        { key: 'messages', label: 'پیام‌ها', icon: 'chat', tone: 'sage' },
        { key: 'consentforms', label: 'فرم‌های رضایت', icon: 'shield', tone: 'coral' }
      ] },
      { group: '', items: [{ key: 'settings', label: 'تنظیمات', icon: 'settings', tone: 'sky' }] }
    ];
  }

  var ROLE_LABEL = { Founder: 'مؤسس', Manager: 'مدیر', Teacher: 'معلم', Parent: 'ولی دانش‌آموز' };
  var PAGE_META = {
    dashboard: ['داشبورد', 'نمای کلی مجموعه'],
    people: ['دانش‌آموزان و کادر', 'دانش‌آموزان، معلمان و مدیران در یک‌جا'],
    students: ['دانش‌آموزان و کادر', 'دانش‌آموزان، معلمان و مدیران در یک‌جا'],
    teachers: ['معلمان', 'حساب‌ها و کلاسِ هر معلم'],
    classes: ['کلاس‌ها', 'ظرفیت، معلم و دانش‌آموزان'],
    finance: ['مدیریت مالی', 'شهریه، سررسیدها، حقوق، هزینه‌ها و درآمدها'],
    contracts: ['قراردادها', 'وضعیتِ امضا و صدورِ PDF'],
    myfinance: ['شهریه و پرداخت', 'مانده، اقساط و پرداخت آنلاین'],
    news: ['اخبار و اطلاعیه‌ها', 'محتوای سایت و اطلاع‌رسانی'],
    sitemedia: ['رسانه‌ی صفحه‌ی اول', 'عکسِ هیرو و انتخابِ محتوای مجاز برای نمایشِ عمومی'],
    enrollments: ['درخواست‌های ثبت‌نام', 'درخواست‌های عمومی سایت'],
    consentforms: ['فرم‌های رضایت', 'رضایت‌نامه‌های دیجیتال'],
    managers: ['حساب‌های مدیر', 'مدیریت دسترسیِ مدیران'],
    logs: ['گزارش سیستم', 'رخدادهای اخیر پنل'],
    database: ['مدیریت دیتابیس', 'کنترل مستقیمِ داده‌ها — فقط مؤسس'],
    settings: ['تنظیمات', 'حساب، ظاهر، اعلان‌ها و پیکربندیِ سامانه'],
    myclass: ['کلاس من', 'دانش‌آموزان کلاس شما'],
    attendance: ['حضور و غیاب', 'ثبت حضورِ روزانه'],
    dailyreport: ['گزارش روزانه', 'خلق‌وخو، تغذیه، فعالیت و یادداشتِ مهارتی'],
    messages: ['پیام‌ها', 'گفتگو و اطلاعیه‌ها'],
    growth: ['رشد و مهارت', 'پورتفولیوی مونته‌سوری'],
    skillmap: ['نقشه‌ی مهارت', 'مسیر رشد بر پایه‌ی پیش‌نیازها'],
    growthreports: ['کارنامه‌های رشد', 'گزارش‌های رسمیِ دوره‌ای'],
    homefeedback: ['بازخورد خانه', 'گزارشِ روزِ کودک در خانه'],
    pickup: ['تحویل امن', 'بلیتِ QR و تحویلِ مطمئنِ کودک'],
    incidents: ['حادثه و بهداشت', 'گزارشِ لحظه‌ایِ سلامت و حوادث'],
    album: ['آلبومِ عکس', 'خاطرات تصویریِ کلاس'],
    mypayslip: ['فیش‌های حقوقی من', 'تاریخچه و دانلودِ فیشِ حقوقی']
  };


  /* ---------- سایدبارِ جدید (hn-) ---------- */
  var NAV_LS_KEY = 'hn_groups_v1';
  function loadGroupState() { try { return JSON.parse(localStorage.getItem(NAV_LS_KEY) || '{}'); } catch (e) { return {}; } }
  function saveGroupState(st) { try { localStorage.setItem(NAV_LS_KEY, JSON.stringify(st)); } catch (e) { /* */ } }
  var NAV_BADGES = {};

  function renderSidebar() {
    var role = STATE.session.role;
    var groups = navConfig(role).map(function (g) {
      return { group: g.group, items: g.items.filter(function (it) { return !!ROUTES[it.key] && !(STATE.actAsTeacher && it.key === 'mypayslip'); }) };
    }).filter(function (g) { return g.items.length; });
    var gstate = loadGroupState();
    var html = '';
    groups.forEach(function (g, gi) {
      var gid = (g.group || 'g' + gi);
      var open = gstate[gid] !== false;
      html += '<section class="hn-group' + (open ? ' open' : '') + '" data-gid="' + escapeHtml(gid) + '"' + (g.group ? ' data-title="' + escapeHtml(g.group) + '"' : '') + '>';
      if (g.group) {
        html += '<button type="button" class="hn-group-head" aria-expanded="' + open + '"><i class="hn-gdot"></i><span>' + escapeHtml(g.group) + '</span>' +
          '<span class="hn-gcount">' + g.items.length + '</span>' +
          '<svg class="hn-gchev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg></button>';
      }
      html += '<div class="hn-items"><div>';
      g.items.forEach(function (it) {
        var meta = PAGE_META[it.key] || ['', ''];
        html += '<button type="button" class="hn-link" data-nav="' + it.key + '" data-tone="' + (it.tone || 'sage') + '" data-q="' + escapeHtml((it.label + ' ' + (it.sub || meta[1]) + (it.key === 'growthreports' && it.sub ? ' بازخورد خانه کارنامه' : '')).toLowerCase()) + '" title="' + escapeHtml(it.sub || meta[1]) + '">' +
          '<span class="hn-ico">' + icon(it.icon) + '</span>' +
          '<span class="hn-txt"><b>' + escapeHtml(it.label) + '</b><small>' + escapeHtml(it.sub || meta[1]) + '</small></span>' +
          '<span class="hn-badge" data-badge="' + it.key + '" hidden></span></button>';
      });
      html += '</div></div></section>';
    });
    html += '<div class="hn-empty">بخشی با این نام پیدا نشد.<br>عبارتِ دیگری را امتحان کنید.</div>';
    var nav = qs('sidebarNav');
    nav.innerHTML = html;

    qs('sbUserName').textContent = STATE.session.fullName || '—';
    qs('sbUserRole').textContent = STATE.actAsTeacher ? (ROLE_LABEL[STATE.realRole] || '') + ' · در نقشِ معلم' : (ROLE_LABEL[role] || role);
    qs('sbBrandSub').textContent = role === 'Parent' ? 'پنل اولیا' : (role === 'Teacher' ? 'پنل معلم' : 'پنل مدیریت');
    renderRoleSwitch();
    var av = qs('sbUserAvatar');
    if (STATE.session.imageUrl) av.innerHTML = '<img src="' + escapeHtml(STATE.session.imageUrl) + '" alt="">';
    else av.textContent = initials(STATE.session.fullName);

    Array.prototype.forEach.call(nav.querySelectorAll('.hn-link'), function (btn) {
      btn.addEventListener('click', function () {
        location.hash = '#/' + btn.getAttribute('data-nav');
        closeSidebarMobile();
      });
    });
    Array.prototype.forEach.call(nav.querySelectorAll('.hn-group-head'), function (h) {
      h.addEventListener('click', function () {
        var grp = h.parentNode; var isOpen = grp.classList.toggle('open');
        h.setAttribute('aria-expanded', String(isOpen));
        var st = loadGroupState(); st[grp.getAttribute('data-gid')] = isOpen; saveGroupState(st);
      });
    });
    wireNavSearch();
    applyNavBadges();
  }

  function wireNavSearch() {
    var input = qs('navSearch'); var nav = qs('sidebarNav');
    if (!input || input.__wired) return; input.__wired = true;
    function run() {
      var q = input.value.trim().toLowerCase(); var any = false;
      nav.classList.toggle('hn-searching', !!q);
      Array.prototype.forEach.call(nav.querySelectorAll('.hn-link'), function (l) {
        var hit = !q || l.getAttribute('data-q').indexOf(q) !== -1;
        l.classList.toggle('hn-hide', !hit); if (hit) any = true;
      });
      Array.prototype.forEach.call(nav.querySelectorAll('.hn-group'), function (g) {
        g.classList.toggle('hn-hide', !g.querySelector('.hn-link:not(.hn-hide)'));
      });
      nav.classList.toggle('hn-noresult', !any);
    }
    input.addEventListener('input', run);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { input.value = ''; run(); input.blur(); }
      if (e.key === 'Enter') { var first = nav.querySelector('.hn-link:not(.hn-hide)'); if (first) first.click(); input.value = ''; run(); input.blur(); }
    });
    document.addEventListener('keydown', function (e) {
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(tag) && !(document.activeElement && document.activeElement.isContentEditable)) {
        e.preventDefault(); if (window.innerWidth <= 980) openSidebarMobile(); input.focus();
      }
    });
  }

  /* ---------- مرکزِ اعلان (زنگِ نوار بالا) ----------
   * هر چیزی که منتظرِ اقدامِ کاربر است در یک پنجره‌ی کوچک جمع می‌شود؛ برای مؤسس/مدیر «درخواست‌های پرداخت» هم هست. */
  var NOTIF_DATA = { pay: [] };
  var NOTIF_DEFS = [
    ['finance', 'wallet', 'درخواستِ پرداخت در انتظارِ تأیید', 'finance', 'pay'],
    ['enrollments', 'inbox', 'درخواستِ ثبت‌نامِ جدید', 'enrollments'],
    ['messages', 'chat', 'پیامِ خوانده‌نشده', 'messages'],
    ['growthreports', 'sprout', 'کارنامه‌ی در انتظارِ تأیید', 'growthreports'],
    ['album', 'image', 'عکسِ در انتظارِ تأیید', 'album'],
    ['consentforms', 'shield', 'رضایت‌نامه‌ی نیازمندِ اقدام', 'consentforms'],
    ['incidents', 'alert', 'حادثه‌ی بازِ بدونِ تأیید', 'incidents']
  ];
  function notifItems() {
    var out = [];
    NOTIF_DEFS.forEach(function (d) {
      var n = NAV_BADGES[d[0]] || 0; if (n <= 0) return;
      var sub = '';
      if (d[4] === 'pay') sub = (NOTIF_DATA.pay || []).slice(0, 3).map(function (r) { return escapeHtml(r.studentName) + ' — ' + moneyNum(r.amount); }).join('، ') + ((NOTIF_DATA.pay || []).length > 3 ? ' …' : '');
      out.push({ icon: d[1], title: fa(n) + ' ' + d[2], sub: sub, nav: d[3], key: d[0] });
    });
    return out;
  }
  function renderNotifPop() {
    var pop = qs('notifPop'); if (!pop) return;
    var items = notifItems();
    pop.innerHTML = '<div class="np-head"><b>اعلان‌ها</b><small>' + (items.length ? 'منتظرِ اقدامِ شما' : 'همه‌چیز مرتب است') + '</small></div>' +
      (items.length ? '<div class="np-list">' + items.map(function (it) {
        return '<button type="button" class="np-item' + (it.key === 'finance' ? ' is-pay' : '') + '" data-np="' + it.nav + '"><span class="np-ic">' + icon(it.icon) + '</span><span class="np-t"><b>' + it.title + '</b>' + (it.sub ? '<small>' + it.sub + '</small>' : '') + '</span></button>';
      }).join('') + '</div>' : '<div class="np-empty">' + icon('check') + '<span>اعلانِ تازه‌ای ندارید.</span></div>');
  }
  function closeNotifPop() { var p = qs('notifPop'); if (p) p.remove(); var b = qs('topbarBell'); if (b) b.setAttribute('aria-expanded', 'false'); }
  function toggleNotifPop() {
    if (qs('notifPop')) return closeNotifPop();
    var bell = qs('topbarBell'), pop = document.createElement('div');
    pop.id = 'notifPop'; pop.className = 'np-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'اعلان‌ها');
    document.body.appendChild(pop); renderNotifPop();
    bell.setAttribute('aria-expanded', 'true');
    var r = bell.getBoundingClientRect(), w = Math.min(360, window.innerWidth - 24);
    pop.style.width = w + 'px'; pop.style.top = Math.round(r.bottom + 10) + 'px';
    pop.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, Math.round(r.left))) + 'px';
    pop.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-np]'); if (b) { closeNotifPop(); location.hash = '#/' + b.getAttribute('data-np'); } });
    setTimeout(function () {
      function off(e) { if (!qs('notifPop')) return document.removeEventListener('pointerdown', off, true); if (!pop.contains(e.target) && !bell.contains(e.target)) { closeNotifPop(); document.removeEventListener('pointerdown', off, true); } }
      document.addEventListener('pointerdown', off, true);
    }, 0);
    refreshNavBadges(); // داده‌ی تازه بگیر؛ پنجره خودش دوباره رسم می‌شود
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && qs('notifPop')) closeNotifPop(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && STATE.session && STATE.session.role) refreshNavBadges(); });

  /** نشانِ عددیِ کنارِ آیتم‌ها (پیام‌های خوانده‌نشده، درخواست‌های در انتظار …) */
  function setNavBadge(key, n) { NAV_BADGES[key] = n > 0 ? n : 0; applyNavBadges(); }
  function applyNavBadges() {
    Array.prototype.forEach.call(document.querySelectorAll('.hn-badge[data-badge]'), function (el) {
      var n = NAV_BADGES[el.getAttribute('data-badge')] || 0;
      el.hidden = !n; el.textContent = n > 99 ? '۹۹+' : fa(n);
    });
    var bellDot = qs('topbarBellDot'); if (bellDot) bellDot.hidden = !(notifItems().length > 0);
    if (qs('notifPop')) renderNotifPop();
    var moreDot = qs('hpTabMoreDot');
    if (moreDot) {
      var hidden = 0; Object.keys(NAV_BADGES).forEach(function (k) {
        if (!document.querySelector('#hpTabbar [data-nav="' + k + '"]')) hidden += NAV_BADGES[k] || 0;
      });
      moreDot.hidden = !hidden;
    }
  }
  function refreshNavBadges() {
    var role = STATE.session && STATE.session.role; if (!role) return;
    api('messages', 'getUnreadMessageCount', {}).then(function (r) { if (r && r.success) setNavBadge('messages', Number(r.count || r.unread || 0)); }).catch(function () {});
    if (role === 'Manager' || role === 'Founder') {
      api('payments', 'getPaymentRequestsForReview', {}).then(function (r) { if (r && r.success) { NOTIF_DATA.pay = r.pending || []; setNavBadge('finance', NOTIF_DATA.pay.length); } }).catch(function () {});
      api('growthReport', 'getGrowthReportsForReview', {}).then(function (r) { if (r && r.success) setNavBadge('growthreports', (r.pending || []).length); }).catch(function () {});
      api('album', 'getAlbumPendingCount', {}).then(function (r) { if (r && r.success) setNavBadge('album', Number(r.count || 0)); }).catch(function () {});
      api('enrollment', 'getEnrollmentsList', {}).then(function (r) {
        if (r && r.success) setNavBadge('enrollments', (r.enrollments || r.list || []).filter(function (x) { return x.status === 'Pending' || x.status === 'New'; }).length);
      }).catch(function () {});
    }
    api('consentForms', 'getConsentBadge', {}).then(function (r) { if (r && r.success) setNavBadge('consentforms', Number(r.count || 0)); }).catch(function () {});
  }

  // کلیدهای قدیمی که اکنون بخشی از یک بخشِ یکپارچه‌اند، در منو همان بخش را روشن می‌کنند
  var NAV_ALIAS = { students: 'people', teachers: 'people', managers: 'people' };
  function setActiveNav(key) {
    var metaKey = key;
    key = NAV_ALIAS[key] || key;
    // معلم: «کارنامه‌هایِ رشد» و «بازخوردِ خانه» یک بخشِ یکپارچه‌اند و فقط یک گزینه در منو دارند
    var isTeacherHub = !!(STATE.session && STATE.session.role === 'Teacher' && (key === 'growthreports' || key === 'homefeedback'));
    if (isTeacherHub) key = 'growthreports';
    Array.prototype.forEach.call(document.querySelectorAll('.hn-link'), function (btn) {
      var on = btn.getAttribute('data-nav') === key;
      btn.classList.toggle('active', on);
      if (on) { btn.setAttribute('aria-current', 'page'); var g = btn.closest('.hn-group'); if (g && !g.classList.contains('open')) g.classList.add('open'); }
      else btn.removeAttribute('aria-current');
    });
    var meta = isTeacherHub ? ['کارنامه و بازخورد خانه', 'کارنامه‌هایِ رسمیِ رشد و گزارشِ اولیا از خانه'] : (PAGE_META[key] || PAGE_META[metaKey] || [key, '']);
    qs('pageTitle').textContent = meta[0];
    qs('pageSubtitle').textContent = meta[1];
    setActiveTabbar(key);
    var act = document.querySelector('.hn-link.active');
    if (act && act.scrollIntoView && window.innerWidth > 980) { try { act.scrollIntoView({ block: 'nearest' }); } catch (e) { /* */ } }
  }

  /* ============================================================
   *  تب‌بارِ شناورِ پایینِ صفحه (فقط موبایل) با کپسولِ متحرک
   * ============================================================ */
  var TABBAR_CONFIG = {
    Founder:  [['dashboard', 'home', 'خانه'], ['people', 'users', 'اشخاص'], ['finance', 'wallet', 'مالی'], ['messages', 'chat', 'پیام‌ها']],
    Manager:  [['dashboard', 'home', 'خانه'], ['people', 'users', 'اشخاص'], ['finance', 'wallet', 'مالی'], ['messages', 'chat', 'پیام‌ها']],
    Teacher:  [['dashboard', 'home', 'خانه'], ['myclass', 'users', 'کلاسم'], ['dailyreport', 'clipboard', 'گزارش'], ['growth', 'sprout', 'رشد']],
    Parent:   [['dashboard', 'home', 'خانه'], ['dailyreport', 'clipboard', 'گزارش'], ['myfinance', 'wallet', 'مالی'], ['messages', 'chat', 'پیام‌ها']]
  };
  function renderTabbar() {
    var role = STATE.session.role;
    var items = (TABBAR_CONFIG[role] || TABBAR_CONFIG.Parent).filter(function (it) { return !!ROUTES[it[0]]; });
    var html = '<i class="hn-tab-blob" id="hnBlob"></i>' + items.map(function (it) {
      return '<button type="button" class="hn-tab" data-nav="' + it[0] + '">' + icon(it[1]) + '<span>' + escapeHtml(it[2]) + '</span></button>';
    }).join('');
    html += '<button type="button" class="hn-tab" id="hpTabMore" aria-label="منوی کامل">' + icon('menu') + '<span>بیشتر</span><i class="hn-tab-dot" id="hpTabMoreDot" hidden></i></button>';
    var bar = qs('hpTabbar');
    bar.innerHTML = html;
    Array.prototype.forEach.call(bar.querySelectorAll('[data-nav]'), function (btn) {
      btn.addEventListener('click', function () { location.hash = '#/' + btn.getAttribute('data-nav'); });
    });
    qs('hpTabMore').addEventListener('click', openSidebarMobile);
    window.addEventListener('resize', function () { setActiveTabbar(currentKey()); });
  }
  function currentKey() { return ((location.hash || '#/dashboard').replace('#/', '') || 'dashboard').split('/')[0]; }
  function setActiveTabbar(key) {
    var bar = qs('hpTabbar'); if (!bar) return;
    var blob = qs('hnBlob'); var target = null;
    Array.prototype.forEach.call(bar.querySelectorAll('.hn-tab[data-nav]'), function (btn) {
      var on = btn.getAttribute('data-nav') === key; btn.classList.toggle('active', on); if (on) target = btn;
    });
    if (!blob) return;
    if (!target) { blob.classList.remove('on'); return; }
    var barRect = bar.getBoundingClientRect(); var r = target.getBoundingClientRect();
    if (!barRect.width) return;
    blob.style.width = r.width + 'px';
    // RTL: فاصله از لبه‌ی راستِ نوار
    blob.style.insetInlineStart = (barRect.right - r.right) + 'px';
    blob.classList.add('on');
  }

  /* ============================================================
   *  دراورِ موبایل (+ کشیدن برای بستن)
   * ============================================================ */
  /** در موبایل سایدبارِ بسته فقط با transform بیرون رفته بود؛ Tab هنوز روی لینک‌های نامرئی می‌رفت.
   *  با inert از ترتیبِ Tab و screen reader کنار می‌رود. */
  function syncDrawerState() {
    var sb = qs('sidebar'); if (!sb) return;
    var mobile = window.innerWidth <= 980;
    var open = sb.classList.contains('open');
    sb.inert = mobile && !open;
    var burger = qs('topbarBurger'); if (burger) burger.setAttribute('aria-expanded', String(mobile && open));
  }
  var drawerPrevFocus = null;
  function openSidebarMobile() {
    drawerPrevFocus = document.activeElement;
    qs('sidebar').classList.add('open'); qs('sidebarScrim').classList.add('show');
    document.body.style.overflow = 'hidden';
    syncDrawerState();
    var c = qs('sidebarCloseBtn'); var ns = qs('navSearch');
    // اگر با میان‌بر «/» باز شده، فوکوس را خودِ فراخوان به جستجو می‌دهد
    if (c && document.activeElement !== ns) { try { c.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function closeSidebarMobile() {
    var wasOpen = qs('sidebar').classList.contains('open');
    qs('sidebar').classList.remove('open'); qs('sidebarScrim').classList.remove('show');
    qs('sidebar').style.transform = ''; document.body.style.overflow = '';
    syncDrawerState();
    if (wasOpen && window.innerWidth <= 980 && drawerPrevFocus && document.contains(drawerPrevFocus)) { try { drawerPrevFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    drawerPrevFocus = null;
  }
  function wireDrawerSwipe() {
    var sb = qs('sidebar'); var startX = null; var dx = 0;
    sb.addEventListener('touchstart', function (e) { if (window.innerWidth > 980 || !sb.classList.contains('open')) return; startX = e.touches[0].clientX; dx = 0; }, { passive: true });
    sb.addEventListener('touchmove', function (e) {
      if (startX === null) return; dx = e.touches[0].clientX - startX;
      if (dx > 8) { sb.classList.add('dragging'); sb.style.transform = 'translateX(' + dx + 'px)'; }
    }, { passive: true });
    sb.addEventListener('touchend', function () {
      if (startX === null) return; sb.classList.remove('dragging'); sb.style.transform = '';
      if (dx > 90) closeSidebarMobile(); startX = null; dx = 0;
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sb.classList.contains('open')) closeSidebarMobile(); });
  }

  /* ============================================================
   *  راه‌اندازی اولیه
   * ============================================================ */
  var navTimer = null;

  /* ============================================================
   *  تغییرِ نقش (مؤسس/مدیر ⇄ معلم)
   *  فقط نمایش/ثبت را عوض می‌کند؛ سرور نقشِ واقعی را از DB می‌خواند و هدرِ X-Hana-Act-As را فقط برایِ مؤسس/مدیر می‌پذیرد.
   * ============================================================ */
  var ACT_KEY = 'hana_act_as', ACT_CLS_KEY = 'hana_act_class';
  function canActAsTeacher() { var r = STATE.realRole || (STATE.session && STATE.session.role); return r === 'Founder' || r === 'Manager'; }
  function applyActAsFromStorage() {
    var role = STATE.session && STATE.session.role;
    STATE.realRole = role || '';
    if (role !== 'Founder' && role !== 'Manager') return;
    var on = false, cls = 'ALL';
    try { on = sessionStorage.getItem(ACT_KEY) === 'Teacher'; cls = sessionStorage.getItem(ACT_CLS_KEY) || 'ALL'; } catch (e) { /* ignore */ }
    if (!on) return;
    STATE.actAsTeacher = true; STATE.actClass = cls;
    STATE.session.role = 'Teacher';          // فقط برایِ رندرِ رابط؛ سرور role واقعی را نگه می‌دارد
    document.body.setAttribute('data-act-as', 'teacher');
  }
  function setActAs(on, cls) {
    try {
      if (on) { sessionStorage.setItem(ACT_KEY, 'Teacher'); sessionStorage.setItem(ACT_CLS_KEY, cls || 'ALL'); }
      else { sessionStorage.removeItem(ACT_KEY); sessionStorage.removeItem(ACT_CLS_KEY); }
    } catch (e) { /* ignore */ }
    location.hash = '#/dashboard';
    location.reload();                       // پاک‌سازیِ کاملِ کش‌ها و نمای‌ها؛ ساده‌ترین و امن‌ترین راه
  }
  function renderRoleSwitch() {
    var foot = document.querySelector('#sidebar .hn-foot') || document.querySelector('.hn-foot');
    if (!foot || !canActAsTeacher()) return;
    var box = qs('hnRoleSwitch');
    if (!box) { box = document.createElement('div'); box.id = 'hnRoleSwitch'; box.className = 'hn-roleswitch'; foot.parentNode.insertBefore(box, foot); }
    var realLabel = ROLE_LABEL[STATE.realRole] || STATE.realRole;
    if (!STATE.actAsTeacher) {
      box.innerHTML = '<button type="button" class="hn-rs-btn" id="hnRsToTeacher">' + icon('users') + '<span><b>تغییر نقش به معلم</b><small>ثبتِ حضور، گزارش و رشدِ همه‌ی کلاس‌ها</small></span></button>';
      qs('hnRsToTeacher').addEventListener('click', function () { setActAs(true, 'ALL'); });
      return;
    }
    var opts = '<option value="ALL"' + (STATE.actClass === 'ALL' ? ' selected' : '') + '>همه‌ی کلاس‌ها</option>' +
      (STATE.classes || []).map(function (c) { return '<option value="' + escapeHtml(c.id) + '"' + (String(c.id) === String(STATE.actClass) ? ' selected' : '') + '>' + escapeHtml(c.name) + '</option>'; }).join('');
    box.innerHTML = '<div class="hn-rs-on"><span class="hn-rs-tag">در نقشِ معلم</span>' +
      '<label class="hn-rs-cls"><span>کلاس</span><select id="hnRsClass" aria-label="انتخابِ کلاس">' + opts + '</select></label>' +
      '<button type="button" class="hn-rs-back" id="hnRsBack">' + icon('home') + 'بازگشت به نقشِ ' + escapeHtml(realLabel) + '</button></div>';
    qs('hnRsClass').addEventListener('change', function () {
      try { sessionStorage.setItem(ACT_CLS_KEY, this.value || 'ALL'); } catch (e) { /* ignore */ }
      location.reload();
    });
    qs('hnRsBack').addEventListener('click', function () { setActAs(false); });
  }

  function clearLocalAuth() { try { localStorage.removeItem('token'); localStorage.removeItem('hana_in'); sessionStorage.removeItem(ACT_KEY); sessionStorage.removeItem(ACT_CLS_KEY); } catch (e) { /* ignore */ } STATE.token = ''; }
  function boot() {
    if (!STATE.token) return goToLanding();
    fetch('/api/auth/session', { headers: (STATE.token && STATE.token !== 'cookie') ? { Authorization: 'Bearer ' + STATE.token } : {}, credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (session) {
        if (!session || !session.valid) { clearLocalAuth(); return goToLanding(); }
        // مهاجرت: سرور کوکیِ HttpOnly را در همین پاسخ داد؛ توکنِ قابل‌خواندن برای JS را پاک کن
        if (STATE.token !== 'cookie') { try { localStorage.removeItem('token'); localStorage.setItem('hana_in', '1'); } catch (e) { /* ignore */ } STATE.token = 'cookie'; }
        STATE.session = session;
        applyActAsFromStorage();
        // رمزِ اولیه همان کدِ ملی است؛ اگر مدیر/مؤسس این حساب را تازه ساخته یا بازنشانی
        // کرده، سرور MustChangePassword=true می‌فرستد — کاربر را مستقیم به تنظیمات می‌بریم.
        if (session.mustChangePassword) { return showForcedPasswordChange(); } // سرور تا تغییرِ رمز بقیه‌ی API را می‌بندد
        qs('bootScreen').classList.add('hidden');
        qs('panelRoot').classList.remove('hidden');
        renderSidebar();
        renderTabbar();
        wireChrome();
        loadBootstrapForRole().then(function () { route(); refreshNavBadges(); if (!navTimer) navTimer = setInterval(function () { if (!document.hidden) refreshNavBadges(); }, 60000); });
      })
      .catch(function () { goToLanding(); });
  }
  function goToLanding() { window.location.href = '/'; }
  var expiredShown = false;
  function sessionExpired() {
    if (expiredShown) return; expiredShown = true;
    clearLocalAuth();
    toast('نشستِ شما پایان یافته است؛ دوباره وارد شوید.', 'error');
    setTimeout(goToLanding, 1200);
  }

  /** تغییرِ رمزِ اجباری: تا انجامِ آن سرور هیچ API دیگری را باز نمی‌کند، پس پنل نباید بدونِ آن بارگذاری شود. */
  var forcedShown = false;
  function showForcedPasswordChange() {
    if (forcedShown) return; forcedShown = true;
    qs('bootScreen').classList.add('hidden');
    qs('panelRoot').classList.remove('hidden');
    openModal({
      locked: true,
      title: 'تغییرِ رمز عبور الزامی است',
      subtitle: 'رمزِ فعلیِ شما موقتی است. برای ادامه یک رمزِ جدید (حداقل ۸ کاراکتر) انتخاب کنید.',
      body:
        '<form id="forcedPwForm" autocomplete="off">' +
          '<div class="field"><label for="fp_old">رمز فعلی (موقت)</label><input type="password" id="fp_old" autocomplete="current-password" required></div>' +
          '<div class="field"><label for="fp_new">رمز جدید</label><input type="password" id="fp_new" autocomplete="new-password" minlength="8" maxlength="128" required></div>' +
          '<div class="field"><label for="fp_new2">تکرارِ رمز جدید</label><input type="password" id="fp_new2" autocomplete="new-password" minlength="8" maxlength="128" required></div>' +
          '<div class="modal-actions" style="display:grid;gap:8px"><button type="submit" class="btn btn-primary" style="width:100%" id="fp_go">ثبتِ رمز و ادامه</button>' +
            '<button type="button" class="btn btn-ghost" style="width:100%" id="fp_keep">ادامه با همین رمز</button></div>' +
            '<p style="margin:10px 0 0;font-size:12px;color:var(--p-ink-2,#5b6b63);line-height:1.9;text-align:center">برای «ادامه با همین رمز» فقط رمزِ فعلی را وارد کنید. پیشنهاد می‌شود بعداً از «تنظیمات» رمز را عوض کنید.</p>' +
        '</form>',
      onMount: function () {
        qs('fp_keep').addEventListener('click', function () {
          var o = qs('fp_old').value;
          if (!o) { qs('fp_old').focus(); return modalMsg('برای ادامه، رمزِ فعلی را وارد کنید.'); }
          var kb = qs('fp_keep'); kb.disabled = true;
          api('auth', 'keep-password', { password: o }).then(function (res) {
            if (!res.success) { kb.disabled = false; return modalMsg(res.message || 'انجام نشد.'); }
            location.reload();
          }).catch(function (err) { kb.disabled = false; modalMsg(err.message); });
        });
        qs('forcedPwForm').addEventListener('submit', function (e) {
          e.preventDefault();
          var o = qs('fp_old').value, n = qs('fp_new').value, n2 = qs('fp_new2').value;
          if (n.length < 8) return modalMsg('رمز جدید باید حداقل ۸ کاراکتر باشد.');
          if (n !== n2) return modalMsg('تکرارِ رمز با رمز جدید یکی نیست.');
          if (n === o) return modalMsg('رمز جدید باید با رمز فعلی فرق داشته باشد.');
          var btn = qs('fp_go'); btn.disabled = true;
          api('auth', 'change-password', { oldPassword: o, newPassword: n }).then(function (res) {
            if (!res.success) { btn.disabled = false; return modalMsg(res.message || 'تغییر رمز انجام نشد.'); }
            location.reload();
          }).catch(function (err) { btn.disabled = false; modalMsg(err.message); });
        });
      }
    });
  }

  function wireChrome() {
    qs('logoutBtn').addEventListener('click', doLogout);
    qs('topbarBurger').addEventListener('click', openSidebarMobile);
    qs('sidebarCloseBtn').addEventListener('click', closeSidebarMobile);
    qs('sbProfile').addEventListener('click', function () { location.hash = '#/settings'; closeSidebarMobile(); });
    wireTopbar();
    syncDrawerState(); window.addEventListener('resize', syncDrawerState);
    wireDrawerSwipe();
    qs('sidebarScrim').addEventListener('click', closeSidebarMobile);
    window.addEventListener('hashchange', route);
    document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-print-btn]')) window.print(); }); // (CSP: بدونِ onclick)
  }
  /** جستجو و زنگِ نوار بالا (قبلاً ورودیِ جستجو disabled و زنگ بدونِ هیچ رفتاری بود) */
  function wireTopbar() {
    var bell = qs('topbarBell');
    if (bell) { bell.setAttribute('aria-haspopup', 'dialog'); bell.setAttribute('aria-expanded', 'false'); bell.addEventListener('click', toggleNotifPop); }
    var gs = qs('globalSearchInput'), ns = qs('navSearch'), nav = qs('sidebarNav');
    if (!gs || !ns || !nav) return;
    function sync() { ns.value = gs.value; ns.dispatchEvent(new Event('input', { bubbles: true })); }
    gs.addEventListener('input', sync);
    gs.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { gs.value = ''; sync(); gs.blur(); }
      if (e.key === 'Enter') {
        e.preventDefault();
        var first = nav.querySelector('.hn-link:not(.hn-hide)'); if (first) first.click();
        gs.value = ''; sync(); gs.blur();
      }
    });
  }
  function doLogout() {
    api('auth', 'logout', {}).catch(function () {}).then(function () {
      clearLocalAuth();
      window.location.href = '/';
    });
  }

  function loadBootstrapForRole() {
    var role = STATE.session.role;
    if (role === 'Founder' || role === 'Manager') {
      return api('manager', 'getManagerBootstrapData', {}).then(function (res) {
        if (!res.success) { toast(res.message || 'خطا در بارگذاری اطلاعات', 'error'); return; }
        STATE.classes = res.classes || [];
        STATE.students = res.students || [];
        STATE.teachers = res.teachers || [];
        STATE.news = res.news || [];
        STATE.managers = res.managers || [];
        STATE.stats = res.stats || null;
        STATE.bootstrapped = true;
      });
    }
    if (role === 'Teacher') {
      return api('teacher', 'getMyClassInfo', {}).then(function (res) {
        if (res.success) { STATE.myClass = res; if (res.classes) { STATE.classes = res.classes; renderRoleSwitch(); } }
        STATE.bootstrapped = true;
      });
    }
    STATE.bootstrapped = true;
    return Promise.resolve();
  }

  function refreshBootstrap() { return loadBootstrapForRole(); }

  /* ============================================================
   *  روتر
   * ============================================================ */
  var ROUTES = {}; // در فایل‌های بعدی پر می‌شود: ROUTES.dashboard = function(){...}

  function route() {
    var rawKey = (location.hash || '#/dashboard').replace('#/', '') || 'dashboard';
    var parts = rawKey.split('/');
    var key = parts[0];
    STATE.routeParams = parts.slice(1).map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } });
    if (!ROUTES[key]) { key = 'dashboard'; STATE.routeParams = []; }
    setActiveNav(key);
    var view = qs('view');
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    try {
      ROUTES[key](view);
    } catch (err) {
      view.innerHTML = '<div class="empty-state">' + icon('box') + '<b>خطایی رخ داد</b><span>' + escapeHtml(err.message) + '</span></div>';
    }
  }

  // Export shared internals for the other panel-*.js part files:
  window.HanaPanel = {
    STATE: STATE, api: api, toast: toast, openGeneratedDocument: openGeneratedDocument, openModal: openModal, closeModal: closeModal, modalMsg: modalMsg,
    icon: icon, escapeHtml: escapeHtml, fa: fa, jd: jd, money: money, moneyNum: moneyNum, initials: initials, qs: qs,
    ROUTES: ROUTES, refreshBootstrap: refreshBootstrap, route: route, setNavBadge: setNavBadge, refreshNavBadges: refreshNavBadges, PAGE_META: PAGE_META,
    emptyState: emptyState, kpiCard: kpiCard, onView: onView, classOptionsHtml: classOptionsHtml, statusBadge: statusBadge, financeBadge: financeBadge,
    avatarHtml: avatarHtml, photoPickerHtml: photoPickerHtml, wirePhotoPicker: wirePhotoPicker, showCredentialsModal: showCredentialsModal,
    hxAnimate: hxAnimate, openBulkChargeModal: openBulkChargeModal, sectionTitle: sectionTitle, debounce: debounce, NAV_ALIAS: NAV_ALIAS,
    studentOptionsHtml: studentOptionsHtml,
    registerSettingsPart: registerSettingsPart, renderRoleSwitch: renderRoleSwitch
  };

  /* ============================================================
   *  کمک‌کننده‌های مشترکِ رندر
   * ============================================================ */
  function statusBadge(status) {
    if (status === 'Active') return '<span class="badge badge-green">فعال</span>';
    if (status === 'Inactive') return '<span class="badge badge-coral">غیرفعال</span>';
    return '<span class="badge badge-gray">' + escapeHtml(status || '—') + '</span>';
  }
  function financeBadge(status) {
    var map = {
      paid: ['badge-green', 'تسویه'], partial: ['badge-gold', 'پرداخت جزئی'],
      debt: ['badge-coral', 'بدهکار'], 'no-charge': ['badge-gray', 'بدون شارژ']
    };
    var m = map[status] || map['no-charge'];
    return '<span class="badge ' + m[0] + '">' + m[1] + '</span>';
  }
  /* بج مانده‌حساب با نمایش مبلغ (مثلِ ستونِ «وضعیت مالی» در فایل گوگل‌اسکریپت):
   * بدهکار/پرداختِ جزئی → قابل‌کلیک و مبلغِ دقیقِ بدهی؛ تسویه → سبز؛ بدونِ شارژ → خنثی. */
  function debtBadge(s) {
    if (s.financeStatus === 'debt' || s.financeStatus === 'partial') {
      return '<button type="button" class="debt-badge debt-badge-owe" data-debt-student="' + s.id + '">' + money(s.balance) + '</button>';
    }
    if (s.financeStatus === 'paid') return '<span class="debt-badge debt-badge-clear">تسویه</span>';
    return '<span class="debt-badge debt-badge-none">—</span>';
  }
  function avatarHtml(name, imageUrl, size) {
    var cls = 'avatar' + (size ? ' ' + size : '');
    if (imageUrl) return '<div class="' + cls + '"><img src="' + escapeHtml(imageUrl) + '" alt=""></div>';
    return '<div class="' + cls + '">' + escapeHtml(initials(name)) + '</div>';
  }
  /**
   * انتخاب‌گرِ عکسِ پروفایل — برای فرم‌های افزودن/ویرایشِ دانش‌آموز و معلم.
   * بلافاصله پس از انتخابِ فایل، آن را به /api/uploads/uploadImage می‌فرستد
   * (همان مسیری که تصویر را به‌صورتِ data-URI معتبرسازی‌شده و پایدار
   * برمی‌گرداند — نگاه کنید به src/utils/upload.js) و url نهایی را در
   * state.url نگه می‌دارد تا هنگامِ ثبتِ فرم همراهِ بقیه‌ی داده‌ها ارسال شود.
   * fileId/previewId: آی‌دیِ ورودیِ فایل و ظرفِ پیش‌نمایش در HTML فرم.
   */
  function photoPickerHtml(fileId, previewId, label, name, currentUrl) {
    return '<div class="field"><label>' + escapeHtml(label || 'عکس پروفایل') + '</label>' +
      '<div class="hp-photo-picker">' +
        '<div class="hp-photo-preview" id="' + previewId + '">' +
          (currentUrl ? '<img src="' + escapeHtml(currentUrl) + '" alt="">' : '<span>' + escapeHtml(initials(name || '')) + '</span>') +
        '</div>' +
        '<label class="hp-photo-btn" for="' + fileId + '">' + icon('camera') + ' انتخاب عکس</label>' +
        '<input type="file" accept="image/*" id="' + fileId + '" class="hp-photo-input" style="display:none">' +
        '<span class="hp-photo-hint">خودکار فشرده می‌شود — JPG/PNG/WEBP</span>' +
      '</div>' +
    '</div>';
  }
  function wirePhotoPicker(fileId, previewId, currentUrl) {
    var state = { url: currentUrl || '' };
    var fileInput = qs(fileId);
    var preview = qs(previewId);
    if (!fileInput || !preview) return state;
    fileInput.addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      if (!/^image\//.test(f.type)) { toast('فقط فایلِ تصویری مجاز است.', 'error'); fileInput.value = ''; return; }
      if (f.size > 15 * 1024 * 1024) { toast('حجمِ تصویر باید کمتر از ۱۵ مگابایت باشد.', 'error'); fileInput.value = ''; return; }
      var prevHtml = preview.innerHTML;
      preview.innerHTML = '<div class="hp-photo-spinner"></div>';
      (window.HanaImg ? window.HanaImg.downscale(f, { maxDim: 640, quality: 0.8 }) : new Promise(function (ok, bad) { var rd = new FileReader(); rd.onload = function () { ok({ dataUrl: rd.result, mime: f.type }); }; rd.onerror = bad; rd.readAsDataURL(f); }))
      .then(function (o) {
        api('uploads', 'uploadImage', { base64Data: o.dataUrl, mimeType: o.mime }).then(function (res) {
          if (!res.success) { toast(res.message || 'خطا در آپلودِ تصویر', 'error'); preview.innerHTML = prevHtml; return; }
          state.url = res.url;
          preview.innerHTML = '<img src="' + escapeHtml(res.url) + '" alt="">';
        }).catch(function (err) { toast(err.message || 'خطا در ارتباط با سرور', 'error'); preview.innerHTML = prevHtml; });
      }).catch(function () { toast('تصویر خوانده نشد.', 'error'); preview.innerHTML = prevHtml; });
    });
    return state;
  }
  function emptyState(iconName, title, sub) {
    return '<div class="empty-state">' + icon(iconName) + '<b>' + escapeHtml(title) + '</b><span>' + escapeHtml(sub || '') + '</span></div>';
  }
  function onView(selector, evt, handler) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), function (el) {
      el.addEventListener(evt, handler);
    });
  }

  /* ============================================================
   *  داشبورد
   * ============================================================ */
  ROUTES.dashboard = function (view) {
    var role = STATE.session.role;
    if (role === 'Founder' || role === 'Manager') return renderAdminDashboard(view);
    if (role === 'Teacher') return renderTeacherDashboard(view);
    if (role === 'Parent') return renderParentDashboard(view);
    return renderComingSoon(view, 'داشبورد', 'این نقش هنوز داشبورد اختصاصی ندارد.');
  };

  /* ============================================================
   *  کمک‌کننده‌های بصریِ داشبورد (ATELIER X)
   * ============================================================ */
  var HX_TONES = ['t-sage', 't-honey', 't-coral', 't-lilac', 't-sky'];
  var HX_HEX   = ['#2F7A57', '#C68A21', '#D9604B', '#6F5DA8', '#3F72C4', '#47A379', '#E3AD45'];

  /** تاریخِ امروز به شمسی — با Intl و در صورت نبود، خالی */
  function hxToday() {
    try {
      return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
      }).format(new Date());
    } catch (e) { return ''; }
  }

  /** سلامِ متناسب با ساعت */
  function hxGreet() {
    var h = new Date().getHours();
    if (h < 5)  return 'شبِ آرامی داشته باشید';
    if (h < 12) return 'صبح‌بخیر';
    if (h < 17) return 'ظهرتان بخیر';
    if (h < 21) return 'عصرتان بخیر';
    return 'شب‌بخیر';
  }

  /** نوارِ خوش‌آمدِ بالای داشبورد */
  function hxHero(title, subtitle, actions) {
    var name = escapeHtml((STATE.session.fullName || '').split(' ')[0] || '');
    return '<div class="hx-hero">' +
        '<div class="hx-hero-photo" aria-hidden="true"></div>' +
        '<div class="hx-hero-main">' +
          '<span class="hx-hello"><i></i>' + escapeHtml(hxToday()) + '</span>' +
          '<h2>' + hxGreet() + (name ? '، <em>' + name + '</em>' : '') + (title ? ' — ' + title : '') + '</h2>' +
          '<p>' + escapeHtml(subtitle) + '</p>' +
        '</div>' +
        '<div class="hx-quick">' + (actions || []).map(function (a) {
          return '<button type="button" class="hx-q" data-nav="' + a.key + '">' + icon(a.icon) + escapeHtml(a.label) + '</button>';
        }).join('') + '</div>' +
      '</div>';
  }

  /**
   * کاشیِ KPI. اگر pct (بینِ ۰ تا ۱) داده شود، حلقه‌ی پیشرفت نمایش داده می‌شود؛ وگرنه فقط چیپِ آیکون.
   * حلقه فقط برای نسبت‌های واقعی (مثلِ درصدِ حضور) استفاده می‌شود، نه برای شمارش‌ها با «هدفِ» فرضی.
   */
  function hxKpi(iconName, tone, value, label, pct, small) {
    var hasRing = typeof pct === 'number' && isFinite(pct);
    var lead;
    if (hasRing) {
      var p = Math.max(0, Math.min(pct, 1));
      lead = '<div class="hx-kpi-ring">' +
          '<svg viewBox="0 0 58 58" aria-hidden="true">' +
            '<circle class="trk" cx="29" cy="29" r="25"></circle>' +
            '<circle class="val" cx="29" cy="29" r="25" data-ring="' + p.toFixed(3) + '"></circle>' +
          '</svg>' +
          '<span class="ic">' + icon(iconName) + '</span>' +
        '</div>';
    } else {
      lead = '<span class="hx-kpi-ic" aria-hidden="true">' + icon(iconName) + '</span>';
    }
    return '<div class="hx-kpi ' + tone + '">' + lead +
        '<div class="hx-kpi-txt">' +
          '<b class="' + (small ? 'sm' : '') + '">' + value + '</b>' +
          '<span>' + escapeHtml(label) + '</span>' +
        '</div>' +
      '</div>';
  }

  /** سربرگِ پنل */
  function hxHead(iconName, tone, title, sub, right) {
    return '<div class="hx-panel-head ' + tone + '">' +
        '<span class="ic">' + icon(iconName) + '</span>' +
        '<span class="tt"><h3>' + escapeHtml(title) + '</h3>' + (sub ? '<p>' + escapeHtml(sub) + '</p>' : '') + '</span>' +
        (right || '') +
      '</div>';
  }

  /** حالتِ خالیِ نرم */
  function hxEmpty(iconName, title, sub) {
    return '<div class="hx-empty"><span class="ic">' + icon(iconName) + '</span>' +
      '<b>' + escapeHtml(title) + '</b>' +
      (sub ? '<span>' + escapeHtml(sub) + '</span>' : '') + '</div>';
  }

  var ATT_STATUS_LABEL_ = { Present: 'حاضر', Excused: 'غیبتِ موجه', Absent: 'غایب' };
  /** گاه‌شمارِ حضور/غیاب — هر مربع یک روز، رنگ‌بندی بر اساسِ وضعیت */
  function renderAttHeatmap(days) {
    if (!days || !days.length) return hxEmpty('calendar', 'حضوری ثبت نشده', 'در ۳۰ روزِ اخیر حضور و غیابی برای این کلاس ثبت نشده است.');
    var cells = days.map(function (d) {
      var cls = d.status === 'Present' ? 's-present' : d.status === 'Excused' ? 's-excused' : d.status === 'Absent' ? 's-absent' : 's-none';
      var label = ATT_STATUS_LABEL_[d.status] || '—';
      return '<i class="hx-heat-cell ' + cls + '" title="' + escapeHtml(label) + ' — ' + escapeHtml(String(jd(d.date))) + '"></i>';
    }).join('');
    return '<div class="hx-heatmap">' + cells + '</div>' +
      '<div class="hx-att-legend">' +
        '<span><i class="s-present"></i>حاضر</span><span><i class="s-excused"></i>موجه</span><span><i class="s-absent"></i>غایب</span>' +
      '</div>';
  }

  /** نمودارِ حلقه‌ایِ توزیع */
  function hxDonut(items, centerValue, centerLabel) {
    var total = items.reduce(function (s, d) { return s + (Number(d.count) || 0); }, 0);
    var C = 2 * Math.PI * 50, offset = 0;
    var segs = '', legend = '';

    if (!total) {
      return hxEmpty('layers', 'هنوز کلاسی ثبت نشده', 'از بخشِ «کلاس‌ها» شروع کنید.');
    }

    items.forEach(function (d, i) {
      var color = d.color || HX_HEX[i % HX_HEX.length];
      var share = (Number(d.count) || 0) / total;
      var len = share * C;
      segs += '<circle class="seg" cx="60" cy="60" r="50" stroke="' + escapeHtml(color) + '"' +
              ' stroke-dasharray="0 ' + C.toFixed(2) + '"' +
              ' stroke-dashoffset="' + (-offset).toFixed(2) + '"' +
              ' data-arc="' + len.toFixed(2) + ' ' + C.toFixed(2) + '"><title>' +
              escapeHtml(d.name) + '</title></circle>';
      legend += '<div class="hx-leg">' +
          '<i style="background:' + escapeHtml(color) + '"></i>' +
          '<span class="nm">' + escapeHtml(d.name) + '</span>' +
          '<span class="ct">' + fa(d.count) + '</span>' +
          '<span class="pc">' + fa(Math.round(share * 100)) + '٪</span>' +
        '</div>';
      offset += len;
    });

    return '<div class="hx-donut-wrap">' +
        '<div class="hx-donut">' +
          '<svg viewBox="0 0 120 120">' +
            '<circle cx="60" cy="60" r="50" fill="none" stroke-width="17"></circle>' +
            segs +
          '</svg>' +
          '<div class="hx-donut-center"><b>' + centerValue + '</b><span>' + escapeHtml(centerLabel) + '</span></div>' +
        '</div>' +
        '<div class="hx-legend">' + legend + '</div>' +
      '</div>';
  }

  /** فعال‌کردنِ انیمیشن‌ها پس از درجِ HTML */
  function hxAnimate(root) {
    var host = root || document;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        Array.prototype.forEach.call(host.querySelectorAll('[data-ring]'), function (c) {
          var p = parseFloat(c.getAttribute('data-ring')) || 0;
          c.style.strokeDashoffset = (157 * (1 - p)).toFixed(2);
        });
        Array.prototype.forEach.call(host.querySelectorAll('[data-arc]'), function (c) {
          c.setAttribute('stroke-dasharray', c.getAttribute('data-arc'));
        });
        Array.prototype.forEach.call(host.querySelectorAll('[data-w]'), function (el) {
          el.style.width = el.getAttribute('data-w');
        });
        Array.prototype.forEach.call(host.querySelectorAll('[data-flex]'), function (el) {
          el.style.flexGrow = el.getAttribute('data-flex');
        });
      });
    });
  }

  /** اتصالِ کلیدهای پیمایشِ سریع */
  function hxWireNav() {
    onView('[data-nav]', 'click', function (e) {
      location.hash = '#/' + e.currentTarget.getAttribute('data-nav');
    });
  }

  /* ============================================================
   *  داشبوردِ مدیر / مؤسس
   * ============================================================ */
  function renderAdminDashboard(view) {
    var s = STATE.stats;
    var counts  = (s && s.counts)  || { classes: 0, teachers: 0, students: 0, parents: 0 };
    var finance = (s && s.finance) || { totalIncome: 0, totalOutflow: 0, netProfit: 0, outstandingDebt: 0 };
    var dist = (s && s.classDistribution) || [];
    var top  = (s && s.topStudents) || [];

    var moneyMax = Math.max(finance.totalIncome, finance.totalOutflow, Math.abs(finance.netProfit), 1);

    /* --- رتبه‌بندیِ حضور --- */
    var rankHtml = top.length ? top.slice(0, 6).map(function (t, i) {
      return '<div class="hx-rank">' +
          '<span class="hx-medal">' + fa(i + 1) + '</span>' +
          '<span class="who"><b>' + escapeHtml(t.fullName) + '</b><span>درصدِ حضورِ ماهانه</span></span>' +
          '<span class="bar"><i data-w="' + (Number(t.percentage) || 0) + '%"></i></span>' +
          '<span class="pct">' + fa(t.percentage) + '٪</span>' +
        '</div>';
    }).join('') : hxEmpty('checkCirc', 'داده‌ای برای حضور ثبت نشده', 'با ثبتِ حضور و غیاب، برترین‌ها این‌جا نمایش داده می‌شوند.');

    /* --- اخبار --- */
    var newsHtml = (STATE.news || []).length ? (STATE.news || []).slice(0, 5).map(function (n) {
      return '<div class="hx-li t-lilac">' +
          '<span class="hx-li-ic">' + icon('news') + '</span>' +
          '<span class="hx-li-txt"><b>' + escapeHtml(n.title) + '</b><span>' + escapeHtml(n.author || '') + '</span></span>' +
          '<span class="hx-li-end">' + (n.status === 'Draft'
            ? '<span class="hx-tag gold">پیش‌نویس</span>'
            : '<span class="hx-tag">منتشرشده</span>') + '</span>' +
        '</div>';
    }).join('') : hxEmpty('news', 'هنوز خبری منتشر نشده', 'از بخشِ «اخبار و اطلاعیه‌ها» یک خبر اضافه کنید.');

    /* --- مالی --- */
    function moCard(tone, iconName, label, amount, ratio) {
      return '<div class="hx-mo ' + tone + '">' +
          '<div class="hx-mo-top"><span class="ic">' + icon(iconName) + '</span><span>' + escapeHtml(label) + '</span></div>' +
          '<b>' + money(amount) + '</b>' +
          '<div class="hx-mo-track"><i data-w="' + Math.round(Math.max(0, Math.min(ratio, 1)) * 100) + '%"></i></div>' +
        '</div>';
    }

    view.innerHTML =
      hxHero('نمای کلیِ مجموعه', 'خلاصه‌ی امروزِ حاناکیدز در یک نگاه — آمار، مالی و آخرین رویدادها.', [
        { key: 'students', label: 'دانش‌آموزان', icon: 'users' },
        { key: 'finance',  label: 'مدیریت مالی', icon: 'wallet' },
        { key: 'news',     label: 'افزودن خبر',  icon: 'megaphone' },
        { key: 'enrollments', label: 'درخواست‌ها', icon: 'inbox' }
      ]) +

      '<div class="hx-kpis">' +
        hxKpi('users',   't-sage',  fa(counts.students), 'دانش‌آموزِ فعال') +
        hxKpi('userTie', 't-honey', fa(counts.teachers), 'مربیِ فعال') +
        hxKpi('layers',  't-sky',   fa(counts.classes),  'کلاسِ فعال') +
        hxKpi('heart',   't-coral', fa(counts.parents),  'خانواده‌ی همراه') +
      '</div>' +

      '<div class="hx-grid hx-grid-2">' +
        '<section class="hx-panel">' +
          hxHead('layers', 't-sky', 'توزیعِ دانش‌آموزان بینِ کلاس‌ها', 'سهمِ هر کلاس از کلِ ظرفیتِ فعال',
            '<button type="button" class="btn btn-soft btn-sm" data-nav="classes">مدیریتِ کلاس‌ها</button>') +
          '<div class="hx-panel-body">' + hxDonut(dist, fa(counts.students), 'دانش‌آموز') + '</div>' +
        '</section>' +

        '<section class="hx-panel">' +
          hxHead('checkCirc', 't-sage', 'برترین‌های حضور', 'بر اساسِ حضورِ ثبت‌شده‌ی اخیر') +
          '<div class="hx-panel-body flush">' + rankHtml + '</div>' +
        '</section>' +
      '</div>' +

      '<div class="hx-grid hx-grid-1">' +
        '<section class="hx-panel">' +
          hxHead('wallet', 't-honey', 'نمای مالیِ مجموعه', 'جمعِ درآمد، هزینه و سودِ خالص',
            '<button type="button" class="btn btn-soft btn-sm" data-nav="finance">گزارشِ کامل</button>') +
          '<div class="hx-panel-body">' +
            '<div class="hx-money">' +
              moCard('t-sage',  'wallet',    'مجموعِ درآمد',        finance.totalIncome,  finance.totalIncome / moneyMax) +
              moCard('t-coral', 'wallet',    'مجموعِ هزینه و حقوق', finance.totalOutflow, finance.totalOutflow / moneyMax) +
              moCard(finance.netProfit >= 0 ? 't-sky' : 't-coral', 'checkCirc', 'سودِ خالص', finance.netProfit, Math.abs(finance.netProfit) / moneyMax) +
            '</div>' +
            (finance.outstandingDebt ?
              '<div class="hx-rp-note" style="margin-top:14px"><b>مطالباتِ وصول‌نشده: </b>' + money(finance.outstandingDebt) +
              ' — از بخشِ «مدیریت مالی» قابلِ پیگیری است.</div>' : '') +
          '</div>' +
        '</section>' +
      '</div>' +

      '<div class="hx-grid hx-grid-1">' +
        '<section class="hx-panel">' +
          hxHead('megaphone', 't-lilac', 'آخرین اخبار و اطلاعیه‌ها', 'محتوای صفحه‌ی اصلیِ سایت',
            '<button type="button" class="btn btn-soft btn-sm" data-nav="news">مدیریتِ اخبار</button>') +
          '<div class="hx-panel-body flush">' + newsHtml + '</div>' +
        '</section>' +
      '</div>';

    hxWireNav();
    hxAnimate(view);
  }

  /* سازگاریِ عقب‌رو: هرجای دیگری از کد kpiCard را صدا بزند، همچنان کار می‌کند */
  function kpiCard(iconName, colorCls, value, label) {
    var toneMap = { 'c-primary': 't-sky', 'c-green': 't-sage', 'c-gold': 't-honey',
                    'c-coral': 't-coral', 'c-pink': 't-coral', 'c-lavender': 't-lilac' };
    var isNum = /^[۰-۹0-9]+$/.test(String(value).replace(/[٪%,\s]/g, ''));
    return hxKpi(iconName, toneMap[colorCls] || 't-sage', value, label, null, !isNum);
  }

  /* ============================================================
   *  داشبوردِ مربی
   * ============================================================ */
  function renderTeacherDashboard(view) {
    var c = STATE.myClass;
    if (!c || !c.classId) {
      view.innerHTML = '<div class="soon-card"><div class="ic">' + icon('layers') + '</div>' +
        '<h2>هنوز به کلاسی متصل نیستید</h2>' +
        '<p>حسابِ شما هنوز به هیچ کلاسی اختصاص داده نشده. لطفاً با مدیریتِ مجموعه تماس بگیرید.</p></div>';
      return;
    }

    var students = c.students || [];
    var listHtml = students.length ? students.map(function (st) {
      var av = st.imageUrl
        ? '<span class="hx-li-av"><img src="' + escapeHtml(st.imageUrl) + '" alt=""></span>'
        : '<span class="hx-li-av">' + escapeHtml(initials(st.fullName)) + '</span>';
      return '<div class="hx-li">' + av +
          '<span class="hx-li-txt"><b>' + escapeHtml(st.fullName) + '</b>' +
          '<span>' + escapeHtml(st.parentName || 'ولیِ ثبت‌نشده') + '</span></span>' +
        '</div>';
    }).join('') : hxEmpty('users', 'دانش‌آموزی ثبت نشده', 'به‌محضِ ثبتِ دانش‌آموز در این کلاس، این‌جا نمایش داده می‌شود.');

    view.innerHTML =
      hxHero('کلاسِ ' + escapeHtml(c.className), 'کارهای امروزِ کلاسِ شما — حضور، گزارشِ روزانه و ثبتِ رشد.', [
        { key: 'attendance',  label: 'ثبتِ حضور و غیاب', icon: 'calendar' },
        { key: 'dailyreport', label: 'گزارشِ روزانه',     icon: 'clipboard' },
        { key: 'growth',      label: 'ثبتِ رشد',          icon: 'sprout' },
        { key: 'album',       label: 'آلبومِ عکس',        icon: 'image' }
      ]) +

      '<div class="hx-kpis">' +
        hxKpi('layers',    't-sky',   escapeHtml(c.className), 'کلاسِ من', null, true) +
        hxKpi('users',     't-sage',  fa(students.length),     'دانش‌آموزِ فعال') +
        hxKpi('calendar',  't-honey', 'امروز',                 'ثبتِ حضور', null, true) +
        hxKpi('heart',     't-coral', fa(students.length),     'خانواده‌ی همراه') +
      '</div>' +

      '<div class="hx-grid hx-grid-1">' +
        '<section class="hx-panel">' +
          hxHead('users', 't-sage', 'دانش‌آموزانِ کلاسِ ' + c.className, fa(students.length) + ' نفر در فهرستِ فعال',
            '<button type="button" class="btn btn-primary btn-sm" data-nav="attendance">' + icon('calendar') + ' ثبتِ حضور</button>') +
          '<div class="hx-panel-body flush">' + listHtml + '</div>' +
        '</section>' +
      '</div>';

    hxWireNav();
    hxAnimate(view);
  }

  function renderComingSoon(view, title, sub) {
    view.innerHTML = '<div class="soon-card"><div class="ic">' + icon('hourglass') + '</div>' +
      '<h2>' + escapeHtml(title) + '</h2><p>' + escapeHtml(sub) + '</p></div>';
  }

  /* ============================================================
   *  داشبوردِ ولی
   * ============================================================ */
  var parentDashChildId = '';

  function renderParentDashboard(view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاریِ اطلاعاتِ فرزندان…</div>';

    api('parent', 'getParentChildrenList', {}).then(function (res) {
      if (!res.success) {
        view.innerHTML = '<div class="soon-card"><div class="ic">' + icon('users') + '</div><h2>خطا</h2><p>' +
          escapeHtml(res.message || 'خطای ناشناخته') + '</p></div>';
        return;
      }
      var children = res.children || [];
      if (!children.length) {
        view.innerHTML = '<div class="soon-card"><div class="ic">' + icon('heart') + '</div>' +
          '<h2>هنوز فرزندی متصل نشده</h2><p>' +
          escapeHtml(res.message || 'حسابِ شما هنوز به هیچ دانش‌آموزی متصل نشده. لطفاً با مدیریتِ مجموعه تماس بگیرید.') +
          '</p></div>';
        return;
      }

      var active = children.filter(function (c) { return c.status === 'Active'; });
      var pick = children.filter(function (c) { return c.id === parentDashChildId; })[0] || active[0] || children[0];
      parentDashChildId = pick.id;

      var switcher = children.length > 1 ?
        '<div class="hx-kids">' + children.map(function (c) {
          var av = c.imageUrl
            ? '<span class="hx-kid-av"><img src="' + escapeHtml(c.imageUrl) + '" alt=""></span>'
            : '<span class="hx-kid-av">' + escapeHtml(initials(c.fullName)) + '</span>';
          return '<button type="button" class="hx-kid' + (c.id === parentDashChildId ? ' active' : '') +
            '" data-child="' + escapeHtml(c.id) + '">' + av + '<span>' + escapeHtml(c.fullName) + '</span></button>';
        }).join('') + '</div>' : '';

      view.innerHTML =
        hxHero('پرونده‌ی ' + escapeHtml(pick.fullName), 'گزارشِ امروز، حضور، رشد و وضعیتِ مالیِ فرزندتان.', [
          { key: 'dailyreport', label: 'گزارشِ روزانه', icon: 'clipboard' },
          { key: 'growth',      label: 'پرونده‌ی رشد',  icon: 'sprout' },
          { key: 'messages',    label: 'پیام به مربی',  icon: 'chat' },
          { key: 'album',       label: 'آلبومِ عکس',    icon: 'image' }
        ]) +
        switcher +
        '<div id="pdBody" class="loading-block"><div class="spinner"></div> در حال بارگذاریِ داشبورد…</div>';

      hxWireNav();
      onView('.hx-kid', 'click', function (e) {
        parentDashChildId = e.currentTarget.getAttribute('data-child');
        renderParentDashboard(view);
      });
      loadParentChildBody(view.querySelector('#pdBody'));

    }).catch(function (err) {
      view.innerHTML = '<div class="soon-card"><div class="ic">' + icon('users') + '</div>' +
        '<h2>خطا در ارتباط با سرور</h2><p>' + escapeHtml(err.message || '') + '</p></div>';
    });
  }

  function loadParentChildBody(body) {
    if (!body) return;
    var todayStr = (window.__localIsoDate ? window.__localIsoDate() : new Date().toISOString().slice(0, 10));

    Promise.all([
      api('parent', 'getParentChildDashboard', { studentId: parentDashChildId }),
      api('homeFeedback', 'getHomeFeedbackForDate', { studentId: parentDashChildId, dateStr: todayStr })
        .catch(function () { return { success: false, entry: null }; })
    ]).then(function (results) {
      var res = results[0];
      var hfEntry = (results[1] && results[1].success) ? results[1].entry : null;
      if (!res.success) { body.innerHTML = hxEmpty('users', 'خطا', res.message || ''); return; }

      var st = res.student, att = res.attendance, rep = res.latestReport;
      var growth = res.growthLogs || [], fin = res.finance;
      var rateLabel = att.rate === null ? '—' : fa(att.rate) + '٪';
      var balTone = fin.status === 'debt' ? 't-coral' : fin.status === 'partial' ? 't-honey' : 't-sage';

      /* --- حضور: گاه‌شمارِ heatmap --- */
      var attHtml = renderAttHeatmap(att.days);

      /* --- گزارشِ روزانه — بزرگ‌ترین و اولین المانِ داشبورد --- */
      var moodInfo = rep && rep.mood ? (DR_MOOD_MAP[rep.mood] || { label: rep.mood, emoji: '🙂' }) : null;
      var mealInfo = rep && rep.meal ? DR_MEALS.filter(function (m) { return m.key === rep.meal; })[0] : null;

      var dailyHeroHtml = rep ?
        '<section class="hx-daily-hero">' +
          '<div class="hx-daily-top"><span class="hx-daily-badge">' + icon('clipboard') + 'گزارشِ روزانه · ' + escapeHtml(rep.dateLabel || '') + '</span></div>' +
          '<div class="hx-daily-main">' +
            '<span class="hx-daily-mood">' + (moodInfo ? moodInfo.emoji : '🙂') + '</span>' +
            '<div class="hx-daily-txt"><h2>' + (moodInfo ? escapeHtml(moodInfo.label) : 'حال‌وهوای خوبی داشت') + '</h2>' +
              '<div class="hx-daily-rows">' +
                (mealInfo ? '<span>🍽 ' + escapeHtml(mealInfo.label) + '</span>' : '') +
              '</div></div>' +
          '</div>' +
          (rep.activities ? '<p class="hx-daily-note"><b>فعالیت‌های امروز: </b>' + escapeHtml(rep.activities) + '</p>' : '') +
          (rep.narrative ? '<p class="hx-daily-story">' + escapeHtml(rep.narrative) + '</p>' : '') + (rep.homeTip ? '<p class="hx-daily-tip"><span>🏡</span><b>پیشنهادِ امشب در خانه</b>' + escapeHtml(rep.homeTip) + '</p>' : '') + (rep.skillsNotes ? '<p class="hx-daily-note"><b>یادداشتِ مربی: </b>' + escapeHtml(rep.skillsNotes) + '</p>' : '') +
          '<div class="hx-daily-actions">' +
            '<button type="button" class="btn btn-soft btn-sm hx-daily-more" data-nav="dailyreport">' + icon('clipboard') + ' مشاهده‌ی همه‌ی گزارش‌ها</button>' +
            '<button type="button" class="btn btn-soft btn-sm hx-daily-more" id="pdWeeklyPdfBtn">' + icon('download') + ' گزارشِ هفتگیِ PDF</button>' +
          '</div>' +
        '</section>' :
        '<section class="hx-daily-hero is-empty">' +
          '<div class="hx-daily-main"><span class="hx-daily-mood">🗒️</span>' +
            '<div class="hx-daily-txt"><h2>هنوز گزارشِ امروز ثبت نشده</h2><p>به‌محضِ ثبتِ گزارش توسطِ مربی، این‌جا نمایش داده می‌شود.</p></div>' +
          '</div>' +
        '</section>';

      /* --- رشد --- */
      var growthHtml = growth.length ? growth.map(function (g) {
        return '<div class="hx-li ' + (g.isTalentNote ? 't-honey' : 't-lilac') + '">' +
            '<span class="hx-li-ic">' + icon(g.isTalentNote ? 'heart' : 'sprout') + '</span>' +
            '<span class="hx-li-txt"><b>' + escapeHtml(g.area || 'رشد') +
              (g.isTalentNote ? ' <span class="hx-tag gold">استعداد</span>' : '') + '</b>' +
              '<span>' + escapeHtml(g.note || '') + '</span></span>' +
            '<span class="hx-li-end">' + jd(g.date) + '</span>' +
          '</div>';
      }).join('') : hxEmpty('sprout', 'ثبتِ رشدی وجود ندارد', 'یادداشت‌های رشدِ فرزندتان این‌جا نمایش داده می‌شود.');

      var avatar = st.imageUrl
        ? '<span class="hx-child-av"><img src="' + escapeHtml(st.imageUrl) + '" alt=""></span>'
        : '<span class="hx-child-av">' + escapeHtml(initials(st.fullName)) + '</span>';

      body.className = '';
      body.innerHTML =
        '<div class="hx-child">' + avatar +
          '<div class="hx-child-info">' +
            '<h3>' + escapeHtml(st.fullName) + '</h3>' +
            '<div class="hx-child-meta">' +
              '<span class="hx-meta">' + icon('layers') + escapeHtml(st.className || '—') + '</span>' +
              (st.teacherName ? '<span class="hx-meta">' + icon('userTie') + 'مربی: ' + escapeHtml(st.teacherName) + '</span>' : '') +
              (st.teacherPhone ? '<a class="hx-meta" href="tel:' + escapeHtml(st.teacherPhone) + '">' + icon('phone') +
                '<span class="num-ltr">' + escapeHtml(st.teacherPhone) + '</span></a>' : '') +
            '</div>' +
          '</div>' +
          statusBadge(st.status) +
        '</div>' +

        dailyHeroHtml +

        '<div class="hx-kpis">' +
          hxKpi('checkCirc', 't-sage',  rateLabel,          'حضورِ ۳۰ روزِ اخیر', (att.rate || 0) / 100) +
          hxKpi('calendar',  't-sky',   fa(att.total),      'روزِ ثبت‌شده') +
          hxKpi('wallet',    balTone,   money(fin.balance), 'مانده‌حساب', null, true) +
          hxKpi('sprout',    't-lilac', fa(growth.length),  'ثبتِ رشدِ اخیر') +
        '</div>' +

        '<div class="hx-grid hx-grid-2">' +
          '<section class="hx-panel">' +
            hxHead('calendar', 't-sage', 'حضور و غیاب', '۳۰ روزِ اخیر — هر مربع یک روز') +
            '<div class="hx-panel-body">' + attHtml + '</div>' +
          '</section>' +
          '<section class="hx-panel">' +
            hxHead('heart', 't-coral', 'بازخوردِ خانه — امروز', 'خلق‌وخویِ فرزندتان بعد از برگشت از پیش‌دبستانی') +
            '<div class="hx-panel-body" id="hfCardBody"></div>' +
          '</section>' +
        '</div>' +

        '<div class="hx-grid hx-grid-1">' +
          '<section class="hx-panel">' +
            hxHead('sprout', 't-lilac', 'آخرین ثبت‌های رشد', 'پورتفولیوی مونته‌سوریِ فرزندتان',
              '<button type="button" class="btn btn-soft btn-sm" data-nav="growth">' + icon('sprout') + ' پرونده‌ی کامل</button>') +
            '<div class="hx-panel-body flush">' + growthHtml + '</div>' +
          '</section>' +
        '</div>';

      hxWireNav();
      hxAnimate(body);
      renderHomeFeedbackForm(qs('hfCardBody'), parentDashChildId, todayStr, hfEntry);

      var pdfBtn = qs('pdWeeklyPdfBtn');
      if (pdfBtn) pdfBtn.addEventListener('click', function () {
        var orig = pdfBtn.innerHTML; pdfBtn.disabled = true; pdfBtn.innerHTML = 'در حالِ آماده‌سازی…';
        api('parent', 'generateWeeklyReportPdf', { studentId: parentDashChildId }).then(function (r) {
          pdfBtn.disabled = false; pdfBtn.innerHTML = orig;
          if (!r.success) return toast(r.message || 'خطا', 'error');
          openGeneratedDocument(r);
        }).catch(function (err) { pdfBtn.disabled = false; pdfBtn.innerHTML = orig; toast(err.message || 'خطا', 'error'); });
      });

    }).catch(function (err) {
      body.className = '';
      body.innerHTML = hxEmpty('users', 'خطا در ارتباط با سرور', err.message || '');
    });
  }
  var HF_MOODS = [
    { key: 'Happy', label: 'شاد و سرحال', emoji: '😊' }, { key: 'Calm', label: 'آرام', emoji: '🙂' },
    { key: 'Tired', label: 'خسته', emoji: '😴' }, { key: 'Cranky', label: 'بی‌قرار/کج‌خلق', emoji: '😣' },
    { key: 'Crying', label: 'گریان', emoji: '😢' }
  ];
  var HF_TRAITS = [
    { key: 'Energetic', label: 'پرانرژی' }, { key: 'Quiet', label: 'ساکت‌تر از همیشه' }, { key: 'Talkative', label: 'پرحرف' },
    { key: 'Affectionate', label: 'مهربان‌تر از همیشه' }, { key: 'Clingy', label: 'به مادر/پدر چسبیده' },
    { key: 'BigAppetite', label: 'خیلی گرسنه بود' }, { key: 'LowAppetite', label: 'کم‌اشتها بود' },
    { key: 'SleptWell', label: 'راحت خوابید' }, { key: 'SleepTrouble', label: 'مشکلِ خواب داشت' }
  ];

  function renderHomeFeedbackForm(container, studentId, dateStr, entry) {
    if (!container) return;
    var selectedMood = entry ? entry.mood : '';
    var selectedTraits = entry ? entry.traits.slice() : [];
    container.innerHTML =
      '<div class="hp-hf-mood-row">' + HF_MOODS.map(function (m) {
        return '<button type="button" class="hp-hf-mood-btn' + (m.key === selectedMood ? ' active' : '') + '" data-mood="' + m.key + '"><span class="hp-emoji">' + m.emoji + '</span>' + escapeHtml(m.label) + '</button>';
      }).join('') + '</div>' +
      '<div class="hp-hf-trait-row">' + HF_TRAITS.map(function (t) {
        return '<button type="button" class="hp-hf-trait-chip' + (selectedTraits.indexOf(t.key) > -1 ? ' active' : '') + '" data-trait="' + t.key + '">' + escapeHtml(t.label) + '</button>';
      }).join('') + '</div>' +
      '<textarea id="hfNote" rows="2" placeholder="یادداشتِ آزاد (اختیاری)…" style="margin-top:10px">' + escapeHtml(entry ? entry.note : '') + '</textarea>' +
      '<button type="button" class="btn btn-primary btn-sm" id="hfSaveBtn" style="margin-top:10px">' + icon('checkCirc') + ' ذخیره‌ی بازخورد</button>';

    onView('.hp-hf-mood-btn', 'click', function (e) {
      var wasActive = e.currentTarget.classList.contains('active');
      container.querySelectorAll('.hp-hf-mood-btn').forEach(function (b) { b.classList.remove('active'); });
      if (!wasActive) e.currentTarget.classList.add('active');
    });
    onView('.hp-hf-trait-chip', 'click', function (e) { e.currentTarget.classList.toggle('active'); });
    qs('hfSaveBtn').addEventListener('click', function () {
      var moodBtn = container.querySelector('.hp-hf-mood-btn.active');
      var traitBtns = container.querySelectorAll('.hp-hf-trait-chip.active');
      var form = {
        mood: moodBtn ? moodBtn.getAttribute('data-mood') : '',
        traits: Array.prototype.map.call(traitBtns, function (b) { return b.getAttribute('data-trait'); }),
        note: qs('hfNote').value.trim()
      };
      api('homeFeedback', 'saveHomeFeedback', { studentId: studentId, dateStr: dateStr, form: form }).then(function (res) {
        toast(res.message || (res.success ? 'ذخیره شد' : 'خطا'), res.success ? 'success' : 'error');
      }).catch(function (err) { toast(err.message || 'خطا', 'error'); });
    });
  }

  /* ============================================================
   *  دانش‌آموزان
   * ============================================================ */
  var studentsFilter = { search: '', status: 'all' };

  ROUTES.students = function (view) { renderStudents(view); };

  function renderStudents(view) {
    var canWrite = STATE.session.role === 'Founder' || STATE.session.role === 'Manager';
    var list = STATE.students.filter(function (s) {
      if (studentsFilter.status !== 'all' && s.status !== studentsFilter.status) return false;
      if (studentsFilter.search) {
        var hay = (s.fullName + ' ' + s.parentName + ' ' + (s.nationalId || '')).toLowerCase();
        if (hay.indexOf(studentsFilter.search.toLowerCase()) === -1) return false;
      }
      return true;
    });

    view.innerHTML =
      '<div class="section-head"><div><h1>دانش‌آموزان</h1><p>' + fa(STATE.students.length) + ' دانش‌آموز ثبت‌شده</p></div><div class="spacer"></div>' +
        (canWrite ? '<button class="btn btn-primary" id="btnAddStudent">' + icon('plus') + ' افزودن دانش‌آموز</button>' : '') +
      '</div>' +
      '<div class="toolbar">' +
        '<div class="search-box">' + icon('search') + '<input type="text" id="stuSearch" placeholder="جستجوی نام دانش‌آموز، ولی یا کد ملی…" value="' + escapeHtml(studentsFilter.search) + '"></div>' +
        '<select class="select-chip" id="stuStatus">' +
          '<option value="all"' + (studentsFilter.status === 'all' ? ' selected' : '') + '>همه وضعیت‌ها</option>' +
          '<option value="Active"' + (studentsFilter.status === 'Active' ? ' selected' : '') + '>فعال</option>' +
          '<option value="Inactive"' + (studentsFilter.status === 'Inactive' ? ' selected' : '') + '>غیرفعال</option>' +
        '</select>' +
        '<div class="spacer"></div>' +
      '</div>' +
      '<div class="card"><div class="table-wrap">' +
        (list.length ? renderStudentsTable(list, canWrite) : emptyState('users', 'دانش‌آموزی یافت نشد', 'فیلتر را تغییر دهید یا دانش‌آموز جدیدی ثبت کنید.')) +
      '</div></div>';

    qs('stuSearch').addEventListener('input', function (e) { studentsFilter.search = e.target.value; renderStudents(view); });
    qs('stuStatus').addEventListener('change', function (e) { studentsFilter.status = e.target.value; renderStudents(view); });
    onView('[data-debt-student]', 'click', function (e) { openStudentDebtQuickView(e.currentTarget.getAttribute('data-debt-student')); });
    if (canWrite) {
      qs('btnAddStudent').addEventListener('click', openAddStudentModal);
      onView('[data-edit-student]', 'click', function (e) { openEditStudentModal(e.currentTarget.getAttribute('data-edit-student')); });
      onView('[data-growth-student]', 'click', function (e) { openStudentGrowthModal(e.currentTarget.getAttribute('data-growth-student')); });
      onView('[data-toggle-student]', 'click', function (e) { toggleStudentStatus(e.currentTarget.getAttribute('data-toggle-student')); });
      onView('[data-reset-student]', 'click', function (e) { resetStudentPassword(e.currentTarget.getAttribute('data-reset-student')); });
    }
  }

  /* مانده‌حسابِ سریع — همان چیزی که با کلیک روی بجِ بدهکاری در فایلِ گوگل‌اسکریپت باز می‌شود */
  function openStudentDebtQuickView(studentId) {
    var s = STATE.students.filter(function (x) { return String(x.id) === String(studentId); })[0];
    openModal({
      title: s ? escapeHtml(s.fullName) : 'مانده حساب',
      subtitle: 'خلاصه‌ی وضعیتِ مالیِ دانش‌آموز',
      body: '<div id="sdBody"><div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div></div>'
    });
    api('finance', 'getStudentFinanceDetail', { studentId: studentId }).then(function (res) {
      var body = qs('sdBody');
      if (!body) return;
      if (!res.success) { body.innerHTML = emptyState('wallet', 'خطا', res.message || ''); return; }
      body.innerHTML =
        '<div class="finance-balance-strip">' +
          '<div class="fd-balance-item"><span>شهریه کل</span><b>' + money(res.totalCharged) + '</b></div>' +
          '<div class="fd-balance-item"><span>پرداختی</span><b class="fd-green">' + money(res.totalPaid) + '</b></div>' +
          '<div class="fd-balance-item"><span>مانده</span><b class="' + (res.balance > 0 ? 'fd-coral' : 'fd-green') + '">' + money(res.balance) + '</b></div>' +
        '</div>' +
        '<div style="margin-top:14px">' + (res.charges.length ? res.charges.map(function (c) {
          return '<div class="finance-history-row"><div><b>' + escapeHtml(c.title) + '</b><span>سررسید: ' + (c.dueDateJ ? fa(c.dueDateJ) : '—') + '</span></div><b>' + money(c.amount) + '</b></div>';
        }).join('') : emptyState('wallet', 'شهریه‌ای ثبت نشده', '')) + '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>بستن</button>' +
        '<button type="button" class="btn btn-primary" id="sdGotoBtn">رفتن به بخش مالی</button></div>';
      qs('sdGotoBtn').addEventListener('click', function () {
        closeModal();
        location.hash = '#/finance';
      });
    }).catch(function (err) {
      var body = qs('sdBody');
      if (body) body.innerHTML = emptyState('wallet', 'خطا در ارتباط با سرور', err.message || '');
    });
  }

  /* پرونده‌ی رشدِ دانش‌آموز از داخلِ لیستِ دانش‌آموزان — فقط نمایش (ویرایش مثلِ قبل مخصوصِ معلمِ همان کلاس است) */
  function openStudentGrowthModal(studentId) {
    var s = STATE.students.filter(function (x) { return String(x.id) === String(studentId); })[0];
    openModal({
      title: 'پرونده رشد — ' + (s ? escapeHtml(s.fullName) : ''),
      wide: true,
      body: '<div id="stuGrowthBody"></div>'
    });
    loadGrowthProfile(qs('stuGrowthBody'), studentId, false);
  }

  function renderStudentsTable(list, canWrite) {
    return '<table class="data-table"><thead><tr>' +
      '<th>دانش‌آموز</th><th>کلاس</th><th>ولی</th><th>تماس</th><th>مانده حساب</th><th>وضعیت</th>' + (canWrite ? '<th></th>' : '') +
      '</tr></thead><tbody>' +
      list.map(function (s) {
        var allergyBadge = s.allergies ? '<span class="allergy-alert-badge" title="حساسیت/آلرژی: ' + escapeHtml(s.allergies) + '">⚠️ آلرژی</span>' : '';
        return '<tr' + (s.allergies ? ' class="roster-row-allergy"' : '') + '>' +
          '<td><div class="cell-name">' + avatarHtml(s.fullName, s.imageUrl) + '<div class="t"><b>' + escapeHtml(s.fullName) + allergyBadge + '</b><small class="num-ltr">' + escapeHtml(s.nationalId) + '</small></div></div></td>' +
          '<td>' + escapeHtml(s.className) + '</td>' +
          '<td>' + escapeHtml(s.parentName) + '</td>' +
          '<td class="num-ltr" style="text-align:right">' + escapeHtml(s.parentPhone) + '</td>' +
          '<td>' + debtBadge(s) + '</td>' +
          '<td>' + statusBadge(s.status) + '</td>' +
          (canWrite ? '<td><div class="row-actions">' +
            '<button class="btn btn-icon btn-ghost" title="ویرایش" data-edit-student="' + s.id + '">' + icon('pencil') + '</button>' +
            '<button class="btn btn-icon btn-ghost" title="پرونده رشد" data-growth-student="' + s.id + '">' + icon('sprout') + '</button>' +
            '<button class="btn btn-icon btn-ghost" title="بازنشانی رمز ولی" data-reset-student="' + s.id + '">' + icon('key') + '</button>' +
            '<button class="btn btn-icon btn-ghost" title="' + (s.status === 'Active' ? 'غیرفعال‌سازی' : 'فعال‌سازی') + '" data-toggle-student="' + s.id + '">' + icon('power') + '</button>' +
          '</div></td>' : '') +
        '</tr>';
      }).join('') + '</tbody></table>';
  }

  function classOptionsHtml(selectedId) {
    return STATE.classes.map(function (c) {
      return '<option value="' + c.id + '"' + (String(c.id) === String(selectedId) ? ' selected' : '') + '>' + escapeHtml(c.name) + '</option>';
    }).join('');
  }

  function sectionTitle(iconName, label) {
    return '<div class="hp-form-section-title">' + icon(iconName) + '<span>' + escapeHtml(label) + '</span></div>';
  }

  function openAddStudentModal() {
    openModal({
      title: 'افزودن دانش‌آموز جدید',
      subtitle: 'اطلاعات دانش‌آموز و ولی او را کامل کنید. حساب کاربری ولی به‌صورت خودکار ساخته می‌شود.',
      wide: true,
      body:
        '<form id="studentForm">' +
          photoPickerHtml('f_photoFile', 'f_photoPreview', 'عکس دانش‌آموز') +
          sectionTitle('users', 'مشخصات دانش‌آموز') +
          '<div class="field-row"><div class="field"><label>نام و نام‌خانوادگی دانش‌آموز *</label><input type="text" id="f_fullName" required></div>' +
          '<div class="field"><label>کد ملی دانش‌آموز *</label><input type="text" id="f_nationalId" class="num-ltr" required></div></div>' +
          '<div class="field-row"><div class="field"><label>تاریخ تولد</label><input type="hidden" id="f_birthDate" data-jsel></div>' +
          '<div class="field"><label>کلاس *</label><select id="f_classId" required><option value="">انتخاب کنید</option>' + classOptionsHtml() + '</select></div></div>' +
          '<div class="field-row3"><div class="field"><label>جنسیت</label><select id="f_gender"><option value="">—</option><option value="Male">پسر</option><option value="Female">دختر</option></select></div>' +
          '<div class="field"><label>تابعیت</label><input type="text" id="f_nationality" placeholder="ایرانی"></div>' +
          '<div class="field"><label>محل تولد</label><input type="text" id="f_birthPlace"></div></div>' +

          sectionTitle('userTie', 'اطلاعاتِ سجلی (اختیاری — برای مدارک/سیدا)') +
          '<div class="field-row"><div class="field"><label>نام پدر</label><input type="text" id="f_fatherName"></div>' +
          '<div class="field"><label>نام مادر</label><input type="text" id="f_motherName"></div></div>' +
          '<div class="field-row3"><div class="field"><label>شماره شناسنامه</label><input type="text" id="f_birthCertNo" class="num-ltr"></div>' +
          '<div class="field"><label>سریال شناسنامه</label><input type="text" id="f_birthCertSerial" class="num-ltr"></div>' +
          '<div class="field"><label>محل صدور</label><input type="text" id="f_issuePlace"></div></div>' +
          '<div class="field-row3"><div class="field"><label>تلفن منزل</label><input type="text" id="f_homePhone" class="num-ltr"></div>' +
          '<div class="field"><label>کد پستی</label><input type="text" id="f_postalCode" class="num-ltr"></div>' +
          '<div class="field"><label>نشانی</label><input type="text" id="f_address"></div></div>' +

          sectionTitle('phone', 'مشخصات ولی') +
          '<div class="field-row"><div class="field"><label>نام ولی *</label><input type="text" id="f_parentName" required></div>' +
          '<div class="field"><label>کد ملی ولی *</label><input type="text" id="f_parentNationalId" class="num-ltr" required></div></div>' +
          '<div class="field"><label>شماره تماس ولی *</label><input type="tel" id="f_parentPhone" class="num-ltr" required></div>' +

          sectionTitle('sprout', 'یادداشت‌های مراقبتی') +
          '<div class="field-row"><div class="field"><label>حساسیت/آلرژی</label><input type="text" id="f_allergies"></div>' +
          '<div class="field"><label>یادداشت</label><input type="text" id="f_notes"></div></div>' +

          sectionTitle('wallet', 'شهریه') +
          '<div class="field-row3">' +
            '<div class="field"><label>مبلغ شهریه (تومان) *</label><input type="number" id="f_tuitionAmount" class="num-ltr" required></div>' +
            '<div class="field"><label>عنوان شهریه</label><input type="text" id="f_tuitionTitle" placeholder="شهریه ثبت‌نام"></div>' +
            '<div class="field"><label>تعداد اقساط</label><input type="number" id="f_installmentCount" class="num-ltr" value="1" min="1" max="24"></div>' +
          '</div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary" id="studentSubmitBtn">ثبت دانش‌آموز</button></div>' +
        '</form>'
    });
    var photo = wirePhotoPicker('f_photoFile', 'f_photoPreview', '');
    qs('studentForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = qs('studentSubmitBtn'); btn.disabled = true; btn.textContent = 'در حال ثبت…';
      api('manager', 'addStudent', {
        fullName: qs('f_fullName').value.trim(), nationalId: qs('f_nationalId').value.trim(),
        birthDate: qs('f_birthDate').value, classId: qs('f_classId').value,
        parentName: qs('f_parentName').value.trim(), parentNationalId: qs('f_parentNationalId').value.trim(),
        parentPhone: qs('f_parentPhone').value.trim(), allergies: qs('f_allergies').value.trim(),
        notes: qs('f_notes').value.trim(), tuitionAmount: qs('f_tuitionAmount').value,
        tuitionTitle: qs('f_tuitionTitle').value.trim(), installmentCount: qs('f_installmentCount').value,
        imageUrl: photo.url,
        gender: qs('f_gender').value, nationality: qs('f_nationality').value.trim(),
        birthPlace: qs('f_birthPlace').value.trim(), fatherName: qs('f_fatherName').value.trim(),
        motherName: qs('f_motherName').value.trim(), birthCertNo: qs('f_birthCertNo').value.trim(),
        birthCertSerial: qs('f_birthCertSerial').value.trim(), issuePlace: qs('f_issuePlace').value.trim(),
        homePhone: qs('f_homePhone').value.trim(), postalCode: qs('f_postalCode').value.trim(),
        address: qs('f_address').value.trim()
      }).then(function (res) {
        btn.disabled = false; btn.textContent = 'ثبت دانش‌آموز';
        if (!res.success) return modalMsg(res.message || 'خطا در ثبت دانش‌آموز');
        closeModal();
        toast(res.message, 'success');
        if (res.credentials || res.studentId) showCredentialsModal(res.credentials || null, res);
        refreshBootstrap().then(function () { route(); });
      }).catch(function (err) { btn.disabled = false; btn.textContent = 'ثبت دانش‌آموز'; modalMsg(err.message); });
    });
  }

  /**
   * پنجره‌ی بعد از ثبت: اطلاعاتِ ورود (فقط برای ولیِ جدید) + دکمه‌ی دریافتِ قرارداد.
   * دکمه دقیقاً همان PDFِ بخشِ «قراردادها» را می‌سازد (contracts/generateStudentContractsPdf)؛
   * پیش‌نمایشِ جداگانه‌ای وجود ندارد تا دو نسخه‌ی متفاوت از یک قرارداد دیده نشود.
   * ctx = پاسخِ addStudent: { studentId, student? }
   */
  function showCredentialsModal(cred, ctx) {
    var sid = ctx && (ctx.studentId || (ctx.student && ctx.student.id));
    function copyBtn(v) { return '<button type="button" class="cred-copy" data-copy="' + escapeHtml(v) + '" aria-label="کپی">' + icon('clipboard') + '</button>'; }
    function row(label, v) { return '<div class="cred-row"><span>' + label + '</span><b class="num-ltr nid">' + escapeHtml(v) + '</b>' + copyBtn(v) + '</div>'; }
    setTimeout(function () {
      openModal({
        title: sid ? 'ثبت انجام شد' : 'اطلاعات ورود آماده شد',
        subtitle: cred ? 'این اطلاعات را در اختیار ' + escapeHtml(cred.forWhom || 'کاربر') + ' قرار دهید (فقط یک‌بار نمایش داده می‌شود).' : 'دانش‌آموز به حسابِ موجودِ ولی متصل شد.',
        body:
          (cred ? '<div class="cred-box cred-grid">' + row('نام کاربری', cred.username) + (cred.password ? row('رمز اولیه', cred.password) : '') + '</div>' : '') +
          (cred && cred.password ? '<p class="cred-hint">رمز اولیه همان کد ملی است؛ کاربر در اولین ورود باید رمز جدید بگذارد.</p>' : '') +
          (sid ? '<div class="cred-contract"><span class="cred-contract-ic">' + icon('scroll') + '</span><div><b>قراردادِ ثبت‌نام</b><small>همان PDFِ بخشِ «قراردادها» — برای چاپ و امضا</small></div>' +
            '<button type="button" class="btn btn-primary" id="ctrGet">' + icon('download') + ' دریافت قرارداد</button></div>' : '') +
          '<div class="modal-actions cred-actions"><button type="button" class="btn ' + (sid ? 'btn-outline' : 'btn-primary') + '" data-close-modal>متوجه شدم</button></div>',
        onMount: function (ov) {
          ov.addEventListener('click', function (e) {
            var c = e.target.closest('[data-copy]'); if (!c) return;
            var v = c.getAttribute('data-copy'); try { navigator.clipboard.writeText(v); toast('کپی شد.', 'success'); } catch (x) { toast('کپی نشد؛ دستی کپی کنید.', 'error'); }
          });
          var get = ov.querySelector('#ctrGet'); if (!get || !sid) return;
          get.addEventListener('click', function () {
            var b = this, old = b.innerHTML; b.disabled = true; b.innerHTML = icon('hourglass') + ' در حال ساخت PDF…';
            api('contracts', 'generateStudentContractsPdf', { studentId: sid, initialPassword: (cred && cred.password) || undefined }).then(function (r) {
              b.disabled = false; b.innerHTML = old;
              if (!r || !r.success) return toast((r && r.message) || 'خطا در ساختِ قرارداد', 'error');
              openGeneratedDocument(r.contract);
            }).catch(function (err) { b.disabled = false; b.innerHTML = old; toast(err.message || 'خطا در ساختِ قرارداد', 'error'); });
          });
        }
      });
    }, 150);
  }

  function openEditStudentModal(id) {
    var s = STATE.students.filter(function (x) { return String(x.id) === String(id); })[0];
    if (!s) return;
    var v = function (x) { return escapeHtml(x || ''); };
    openModal({
      title: 'ویرایش اطلاعات دانش‌آموز',
      subtitle: 'کد ملی دانش‌آموز پس از ثبت قابل‌تغییر نیست.',
      wide: true,
      body:
        '<form id="studentEditForm">' +
          photoPickerHtml('e_photoFile', 'e_photoPreview', 'عکس دانش‌آموز', s.fullName, s.imageUrl) +
          sectionTitle('users', 'مشخصات دانش‌آموز') +
          '<div class="field-row"><div class="field"><label>نام و نام‌خانوادگی *</label><input type="text" id="e_fullName" value="' + v(s.fullName) + '" required></div>' +
          '<div class="field"><label>کد ملی (غیرقابل‌تغییر)</label><input type="text" class="num-ltr" value="' + v(s.nationalId) + '" disabled></div></div>' +
          '<div class="field-row"><div class="field"><label>تاریخ تولد</label><input type="hidden" id="e_birthDate" data-jsel value="' + v(s.birthDate) + '"></div>' +
          '<div class="field"><label>کلاس *</label><select id="e_classId">' + classOptionsHtml(s.classId) + '</select></div></div>' +
          '<div class="field-row3"><div class="field"><label>جنسیت</label><select id="e_gender"><option value="">—</option><option value="Male"' + (s.gender === 'Male' ? ' selected' : '') + '>پسر</option><option value="Female"' + (s.gender === 'Female' ? ' selected' : '') + '>دختر</option></select></div>' +
          '<div class="field"><label>تابعیت</label><input type="text" id="e_nationality" value="' + v(s.nationality) + '"></div>' +
          '<div class="field"><label>محل تولد</label><input type="text" id="e_birthPlace" value="' + v(s.birthPlace) + '"></div></div>' +

          sectionTitle('userTie', 'اطلاعاتِ سجلی (اختیاری — برای مدارک/سیدا)') +
          '<div class="field-row"><div class="field"><label>نام پدر</label><input type="text" id="e_fatherName" value="' + v(s.fatherName) + '"></div>' +
          '<div class="field"><label>نام مادر</label><input type="text" id="e_motherName" value="' + v(s.motherName) + '"></div></div>' +
          '<div class="field-row3"><div class="field"><label>شماره شناسنامه</label><input type="text" id="e_birthCertNo" class="num-ltr" value="' + v(s.birthCertNo) + '"></div>' +
          '<div class="field"><label>سریال شناسنامه</label><input type="text" id="e_birthCertSerial" class="num-ltr" value="' + v(s.birthCertSerial) + '"></div>' +
          '<div class="field"><label>محل صدور</label><input type="text" id="e_issuePlace" value="' + v(s.issuePlace) + '"></div></div>' +
          '<div class="field-row3"><div class="field"><label>تلفن منزل</label><input type="text" id="e_homePhone" class="num-ltr" value="' + v(s.homePhone) + '"></div>' +
          '<div class="field"><label>کد پستی</label><input type="text" id="e_postalCode" class="num-ltr" value="' + v(s.postalCode) + '"></div>' +
          '<div class="field"><label>نشانی</label><input type="text" id="e_address" value="' + v(s.address) + '"></div></div>' +

          sectionTitle('phone', 'مشخصات ولی') +
          '<div class="field-row"><div class="field"><label>نام ولی *</label><input type="text" id="e_parentName" value="' + v(s.parentName) + '" required></div>' +
          '<div class="field"><label>شماره تماس ولی *</label><input type="tel" id="e_parentPhone" class="num-ltr" value="' + v(s.parentPhone) + '" required></div></div>' +

          sectionTitle('sprout', 'یادداشت‌های مراقبتی') +
          '<div class="field-row"><div class="field"><label>حساسیت/آلرژی</label><input type="text" id="e_allergies" value="' + v(s.allergies) + '"></div>' +
          '<div class="field"><label>یادداشت</label><input type="text" id="e_notes" value="' + v(s.notes) + '"></div></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ذخیره تغییرات</button></div>' +
        '</form>'
    });
    var photo = wirePhotoPicker('e_photoFile', 'e_photoPreview', s.imageUrl);
    qs('studentEditForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('manager', 'updateStudent', {
        studentId: s.id, fullName: qs('e_fullName').value.trim(), classId: qs('e_classId').value,
        birthDate: qs('e_birthDate').value, parentName: qs('e_parentName').value.trim(),
        parentPhone: qs('e_parentPhone').value.trim(), allergies: qs('e_allergies').value.trim(), notes: qs('e_notes').value.trim(),
        imageUrl: photo.url,
        gender: qs('e_gender').value, nationality: qs('e_nationality').value.trim(),
        birthPlace: qs('e_birthPlace').value.trim(), fatherName: qs('e_fatherName').value.trim(),
        motherName: qs('e_motherName').value.trim(), birthCertNo: qs('e_birthCertNo').value.trim(),
        birthCertSerial: qs('e_birthCertSerial').value.trim(), issuePlace: qs('e_issuePlace').value.trim(),
        homePhone: qs('e_homePhone').value.trim(), postalCode: qs('e_postalCode').value.trim(),
        address: qs('e_address').value.trim()
      }).then(function (res) {
        if (!res.success) return modalMsg(res.message || 'خطا در ذخیره‌سازی');
        closeModal(); toast(res.message, 'success');
        refreshBootstrap().then(function () { route(); });
      }).catch(function (err) { modalMsg(err.message); });
    });
  }

  function toggleStudentStatus(id) {
    api('manager', 'toggleStudentStatus', { studentId: id }).then(function (res) {
      if (!res.success) return toast(res.message || 'خطا', 'error');
      toast(res.message, 'success');
      refreshBootstrap().then(function () { route(); });
    }).catch(function (err) { toast(err.message, 'error'); });
  }
  function resetStudentPassword(id) {
    api('manager', 'resetStudentParentPassword', { studentId: id }).then(function (res) {
      toast(res.message || (res.success ? 'انجام شد' : 'خطا'), res.success ? 'success' : 'error');
      if (res.credentials) showCredentialsModal(res.credentials);
    }).catch(function (err) { toast(err.message, 'error'); });
  }

  /* ============================================================
   *  معلمان
   * ============================================================ */
  ROUTES.teachers = function (view) { renderTeachers(view); };

  function renderTeachers(view) {
    var canWrite = STATE.session.role === 'Founder' || STATE.session.role === 'Manager';
    var list = STATE.teachers;
    view.innerHTML =
      '<div class="section-head"><div><h1>معلمان</h1><p>' + fa(list.length) + ' معلم ثبت‌شده</p></div><div class="spacer"></div>' +
        (canWrite ? '<button class="btn btn-primary" id="btnAddTeacher">' + icon('userPlus') + ' افزودن معلم</button>' : '') +
      '</div>' +
      '<div class="class-grid">' +
        (list.length ? list.map(function (t) { return teacherCard(t, canWrite); }).join('') : emptyState('userTie', 'هنوز معلمی ثبت نشده', '')) +
      '</div>';
    if (canWrite) {
      qs('btnAddTeacher').addEventListener('click', openAddTeacherModal);
      onView('[data-edit-teacher]', 'click', function (e) { openEditTeacherModal(e.currentTarget.getAttribute('data-edit-teacher')); });
      onView('[data-toggle-teacher]', 'click', function (e) { toggleTeacherStatus(e.currentTarget.getAttribute('data-toggle-teacher')); });
      onView('[data-reset-teacher]', 'click', function (e) { resetTeacherPassword(e.currentTarget.getAttribute('data-reset-teacher')); });
    }
  }

  function teacherCard(t, canWrite) {
    return '<div class="hp-class-card" style="border-top-color:var(--lavender)">' +
      '<div style="display:flex;align-items:center;gap:10px">' + avatarHtml(t.fullName, t.imageUrl, 'lg') +
        '<div><h3>' + escapeHtml(t.fullName) + '</h3><div class="meta">' + escapeHtml(t.specialty || 'بدون تخصص ثبت‌شده') + '</div></div></div>' +
      '<div class="meta">' + icon('layers') + ' ' + escapeHtml(t.className) + '</div>' +
      '<div class="meta num-ltr" style="justify-content:flex-start">' + icon('phone') + ' ' + escapeHtml(t.phone) + '</div>' +
      '<div class="foot">' + statusBadge(t.status) + '<div style="flex:1"></div>' +
        (canWrite ? '<button class="btn btn-icon btn-ghost" title="ویرایش" data-edit-teacher="' + t.id + '">' + icon('pencil') + '</button>' +
          '<button class="btn btn-icon btn-ghost" title="بازنشانی رمز" data-reset-teacher="' + t.id + '">' + icon('key') + '</button>' +
          '<button class="btn btn-icon btn-ghost" title="فعال/غیرفعال" data-toggle-teacher="' + t.id + '">' + icon('power') + '</button>' : '') +
      '</div>' +
    '</div>';
  }

  function openAddTeacherModal() {
    openModal({
      title: 'افزودن معلم جدید',
      body:
        '<form id="teacherForm">' +
          photoPickerHtml('t_photoFile', 't_photoPreview', 'عکس معلم') +
          '<div class="field"><label>نام و نام‌خانوادگی *</label><input type="text" id="t_fullName" required></div>' +
          '<div class="field-row"><div class="field"><label>کد ملی *</label><input type="text" id="t_nationalId" class="num-ltr" required></div>' +
          '<div class="field"><label>شماره تماس *</label><input type="tel" id="t_phone" class="num-ltr" required></div></div>' +
          '<div class="field-row"><div class="field"><label>کلاس *</label><select id="t_classId" required><option value="">انتخاب کنید</option>' + classOptionsHtml() + '</select></div>' +
          '<div class="field"><label>تخصص</label><input type="text" id="t_specialty" placeholder="مثلاً کاردستی، موسیقی"></div></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary" id="teacherSubmitBtn">ثبت معلم</button></div>' +
        '</form>'
    });
    var photo = wirePhotoPicker('t_photoFile', 't_photoPreview', '');
    qs('teacherForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = qs('teacherSubmitBtn'); btn.disabled = true; btn.textContent = 'در حال ثبت…';
      api('manager', 'addTeacher', {
        fullName: qs('t_fullName').value.trim(), nationalId: qs('t_nationalId').value.trim(),
        phone: qs('t_phone').value.trim(), classId: qs('t_classId').value, specialty: qs('t_specialty').value.trim(),
        imageUrl: photo.url
      }).then(function (res) {
        btn.disabled = false; btn.textContent = 'ثبت معلم';
        if (!res.success) return modalMsg(res.message || 'خطا در ثبت معلم');
        closeModal(); toast(res.message, 'success');
        if (res.credentials) showCredentialsModal(res.credentials);
        refreshBootstrap().then(function () { route(); });
      }).catch(function (err) { btn.disabled = false; btn.textContent = 'ثبت معلم'; modalMsg(err.message); });
    });
  }

  function openEditTeacherModal(id) {
    var t = STATE.teachers.filter(function (x) { return String(x.id) === String(id); })[0];
    if (!t) return;
    openModal({
      title: 'ویرایش اطلاعات معلم',
      body:
        '<form id="teacherEditForm">' +
          photoPickerHtml('et_photoFile', 'et_photoPreview', 'عکس معلم', t.fullName, t.imageUrl) +
          '<div class="field"><label>نام و نام‌خانوادگی *</label><input type="text" id="et_fullName" value="' + escapeHtml(t.fullName) + '" required></div>' +
          '<div class="field-row"><div class="field"><label>شماره تماس *</label><input type="tel" id="et_phone" class="num-ltr" value="' + escapeHtml(t.phone) + '" required></div>' +
          '<div class="field"><label>کلاس</label><select id="et_classId">' + classOptionsHtml(t.classId) + '</select></div></div>' +
          '<div class="field"><label>تخصص</label><input type="text" id="et_specialty" value="' + escapeHtml(t.specialty || '') + '"></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ذخیره تغییرات</button></div>' +
        '</form>'
    });
    var photo = wirePhotoPicker('et_photoFile', 'et_photoPreview', t.imageUrl);
    qs('teacherEditForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('manager', 'updateTeacher', {
        teacherId: t.id, fullName: qs('et_fullName').value.trim(), phone: qs('et_phone').value.trim(),
        classId: qs('et_classId').value, specialty: qs('et_specialty').value.trim(), imageUrl: photo.url
      }).then(function (res) {
        if (!res.success) return modalMsg(res.message || 'خطا در ذخیره‌سازی');
        closeModal(); toast(res.message, 'success');
        refreshBootstrap().then(function () { route(); });
      }).catch(function (err) { modalMsg(err.message); });
    });
  }

  function toggleTeacherStatus(id) {
    api('manager', 'toggleTeacherStatus', { teacherId: id }).then(function (res) {
      if (!res.success) return toast(res.message || 'خطا', 'error');
      toast(res.message, 'success');
      refreshBootstrap().then(function () { route(); });
    }).catch(function (err) { toast(err.message, 'error'); });
  }
  function resetTeacherPassword(id) {
    api('manager', 'resetTeacherPassword', { teacherId: id }).then(function (res) {
      toast(res.message || (res.success ? 'انجام شد' : 'خطا'), res.success ? 'success' : 'error');
      if (res.credentials) showCredentialsModal(res.credentials);
    }).catch(function (err) { toast(err.message, 'error'); });
  }

  /* ============================================================
   *  کلاس‌ها
   * ============================================================ */
  ROUTES.classes = function (view) { renderClasses(view); };

  function renderClasses(view) {
    var canWrite = STATE.session.role === 'Founder' || STATE.session.role === 'Manager';
    var list = STATE.classes;
    view.innerHTML =
      '<div class="section-head"><div><h1>کلاس‌ها</h1><p>' + fa(list.length) + ' کلاس فعال</p></div><div class="spacer"></div>' +
        (canWrite ? '<button class="btn btn-primary" id="btnAddClass">' + icon('plus') + ' افزودن کلاس</button>' : '') +
      '</div>' +
      '<div class="class-grid">' +
        (list.length ? list.map(function (c) { return classCard(c, canWrite); }).join('') : emptyState('layers', 'هنوز کلاسی ثبت نشده', '')) +
      '</div>';
    if (canWrite) {
      qs('btnAddClass').addEventListener('click', openAddClassModal);
      onView('[data-edit-class]', 'click', function (e) { openEditClassModal(e.currentTarget.getAttribute('data-edit-class')); });
    }
  }

  function classCard(c, canWrite) {
    var pct = c.capacity ? Math.min(100, Math.round((c.studentCount / c.capacity) * 100)) : 0;
    return '<div class="hp-class-card">' +
      '<h3>' + escapeHtml(c.name) + '</h3>' +
      '<div class="meta">' + icon('userTie') + ' ' + escapeHtml(c.teacherName) + '</div>' +
      '<div><div class="meta"><span>ظرفیت</span><div style="flex:1"></div><b>' + fa(c.studentCount) + ' / ' + fa(c.capacity) + '</b></div>' +
        '<div class="cap-track"><div class="cap-fill" style="width:' + pct + '%"></div></div></div>' +
      '<div class="foot">' + (canWrite ? '<button class="btn btn-sm btn-outline" data-edit-class="' + c.id + '">' + icon('pencil') + ' ویرایش و تخصیص معلم</button>' : '<span></span>') + '</div>' +
    '</div>';
  }

  function teacherOptionsHtml(selectedId) {
    var opts = '<option value="">بدون معلم</option>';
    STATE.teachers.forEach(function (t) { opts += '<option value="' + t.id + '"' + (String(t.id) === String(selectedId) ? ' selected' : '') + '>' + escapeHtml(t.fullName) + '</option>'; });
    return opts;
  }

  function openAddClassModal() {
    openModal({
      title: 'افزودن کلاس جدید',
      body:
        '<form id="classForm">' +
          '<div class="field"><label>نام کلاس *</label><input type="text" id="c_name" required></div>' +
          '<div class="field"><label>ظرفیت</label><input type="number" id="c_capacity" class="num-ltr" value="15" min="1"></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ثبت کلاس</button></div>' +
        '</form>'
    });
    qs('classForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('classes', 'addClass', { name: qs('c_name').value.trim(), capacity: qs('c_capacity').value }).then(function (res) {
        if (!res.success) return modalMsg(res.message || 'خطا در ثبت کلاس');
        closeModal(); toast(res.message, 'success');
        refreshBootstrap().then(function () { route(); });
      }).catch(function (err) { modalMsg(err.message); });
    });
  }

  function openEditClassModal(id) {
    var c = STATE.classes.filter(function (x) { return String(x.id) === String(id); })[0];
    if (!c) return;
    openModal({
      title: 'ویرایش کلاس',
      body:
        '<form id="classEditForm">' +
          '<div class="field"><label>نام کلاس *</label><input type="text" id="ec_name" value="' + escapeHtml(c.name) + '" required></div>' +
          '<div class="field"><label>ظرفیت</label><input type="number" id="ec_capacity" class="num-ltr" value="' + Number(c.capacity || 0) + '" min="1"></div>' +
          '<div class="field"><label>معلم مسئول</label><select id="ec_teacherId">' + teacherOptionsHtml(c.teacherId) + '</select></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-danger" id="deleteClassBtn">حذف کلاس</button><button type="submit" class="btn btn-primary">ذخیره تغییرات</button></div>' +
        '</form>'
    });
    qs('classEditForm').addEventListener('submit', function (e) {
      e.preventDefault();
      Promise.all([
        api('classes', 'updateClass', { classId: c.id, name: qs('ec_name').value.trim(), capacity: qs('ec_capacity').value }),
        api('classes', 'assignClassTeacher', { classId: c.id, teacherId: qs('ec_teacherId').value })
      ]).then(function (results) {
        var fail = results.filter(function (r) { return !r.success; })[0];
        if (fail) return modalMsg(fail.message || 'خطا در ذخیره‌سازی');
        closeModal(); toast('کلاس با موفقیت به‌روزرسانی شد.', 'success');
        refreshBootstrap().then(function () { route(); });
      }).catch(function (err) { modalMsg(err.message); });
    });
    qs('deleteClassBtn').addEventListener('click', function () {
      if (!confirm('آیا از حذف کلاس «' + c.name + '» مطمئن هستید؟')) return;
      api('classes', 'deleteClass', { classId: c.id }).then(function (res) {
        if (!res.success) return modalMsg(res.message || 'خطا در حذف کلاس');
        closeModal(); toast(res.message, 'success');
        refreshBootstrap().then(function () { route(); });
      }).catch(function (err) { modalMsg(err.message); });
    });
  }

  /* ============================================================
   *  مدیریت مالی
   * ============================================================ */
  ROUTES.finance = function (view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری اطلاعات مالی…</div>';
    api('finance', 'getFinanceOverview', {}).then(function (res) {
      if (!res.success) { view.innerHTML = emptyState('wallet', 'خطا در دریافت اطلاعات مالی', res.message || ''); return; }
      STATE.financeOverview = res;
      renderFinance(view);
    }).catch(function (err) { view.innerHTML = emptyState('wallet', 'خطا', err.message); });
  };

  var financeFilter = { status: 'all' };

  function renderFinance(view) {
    var data = STATE.financeOverview;
    var sum = data.summary || {};
    var list = (data.students || []).filter(function (s) { return financeFilter.status === 'all' || s.status === financeFilter.status; });

    view.innerHTML =
      '<div class="kpi-grid">' +
        kpiCard('wallet', 'c-primary', money(sum.totalCharged), 'مجموع شهریه‌های صادرشده') +
        kpiCard('checkCirc', 'c-green', money(sum.totalPaid), 'مجموع دریافتی') +
        kpiCard('hourglass', 'c-coral', money(sum.totalOutstanding), 'مانده طلب مجموعه') +
        kpiCard('users', 'c-gold', fa(sum.debtCount), 'دانش‌آموز بدهکار') +
      '</div>' +
      '<div class="toolbar" style="margin-top:18px">' +
        '<div class="pill-tabs" id="finTabs">' +
          pillTab('all', 'همه', financeFilter.status) + pillTab('debt', 'بدهکار', financeFilter.status) +
          pillTab('partial', 'پرداخت جزئی', financeFilter.status) + pillTab('paid', 'تسویه', financeFilter.status) +
        '</div><div class="spacer"></div>' +
        '<button class="btn btn-primary btn-sm" id="btnRecordPayment">' + icon('plus') + ' ثبت پرداخت</button>' +
        '<button class="btn btn-outline btn-sm" id="btnAddCharge">' + icon('plus') + ' ثبت شهریه</button>' +
        '<button class="btn btn-outline btn-sm" id="btnBulkCharge">' + icon('users') + ' شارژِ گروهی</button>' +
      '</div>' +
      '<div class="card"><div class="table-wrap">' +
        (list.length ? '<table class="data-table"><thead><tr><th>دانش‌آموز</th><th>کلاس</th><th>مجموع شهریه</th><th>پرداخت‌شده</th><th>مانده</th><th>وضعیت</th></tr></thead><tbody>' +
          list.map(function (s) {
            return '<tr><td><div class="cell-name"><div class="t"><b>' + escapeHtml(s.fullName) + '</b><small>' + escapeHtml(s.parentName) + '</small></div></div></td>' +
              '<td>' + escapeHtml(s.className) + '</td>' +
              '<td class="num-ltr" style="text-align:right">' + money(s.totalCharged) + '</td>' +
              '<td class="num-ltr" style="text-align:right">' + money(s.totalPaid) + '</td>' +
              '<td class="num-ltr" style="text-align:right;font-weight:800;color:' + (s.balance > 0 ? 'var(--ink-danger)' : 'var(--green)') + '">' + money(s.balance) + '</td>' +
              '<td>' + financeBadge(s.status) + '</td></tr>';
          }).join('') + '</tbody></table>' : emptyState('wallet', 'موردی یافت نشد', '')) +
      '</div></div>';

    onView('#finTabs button', 'click', function (e) { financeFilter.status = e.currentTarget.getAttribute('data-val'); renderFinance(view); });
    qs('btnRecordPayment').addEventListener('click', openRecordPaymentModal);
    qs('btnAddCharge').addEventListener('click', openAddChargeModal);
    qs('btnBulkCharge').addEventListener('click', openBulkChargeModal);
    hxAnimate(view);
  }
  function pillTab(val, label, current) {
    return '<button class="pill-tab' + (current === val ? ' active' : '') + '" data-val="' + val + '">' + label + '</button>';
  }
  function studentOptionsHtml() {
    return STATE.students.map(function (s) { return '<option value="' + s.id + '">' + escapeHtml(s.fullName) + ' — ' + escapeHtml(s.className) + '</option>'; }).join('');
  }
  function openRecordPaymentModal() {
    openModal({
      title: 'ثبت پرداخت جدید',
      body:
        '<form id="paymentForm">' +
          '<div class="field"><label>دانش‌آموز *</label><select id="p_studentId" required><option value="">انتخاب کنید</option>' + studentOptionsHtml() + '</select></div>' +
          '<div class="field-row"><div class="field"><label>مبلغ (تومان) *</label><input type="number" id="p_amount" class="num-ltr" required></div>' +
          '<div class="field"><label>روش پرداخت</label><select id="p_method"><option value="نقدی">نقدی</option><option value="کارت به کارت">کارت به کارت</option><option value="آنلاین">آنلاین</option></select></div></div>' +
          '<div class="field"><label>توضیح</label><input type="text" id="p_note"></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ثبت پرداخت</button></div>' +
        '</form>'
    });
    qs('paymentForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('finance', 'addPayment', {
        studentId: qs('p_studentId').value, amount: qs('p_amount').value,
        method: qs('p_method').value, note: qs('p_note').value.trim()
      }).then(function (res) {
        if (!res.success) return modalMsg(res.message || 'خطا در ثبت پرداخت');
        closeModal(); toast(res.message, 'success'); route();
      }).catch(function (err) { modalMsg(err.message); });
    });
  }
  function openAddChargeModal() {
    openModal({
      title: 'ثبت شهریه جدید',
      body:
        '<form id="chargeForm">' +
          '<div class="field"><label>دانش‌آموز *</label><select id="c2_studentId" required><option value="">انتخاب کنید</option>' + studentOptionsHtml() + '</select></div>' +
          '<div class="field-row"><div class="field"><label>عنوان *</label><input type="text" id="c2_title" placeholder="شهریه ماهانه" required></div>' +
          '<div class="field"><label>مبلغ (تومان) *</label><input type="number" id="c2_amount" class="num-ltr" required></div></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ثبت شهریه</button></div>' +
        '</form>'
    });
    qs('chargeForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('finance', 'addTuitionCharge', { studentId: qs('c2_studentId').value, title: qs('c2_title').value.trim(), amount: qs('c2_amount').value })
        .then(function (res) {
          if (!res.success) return modalMsg(res.message || 'خطا در ثبت شهریه');
          closeModal(); toast(res.message, 'success'); route();
        }).catch(function (err) { modalMsg(err.message); });
    });
  }

  /* ---------------- شارژِ گروهیِ شهریه  (پورتِ BulkCharges.gs) ---------------- */
  function openBulkChargeModal() {
    openModal({
      title: 'شارژِ گروهیِ شهریه',
      body:
        '<form id="bulkChargeForm">' +
          '<div class="field-row"><div class="field"><label>عنوان *</label><input type="text" id="bc_title" placeholder="اردوی بهاره" required></div>' +
          '<div class="field"><label>مبلغِ هرنفر (تومان) *</label><input type="number" id="bc_amount" class="num-ltr" required></div></div>' +
          '<div class="field"><label>سررسید (اختیاری)</label><input type="text" id="bc_dueDate" data-jdate="j"></div>' +
          '<div class="field"><label>مشمولین *</label><select id="bc_target">' +
            '<option value="students">دانش‌آموزانِ انتخابی</option><option value="class">یک کلاسِ کامل</option><option value="school">کلِ مجموعه</option>' +
          '</select></div>' +
          '<div class="field" id="bc_classWrap" style="display:none"><label>کلاس</label><select id="bc_classId">' + classOptionsHtml() + '</select></div>' +
          '<div class="field" id="bc_studentsWrap"><label>دانش‌آموزان</label><div id="bc_studentsList" class="bc-student-list"><div class="loading-block"><div class="spinner"></div></div></div></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ثبتِ شارژ</button></div>' +
        '</form>' +
        '<div style="text-align:center;margin-top:12px"><a href="#" id="viewBulkHistoryLink" style="font-size:11.5px;color:var(--ink-soft)">مشاهده‌ی تاریخچه‌ی شارژهای گروهیِ اخیر</a></div>',
      onMount: function () {
        api('bulkCharges', 'getActiveStudentsForBulkCharge', {}).then(function (res) {
          var wrap = qs('bc_studentsList');
          if (!res.success || !(res.students || []).length) { wrap.innerHTML = emptyState('users', 'دانش‌آموزی یافت نشد', ''); return; }
          wrap.innerHTML = res.students.map(function (s) {
            return '<label class="bc-student-row"><input type="checkbox" value="' + s.id + '"><span>' + escapeHtml(s.fullName) + '</span><small>' + escapeHtml(s.className) + '</small></label>';
          }).join('');
        });
        var targetSel = qs('bc_target');
        function refreshTargetUI() {
          qs('bc_classWrap').style.display = targetSel.value === 'class' ? '' : 'none';
          qs('bc_studentsWrap').style.display = targetSel.value === 'students' ? '' : 'none';
        }
        targetSel.addEventListener('change', refreshTargetUI);
        refreshTargetUI();
        qs('viewBulkHistoryLink').addEventListener('click', function (e) { e.preventDefault(); openBulkChargeHistoryModal(); });
        qs('bulkChargeForm').addEventListener('submit', function (e) {
          e.preventDefault();
          var targetType = targetSel.value;
          var form = { title: qs('bc_title').value.trim(), amount: qs('bc_amount').value, dueDate: qs('bc_dueDate').value.trim(), targetType: targetType };
          if (targetType === 'class') form.classId = qs('bc_classId').value;
          if (targetType === 'students') {
            form.studentIds = Array.prototype.slice.call(qs('bc_studentsList').querySelectorAll('input:checked')).map(function (i) { return i.value; });
          }
          api('bulkCharges', 'addBulkTuitionCharge', { form: form }).then(function (res) {
            if (!res.success) return modalMsg(res.message || 'خطا در ثبتِ شارژِ گروهی');
            closeModal(); toast(res.message, 'success'); route();
          }).catch(function (err) { modalMsg(err.message); });
        });
      }
    });
  }

  function openBulkChargeHistoryModal() {
    openModal({
      title: 'تاریخچه‌ی شارژهای گروهی',
      body: '<div id="bulkHistoryBody"><div class="loading-block"><div class="spinner"></div></div></div>',
      onMount: function () {
        api('bulkCharges', 'listBulkCharges', {}).then(function (res) {
          var wrap = qs('bulkHistoryBody');
          if (!res.success || !(res.charges || []).length) { wrap.innerHTML = emptyState('wallet', 'شارژِ گروهی‌ای ثبت نشده', ''); return; }
          wrap.innerHTML = res.charges.map(function (c) {
            return '<div class="simple-list-item"><div class="kpi-icon c-gold" style="width:36px;height:36px;flex:0 0 36px;border-radius:11px">' + icon('users') + '</div>' +
              '<div><div class="li-title">' + escapeHtml(c.title) + '</div><div class="li-sub">' + escapeHtml(c.targetLabel) + ' · ' + money(c.amount) + ' هرنفر · ' + escapeHtml(c.createdByName) + '</div></div>' +
              '<div class="li-spacer"></div><span class="li-sub num-ltr">' + jd(c.createdAt) + '</span></div>';
          }).join('');
        });
      }
    });
  }

  /* ============================================================
   *  شهریه‌ی من — پورتِ سمتِ ولیِ Finance.gs + Installments.gs + Payments.gs
   * ============================================================ */
  var myFinanceStudentId = '';

  ROUTES.myfinance = function (view) {
    if (STATE.session.role !== 'Parent') return renderComingSoon(view, 'شهریه‌ی من', 'این بخش فقط برای اولیا در دسترس است.');
    renderMyFinance(view);
  };

  function renderMyFinance(view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    api('finance', 'getMyChildrenFinanceSummary', myFinanceStudentId ? { detailStudentId: myFinanceStudentId } : {}).then(function (res) {
      if (!res.success) { view.innerHTML = emptyState('wallet', 'خطا', res.message || ''); return; }
      var children = res.children || [];
      myFinanceStudentId = (res.detail && res.detail.studentId) || (children[0] && children[0].id) || '';
      renderMyFinanceBody(view, res);
    }).catch(function (err) { view.innerHTML = emptyState('wallet', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  function renderMyFinanceBody(view, res) {
    var children = res.children || [];
    var fam = res.family || {};
    var detail = res.detail || {};
    var switcherHtml = children.length > 1 ? '<div class="pd-child-switch">' + children.map(function (c) {
      return '<button type="button" class="pd-child-chip' + (c.id === myFinanceStudentId ? ' active' : '') + '" data-child="' + c.id + '">' + avatarHtml(c.fullName, c.imageUrl, 'sm') + '<span>' + escapeHtml(c.fullName) + '</span></button>';
    }).join('') + '</div>' : '';

    view.innerHTML =
      '<div class="section-head"><div><h1>شهریه‌ی من</h1><p>وضعیتِ مالی، اقساط و پرداخت‌های فرزندتان</p></div></div>' +
      (children.length > 1 ?
        '<div class="kpi-grid" style="margin-bottom:14px">' +
          kpiCard('wallet', 'c-primary', money(fam.totalCharged), 'مجموعِ شهریه‌ی خانواده') +
          kpiCard('checkCirc', 'c-green', money(fam.totalPaid), 'مجموعِ پرداختی') +
          kpiCard('hourglass', 'c-coral', money(fam.totalDebt), 'مجموعِ مانده') +
        '</div>' : '') +
      switcherHtml + '<div id="myFinBody"></div>';

    onView('.pd-child-chip', 'click', function (e) { myFinanceStudentId = e.currentTarget.getAttribute('data-child'); renderMyFinance(view); });
    renderMyFinanceDetail(qs('myFinBody'), detail, children, view);
    hxAnimate(view);
  }

  function paymentRequestBadge(status) {
    var map = { Pending: ['badge-gold', 'در انتظارِ تایید'], Approved: ['badge-green', 'تاییدشده'], Rejected: ['badge-coral', 'ردشده'] };
    var m = map[status] || ['badge-gray', status];
    return '<span class="badge ' + m[0] + '">' + m[1] + '</span>';
  }

  function renderMyFinanceDetail(body, detail, children, view) {
    if (!body) return;
    if (!detail || !detail.studentId) { body.innerHTML = emptyState('wallet', 'اطلاعاتِ مالی یافت نشد', ''); return; }
    var studentId = detail.studentId;
    var childInfo = children.filter(function (c) { return c.id === studentId; })[0] || {};
    var charges = detail.charges || [];
    var payments = detail.payments || [];

    body.innerHTML =
      '<div class="card card-pad" style="margin-bottom:16px">' +
        '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">' +
          avatarHtml(childInfo.fullName || '', childInfo.imageUrl || '') +
          '<div><div class="li-title" style="font-size:15px">' + escapeHtml(childInfo.fullName || '') + '</div><div class="li-sub">' + escapeHtml(childInfo.className || '') + '</div></div>' +
          '<div style="flex:1"></div>' + financeBadge(detail.status) +
        '</div>' +
        '<div class="kpi-grid" style="margin-top:16px">' +
          kpiCard('wallet', 'c-primary', money(detail.totalCharged), 'مجموعِ شهریه') +
          kpiCard('checkCirc', 'c-green', money(detail.totalPaid), 'پرداخت‌شده') +
          kpiCard('hourglass', detail.balance > 0 ? 'c-coral' : 'c-green', money(Math.max(detail.balance, 0)), 'مانده') +
        '</div>' +
        '<div style="text-align:left;margin-top:14px"><button type="button" class="btn btn-primary btn-sm" id="btnPayRequest">' + icon('plus') + ' ثبتِ درخواستِ پرداخت</button></div>' +
      '</div>' +
      '<div class="hp-dash-grid">' +
        '<div class="card"><div class="card-head"><h2>ریزِ شهریه‌ها</h2></div><div class="table-wrap">' +
          (charges.length ? '<table class="data-table"><thead><tr><th>عنوان</th><th>مبلغ</th><th>سررسید</th></tr></thead><tbody>' +
            charges.map(function (c) { return '<tr><td>' + escapeHtml(c.title) + '</td><td class="num-ltr">' + money(c.amount) + '</td><td>' + escapeHtml(c.dueDate || '—') + '</td></tr>'; }).join('') + '</tbody></table>'
            : emptyState('wallet', 'شهریه‌ای ثبت نشده', '')) +
        '</div></div>' +
        '<div class="card"><div class="card-head"><h2>تاریخچه‌ی پرداخت‌ها</h2></div><div class="table-wrap">' +
          (payments.length ? '<table class="data-table"><thead><tr><th>تاریخ</th><th>مبلغ</th><th>روش</th></tr></thead><tbody>' +
            payments.map(function (p) { return '<tr><td>' + escapeHtml(p.date) + '</td><td class="num-ltr">' + money(p.amount) + '</td><td>' + escapeHtml(p.method || '—') + '</td></tr>'; }).join('') + '</tbody></table>'
            : emptyState('wallet', 'پرداختی ثبت نشده', '')) +
        '</div></div>' +
      '</div>' +
      '<div class="card" style="margin-top:16px"><div class="card-head"><h2>جدولِ اقساط / سررسیدها</h2></div><div id="myFinInstallments" class="loading-block"><div class="spinner"></div></div></div>' +
      '<div class="card" style="margin-top:16px"><div class="card-head"><h2>درخواست‌های پرداختِ من</h2></div><div id="myFinRequests"><div class="loading-block"><div class="spinner"></div></div></div></div>';

    qs('btnPayRequest').addEventListener('click', function () { openPaymentRequestModal(studentId, view); });

    api('installments', 'getMyInstallmentSchedule', { studentId: studentId }).then(function (res) {
      var host = qs('myFinInstallments');
      if (!host) return;
      if (!res.success) { host.innerHTML = emptyState('calendar', 'خطا', res.message || ''); return; }
      var items = res.items || [];
      var statusMap = { paid: ['badge-green', 'پرداخت‌شده'], partial: ['badge-gold', 'جزئی'], unpaid: ['badge-coral', 'پرداخت‌نشده'] };
      host.innerHTML = items.length ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>عنوان</th><th>مبلغ</th><th>پرداخت‌شده</th><th>سررسید</th><th>وضعیت</th></tr></thead><tbody>' +
        items.map(function (it) {
          var sm = statusMap[it.status] || ['badge-gray', it.status];
          return '<tr><td>' + fa(it.seq) + '</td><td>' + escapeHtml(it.title) + '</td><td class="num-ltr">' + money(it.amount) + '</td><td class="num-ltr">' + money(it.paidAmount) + '</td>' +
            '<td>' + escapeHtml(it.dueDateLabel) + (it.daysPast > 0 && it.status !== 'paid' ? ' <span class="badge badge-coral" style="margin-inline-start:6px">' + fa(it.daysPast) + ' روز تاخیر</span>' : '') + '</td>' +
            '<td><span class="badge ' + sm[0] + '">' + sm[1] + '</span></td></tr>';
        }).join('') + '</tbody></table></div>' : emptyState('calendar', 'هیچ قسط/سررسیدی ثبت نشده', '');
    }).catch(function (err) { var h = qs('myFinInstallments'); if (h) h.innerHTML = emptyState('calendar', 'خطا در ارتباط با سرور', err.message || ''); });

    api('payments', 'getMyPaymentRequests', { studentId: studentId }).then(function (res) {
      var host = qs('myFinRequests');
      if (!host) return;
      if (!res.success) { host.innerHTML = emptyState('wallet', 'خطا', res.message || ''); return; }
      var reqs = res.requests || [];
      host.innerHTML = reqs.length ? reqs.map(function (r) {
        return '<div class="simple-list-item"><div class="kpi-icon c-primary" style="width:36px;height:36px;flex:0 0 36px;border-radius:11px">' + icon('wallet') + '</div>' +
          '<div><div class="li-title">' + money(r.amount) + ' — ' + escapeHtml(r.methodLabel) + '</div><div class="li-sub">' + escapeHtml(r.submittedAt) + (r.reviewNote ? ' · ' + escapeHtml(r.reviewNote) : '') + '</div></div>' +
          '<div class="li-spacer"></div>' + paymentRequestBadge(r.status) + '</div>';
      }).join('') : emptyState('wallet', 'درخواستی ثبت نشده', '');
    }).catch(function (err) { var h = qs('myFinRequests'); if (h) h.innerHTML = emptyState('wallet', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  function openPaymentRequestModal(studentId, view) {
    openModal({ title: 'ثبتِ درخواستِ پرداخت', body: '<div class="loading-block"><div class="spinner"></div></div>' });
    api('payments', 'getPaymentSettings', {}).then(function (settings) {
      renderPaymentRequestForm(studentId, settings, view);
    }).catch(function (err) { modalMsg(err.message || 'خطا'); });
  }

  function renderPaymentRequestForm(studentId, settings, view) {
    var body = qs('modalBody');
    if (!body) return;
    var methodOptionsHtml = (settings.paypingEnabled ? '<option value="Online">پرداختِ آنلاین (درگاه)</option>' : '') + '<option value="CardToCard">کارت‌به‌کارت</option>';
    body.innerHTML =
      '<div class="field"><label>روشِ پرداخت</label><select id="pr_method">' + methodOptionsHtml + '</select></div>' +
      '<div class="field"><label>مبلغ (تومان) *</label><input type="number" id="pr_amount" class="num-ltr" required></div>' +
      '<div id="pr_cardWrap">' +
        (settings.cardNumber ? '<div class="form-msg show" style="background:var(--bg-soft);color:var(--ink)">شماره‌ی کارتِ مقصد: <b class="num-ltr">' + escapeHtml(settings.cardNumber) + '</b><br>به‌نامِ: ' + escapeHtml(settings.cardHolder || '') + (settings.bankName ? ' — ' + escapeHtml(settings.bankName) : '') + '</div>' : '') +
        '<div class="field"><label>کدِ پیگیریِ تراکنش (اگر رسید ندارید)</label><input type="text" id="pr_tracking" class="num-ltr"></div>' +
        '<div class="field"><label>عکسِ رسید (اگر کدِ پیگیری ندارید)</label><input type="file" id="pr_receiptFile" accept="image/*"><div id="pr_receiptPreview" style="margin-top:8px"></div></div>' +
      '</div>' +
      '<div class="field"><label>توضیح (اختیاری)</label><input type="text" id="pr_note"></div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="button" class="btn btn-primary" id="prSubmitBtn">ثبتِ درخواست</button></div>';

    var receiptState = { base64: '', mime: '' };
    var methodSel = qs('pr_method');
    function refreshMethodUI() { qs('pr_cardWrap').style.display = methodSel.value === 'CardToCard' ? '' : 'none'; }
    methodSel.addEventListener('change', refreshMethodUI);
    refreshMethodUI();

    var fileInput = qs('pr_receiptFile');
    if (fileInput) fileInput.addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      if (!/^image\//.test(f.type)) { toast('فقط فایلِ تصویری مجاز است.', 'error'); fileInput.value = ''; return; }
      if (f.size > 15 * 1024 * 1024) { toast('حجمِ تصویر باید کمتر از ۱۵ مگابایت باشد.', 'error'); fileInput.value = ''; return; }
      var reader = new FileReader();
      reader.onload = function () {
        receiptState.base64 = reader.result; receiptState.mime = f.type;
        qs('pr_receiptPreview').innerHTML = '<img src="' + reader.result + '" alt="پیش‌نمایشِ رسید" style="max-width:120px;border-radius:10px">';
      };
      reader.readAsDataURL(f);
    });

    qs('prSubmitBtn').addEventListener('click', function () {
      var method = methodSel.value;
      var amount = Number(qs('pr_amount').value);
      if (!amount || amount <= 0) return modalMsg('مبلغ را درست وارد کنید.');
      var btn = qs('prSubmitBtn');
      btn.disabled = true;
      if (method === 'Online') {
        api('payments', 'createPaypingPaymentRequest', { studentId: studentId, amount: amount }).then(function (res) {
          btn.disabled = false;
          if (!res.success) return modalMsg(res.message || 'خطا در اتصال به درگاه');
          window.location.href = res.url;
        }).catch(function (err) { btn.disabled = false; modalMsg(err.message || 'خطا'); });
        return;
      }
      var trackingRef = qs('pr_tracking').value.trim();
      if (!trackingRef && !receiptState.base64) { btn.disabled = false; return modalMsg('کدِ پیگیری یا عکسِ رسید را وارد کنید.'); }
      api('payments', 'submitTuitionPayment', {
        studentId: studentId, amount: amount, method: 'CardToCard', trackingRef: trackingRef,
        note: qs('pr_note').value.trim(), receiptBase64: receiptState.base64, receiptMime: receiptState.mime
      }).then(function (res) {
        btn.disabled = false;
        if (!res.success) return modalMsg(res.message || 'خطا در ثبتِ درخواست');
        closeModal(); toast(res.message, 'success');
        renderMyFinance(view);
      }).catch(function (err) { btn.disabled = false; modalMsg(err.message || 'خطا'); });
    });
  }

  /* ============================================================
   *  اخبار و اطلاعیه‌ها
   * ============================================================ */
  ROUTES.news = function (view) { renderNewsSection(view); };

  function renderNewsSection(view) {
    var list = STATE.news;
    view.innerHTML =
      '<div class="section-head"><div><h1>اخبار و اطلاعیه‌ها<span class="mx-count">' + fa(list.length) + '</span></h1><p>محتوایی که در صفحه‌ی اصلی سایت نمایش داده می‌شود</p></div><div class="spacer"></div>' +
        '<button class="btn btn-primary" id="btnAddNews">' + icon('plus') + ' خبر جدید</button></div>' +
      (list.length ? '<div class="mx-news-grid">' + list.map(newsCard).join('') + '</div>' : emptyState('news', 'هنوز خبری ثبت نشده', 'با دکمه‌ی «خبر جدید» شروع کنید.'));
    qs('btnAddNews').addEventListener('click', function () { openNewsModal(null); });
    onView('[data-edit-news]', 'click', function (e) { openNewsModal(e.currentTarget.getAttribute('data-edit-news')); });
    onView('[data-toggle-news]', 'click', function (e) { toggleNews(e.currentTarget.getAttribute('data-toggle-news')); });
    onView('[data-delete-news]', 'click', function (e) { deleteNews(e.currentTarget.getAttribute('data-delete-news')); });
  }
  function newsCard(n) {
    var pub = n.status === 'Published';
    var tone = { 'رویداد': 'sky', 'دستاورد': 'lilac' }[n.category] || '';
    return '<article class="mx-news">' +
      (n.imageUrls && n.imageUrls[0] ? '<div class="mx-news-img"><img src="' + escapeHtml(n.imageUrls[0]) + '" alt="" loading="lazy">' + (n.imageUrls.length > 1 ? '<span>+' + fa(n.imageUrls.length - 1) + '</span>' : '') + '</div>' : '') +
      '<div class="mx-news-top"><span class="mx-tag ' + tone + '">' + escapeHtml(n.category || 'اطلاعیه') + '</span>' +
        '<span class="mx-tag ' + (pub ? 'ok' : 'warn') + '"><i></i>' + (pub ? 'منتشرشده' : 'پیش‌نویس') + '</span></div>' +
      '<h3>' + escapeHtml(n.title) + '</h3>' +
      '<p>' + escapeHtml(n.content || '') + '</p>' +
      '<div class="mx-news-foot">' +
        '<button type="button" class="btn btn-icon btn-ghost" title="ویرایش" aria-label="ویرایش" data-edit-news="' + n.id + '">' + icon('pencil') + '</button>' +
        '<button type="button" class="btn btn-sm btn-soft" data-toggle-news="' + n.id + '">' + (pub ? 'بازگرداندن به پیش‌نویس' : 'انتشار') + '</button>' +
        '<div class="sp"></div>' +
        '<button type="button" class="btn btn-icon btn-ghost" title="حذف" aria-label="حذف" data-delete-news="' + n.id + '">' + icon('trash') + '</button>' +
      '</div></article>';
  }
  function openNewsModal(id) {
    var n = id ? STATE.news.filter(function (x) { return String(x.id) === String(id); })[0] : null;
    openModal({
      title: n ? 'ویرایش خبر' : 'خبر جدید',
      wide: true,
      body:
        '<form id="newsForm">' +
          '<div class="field"><label>عنوان *</label><input type="text" id="n_title" value="' + (n ? escapeHtml(n.title) : '') + '" required></div>' +
          '<div class="field-row"><div class="field"><label>دسته‌بندی</label><select id="n_category">' +
            ['اطلاعیه', 'رویداد', 'دستاورد'].map(function (c) { return '<option value="' + c + '"' + (n && n.category === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field"><label>وضعیت</label><select id="n_status"><option value="Published"' + (n && n.status === 'Published' ? ' selected' : '') + '>انتشار فوری</option><option value="Draft"' + (n && n.status === 'Draft' ? ' selected' : '') + '>پیش‌نویس</option></select></div></div>' +
          '<div class="field"><label>متن خبر *</label><textarea id="n_content" rows="5" required>' + (n ? escapeHtml(n.content) : '') + '</textarea></div>' +
          '<div class="field"><label>عکس خبر <small style="font-weight:500;color:var(--p-ink-3)">(اختیاری — تا ۴ عکس؛ عکسِ اول «کاور» است)</small></label><div class="nimgs" id="nImgs"></div><input type="file" id="nFile" accept="image/png,image/jpeg,image/webp" multiple hidden></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">' + (n ? 'ذخیره تغییرات' : 'ثبت خبر') + '</button></div>' +
        '</form>'
    });
    var nImgs = (n && n.imageUrls ? n.imageUrls.slice(0, 4) : []), nBusy = 0, N_MAX = 4;
    function paintImgs() {
      qs('nImgs').innerHTML = nImgs.map(function (u, i) {
        return '<div class="nimg"><img src="' + escapeHtml(u) + '" alt="">' +
          '<button type="button" class="nimg-x" data-nrm="' + i + '" aria-label="حذف عکس">' + icon('x') + '</button>' +
          (i === 0 ? '<span class="nimg-cover">کاور</span>' : '<button type="button" class="nimg-mk" data-ncover="' + i + '">کاور</button>') + '</div>';
      }).join('') + (nBusy ? '<div class="nimg busy"><div class="spinner"></div></div>' : '') +
        (nImgs.length + nBusy < N_MAX ? '<button type="button" class="nimg-add" id="nImgAdd">' + icon('plus') + '<span>افزودن عکس</span></button>' : '');
    }
    paintImgs();
    qs('nImgs').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'nImgAdd') return qs('nFile').click();
      if (b.hasAttribute('data-nrm')) { nImgs.splice(+b.getAttribute('data-nrm'), 1); paintImgs(); }
      if (b.hasAttribute('data-ncover')) { var i = +b.getAttribute('data-ncover'); nImgs.unshift(nImgs.splice(i, 1)[0]); paintImgs(); }
    });
    qs('nFile').addEventListener('change', function (e) {
      var files = Array.prototype.slice.call(e.target.files || [], 0, N_MAX - nImgs.length - nBusy); e.target.value = '';
      files.forEach(function (f) {
        nBusy++; paintImgs();
        (window.HanaImg ? window.HanaImg.downscale(f, { maxDim: 1280, quality: 0.82 }) : Promise.reject(new Error('ابزار تصویر بارگذاری نشده است.')))
          .then(function (o) { return api('uploads', 'uploadNewsImage', { base64Data: o.dataUrl, mimeType: o.mime }); })
          .then(function (r) { nBusy--; if (r.success) nImgs.push(r.url); else toast(r.message || 'آپلود عکس انجام نشد.', 'error'); paintImgs(); })
          .catch(function (err) { nBusy--; toast(err.message || 'آپلود عکس انجام نشد.', 'error'); paintImgs(); });
      });
    });
    qs('newsForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (nBusy) return modalMsg('کمی صبر کنید تا آپلودِ عکس تمام شود.');
      var body = { title: qs('n_title').value.trim(), category: qs('n_category').value, status: qs('n_status').value, content: qs('n_content').value.trim(), imageUrls: nImgs };
      var call = n ? api('news', 'updateNews', Object.assign({ newsId: n.id }, body)) : api('news', 'addNews', body);
      call.then(function (res) {
        if (!res.success) return modalMsg(res.message || 'خطا');
        closeModal(); toast(res.message, 'success');
        refreshBootstrap().then(function () { route(); });
      }).catch(function (err) { modalMsg(err.message); });
    });
  }
  function toggleNews(id) {
    api('news', 'toggleNewsStatus', { newsId: id }).then(function (res) {
      if (!res.success) return toast(res.message || 'خطا', 'error');
      toast(res.message, 'success');
      refreshBootstrap().then(function () { route(); });
    }).catch(function (err) { toast(err.message, 'error'); });
  }
  function deleteNews(id) {
    if (!confirm('این خبر حذف شود؟')) return;
    api('news', 'deleteNews', { newsId: id }).then(function (res) {
      if (!res.success) return toast(res.message || 'خطا', 'error');
      toast(res.message, 'success');
      refreshBootstrap().then(function () { route(); });
    }).catch(function (err) { toast(err.message, 'error'); });
  }

  /* ============================================================
   *  رسانه‌ی صفحه‌ی اول — عکسِ هیرو + سوییچِ «نمایشِ عمومی» روی آلبوم/گزارش‌ها
   * ============================================================ */
  ROUTES.sitemedia = function (view) { renderSiteMediaSection(view); };

  function renderSiteMediaSection(view) {
    view.innerHTML = '<div class="section-head"><div><h1>رسانه‌ی صفحه‌ی اول</h1>' +
      '<p>هرچه این‌جا «نمایشِ عمومی» را روشن کنید، به‌صورتِ رندوم در صفحه‌ی اولِ سایت دیده می‌شود</p></div></div>' +
      '<div id="smBody"><div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div></div>';

    api('siteMedia', 'getSiteMediaOverview', {}).then(function (res) {
      var body = qs('smBody');
      if (!res.success) { body.innerHTML = '<div class="empty-state">' + escapeHtml(res.message || 'خطا در دریافت اطلاعات') + '</div>'; return; }

      var heroSlots = res.heroImages || ['', '', '', '', ''];

      body.innerHTML =
        '<div class="hx-panel" style="margin-bottom:18px">' +
          '<div class="hx-panel-head"><h3>اسلایدِ عکسِ هیروی صفحه‌ی اول</h3><p>تا ۵ عکس؛ در صفحه‌ی اولِ سایت به‌صورتِ اسلایدی و خودکار جابه‌جا می‌شوند</p></div>' +
          '<div class="hx-panel-body" id="smHeroSlots" style="display:flex;gap:14px;flex-wrap:wrap">' +
            heroSlots.map(smHeroSlotHtml).join('') +
          '</div>' +
        '</div>' +
        '<div class="hx-panel" style="margin-bottom:18px">' +
          '<div class="hx-panel-head"><h3>آلبومِ کلاس‌ها</h3><p>عکس‌هایی که معلمان در آلبوم گذاشته‌اند — فقط موارد روشن وارد گالریِ رندومِ صفحه‌ی اول می‌شوند</p></div>' +
          '<div class="hx-panel-body flush">' +
            (res.albums.length ? res.albums.map(smAlbumRow).join('') : emptyState('image', 'هنوز عکسی در آلبوم نیست', '')) +
          '</div>' +
        '</div>' +
        '<div class="hx-panel">' +
          '<div class="hx-panel-head"><h3>گزارش‌های روزانه</h3><p>فقط گزارش‌های روشن، به‌صورتِ اسلایدی و همراه با نامِ دانش‌آموز در صفحه‌ی اول نمایش داده می‌شوند</p></div>' +
          '<div class="hx-panel-body flush">' +
            (res.reports.length ? res.reports.map(smReportRow).join('') : emptyState('clipboard', 'هنوز گزارشی ثبت نشده', '')) +
          '</div>' +
        '</div>';

      function wireHeroSlot(i) {
        var slotsWrap = qs('smHeroSlots');
        var slotEl = slotsWrap.children[i];
        var fileInput = slotEl.querySelector('[data-slot-file]');
        slotEl.querySelector('[data-slot-upload]').addEventListener('click', function () { fileInput.click(); });
        fileInput.addEventListener('change', function (e) {
          var f = e.target.files[0]; if (!f) return;
          var reader = new FileReader();
          reader.onload = function () {
            api('siteMedia', 'setHeroImage', { index: i, base64Data: reader.result, mimeType: f.type }).then(function (r) {
              if (!r.success) return toast(r.message || 'خطا در آپلود', 'error');
              toast('عکسِ جایگاهِ ' + (i + 1) + ' به‌روزرسانی شد.', 'success');
              slotsWrap.children[i].outerHTML = smHeroSlotHtml(r.url, i);
              wireHeroSlot(i);
            }).catch(function (err) { toast(err.message, 'error'); });
          };
          reader.readAsDataURL(f);
        });
        var removeBtn = slotEl.querySelector('[data-slot-remove]');
        if (removeBtn) removeBtn.addEventListener('click', function () {
          api('siteMedia', 'removeHeroImage', { index: i }).then(function (r) {
            if (!r.success) return toast(r.message || 'خطا در حذف', 'error');
            toast('عکسِ جایگاهِ ' + (i + 1) + ' حذف شد.', 'success');
            slotsWrap.children[i].outerHTML = smHeroSlotHtml('', i);
            wireHeroSlot(i);
          }).catch(function (err) { toast(err.message, 'error'); });
        });
      }
      heroSlots.forEach(function (_, i) { wireHeroSlot(i); });

      onView('[data-sm-album]', 'click', function (e) {
        var id = e.currentTarget.getAttribute('data-sm-album');
        api('album', 'toggleAlbumPublicVisible', { postId: id }).then(function (r) {
          if (!r.success) return toast(r.message || 'خطا', 'error');
          e.currentTarget.classList.toggle('on', r.publicVisible);
          toast(r.publicVisible ? 'برای نمایشِ عمومی روشن شد.' : 'از نمایشِ عمومی خارج شد.', 'success');
        }).catch(function (err) { toast(err.message, 'error'); });
      });
      onView('[data-sm-report]', 'click', function (e) {
        var id = e.currentTarget.getAttribute('data-sm-report');
        api('dailyReport', 'toggleReportPublicVisible', { reportId: id }).then(function (r) {
          if (!r.success) return toast(r.message || 'خطا', 'error');
          e.currentTarget.classList.toggle('on', r.publicVisible);
          toast(r.publicVisible ? 'برای نمایشِ عمومی روشن شد.' : 'از نمایشِ عمومی خارج شد.', 'success');
        }).catch(function (err) { toast(err.message, 'error'); });
      });
    }).catch(function (err) {
      qs('smBody').innerHTML = '<div class="empty-state">' + escapeHtml(err.message || 'خطا') + '</div>';
    });
  }

  function smHeroSlotHtml(url, i) {
    return '<div class="sm-hero-slot" style="width:112px;text-align:center">' +
      '<div class="sm-hero-preview" data-slot-preview="' + i + '" style="width:110px;height:110px;border-radius:14px;overflow:hidden;background:var(--paper-2);display:flex;align-items:center;justify-content:center;border:2px dashed var(--line)">' +
        (url ? '<img src="' + escapeHtml(url) + '" alt="" style="width:100%;height:100%;object-fit:cover">' : icon('image')) +
      '</div>' +
      '<input type="file" class="sm-hero-file" data-slot-file="' + i + '" accept="image/*" style="display:none">' +
      '<div style="display:flex;gap:4px;margin-top:8px">' +
        '<button class="btn btn-soft btn-sm sm-hero-upload" data-slot-upload="' + i + '" style="flex:1;padding:5px 4px;font-size:11px">' + icon('upload') + (url ? ' تعویض' : ' آپلود') + '</button>' +
        (url ? '<button class="btn btn-soft btn-sm sm-hero-remove" data-slot-remove="' + i + '" style="padding:5px 7px;font-size:11px" title="حذف">' + icon('trash') + '</button>' : '') +
      '</div>' +
      '<p style="font-size:10.5px;color:var(--ink-soft);margin-top:5px">جایگاه ' + (i + 1) + '</p>' +
    '</div>';
  }
  function smSwitch(on, attr, id) {
    return '<span class="sm-toggle' + (on ? ' on' : '') + '" ' + attr + '="' + id + '" role="switch" aria-checked="' + on + '"><i></i></span>';
  }
  function smAlbumRow(p) {
    return '<div class="sm-row">' +
      '<div class="sm-thumb">' + (p.imageUrl ? '<img src="' + escapeHtml(p.imageUrl) + '" alt="">' : icon('image')) + '</div>' +
      '<div class="sm-info"><b>' + escapeHtml(p.caption || 'بدونِ توضیح') + '</b><small>' + escapeHtml(p.teacherName || '') + ' · ' + escapeHtml(p.createdAt || '') + '</small></div>' +
      smSwitch(p.publicVisible, 'data-sm-album', p.id) +
    '</div>';
  }
  function smReportRow(r) {
    return '<div class="sm-row">' +
      '<div class="sm-thumb sm-thumb-icon">' + icon('clipboard') + '</div>' +
      '<div class="sm-info"><b>' + escapeHtml((r.note || '').slice(0, 60) || 'بدونِ یادداشت') + '</b><small>' + escapeHtml(r.date || '') + ' · دانش‌آموز: ' + escapeHtml(r.studentName || '') + ' (نامش در صفحه‌ی اول هم نمایش داده می‌شود)</small></div>' +
      smSwitch(r.publicVisible, 'data-sm-report', r.id) +
    '</div>';
  }

  /* ============================================================
   *  درخواست‌های ثبت‌نام
   * ============================================================ */
  ROUTES.enrollments = function (view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    api('enrollment', 'getEnrollmentsList', {}).then(function (res) {
      if (!res.success) { view.innerHTML = emptyState('inbox', 'خطا', res.message || ''); return; }
      STATE.enrollments = res.enrollments || [];
      renderEnrollments(view);
    }).catch(function (err) { view.innerHTML = emptyState('inbox', 'خطا', err.message); });
  };
  var STATUS_LABEL = { New: 'جدید', Contacted: 'در حال پیگیری', Closed: 'بسته‌شده' };
  function renderEnrollments(view) {
    var list = STATE.enrollments || [];
    view.innerHTML =
      '<div class="section-head"><div><h1>درخواست‌های ثبت‌نام</h1><p>' + fa(list.length) + ' درخواست از فرم سایت</p></div></div>' +
      '<div class="card"><div class="table-wrap">' +
        (list.length ? '<table class="data-table"><thead><tr><th>نام</th><th>تماس</th><th>دوره</th><th>توضیح</th><th>تاریخ</th><th>وضعیت</th></tr></thead><tbody>' +
          list.map(function (e) {
            return '<tr><td><b>' + escapeHtml(e.fullName) + '</b></td>' +
              '<td class="num-ltr" style="text-align:right">' + escapeHtml(e.phone) + '</td>' +
              '<td>' + escapeHtml(e.course) + '</td><td>' + escapeHtml(e.note || '—') + '</td>' +
              '<td>' + jd(e.submittedAt) + '</td>' +
              '<td><select class="select-chip" data-enroll-status="' + e.id + '">' +
                ['New', 'Contacted', 'Closed'].map(function (st) { return '<option value="' + st + '"' + (e.status === st ? ' selected' : '') + '>' + STATUS_LABEL[st] + '</option>'; }).join('') +
              '</select></td></tr>';
          }).join('') + '</tbody></table>' : emptyState('inbox', 'هنوز درخواستی ثبت نشده', '')) +
      '</div></div>';
    onView('[data-enroll-status]', 'change', function (e) {
      var id = e.currentTarget.getAttribute('data-enroll-status');
      api('enrollment', 'updateEnrollmentStatus', { enrollmentId: id, status: e.target.value }).then(function (res) {
        toast(res.message || (res.success ? 'به‌روزرسانی شد' : 'خطا'), res.success ? 'success' : 'error');
      }).catch(function (err) { toast(err.message, 'error'); });
    });
  }

  /* ============================================================
   *  قراردادها (پورتِ Contractpdfserver.gs)
   *  خروجیِ اندپوینت‌ها همیشه به‌شکلِ { filename, mime, base64|null, html } است:
   *  اگر موتورِ PDF روی سرور در دسترس باشد base64 پر است (PDF واقعی)،
   *  وگرنه فقط html (با اسکریپتِ چاپِ خودکار) برمی‌گردد — در هر دو حالت
   *  همین یک تابع، تحویلِ سند به کاربر را مدیریت می‌کند.
   * ============================================================ */
  function openGeneratedDocument(doc) {
    // تحویلِ واقعیِ سند (دانلودِ تضمین‌شده‌ی PDF) از این پس یک‌جا در panel-pdf.js انجام می‌شود
    return window.HanaPDF.deliver(doc, { toast: toast });
  }

  ROUTES.contracts = function (view) {
    var role = STATE.session.role;
    if (role === 'Founder' || role === 'Manager') return renderContractsOverview(view);
    if (role === 'Parent') return renderParentContracts(view);
    return renderComingSoon(view, 'قراردادها', 'این بخش برای نقش شما در دسترس نیست.');
  };

  function renderContractsOverview(view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    api('contracts', 'getContractsOverview', {}).then(function (res) {
      if (!res.success) { view.innerHTML = emptyState('scroll', 'خطا', res.message || ''); return; }
      var list = res.students || [];
      var s = res.summary || { totalActive: 0, fullySigned: 0, pending: 0 };
      view.innerHTML =
        '<div class="section-head"><div><h1>قراردادها</h1><p>وضعیتِ صدور و امضایِ قراردادِ ثبت‌نامِ دانش‌آموزان</p></div></div>' +
        '<div class="kpi-row">' +
          kpiCard('users', 'c-primary', fa(s.totalActive), 'دانش‌آموزِ فعال') +
          kpiCard('checkCirc', 'c-green', fa(s.fullySigned), 'قراردادِ امضاشده') +
          kpiCard('hourglass', 'c-gold', fa(s.pending), 'در انتظارِ امضا') +
        '</div>' +
        '<div class="card"><div class="table-wrap">' +
          (list.length ? '<table class="data-table"><thead><tr><th>دانش‌آموز</th><th>کلاس</th><th>شهریه</th><th>وضعیتِ قرارداد</th><th></th></tr></thead><tbody>' +
            list.map(function (st) {
              return '<tr><td>' + avatarHtml(st.fullName, st.imageUrl, 'sm') + '<b style="margin-right:8px">' + escapeHtml(st.fullName) + '</b></td>' +
                '<td>' + escapeHtml(st.className) + '</td>' +
                '<td>' + money(st.tuitionAmount) + '</td>' +
                '<td>' + (st.contractSigned ?
                  '<span class="badge badge-green">' + icon('checkCirc') + ' امضاشده — ' + fa(st.contractSignedAt || '') + '</span>' :
                  (st.status === 'Active' ? '<span class="badge badge-gold">در انتظارِ امضایِ ولی</span>' : '<span class="badge badge-gray">غیرفعال</span>')) + '</td>' +
                '<td><button class="btn btn-sm btn-outline" data-contract-reissue="' + st.id + '" data-contract-name="' + escapeHtml(st.fullName) + '">' + icon('scroll') + ' دریافتِ PDF</button></td></tr>';
            }).join('') + '</tbody></table>' : emptyState('scroll', 'دانش‌آموزی ثبت نشده', '')) +
        '</div></div>';
      hxAnimate(view);
      onView('[data-contract-reissue]', 'click', function (e) {
        var btn = e.currentTarget;
        var studentId = btn.getAttribute('data-contract-reissue');
        var originalHtml = btn.innerHTML;
        btn.disabled = true; btn.innerHTML = icon('hourglass') + ' در حالِ ساخت…';
        api('contracts', 'generateStudentContractsPdf', { studentId: studentId }).then(function (res2) {
          btn.disabled = false; btn.innerHTML = originalHtml;
          if (!res2.success) { toast(res2.message || 'خطا در ساختِ قرارداد', 'error'); return; }
          openGeneratedDocument(res2.contract);
          toast('قراردادِ ' + btn.getAttribute('data-contract-name') + ' آماده شد.', 'success');
        }).catch(function (err) { btn.disabled = false; btn.innerHTML = originalHtml; toast(err.message, 'error'); });
      });
    }).catch(function (err) { view.innerHTML = emptyState('scroll', 'خطا در ارتباط با سرور', err.message); });
  }

  var contractsStudentId = null;
  function renderParentContracts(view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاریِ فرزندان…</div>';
    api('parent', 'getParentChildrenList', {}).then(function (res) {
      var children = (res.success && res.children) || [];
      if (!children.length) { view.innerHTML = emptyState('scroll', 'فرزندی متصل نیست', (res && res.message) || ''); return; }
      if (!contractsStudentId || !children.some(function (c) { return c.id === contractsStudentId; })) contractsStudentId = children[0].id;
      var switcherHtml = children.length > 1 ? '<div class="pd-child-switch">' + children.map(function (c) {
        return '<button type="button" class="pd-child-chip' + (c.id === contractsStudentId ? ' active' : '') + '" data-child="' + c.id + '">' + avatarHtml(c.fullName, c.imageUrl, 'sm') + '<span>' + escapeHtml(c.fullName) + '</span></button>';
      }).join('') + '</div>' : '';
      view.innerHTML =
        hxHead('scroll', 't-lilac', 'قراردادِ من', 'وضعیتِ قراردادِ ثبت‌نام و امضایِ دیجیتال') +
        switcherHtml + '<div id="contractBody" class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
      onView('.pd-child-chip', 'click', function (e) { contractsStudentId = e.currentTarget.getAttribute('data-child'); renderParentContracts(view); });
      loadParentContractStatus(view.querySelector('#contractBody'), contractsStudentId);
    }).catch(function (err) { view.innerHTML = emptyState('scroll', 'خطا در ارتباط با سرور', err.message); });
  }

  function loadParentContractStatus(body, studentId) {
    if (!body) return;
    body.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    api('contracts', 'getMyContractsStatus', { studentId: studentId }).then(function (res) {
      if (!res.success) { body.innerHTML = emptyState('scroll', 'خطا', res.message || ''); return; }
      body.innerHTML =
        '<div class="hp-class-card" style="border-top-color:' + (res.contractSigned ? 'var(--green)' : 'var(--gold)') + ';max-width:460px">' +
          '<div class="meta">' + (res.contractSigned ? '<span class="badge badge-green">' + icon('checkCirc') + ' امضاشده</span>' : '<span class="badge badge-gold">در انتظارِ امضا</span>') + '</div>' +
          '<h3>' + escapeHtml(res.studentName) + '</h3>' +
          '<p style="font-size:13px;color:var(--ink-soft);margin:4px 0">شهریه: <b>' + escapeHtml(res.tuitionTitle) + '</b> — ' + money(res.tuitionAmount) + '</p>' +
          (res.hasInstallments ? '<p style="font-size:12px;color:var(--ink-soft);margin:0">این شهریه به‌صورتِ اقساطی تعریف شده و جدولِ کاملِ اقساط در متنِ قرارداد آمده است.</p>' : '') +
          (res.contractSigned ? '<p style="font-size:12px;color:var(--ink-soft);margin:6px 0 0">تاریخِ امضا: ' + fa(res.contractSignedAt || '—') + '</p>' : '') +
          (!res.hasMySignature ? '<div class="form-msg show error" style="margin-top:10px">پیش از امضا، باید از بخشِ «تنظیمات ← امضایِ من» تصویرِ امضای خود را ثبت کنید.</div>' : '') +
          '<div class="foot">' +
            (res.contractSigned ?
              '<button class="btn btn-sm btn-primary" data-contract-download="' + res.studentId + '">' + icon('scroll') + ' دانلودِ قرارداد</button>' :
              '<button class="btn btn-sm btn-primary" data-contract-sign="' + res.studentId + '"' + (!res.hasMySignature ? ' disabled' : '') + '>' + icon('checkCirc') + ' مطالعه، امضا و صدورِ قرارداد</button>') +
          '</div>' +
        '</div>';
      var signBtn = body.querySelector('[data-contract-sign]');
      if (signBtn) signBtn.addEventListener('click', function () {
        var orig = signBtn.innerHTML;
        signBtn.disabled = true; signBtn.innerHTML = icon('hourglass') + ' در حالِ صدور…';
        api('contracts', 'signMyChildContracts', { studentId: studentId }).then(function (r) {
          if (!r.success) {
            signBtn.disabled = false; signBtn.innerHTML = orig;
            toast(r.message || 'خطا', 'error');
            return;
          }
          toast(r.message || 'قرارداد امضا شد', 'success');
          openGeneratedDocument(r.contract);
          loadParentContractStatus(body, studentId);
        }).catch(function (err) { signBtn.disabled = false; signBtn.innerHTML = orig; toast(err.message, 'error'); });
      });
      var dlBtn = body.querySelector('[data-contract-download]');
      if (dlBtn) dlBtn.addEventListener('click', function () {
        var orig = dlBtn.innerHTML;
        dlBtn.disabled = true; dlBtn.innerHTML = icon('hourglass') + ' در حالِ آماده‌سازی…';
        api('contracts', 'downloadMyChildContractsPdf', { studentId: studentId }).then(function (r) {
          dlBtn.disabled = false; dlBtn.innerHTML = orig;
          if (!r.success) { toast(r.message || 'خطا', 'error'); return; }
          openGeneratedDocument(r.contract);
        }).catch(function (err) { dlBtn.disabled = false; dlBtn.innerHTML = orig; toast(err.message, 'error'); });
      });
    }).catch(function (err) { body.innerHTML = emptyState('scroll', 'خطا در ارتباط با سرور', err.message); });
  }

  /* ============================================================
   *  حساب‌های مدیر (فقط مؤسس)
   * ============================================================ */
  ROUTES.managers = function (view) {
    if (STATE.session.role !== 'Founder') return renderComingSoon(view, 'دسترسی محدود', 'این بخش فقط برای مؤسس مجموعه در دسترس است.');
    var list = STATE.managers || [];
    view.innerHTML =
      '<div class="section-head"><div><h1>حساب‌های مدیر</h1><p>' + fa(list.length) + ' حساب مدیر</p></div><div class="spacer"></div>' +
        '<button class="btn btn-primary" id="btnAddManager">' + icon('userPlus') + ' افزودن مدیر</button></div>' +
      '<div class="card"><div class="table-wrap">' +
        (list.length ? '<table class="data-table"><thead><tr><th>نام</th><th>نام کاربری</th><th>تاریخ ایجاد</th><th>وضعیت</th><th></th></tr></thead><tbody>' +
          list.map(function (m) {
            return '<tr><td><b>' + escapeHtml(m.fullName) + '</b></td><td class="num-ltr" style="text-align:right">' + escapeHtml(m.username) + '</td>' +
              '<td>' + jd(m.createdAt) + '</td><td>' + statusBadge(m.status) + '</td>' +
              '<td><div class="row-actions">' +
                '<button class="btn btn-icon btn-ghost" title="بازنشانی رمز" data-reset-manager="' + m.id + '">' + icon('key') + '</button>' +
                '<button class="btn btn-icon btn-ghost" title="فعال/غیرفعال" data-toggle-manager="' + m.id + '">' + icon('power') + '</button>' +
              '</div></td></tr>';
          }).join('') + '</tbody></table>' : emptyState('shield', 'هنوز مدیری ثبت نشده', '')) +
      '</div></div>';
    qs('btnAddManager').addEventListener('click', openAddManagerModal);
    onView('[data-reset-manager]', 'click', function (e) {
      api('founder', 'resetManagerPassword', { userId: e.currentTarget.getAttribute('data-reset-manager') }).then(function (res) {
        toast(res.message || (res.success ? 'انجام شد' : 'خطا'), res.success ? 'success' : 'error');
        if (res.credentials) showCredentialsModal(res.credentials);
      }).catch(function (err) { toast(err.message, 'error'); });
    });
    onView('[data-toggle-manager]', 'click', function (e) {
      api('founder', 'toggleManagerStatus', { userId: e.currentTarget.getAttribute('data-toggle-manager') }).then(function (res) {
        toast(res.message || (res.success ? 'انجام شد' : 'خطا'), res.success ? 'success' : 'error');
        refreshBootstrap().then(function () { route(); });
      }).catch(function (err) { toast(err.message, 'error'); });
    });
  };
  function openAddManagerModal() {
    openModal({
      title: 'افزودن مدیر جدید',
      body:
        '<form id="managerForm">' +
          '<div class="field"><label>نام و نام‌خانوادگی *</label><input type="text" id="m_fullName" required></div>' +
          '<div class="field"><label>کد ملی *</label><input type="text" id="m_nationalId" class="num-ltr" required></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">ثبت مدیر</button></div>' +
        '</form>'
    });
    qs('managerForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('founder', 'addManager', { fullName: qs('m_fullName').value.trim(), nationalId: qs('m_nationalId').value.trim() }).then(function (res) {
        if (!res.success) return modalMsg(res.message || 'خطا در ثبت مدیر');
        closeModal(); toast(res.message, 'success');
        if (res.credentials) showCredentialsModal(res.credentials);
        refreshBootstrap().then(function () { route(); });
      }).catch(function (err) { modalMsg(err.message); });
    });
  }

  /* ============================================================
   *  گزارش سیستم (فقط مؤسس)
   * ============================================================ */
  var LG_SEV = { danger: ['حساس', 'danger'], warning: ['توجه', 'warning'], success: ['موفق', 'success'], info: ['اطلاعاتی', 'info'] };
  var LG_CAT_ICON = { auth: 'shield', students: 'users', teachers: 'userTie', managers: 'userTie', classes: 'layers', finance: 'wallet', news: 'news', enrollment: 'inbox',
    attendance: 'calendar', profile: 'camera', database: 'box', consent: 'clipboard', album: 'image', settings: 'settings', messages: 'chat', reports: 'heart', growth: 'sprout', other: 'tag' };
  var lgState = { category: 'all', search: '', offset: 0, limit: 40 };

  function lgDayLabel(l) {
    try {
      var d = new Date(l.at);
      if (!isNaN(d.getTime())) {
        var today = new Date(), y = new Date(); y.setDate(y.getDate() - 1);
        var same = function (a, b) { return a.toDateString() === b.toDateString(); };
        if (same(d, today)) return 'امروز';
        if (same(d, y)) return 'دیروز';
        return d.toLocaleDateString('fa-IR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      }
    } catch (e) { /* ادامه با جایگزین */ }
    return jd(l.date);
  }
  function lgTime(l) {
    try { var d = new Date(l.at); if (!isNaN(d.getTime())) return d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }); } catch (e) { /* ادامه */ }
    return fa(String(l.time || '').slice(0, 5));
  }
  function lgRowHtml(l, i) {
    var sev = LG_SEV[l.severity] || LG_SEV.info;
    return '<li class="lg-row sev-' + sev[1] + ' sp-in" style="--i:' + Math.min(i, 10) + '">' +
      '<span class="lg-ic">' + icon(LG_CAT_ICON[l.category] || 'tag') + '</span>' +
      '<div class="lg-b"><div class="lg-top"><b>' + escapeHtml(l.actionLabel) + '</b><span class="lg-sev ' + sev[1] + '">' + sev[0] + '</span></div>' +
        (l.details ? '<p>' + escapeHtml(l.details) + '</p>' : '') +
        '<div class="lg-meta"><span>' + escapeHtml(l.actorName) + (l.actorRoleLabel ? ' · ' + escapeHtml(l.actorRoleLabel) : '') + '</span><time>' + lgTime(l) + '</time></div>' +
      '</div></li>';
  }
  function lgGroupHtml(list, startIdx) {
    var out = '', last = null;
    list.forEach(function (l, i) {
      var day = lgDayLabel(l);
      if (day !== last) { if (last !== null) out += '</ul>'; out += '<div class="lg-day">' + escapeHtml(day) + '</div><ul class="lg-list">'; last = day; }
      out += lgRowHtml(l, startIdx + i);
    });
    return out + (last !== null ? '</ul>' : '');
  }

  ROUTES.logs = function (view) {
    if (STATE.session.role !== 'Founder') return renderComingSoon(view, 'دسترسی محدود', 'این بخش فقط برای مؤسس مجموعه در دسترس است.');
    lgState = { category: 'all', search: '', offset: 0, limit: 40 };
    view.innerHTML = '<div class="sp">' +
      spHero('scroll', '', 'گزارش سیستم', 'ثبتِ همه‌ی رخدادهای مهم: ورود، ویرایش، حذف و تغییراتِ حساس') +
      '<div id="lgHead"></div><div id="lgBody">' + spSkel(4) + '</div></div>';
    lgLoad(view, true);
  };

  function lgLoad(view, reset) {
    var body = qs('lgBody'), head = qs('lgHead');
    if (!body) return;
    if (reset) { lgState.offset = 0; body.innerHTML = spSkel(4); }
    api('founder', 'getFounderLogs', { category: lgState.category, search: lgState.search, limit: lgState.limit, offset: lgState.offset }).then(function (res) {
      if (!res.success) { body.innerHTML = spEmpty('scroll', 'بارگذاریِ گزارش ناموفق بود', res.message || 'لطفاً دوباره تلاش کنید.'); return; }
      var list = res.logs || [], counts = res.counts || {}, labels = res.categoryLabels || {};
      if (reset) {
        var cats = Object.keys(counts).filter(function (k) { return k !== 'all'; }).sort(function (x, y) { return counts[y] - counts[x]; });
        head.innerHTML =
          '<div class="sp-bar">' + spSearchBox('lgSearch', 'جستجو در رخدادها، افراد و جزئیات…') + '</div>' +
          '<div class="sp-seg lg-cats" id="lgCats"><button type="button" data-lg-cat="all" class="' + (lgState.category === 'all' ? 'on' : '') + '">همه<i>' + fa(counts.all || 0) + '</i></button>' +
            cats.map(function (k) { return '<button type="button" data-lg-cat="' + k + '" class="' + (lgState.category === k ? 'on' : '') + '">' + escapeHtml(labels[k] || 'سایر') + '<i>' + fa(counts[k]) + '</i></button>'; }).join('') + '</div>';
        var si = qs('lgSearch'), tm;
        si.value = lgState.search;
        si.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(function () { lgState.search = si.value.trim(); lgLoad(view, true); }, 320); });
        qs('lgCats').addEventListener('click', function (e) {
          var b = e.target.closest('button[data-lg-cat]'); if (!b) return;
          lgState.category = b.getAttribute('data-lg-cat');
          Array.prototype.forEach.call(qs('lgCats').querySelectorAll('button'), function (x) { x.classList.toggle('on', x === b); });
          lgLoad(view, true);
        });
      }
      if (reset) {
        body.innerHTML = list.length ? '<div class="lg-wrap sp-card" id="lgWrap">' + lgGroupHtml(list, 0) + '</div>' +
          '<div class="lg-foot" id="lgFoot"></div>'
          : spEmpty('scroll', 'رخدادی پیدا نشد', lgState.search || lgState.category !== 'all' ? 'فیلتر یا عبارتِ جستجو را تغییر دهید.' : 'هنوز رخدادی ثبت نشده است.');
      } else {
        var wrap = qs('lgWrap'); if (wrap) wrap.insertAdjacentHTML('beforeend', lgGroupHtml(list, lgState.offset));
      }
      var foot = qs('lgFoot');
      if (foot) {
        var shown = lgState.offset + list.length;
        foot.innerHTML = '<span>' + fa(shown) + ' از ' + fa(res.total || shown) + ' رخداد نمایش داده شد</span>' +
          (res.hasMore ? '<button type="button" class="sp-btn soft" id="lgMore">نمایشِ رخدادهایِ بیشتر</button>' : '');
        var more = qs('lgMore');
        if (more) more.addEventListener('click', function () { more.disabled = true; lgState.offset += lgState.limit; lgLoad(view, false); });
      }
    }).catch(function (err) { body.innerHTML = spEmpty('scroll', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  /* ============================================================
   *  تنظیمات
   * ============================================================ */
  /* ROUTES.settings (هابِ تنظیمات) پایین‌تر، کنارِ renderSettingsHub تعریف می‌شود */

  /* کارتِ «ظاهرِ برنامه» — انتخابِ دستیِ روشن/تاریک؛ فقط روی همین دستگاه/مرورگر ذخیره می‌شود */
  var ICON_SUN  = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var ICON_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';

  function appearanceCardHtml() {
    var mode = (window.HanaTheme && window.HanaTheme.get()) || 'light';
    return '<div class="card card-pad st-card">' + stCardHead('image', 'ظاهرِ برنامه', 'حالتِ روشن یا تاریک را انتخاب کنید. این انتخاب فقط روی همین دستگاه ذخیره می‌شود و صفحه‌ی اولِ سایت هم از آن پیروی می‌کند.', 'lilac') +
      '<div class="th-seg" id="themeSeg" role="group" aria-label="ظاهرِ برنامه">' +
        '<button type="button" data-theme-set="light" aria-pressed="' + (mode === 'light') + '">' + ICON_SUN + 'روشن</button>' +
        '<button type="button" data-theme-set="dark" aria-pressed="' + (mode === 'dark') + '">' + ICON_MOON + 'تاریک</button>' +
      '</div>' +
    '</div>';
  }
  function wireAppearanceCard() {
    var seg = qs('themeSeg');
    if (!seg || !window.HanaTheme) return;
    seg.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-theme-set]') : null;
      if (!btn) return;
      var applied = window.HanaTheme.set(btn.getAttribute('data-theme-set'));
      Array.prototype.forEach.call(seg.querySelectorAll('[data-theme-set]'), function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-set') === applied));
      });
    });
  }

  /* ============================================================
   *  هابِ تنظیمات — کاشی‌هایِ دسته‌بندی‌شده + هر دسته یک صفحه‌ی جدا
   *    #/settings            → صفحه‌ی مرکزی (کاشی‌ها)
   *    #/settings/<بخش>      → صفحه‌ی همان بخش با هدرِ اختصاصی
   *  فایل‌هایِ دیگر (پروفایل، امضا، اعلان‌ها) با H.registerSettingsPart کارتِ خود را
   *  در بخشِ مناسب ثبت می‌کنند؛ دیگر دست‌کاریِ DOM یا MutationObserver لازم نیست.
   * ============================================================ */
  var ST_ALL = ['Founder', 'Manager', 'Teacher', 'Parent'];
  var ST_ADMIN = ['Founder', 'Manager'];
  var ST_GROUPS = [
    { id: 'me', title: 'حسابِ من' },
    { id: 'comm', title: 'ارتباط و اعلان' },
    { id: 'docs', title: 'اسناد و امضا' },
    { id: 'sys', title: 'سامانه' }
  ];
  var ST_SECTIONS = [
    { id: 'account', group: 'me', title: 'پروفایل', sub: 'عکسِ پروفایل و مشخصاتِ حساب', icon: 'userTie', tone: 'sage', roles: ST_ALL },
    { id: 'security', group: 'me', title: 'امنیت و رمز عبور', sub: 'تغییرِ رمز و خروج از حساب', icon: 'key', tone: 'coral', roles: ST_ALL },
    { id: 'appearance', group: 'me', title: 'ظاهرِ برنامه', sub: 'حالتِ روشن یا تاریک', icon: 'image', tone: 'lilac', roles: ST_ALL },
    { id: 'notifications', group: 'comm', title: 'اعلان‌ها', sub: 'اتصالِ حساب به پیام‌رسان', icon: 'chat', tone: 'sky', roles: ST_ALL },
    { id: 'channels', group: 'comm', title: 'کانال‌هایِ ارتباطی', sub: 'بله، ایتا، پیامک و رویدادها', icon: 'megaphone', tone: 'honey', roles: ST_ADMIN },
    { id: 'signature', group: 'docs', title: 'امضا', sub: 'امضایِ دیجیتالِ من', icon: 'pencil', tone: 'lilac', roles: ST_ALL },
    { id: 'system', group: 'sys', title: 'امکاناتِ سامانه', sub: 'گزارش‌ها و آدرسِ عمومی', icon: 'settings', tone: 'sage', roles: ST_ADMIN }
  ];
  var SETTINGS_PARTS = [];
  /** part = { id, section, order, render(ctx) → {html, wire(root)} | Promise<…> } ؛ ثبتِ دوباره با همان id جایگزین می‌کند */
  function registerSettingsPart(part) {
    if (!part || !part.id || !part.section) return;
    for (var i = 0; i < SETTINGS_PARTS.length; i++) if (SETTINGS_PARTS[i].id === part.id) { SETTINGS_PARTS[i] = part; return; }
    SETTINGS_PARTS.push(part);
  }
  function settingsCtx() {
    var role = STATE.session.role, cache = {};
    var ctx = {
      role: role, isAdmin: ST_ADMIN.indexOf(role) >= 0, isFounder: role === 'Founder', canWrite: ST_ADMIN.indexOf(role) >= 0,
      memo: function (key, fn) { if (!cache[key]) cache[key] = Promise.resolve().then(fn); return cache[key]; }
    };
    ctx.systemSettings = function () {
      return ctx.memo('sys', function () {
        return api('systemSettings', 'getSystemSettings', {}).catch(function () { return { dailyReportsEnabled: false, growthReportsEnabled: false, systemUrl: '' }; });
      });
    };
    ctx.signatureBundle = function () {
      return ctx.memo('sig', function () { return api('signatures', 'getSignatureSettingsBundle', {}).catch(function () { return { success: false }; }); });
    };
    return ctx;
  }
  function stSectionsFor(ctx) { return ST_SECTIONS.filter(function (x) { return x.roles.indexOf(ctx.role) >= 0; }); }
  function stThemeLabel() { return ((window.HanaTheme && window.HanaTheme.get()) === 'dark') ? 'تاریک' : 'روشن'; }
  function stArrow() { return '<svg class="st-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>'; }

  ROUTES.settings = function (view) {
    var ctx = settingsCtx();
    var list = stSectionsFor(ctx);
    var id = STATE.routeParams && STATE.routeParams[0];
    var sec = list.filter(function (x) { return x.id === id; })[0];
    if (sec) { renderSettingsSection(view, ctx, list, sec); } else { renderSettingsHub(view, ctx, list); }
    try { window.scrollTo(0, 0); view.scrollTop = 0; } catch (e) { /* */ }
  };

  function renderSettingsHub(view, ctx, list) {
    var s = STATE.session;
    var pageSub = qs('pageSubtitle'); if (pageSub) pageSub.textContent = 'حساب، ظاهر، اعلان‌ها و پیکربندیِ سامانه';
    var avatar = s.imageUrl ? '<img src="' + escapeHtml(s.imageUrl) + '" alt="">' : '<span>' + escapeHtml(initials(s.fullName)) + '</span>';
    var html =
      '<div class="st-page">' +
        '<header class="st-hero">' +
          '<div class="st-hero-av" aria-hidden="true">' + avatar + '</div>' +
          '<div class="st-hero-txt"><span class="st-eyebrow">مرکزِ تنظیمات</span><h1>' + escapeHtml(s.fullName || 'تنظیمات') + '</h1>' +
          '<p><span class="st-role">' + escapeHtml(ROLE_LABEL[s.role] || s.role || '') + '</span> هر بخش را جداگانه و با دقت تنظیم کنید.</p></div>' +
        '</header>';
    ST_GROUPS.forEach(function (g) {
      var items = list.filter(function (x) { return x.group === g.id; });
      if (!items.length) return;
      html += '<section class="st-group" aria-labelledby="stg_' + g.id + '"><h2 class="st-group-title" id="stg_' + g.id + '"><i></i>' + g.title + '</h2><div class="st-tiles">' +
        items.map(function (x) {
          var chip = x.id === 'appearance' ? '<em class="st-chip">' + stThemeLabel() + '</em>' : '';
          return '<a class="st-tile st-tone-' + x.tone + '" href="#/settings/' + x.id + '">' +
            '<span class="st-ico">' + icon(x.icon) + '</span>' +
            '<span class="st-tile-txt"><b>' + x.title + chip + '</b><small>' + x.sub + '</small></span>' + stArrow() + '</a>';
        }).join('') + '</div></section>';
    });
    html += '</div>';
    view.innerHTML = html;
  }

  function renderSettingsSection(view, ctx, list, sec) {
    var pageSub = qs('pageSubtitle'); if (pageSub) pageSub.textContent = sec.title;
    var parts = SETTINGS_PARTS.filter(function (p) { return p.section === sec.id && (!p.roles || p.roles.indexOf(ctx.role) >= 0); })
      .sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    var pills = list.map(function (x) {
      return '<a class="st-pill st-tone-' + x.tone + (x.id === sec.id ? ' on' : '') + '" href="#/settings/' + x.id + '"' + (x.id === sec.id ? ' aria-current="page"' : '') + '>' + icon(x.icon) + '<span>' + x.title + '</span></a>';
    }).join('');
    view.innerHTML =
      '<div class="st-page">' +
        '<header class="st-head st-tone-' + sec.tone + '">' +
          '<nav class="st-crumb" aria-label="مسیر"><a href="#/settings" class="st-back">' + stArrow() + '<span>تنظیمات</span></a><span class="st-sep" aria-hidden="true">/</span><span class="st-cur">' + sec.title + '</span></nav>' +
          '<div class="st-head-main"><span class="st-ico st-ico-lg">' + icon(sec.icon) + '</span><div><h1>' + sec.title + '</h1><p>' + sec.sub + '</p></div></div>' +
        '</header>' +
        '<nav class="st-pills" aria-label="بخش‌هایِ تنظیمات">' + pills + '</nav>' +
        '<div class="st-body" id="stBody">' +
          (parts.length ? parts.map(function (p, i) { return '<div class="st-slot" data-slot="' + i + '"><div class="loading-block"><div class="spinner"></div></div></div>'; }).join('')
            : '<div class="empty-state">' + icon('box') + '<b>موردی برایِ نمایش نیست</b><span>این بخش برایِ نقشِ شما گزینه‌ای ندارد.</span></div>') +
        '</div>' +
      '</div>';
    var active = view.querySelector('.st-pill.on');
    if (active && active.scrollIntoView) { try { active.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { /* */ } }
    parts.forEach(function (p, i) {
      Promise.resolve().then(function () { return p.render(ctx); }).then(function (out) {
        var slot = view.querySelector('[data-slot="' + i + '"]'); if (!slot) return; // کاربر به صفحه‌ی دیگری رفته
        if (!out || !out.html) { slot.remove(); return; }
        slot.innerHTML = out.html; slot.classList.add('is-ready');
        if (out.wire) out.wire(slot);
      }).catch(function (err) {
        var slot = view.querySelector('[data-slot="' + i + '"]');
        if (slot) slot.innerHTML = '<div class="card card-pad st-fail">' + escapeHtml((err && err.message) || 'بارگذاریِ این بخش انجام نشد.') + '</div>';
      });
    });
  }

  /* ---------- سربرگِ کارتِ پایه (آیکن + عنوان + توضیح) ---------- */
  function stCardHead(ic, title, sub, tone) {
    return '<div class="st-card-head st-tone-' + (tone || 'sage') + '"><span class="st-ico">' + icon(ic) + '</span><div><h2>' + title + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div></div>';
  }

  /* ---------- بخش‌هایِ پایه ---------- */
  registerSettingsPart({ id: 'appearance', section: 'appearance', order: 0, render: function () {
    return { html: appearanceCardHtml(), wire: function () { wireAppearanceCard(); } };
  } });

  registerSettingsPart({ id: 'password', section: 'security', order: 0, render: function () {
    return {
      html: '<div class="card card-pad st-card">' + stCardHead('key', 'تغییرِ رمز عبور', 'رمزِ قوی حداقل ۸ کاراکتر و ترکیبی از حروف و عدد است.', 'coral') +
        '<form id="pwForm" class="st-form">' +
          '<div class="field"><label for="pw_old">رمز عبور فعلی</label><input type="password" id="pw_old" autocomplete="current-password" required></div>' +
          '<div class="field"><label for="pw_new">رمز عبور جدید</label><input type="password" id="pw_new" minlength="8" maxlength="128" autocomplete="new-password" required></div>' +
          '<button type="submit" class="btn btn-primary">به‌روزرسانی رمز عبور</button>' +
        '</form></div>',
      wire: function () {
        qs('pwForm').addEventListener('submit', function (e) {
          e.preventDefault();
          if (qs('pw_new').value.length < 8) return toast('رمز جدید باید حداقل ۸ کاراکتر باشد.', 'error');
          api('auth', 'change-password', { oldPassword: qs('pw_old').value, newPassword: qs('pw_new').value }).then(function (res) {
            toast(res.message || (res.success ? 'رمز تغییر کرد' : 'خطا'), res.success ? 'success' : 'error');
            if (res.success) { qs('pwForm').reset(); STATE.session.mustChangePassword = false; }
          }).catch(function (err) { toast(err.message, 'error'); });
        });
      }
    };
  } });

  registerSettingsPart({ id: 'logout', section: 'security', order: 10, render: function () {
    return {
      html: '<div class="card card-pad st-card">' + stCardHead('power', 'خروج از حساب', 'نشستِ فعلی بسته می‌شود و به صفحه‌ی اول برمی‌گردید.', 'honey') +
        '<button type="button" class="btn btn-outline" id="stLogout">' + icon('power') + ' خروج از حساب</button></div>',
      wire: function () { qs('stLogout').addEventListener('click', doLogout); }
    };
  } });

  registerSettingsPart({ id: 'features', section: 'system', order: 0, roles: ST_ADMIN, render: function (ctx) {
    return ctx.systemSettings().then(function (s) {
      var founder = ctx.isFounder;
      return {
        html: '<div class="card card-pad st-card">' + stCardHead('settings', 'امکاناتِ سامانه', 'روشن یا خاموش کردنِ بخش‌هایِ قابلِ استفاده برایِ معلم‌ها.', 'sage') +
          '<div class="switch-row"><div class="t"><b>گزارش روزانه توسط معلم</b><span>امکان نوشتن گزارش روزانه برای هر دانش‌آموز</span></div><button class="switch' + (s.dailyReportsEnabled ? ' on' : '') + '" id="sw_daily" role="switch" aria-checked="' + (s.dailyReportsEnabled ? 'true' : 'false') + '" aria-label="گزارش روزانه توسط معلم"></button></div>' +
          '<div class="switch-row"><div class="t"><b>گزارش رشد توسط معلم</b><span>امکان ثبت کارنامه‌ی رشد فردی</span></div><button class="switch' + (s.growthReportsEnabled ? ' on' : '') + '" id="sw_growth" role="switch" aria-checked="' + (s.growthReportsEnabled ? 'true' : 'false') + '" aria-label="گزارش رشد توسط معلم"></button></div>' +
          (founder ? '<div class="field" style="margin-top:14px"><label for="sys_url">لینک عمومی سامانه</label><input type="text" id="sys_url" class="num-ltr" value="' + escapeHtml(s.systemUrl || '') + '" placeholder="https://..."></div>' : '') +
          '<button class="btn btn-primary" id="saveSettingsBtn" style="margin-top:8px">ذخیره تنظیمات</button></div>',
        wire: function () {
          var dailyOn = !!s.dailyReportsEnabled, growthOn = !!s.growthReportsEnabled;
          qs('sw_daily').addEventListener('click', function () { dailyOn = !dailyOn; qs('sw_daily').classList.toggle('on', dailyOn); qs('sw_daily').setAttribute('aria-checked', dailyOn ? 'true' : 'false'); });
          qs('sw_growth').addEventListener('click', function () { growthOn = !growthOn; qs('sw_growth').classList.toggle('on', growthOn); qs('sw_growth').setAttribute('aria-checked', growthOn ? 'true' : 'false'); });
          qs('saveSettingsBtn').addEventListener('click', function () {
            var body = { dailyReportsEnabled: dailyOn, growthReportsEnabled: growthOn };
            if (founder) body.systemUrl = qs('sys_url').value.trim();
            api('systemSettings', 'saveSystemSettings', body).then(function (res) {
              toast(res.message || (res.success ? 'ذخیره شد' : 'خطا'), res.success ? 'success' : 'error');
            }).catch(function (err) { toast(err.message, 'error'); });
          });
        }
      };
    });
  } });

  /* امضا — نسخه‌ی قدیمیِ آپلودِ عکس (اگر panel-signature.js کارتِ پیشرفته را ثبت کند، همان جایگزین می‌شود) */
  registerSettingsPart({ id: 'sig-me', section: 'signature', order: 0, render: function (ctx) {
    return ctx.signatureBundle().then(function (sig) {
      return { html: sigCardHtml('mySignatureCard', 'امضای دیجیتالِ من', 'این امضا از این پس به‌صورت خودکار روی قراردادها/رضایت‌نامه‌های شما درج می‌شود.', (sig && sig.mySignatureUrl) || ''),
        wire: function () { wireSignatureCard('mySignatureCard', 'saveMySignature'); } };
    });
  } });
  /* مهرِ رسمیِ مؤسسه حذف شد: روی اسناد (قرارداد/رضایت‌نامه/کتابِ خاطرات) فقط امضا درج می‌شود. */

  function sigCardHtml(id, title, sub, url) {
    return '<div class="card card-pad" id="' + id + '">' +
      '<h2 style="margin:0 0 4px;font-size:14.5px">' + escapeHtml(title) + '</h2>' +
      '<p style="margin:0 0 12px;font-size:11.5px;color:var(--ink-soft)">' + escapeHtml(sub) + '</p>' +
      '<div class="sig-preview' + (url ? '' : ' hp-empty') + '" id="' + id + '_preview">' +
        (url ? '<img src="' + escapeHtml(url) + '" alt="">' : icon('pencil') + '<span>هنوز تصویری ثبت نشده</span>') +
      '</div>' +
      '<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" id="' + id + '_file" style="display:none">' +
      '<div style="display:flex;gap:8px;margin-top:10px">' +
        '<button type="button" class="btn btn-outline btn-sm" id="' + id + '_pick">' + icon('pencil') + ' انتخابِ تصویر</button>' +
      '</div>' +
    '</div>';
  }

  function wireSignatureCard(cardId, apiFn) {
    var card = qs(cardId);
    if (!card) return;
    var fileInput = qs(cardId + '_file');
    qs(cardId + '_pick').addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) { toast('حجمِ تصویر بیش از ۸ مگابایت است.', 'error'); return; }
      var reader = new FileReader();
      reader.onload = function () {
        api('signatures', apiFn, { base64Data: reader.result, mimeType: file.type }).then(function (res) {
          if (!res.success) return toast(res.message || 'خطا در آپلود', 'error');
          var prev = qs(cardId + '_preview');
          prev.className = 'sig-preview';
          prev.innerHTML = '<img src="' + escapeHtml(res.url) + '" alt="">';
          toast(res.message, 'success');
        }).catch(function (err) { toast(err.message || 'خطا', 'error'); });
      };
      reader.readAsDataURL(file);
    });
  }

  /* ============================================================
   *  معلم — کلاس من
   * ============================================================ */
  var mcQ = '';
  function hfMoodEmoji(label) { var m = /(\p{Emoji_Presentation}|\p{Extended_Pictographic})/u.exec(label || ''); return m ? m[0] : '🙂'; }

  /** نوارِ «بازخوردِ خانه، امروز» به‌شکلِ فشرده — در بخشِ کلاسِ من و در صفحه‌ی مستقلِ بازخوردِ خانه هر دو استفاده می‌شود */
  function renderHomeFeedbackGlance(entries, studentsCount) {
    if (!entries.length) return hxEmpty('heart', 'هنوز بازخوردی از اولیا نرسیده', 'وقتی ولی‌ها فرمِ بازخوردِ خانه را پر کنند، اینجا نمایش داده می‌شود.');
    return '<div class="mc-glance-row">' + entries.map(function (e) {
      var traitsShort = e.traitLabels.length ? e.traitLabels.slice(0, 2).join('، ') : '';
      return '<div class="mc-glance-card"><span class="mc-glance-emoji">' + hfMoodEmoji(e.moodLabel) + '</span>' +
        '<b>' + escapeHtml(e.studentName) + '</b>' +
        (traitsShort ? '<span>' + escapeHtml(traitsShort) + '</span>' : (e.note ? '<span>' + escapeHtml(e.note) + '</span>' : '<span class="muted">بدونِ یادداشتِ اضافه</span>')) +
      '</div>';
    }).join('') + '</div>' +
    (studentsCount && entries.length < studentsCount ? '<p class="mc-glance-hint">' + fa(studentsCount - entries.length) + ' دانش‌آموزِ دیگر هنوز بازخوردی از خانه ندارند</p>' : '');
  }

  ROUTES.myclass = function (view) {
    var c = STATE.myClass;
    if (!c || !c.classId) { view.innerHTML = hxEmpty('layers', 'به کلاسی متصل نیستید', ''); return; }
    renderMyClassBoard(view, c);
    api('homeFeedback', 'getMyClassHomeFeedback', { dateStr: (window.__localIsoDate ? window.__localIsoDate() : new Date().toISOString().slice(0, 10)) }).then(function (res) {
      var wrap = qs('hfClassBody');
      if (!wrap) return;
      wrap.innerHTML = renderHomeFeedbackGlance((res.success && res.entries) || [], (c.students || []).length);
    }).catch(function () { var wrap = qs('hfClassBody'); if (wrap) wrap.innerHTML = hxEmpty('heart', 'خطا در بارگذاری', ''); });
  };

  function renderMyClassBoard(view, c) {
    var students = c.students || [];
    var q = mcQ.trim();
    var visible = q ? students.filter(function (s) { return s.fullName && s.fullName.indexOf(q) > -1; }) : students;
    view.innerHTML =
      hxHead('layers', 't-sage', c.className, fa(students.length) + ' دانش‌آموزِ فعال') +
      '<div class="hx-panel" style="margin:14px 0"><div class="hx-panel-head t-lilac"><span class="ic">' + icon('heart') + '</span><span class="tt"><h3>بازخوردِ خانه — امروز</h3><p>خلق‌وخویِ بچه‌ها بعد از دیروز، به‌روایتِ اولیا</p></span></div>' +
        '<div class="hx-panel-body flush" id="hfClassBody"><div class="loading-block"><div class="spinner"></div></div></div></div>' +
      '<div class="dr-toolbar"><div class="dr-search"><span>' + icon('search') + '</span><input type="search" id="mcQ" placeholder="جست‌وجوی نامِ دانش‌آموز…" value="' + escapeHtml(mcQ) + '"></div></div>' +
      '<div class="mc-grid">' + (visible.length ? visible.map(mcCardHtml).join('') : hxEmpty('users', 'دانش‌آموزی یافت نشد', '')) + '</div>';
    var qi = qs('mcQ'); qi.addEventListener('input', function () { mcQ = qi.value; renderMyClassBoard(view, c); });
    onView('[data-mc-open]', 'click', function (e) { openStudentSheet(e.currentTarget.getAttribute('data-mc-open'), c); });
    hxAnimate(view);
  }

  function mcCardHtml(s) {
    return '<button type="button" class="mc-card" data-mc-open="' + s.id + '">' +
      '<span class="mc-ring' + (s.allergies ? ' warn' : '') + '">' + avatarHtml(s.fullName, s.imageUrl, 'lg') + '</span>' +
      '<b>' + escapeHtml(s.fullName) + '</b>' +
      (s.allergies ? '<span class="mc-tag">⚠️ ' + escapeHtml(s.allergies) + '</span>' : '<span class="mc-tag muted">' + icon('chevron') + ' مشاهده و ثبت</span>') +
    '</button>';
  }

  var MC_TABS = [
    { key: 'overview', label: 'نمای کلی', icon: 'users' }, { key: 'report', label: 'گزارشِ روزانه', icon: 'clipboard' },
    { key: 'growth', label: 'رشد و مهارت', icon: 'sprout' }, { key: 'attendance', label: 'حضور (۳۰ روز)', icon: 'calendar' },
    { key: 'homefeedback', label: 'بازخوردِ خانه', icon: 'heart' }
  ];
  function openStudentSheet(studentId, c) {
    var s = (c.students || []).filter(function (x) { return String(x.id) === String(studentId); })[0];
    if (!s) return;
    var curTab = 'overview';
    openModal({
      wide: true, title: '',
      body:
        '<div class="mc-sheet-head">' + avatarHtml(s.fullName, s.imageUrl, 'lg') +
          '<div><h2>' + escapeHtml(s.fullName) + '</h2><p>' + escapeHtml(s.parentName) + (s.parentPhone ? ' · <span class="num-ltr">' + fa(s.parentPhone) + '</span>' : '') + '</p></div>' +
          (s.parentPhone ? '<a class="btn btn-outline btn-sm" href="tel:' + escapeHtml(s.parentPhone) + '">' + icon('phone') + ' تماس</a>' : '') +
        '</div>' +
        '<div class="mc-tabs" role="tablist">' + MC_TABS.map(function (t) { return '<button type="button" role="tab" class="mc-tab' + (t.key === curTab ? ' active' : '') + '" data-mc-tab="' + t.key + '">' + icon(t.icon) + t.label + '</button>'; }).join('') + '</div>' +
        '<div id="mcSheetBody" class="mc-sheet-body"><div class="loading-block"><div class="spinner"></div></div></div>'
    });
    function renderTab(tab) {
      var body = qs('mcSheetBody'); if (!body) return;
      body.innerHTML = '<div class="loading-block"><div class="spinner"></div></div>';
      if (tab === 'overview') {
        body.innerHTML =
          '<div class="field-grid">' +
            mcKv('تاریخِ تولد', s.birthDate ? jd(s.birthDate) : '') + mcKv('ولی', escapeHtml(s.parentName || '')) + mcKv('تلفنِ ولی', s.parentPhone ? '<span class="num-ltr">' + fa(s.parentPhone) + '</span>' : '') +
            mcKv('حساسیت / نکاتِ ایمنی', escapeHtml(s.allergies || 'ثبت نشده')) +
          '</div>';
      } else if (tab === 'report') {
        mcRenderDailyReportTab(body, s);
      } else if (tab === 'growth') {
        loadGrowthProfile(body, s.id, true);
      } else if (tab === 'attendance') {
        api('teacher', 'getStudentAttendanceHistory', { studentId: s.id }).then(function (res) {
          if (!res.success) { body.innerHTML = hxEmpty('calendar', 'خطا', res.message || ''); return; }
          body.innerHTML = '<p class="mc-att-rate">نرخِ حضور در ۳۰ روزِ اخیر: <b>' + (res.rate === null ? '—' : fa(res.rate) + '٪') + '</b></p>' + renderAttHeatmap(res.days);
        }).catch(function (err) { body.innerHTML = hxEmpty('calendar', 'خطا در ارتباط با سرور', err.message || ''); });
      } else if (tab === 'homefeedback') {
        api('homeFeedback', 'getHomeFeedbackForChild', { studentId: s.id, limit: 8 }).then(function (res) {
          if (!res.success) { body.innerHTML = hxEmpty('heart', 'خطا', res.message || ''); return; }
          var entries = res.entries || [];
          body.innerHTML = entries.length ? entries.map(function (e) {
            return '<div class="mc-hf-item"><span class="mc-glance-emoji">' + hfMoodEmoji(e.moodLabel) + '</span>' +
              '<div><b class="num-ltr">' + jd(e.date) + '</b>' +
              (e.traitLabels.length ? '<span>' + escapeHtml(e.traitLabels.join('، ')) + '</span>' : '') +
              (e.note ? '<p>' + escapeHtml(e.note) + '</p>' : '') + '</div></div>';
          }).join('') : hxEmpty('heart', 'هنوز بازخوردی از خانه ثبت نشده', '');
        }).catch(function (err) { body.innerHTML = hxEmpty('heart', 'خطا در ارتباط با سرور', err.message || ''); });
      }
    }
    onView('[data-mc-tab]', 'click', function (e) {
      curTab = e.currentTarget.getAttribute('data-mc-tab');
      document.querySelectorAll('[data-mc-tab]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-mc-tab') === curTab); });
      renderTab(curTab);
    });
    renderTab(curTab);
  }
  function mcKv(k, v) { return '<div class="mc-kv"><span>' + escapeHtml(k) + '</span><b>' + (v || '—') + '</b></div>'; }

  function mcRenderDailyReportTab(body, s) {
    api('dailyReport', 'getDailyReportForDate', { studentId: s.id, dateStr: attState.date }).then(function (res) {
      var entry = res && res.report;
      var d = { mood: entry ? entry.mood : '', meal: entry ? entry.meal : '', activities: entry ? entry.activities : '', skillsNotes: entry ? entry.skillsNotes : '' };
      body.innerHTML =
        '<p class="mc-hint">گزارشِ تاریخِ ' + escapeHtml(jd(attState.date)) + ' — ' + (entry ? 'قبلاً ثبت شده؛ می‌توانید ویرایش کنید.' : 'هنوز ثبت نشده.') + '</p>' +
        '<div class="field"><label>خلق و خو</label><div class="hp-hf-mood-row">' + DR_MOODS.map(function (m) {
          return '<button type="button" class="hp-hf-mood-btn' + (m.key === d.mood ? ' active' : '') + '" data-mc-mood="' + m.key + '"><span class="hp-emoji">' + m.emoji + '</span>' + escapeHtml(m.label) + '</button>';
        }).join('') + '</div></div>' +
        '<div class="field"><label>تغذیه</label><div class="pill-tabs" style="flex-wrap:wrap;height:auto;justify-content:flex-start">' +
          DR_MEALS.map(function (x) { return '<button type="button" class="pill-tab' + (x.key === d.meal ? ' active' : '') + '" data-mc-meal="' + x.key + '">' + escapeHtml(x.label) + '</button>'; }).join('') + '</div></div>' +
        '<div class="field"><label>فعالیت‌هایِ امروز</label><textarea id="mc_activities" rows="2">' + escapeHtml(d.activities) + '</textarea></div>' +
        '<div class="field"><label>یادداشتِ مهارتی</label><textarea id="mc_skills" rows="2">' + escapeHtml(d.skillsNotes) + '</textarea></div>' +
        '<div class="mc-sheet-acts"><button type="button" class="btn btn-primary" id="mcSaveReport">' + icon('checkCirc') + ' ذخیره‌ی گزارش</button></div>';
      onView('[data-mc-mood]', 'click', function (e) { d.mood = e.currentTarget.getAttribute('data-mc-mood'); body.querySelectorAll('[data-mc-mood]').forEach(function (b) { b.classList.remove('active'); }); e.currentTarget.classList.add('active'); });
      onView('[data-mc-meal]', 'click', function (e) { d.meal = e.currentTarget.getAttribute('data-mc-meal'); body.querySelectorAll('[data-mc-meal]').forEach(function (b) { b.classList.remove('active'); }); e.currentTarget.classList.add('active'); });
      qs('mcSaveReport').addEventListener('click', function () {
        d.activities = qs('mc_activities').value.trim(); d.skillsNotes = qs('mc_skills').value.trim();
        api('dailyReport', 'saveDailyReportsBulk', { dateStr: attState.date, entries: [{ studentId: s.id, form: d }] }).then(function (r) {
          toast(r.message || (r.success ? 'ثبت شد' : 'خطا'), r.success ? 'success' : 'error');
        }).catch(function (err) { toast(err.message, 'error'); });
      });
    }).catch(function (err) { body.innerHTML = hxEmpty('clipboard', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  /* ============================================================
   *  معلم — حضور و غیاب
   * ============================================================ */
  var attState = { date: (window.__localIsoDate ? window.__localIsoDate() : new Date().toISOString().slice(0, 10)), records: {} };
  ROUTES.attendance = function (view) {
    var c = STATE.myClass;
    if (!c || !c.classId) { view.innerHTML = emptyState('calendar', 'به کلاسی متصل نیستید', ''); return; }
    var OA = window.HanaOfflineAttendance;
    var cacheKey = 'att_' + c.classId + '_' + attState.date;
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    // ابتدا فهرستِ کلاس (دانش‌آموزان) را تازه می‌گیریم — تا اگر مدیر همین حالا کسی را
    // اضافه/حذف کرده باشد، معلم بدونِ نیازِ خروج/ورودِ دوباره ببیندش.
    api('teacher', 'getMyClassInfo', {}).then(function (freshClass) {
      if (freshClass && freshClass.success) { STATE.myClass = freshClass; c = freshClass; }
      return api('teacher', 'getAttendanceForDate', { dateStr: attState.date });
    }).then(function (res) {
      attState.records = (res && res.records) || {};
      if (OA) OA.cachePut(cacheKey, attState.records);
      renderAttendance(view, c);
    }).catch(function () {
      // آفلاین: از آخرین نسخه‌ی کش‌شده در همین دستگاه استفاده کن به‌جایِ نمایشِ خطا
      if (OA) {
        OA.cacheGet(cacheKey).then(function (cached) {
          attState.records = cached || {};
          renderAttendance(view, c, !cached);
        });
      } else { attState.records = {}; renderAttendance(view, c, true); }
    });
  };
  function attCounts(students) {
    var c = { Present: 0, Absent: 0, Excused: 0 };
    students.forEach(function (s) { var st = attState.records[s.id]; if (st && c[st] !== undefined) c[st] += 1; });
    return c;
  }
  var ATT_ICONS = { Present: '✓', Absent: '✕', Excused: '⏳' };

  function renderAttendance(view, c, offlineNoCache) {
    var students = c.students || [];
    var OA = window.HanaOfflineAttendance;
    var q = (attState.q || '').trim();
    var visible = q ? students.filter(function (s) { return s.fullName && s.fullName.indexOf(q) > -1; }) : students;
    var counts = attCounts(students);
    var marked = counts.Present + counts.Absent + counts.Excused;
    var total = students.length;

    var offlineBannerHtml = !navigator.onLine
      ? '<div class="offline-bar" id="attOfflineBar">' + icon('wifi-off') + ' آفلاین هستید — حضور و غیابی که ثبت کنید ذخیره می‌ماند و با اتصالِ بعدی خودکار ارسال می‌شود.' + '</div>'
      : '<div class="offline-bar offline-bar-pending hidden" id="attOfflineBar"></div>';

    var donutHtml = marked
      ? hxDonut([
          { name: 'حاضر', count: counts.Present, color: '#1F6B45' },
          { name: 'غایب', count: counts.Absent, color: '#D9604B' },
          { name: 'موجه', count: counts.Excused, color: '#C68A21' }
        ], fa(marked) + '/' + fa(total), 'ثبت‌شده')
      : '<div class="att2-start"><span>' + icon('calendar') + '</span><b>هنوز کسی علامت زده نشده</b><span>با تاپِ روی هر دانش‌آموز، یا با دکمه‌ی «همه حاضرند» شروع کنید.</span></div>';

    view.innerHTML =
      offlineBannerHtml +
      '<div class="att2-hero">' +
        '<div class="att2-hero-txt"><span class="att2-eyebrow">' + icon('calendar') + ' حضور و غیاب</span>' +
          '<h2>کلاسِ ' + escapeHtml(c.className) + '</h2><p>' + escapeHtml(jd(attState.date)) + '</p></div>' +
        '<input type="date" id="attDate" value="' + attState.date + '" class="select-chip num-ltr att2-date">' +
      '</div>' +
      '<div class="hx-panel att2-donut-panel"><div class="hx-panel-body flush">' + donutHtml + '</div></div>' +
      '<div class="dr-toolbar">' +
        '<div class="dr-search"><span>' + icon('search') + '</span><input type="search" id="attQ" placeholder="جست‌وجوی نامِ دانش‌آموز…" value="' + escapeHtml(attState.q || '') + '"></div>' +
        '<button type="button" class="btn btn-outline btn-sm" id="attAllPresent">' + icon('checkCirc') + ' همه حاضرند</button>' +
        (marked ? '<button type="button" class="btn btn-outline btn-sm" id="attClearAll">' + icon('x') + ' پاک‌کردنِ همه</button>' : '') +
      '</div>' +
      '<div class="att2-grid">' +
        (visible.length ? visible.map(function (s) {
          var cur = attState.records[s.id] || '';
          return '<article class="att2-card' + (cur ? ' st-' + cur.toLowerCase() : '') + '" data-att-card="' + s.id + '">' +
            '<span class="att2-ring">' + avatarHtml(s.fullName, s.imageUrl, 'sm') + '</span>' +
            '<b class="att2-name">' + escapeHtml(s.fullName) + '</b>' +
            '<div class="att2-opts">' +
              attOptBtn(s.id, 'Present', 'حاضر', cur, 'sel-present') +
              attOptBtn(s.id, 'Absent', 'غایب', cur, 'sel-absent') +
              attOptBtn(s.id, 'Excused', 'موجه', cur, 'sel-excused') +
            '</div></article>';
        }).join('') : hxEmpty('users', offlineNoCache ? 'آفلاین هستید و نسخه‌ی ذخیره‌شده‌ای موجود نیست' : 'دانش‌آموزی یافت نشد', '')) +
      '</div>' +
      (total ? '<div class="dr-savebar att2-savebar"><span>' + fa(marked) + ' از ' + fa(total) + ' نفر مشخص شده' + (marked ? '' : ' — هنوز ذخیره نکرده‌اید') + '</span>' +
        '<button type="button" class="btn btn-primary" id="saveAttBtn"' + (marked ? '' : ' disabled') + '>' + icon('checkCirc') + ' ذخیره‌ی حضور و غیاب</button></div>' : '');

    var qi = qs('attQ'); if (qi) qi.addEventListener('input', function () { attState.q = qi.value; renderAttendance(view, c); });
    qs('attDate').addEventListener('change', function (e) { attState.date = e.target.value; ROUTES.attendance(view); });
    var allP = qs('attAllPresent'); if (allP) allP.addEventListener('click', function () {
      students.forEach(function (s) { if (!attState.records[s.id]) attState.records[s.id] = 'Present'; });
      renderAttendance(view, c);
    });
    var clrAll = qs('attClearAll'); if (clrAll) clrAll.addEventListener('click', function () {
      if (!window.confirm('همه‌ی علامت‌هایِ این روز پاک شود؟')) return;
      attState.records = {}; renderAttendance(view, c);
    });
    onView('[data-att]', 'click', function (e) {
      var sid = e.currentTarget.getAttribute('data-sid'), val = e.currentTarget.getAttribute('data-att');
      attState.records[sid] = val;
      renderAttendance(view, c);
    });
    updatePendingBanner();
    hxAnimate(view);
    var saveBtn = qs('saveAttBtn');
    if (saveBtn) saveBtn.addEventListener('click', function () {
      var records = Object.keys(attState.records).map(function (sid) { return { studentId: sid, status: attState.records[sid] }; });
      if (!records.length) return toast('حداقل یک دانش‌آموز را مشخص کنید.', 'error');
      saveBtn.disabled = true;
      var dateStr = attState.date;
      api('teacher', 'saveAttendance', { dateStr: dateStr, records: records }).then(function (res) {
        saveBtn.disabled = false;
        toast(res.message || (res.success ? 'ثبت شد' : 'خطا'), res.success ? 'success' : 'error');
      }).catch(function (err) {
        saveBtn.disabled = false;
        // خطایِ شبکه (نه خطایِ سرور) → به‌جایِ شکست، در صفِ آفلاین ذخیره کن
        if (OA && (!navigator.onLine || err instanceof TypeError)) {
          OA.queueAdd(dateStr, records).then(function () {
            toast('آفلاین هستید — حضور و غیاب ذخیره شد و با اتصالِ بعدی ارسال می‌شود.', 'success');
            updatePendingBanner();
          });
        } else {
          toast(err.message, 'error');
        }
      });
    });
  }
  function updatePendingBanner() {
    var OA = window.HanaOfflineAttendance, bar = qs('attOfflineBar');
    if (!OA || !bar) return;
    OA.pendingCount().then(function (n) {
      if (!navigator.onLine) { bar.classList.remove('hidden'); return; } // متنِ آفلاین از قبل نشسته
      if (n > 0) { bar.classList.remove('hidden'); bar.innerHTML = icon('clock') + ' ' + fa(n) + ' حضور و غیابِ ثبت‌شده منتظرِ ارسال است…'; }
      else bar.classList.add('hidden');
    });
  }
  document.addEventListener('hana:offline-queue', function () { updatePendingBanner(); });
  window.addEventListener('online', function () { var bar = qs('attOfflineBar'); if (bar) updatePendingBanner(); });
  window.addEventListener('offline', function () { var bar = qs('attOfflineBar'); if (bar) { bar.classList.remove('hidden'); bar.innerHTML = icon('wifi-off') + ' آفلاین هستید — حضور و غیابی که ثبت کنید ذخیره می‌ماند و با اتصالِ بعدی خودکار ارسال می‌شود.'; } });
  function attOptBtn(sid, val, label, current, cls) {
    return '<button type="button" class="att2-opt' + (current === val ? ' active ' + cls : '') + '" data-att="' + val + '" data-sid="' + sid + '"><span>' + ATT_ICONS[val] + '</span>' + label + '</button>';
  }

  /* ============================================================
   *  دیتابیس — فقط مؤسس
   * ============================================================ */
  // رفع‌باگ: این دیکشنری قبلاً با کلیدهای واقعیِ schema.js همخوانی نداشت
  // (مثلاً TuitionCharges/DailyReports/Incomes/Messages/Albums وجود خارجی نداشتند)
  // و در نتیجه بیشتر جدول‌ها به‌جای عنوان فارسی، همان نام انگلیسی را نشان می‌دادند.
  // اکنون دقیقاً روی ۳۳ جدولِ schema.js منطبق است.
  var TABLE_LABELS = {
    Users: 'کاربران سامانه', Students: 'دانش‌آموزان', Teachers: 'معلمان', Classes: 'کلاس‌ها',
    News: 'اخبار و اطلاعیه‌ها', Sessions: 'نشست‌های ورود', Logs: 'گزارش رخدادها',
    Attendance: 'حضور و غیاب', Reports: 'گزارش‌های روزانه', HomeFeedback: 'بازخورد خانواده',
    Enrollments: 'درخواست‌های ثبت‌نام', Tuitions: 'شهریه‌ها', Payments: 'پرداخت‌ها',
    Expenses: 'هزینه‌ها', Salaries: 'حقوق و دستمزد', OtherIncome: 'سایر درآمدها', PaymentAllocations: 'تخصیص پرداخت به قسط', OnlinePayments: 'تراکنش‌های آنلاین', StudentProfiles: 'اطلاعات تکمیلی دانش‌آموز', StaffProfiles: 'پروفایل کادر',
    SkillPortfolio: 'کارنامه مهارت‌ها', GrowthLogs: 'ثبت رشد روزانه',
    PaymentRequests: 'درخواست‌های پرداخت', PaypingPending: 'پرداخت‌های در انتظار (پی‌پینگ)',
    Announcements: 'اعلان‌ها', DirectMessages: 'پیام‌های خصوصی', ClassAlbum: 'آلبوم کلاس',
    AlbumLikes: 'پسندهای آلبوم', AlbumComments: 'نظرات آلبوم', GrowthReports: 'گزارش‌های رشد فصلی',
    Signatures: 'امضای دیجیتال', ContractSignatures: 'امضای قراردادها',
    ConsentForms: 'فرم‌های رضایت‌نامه', ConsentSignatures: 'امضای رضایت‌نامه‌ها',
    BulkCharges: 'شارژ گروهی شهریه', InstallmentPlans: 'طرح‌های اقساط', Settings: 'تنظیمات سامانه'
  };
  function tableLabel(name) { return TABLE_LABELS[name] || name; }

  // برچسبِ فارسیِ نام ستون‌ها — فقط برای نمایش در جدولِ «مرور داده‌ها»؛
  // کلیدهای واقعیِ دیتابیس (که در همه‌ی کنترلرها استفاده می‌شوند) دست‌نخورده می‌مانند.
  var COLUMN_LABELS = {
    UserID: 'شناسه کاربر', Username: 'نام کاربری', PasswordHash: 'گذرواژه (رمزنگاری‌شده)',
    Salt: 'نمک رمز', Role: 'نقش', FullName: 'نام کامل', LinkedID: 'شناسه مرتبط',
    Status: 'وضعیت', CreatedAt: 'تاریخ ایجاد', LastLogin: 'آخرین ورود', ProfileImageUrl: 'تصویر پروفایل',
    StudentID: 'شناسه دانش‌آموز', StudentId: 'شناسه دانش‌آموز', StudentName: 'نام دانش‌آموز',
    BirthDate: 'تاریخ تولد', ClassID: 'شناسه کلاس', ClassName: 'نام کلاس', Capacity: 'ظرفیت',
    ParentUserID: 'شناسه کاربریِ والد', ParentName: 'نام والد', ParentPhone: 'تلفن والد',
    Allergies: 'حساسیت‌های غذایی', Notes: 'یادداشت‌ها', Note: 'یادداشت', EnrollDate: 'تاریخ ثبت‌نام',
    NationalID: 'کد ملی', ImageUrl: 'تصویر', ImageUrls: 'تصاویر', TeacherID: 'شناسه معلم',
    TeacherName: 'نام معلم', TeacherUserID: 'شناسه کاربریِ معلم', Phone: 'تلفن', Specialty: 'تخصص',
    HireDate: 'تاریخ استخدام', Title: 'عنوان', Content: 'متن', Category: 'دسته‌بندی',
    PublishDate: 'تاریخ انتشار', Author: 'نویسنده', Token: 'توکن', ExpiresAt: 'تاریخ انقضا',
    LogID: 'شناسه رخداد', Action: 'عملیات', Timestamp: 'زمان', Details: 'جزئیات',
    AttendanceID: 'شناسه حضور', Date: 'تاریخ', RecordedBy: 'ثبت‌شده توسط', ReportID: 'شناسه گزارش',
    Mood: 'حال‌وهوا', Meal: 'وعده غذایی', Activities: 'فعالیت‌ها',
    SkillsNotes: 'یادداشت مهارت‌ها', FeedbackID: 'شناسه بازخورد', Traits: 'ویژگی‌ها',
    EnrollmentID: 'شناسه ثبت‌نام', Course: 'دوره', SubmittedAt: 'تاریخ ارسال',
    TuitionID: 'شناسه شهریه', Amount: 'مبلغ', DueDate: 'سررسید', CreatedBy: 'ایجادشده توسط',
    CreatedByUserId: 'شناسه ایجادکننده', CreatedByName: 'نام ایجادکننده', CreatedByRole: 'نقش ایجادکننده',
    BulkChargeId: 'شناسه شارژ گروهی', PaymentID: 'شناسه پرداخت', Method: 'روش پرداخت',
    ExpenseID: 'شناسه هزینه', SalaryID: 'شناسه حقوق', ForMonth: 'برای ماه',
    IncomeID: 'شناسه درآمد', RowID: 'شناسه ردیف', SkillKey: 'کلید مهارت', UpdatedAt: 'تاریخ به‌روزرسانی',
    UpdatedBy: 'به‌روزرسانی‌شده توسط', Area: 'حوزه رشد', DurationMinutes: 'مدت (دقیقه)',
    IsTalentNote: 'یادداشت استعداد', RequestID: 'شناسه درخواست', ReceiptImageUrl: 'تصویر رسید',
    TrackingRef: 'کد پیگیری', ReviewNote: 'یادداشت بررسی', ReviewedBy: 'بررسی‌شده توسط',
    ReviewedAt: 'تاریخ بررسی', LinkedPaymentId: 'شناسه پرداخت مرتبط', Authority: 'کد پیگیری زرین‌پال',
    UserId: 'شناسه کاربر', AnnouncementID: 'شناسه اعلان', AuthorUserID: 'شناسه نویسنده',
    AuthorRole: 'نقش نویسنده', AuthorName: 'نام نویسنده', Scope: 'محدوده', ScopeId: 'شناسه محدوده',
    ScopeLabel: 'عنوان محدوده', ScopeType: 'نوع محدوده', Body: 'متن پیام', BodyText: 'متن',
    MessageID: 'شناسه پیام', FromUserId: 'فرستنده', FromRole: 'نقش فرستنده', FromName: 'نام فرستنده',
    ToUserId: 'گیرنده', ToRole: 'نقش گیرنده', ToName: 'نام گیرنده', IsRead: 'خوانده‌شده',
    PostID: 'شناسه پست', Caption: 'توضیح', LikeID: 'شناسه پسند', UserRole: 'نقش کاربر',
    UserName: 'نام کاربر', CommentID: 'شناسه نظر', PeriodLabel: 'عنوان دوره', ReportText: 'متن گزارش',
    PhotoUrlsJson: 'تصاویر', ParentEditedText: 'ویرایش والد', ParentEditedAt: 'تاریخ ویرایش والد',
    SignatureUrl: 'امضا', ID: 'شناسه', ContractType: 'نوع قرارداد', SignedByUserId: 'امضاکننده',
    SignedByName: 'نام امضاکننده', SignatureUrlSnapshot: 'تصویر امضا', SignedAt: 'تاریخ امضا',
    ApprovedByUserId: 'تأییدکننده', ApprovedByName: 'نام تأییدکننده', ApprovedAt: 'تاریخ تأیید',
    RejectionNote: 'دلیل رد', ConsentFormId: 'شناسه فرم رضایت', ParentNote: 'یادداشت والد',
    Decision: 'تصمیم', AmountPerStudent: 'مبلغ هر دانش‌آموز', TargetType: 'نوع مخاطب',
    TargetLabel: 'عنوان مخاطب', StudentCount: 'تعداد دانش‌آموز', PlanID: 'شناسه طرح',
    TotalAmount: 'مبلغ کل', InstallmentCount: 'تعداد اقساط', StartDate: 'تاریخ شروع',
    Key: 'کلید', Value: 'مقدار'
  };
  function columnLabel(name) { return COLUMN_LABELS[name] || name; }

  ROUTES.database = function (view) {
    if (STATE.session.role !== 'Founder') return renderComingSoon(view, 'دسترسی محدود', 'این بخش فقط برای مؤسس مجموعه در دسترس است.');
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بررسیِ اتصال دیتابیس…</div>';
    api('database', 'getStatus', {}).then(function (res) {
      if (!res.success) { view.innerHTML = emptyState('box', 'خطا در دریافت وضعیتِ دیتابیس', res.message || ''); return; }
      renderDatabase(view, res.status, res.tables);
    }).catch(function (err) { view.innerHTML = emptyState('box', 'خطا', err.message); });
  };

  function renderDatabase(view, status, tables) {
    var driverBadge = status.driver === 'mysql'
      ? (status.connected ? '<span class="badge badge-green">' + icon('checkCirc') + ' متصل به MariaDB</span>' : '<span class="badge badge-coral">' + icon('box') + ' اتصال به MariaDB برقرار نیست</span>')
      : '<span class="badge badge-gold">' + icon('box') + ' حالتِ فایلِ محلی (JSON)</span>';

    view.innerHTML =
      '<div class="section-head"><div><h1>مدیریت دیتابیس</h1><p>مشاهده، مرور و کنترلِ مستقیمِ داده‌های سامانه</p></div><div class="spacer"></div>' +
        '<button class="btn btn-outline" id="btnExportBackup">' + icon('box') + ' دانلود پشتیبان کامل</button>' +
        '<button class="btn btn-danger" id="btnImportBackup">' + icon('key') + ' بازگردانی پشتیبان</button>' +
      '</div>' +
      '<div class="kpi-grid">' +
        kpiCard('box', status.driver === 'mysql' ? 'c-green' : 'c-gold', status.driver === 'mysql' ? 'MariaDB' : 'فایل JSON', 'نوع ذخیره‌سازی') +
        kpiCard('layers', 'c-primary', fa(status.tableCount), 'تعداد جدول‌ها') +
        kpiCard('users', 'c-lavender', fa(status.totalRows), 'مجموع سطرهای ثبت‌شده') +
        kpiCard('shield', status.connected ? 'c-green' : 'c-coral', status.connected ? 'متصل' : 'قطع', 'وضعیتِ اتصال') +
      '</div>' +
      (status.driver === 'mysql' ? '<div class="card card-pad" style="margin-top:14px"><div class="meta num-ltr" style="justify-content:flex-start;gap:16px">' +
        '<span>' + driverBadge + '</span><span>میزبان: ' + escapeHtml(status.host) + ':' + fa(status.port) + '</span><span>پایگاه‌داده: ' + escapeHtml(status.database) + '</span>' +
        (status.lastError ? '<span style="color:var(--ink-danger)">آخرین خطا: ' + escapeHtml(status.lastError) + '</span>' : '') +
      '</div></div>' : '<div class="card card-pad" style="margin-top:14px">' + driverBadge + ' <span style="color:var(--ink-soft);font-size:12px">— برای اتصال به MariaDB واقعی، متغیرهای محیطیِ اتصال (DB_DRIVER برابر mysql) و اطلاعاتِ اتصال را در فایل .env تنظیم کنید.</span></div>') +
      '<div class="section-head" style="margin-top:22px"><h1 style="font-size:16px">جدول‌ها</h1></div>' +
      '<div class="class-grid">' +
        tables.map(function (t) {
          return '<div class="hp-class-card" style="border-top-color:var(--lavender)">' +
            '<h3>' + escapeHtml(tableLabel(t.name)) + '</h3>' +
            '<div class="meta"><span class="db-code-tag num-ltr">' + t.name + '</span></div>' +
            '<div class="meta"><span>تعداد سطر</span><div style="flex:1"></div><b>' + fa(t.rowCount) + '</b></div>' +
            '<div class="foot">' +
              '<button class="btn btn-sm btn-outline" data-browse-table="' + t.name + '">' + icon('search') + ' مرور داده‌ها</button>' +
              '<div style="flex:1"></div>' +
              '<button class="btn btn-icon btn-ghost" title="خالی‌کردنِ کاملِ جدول" data-truncate-table="' + t.name + '">' + icon('trash') + '</button>' +
            '</div>' +
          '</div>';
        }).join('') +
      '</div>';

    onView('[data-browse-table]', 'click', function (e) { openBrowseTableModal(e.currentTarget.getAttribute('data-browse-table'), tables); });
    onView('[data-truncate-table]', 'click', function (e) { openTruncateModal(e.currentTarget.getAttribute('data-truncate-table')); });
    qs('btnExportBackup').addEventListener('click', doExportBackup);
    qs('btnImportBackup').addEventListener('click', openImportBackupModal);
    hxAnimate(view);
  }

  var browseState = { table: '', search: '', offset: 0, limit: 20 };
  function openBrowseTableModal(table, tables) {
    browseState = { table: table, search: '', offset: 0, limit: 20 };
    var meta = tables.filter(function (t) { return t.name === table; })[0];
    var pkCol = meta && meta.columns ? meta.columns[0] : 'id';
    openModal({
      title: 'مرور جدول «' + tableLabel(table) + '»',
      wide: true,
      body:
        '<div class="toolbar" style="margin-top:0">' +
          '<div class="search-box" style="flex:1"><input type="text" id="dbSearch" placeholder="جستجو در محتوای این جدول…"></div>' +
        '</div>' +
        '<div id="dbTableWrap" style="max-height:52vh;overflow:auto;border:1px solid var(--border);border-radius:var(--radius-sm)"></div>' +
        '<div id="dbPager" style="display:flex;align-items:center;gap:8px;margin-top:12px"></div>'
    });
    qs('dbSearch').addEventListener('input', debounce(function (e) { browseState.search = e.target.value; browseState.offset = 0; loadBrowseRows(pkCol); }, 300));
    loadBrowseRows(pkCol);
  }
  function debounce(fn, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; }

  function loadBrowseRows(pkCol) {
    var wrap = qs('dbTableWrap');
    if (!wrap) return;
    wrap.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    api('database', 'getTableRows', { table: browseState.table, limit: browseState.limit, offset: browseState.offset, search: browseState.search }).then(function (res) {
      if (!qs('dbTableWrap')) return; // مودال بسته شده
      if (!res.success) { wrap.innerHTML = emptyState('box', 'خطا', res.message || ''); return; }
      renderBrowseRows(res.rows, res.total, pkCol);
    }).catch(function (err) { if (qs('dbTableWrap')) wrap.innerHTML = emptyState('box', 'خطا', err.message); });
  }

  function renderBrowseRows(rows, total, pkCol) {
    var wrap = qs('dbTableWrap');
    if (!rows.length) { wrap.innerHTML = emptyState('box', 'سطری یافت نشد', ''); qs('dbPager').innerHTML = ''; return; }
    var cols = Object.keys(rows[0]).slice(0, 7);
    wrap.innerHTML = '<table class="data-table"><thead><tr>' +
      cols.map(function (c) { return '<th>' + escapeHtml(columnLabel(c)) + '</th>'; }).join('') + '<th></th>' +
      '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr>' + cols.map(function (c) {
          var v = r[c];
          if (v && typeof v === 'object') v = JSON.stringify(v);
          v = String(v === undefined || v === null ? '' : v);
          if (v.length > 40) v = v.slice(0, 40) + '…';
          return '<td class="num-ltr" style="text-align:right">' + escapeHtml(v) + '</td>';
        }).join('') +
        '<td><button class="btn btn-icon btn-ghost" title="حذف این سطر" data-del-row="' + escapeHtml(r[pkCol]) + '">' + icon('trash') + '</button></td>' +
        '</tr>';
      }).join('') + '</tbody></table>';

    var from = browseState.offset + 1, to = Math.min(browseState.offset + browseState.limit, total);
    qs('dbPager').innerHTML =
      '<span style="font-size:11.5px;color:var(--ink-soft)">نمایش ' + fa(from) + ' تا ' + fa(to) + ' از ' + fa(total) + '</span><div style="flex:1"></div>' +
      '<button class="btn btn-sm btn-outline" id="dbPrev"' + (browseState.offset <= 0 ? ' disabled' : '') + '>قبلی</button>' +
      '<button class="btn btn-sm btn-outline" id="dbNext"' + (to >= total ? ' disabled' : '') + '>بعدی</button>';

    onView('[data-del-row]', 'click', function (e) {
      var key = e.currentTarget.getAttribute('data-del-row');
      if (!confirm('این سطر برای همیشه حذف شود؟')) return;
      api('database', 'deleteRow', { table: browseState.table, rowKey: key }).then(function (res) {
        toast(res.message || (res.success ? 'حذف شد' : 'خطا'), res.success ? 'success' : 'error');
        if (res.success) { loadBrowseRows(pkCol); refreshBootstrap(); }
      }).catch(function (err) { toast(err.message, 'error'); });
    });
    var prevBtn = qs('dbPrev'), nextBtn = qs('dbNext');
    if (prevBtn) prevBtn.addEventListener('click', function () { browseState.offset = Math.max(0, browseState.offset - browseState.limit); loadBrowseRows(pkCol); });
    if (nextBtn) nextBtn.addEventListener('click', function () { browseState.offset += browseState.limit; loadBrowseRows(pkCol); });
  }

  function openTruncateModal(table) {
    openModal({
      title: 'خالی‌کردنِ کاملِ جدول',
      subtitle: 'این عملیات همه‌ی سطرهای جدول «' + tableLabel(table) + '» را برای همیشه حذف می‌کند و قابلِ بازگشت نیست.',
      body:
        '<form id="truncForm">' +
          '<div class="field"><label>برای تایید، نامِ دقیقِ جدول را تایپ کنید: <b class="num-ltr">' + table + '</b></label><input type="text" id="truncInput" class="num-ltr" required></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-danger">' + icon('trash') + ' خالی کن</button></div>' +
        '</form>'
    });
    qs('truncForm').addEventListener('submit', function (e) {
      e.preventDefault();
      api('database', 'truncateTable', { table: table, confirmTable: qs('truncInput').value.trim() }).then(function (res) {
        if (!res.success) return modalMsg(res.message || 'خطا');
        closeModal(); toast(res.message, 'success');
        refreshBootstrap().then(function () { route(); });
      }).catch(function (err) { modalMsg(err.message); });
    });
  }

  function doExportBackup() {
    toast('در حال آماده‌سازیِ فایلِ پشتیبان…');
    api('database', 'exportBackup', {}).then(function (res) {
      if (!res.success) return toast(res.message || 'خطا', 'error');
      var blob = new Blob([JSON.stringify({ exportedAt: res.exportedAt, data: res.data }, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = 'hana-backup-' + res.exportedAt.slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      toast('فایل پشتیبان دانلود شد.', 'success');
    }).catch(function (err) { toast(err.message, 'error'); });
  }

  function openImportBackupModal() {
    openModal({
      title: 'بازگردانیِ کاملِ دیتابیس از پشتیبان',
      subtitle: 'با این کار، تمامِ دادهٔ فعلیِ سامانه با محتوایِ فایلِ انتخابی جایگزین می‌شود. این عملیات قابلِ بازگشت نیست.',
      body:
        '<form id="importForm">' +
          '<div class="field"><label>انتخابِ فایلِ پشتیبان (JSON) *</label><input type="file" id="importFile" accept="application/json" required></div>' +
          '<div class="field"><label>برای تایید، عبارتِ زیر را دقیقاً تایپ کنید: <b>بازنویسی دیتابیس</b></label><input type="text" id="importConfirm" required></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-danger">' + icon('key') + ' بازگردانی کن</button></div>' +
        '</form>'
    });
    qs('importForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var fileInput = qs('importFile');
      if (!fileInput.files || !fileInput.files[0]) return modalMsg('فایل را انتخاب کنید.');
      var reader = new FileReader();
      reader.onload = function () {
        var parsed;
        try { parsed = JSON.parse(reader.result); } catch (err) { return modalMsg('فایلِ انتخابی یک JSON معتبر نیست.'); }
        var payload = parsed && parsed.data ? parsed.data : parsed;
        api('database', 'importBackup', { data: payload, confirmText: qs('importConfirm').value.trim() }).then(function (res) {
          if (!res.success) return modalMsg(res.message || 'خطا');
          closeModal(); toast(res.message, 'success');
          refreshBootstrap().then(function () { route(); });
        }).catch(function (err) { modalMsg(err.message); });
      };
      reader.readAsText(fileInput.files[0]);
    });
  }

  /* ============================================================
   *  پیام‌ها — گفتگوی مستقیم + اطلاعیه‌ها  (پورتِ Messages.gs)
   * ============================================================ */
  var msgTab = 'chat';
  var msgActiveContact = null;
  var msgContactsCache = [];

  ROUTES.messages = function (view) { renderMessages(view); };

  function renderMessages(view) {
    var canAnnounce = ['Teacher', 'Manager', 'Founder'].indexOf(STATE.session.role) !== -1;
    view.innerHTML =
      '<div class="pill-tabs" style="display:inline-flex;margin-bottom:14px">' +
        pillTab('chat', 'گفتگوها', msgTab) + pillTab('ann', 'اطلاعیه‌ها', msgTab) +
      '</div>' +
      '<div id="msgTabBody"></div>';
    onView('.pill-tab', 'click', function (e) { msgTab = e.currentTarget.getAttribute('data-val'); renderMessages(view); });
    var body = view.querySelector('#msgTabBody');
    if (msgTab === 'chat') renderChatTab(body); else renderAnnouncementsTab(body, canAnnounce);
  }

  function findLocalContact(id) { return msgContactsCache.filter(function (c) { return c.id === id; })[0]; }

  function renderChatTab(body) {
    body.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری گفتگوها…</div>';
    api('messages', 'getMessageableContacts', {}).then(function (res) {
      if (!res.success) { body.innerHTML = emptyState('chat', 'خطا', res.message || ''); return; }
      msgContactsCache = res.contacts || [];
      if (!msgContactsCache.length) { body.innerHTML = emptyState('chat', 'مخاطبی موجود نیست', 'با اتصالِ کلاس/دانش‌آموز، مخاطبین این‌جا نمایش داده می‌شوند.'); return; }
      if (!msgActiveContact || !findLocalContact(msgActiveContact)) msgActiveContact = msgContactsCache[0].id;
      body.innerHTML = '<div class="msg-shell show-thread" id="msgShell"><div class="msg-contacts" id="msgContactsList"></div><div class="msg-thread" id="msgThreadPane"></div></div>';
      renderContactsList();
      loadThread(msgActiveContact);
    }).catch(function (err) { body.innerHTML = emptyState('chat', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  function renderContactsList() {
    var wrap = qs('msgContactsList');
    if (!wrap) return;
    wrap.innerHTML = msgContactsCache.map(function (c) {
      return '<button type="button" class="hp-msg-contact-item' + (c.id === msgActiveContact ? ' active' : '') + '" data-cid="' + c.id + '">' +
        avatarHtml(c.name, c.avatarUrl, 'sm') +
        '<div class="mc-info"><div class="mc-name">' + escapeHtml(c.name) + '</div><div class="mc-sub">' + escapeHtml(c.lastMessage || c.subLabel || '') + '</div></div>' +
        (c.unreadCount ? '<span class="mc-badge">' + fa(c.unreadCount > 9 ? '9+' : c.unreadCount) + '</span>' : '') +
      '</button>';
    }).join('');
    onView('.hp-msg-contact-item', 'click', function (e) {
      msgActiveContact = e.currentTarget.getAttribute('data-cid');
      var shell = qs('msgShell'); if (shell) shell.classList.add('show-thread');
      renderContactsList();
      loadThread(msgActiveContact);
    });
  }

  function bubbleHtml(m) {
    var time = m.createdAt ? new Date(m.createdAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : '';
    return '<div class="hp-msg-bubble ' + (m.mine ? 'hp-mine' : 'hp-theirs') + '">' + escapeHtml(m.body) +
      '<span class="time">' + fa(time) + (m.mine && m.isRead ? ' · دیده‌شد' : '') + '</span></div>';
  }
  function renderMsgBubbles(list) {
    var el = qs('msgList');
    if (!el) return;
    el.innerHTML = list.length ? list.map(bubbleHtml).join('') : '<div class="empty-state" style="height:100%">' + icon('chat') + '<b>گفتگویی وجود ندارد</b><span>اولین پیام را بفرستید.</span></div>';
    el.scrollTop = el.scrollHeight;
  }
  function appendMsgBubble(m) {
    var el = qs('msgList');
    if (!el) return;
    if (el.querySelector('.empty-state')) el.innerHTML = '';
    el.insertAdjacentHTML('beforeend', bubbleHtml(m));
    el.scrollTop = el.scrollHeight;
  }

  function loadThread(otherUserId) {
    var pane = qs('msgThreadPane');
    if (!pane) return;
    var c = findLocalContact(otherUserId);
    pane.innerHTML =
      '<div class="msg-thread-head"><button type="button" class="msg-back-btn" id="msgBackBtn">' + icon('chevron') + '</button>' +
        avatarHtml(c ? c.name : '', c ? c.avatarUrl : '', 'sm') +
        '<div><div class="mc-name">' + escapeHtml(c ? c.name : '') + '</div><div class="mc-sub">' + escapeHtml((c && c.subLabel) || '') + '</div></div>' +
      '</div>' +
      '<div class="msg-list" id="msgList"><div class="loading-block"><div class="spinner"></div></div></div>' +
      '<form class="msg-compose" id="msgComposeForm"><input type="text" id="msgInput" placeholder="پیام خود را بنویسید…" autocomplete="off" required><button type="submit" class="btn btn-primary btn-icon">' + icon('send') + '</button></form>';
    qs('msgBackBtn').addEventListener('click', function () { var shell = qs('msgShell'); if (shell) shell.classList.remove('show-thread'); });
    api('messages', 'getConversationThread', { otherUserId: otherUserId }).then(function (res) {
      if (!res.success) { qs('msgList').innerHTML = emptyState('chat', 'خطا', res.message || ''); return; }
      renderMsgBubbles(res.messages || []);
      var lc = findLocalContact(otherUserId); if (lc) lc.unreadCount = 0;
      renderContactsList();
    });
    qs('msgComposeForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = qs('msgInput'); var text = input.value.trim();
      if (!text) return;
      input.disabled = true;
      api('messages', 'sendDirectMessage', { toUserId: otherUserId, body: text }).then(function (res) {
        input.disabled = false;
        if (!res.success) return toast(res.message || 'خطا در ارسال پیام', 'error');
        input.value = '';
        appendMsgBubble(res.message);
        var c2 = findLocalContact(otherUserId); if (c2) { c2.lastMessage = text; c2.lastAt = Date.now(); }
        renderContactsList();
      }).catch(function (err) { input.disabled = false; toast(err.message || 'خطا', 'error'); });
    });
  }

  function annCardHtml(a) {
    var canDelete = a.authorUserId === STATE.session.userId || STATE.session.role === 'Manager' || STATE.session.role === 'Founder';
    return '<div class="card ann-card">' +
      '<div class="ann-head">' + avatarHtml(a.authorName, a.authorAvatarUrl, 'sm') +
        '<div><div class="li-title">' + escapeHtml(a.authorName) + ' <span class="badge badge-primary">' + escapeHtml(a.authorRoleLabel) + '</span></div>' +
        '<div class="li-sub">' + escapeHtml(a.scopeLabel) + ' · ' + jd(a.createdAt) + '</div></div>' +
        '<div class="li-spacer"></div>' + (canDelete ? '<button type="button" class="btn btn-icon btn-ghost ann-delete-btn" data-id="' + a.id + '">' + icon('trash') + '</button>' : '') +
      '</div>' +
      (a.title ? '<h3 class="ann-title">' + escapeHtml(a.title) + '</h3>' : '') +
      '<p class="ann-body">' + escapeHtml(a.body) + '</p>' +
    '</div>';
  }

  function renderAnnouncementsTab(body, canAnnounce) {
    body.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری اطلاعیه‌ها…</div>';
    var fn = STATE.session.role === 'Parent' ? 'getAnnouncementsForParent' : 'getAnnouncementsForManagement';
    api('messages', fn, {}).then(function (res) {
      if (!res.success) { body.innerHTML = emptyState('megaphone', 'اطلاعیه‌ای نیست', res.message || ''); return; }
      var list = res.announcements || [];
      body.innerHTML =
        (canAnnounce ? '<div class="section-head" style="margin-bottom:14px"><div class="spacer"></div><button type="button" class="btn btn-primary btn-sm" id="btnNewAnnouncement">' + icon('plus') + ' اطلاعیه جدید</button></div>' : '') +
        (list.length ? list.map(annCardHtml).join('') : emptyState('megaphone', 'اطلاعیه‌ای ثبت نشده', ''));
      if (canAnnounce) qs('btnNewAnnouncement').addEventListener('click', function () { openAnnouncementModal(body, canAnnounce); });
      onView('.ann-delete-btn', 'click', function (e) {
        var id = e.currentTarget.getAttribute('data-id');
        if (!confirm('این اطلاعیه حذف شود؟')) return;
        api('messages', 'deleteAnnouncement', { announcementId: id }).then(function (res2) {
          if (!res2.success) return toast(res2.message || 'خطا', 'error');
          toast(res2.message, 'success'); renderAnnouncementsTab(body, canAnnounce);
        });
      });
    }).catch(function (err) { body.innerHTML = emptyState('megaphone', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  function openAnnouncementModal(body, canAnnounce) {
    var role = STATE.session.role;
    var scopeOptionsHtml = role === 'Teacher'
      ? '<option value="Class">کلاسِ من</option><option value="Student">یک ولیِ خاص</option>'
      : '<option value="All">همه‌ی اولیا</option><option value="Class">یک کلاسِ خاص</option><option value="Student">یک دانش‌آموزِ خاص</option>';
    openModal({
      title: 'ارسالِ اطلاعیه',
      body:
        '<form id="annForm">' +
          '<div class="field"><label>دامنه *</label><select id="a_scope">' + scopeOptionsHtml + '</select></div>' +
          '<div class="field" id="a_scopeIdWrap" style="display:none"><label id="a_scopeIdLabel">انتخاب کنید</label><select id="a_scopeId"></select></div>' +
          '<div class="field"><label>عنوان (اختیاری)</label><input type="text" id="a_title"></div>' +
          '<div class="field"><label>متنِ اطلاعیه *</label><textarea id="a_body" rows="4" required></textarea></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary">' + icon('send') + ' ارسال</button></div>' +
        '</form>',
      onMount: function () {
        var scopeSel = qs('a_scope');
        function refreshScopeIdField() {
          var val = scopeSel.value;
          var wrap = qs('a_scopeIdWrap');
          if (val === 'All') { wrap.style.display = 'none'; return; }
          wrap.style.display = '';
          qs('a_scopeIdLabel').textContent = val === 'Class' ? 'انتخابِ کلاس' : 'انتخابِ دانش‌آموز';
          if (val === 'Class') {
            qs('a_scopeId').innerHTML = (role === 'Teacher' && STATE.myClass.classId !== 'ALL') ?
              ('<option value="' + STATE.myClass.classId + '">' + escapeHtml(STATE.myClass.className) + '</option>') : classOptionsHtml();
          } else if (role === 'Teacher') {
            qs('a_scopeId').innerHTML = '<option value="">در حال بارگذاری…</option>';
            api('messages', 'getMyClassStudentsForAnnouncement', {}).then(function (res) {
              qs('a_scopeId').innerHTML = (res.students || []).map(function (s) { return '<option value="' + s.id + '">' + escapeHtml(s.fullName) + '</option>'; }).join('') || '<option value="">دانش‌آموزی نیست</option>';
            });
          } else {
            qs('a_scopeId').innerHTML = studentOptionsHtml();
          }
        }
        scopeSel.addEventListener('change', refreshScopeIdField);
        refreshScopeIdField();
        qs('annForm').addEventListener('submit', function (e) {
          e.preventDefault();
          var scope = scopeSel.value;
          var scopeId = scope === 'All' ? '' : qs('a_scopeId').value;
          api('messages', 'sendAnnouncement', { form: { scope: scope, scopeId: scopeId, title: qs('a_title').value.trim(), body: qs('a_body').value.trim() } }).then(function (res) {
            if (!res.success) return modalMsg(res.message || 'خطا');
            closeModal(); toast(res.message, 'success');
            renderAnnouncementsTab(body, canAnnounce);
          }).catch(function (err) { modalMsg(err.message || 'خطا'); });
        });
      }
    });
  }

  /* ============================================================
   *  گزارش روزانه — پورتِ DailyReport.gs
   * ============================================================ */
  var DR_MOODS = [
    { key: 'Happy', label: 'شاد و سرحال', emoji: '😊' },
    { key: 'Calm', label: 'آرام', emoji: '🙂' },
    { key: 'Tired', label: 'خسته', emoji: '😴' },
    { key: 'Upset', label: 'ناراحت', emoji: '😕' },
    { key: 'Sick', label: 'بی‌حال/بیمار', emoji: '🤒' }
  ];
  var DR_MEALS = [
    { key: 'Full', label: 'کامل خورد' }, { key: 'Partial', label: 'تا حدی خورد' },
    { key: 'Little', label: 'کم خورد' }, { key: 'None', label: 'میل نکرد' }
  ];
  var drState = { date: (window.__localIsoDate ? window.__localIsoDate() : new Date().toISOString().slice(0, 10)) };

  ROUTES.dailyreport = function (view) {
    var role = STATE.session.role;
    if (role === 'Teacher') return renderTeacherDailyReport(view);
    if (role === 'Parent') return renderParentDailyReport(view);
    return renderComingSoon(view, 'گزارش روزانه', 'این بخش برای نقش شما در دسترس نیست.');
  };

  /* ============================================================
   *  گزارشِ روزانه‌ی معلم — تابلوی گروهی (ثبت/ویرایشِ چند دانش‌آموز در یک صفحه)
   * ============================================================ */
  var DRB = { q: '', sel: {}, exp: {}, draft: {}, orig: {} };

  function drEmptyEntry() { return { mood: '', meal: '', activities: '', skillsNotes: '' }; }
  function drIsEmpty(d) { return !d.mood && !d.meal && !String(d.activities || '').trim() && !String(d.skillsNotes || '').trim(); }
  function drSame(a, b) { return a.mood === b.mood && a.meal === b.meal && (a.activities || '') === (b.activities || '') && (a.skillsNotes || '') === (b.skillsNotes || ''); }
  function drStatusOf(id) {
    var d = DRB.draft[id] || drEmptyEntry(), o = DRB.orig[id];
    if (o && drSame(d, o)) return { label: 'ثبت‌شده', tone: '' };
    if (!drIsEmpty(d)) return { label: 'تغییرِ ذخیره‌نشده', tone: 'gold' };
    return { label: 'ثبت‌نشده', tone: 'gray' };
  }

  function renderTeacherDailyReport(view) {
    var c = STATE.myClass;
    if (!c || !c.classId) { view.innerHTML = hxEmpty('calendar', 'به کلاسی متصل نیستید', 'حسابِ شما هنوز به هیچ کلاسی اختصاص داده نشده.'); return; }
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاریِ گزارش‌های امروز…</div>';
    api('dailyReport', 'getMyClassDailyReportsForDate', { dateStr: drState.date }).then(function (res) {
      var reports = (res && res.success && res.reports) || {};
      DRB.sel = {}; DRB.exp = {}; DRB.draft = {}; DRB.orig = {};
      (c.students || []).forEach(function (s) {
        var r = reports[s.id];
        var entry = r ? { mood: r.mood, meal: r.meal, activities: r.activities, skillsNotes: r.skillsNotes } : drEmptyEntry();
        DRB.draft[s.id] = { mood: entry.mood, meal: entry.meal, activities: entry.activities, skillsNotes: entry.skillsNotes };
        DRB.orig[s.id] = r ? entry : null;
      });
      renderTeacherDailyReportBoard(view, c);
    }).catch(function (err) { view.innerHTML = hxEmpty('calendar', 'خطا در بارگذاری', err.message || ''); });
  }

  function drMoodBtns(id, cur, cls) {
    return DR_MOODS.map(function (m) {
      return '<button type="button" class="hp-hf-mood-btn' + (m.key === cur ? ' active' : '') + '" data-dr-mood="' + id + '|' + m.key + '"><span class="hp-emoji">' + m.emoji + '</span>' + escapeHtml(m.label) + '</button>';
    }).join('');
  }
  function drMealBtns(id, cur) {
    return DR_MEALS.map(function (x) { return '<button type="button" class="pill-tab' + (x.key === cur ? ' active' : '') + '" data-dr-meal="' + id + '|' + x.key + '">' + escapeHtml(x.label) + '</button>'; }).join('');
  }

  function drSummaryChip(d) {
    if (drIsEmpty(d)) return '<span class="dr-sum muted">هنوز چیزی وارد نشده</span>';
    var m = DR_MOOD_MAP[d.mood];
    var bits = [];
    if (m) bits.push(m.emoji + ' ' + m.label);
    var meal = DR_MEALS.filter(function (x) { return x.key === d.meal; })[0]; if (meal) bits.push('🍽️ ' + meal.label);
    return '<span class="dr-sum">' + bits.map(escapeHtml).join(' · ') + '</span>' + (d.activities ? '<span class="dr-sum-note">' + escapeHtml(d.activities) + '</span>' : '');
  }

  function drCardHtml(s) {
    var id = s.id, d = DRB.draft[id] || drEmptyEntry(), st = drStatusOf(id), exp = !!DRB.exp[id], sel = !!DRB.sel[id];
    var head = '<div class="dr-card-head">' +
        '<label class="dr-check"><input type="checkbox" data-dr-sel="' + id + '"' + (sel ? ' checked' : '') + '></label>' +
        avatarHtml(s.fullName, s.imageUrl, 'sm') +
        '<div class="dr-card-name"><b>' + escapeHtml(s.fullName) + '</b>' + (exp ? '' : drSummaryChip(d)) + '</div>' +
        '<span class="hx-tag' + (st.tone ? ' ' + st.tone : '') + '">' + st.label + '</span>' +
        '<button type="button" class="dr-toggle" data-dr-toggle="' + id + '" aria-label="' + (exp ? 'بستن' : 'باز کردن') + '">' + icon('chevron') + '</button>' +
      '</div>';
    if (!exp) return '<article class="dr-card" data-card="' + id + '">' + head + '</article>';
    return '<article class="dr-card open" data-card="' + id + '">' + head +
      '<div class="dr-card-body">' +
        '<div class="field"><label>خلق و خو</label><div class="hp-hf-mood-row">' + drMoodBtns(id, d.mood) + '</div></div>' +
        '<div class="field"><label>تغذیه</label><div class="pill-tabs" style="flex-wrap:wrap;height:auto;justify-content:flex-start">' + drMealBtns(id, d.meal) + '</div></div>' +
        '<div class="field"><label>فعالیت‌های امروز</label><textarea data-dr-act="' + id + '" rows="2" placeholder="مثلاً: کاردستی، نقاشی، بازی گروهی…">' + escapeHtml(d.activities) + '</textarea></div>' +
        '<div class="field"><label>یادداشت مهارتی (اختیاری)</label><textarea data-dr-skill="' + id + '" rows="2">' + escapeHtml(d.skillsNotes) + '</textarea></div>' +
        '<div class="dr-card-acts"><button type="button" class="btn btn-sm btn-primary" data-dr-savecard="' + id + '">' + icon('checkCirc') + ' ذخیره‌ی همین دانش‌آموز</button></div>' +
      '</div></article>';
  }

  function drDirtyList() {
    return Object.keys(DRB.draft).filter(function (id) {
      var d = DRB.draft[id]; if (drIsEmpty(d)) return false;
      var o = DRB.orig[id]; return !o || !drSame(d, o);
    });
  }

  function renderTeacherDailyReportBoard(view, c) {
    var students = c.students || [];
    var q = DRB.q.trim();
    var visible = q ? students.filter(function (s) { return s.fullName && s.fullName.indexOf(q) > -1; }) : students;
    var doneCount = students.filter(function (s) { var o = DRB.orig[s.id]; return o && drSame(DRB.draft[s.id], o); }).length;
    var selCount = Object.keys(DRB.sel).filter(function (k) { return DRB.sel[k]; }).length;
    var dirty = drDirtyList();

    view.innerHTML =
      '<div class="hx-panel-head t-sage"><span class="ic">' + icon('clipboard') + '</span>' +
        '<span class="tt"><h3>گزارشِ روزانه — کلاسِ ' + escapeHtml(c.className) + '</h3><p>' + fa(doneCount) + ' از ' + fa(students.length) + ' دانش‌آموز امروز گزارش دارند</p></span>' +
        '<input type="date" id="drDate" value="' + drState.date + '" class="select-chip num-ltr"></div>' +
      '<div class="dr-toolbar">' +
        '<div class="dr-search"><span>' + icon('search') + '</span><input type="search" id="drQ" placeholder="جست‌وجوی نامِ دانش‌آموز…" value="' + escapeHtml(DRB.q) + '"></div>' +
        '<button type="button" class="btn btn-outline btn-sm" id="drSelUndone">' + icon('checkCirc') + ' انتخابِ ثبت‌نشده‌ها</button>' +
        (selCount ? '<button type="button" class="btn btn-outline btn-sm" id="drSelClear">لغوِ انتخاب (' + fa(selCount) + ')</button>' : '') +
      '</div>' +
      (selCount ? '<div class="dr-bulkbar"><b>اعمال به ' + fa(selCount) + ' دانش‌آموزِ انتخاب‌شده:</b>' +
        '<div class="hp-hf-mood-row sm">' + DR_MOODS.map(function (m) { return '<button type="button" class="hp-hf-mood-btn sm" data-dr-bulk-mood="' + m.key + '"><span class="hp-emoji">' + m.emoji + '</span>' + escapeHtml(m.label) + '</button>'; }).join('') + '</div>' +
        '<div class="pill-tabs" style="flex-wrap:wrap;height:auto;justify-content:flex-start">' + DR_MEALS.map(function (x) { return '<button type="button" class="pill-tab" data-dr-bulk-meal="' + x.key + '">' + escapeHtml(x.label) + '</button>'; }).join('') + '</div>' +
      '</div>' : '') +
      '<div class="dr-list">' + (visible.length ? visible.map(drCardHtml).join('') : hxEmpty('users', 'موردی یافت نشد', 'جست‌وجو را تغییر دهید.')) + '</div>' +
      (dirty.length ? '<div class="dr-savebar"><span>' + fa(dirty.length) + ' گزارشِ ذخیره‌نشده</span><button type="button" class="btn btn-primary" id="drSaveAll">' + icon('checkCirc') + ' ذخیره‌ی همه</button></div>' : '');

    qs('drDate').addEventListener('change', function (e) { drState.date = e.target.value; renderTeacherDailyReport(view); });
    var qi = qs('drQ'); qi.addEventListener('input', function () { DRB.q = qi.value; renderTeacherDailyReportBoard(view, c); });
    qs('drSelUndone').addEventListener('click', function () {
      students.forEach(function (s) { if (drIsEmpty(DRB.draft[s.id])) DRB.sel[s.id] = true; });
      renderTeacherDailyReportBoard(view, c);
    });
    var clr = qs('drSelClear'); if (clr) clr.addEventListener('click', function () { DRB.sel = {}; renderTeacherDailyReportBoard(view, c); });

    onView('[data-dr-sel]', 'change', function (e) { var id = e.currentTarget.getAttribute('data-dr-sel'); DRB.sel[id] = e.currentTarget.checked; renderTeacherDailyReportBoard(view, c); });
    onView('[data-dr-toggle]', 'click', function (e) { var id = e.currentTarget.getAttribute('data-dr-toggle'); DRB.exp[id] = !DRB.exp[id]; renderTeacherDailyReportBoard(view, c); });
    onView('[data-dr-mood]', 'click', function (e) { var p = e.currentTarget.getAttribute('data-dr-mood').split('|'); DRB.draft[p[0]].mood = p[1]; renderTeacherDailyReportBoard(view, c); });
    onView('[data-dr-meal]', 'click', function (e) { var p = e.currentTarget.getAttribute('data-dr-meal').split('|'); DRB.draft[p[0]].meal = p[1]; renderTeacherDailyReportBoard(view, c); });
    onView('[data-dr-act]', 'change', function (e) { var id = e.currentTarget.getAttribute('data-dr-act'); DRB.draft[id].activities = e.currentTarget.value; renderTeacherDailyReportBoard(view, c); });
    onView('[data-dr-skill]', 'change', function (e) { var id = e.currentTarget.getAttribute('data-dr-skill'); DRB.draft[id].skillsNotes = e.currentTarget.value; renderTeacherDailyReportBoard(view, c); });

    onView('[data-dr-bulk-mood]', 'click', function (e) { var k = e.currentTarget.getAttribute('data-dr-bulk-mood'); Object.keys(DRB.sel).forEach(function (id) { if (DRB.sel[id]) DRB.draft[id].mood = k; }); renderTeacherDailyReportBoard(view, c); });
    onView('[data-dr-bulk-meal]', 'click', function (e) { var k = e.currentTarget.getAttribute('data-dr-bulk-meal'); Object.keys(DRB.sel).forEach(function (id) { if (DRB.sel[id]) DRB.draft[id].meal = k; }); renderTeacherDailyReportBoard(view, c); });

    onView('[data-dr-savecard]', 'click', function (e) { drSaveEntries(view, [e.currentTarget.getAttribute('data-dr-savecard')]); });
    var saveAll = qs('drSaveAll'); if (saveAll) saveAll.addEventListener('click', function () { drSaveEntries(view, dirty); });

    hxAnimate(view);
  }

  function drSaveEntries(view, ids) {
    var entries = ids.map(function (id) { return { studentId: id, form: DRB.draft[id] }; }).filter(function (e) { return !drIsEmpty(e.form); });
    if (!entries.length) return;
    api('dailyReport', 'saveDailyReportsBulk', { dateStr: drState.date, entries: entries }).then(function (res) {
      toast(res.message || (res.success ? 'ذخیره شد' : 'خطا در ذخیره'), res.success ? 'success' : 'error');
      renderTeacherDailyReport(view);
    }).catch(function (err) { toast(err.message, 'error'); });
  }

  var DR_MOOD_MAP = {}; DR_MOODS.forEach(function (m) { DR_MOOD_MAP[m.key] = m; });

  function renderParentDailyReport(view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    api('dailyReport', 'getDailyReportsForChild', { limit: 30 }).then(function (res) {
      if (!res.success) { view.innerHTML = emptyState('calendar', 'خطا', res.message || ''); return; }
      var reports = res.reports || [];
      view.innerHTML =
        '<div class="section-head"><div><h1>گزارش‌های روزانه</h1><p>تاریخچه‌ی ' + fa(reports.length) + ' روزِ اخیر فرزند شما</p></div></div>' +
        (reports.length ? reports.map(function (r) {
          var moodInfo = DR_MOOD_MAP[r.mood];
          return '<div class="card card-pad" style="margin-bottom:12px">' +
            '<div style="display:flex;align-items:center;gap:10px">' +
              (moodInfo ? '<span style="font-size:22px">' + moodInfo.emoji + '</span>' : '') +
              '<b style="font-size:13px">' + jd(r.date) + '</b><div style="flex:1"></div>' +
              (r.moodLabel ? '<span class="badge badge-primary">' + escapeHtml(r.moodLabel.replace(/[^\u0600-\u06FF\s]/g, '').trim()) + '</span>' : '') +
            '</div>' +
            '<div class="meta" style="margin-top:8px;gap:14px">' +
              (r.mealLabel ? '<span>🍽️ ' + escapeHtml(r.mealLabel) + '</span>' : '') +
            '</div>' +
            (r.activities ? '<p style="font-size:12.5px;color:var(--ink-soft);margin:10px 0 0;line-height:1.9"><b style="color:var(--ink)">فعالیت‌ها:</b> ' + escapeHtml(r.activities) + '</p>' : '') +
            (r.narrative ? '<p class="hx-daily-story">' + escapeHtml(r.narrative) + '</p>' : '') + (r.homeTip ? '<p class="hx-daily-tip"><span>🏡</span><b>پیشنهادِ امشب در خانه</b>' + escapeHtml(r.homeTip) + '</p>' : '') + (r.skillsNotes ? '<p style="font-size:12.5px;color:var(--ink-soft);margin:6px 0 0;line-height:1.9"><b style="color:var(--ink)">یادداشت:</b> ' + escapeHtml(r.skillsNotes) + '</p>' : '') +
          '</div>';
        }).join('') : emptyState('calendar', 'هنوز گزارشی ثبت نشده', 'به‌محض ثبتِ اولین گزارشِ روزانه توسط معلم، اینجا نمایش داده می‌شود.'));
    }).catch(function (err) { view.innerHTML = emptyState('calendar', 'خطا', err.message); });
  }


  /* ============================================================
   *  بازخوردِ خانه — پورتِ HomeFeedback.gs
   *  (برعکسِ گزارشِ روزانه: اینجا خودِ اولیا رفتار و حالِ کودک را در خانه ثبت می‌کنند)
   *  از همان HF_MOODS/HF_TRAITS تعریف‌شده برایِ ویجتِ داشبورد استفاده می‌شود.
   * ============================================================ */

  /* ============================================================
   *  «رشد نرم» + «پل خانه» — کمک‌هایِ ظاهریِ ولی/مدیر/مؤسس (فقط HTML؛ بدونِ منطقِ جدید)
   * ============================================================ */
  function spHero(iconName, tone, title, sub, right) {
    return '<div class="sp-hero sp-in ' + (tone || '') + '"><span class="sp-hero-ic">' + icon(iconName) + '</span>' +
      '<div class="sp-hero-tt"><h2>' + escapeHtml(title) + '</h2>' + (sub ? '<p>' + escapeHtml(sub) + '</p>' : '') + '</div>' +
      (right ? '<div class="sp-hero-act">' + right + '</div>' : '') + '</div>';
  }
  function spSwitch(children, activeId) {
    return children.length > 1 ? '<div class="pd-child-switch sp-in" style="--i:1">' + children.map(function (c) {
      return '<button type="button" class="pd-child-chip' + (c.id === activeId ? ' active' : '') + '" data-child="' + c.id + '">' + avatarHtml(c.fullName, c.imageUrl, 'sm') + '<span>' + escapeHtml(c.fullName) + '</span></button>';
    }).join('') + '</div>' : '';
  }
  function spEmpty(iconName, title, sub) {
    return '<div class="sp-empty sp-in">' + icon(iconName) + '<b>' + escapeHtml(title) + '</b>' + (sub ? '<span>' + escapeHtml(sub) + '</span>' : '') + '</div>';
  }
  function spSkel(n) { var h = ''; for (var i = 0; i < (n || 3); i++) h += '<div class="sp-skel"></div>'; return '<div class="sp-grid">' + h + '</div>'; }
  function spStat(cls, num, label) { return '<div class="sp-stat ' + cls + '"><b>' + fa(num) + '</b><span>' + escapeHtml(label) + '</span></div>'; }
  function spSearchBox(id, ph) { return '<label class="sp-search">' + icon('search') + '<input type="search" id="' + id + '" placeholder="' + escapeHtml(ph) + '" autocomplete="off"></label>'; }
  /** فیلترِ صرفاً نمایشیِ کارت‌هایِ از قبل رندرشده (data-status / data-q) */
  function spBindFilter(root, searchId, segId) {
    if (!root) return;
    var q = '', st = 'all';
    function apply() {
      var shown = 0;
      Array.prototype.forEach.call(root.querySelectorAll('[data-sp-q]'), function (el) {
        var ok = (st === 'all' || el.getAttribute('data-status') === st || (st === 'attn' && /^(Rejected|RevisionRequested)$/.test(el.getAttribute('data-status')))) &&
          (!q || el.getAttribute('data-sp-q').indexOf(q) !== -1);
        el.hidden = !ok; if (ok) shown++;
      });
      Array.prototype.forEach.call(root.querySelectorAll('[data-sp-sec]'), function (sec) {
        sec.hidden = !sec.querySelector('[data-sp-q]:not([hidden])');
      });
      var none = root.querySelector('#spNoMatch'); if (none) none.hidden = shown > 0;
    }
    var si = document.getElementById(searchId);
    if (si) si.addEventListener('input', function () { q = si.value.trim().toLowerCase(); apply(); });
    var sg = document.getElementById(segId);
    if (sg) sg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-sp-f]'); if (!b) return;
      st = b.getAttribute('data-sp-f');
      Array.prototype.forEach.call(sg.querySelectorAll('button'), function (x) { x.classList.toggle('on', x === b); });
      apply();
    });
  }
  function spMoodMix(entries) {
    var cnt = {}; entries.forEach(function (e) { if (e.mood) cnt[e.mood] = (cnt[e.mood] || 0) + 1; });
    return HF_MOODS.filter(function (m) { return cnt[m.key]; }).map(function (m) {
      return '<span><b>' + m.emoji + '</b>' + escapeHtml(m.label) + ' · ' + fa(cnt[m.key]) + '</span>';
    }).join('');
  }
  function spHfEntryHtml(name, imageUrl, entry, idx, dateLabel) {
    var m = entry && HF_MOOD_MAP[entry.mood];
    return '<div class="sp-card sp-hf sp-in lift" style="--i:' + Math.min(idx || 0, 12) + '" data-sp-q="' + escapeHtml(String(name || '').toLowerCase()) + '">' +
      (imageUrl !== null && imageUrl !== undefined ? avatarHtml(name, imageUrl, 'sm') : '<span class="sp-hf-e">' + (m ? m.emoji : '🙂') + '</span>') +
      '<div class="sp-hf-b"><b>' + escapeHtml(name || '') + (m && imageUrl !== null && imageUrl !== undefined ? ' <span style="font-size:18px">' + m.emoji + '</span>' : '') + '</b>' +
        (dateLabel ? '<small>' + dateLabel + '</small>' : '') +
        (entry.traitLabels && entry.traitLabels.length ? '<div class="sp-tags">' + entry.traitLabels.map(function (t) { return '<span class="sp-tag">' + escapeHtml(t) + '</span>'; }).join('') + '</div>' : '') +
        (entry.note ? '<p>' + escapeHtml(entry.note) + '</p>' : '') +
      '</div></div>';
  }

  var HF_MOOD_MAP = {}; HF_MOODS.forEach(function (m) { HF_MOOD_MAP[m.key] = m; });
  var hfState = { date: (window.__localIsoDate ? window.__localIsoDate() : new Date().toISOString().slice(0, 10)) };
  var hfStudentId = '';

  ROUTES.homefeedback = function (view) {
    var role = STATE.session.role;
    if (role === 'Parent') return renderParentHomeFeedback(view);
    if (role === 'Teacher') return renderTeacherHomeFeedback(view);
    if (role === 'Manager' || role === 'Founder') return renderManagerHomeFeedback(view);
    return renderComingSoon(view, 'بازخورد خانه', 'این بخش برای نقش شما در دسترس نیست.');
  };

  function hfReadonlyCardHtml(fullName, imageUrl, entry) {
    if (!entry) {
      return '<div class="simple-list-item">' + avatarHtml(fullName, imageUrl, 'sm') +
        '<div class="li-title">' + escapeHtml(fullName) + '</div><div class="li-spacer"></div>' +
        '<span class="badge badge-gray">ثبت‌نشده</span></div>';
    }
    var m = HF_MOOD_MAP[entry.mood];
    return '<div class="card card-pad" style="margin-bottom:10px">' +
      '<div style="display:flex;align-items:center;gap:10px">' + avatarHtml(fullName, imageUrl, 'sm') +
        '<b style="font-size:13px">' + escapeHtml(fullName) + '</b>' +
        (m ? '<span style="font-size:18px;margin-inline-start:4px">' + m.emoji + '</span>' : '') +
        '<div style="flex:1"></div><span class="badge badge-green">ثبت‌شده</span>' +
      '</div>' +
      (entry.traitLabels && entry.traitLabels.length ? '<div class="meta" style="margin-top:8px;gap:8px;flex-wrap:wrap">' + entry.traitLabels.map(function (t) { return '<span class="badge badge-gray">' + escapeHtml(t) + '</span>'; }).join('') + '</div>' : '') +
      (entry.note ? '<p style="font-size:12.5px;color:var(--ink-soft);margin:8px 0 0;line-height:1.9">' + escapeHtml(entry.note) + '</p>' : '') +
    '</div>';
  }

  function renderParentHomeFeedback(view) {
    view.innerHTML = '<div class="sp">' + spSkel(2) + '</div>';
    api('parent', 'getParentChildrenList', {}).then(function (res) {
      var children = (res.success && res.children) || [];
      if (!children.length) { view.innerHTML = '<div class="sp">' + spEmpty('heart', 'فرزندی متصل نیست', (res && res.message) || '') + '</div>'; return; }
      if (!hfStudentId || !children.some(function (c) { return c.id === hfStudentId; })) hfStudentId = children[0].id;
      view.innerHTML = '<div class="sp">' +
        spHero('heart', 'coral', 'بازخورد خانه', 'چند ثانیه برای معلم بنویسید فرزندتان چطور بود') +
        spSwitch(children, hfStudentId) +
        '<div id="hfBody">' + spSkel(2) + '</div></div>';
      onView('.pd-child-chip', 'click', function (e) { hfStudentId = e.currentTarget.getAttribute('data-child'); renderParentHomeFeedback(view); });
      loadParentHomeFeedbackBody(view.querySelector('#hfBody'), hfStudentId);
    }).catch(function (err) { view.innerHTML = '<div class="sp">' + spEmpty('heart', 'خطا در ارتباط با سرور', err.message || '') + '</div>'; });
  }

  function loadParentHomeFeedbackBody(body, studentId) {
    if (!body) return;
    body.innerHTML = spSkel(2);
    var today = (window.__localIsoDate ? window.__localIsoDate() : new Date().toISOString().slice(0, 10));
    Promise.all([
      api('homeFeedback', 'getHomeFeedbackForDate', { studentId: studentId, dateStr: today }),
      api('homeFeedback', 'getHomeFeedbackForChild', { studentId: studentId, limit: 20 })
    ]).then(function (results) {
      var todayRes = results[0], histRes = results[1];
      renderHomeFeedbackEntryForm(body, studentId, today, (todayRes && todayRes.entry) || null, (histRes && histRes.entries) || []);
    }).catch(function (err) { body.innerHTML = spEmpty('heart', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  function renderHomeFeedbackEntryForm(body, studentId, dateStr, entry, history) {
    var chosen = { mood: entry ? entry.mood : '', traits: entry ? entry.traits.slice() : [] };
    var historyHtml = history.length ? '<ul class="sp-tl">' + history.map(function (h, i) {
      var m = HF_MOOD_MAP[h.mood];
      return '<li class="sp-tl-i sp-in" style="--i:' + Math.min(i, 10) + '"><span class="sp-tl-dot">' + (m ? m.emoji : '🙂') + '</span>' +
        '<div class="sp-tl-b"><div><b>' + (m ? escapeHtml(m.label) : 'ثبت‌شده') + '</b><time>' + jd(h.date) + '</time></div>' +
        (h.traitLabels && h.traitLabels.length ? '<div class="sp-tags">' + h.traitLabels.map(function (t) { return '<span class="sp-tag">' + escapeHtml(t) + '</span>'; }).join('') + '</div>' : '') +
        (h.note ? '<p>' + escapeHtml(h.note) + '</p>' : '') + '</div></li>';
    }).join('') + '</ul>' : spEmpty('heart', 'هنوز تاریخچه‌ای نیست', 'بعد از اولین ثبت، اینجا می‌بینید.');

    body.innerHTML =
      '<div class="sp-card sp-in" style="--i:1"><div class="sp-card-h"><span class="ic">' + icon('heart') + '</span><h3>امروز — ' + fa(dateStr) + '</h3>' +
        '<span class="sp-today' + (entry ? ' done' : '') + '">' + (entry ? 'ثبت شده ✓' : 'هنوز ثبت نشده') + '</span></div>' +
      '<div class="sp-form">' +
        '<div class="field"><label class="sp-l">حالِ فرزندتان چطور بود؟</label><div class="hp-hf-mood-row sp-moods">' + HF_MOODS.map(function (m) {
          return '<button type="button" class="hp-hf-mood-btn' + (m.key === chosen.mood ? ' active' : '') + '" data-hf-mood="' + m.key + '"><span class="hp-emoji">' + m.emoji + '</span>' + escapeHtml(m.label) + '</button>';
        }).join('') + '</div></div>' +
        '<div class="field"><label class="sp-l">نکاتِ دیگر (اختیاری)</label><div class="pill-tabs sp-traits">' +
          HF_TRAITS.map(function (t) { return '<button type="button" class="pill-tab' + (chosen.traits.indexOf(t.key) !== -1 ? ' active' : '') + '" data-hf-trait="' + t.key + '">' + escapeHtml(t.label) + '</button>'; }).join('') +
        '</div></div>' +
        '<div class="field"><label class="sp-l" for="hf_note">یادداشتِ آزاد (اختیاری)</label><textarea id="hf_note" rows="2" placeholder="هر نکته‌ای که فکر می‌کنید معلم باید بداند…">' + escapeHtml(entry ? entry.note : '') + '</textarea></div>' +
        '<div class="sp-acts"><button type="button" class="sp-btn pri btn btn-primary" id="hfSaveBtn">' + icon('checkCirc') + ' ذخیره' + (entry ? ' تغییرات' : '') + '</button></div>' +
      '</div></div>' +
      '<div class="sp-sec" style="margin-top:12px">پلِ خانه و مدرسه <small>' + fa(history.length) + ' ثبت</small></div>' + historyHtml;

    onView('[data-hf-mood]', 'click', function (e) {
      chosen.mood = e.currentTarget.getAttribute('data-hf-mood');
      body.querySelectorAll('[data-hf-mood]').forEach(function (b) { b.classList.remove('active'); });
      e.currentTarget.classList.add('active');
    });
    onView('[data-hf-trait]', 'click', function (e) {
      var key = e.currentTarget.getAttribute('data-hf-trait');
      var idx = chosen.traits.indexOf(key);
      if (idx === -1) { chosen.traits.push(key); e.currentTarget.classList.add('active'); } else { chosen.traits.splice(idx, 1); e.currentTarget.classList.remove('active'); }
    });
    qs('hfSaveBtn').addEventListener('click', function () {
      var btn = qs('hfSaveBtn');
      btn.disabled = true;
      api('homeFeedback', 'saveHomeFeedback', { studentId: studentId, dateStr: dateStr, form: { mood: chosen.mood, traits: chosen.traits, note: qs('hf_note').value.trim() } }).then(function (res) {
        btn.disabled = false;
        if (!res.success) return toast(res.message || 'خطا', 'error');
        toast(res.message, 'success');
        loadParentHomeFeedbackBody(body, studentId);
      }).catch(function (err) { btn.disabled = false; toast(err.message || 'خطا', 'error'); });
    });
  }

  function renderTeacherHomeFeedback(view) {
    var c = STATE.myClass;
    if (!c || !c.classId) { view.innerHTML = emptyState('heart', 'به کلاسی متصل نیستید', ''); return; }
    view.innerHTML =
      hxHead('heart', 't-lilac', 'بازخورد خانه', 'گزارشِ اولیای کلاسِ ' + c.className + ' از رفتارِ کودک در خانه', '<input type="date" id="hfDate" value="' + hfState.date + '" class="select-chip num-ltr">') +
      '<div id="hfList" class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    qs('hfDate').addEventListener('change', function (e) { hfState.date = e.target.value; loadTeacherHomeFeedbackList(c); });
    loadTeacherHomeFeedbackList(c);
  }
  function loadTeacherHomeFeedbackList(c) {
    var host = qs('hfList');
    host.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    api('homeFeedback', 'getMyClassHomeFeedback', { dateStr: hfState.date }).then(function (res) {
      if (!res.success) { host.innerHTML = emptyState('heart', 'خطا', res.message || ''); return; }
      var byStudent = {}; (res.entries || []).forEach(function (e) { byStudent[e.studentId] = e; });
      var students = c.students || [];
      host.innerHTML = students.length ? students.map(function (s) { return hfReadonlyCardHtml(s.fullName, s.imageUrl, byStudent[s.id]); }).join('') : emptyState('users', 'دانش‌آموزی ثبت نشده', '');
    }).catch(function (err) { host.innerHTML = emptyState('heart', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  function renderManagerHomeFeedback(view) {
    view.innerHTML = '<div class="sp">' +
      spHero('heart', 'coral', 'بازخورد خانه', 'گزارشِ اولیا از حال و رفتارِ کودک در خانه', '<input type="date" id="hfDate" value="' + hfState.date + '" class="sp-date select-chip num-ltr">') +
      '<div id="hfList">' + spSkel(3) + '</div></div>';
    qs('hfDate').addEventListener('change', function (e) { hfState.date = e.target.value; loadManagerHomeFeedbackList(); });
    loadManagerHomeFeedbackList();
  }
  function loadManagerHomeFeedbackList() {
    var host = qs('hfList');
    host.innerHTML = spSkel(3);
    api('homeFeedback', 'getAllHomeFeedback', { dateStr: hfState.date }).then(function (res) {
      if (!res.success) { host.innerHTML = spEmpty('heart', 'خطا', res.message || ''); return; }
      var entries = res.entries || [];
      if (!entries.length) { host.innerHTML = spEmpty('heart', 'برای این تاریخ بازخوردی ثبت نشده', 'تاریخِ دیگری را امتحان کنید.'); return; }
      var withNote = entries.filter(function (e) { return e.note; }).length;
      var withTraits = entries.filter(function (e) { return e.traitLabels && e.traitLabels.length; }).length;
      host.innerHTML =
        '<div class="sp-stats sp-in">' + spStat('ok', entries.length, 'بازخوردِ ثبت‌شده') + spStat('', withNote, 'همراه با یادداشت') + spStat('warm', withTraits, 'با نکته‌ی رفتاری') + '</div>' +
        '<div class="sp-card sp-in" style="--i:1"><div class="sp-card-h"><span class="ic">' + icon('heart') + '</span><h3>حالِ کودکان در خانه</h3></div><div class="sp-mood-mix">' + (spMoodMix(entries) || '<span>—</span>') + '</div></div>' +
        '<div class="sp-bar">' + spSearchBox('spHfSearch', 'جستجوی نامِ کودک…') + '</div>' +
        '<div class="sp-grid" id="spHfGrid">' + entries.map(function (e, i) { return spHfEntryHtml(e.studentName, '', e, i + 2); }).join('') + '</div>' +
        '<div class="sp-empty" id="spNoMatch" hidden><b>موردی پیدا نشد</b></div>';
      spBindFilter(host, 'spHfSearch', '');
    }).catch(function (err) { host.innerHTML = spEmpty('heart', 'خطا در ارتباط با سرور', err.message || ''); });
  }


  /* ============================================================
   *  رشد و مهارت — پورتفولیوی مونته‌سوری + چرخه‌ی کار  (پورتِ Growth.gs)
   * ============================================================ */
  var growthStudentId = '';

  ROUTES.growth = function (view) {
    var role = STATE.session.role;
    if (role === 'Teacher') return renderTeacherGrowth(view);
    if (role === 'Parent') return renderParentGrowth(view);
    return renderComingSoon(view, 'رشد و مهارت', 'این بخش برای نقشِ شما در دسترس نیست.');
  };

  function renderTeacherGrowth(view) {
    var c = STATE.myClass;
    var students = (c && c.students) || [];
    if (!students.length) { view.innerHTML = emptyState('sprout', 'دانش‌آموزی ثبت نشده', 'حساب شما هنوز به هیچ دانش‌آموزی متصل نیست.'); return; }
    if (!growthStudentId || !students.some(function (s) { return s.id === growthStudentId; })) growthStudentId = students[0].id;
    var switcherHtml = '<div class="pd-child-switch">' + students.map(function (s) {
      return '<button type="button" class="pd-child-chip' + (s.id === growthStudentId ? ' active' : '') + '" data-child="' + s.id + '">' + avatarHtml(s.fullName, s.imageUrl, 'sm') + '<span>' + escapeHtml(s.fullName) + '</span></button>';
    }).join('') + '</div>';
    view.innerHTML = hxHead('sprout', 't-sage', 'رشد و مهارت', 'پروندهٔ رشدِ مونته‌سوریِ هر دانش‌آموز') + switcherHtml + '<div id="growthBody" class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    onView('.pd-child-chip', 'click', function (e) { growthStudentId = e.currentTarget.getAttribute('data-child'); renderTeacherGrowth(view); });
    loadGrowthProfile(view.querySelector('#growthBody'), growthStudentId, true);
  }

  function renderParentGrowth(view) {
    view.innerHTML = '<div class="sp">' + spSkel(2) + '</div>';
    api('parent', 'getParentChildrenList', {}).then(function (res) {
      var children = (res.success && res.children) || [];
      if (!children.length) { view.innerHTML = '<div class="sp">' + spEmpty('sprout', 'فرزندی متصل نیست', (res && res.message) || '') + '</div>'; return; }
      if (!growthStudentId || !children.some(function (c) { return c.id === growthStudentId; })) growthStudentId = children[0].id;
      view.innerHTML = '<div class="sp">' + spHero('sprout', '', 'رشد و مهارت', 'مسیرِ رشدِ مونته‌سوریِ فرزندتان — بدونِ نمره و مقایسه') + spSwitch(children, growthStudentId) + '<div id="growthBody">' + spSkel(2) + '</div></div>';
      onView('.pd-child-chip', 'click', function (e) { growthStudentId = e.currentTarget.getAttribute('data-child'); renderParentGrowth(view); });
      loadGrowthProfile(view.querySelector('#growthBody'), growthStudentId, false);
    }).catch(function (err) { view.innerHTML = '<div class="sp">' + spEmpty('sprout', 'خطا در ارتباط با سرور', err.message || '') + '</div>'; });
  }

  function loadGrowthProfile(body, studentId, editable) {
    if (!body) return;
    body.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاریِ پرونده‌ی رشد…</div>';
    api('growth', 'getStudentGrowthProfile', { studentId: studentId }).then(function (res) {
      if (!res.success) { body.innerHTML = emptyState('sprout', 'خطا', res.message || ''); return; }
      renderGrowthBody(body, studentId, editable, res);
    }).catch(function (err) { body.innerHTML = emptyState('sprout', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  function skillStatusClass(status) { return status === 'Mastered' ? 'mastered' : status === 'Practicing' ? 'practicing' : 'notstarted'; }
  var GR_AREA_EMOJI = { PracticalLife: '🧺', Sensorial: '✋', Math: '🔢', Language: '🗣️', Culture: '🌍' };
  var GR_AREA_LABELS = { PracticalLife: 'زندگی عملی', Sensorial: 'حسی', Math: 'ریاضی', Language: 'زبان', Culture: 'فرهنگ و علوم' };

  /** پرونده‌ی رشدِ فقط‌خواندنی (ولی/مدیر/مؤسس) — بدونِ عدد/درصدِ نمره‌مانند؛ فقط مسیرِ خودِ کودک */
  /* باغِ حانا: بالای صفحه‌ی رشد (والد/معلم/مدیر) — از همان چک‌لیست؛ با تاپ روی مهارت، باغ هم زنده تغییر می‌کند */
  renderGrowthBody = (function (orig) {
    return function (body, studentId, editable, data) {
      orig.apply(this, arguments);
      try { if (window.HanaGarden && data && data.checklist) window.HanaGarden.mount(body, JSON.parse(JSON.stringify(data.checklist)), { studentId: studentId, name: (data.studentName || (STATE.growthKid && STATE.growthKid.fullName) || '') }); } catch (e) { /* باغ اختیاری است */ }
    };
  })(renderGrowthBody);

  function renderGrowthReadonly(body, data) {
    var areasHtml = data.checklist.map(function (group, gi) {
      var skills = group.skills, mastered = skills.filter(function (x) { return x.status === 'Mastered'; });
      var practicing = skills.filter(function (x) { return x.status === 'Practicing'; });
      var segs = mastered.map(function () { return 'm'; }).concat(practicing.map(function () { return 'p'; })).concat(skills.filter(function (x) { return x.status !== 'Mastered' && x.status !== 'Practicing'; }).map(function () { return ''; }));
      return '<div class="sp-card sp-area sp-in a-' + group.area + '" style="--i:' + (gi + 1) + '">' +
        '<div class="sp-area-h"><span class="sp-area-e">' + (GR_AREA_EMOJI[group.area] || '🌱') + '</span><b>' + escapeHtml(group.areaLabel) + '</b>' +
          '<em>' + (mastered.length ? fa(mastered.length) + ' مهارتِ تثبیت‌شده' : 'در آغازِ مسیر') + '</em></div>' +
        '<div class="sp-meter" aria-hidden="true">' + segs.map(function (c, i) { return '<i class="' + c + '" style="--i:' + i + '"></i>'; }).join('') + '</div>' +
        '<div class="sp-skills">' + skills.map(function (sk) {
          return '<span class="sp-sk ' + skillStatusClass(sk.status) + '">' + escapeHtml(sk.label) + '</span>';
        }).join('') + '</div></div>';
    }).join('');

    var areaKeys = Object.keys(data.workCycleSummary || {});
    var maxMin = Math.max.apply(null, [1].concat(areaKeys.map(function (a) { return data.workCycleSummary[a]; })));
    var workHtml = areaKeys.length ? '<div class="sp-work">' + areaKeys.map(function (a) {
      return '<div class="sp-work-r a-' + a + '"><span>' + (GR_AREA_EMOJI[a] || '') + ' ' + escapeHtml(data.areaLabels[a] || a) + '</span>' +
        '<span class="t"><i style="width:' + Math.round((data.workCycleSummary[a] / maxMin) * 100) + '%"></i></span><em>' + fa(data.workCycleSummary[a]) + ' د</em></div>';
    }).join('') + '</div>' : '<p class="mc-hint">هنوز چرخه‌ی کاری ثبت نشده</p>';

    function tl(list, talent) {
      return list.length ? '<ul class="sp-tl">' + list.map(function (l, i) {
        return '<li class="sp-tl-i sp-in a-' + (l.area || '') + '" style="--i:' + Math.min(i, 10) + '"><span class="sp-tl-dot">' + (talent ? '⭐' : (GR_AREA_EMOJI[l.area] || '🌱')) + '</span>' +
          '<div class="sp-tl-b"><div><b>' + escapeHtml(l.areaLabel || 'یادداشت') + (!talent && l.durationMinutes ? ' · ' + fa(l.durationMinutes) + ' دقیقه' : '') + '</b><time>' + jd(l.date) + '</time></div>' +
          (l.note ? '<p>' + escapeHtml(l.note) + '</p>' : '') + '</div></li>';
      }).join('') + '</ul>' : '<p class="mc-hint">' + (talent ? 'یادداشتِ استعدادی ثبت نشده' : 'هنوز یادداشتی ثبت نشده') + '</p>';
    }

    body.innerHTML = '<div class="sp">' +
      '<div class="sp-legend sp-in"><span><i class="sp-sk mastered" style="min-height:0;padding:0 5px;border-radius:50%"></i> تثبیت‌شده</span><span><i class="sp-sk practicing" style="min-height:0;padding:0 5px;border-radius:50%"></i> در حالِ تمرین</span><span><i class="sp-sk" style="min-height:0;padding:0 5px;border-radius:50%"></i> هنوز شروع نشده</span><span>بدونِ نمره و مقایسه — فقط مسیرِ خودِ کودک</span></div>' +
      '<div class="sp-areas">' + areasHtml + '</div>' +
      '<div class="sp-grid">' +
        '<div class="sp-card sp-in" style="--i:6"><div class="sp-card-h"><span class="ic">' + icon('clipboard') + '</span><h3>چرخه‌ی کار</h3></div>' + workHtml + '</div>' +
        '<div class="sp-card sp-in" style="--i:7"><div class="sp-card-h"><span class="ic">' + icon('heart') + '</span><h3>مشاهداتِ استعداد</h3></div>' + tl(data.talentNotes, true) + '</div>' +
      '</div>' +
      '<div class="sp-card sp-in" style="--i:8"><div class="sp-card-h"><span class="ic">' + icon('scroll') + '</span><h3>یادداشت‌ها و چرخه‌ی کار</h3></div>' + tl(data.logs, false) + '</div>' +
    '</div>';
  }

  function renderGrowthBody(body, studentId, editable, data) {
    if (!editable) return renderGrowthReadonly(body, data);
    var checklistHtml = data.checklist.map(function (group) {
      var total = group.skills.length, mastered = group.skills.filter(function (s) { return s.status === 'Mastered'; }).length;
      var pct = total ? Math.round((mastered / total) * 100) : 0;
      return '<div class="gr2-area">' +
        '<div class="gr2-area-head"><span class="gr2-area-emoji">' + (GR_AREA_EMOJI[group.area] || '🌱') + '</span>' +
          '<b>' + escapeHtml(group.areaLabel) + '</b><span class="gr2-area-pct">' + fa(mastered) + '/' + fa(total) + '</span></div>' +
        '<div class="gr2-area-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="gr2-skill-list">' + group.skills.map(function (sk) {
          var cls = skillStatusClass(sk.status);
          var dot = cls === 'mastered' ? '●' : cls === 'practicing' ? '◐' : '○';
          return '<button type="button" class="gr2-chip ' + cls + (editable ? '' : ' readonly') + '"' +
            (editable ? ' data-skill="' + sk.key + '" data-status="' + sk.status + '"' : '') + '>' +
            '<span class="gr2-dot">' + dot + '</span>' + escapeHtml(sk.label) + '</button>';
        }).join('') + '</div></div>';
    }).join('');

    var areaEntries = Object.keys(data.workCycleSummary || {});
    var maxMin = Math.max.apply(null, [1].concat(areaEntries.map(function (a) { return data.workCycleSummary[a]; })));
    var summaryHtml = areaEntries.length ? areaEntries.map(function (a) {
      var pct = Math.round((data.workCycleSummary[a] / maxMin) * 100);
      return '<div class="bar-chart-row"><span class="lbl">' + (GR_AREA_EMOJI[a] || '') + ' ' + escapeHtml(data.areaLabels[a] || a) + '</span>' +
        '<span class="track"><span class="fill" style="width:' + pct + '%;background:var(--p-sage)"></span></span>' +
        '<span class="val">' + fa(data.workCycleSummary[a]) + ' د</span></div>';
    }).join('') : '<p class="mc-hint">هنوز چرخه‌ی کاری ثبت نشده</p>';

    var talentHtml = data.talentNotes.length ? data.talentNotes.map(function (t) {
      return '<div class="gr2-log talent"><span class="gr2-log-ic">⭐</span><div><b>' + escapeHtml(t.areaLabel || 'یادداشت') + '</b>' +
        (t.note ? '<p>' + escapeHtml(t.note) + '</p>' : '') + '</div><span class="gr2-log-date num-ltr">' + jd(t.date) + '</span></div>';
    }).join('') : '<p class="mc-hint">یادداشتِ استعدادی ثبت نشده</p>';

    var logsHtml = data.logs.length ? data.logs.map(function (l) {
      return '<div class="gr2-log">' + '<span class="gr2-log-ic">' + (GR_AREA_EMOJI[l.area] || '🌱') + '</span>' +
        '<div><b>' + escapeHtml(l.areaLabel || 'یادداشت') + (l.durationMinutes ? ' · ' + fa(l.durationMinutes) + ' دقیقه' : '') +
        (l.isTalentNote ? ' <span class="mc-tag" style="display:inline-flex;padding:1px 8px">⭐ استعداد</span>' : '') + '</b>' +
        (l.note ? '<p>' + escapeHtml(l.note) + '</p>' : '') + '</div><span class="gr2-log-date num-ltr">' + jd(l.date) + '</span></div>';
    }).join('') : '<p class="mc-hint">هنوز یادداشتی ثبت نشده</p>';

    body.innerHTML =
      '<div class="hx-panel"><div class="hx-panel-head t-sage"><span class="ic">' + icon('sprout') + '</span><span class="tt"><h3>چک‌لیستِ مهارت‌ها (مونته‌سوری)</h3><p>بدونِ نمره یا رتبه — فقط پیشرفتِ خودِ کودک؛ روی هر مهارت تاپ کنید تا وضعیتش تغییر کند</p></span></div>' +
        '<div class="hx-panel-body gr2-grid">' + checklistHtml + '</div></div>' +
      '<div class="hp-dash-grid" style="margin-top:14px">' +
        '<div class="hx-panel"><div class="hx-panel-head t-sky"><span class="ic">' + icon('clipboard') + '</span><span class="tt"><h3>چرخه‌ی کار</h3></span></div><div class="hx-panel-body">' + summaryHtml + '</div></div>' +
        '<div class="hx-panel"><div class="hx-panel-head t-honey"><span class="ic">' + icon('heart') + '</span><span class="tt"><h3>مشاهداتِ استعداد</h3></span></div><div class="hx-panel-body flush">' + talentHtml + '</div></div>' +
      '</div>' +
      '<div class="hx-panel" style="margin-top:14px"><div class="hx-panel-head t-lilac"><span class="ic">' + icon('sprout') + '</span><span class="tt"><h3>ثبتِ چرخه‌ی کار / مشاهده‌ی جدید</h3></span></div>' +
        (editable ? '<div class="hx-panel-body gr2-addform">' +
          '<div class="gr2-area-pick">' + Object.keys(GR_AREA_LABELS).map(function (a) { return '<button type="button" class="gr2-area-btn" data-gl-area="' + a + '"><span>' + GR_AREA_EMOJI[a] + '</span>' + GR_AREA_LABELS[a] + '</button>'; }).join('') + '</div>' +
          '<div class="gr2-addform-row"><label>مدتِ کار (دقیقه)</label><input type="number" id="gl_duration" class="num-ltr" min="0" value="0" style="max-width:110px"></div>' +
          '<textarea id="gl_note" rows="2" placeholder="مشاهده‌ی شما از این جلسه…"></textarea>' +
          '<div class="gr2-addform-row"><label class="gr2-talent-check"><input type="checkbox" id="gl_talent"> نشانه‌ی یک استعداد/علاقه‌ی خاص است ⭐</label>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btnAddGrowthLog">' + icon('plus') + ' ثبت</button></div>' +
        '</div>' : '') +
      '</div>' +
      '<div class="hx-panel" style="margin-top:14px"><div class="hx-panel-head t-sage"><span class="ic">' + icon('scroll') + '</span><span class="tt"><h3>یادداشت‌ها و چرخه‌ی کار</h3></span></div><div class="hx-panel-body gr2-logs">' + logsHtml + '</div></div>';

    var glArea = '';
    if (editable) {
      /* به‌روزرسانیِ درجا (optimistic): قبلاً با هر تاپ کلِ بدنه دوباره بارگذاری می‌شد و صفحه چشمک می‌زد */
      function paintChip(btn, status) {
        var cls = skillStatusClass(status), dot = cls === 'mastered' ? '●' : cls === 'practicing' ? '◐' : '○';
        btn.className = 'gr2-chip ' + cls; btn.setAttribute('data-status', status);
        var d = btn.querySelector('.gr2-dot'); if (d) d.textContent = dot;
        var area = btn.closest('.gr2-area'); if (!area) return;
        var all = area.querySelectorAll('.gr2-chip'), done = area.querySelectorAll('.gr2-chip.mastered').length;
        var pct = area.querySelector('.gr2-area-pct'); if (pct) pct.textContent = fa(done) + '/' + fa(all.length);
        var bar = area.querySelector('.gr2-area-bar i'); if (bar) bar.style.width = (all.length ? Math.round(done / all.length * 100) : 0) + '%';
      }
      onView('.gr2-chip', 'click', function (e) {
        var btn = e.currentTarget; if (btn.getAttribute('data-busy')) return;
        var cur = btn.getAttribute('data-status');
        var next = cur === 'NotStarted' ? 'Practicing' : cur === 'Practicing' ? 'Mastered' : 'NotStarted';
        btn.setAttribute('data-busy', '1'); paintChip(btn, next); if (window.HanaGarden) window.HanaGarden.setStatus(btn, btn.getAttribute('data-skill'), next);
        api('growth', 'updateSkillStatus', { studentId: studentId, skillKey: btn.getAttribute('data-skill'), status: next }).then(function (res) {
          btn.removeAttribute('data-busy');
          if (!res.success) { paintChip(btn, cur); if (window.HanaGarden) window.HanaGarden.setStatus(btn, btn.getAttribute('data-skill'), cur); toast(res.message || 'خطا', 'error'); }
        }).catch(function (err) { btn.removeAttribute('data-busy'); paintChip(btn, cur); if (window.HanaGarden) window.HanaGarden.setStatus(btn, btn.getAttribute('data-skill'), cur); toast(err.message || 'خطا', 'error'); });
      });
      onView('[data-gl-area]', 'click', function (e) {
        glArea = e.currentTarget.getAttribute('data-gl-area');
        body.querySelectorAll('[data-gl-area]').forEach(function (b) { b.classList.remove('active'); });
        e.currentTarget.classList.add('active');
      });
      qs('btnAddGrowthLog').addEventListener('click', function () {
        var entry = { area: glArea, durationMinutes: Number(qs('gl_duration').value) || 0, note: qs('gl_note').value.trim(), isTalentNote: qs('gl_talent').checked };
        if (!entry.area) return toast('حوزه را انتخاب کنید.', 'error');
        api('growth', 'addGrowthLog', { studentId: studentId, entry: entry }).then(function (res) {
          if (!res.success) return toast(res.message || 'خطا', 'error');
          toast(res.message || 'ثبت شد', 'success');
          loadGrowthProfile(body, studentId, true);
        }).catch(function (err) { toast(err.message || 'خطا', 'error'); });
      });
    }
  }

  /* ============================================================
   *  کارنامه‌های رشد — پورتِ کاملِ GrowthReport.gs + GrowthReportPdfServer.gs
   *  (گزارشِ رسمیِ دوره‌ای با گردشِ‌کار: معلم می‌نویسد → مدیر تایید/رد می‌کند → ولی می‌بیند/درخواستِ بازبینی می‌دهد)
   * ============================================================ */
  var GR_STATUS_CLASS = {
    Draft: 'st-Draft', PendingApproval: 'st-PendingApproval', Approved: 'st-Approved',
    Rejected: 'st-Rejected', RevisionRequested: 'st-RevisionRequested'
  };
  function grStatusBadge(status, label) { return '<span class="gr-status-badge ' + (GR_STATUS_CLASS[status] || 'st-Draft') + '">' + escapeHtml(label) + '</span>'; }

  ROUTES.growthreports = function (view) {
    var role = STATE.session.role;
    if (role === 'Teacher') return renderTeacherGrowthReports(view);
    if (role === 'Manager' || role === 'Founder') return renderManagerGrowthReports(view);
    if (role === 'Parent') return renderParentGrowthReports(view);
    return renderComingSoon(view, 'کارنامه‌های رشد', 'این بخش برای نقش شما در دسترس نیست.');
  };

  /* ---------------- معلم: فهرست + نگارش/ویرایش ---------------- */
  function renderTeacherGrowthReports(view) {
    view.innerHTML =
      hxHead('scroll', 't-sky', 'کارنامه‌های رشد', 'نگارش و پیگیریِ کارنامه‌های رسمیِ دوره‌ای', '<button class="btn btn-primary btn-sm" id="btnNewGrowthReport">' + icon('plus') + ' کارنامه‌ی جدید</button>') +
      '<div id="grList" class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    qs('btnNewGrowthReport').addEventListener('click', function () { openGrowthReportStudentPicker(view); });
    loadTeacherGrowthReportsList(view);
  }
  function loadTeacherGrowthReportsList(view) {
    var host = qs('grList');
    host.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    api('growthReport', 'getMyGrowthReports', {}).then(function (res) {
      if (!res.success) { host.innerHTML = emptyState('scroll', 'خطا', res.message || ''); return; }
      var list = res.reports || [];
      host.innerHTML = list.length ? '<div class="mx-gr-list">' + list.map(grTeacherCardHtml).join('') + '</div>' : emptyState('scroll', 'هنوز کارنامه‌ای ننوشته‌اید', '');
      onView('[data-gr-edit]', 'click', function (e) { openGrowthReportEditor(view, e.currentTarget.getAttribute('data-gr-student'), e.currentTarget.getAttribute('data-gr-edit')); });
      onView('[data-gr-view]', 'click', function (e) { openGrowthReportViewModal(e.currentTarget.getAttribute('data-gr-view')); });
    }).catch(function (err) { host.innerHTML = emptyState('scroll', 'خطا در ارتباط با سرور', err.message || ''); });
  }
  function grTeacherCardHtml(r) {
    var canEdit = r.status !== 'Approved';
    return '<div class="gr-report-card" data-status="' + escapeHtml(r.status) + '">' +
      '<div class="gr-report-card-top">' +
        '<div><div class="gr-report-title">' + escapeHtml(r.studentName) + ' — ' + escapeHtml(r.periodLabel) + '</div>' +
          '<div class="gr-report-sub">' + jd(r.createdAt) + (r.submittedAt ? ' · ارسال: ' + jd(r.submittedAt) : '') + '</div></div>' +
        grStatusBadge(r.status, r.statusLabel) +
      '</div>' +
      (r.reviewNote ? '<div class="gr-review-note">' + escapeHtml(r.reviewNote) + '</div>' : '') +
      '<div class="foot" style="margin-top:10px">' +
        (canEdit ? '<button class="btn btn-sm btn-soft" data-gr-edit="' + r.id + '" data-gr-student="' + r.studentId + '">' + icon('pencil') + ' ویرایش' + (r.status === 'RevisionRequested' ? ' و ارسالِ مجدد' : '') + '</button>'
          : '<button class="btn btn-sm btn-outline" data-gr-view="' + r.id + '">' + icon('scroll') + ' مشاهده / دانلودِ PDF</button>') +
      '</div>' +
    '</div>';
  }

  function openGrowthReportStudentPicker(view) {
    var c = STATE.myClass;
    var students = (c && c.students) || [];
    if (!students.length) { toast('دانش‌آموزی در کلاسِ شما ثبت نشده.', 'error'); return; }
    openModal({
      title: 'انتخابِ دانش‌آموز',
      body: '<div class="field"><label>برایِ کدام دانش‌آموز کارنامه بنویسیم؟</label><select id="gr_pick_student">' +
          students.map(function (s) { return '<option value="' + s.id + '">' + escapeHtml(s.fullName) + '</option>'; }).join('') + '</select></div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="button" class="btn btn-primary" id="grPickGoBtn">ادامه</button></div>'
    });
    qs('grPickGoBtn').addEventListener('click', function () {
      var studentId = qs('gr_pick_student').value;
      closeModal();
      openGrowthReportEditor(view, studentId, null);
    });
  }

  function openGrowthReportEditor(view, studentId, existingReportId) {
    openModal({ title: existingReportId ? 'ویرایشِ کارنامه' : 'کارنامه‌ی جدید', wide: true, body: '<div class="loading-block"><div class="spinner"></div></div>' });
    var loadExisting = existingReportId ? api('growthReport', 'getGrowthReportPrintData', { reportId: existingReportId }) : Promise.resolve(null);
    Promise.all([api('growthReport', 'getGrowthReportAnalytics', { studentId: studentId }), loadExisting]).then(function (results) {
      var anaRes = results[0], printRes = results[1];
      if (!anaRes.success) { modalMsg(anaRes.message || 'خطا'); return; }
      var existing = (printRes && printRes.success) ? printRes.report : null;
      renderGrowthReportEditorForm(view, studentId, existingReportId, anaRes.analytics, anaRes.pickablePhotos || [], existing);
    }).catch(function (err) { modalMsg(err.message || 'خطا'); });
  }

  function wrapSelectionWithClass(className) {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    var range = sel.getRangeAt(0);
    if (range.collapsed) return;
    var span = document.createElement('span');
    span.className = className;
    try { range.surroundContents(span); } catch (e) {
      var frag = range.extractContents();
      span.appendChild(frag);
      range.insertNode(span);
    }
    sel.removeAllRanges();
  }

  function renderGrowthReportEditorForm(view, studentId, existingReportId, analytics, pickablePhotos, existing) {
    var body = qs('modalBody');
    if (!body) return;
    var periodLabel = existing ? existing.periodLabel : '';
    var reportTextHtml = existing ? existing.reportText : '';
    var selectedPhotos = existing ? existing.photoUrls.slice() : [];

    body.innerHTML =
      '<div class="gr-analytics-strip">' +
        '<div class="gr-analytics-box"><div class="num">' + fa(analytics.overallPercentMastered) + '٪</div><div class="lbl">مهارتِ تسلط‌یافته</div></div>' +
        '<div class="gr-analytics-box"><div class="num">' + fa(analytics.totalWorkMinutes) + '</div><div class="lbl">دقیقه چرخه‌ی کار</div></div>' +
        '<div class="gr-analytics-box"><div class="num">' + fa(analytics.attendance.percentage) + '٪</div><div class="lbl">حضور</div></div>' +
      '</div>' +
      '<div class="field"><label>عنوان/بازه‌ی گزارش *</label><input type="text" id="gr_period" placeholder="مثلاً آذر ۱۴۰۴" value="' + escapeHtml(periodLabel) + '"></div>' +
      '<div class="field"><label>متنِ کارنامه *</label>' +
        '<div class="rt-toolbar">' +
          '<button type="button" data-rt-cmd="bold"><b>B</b></button>' +
          '<button type="button" data-rt-cmd="italic"><i>I</i></button>' +
          '<button type="button" data-rt-cmd="underline"><u>U</u></button>' +
          '<span class="rt-sep"></span>' +
          '<button type="button" class="rt-color-btn" style="color:var(--ink-info)" data-rt-color="blue">آبی</button>' +
          '<button type="button" class="rt-color-btn" style="color:var(--ink-ok)" data-rt-color="green">سبز</button>' +
          '<button type="button" class="rt-color-btn" style="color:var(--ink-danger)" data-rt-color="red">قرمز</button>' +
          '<button type="button" class="rt-color-btn" style="color:var(--ink-warn)" data-rt-color="orange">نارنجی</button>' +
        '</div>' +
        '<div class="rt-editable" id="gr_reportText" contenteditable="true" data-placeholder="روندِ رشد، دستاوردها و نکاتِ این دوره را بنویسید…">' + reportTextHtml + '</div>' +
      '</div>' +
      '<div class="field"><label>عکس‌های همراهِ کارنامه (اختیاری، از آلبومِ کلاس)</label>' +
        '<div class="gr-photo-picker" id="gr_photoPicker">' +
          (pickablePhotos.length ? pickablePhotos.map(function (p) {
            return '<div class="gr-photo-pick-item' + (selectedPhotos.indexOf(p.imageUrl) !== -1 ? ' selected' : '') + '" data-photo-url="' + escapeHtml(p.imageUrl) + '"><img src="' + escapeHtml(p.imageUrl) + '" alt=""><span class="gp-check">' + icon('checkCirc') + '</span></div>';
          }).join('') : '<div style="font-size:11.5px;color:var(--ink-soft)">هنوز عکسی در آلبومِ این کلاس/دانش‌آموز ثبت نشده.</div>') +
        '</div>' +
      '</div>' +
      '<div class="modal-actions">' +
        '<button type="button" class="btn btn-outline" data-close-modal>انصراف</button>' +
        '<button type="button" class="btn btn-soft" id="grSaveDraftBtn">ذخیره‌ی پیش‌نویس</button>' +
        '<button type="button" class="btn btn-primary" id="grSubmitBtn">ارسال برای تاییدِ مدیریت</button>' +
      '</div>';

    onView('[data-rt-cmd]', 'click', function (e) { e.preventDefault(); document.execCommand(e.currentTarget.getAttribute('data-rt-cmd'), false, null); qs('gr_reportText').focus(); });
    onView('[data-rt-color]', 'click', function (e) { e.preventDefault(); wrapSelectionWithClass('rt-color-' + e.currentTarget.getAttribute('data-rt-color')); qs('gr_reportText').focus(); });
    onView('[data-photo-url]', 'click', function (e) {
      var url = e.currentTarget.getAttribute('data-photo-url');
      var idx = selectedPhotos.indexOf(url);
      if (idx === -1) {
        if (selectedPhotos.length >= 12) { toast('حداکثر ۱۲ عکس قابلِ انتخاب است.', 'error'); return; }
        selectedPhotos.push(url); e.currentTarget.classList.add('selected');
      } else { selectedPhotos.splice(idx, 1); e.currentTarget.classList.remove('selected'); }
    });

    function doSave(submit) {
      var periodLabel2 = qs('gr_period').value.trim();
      if (!periodLabel2) return modalMsg('عنوان/بازه‌ی گزارش را وارد کنید.');
      var btn = submit ? qs('grSubmitBtn') : qs('grSaveDraftBtn');
      btn.disabled = true;
      var payload = { studentId: studentId, form: { periodLabel: periodLabel2, reportText: qs('gr_reportText').innerHTML, photoUrls: selectedPhotos, submit: submit } };
      if (existingReportId) payload.existingReportId = existingReportId;
      api('growthReport', 'saveGrowthReport', payload).then(function (res) {
        btn.disabled = false;
        if (!res.success) return modalMsg(res.message || 'خطا');
        closeModal(); toast(res.message, 'success');
        loadTeacherGrowthReportsList(view);
      }).catch(function (err) { btn.disabled = false; modalMsg(err.message || 'خطا'); });
    }
    qs('grSaveDraftBtn').addEventListener('click', function () { doSave(false); });
    qs('grSubmitBtn').addEventListener('click', function () { doSave(true); });
  }

  /* ---------------- نمایشِ کامل + دانلودِ PDF (مشترک بین هر سه نقش) ---------------- */
  function openGrowthReportViewModal(reportId) {
    openModal({ title: 'مشاهده‌ی کارنامه', wide: true, body: '<div class="loading-block"><div class="spinner"></div></div>' });
    api('growthReport', 'getGrowthReportPrintData', { reportId: reportId }).then(function (res) {
      if (!res.success) return modalMsg(res.message || 'خطا');
      renderGrowthReportViewBody(reportId, res.report);
    }).catch(function (err) { modalMsg(err.message || 'خطا'); });
  }
  function renderGrowthReportViewBody(reportId, report) {
    var body = qs('modalBody');
    if (!body) return;
    if (STATE.session && STATE.session.role !== 'Teacher') {
      body.innerHTML = '<div class="sp-doc">' +
        '<div class="sp-doc-head sp-in"><div style="flex:1;min-width:0"><b>' + escapeHtml(report.studentName) + '</b><br><span>' + escapeHtml(report.periodLabel) + '</span></div>' + grStatusBadge(report.status, report.statusLabel) + '</div>' +
        '<div class="sp-doc-text gr-report-text-preview sp-in" style="--i:1;max-height:none">' + report.reportText + '</div>' +
        (report.photoUrls && report.photoUrls.length ? '<div class="sp-photos sp-in" style="--i:2">' + report.photoUrls.map(function (u) { return '<img src="' + escapeHtml(u) + '" alt="" loading="lazy">'; }).join('') + '</div>' : '') +
        (report.reviewNote ? '<div class="sp-note gr-review-note">' + escapeHtml(report.reviewNote) + '</div>' : '') +
        '<div class="sp-doc-acts"><button type="button" class="sp-btn btn btn-outline" data-close-modal>بستن</button><button type="button" class="sp-btn pri btn btn-primary" id="grDownloadPdfBtn">' + icon('download') + ' دانلودِ PDF</button></div></div>';
      qs('grDownloadPdfBtn').addEventListener('click', function () { downloadGrowthReportPdf(qs('grDownloadPdfBtn'), reportId); });
      return;
    }
    body.innerHTML =
      '<div class="gr-report-sub" style="margin-bottom:10px">' + escapeHtml(report.studentName) + ' — ' + escapeHtml(report.periodLabel) + ' · ' + grStatusBadge(report.status, report.statusLabel) + '</div>' +
      '<div class="gr-report-text-preview" style="max-height:none;color:var(--ink)">' + report.reportText + '</div>' +
      (report.photoUrls && report.photoUrls.length ? '<div class="gr-photo-picker" style="margin-top:12px">' + report.photoUrls.map(function (u) { return '<div class="gr-photo-pick-item"><img src="' + escapeHtml(u) + '" alt=""></div>'; }).join('') + '</div>' : '') +
      (report.reviewNote ? '<div class="gr-review-note" style="margin-top:12px">' + escapeHtml(report.reviewNote) + '</div>' : '') +
      '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>بستن</button><button type="button" class="btn btn-primary" id="grDownloadPdfBtn">' + icon('scroll') + ' دانلودِ PDF</button></div>';
    qs('grDownloadPdfBtn').addEventListener('click', function () { downloadGrowthReportPdf(qs('grDownloadPdfBtn'), reportId); });
  }
  function downloadGrowthReportPdf(btn, reportIdOverride) {
    var reportId = reportIdOverride || btn.getAttribute('data-gr-download');
    var orig = btn.innerHTML; btn.disabled = true; btn.innerHTML = 'در حالِ آماده‌سازی…';
    api('growthReport', 'generateGrowthReportPdfDirect', { reportId: reportId }).then(function (res) {
      btn.disabled = false; btn.innerHTML = orig;
      if (!res.success) return toast(res.message || 'خطا', 'error');
      openGeneratedDocument(res);
    }).catch(function (err) { btn.disabled = false; btn.innerHTML = orig; toast(err.message || 'خطا', 'error'); });
  }

  /* ---------------- مدیر/مؤسس: بررسی و تایید/رد ---------------- */
  function renderManagerGrowthReports(view) {
    view.innerHTML = '<div class="sp">' +
      spHero('scroll', '', 'کارنامه‌های رشد', 'بررسی و تاییدِ کارنامه‌های ارسالیِ معلمان') +
      '<div id="grReviewList">' + spSkel(3) + '</div></div>';
    loadManagerGrowthReportsList(view);
  }
  function loadManagerGrowthReportsList(view) {
    var host = qs('grReviewList');
    host.innerHTML = spSkel(3);
    api('growthReport', 'getGrowthReportsForReview', {}).then(function (res) {
      if (!res.success) { host.innerHTML = spEmpty('scroll', 'خطا', res.message || ''); return; }
      var pending = res.pending || []; var reviewed = res.reviewed || [];
      var approved = reviewed.filter(function (r) { return r.status === 'Approved'; }).length;
      var attn = reviewed.filter(function (r) { return r.status === 'Rejected' || r.status === 'RevisionRequested'; }).length;
      host.innerHTML =
        '<div class="sp-stats sp-in">' + spStat(pending.length ? 'warn' : '', pending.length, 'در انتظارِ تایید') + spStat('ok', approved, 'تاییدشده') + spStat(attn ? 'warm' : '', attn, 'نیازمندِ بازبینی') + '</div>' +
        '<div class="sp-bar sp-in" style="--i:1">' + spSearchBox('spGrSearch', 'جستجوی کودک یا معلم…') +
          '<div class="sp-seg" id="spGrSeg" role="group" aria-label="فیلترِ وضعیتِ گزارش‌ها"><button type="button" class="on" data-sp-f="all">همه</button><button type="button" data-sp-f="PendingApproval">در انتظار<i>' + fa(pending.length) + '</i></button><button type="button" data-sp-f="Approved">تاییدشده</button><button type="button" data-sp-f="attn">بازبینی</button></div></div>' +
        '<div data-sp-sec><div class="sp-sec attn">در انتظارِ تایید <small>' + fa(pending.length) + '</small></div>' +
          (pending.length ? '<div class="sp-grid mx-gr-list">' + pending.map(grManagerCardHtml).join('') + '</div>' : spEmpty('checkCirc', 'همه‌چیز بررسی شده', 'موردی در انتظار نیست.')) + '</div>' +
        '<div data-sp-sec><div class="sp-sec">بررسی‌شده‌هایِ اخیر <small>' + fa(reviewed.length) + '</small></div>' +
          (reviewed.length ? '<div class="sp-grid mx-gr-list">' + reviewed.map(grManagerCardHtml).join('') + '</div>' : spEmpty('scroll', 'هنوز موردی بررسی نشده', '')) + '</div>' +
        '<div class="sp-empty" id="spNoMatch" hidden><b>موردی پیدا نشد</b></div>';
      spBindFilter(host, 'spGrSearch', 'spGrSeg');
      onView('[data-gr-view]', 'click', function (e) { openGrowthReportViewModal(e.currentTarget.getAttribute('data-gr-view')); });
      onView('[data-gr-approve]', 'click', function (e) { reviewGrowthReportAction(e.currentTarget.getAttribute('data-gr-approve'), 'Approve', view); });
      onView('[data-gr-reject]', 'click', function (e) { openRejectGrowthReportModal(e.currentTarget.getAttribute('data-gr-reject'), view); });
    }).catch(function (err) { host.innerHTML = spEmpty('scroll', 'خطا در ارتباط با سرور', err.message || ''); });
  }
  function grManagerCardHtml(r, i) {
    var isPending = r.status === 'PendingApproval';
    return '<div class="sp-card sp-rep gr-report-card sp-in lift" style="--i:' + Math.min(i || 0, 10) + '" data-status="' + escapeHtml(r.status) + '" data-sp-q="' + escapeHtml((r.studentName + ' ' + r.teacherName).toLowerCase()) + '">' +
      '<div class="sp-rep-top"><div class="sp-rep-who"><b class="gr-report-title">' + escapeHtml(r.studentName) + '</b>' +
        '<span class="gr-report-sub">' + escapeHtml(r.periodLabel) + ' · معلم: ' + escapeHtml(r.teacherName) + ' · ' + jd(r.submittedAt || r.createdAt) + '</span></div>' +
        grStatusBadge(r.status, r.statusLabel) + '</div>' +
      (r.reviewNote ? '<div class="sp-note gr-review-note">' + escapeHtml(r.reviewNote) + '</div>' : '') +
      '<div class="sp-acts foot">' +
        (isPending ? '<button class="sp-btn pri btn btn-sm btn-primary" data-gr-approve="' + r.id + '">' + icon('checkCirc') + ' تایید</button>' +
          '<button class="sp-btn warm btn btn-sm btn-outline" data-gr-reject="' + r.id + '">رد و بازگشت</button>' : '') +
        '<button class="sp-btn' + (isPending ? ' wide' : ' soft') + ' btn btn-sm btn-outline" data-gr-view="' + r.id + '">' + icon('scroll') + ' مشاهده' + (isPending ? ' پیش از تصمیم' : '') + '</button>' +
      '</div></div>';
  }
  function reviewGrowthReportAction(reportId, decision, view) {
    api('growthReport', 'reviewGrowthReport', { reportId: reportId, decision: decision }).then(function (res) {
      if (!res.success) return toast(res.message || 'خطا', 'error');
      toast(res.message, 'success');
      loadManagerGrowthReportsList(view);
      refreshBootstrap();
    }).catch(function (err) { toast(err.message || 'خطا', 'error'); });
  }
  function openRejectGrowthReportModal(reportId, view) {
    openModal({
      title: 'ردِ کارنامه',
      body: '<div class="field"><label>دلیلِ رد (برای معلم ارسال می‌شود)</label><textarea id="gr_rejectNote" rows="3"></textarea></div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="button" class="btn btn-primary" id="grRejectSubmitBtn" style="background:#B33A3A;border-color:#B33A3A">ثبتِ رد</button></div>'
    });
    qs('grRejectSubmitBtn').addEventListener('click', function () {
      api('growthReport', 'reviewGrowthReport', { reportId: reportId, decision: 'Reject', reviewNote: qs('gr_rejectNote').value.trim() }).then(function (res) {
        if (!res.success) return modalMsg(res.message || 'خطا');
        closeModal(); toast(res.message, 'success');
        loadManagerGrowthReportsList(view);
        refreshBootstrap();
      }).catch(function (err) { modalMsg(err.message || 'خطا'); });
    });
  }

  /* ---------------- ولی: مشاهده‌ی کارنامه‌های تاییدشده + درخواستِ بازبینی ---------------- */
  var grParentStudentId = '';
  function renderParentGrowthReports(view) {
    view.innerHTML = '<div class="sp">' + spSkel(2) + '</div>';
    api('parent', 'getParentChildrenList', {}).then(function (res) {
      var children = (res.success && res.children) || [];
      if (!children.length) { view.innerHTML = '<div class="sp">' + spEmpty('scroll', 'فرزندی متصل نیست', (res && res.message) || '') + '</div>'; return; }
      if (!grParentStudentId || !children.some(function (c) { return c.id === grParentStudentId; })) grParentStudentId = children[0].id;
      view.innerHTML = '<div class="sp">' + spHero('scroll', '', 'کارنامه‌های رشد', 'کارنامه‌های رسمیِ تاییدشده‌ی فرزندتان') + spSwitch(children, grParentStudentId) + '<div id="grParentList">' + spSkel(2) + '</div></div>';
      onView('.pd-child-chip', 'click', function (e) { grParentStudentId = e.currentTarget.getAttribute('data-child'); renderParentGrowthReports(view); });
      loadParentGrowthReportsList(grParentStudentId);
    }).catch(function (err) { view.innerHTML = '<div class="sp">' + spEmpty('scroll', 'خطا در ارتباط با سرور', err.message || '') + '</div>'; });
  }
  function loadParentGrowthReportsList(studentId) {
    var host = qs('grParentList');
    if (!host) return;
    host.innerHTML = spSkel(2);
    api('growthReport', 'getApprovedGrowthReportsForParent', { studentId: studentId }).then(function (res) {
      if (!res.success) { host.innerHTML = spEmpty('scroll', 'خطا', res.message || ''); return; }
      var list = res.reports || [];
      host.innerHTML = list.length ? '<div class="sp-grid mx-gr-list">' + list.map(grParentCardHtml).join('') + '</div>' : spEmpty('scroll', 'هنوز کارنامه‌ای تایید نشده', 'وقتی کارنامه‌ی فرزندتان آماده شد، همین‌جا می‌بینید.');
      onView('[data-gr-view]', 'click', function (e) { openGrowthReportViewModal(e.currentTarget.getAttribute('data-gr-view')); });
      onView('[data-gr-revise]', 'click', function (e) { openParentRevisionModal(e.currentTarget.getAttribute('data-gr-revise'), studentId); });
      onView('[data-gr-download]', 'click', function (e) { downloadGrowthReportPdf(e.currentTarget); });
    }).catch(function (err) { host.innerHTML = spEmpty('scroll', 'خطا در ارتباط با سرور', err.message || ''); });
  }
  function grParentCardHtml(r, i) {
    return '<div class="sp-card sp-rep gr-report-card sp-in lift" style="--i:' + Math.min(i || 0, 10) + '" data-status="' + escapeHtml(r.status) + '">' +
      '<div class="sp-rep-top"><div class="sp-rep-who"><b class="gr-report-title">' + escapeHtml(r.periodLabel) + '</b>' +
        '<span class="gr-report-sub">معلم: ' + escapeHtml(r.teacherName) + ' · ' + jd(r.createdAt) + '</span></div>' + grStatusBadge(r.status, r.statusLabel) + '</div>' +
      (r.reviewNote && r.status === 'RevisionRequested' ? '<div class="sp-note gr-review-note">درخواستِ بازبینیِ شما: ' + escapeHtml(r.reviewNote) + '</div>' : '') +
      '<div class="sp-acts foot">' +
        '<button class="sp-btn pri btn btn-sm btn-primary" data-gr-view="' + r.id + '">' + icon('scroll') + ' مشاهده</button>' +
        '<button class="sp-btn btn btn-sm btn-outline" data-gr-download="' + r.id + '">' + icon('download') + ' PDF</button>' +
        (r.status === 'Approved' ? '<button class="sp-btn soft wide btn btn-sm btn-soft" data-gr-revise="' + r.id + '">درخواستِ بازبینی</button>' : '') +
      '</div></div>';
  }
  function openParentRevisionModal(reportId, studentId) {
    openModal({
      title: 'درخواستِ بازبینیِ کارنامه',
      body: '<div class="field"><label>چه چیزی را می‌خواهید معلم بازبینی/اصلاح کند؟ *</label><textarea id="gr_reviseNote" rows="3"></textarea></div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="button" class="btn btn-primary" id="grReviseSubmitBtn">ارسالِ درخواست</button></div>'
    });
    qs('grReviseSubmitBtn').addEventListener('click', function () {
      var note = qs('gr_reviseNote').value.trim();
      if (!note) return modalMsg('لطفاً دلیلِ درخواست را بنویسید.');
      api('growthReport', 'parentRequestGrowthReportRevision', { reportId: reportId, note: note }).then(function (res) {
        if (!res.success) return modalMsg(res.message || 'خطا');
        closeModal(); toast(res.message, 'success');
        loadParentGrowthReportsList(studentId);
      }).catch(function (err) { modalMsg(err.message || 'خطا'); });
    });
  }

  /* ============================================================
   *  آلبومِ عکس  (پورتِ Album.gs)
   * ============================================================ */
  var MX_EXPAND_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
  var albumPostsById = {};
  function albumFileName(post) {
    var u = String(post.imageUrl || ''), m = /\.(png|jpe?g|webp|gif)(?:\?|$)/i.exec(u) || /^data:image\/(png|jpeg|webp|gif)/i.exec(u);
    var ext = m ? (m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase()) : 'jpg';
    return 'hana-' + String(post.id).replace(/[^A-Za-z0-9_-]/g, '') + '.' + ext;
  }
  /* لایت‌باکس: نمایشِ بزرگ + دانلود؛ Esc/کلیکِ پس‌زمینه می‌بندد، فوکوس به دکمه‌ی بستن می‌رود و بعد از بستن برمی‌گردد */
  function openAlbumLightbox(postId) {
    var post = albumPostsById[postId]; if (!post) return;
    var prev = document.activeElement;
    var box = document.createElement('div');
    box.className = 'mx-lb'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'نمایشِ عکس');
    box.innerHTML =
      '<div class="mx-lb-bar"><button type="button" class="mx-ph-btn" data-lb-close aria-label="بستن">' + icon('x') + '</button>' +
        '<div class="mx-lb-cap">' + escapeHtml(post.caption || post.scopeLabel || '') + '</div><div class="sp"></div>' +
        '<a class="mx-ph-btn" href="' + escapeHtml(post.imageUrl) + '" download="' + escapeHtml(albumFileName(post)) + '" aria-label="دانلود عکس">' + icon('download') + '</a></div>' +
      '<div class="mx-lb-stage"><img src="' + escapeHtml(post.imageUrl) + '" alt="' + escapeHtml(post.caption || post.scopeLabel || 'عکس آلبوم') + '"></div>';
    function close() { document.removeEventListener('keydown', onKey); box.remove(); document.body.style.overflow = ''; if (prev && prev.focus) prev.focus(); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    box.addEventListener('click', function (e) { if (e.target === box || e.target.classList.contains('mx-lb-stage') || e.target.closest('[data-lb-close]')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    document.body.appendChild(box);
    box.querySelector('[data-lb-close]').focus();
  }
  function albumPhotoCardHtml(post, canDelete) {
    albumPostsById[post.id] = post;
    return '<div class="album-card" data-post="' + post.id + '">' +
      '<div class="album-img-wrap" data-lightbox="' + post.id + '"><img src="' + escapeHtml(post.imageUrl) + '" loading="lazy" decoding="async" alt="' + escapeHtml(post.caption || post.scopeLabel || 'عکس آلبوم') + '">' +
        '<div class="mx-ph-tools">' +
          '<button type="button" class="mx-ph-btn" data-expand="' + post.id + '" aria-label="نمایش بزرگ">' + MX_EXPAND_ICON + '</button>' +
          '<a class="mx-ph-btn" href="' + escapeHtml(post.imageUrl) + '" download="' + escapeHtml(albumFileName(post)) + '" aria-label="دانلود عکس" data-dl>' + icon('download') + '</a>' +
        '</div></div>' +
      '<div class="album-card-body">' +
        '<div class="album-scope-row"><span class="badge badge-primary">' + escapeHtml(post.scopeLabel) + '</span>' +
          (canDelete ? '<button type="button" class="btn btn-icon btn-ghost album-delete-btn" data-post="' + post.id + '">' + icon('trash') + '</button>' : '') +
        '</div>' +
        (post.caption ? '<p class="album-caption">' + escapeHtml(post.caption) + '</p>' : '') +
        '<div class="album-meta-row"><span>' + escapeHtml(post.teacherName || '') + '</span><span class="num-ltr">' + jd(post.createdAt) + '</span></div>' +
        '<div class="album-actions">' +
          '<button type="button" class="hp-album-like-btn" data-post="' + post.id + '">' + icon('heart') + '<span class="cnt">۰</span></button>' +
          '<button type="button" class="album-comment-toggle" data-post="' + post.id + '">' + icon('chat') + '<span class="cnt">۰</span></button>' +
        '</div>' +
        '<div class="album-comments" data-post="' + post.id + '" style="display:none"></div>' +
      '</div>' +
    '</div>';
  }

  function renderAlbumGrid(container, posts, canDelete) {
    if (!container) return;
    if (!posts.length) { container.innerHTML = emptyState('image', 'عکسی ثبت نشده', ''); return; }
    container.innerHTML = '<div class="hp-album-grid">' + posts.map(function (p) { return albumPhotoCardHtml(p, canDelete); }).join('') + '</div>';
    wireAlbumGrid(container);
    api('album', 'getAlbumEngagementSummary', { postIds: posts.map(function (p) { return p.id; }) }).then(function (res) {
      if (!res.success) return;
      Object.keys(res.summary).forEach(function (pid) {
        var s = res.summary[pid];
        var card = container.querySelector('.album-card[data-post="' + pid + '"]');
        if (!card) return;
        var likeBtn = card.querySelector('.hp-album-like-btn');
        likeBtn.querySelector('.cnt').textContent = fa(s.likeCount);
        likeBtn.classList.toggle('active', s.likedByMe);
        card.querySelector('.album-comment-toggle .cnt').textContent = fa(s.commentCount);
      });
    }).catch(function () {});
  }

  function wireAlbumGrid(container) {
    onView('.album-img-wrap[data-lightbox]', 'click', function (e) {
      if (e.target.closest('[data-dl]')) return;   // دانلود، لایت‌باکس باز نکند
      openAlbumLightbox(e.currentTarget.getAttribute('data-lightbox'));
    });
    onView('.hp-album-like-btn', 'click', function (e) {
      var btn = e.currentTarget, pid = btn.getAttribute('data-post');
      btn.disabled = true;
      api('album', 'toggleAlbumPostLike', { postId: pid }).then(function (res) {
        btn.disabled = false;
        if (!res.success) return toast(res.message || 'خطا', 'error');
        btn.classList.toggle('active', res.liked);
        var cntEl = btn.querySelector('.cnt');
        var cur = Number(String(cntEl.textContent).replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); })) || 0;
        cntEl.textContent = fa(Math.max(0, cur + (res.liked ? 1 : -1)));
      }).catch(function (err) { btn.disabled = false; toast(err.message || 'خطا', 'error'); });
    });
    onView('.album-comment-toggle', 'click', function (e) {
      var pid = e.currentTarget.getAttribute('data-post');
      var card = container.querySelector('.album-card[data-post="' + pid + '"]');
      var box = card.querySelector('.album-comments');
      if (box.style.display !== 'none') { box.style.display = 'none'; return; }
      box.style.display = '';
      loadAlbumComments(box, pid);
    });
    onView('.album-delete-btn', 'click', function (e) {
      var pid = e.currentTarget.getAttribute('data-post');
      if (!confirm('این عکس حذف شود؟')) return;
      api('album', 'deleteClassAlbumPost', { postId: pid }).then(function (res) {
        if (!res.success) return toast(res.message || 'خطا', 'error');
        toast(res.message, 'success'); route();
      });
    });
  }

  function loadAlbumComments(box, postId) {
    box.innerHTML = '<div class="loading-block" style="padding:10px 0"><div class="spinner"></div></div>';
    api('album', 'getAlbumComments', { postId: postId }).then(function (res) {
      if (!res.success) { box.innerHTML = emptyState('chat', 'خطا', res.message || ''); return; }
      renderAlbumCommentList(box, postId, res.comments || []);
    }).catch(function (err) { box.innerHTML = emptyState('chat', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  function renderAlbumCommentList(box, postId, comments) {
    box.innerHTML =
      '<div class="album-comment-list">' + (comments.length ? comments.map(function (c) {
        return '<div class="hp-album-comment-item"><b>' + escapeHtml(c.userName) + '</b><span>' + escapeHtml(c.body) + '</span>' +
          ((c.mine || ['Teacher', 'Manager', 'Founder'].indexOf(STATE.session.role) > -1) ? '<button type="button" class="album-comment-del" data-cid="' + c.id + '">' + icon('trash') + '</button>' : '') +
        '</div>';
      }).join('') : '<div class="album-comment-empty">اولین کامنت را شما بگذارید</div>') + '</div>' +
      '<form class="hp-album-comment-form"><input type="text" placeholder="کامنت بنویسید…" required><button type="submit" class="btn btn-icon btn-primary">' + icon('send') + '</button></form>';

    box.querySelector('.hp-album-comment-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = box.querySelector('input');
      var text = input.value.trim();
      if (!text) return;
      api('album', 'addAlbumComment', { postId: postId, body: text }).then(function (res) {
        if (!res.success) return toast(res.message || 'خطا', 'error');
        input.value = '';
        loadAlbumComments(box, postId);
        var card = box.closest('.album-card');
        var cntEl = card.querySelector('.album-comment-toggle .cnt');
        cntEl.textContent = fa(comments.length + 1);
      }).catch(function (err) { toast(err.message || 'خطا', 'error'); });
    });
    box.querySelectorAll('.album-comment-del').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!confirm('این کامنت حذف شود؟')) return;
        api('album', 'deleteAlbumComment', { commentId: btn.getAttribute('data-cid') }).then(function (res) {
          if (!res.success) return toast(res.message || 'خطا', 'error');
          loadAlbumComments(box, postId);
        });
      });
    });
  }

  /* ============================================================
   *  فرم‌های رضایت — پورتِ ConsentForms.gs
   * ============================================================ */
  ROUTES.consentforms = function (view) {
    var role = STATE.session.role;
    if (role === 'Parent') return renderParentConsentForms(view);
    if (role === 'Teacher' || role === 'Manager' || role === 'Founder') return renderStaffConsentForms(view);
    return renderComingSoon(view, 'فرم‌های رضایت', 'این بخش برای نقش شما در دسترس نیست.');
  };

  function consentStatusBadge(status) {
    if (status === 'Approved') return '<span class="badge badge-green">تاییدشده</span>';
    if (status === 'Rejected') return '<span class="badge badge-coral">ردشده</span>';
    return '<span class="badge badge-gold">در انتظارِ تایید</span>';
  }
  function consentDecisionBadge(decision) {
    if (decision === 'Signed') return '<span class="badge badge-green">امضا شد</span>';
    if (decision === 'Declined') return '<span class="badge badge-coral">رد شد</span>';
    return '<span class="badge badge-gray">در انتظارِ پاسخ</span>';
  }

  /* ---------------- معلم / مدیر / مؤسس: فهرست + ساخت + تایید/رد ---------------- */
  function renderStaffConsentForms(view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    api('consentForms', 'listConsentForms', {}).then(function (res) {
      if (!res.success) { view.innerHTML = emptyState('shield', 'خطا', res.message || ''); return; }
      renderStaffConsentFormsList(view, res.forms || []);
    }).catch(function (err) { view.innerHTML = emptyState('shield', 'خطا', err.message); });
  }

  function renderStaffConsentFormsList(view, forms) {
    var canModerate = STATE.session.role === 'Manager' || STATE.session.role === 'Founder';
    view.innerHTML =
      '<div class="section-head"><div><h1>فرم‌های رضایت</h1><p>' + fa(forms.length) + ' فرم' + (canModerate ? '' : ' (ساخته‌شده توسط شما)') + '</p></div><div class="spacer"></div>' +
        '<button class="btn btn-primary" id="btnNewConsentForm">' + icon('plus') + ' فرمِ جدید</button></div>' +
      '<div class="class-grid">' +
        (forms.length ? forms.map(consentFormCardHtml).join('') : emptyState('shield', 'هنوز فرمی ساخته نشده', '')) +
      '</div>';

    qs('btnNewConsentForm').addEventListener('click', openCreateConsentFormModal);
    onView('[data-cf-status]', 'click', function (e) { openConsentFormStatusModal(e.currentTarget.getAttribute('data-cf-status')); });
    onView('[data-cf-approve]', 'click', function (e) {
      api('consentForms', 'approveConsentForm', { formId: e.currentTarget.getAttribute('data-cf-approve') }).then(function (res) {
        toast(res.message || (res.success ? 'تایید شد' : 'خطا'), res.success ? 'success' : 'error');
        if (res.success) renderStaffConsentForms(view);
      }).catch(function (err) { toast(err.message, 'error'); });
    });
    onView('[data-cf-reject]', 'click', function (e) {
      var reason = prompt('دلیلِ ردِ این فرم را بنویسید:');
      if (reason === null) return;
      if (!reason.trim()) return toast('برای ردِ فرم، ذکرِ دلیل الزامی است.', 'error');
      api('consentForms', 'rejectConsentForm', { formId: e.currentTarget.getAttribute('data-cf-reject'), rejectionNote: reason.trim() }).then(function (res) {
        toast(res.message || (res.success ? 'رد شد' : 'خطا'), res.success ? 'success' : 'error');
        if (res.success) renderStaffConsentForms(view);
      }).catch(function (err) { toast(err.message, 'error'); });
    });
    onView('[data-cf-delete]', 'click', function (e) {
      if (!confirm('این فرم برای همیشه حذف شود؟')) return;
      api('consentForms', 'deleteConsentForm', { formId: e.currentTarget.getAttribute('data-cf-delete') }).then(function (res) {
        toast(res.message || (res.success ? 'حذف شد' : 'خطا'), res.success ? 'success' : 'error');
        if (res.success) renderStaffConsentForms(view);
      }).catch(function (err) { toast(err.message, 'error'); });
    });
  }

  function consentFormCardHtml(f) {
    var canModerate = STATE.session.role === 'Manager' || STATE.session.role === 'Founder';
    var progressHtml = '';
    if (f.status === 'Approved' && f.progress) {
      var p = f.progress;
      var pct = p.total ? Math.round((p.signed / p.total) * 100) : 0;
      progressHtml = '<div class="cap-track" style="margin-top:8px"><div class="cap-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="meta" style="margin-top:4px"><span>' + fa(p.signed) + ' امضا</span><span>' + fa(p.declined) + ' رد</span><span>' + fa(p.pending) + ' بی‌پاسخ</span></div>';
    }
    return '<div class="hp-class-card" style="border-top-color:' + (f.status === 'Approved' ? 'var(--green)' : f.status === 'Rejected' ? 'var(--coral)' : 'var(--gold)') + '">' +
      '<div class="meta">' + consentStatusBadge(f.status) + '<span class="badge badge-primary">' + escapeHtml(f.scopeLabel) + '</span></div>' +
      '<h3>' + escapeHtml(f.title) + '</h3>' +
      '<p style="font-size:12px;color:var(--ink-soft);margin:0;line-height:1.8;max-height:50px;overflow:hidden">' + escapeHtml(f.bodyText) + '</p>' +
      (f.status === 'Rejected' && f.rejectionNote ? '<p style="font-size:11.5px;color:var(--ink-danger);margin:4px 0 0">دلیلِ رد: ' + escapeHtml(f.rejectionNote) + '</p>' : '') +
      progressHtml +
      '<div class="meta num-ltr" style="justify-content:flex-start">' + icon('userTie') + ' ' + escapeHtml(f.createdByName) + '</div>' +
      '<div class="foot">' +
        (f.status === 'Approved' ? '<button class="btn btn-sm btn-outline" data-cf-status="' + f.id + '">' + icon('search') + ' وضعیتِ امضا</button>' : '') +
        (canModerate && f.status === 'Pending' ? '<button class="btn btn-sm btn-soft" data-cf-approve="' + f.id + '">' + icon('checkCirc') + ' تایید</button><button class="btn btn-icon btn-ghost" title="رد" data-cf-reject="' + f.id + '">' + icon('x') + '</button>' : '') +
        '<div style="flex:1"></div>' +
        '<button class="btn btn-icon btn-ghost" title="حذف" data-cf-delete="' + f.id + '">' + icon('trash') + '</button>' +
      '</div></div>';
  }

  function openCreateConsentFormModal() {
    openModal({
      title: 'فرمِ رضایتِ جدید',
      subtitle: 'در انتظارِ تاییدِ مدیریت',
      wide: true,
      body: '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>'
    });
    api('consentForms', 'getConsentScopeOptions', {}).then(function (res) {
      if (!res.success) { modalMsg(res.message || 'خطا'); return; }
      renderCreateConsentFormForm(res);
    }).catch(function (err) { modalMsg(err.message); });
  }

  function renderCreateConsentFormForm(opts) {
    var body = qs('modalBody');
    if (!body) return;
    var scopeOptions = '<option value="Class">یک کلاسِ خاص</option><option value="Student">یک دانش‌آموزِ خاص</option>' +
      (opts.allowAllScope ? '<option value="All">همه‌ی دانش‌آموزان</option>' : '');
    body.innerHTML =
      '<form id="cfForm">' +
        '<div class="field"><label>عنوانِ فرم *</label><input type="text" id="cf_title" placeholder="مثلاً: مجوز شرکت در اردوی باغ‌وحش" required></div>' +
        '<div class="field"><label>متنِ کاملِ رضایت‌نامه *</label><textarea id="cf_body" rows="4" required placeholder="متنی که ولی باید بخواند و امضا کند…"></textarea></div>' +
        '<div class="field-row">' +
          '<div class="field"><label>دامنه‌ی هدف *</label><select id="cf_scopeType">' + scopeOptions + '</select></div>' +
          '<div class="field" id="cf_scopeIdWrap"><label>انتخابِ کلاس *</label><select id="cf_scopeId"></select></div>' +
        '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary" id="cfSubmitBtn">ساخت فرم</button></div>' +
      '</form>';

    function refreshScopeIdOptions() {
      var type = qs('cf_scopeType').value;
      var wrap = qs('cf_scopeIdWrap');
      if (type === 'All') { wrap.style.display = 'none'; return; }
      wrap.style.display = '';
      wrap.querySelector('label').textContent = type === 'Class' ? 'انتخابِ کلاس *' : 'انتخابِ دانش‌آموز *';
      var sel = qs('cf_scopeId');
      if (type === 'Class') {
        sel.innerHTML = opts.classes.map(function (c) { return '<option value="' + c.id + '">' + escapeHtml(c.name) + '</option>'; }).join('');
      } else {
        sel.innerHTML = opts.students.map(function (s) { return '<option value="' + s.id + '">' + escapeHtml(s.name) + '</option>'; }).join('');
      }
    }
    refreshScopeIdOptions();
    qs('cf_scopeType').addEventListener('change', refreshScopeIdOptions);

    qs('cfForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = qs('cfSubmitBtn'); btn.disabled = true; btn.textContent = 'در حال ثبت…';
      api('consentForms', 'createConsentForm', {
        title: qs('cf_title').value.trim(), bodyText: qs('cf_body').value.trim(),
        scopeType: qs('cf_scopeType').value, scopeId: qs('cf_scopeType').value === 'All' ? '' : qs('cf_scopeId').value
      }).then(function (res) {
        btn.disabled = false; btn.textContent = 'ساخت فرم';
        if (!res.success) return modalMsg(res.message || 'خطا در ساختِ فرم');
        closeModal(); toast(res.message, 'success');
        route();
      }).catch(function (err) { btn.disabled = false; btn.textContent = 'ساخت فرم'; modalMsg(err.message); });
    });
  }

  function openConsentFormStatusModal(formId) {
    openModal({ title: 'وضعیتِ امضا', wide: true, body: '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>' });
    api('consentForms', 'getConsentFormSigningStatus', { formId: formId }).then(function (res) {
      if (!res.success) { modalMsg(res.message || 'خطا'); return; }
      var body = qs('modalBody');
      if (!body) return;
      var rows = res.rows || [];
      body.innerHTML =
        '<div class="card" style="box-shadow:none">' +
        (rows.length ? rows.map(function (r) {
          return '<div class="simple-list-item"><div class="li-title">' + escapeHtml(r.studentName) + '</div>' +
            (r.parentNote ? '<div class="li-sub">' + escapeHtml(r.parentNote) + '</div>' : '') +
            '<div class="li-spacer"></div>' + consentDecisionBadge(r.decision) +
          '</div>';
        }).join('') : emptyState('users', 'دانش‌آموزی در دامنه‌ی این فرم نیست', '')) +
        '</div>' +
        '<div class="modal-actions"><button type="button" class="btn btn-outline" style="width:100%" data-print-btn="1">' + icon('box') + ' چاپ / دریافتِ PDF</button></div>';
    }).catch(function (err) { modalMsg(err.message); });
  }

  /* ---------------- ولی: امضا / رد ---------------- */
  function renderParentConsentForms(view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
    api('consentForms', 'getMyConsentForms', {}).then(function (res) {
      if (!res.success) { view.innerHTML = emptyState('shield', 'خطا', res.message || ''); return; }
      renderParentConsentFormsList(view, res.forms || []);
    }).catch(function (err) { view.innerHTML = emptyState('shield', 'خطا', err.message); });
  }

  function renderParentConsentFormsList(view, forms) {
    var pending = forms.filter(function (f) { return f.decision === 'Pending'; });
    var answered = forms.filter(function (f) { return f.decision !== 'Pending'; });
    view.innerHTML =
      hxHead('shield', 't-honey', 'فرم‌های رضایت', pending.length ? fa(pending.length) + ' فرم در انتظارِ پاسخِ شما' : 'همه‌ی فرم‌ها پاسخ داده شده‌اند') +
      (pending.length ? '<div class="class-grid">' + pending.map(parentConsentCardHtml).join('') + '</div>' : '') +
      (answered.length ? '<div style="margin-top:22px">' + hxHead('shield', 't-honey', 'پاسخ‌دادشده‌ها') + '</div><div class="class-grid">' + answered.map(parentConsentCardHtml).join('') + '</div>' : '') +
      (!forms.length ? emptyState('shield', 'فرمی برای شما ثبت نشده', '') : '');
    onView('[data-cf-respond]', 'click', function (e) {
      openParentConsentModal(e.currentTarget.getAttribute('data-cf-respond'), e.currentTarget.getAttribute('data-cf-student'), view);
    });
  }

  function parentConsentCardHtml(f) {
    return '<div class="hp-class-card" style="border-top-color:' + (f.decision === 'Signed' ? 'var(--green)' : f.decision === 'Declined' ? 'var(--coral)' : 'var(--gold)') + '">' +
      '<div class="meta">' + consentDecisionBadge(f.decision) + '<span class="badge badge-primary">' + escapeHtml(f.studentName) + '</span></div>' +
      '<h3>' + escapeHtml(f.title) + '</h3>' +
      '<p style="font-size:12px;color:var(--ink-soft);margin:0;line-height:1.8;max-height:50px;overflow:hidden">' + escapeHtml(f.bodyText) + '</p>' +
      (f.parentNote ? '<p style="font-size:11.5px;color:var(--ink-soft);margin:4px 0 0">یادداشتِ شما: ' + escapeHtml(f.parentNote) + '</p>' : '') +
      '<div class="foot"><button class="btn btn-sm ' + (f.decision === 'Pending' ? 'btn-primary' : 'btn-outline') + '" data-cf-respond="' + f.id + '" data-cf-student="' + f.studentId + '">' +
        (f.decision === 'Pending' ? 'مشاهده و پاسخ' : 'مشاهده‌ی جزئیات') + '</button></div>' +
    '</div>';
  }

  function openParentConsentModal(formId, studentId, view) {
    openModal({ title: 'فرمِ رضایت', wide: true, body: '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>' });
    api('consentForms', 'getConsentFormDetail', { formId: formId, studentId: studentId }).then(function (res) {
      if (!res.success) { modalMsg(res.message || 'خطا'); return; }
      var body = qs('modalBody');
      if (!body) return;
      var f = res.form;
      var readOnly = res.decision !== 'Pending';
      body.innerHTML =
        '<h3 style="margin:0 0 8px">' + escapeHtml(f.title) + '</h3>' +
        '<p style="font-size:13px;line-height:2;background:var(--bg-warm);padding:14px;border-radius:var(--radius-sm)">' + escapeHtml(f.bodyText) + '</p>' +
        (readOnly ? '<div class="meta" style="margin-top:10px">' + consentDecisionBadge(res.decision) + (res.parentNote ? '<span>' + escapeHtml(res.parentNote) + '</span>' : '') + '</div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" style="width:100%" data-close-modal>بستن</button></div>'
        :
          (!res.mySignatureUrl ? '<div class="form-msg show error" style="margin-top:12px">برای امضا، ابتدا باید از بخشِ «تنظیمات» امضای دیجیتالِ خودتان را ثبت کنید.</div>'
            : '<div class="field" style="margin-top:14px"><label>پیش‌نمایشِ امضای شما</label><img src="' + escapeHtml(res.mySignatureUrl) + '" alt="امضای شما" style="height:50px;border:1px solid var(--border);border-radius:8px;padding:4px;background:#fff"></div>') +
          '<div class="field"><label>یادداشت (اختیاری برای تایید، الزامی برای رد)</label><textarea id="cf_note" rows="2"></textarea></div>' +
          '<div class="modal-actions">' +
            '<button type="button" class="btn btn-danger" id="cfDeclineBtn" style="flex:1">رد می‌کنم</button>' +
            '<button type="button" class="btn btn-primary" id="cfSignBtn" style="flex:2"' + (!res.mySignatureUrl ? ' disabled' : '') + '>' + icon('checkCirc') + ' امضا و تاییدِ رضایت</button>' +
          '</div>');

      if (!readOnly) {
        qs('cfSignBtn').addEventListener('click', function () {
          api('consentForms', 'signConsentForm', { formId: formId, studentId: studentId, parentNote: qs('cf_note').value.trim() }).then(function (r) {
            if (!r.success) return modalMsg(r.message || 'خطا');
            closeModal(); toast(r.message, 'success');
            renderParentConsentForms(view);
          }).catch(function (err) { modalMsg(err.message); });
        });
        qs('cfDeclineBtn').addEventListener('click', function () {
          var note = qs('cf_note').value.trim();
          if (!note) return modalMsg('برای ردِ فرم، ذکرِ دلیل الزامی است.');
          api('consentForms', 'declineConsentForm', { formId: formId, studentId: studentId, parentNote: note }).then(function (r) {
            if (!r.success) return modalMsg(r.message || 'خطا');
            closeModal(); toast(r.message, 'success');
            renderParentConsentForms(view);
          }).catch(function (err) { modalMsg(err.message); });
        });
      }
    }).catch(function (err) { modalMsg(err.message); });
  }

  ROUTES.album = function (view) {
    var role = STATE.session.role;
    if (role === 'Teacher') return renderTeacherAlbum(view);
    if (role === 'Manager' || role === 'Founder') return renderManagerAlbum(view);
    if (role === 'Parent') return renderParentAlbum(view);
  };

  function renderTeacherAlbum(view) {
    view.innerHTML =
      hxHead('image', 't-lilac', 'آلبومِ عکس', 'عکس‌های منتشرشده توسطِ شما؛ روی هر عکس می‌توانید نمایش بزرگ یا دانلود بزنید', '<button type="button" class="btn btn-primary btn-sm" id="btnUploadAlbum">' + icon('plus') + ' انتشارِ عکس</button>') +
      '<div id="albumGridWrap" class="loading-block"><div class="spinner"></div></div>';
    qs('btnUploadAlbum').addEventListener('click', function () { openAlbumUploadModal('teacher', function () { renderTeacherAlbum(view); }); });
    api('album', 'getClassAlbumForTeacher', {}).then(function (res) {
      renderAlbumGrid(qs('albumGridWrap'), res.success ? res.posts : [], true);
    }).catch(function (err) { qs('albumGridWrap').innerHTML = emptyState('image', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  var albumManagerFilter = '';
  function renderManagerAlbum(view) {
    view.innerHTML =
      '<div class="section-head"><div><h1>آلبومِ عکس</h1><p>مدیریتِ کاملِ آلبومِ مجموعه</p></div><div class="spacer"></div>' +
        '<button type="button" class="btn btn-primary btn-sm" id="btnUploadAlbum">' + icon('plus') + ' انتشارِ عکس</button>' +
      '</div>' +
      '<div class="pill-tabs" style="display:inline-flex;margin-bottom:14px">' +
        pillTab('', 'همه', albumManagerFilter) + pillTab('General', 'عمومی', albumManagerFilter) + pillTab('Class', 'کلاس', albumManagerFilter) + pillTab('Student', 'ویژه', albumManagerFilter) +
      '</div>' +
      '<div id="albumGridWrap" class="loading-block"><div class="spinner"></div></div>';
    qs('btnUploadAlbum').addEventListener('click', function () { openAlbumUploadModal('manager', function () { renderManagerAlbum(view); }); });
    onView('.pill-tab', 'click', function (e) { albumManagerFilter = e.currentTarget.getAttribute('data-val'); renderManagerAlbum(view); });
    api('album', 'getClassAlbumForManager', { filterScope: albumManagerFilter }).then(function (res) {
      renderAlbumGrid(qs('albumGridWrap'), res.success ? res.posts : [], true);
    }).catch(function (err) { qs('albumGridWrap').innerHTML = emptyState('image', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  var albumParentTab = 'all';
  function renderParentAlbum(view) {
    view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاریِ آلبوم…</div>';
    api('album', 'getClassAlbumForParent', {}).then(function (res) {
      if (!res.success) { view.innerHTML = emptyState('image', 'خطا', res.message || ''); return; }
      view.innerHTML =
        '<div class="section-head"><div><h1>آلبومِ عکس</h1><p>لحظه‌های کلاس و فرزندتان؛ عکس‌ها قابلِ دانلود هستند</p></div></div>' +
        '<div class="pill-tabs" style="display:inline-flex;margin-bottom:14px">' +
          pillTab('all', 'کلی', albumParentTab) + pillTab('byClass', 'به‌تفکیکِ کلاس', albumParentTab) + pillTab('byChild', 'به‌تفکیکِ فرزند', albumParentTab) +
        '</div><div id="albumParentBody"></div>';
      onView('.pill-tab', 'click', function (e) { albumParentTab = e.currentTarget.getAttribute('data-val'); renderParentAlbumBody(res); });
      renderParentAlbumBody(res);
    }).catch(function (err) { view.innerHTML = emptyState('image', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  function renderParentAlbumBody(data) {
    var wrap = qs('albumParentBody');
    if (!wrap) return;
    if (albumParentTab === 'all') {
      renderAlbumGrid(wrap, data.all, false);
    } else if (albumParentTab === 'byClass') {
      wrap.innerHTML = data.byClass.length ? data.byClass.map(function (g) {
        return '<h3 class="hp-album-group-title">' + icon('layers') + escapeHtml(g.className) + '</h3><div class="album-subgrid" id="ag_c_' + g.classId + '"></div>';
      }).join('') : emptyState('image', 'عکسی ثبت نشده', '');
      data.byClass.forEach(function (g) { renderAlbumGrid(qs('ag_c_' + g.classId), g.photos, false); });
    } else {
      wrap.innerHTML = data.byChild.length ? data.byChild.map(function (c) {
        return '<h3 class="hp-album-group-title">' + avatarHtml(c.fullName, c.imageUrl, 'sm') + escapeHtml(c.fullName) + '</h3><div class="album-subgrid" id="ag_s_' + c.id + '"></div>';
      }).join('') : emptyState('image', 'عکسی ثبت نشده', '');
      data.byChild.forEach(function (c) { renderAlbumGrid(qs('ag_s_' + c.id), c.photos, false); });
    }
  }

  /* کوچک‌سازیِ سمتِ کلاینت (حداکثر maxDim پیکسل) پیش از آپلود: حجمِ ارسالی روی موبایل چندین برابر کمتر می‌شود.
     GIF یا هر خطایی → فایلِ اصلی همان‌طور فرستاده می‌شود (سرور هم دوباره بهینه‌سازی می‌کند). */
  function mxDownscaleImage(file, maxDim) {
    function raw() { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res({ dataUrl: r.result, mime: file.type }); }; r.onerror = rej; r.readAsDataURL(file); }); }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !window.createImageBitmap) return raw();
    return createImageBitmap(file).then(function (bmp) {
      var k = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
      if (k === 1 && file.size < 1.5 * 1024 * 1024) { if (bmp.close) bmp.close(); return raw(); }
      var cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); if (bmp.close) bmp.close();
      var mime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
      return { dataUrl: cv.toDataURL(mime, 0.86), mime: mime };
    }).catch(raw);
  }

  function openAlbumUploadModal(mode, onSuccess) {
    var scopeOptionsHtml = mode === 'teacher'
      ? '<option value="General">عمومی (کلِ مجموعه)</option><option value="Class">کلاسِ من</option><option value="Student">دانش‌آموزِ خاص</option>'
      : '<option value="General">عمومی (کلِ مجموعه)</option><option value="Class">یک کلاسِ خاص</option><option value="Student">دانش‌آموزِ خاص</option>';
    openModal({
      title: 'انتشارِ عکسِ جدید',
      body:
        '<form id="albumUploadForm">' +
          '<div class="field"><label>عکس *</label><input type="file" id="au_file" accept="image/*" required></div>' +
          '<div class="sig-preview hp-empty" id="au_preview" style="height:140px;margin-top:8px">' + icon('image') + '<span>پیش‌نمایش پس از انتخاب</span></div>' +
          '<div class="field" style="margin-top:10px"><label>دامنه</label><select id="au_scope">' + scopeOptionsHtml + '</select></div>' +
          '<div class="field" id="au_scopeIdWrap" style="display:none"><label id="au_scopeIdLabel"></label><select id="au_scopeId"></select></div>' +
          '<div class="field"><label>توضیح (اختیاری)</label><textarea id="au_caption" rows="2"></textarea></div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary" id="au_submitBtn">انتشار</button></div>' +
        '</form>',
      onMount: function () {
        var scopeSel = qs('au_scope');
        function refreshScopeIdField() {
          var val = scopeSel.value;
          var wrap = qs('au_scopeIdWrap');
          if (val === 'General') { wrap.style.display = 'none'; return; }
          wrap.style.display = '';
          qs('au_scopeIdLabel').textContent = val === 'Class' ? 'انتخابِ کلاس' : 'انتخابِ دانش‌آموز';
          if (val === 'Class') {
            qs('au_scopeId').innerHTML = (mode === 'teacher' && STATE.myClass.classId !== 'ALL') ? ('<option value="' + STATE.myClass.classId + '">' + escapeHtml(STATE.myClass.className) + '</option>') : classOptionsHtml();
          } else {
            qs('au_scopeId').innerHTML = '<option value="">در حال بارگذاری…</option>';
            api('album', 'getStudentsForAlbumPicker', {}).then(function (res) {
              qs('au_scopeId').innerHTML = (res.students || []).map(function (s) { return '<option value="' + s.id + '">' + escapeHtml(s.fullName) + ' — ' + escapeHtml(s.className) + '</option>'; }).join('') || '<option value="">دانش‌آموزی نیست</option>';
            });
          }
        }
        scopeSel.addEventListener('change', refreshScopeIdField);
        refreshScopeIdField();

        var fileData = null, fileMime = null;
        qs('au_file').addEventListener('change', function () {
          var f = qs('au_file').files[0];
          if (!f) return;
          if (f.size > 8 * 1024 * 1024) { toast('حجمِ تصویر بیش از ۸ مگابایت است.', 'error'); qs('au_file').value = ''; return; }
          mxDownscaleImage(f, 2000).then(function (out) {
            fileData = out.dataUrl; fileMime = out.mime;
            var prev = qs('au_preview');
            prev.className = 'sig-preview';
            prev.innerHTML = '';
            var im = document.createElement('img'); im.alt = ''; im.src = fileData; prev.appendChild(im);   // DOM API: بدونِ innerHTML روی داده‌ی کاربر
          }).catch(function () { toast('خواندنِ تصویر ممکن نشد.', 'error'); qs('au_file').value = ''; });
        });

        qs('albumUploadForm').addEventListener('submit', function (e) {
          e.preventDefault();
          if (!fileData) return modalMsg('لطفاً یک عکس انتخاب کنید.');
          var scope = scopeSel.value;
          var form = { scope: scope, caption: qs('au_caption').value.trim() };
          if (scope !== 'General') form.scopeId = qs('au_scopeId').value;
          var btn = qs('au_submitBtn'); btn.disabled = true; btn.textContent = 'در حالِ آپلود…';
          api('album', 'publishClassAlbumPhoto', { base64Data: fileData, mimeType: fileMime, form: form }).then(function (res) {
            btn.disabled = false; btn.textContent = 'انتشار';
            if (!res.success) return modalMsg(res.message || 'خطا در انتشار');
            closeModal(); toast(res.message, 'success');
            if (onSuccess) onSuccess();
          }).catch(function (err) { btn.disabled = false; btn.textContent = 'انتشار'; modalMsg(err.message || 'خطا'); });
        });
      }
    });
  }

  document.addEventListener('DOMContentLoaded', boot);
}());
