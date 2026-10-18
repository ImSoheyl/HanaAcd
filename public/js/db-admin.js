/* ===========================================================================
 *  پنل مدیریت دیتابیس — آکادمی حانا  (Database Studio)
 *  ---------------------------------------------------------------------------
 *  اپ مستقل صفحه‌ی /db-admin. از نشست عادی ورود (کوکی/توکن) + هدر X-DB-Vault
 *  (خروجی verifyVaultAccess) + هدر ضد-CSRF استفاده می‌کند. بک‌اند بدون تغییر است.
 *
 *  فهرست بخش‌ها:
 *   ۱ ثابت‌ها و State          ۹  گرید مجازی (Header/Body/رویدادها)
 *   ۲ ابزارها (Utils)          ۱۰ نوار ابزار: جستجو، فیلتر، ستون‌ها
 *   ۳ آیکن‌ها و برچسب‌ها       ۱۱ ردیف: Quick Look، فرم، حذف با Impact، Schema
 *   ۴ API                      ۱۲ عملیات گروهی و Export
 *   ۵ UI پایه: Toast/Modal/…   ۱۳ Storage & Health
 *   ۶ Vault Gate               ۱۴ Backup / Restore / Wipe / Truncate
 *   ۷ Sidebar و ناوبری         ۱۵ Command Palette، میانبرها، Activity
 *   ۸ بارگذاری و نوع‌یابی      ۱۶ Boot
 * =========================================================================== */
(function () {
  'use strict';

  /* =========================================================================
   * ۱ — ثابت‌ها و State
   * ========================================================================= */
  var CHUNK = 2000;            // تعداد ردیف در هر بار بارگذاری (گرید مجازی است؛ فقط ردیف‌های دیدنی ساخته می‌شود)
  var MAX_ALL = 20000;         // سقف «بارگذاری همه»
  var OVERSCAN = 12;           // ردیف‌های اضافه بالا/پایین ناحیه‌ی دید
  var IDLE_LOCK_MS = 15 * 60 * 1000; // قفل خودکار پس از ۱۵ دقیقه بی‌فعالیتی
  var STATUS_POLL_MS = 20000;
  var WIPE_PHRASE = 'پاکسازی کامل داده‌ها';      // باید دقیقاً با بک‌اند یکی باشد
  var RESTORE_PHRASE = 'بازنویسی دیتابیس';      // باید دقیقاً با بک‌اند یکی باشد
  var W_CHECK = 44, W_ACT = 124;                // عرض ستون‌های سنجاق‌شده (هم‌اندازه با CSS)
  // این ستون‌ها را سرور به‌صورت «••••••••» برمی‌گرداند؛ پس مقدارشان در کلاینت اصلاً وجود ندارد
  var SERVER_MASKED = { PasswordHash: 1, Salt: 1, Token: 1 };
  var MASK_STR = '••••••••';

  var S = {
    token: localStorage.getItem('token') || (localStorage.getItem('hana_in') === '1' ? 'cookie' : ''),
    vault: sessionStorage.getItem('dbVaultToken') || '',
    status: null,
    tables: [], tmap: {}, pkOwner: {},
    cur: null,                // جدول باز (نگاه کنید به selectTable)
    mode: 'home',             // home | table | storage
    trail: [],                // Breadcrumb ناوبری رابطه‌ای
    reveal: false,            // نمایش مقادیر حساس (فقط آن‌هایی که سرور فرستاده)
    sbCollapsed: false, groupsClosed: {}, density: 'comfortable',
    activity: [], lastInput: Date.now(),
    storage: { data: null, sort: 'size', q: '' }
  };

  /* =========================================================================
   * ۲ — ابزارها
   * ========================================================================= */
  function $(id) { return document.getElementById(id); }
  var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return s == null ? '' : String(s).replace(/[&<>"']/g, function (c) { return ESC_MAP[c]; }); }
  var FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  function fa(n) { return String(n == null ? '' : n).replace(/[0-9]/g, function (d) { return FA_DIGITS[+d]; }); }
  function toEn(s) {
    return String(s).replace(/[۰-۹]/g, function (d) { return FA_DIGITS.indexOf(d); })
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); });
  }
  function nf(n) { return fa(Number(n || 0).toLocaleString('en-US').replace(/,/g, '٬')); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function debounce(fn, ms) { var t; var w = function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; w.cancel = function () { clearTimeout(t); }; return w; }
  function raf(fn) { var q = false; return function () { if (q) return; q = true; requestAnimationFrame(function () { q = false; fn(); }); }; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function uid() { return 'f' + Math.random().toString(36).slice(2, 8); }

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* حالت خصوصی / پر بودن حافظه */ } }
  };
  var PREFS = store.get('dbadmin.prefs', {});       // ترجیحات هر جدول: ترتیب/مخفی/عرض ستون‌ها
  function savePrefs() { store.set('dbadmin.prefs', PREFS); }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('copy failed')); } catch (e) { reject(e); }
      ta.remove();
    });
  }
  function downloadBlob(name, text, mime) {
    var blob = new Blob([text], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  var faDateFmt = null;
  function faDateTime(d) {
    try {
      faDateFmt = faDateFmt || new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short' });
      return faDateFmt.format(d);
    } catch (e) { return d.toLocaleString(); }
  }
  function faTime(d) {
    try { return new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(d); } catch (e) { return d.toLocaleTimeString(); }
  }
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return fa(n) + ' B';
    var u = ['KB', 'MB', 'GB', 'TB'], v = n;
    for (var i = 0; i < u.length; i++) {
      v /= 1024;
      if (v < 1024 || i === u.length - 1) return fa(v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.round(v)) + ' ' + u[i];
    }
    return fa(n) + ' B';
  }

  /* =========================================================================
   * ۳ — آیکن‌ها (سبک Lucide) و برچسب‌ها
   * ========================================================================= */
  var ICONS = {
    table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    cap: '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
    wallet: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
    dollar: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    trend: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
    heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
    checksq: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    warn: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    checkc: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    search: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/>',
    link: '<line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/>',
    chevl: '<polyline points="15 18 9 12 15 6"/>',
    chevr: '<polyline points="9 18 15 12 9 6"/>',
    up: '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
    down: '<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>',
    activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    drive: '<line x1="22" y1="12" x2="2" y2="12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><line x1="6" y1="16" x2="6.01" y2="16"/><line x1="10" y1="16" x2="10.01" y2="16"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    cols: '<path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7m0-18H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7m0-18v18"/>',
    kbd: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    cmd: '<path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z"/>',
    sidebar: '<rect x="3" y="3" width="18" height="18" rx="3"/><line x1="15" y1="3" x2="15" y2="21"/>',
    code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
    diff: '<path d="M12 3v14M5 10h14M5 21h14"/>',
    broom: '<path d="m19 3-7 7"/><path d="M14.5 8.5 5 18a2.1 2.1 0 0 0 3 3l9.5-9.5"/><path d="M6 15l3 3"/>'
  };
  function ic(name, size, cls) {
    var sz = size ? ' width="' + size + '" height="' + size + '"' : '';
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' + sz + (cls ? ' class="' + cls + '"' : '') + ' aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  var TABLE_LABELS = {
    Users: 'کاربران', Classes: 'کلاس‌ها', Students: 'دانش‌آموزان', Teachers: 'معلمان',
    News: 'اخبار', Sessions: 'نشست‌های ورود', Logs: 'لاگ‌های سیستم', Attendance: 'حضور و غیاب',
    Reports: 'گزارش‌های روزانه', HomeFeedback: 'بازخورد خانه', Enrollments: 'ثبت‌نام‌ها',
    Tuitions: 'شهریه‌ها', Payments: 'پرداخت‌ها', Expenses: 'هزینه‌ها', Salaries: 'حقوق‌ها',
    OtherIncome: 'سایر درآمدها', PaymentAllocations: 'تخصیص پرداخت به قسط', OnlinePayments: 'تراکنش‌های آنلاین',
    StudentProfiles: 'اطلاعات تکمیلی دانش‌آموز', StaffProfiles: 'پروفایل کادر', SkillPortfolio: 'پورتفولیوی مهارت',
    GrowthLogs: 'یادداشت‌های رشد', PaymentRequests: 'درخواست‌های پرداخت', PaypingPending: 'در انتظار پی‌پینگ',
    Announcements: 'اطلاعیه‌ها', DirectMessages: 'پیام‌های مستقیم', ClassAlbum: 'آلبوم عکس',
    AlbumLikes: 'لایک‌های آلبوم', AlbumComments: 'کامنت‌های آلبوم', GrowthReports: 'گزارش‌های رشد',
    Signatures: 'امضاهای دیجیتال', ContractSignatures: 'امضای قراردادها', ConsentForms: 'فرم‌های رضایت',
    ConsentSignatures: 'امضای فرم‌های رضایت', BulkCharges: 'شارژهای گروهی', InstallmentPlans: 'طرح‌های اقساط',
    Settings: 'تنظیمات سیستم', ConvState: 'وضعیت گفتگوها', MessageTemplates: 'قالب‌های پیام',
    AnnouncementReads: 'خوانده‌شدن اطلاعیه‌ها', MessageFlags: 'پرچم‌های پیام', ConsentTemplates: 'قالب‌های رضایت‌نامه',
    ConsentAudit: 'ممیزی رضایت‌نامه‌ها', PushSubscriptions: 'اشتراک‌های اعلان', NotifyLinks: 'اتصال‌های اعلان (ربات)',
    PickupPeople: 'افرادِ مجازِ تحویل', Pickups: 'بلیت‌هایِ تحویلِ امن', PickupEvents: 'رویدادهایِ تحویلِ امن',
    Incidents: 'گزارش‌هایِ حادثه و بهداشت', HealthProfiles: 'پروفایلِ بهداشتیِ کودکان',
    SkillPrereq: 'پیش‌نیازهای مهارت', SkillHistory: 'تاریخچه‌ی تغییر مهارت‌ها',
    UploadBlobs: 'نسخه‌ی پشتیبانِ فایل‌های آپلودی (عکس‌ها)'
  };
  /* جدول‌هایِ سیستمیِ خارج از SCHEMA (فقط در «فضا و سلامت» دیده می‌شوند و باز نمی‌شوند) */
  var SYSTEM_TABLES = { UploadBlobs: true };
  function tlabel(n) { return TABLE_LABELS[n] || n; }

  // گروه‌بندی هوشمند جدول‌ها (رنگ و آیکن هر گروه؛ جدول‌های ناشناخته به «سایر» می‌روند)
  var GROUPS = [
    { id: 'people', label: 'کاربران و نقش‌ها', color: '#60a5fa', icon: 'users', tables: ['Users', 'Sessions', 'StaffProfiles', 'StudentProfiles', 'PushSubscriptions', 'NotifyLinks'] },
    { id: 'edu', label: 'آموزشی', color: '#34d399', icon: 'cap', tables: ['Classes', 'Students', 'Teachers', 'Enrollments', 'Attendance', 'Reports', 'HomeFeedback', 'SkillPortfolio', 'SkillPrereq', 'SkillHistory', 'GrowthLogs', 'GrowthReports'] },
    { id: 'fin', label: 'مالی', color: '#fbbf24', icon: 'wallet', tables: ['Tuitions', 'Payments', 'PaymentAllocations', 'OnlinePayments', 'PaymentRequests', 'PaypingPending', 'Expenses', 'Salaries', 'OtherIncome', 'BulkCharges', 'InstallmentPlans'] },
    { id: 'comm', label: 'ارتباطات', color: '#a78bfa', icon: 'message', tables: ['News', 'Announcements', 'AnnouncementReads', 'DirectMessages', 'ConvState', 'MessageTemplates', 'MessageFlags', 'ClassAlbum', 'AlbumLikes', 'AlbumComments'] },
    { id: 'legal', label: 'قرارداد و رضایت', color: '#fb7185', icon: 'shield', tables: ['Signatures', 'ContractSignatures', 'ConsentForms', 'ConsentSignatures', 'ConsentTemplates', 'ConsentAudit'] },
    { id: 'safety', label: 'ایمنی و بهداشت', color: '#f87171', icon: 'shield', tables: ['Pickups', 'PickupPeople', 'PickupEvents', 'Incidents', 'HealthProfiles'] },
    { id: 'sys', label: 'سیستم', color: '#94a3b8', icon: 'sliders', tables: ['Logs', 'Settings', 'UploadBlobs'] },
    { id: 'other', label: 'سایر', color: '#22d3ee', icon: 'layers', tables: [] }
  ];
  var TABLE_ICON = {
    Users: 'user', Sessions: 'key', Logs: 'file', Settings: 'sliders', Attendance: 'checksq', ClassAlbum: 'image',
    DirectMessages: 'message', Announcements: 'bell', News: 'bell', Payments: 'wallet', Tuitions: 'dollar', Expenses: 'dollar',
    Salaries: 'dollar', UploadBlobs: 'image', GrowthReports: 'trend', GrowthLogs: 'heart', Signatures: 'pen', ContractSignatures: 'pen', Students: 'users'
  };
  var GROUP_OF = {};
  GROUPS.forEach(function (g) { g.tables.forEach(function (t) { GROUP_OF[t] = g; }); });
  function groupOf(name) { return GROUP_OF[name] || GROUPS[GROUPS.length - 1]; }
  function tableIcon(name) { return TABLE_ICON[name] || groupOf(name).icon; }

  /* =========================================================================
   * ۴ — API (همه‌ی درخواست‌ها: POST + X-Hana-CSRF + X-DB-Vault)
   * ========================================================================= */
  function api(fn, body, opts) {
    return fetch('/api/database/' + fn, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Hana-CSRF': '1', 'X-DB-Vault': S.vault },
      body: JSON.stringify(body || {}),
      signal: opts && opts.signal
    }).then(function (r) {
      var ct = r.headers.get('content-type') || '';
      if (ct.indexOf('application/json') === -1) {
        throw new Error(r.status === 429 ? 'تعداد درخواست‌ها زیاد است؛ کمی صبر کنید.' : 'پاسخ نامعتبر از سرور (کد ' + fa(r.status) + '). چند لحظه بعد دوباره امتحان کنید.');
      }
      return r.json().then(function (j) {
        if (r.status === 401 && j.code === 'VAULT_REQUIRED') {
          lockApp('نشست ولت منقضی شد؛ رمز را دوباره وارد کنید.');
          var e = new Error(j.message || 'نیاز به تأیید دوباره‌ی رمز'); e.handled = true; throw e;
        }
        if (r.status === 401) {
          toast('نشست ورود شما پایان یافته است؛ در حال انتقال به صفحه‌ی ورود…', 'warn');
          setTimeout(function () { window.location.href = '/'; }, 1600);
          var e2 = new Error(j.message || 'نشست پایان یافته'); e2.handled = true; throw e2;
        }
        if (r.status === 403) throw new Error(j.message || 'دسترسی غیرمجاز');
        return j;
      });
    });
  }
  /** مثل api ولی اگر success=false بود خطا پرتاب می‌کند. */
  function call(fn, body, opts) {
    return api(fn, body, opts).then(function (j) {
      if (!j.success) throw new Error(j.message || 'خطای نامشخص');
      return j;
    });
  }
  function errMsg(e) { return e && e.message ? e.message : 'خطای نامشخص'; }
  function fail(e) { if (e && (e.handled || e.name === 'AbortError')) return; toast(errMsg(e), 'err'); }

  /* =========================================================================
   * ۵ — UI پایه: Activity، Toast، Layers، Modal، Drawer، Popover، Confirm
   * ========================================================================= */
  function logAct(text, tone, icon) {
    S.activity.unshift({ t: new Date(), text: text, tone: tone || 'info', icon: icon || 'activity' });
    if (S.activity.length > 200) S.activity.length = 200;
    var b = $('activityBadge');
    if (b) { b.textContent = fa(Math.min(S.activity.length, 99)); b.classList.remove('hidden'); }
    if (S.actDrawer) renderActivity();
  }

  var TOAST_IC = { ok: 'checkc', err: 'warn', warn: 'warn', info: 'info' };
  function toast(msg, type, ms) {
    type = type || 'info';
    if (type === 'success') type = 'ok';
    if (type === 'error') type = 'err';
    var host = $('toastHost');
    var dur = ms || (type === 'err' ? 6500 : 3600);
    var el = document.createElement('div');
    el.className = 'toast ' + type;
    el.setAttribute('role', type === 'err' ? 'alert' : 'status');
    el.style.setProperty('--dur', dur + 'ms');
    el.innerHTML = '<span class="ic">' + ic(TOAST_IC[type] || 'info') + '</span><div class="tx">' + esc(msg) + '</div>' +
      '<button class="x" aria-label="بستن">' + ic('x') + '</button><i class="bar"></i>';
    var closed = false;
    function close() { if (closed) return; closed = true; el.classList.add('out'); setTimeout(function () { el.remove(); }, 240); }
    el.querySelector('.x').addEventListener('click', close);
    var timer = setTimeout(close, dur);
    el.addEventListener('mouseenter', function () { clearTimeout(timer); });
    el.addEventListener('mouseleave', function () { timer = setTimeout(close, 1400); });
    host.appendChild(el);
    while (host.children.length > 4) host.firstElementChild.remove();
    return { close: close };
  }

  /* پشته‌ی لایه‌ها (Esc همیشه بالاترین لایه را می‌بندد) */
  var LAYERS = [];
  function pushLayer(l) { LAYERS.push(l); }
  function dropLayer(l) { var i = LAYERS.indexOf(l); if (i > -1) LAYERS.splice(i, 1); }
  function closeTopLayer() { var l = LAYERS[LAYERS.length - 1]; if (!l) return false; l.close(); return true; }

  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function trapTab(root, e) {
    if (e.key !== 'Tab') return;
    var items = Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), function (n) { return n.offsetParent !== null; });
    if (!items.length) { e.preventDefault(); return; }
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function autoFocus(root) {
    var t = root.querySelector('[data-autofocus]') || root.querySelector('input:not([type=checkbox]):not([disabled]),textarea,select') || root.querySelector('.modal-foot .btn,.drawer-foot .btn') || root;
    if (t === root) root.setAttribute('tabindex', '-1');
    try { t.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  /** مودال: {html, size, cls, raw, onClose} → {ov, el, close} */
  function openModal(o) {
    var ov = document.createElement('div');
    ov.className = 'overlay ' + (o.cls || '');
    ov.innerHTML = o.raw ? o.html : '<div class="modal ' + (o.size || '') + '" role="dialog" aria-modal="true"' + (o.label ? ' aria-label="' + esc(o.label) + '"' : '') + '>' + o.html + '</div>';
    var prev = document.activeElement;
    var el = ov.firstElementChild;
    var closed = false;
    var api_ = {
      ov: ov, el: el,
      close: function (silent) {
        if (closed) return; closed = true;
        dropLayer(layer);
        ov.classList.add('out');
        setTimeout(function () { ov.remove(); }, 190);
        if (prev && document.body.contains(prev) && prev.focus) { try { prev.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
        if (!silent && o.onClose) o.onClose();
      },
      shake: function () { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
    };
    var layer = { close: api_.close };
    pushLayer(layer);
    var down = null;
    ov.addEventListener('mousedown', function (e) { down = e.target; });
    ov.addEventListener('mouseup', function (e) { if (down === ov && e.target === ov && !o.sticky) api_.close(); down = null; });
    ov.addEventListener('keydown', function (e) { trapTab(el, e); });
    $('overlayHost').appendChild(ov);
    autoFocus(el);
    return api_;
  }

  /** دراور کناری: {title, sub, icon, body, foot, wide, onClose} */
  function openDrawer(o) {
    var scrim = document.createElement('div'); scrim.className = 'drawer-scrim';
    var d = document.createElement('aside');
    d.className = 'drawer' + (o.wide ? ' wide' : '');
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', o.title || 'پنل');
    d.innerHTML =
      '<div class="drawer-head"><div class="ttl"><h2>' + (o.icon ? ic(o.icon) : '') + '<span class="h-t">' + esc(o.title) + '</span></h2>' + (o.sub ? '<small class="h-s">' + esc(o.sub) + '</small>' : '<small class="h-s"></small>') + '</div>' +
      '<div class="h-x">' + (o.headExtra || '') + '</div><button class="ibtn" data-close aria-label="بستن">' + ic('x') + '</button></div>' +
      '<div class="drawer-body">' + (o.body || '') + '</div>' + (o.foot ? '<div class="drawer-foot">' + o.foot + '</div>' : '');
    var prev = document.activeElement;
    var closed = false;
    var obj = {
      el: d, scrim: scrim,
      body: d.querySelector('.drawer-body'),
      setTitle: function (t, s) { d.querySelector('.h-t').textContent = t; d.querySelector('.h-s').textContent = s || ''; },
      close: function (silent) {
        if (closed) return; closed = true;
        dropLayer(layer);
        d.classList.add('out'); scrim.classList.add('out');
        setTimeout(function () { d.remove(); scrim.remove(); }, 230);
        if (prev && document.body.contains(prev) && prev.focus) { try { prev.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
        if (!silent && o.onClose) o.onClose();
      }
    };
    var layer = { close: obj.close };
    pushLayer(layer);
    scrim.addEventListener('mousedown', function () { obj.close(); });
    d.querySelector('[data-close]').addEventListener('click', function () { obj.close(); });
    d.addEventListener('keydown', function (e) { trapTab(d, e); });
    var host = $('drawerHost');
    host.appendChild(scrim); host.appendChild(d);
    if (!o.noFocus) autoFocus(d);
    return obj;
  }

  /** پاپ‌اور شناور کنار یک دکمه (فیلتر / ستون‌ها). فقط یکی همزمان باز است. */
  var curPop = null;
  function openPopover(anchor, o) {
    if (curPop) curPop.close();
    var el = document.createElement('div');
    el.className = 'pop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', o.label || 'پنل');
    if (o.width) el.style.width = o.width + 'px';
    el.innerHTML = o.html;
    $('popHost').appendChild(el);
    anchor.setAttribute('aria-expanded', 'true');
    function place() {
      var r = anchor.getBoundingClientRect();
      var w = el.offsetWidth, h = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
      var left = r.right - w;                     // هم‌تراز با لبه‌ی راست دکمه (RTL)
      left = clamp(left, 8, Math.max(8, vw - w - 8));
      var top = r.bottom + 8;
      if (top + h > vh - 8) top = Math.max(8, r.top - h - 8);
      el.style.left = left + 'px'; el.style.top = top + 'px';
    }
    place();
    var closed = false;
    var obj = {
      el: el, place: place,
      close: function () {
        if (closed) return; closed = true; curPop = null; dropLayer(layer);
        document.removeEventListener('mousedown', outside, true);
        window.removeEventListener('resize', place);
        anchor.setAttribute('aria-expanded', 'false');
        el.remove();
        if (o.onClose) o.onClose();
      }
    };
    var layer = { close: obj.close };
    function outside(e) { if (!el.contains(e.target) && !anchor.contains(e.target)) obj.close(); }
    document.addEventListener('mousedown', outside, true);
    window.addEventListener('resize', place);
    pushLayer(layer);
    curPop = obj;
    el.addEventListener('keydown', function (e) { trapTab(el, e); });
    var f = el.querySelector('[data-autofocus]') || el.querySelector('input,select,button');
    if (f) f.focus({ preventScroll: true });
    return obj;
  }

  /** نگه‌دار-تا-تأیید برای عملیات مخرب (ماوس/لمس/کیبورد). */
  function bindHold(btn, ms, onDone) {
    var t = null;
    btn.style.setProperty('--hold', ms + 'ms');
    function start() {
      if (btn.disabled || t) return;
      btn.classList.add('holding');
      t = setTimeout(function () { t = null; btn.classList.remove('holding'); onDone(); }, ms);
    }
    function stop() { if (t) { clearTimeout(t); t = null; } btn.classList.remove('holding'); }
    btn.addEventListener('pointerdown', function (e) { if (e.button === 0 || e.pointerType === 'touch') start(); });
    ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(function (ev) { btn.addEventListener(ev, stop); });
    btn.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } });
    btn.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') stop(); });
    btn.addEventListener('click', function (e) { e.preventDefault(); });
  }

  /**
   * دیالوگ تأیید عمومی → Promise<boolean>
   * o: {title, desc, tone: warn|danger|info, icon, body, confirmLabel, confirmKind: primary|danger,
   *     typePhrase, typeLabel, hold: ms, onConfirm: async () => void (اختیاری؛ خطا → مودال باز می‌ماند)}
   */
  function confirmDialog(o) {
    return new Promise(function (resolve) {
      var tone = o.tone || 'warn';
      var kind = o.confirmKind || (tone === 'danger' ? 'danger' : 'primary');
      var needType = !!o.typePhrase;
      var holdMs = o.hold || 0;
      var html =
        '<div class="modal-head"><h2><span class="' + tone + '-ic">' + ic(o.icon || (tone === 'info' ? 'info' : 'warn')) + '</span>' + esc(o.title) + '</h2>' + (o.desc ? '<p>' + o.desc + '</p>' : '') + '</div>' +
        '<div class="modal-body">' + (o.body || '') +
        (needType ? '<div class="typebox"><label for="cdType">' + (o.typeLabel || 'برای تأیید نهایی، این عبارت را دقیقاً تایپ کنید:') + ' <code>' + esc(o.typePhrase) + '</code></label><input id="cdType" data-autofocus autocomplete="off" spellcheck="false" dir="auto"></div>' : '') +
        '</div>' +
        '<div class="modal-foot"><button class="btn" data-no>انصراف</button>' +
        '<button class="btn ' + kind + (kind === 'danger' ? ' solid' : '') + (holdMs ? ' holdbtn' : '') + '" data-yes' + ((needType || holdMs) && needType ? ' disabled' : '') + '>' +
        (holdMs ? '<i class="fill"></i>' : '') + '<span>' + ic(o.confirmIcon || (kind === 'danger' ? 'trash' : 'check')) + (holdMs ? 'نگه دارید: ' : '') + esc(o.confirmLabel || 'تأیید') + '</span></button></div>';
      var done = false;
      var m = openModal({ html: html, size: o.size || '', onClose: function () { if (!done) { done = true; resolve(false); } } });
      var yes = m.el.querySelector('[data-yes]'), no = m.el.querySelector('[data-no]');
      var typed = m.el.querySelector('#cdType');
      no.addEventListener('click', function () { m.close(); });
      function go() {
        if (yes.disabled || done) return;
        if (o.onConfirm) {
          yes.disabled = true; yes.classList.add('spinning');
          Promise.resolve().then(o.onConfirm).then(function () { done = true; m.close(true); resolve(true); },
            function (e) { yes.disabled = false; yes.classList.remove('spinning'); fail(e); m.shake(); });
        } else { done = true; m.close(true); resolve(true); }
      }
      if (typed) {
        typed.addEventListener('input', function () {
          var ok = typed.value.trim() === o.typePhrase;
          yes.disabled = !ok; typed.classList.toggle('match', ok);
        });
        typed.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !holdMs) { e.preventDefault(); go(); } });
      }
      if (holdMs) bindHold(yes, holdMs, go); else yes.addEventListener('click', go);
    });
  }

  /* =========================================================================
   * ۶ — Vault Gate
   * ========================================================================= */
  var HOME_HTML = '';
  function vaultMsg(t) { $('vaultMsg').textContent = t || ''; }

  function showGate(msg) {
    $('appRoot').classList.add('hidden');
    var g = $('vaultGate');
    g.classList.remove('hidden', 'leaving');
    var card = $('vaultCard');
    card.classList.remove('unlocking', 'denied', 'shake');
    vaultMsg(msg || '');
    var last = store.get('dbadmin.lastUnlock', null);
    $('vaultMeta').textContent = last ? 'آخرین ورود موفق (در این مرورگر): ' + faDateTime(new Date(last)) : '';
    setTimeout(function () { var p = $('vaultPassword'); if (p) { p.value = ''; p.focus(); } }, 60);
  }

  function hideGate() {
    $('vaultCard').classList.add('unlocking');
    return sleep(700).then(function () {
      $('appRoot').classList.remove('hidden');
      $('vaultGate').classList.add('leaving');
      setTimeout(function () { $('vaultGate').classList.add('hidden'); }, 480);
    });
  }

  /** قفل‌کردن: توکن و همه‌ی داده‌های درون حافظه/DOM پاک می‌شود. */
  function lockApp(reason) {
    S.vault = '';
    try { sessionStorage.removeItem('dbVaultToken'); } catch (e) { /* ignore */ }
    while (LAYERS.length) { var n = LAYERS.length; LAYERS[n - 1].close(true); if (LAYERS.length === n) LAYERS.pop(); }
    S.cur = null; S.mode = 'home'; S.status = null; S.reveal = false; S.trail = [];
    S.storage.data = null; S.actDrawer = null; S.activity = [];
    $('gridWrap').innerHTML = HOME_HTML;
    $('storageWrap').innerHTML = '';
    $('tableList').innerHTML = '<div class="sk-list" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>';
    var b = $('activityBadge'); if (b) b.classList.add('hidden');
    showGate(reason);
  }

  function submitVault(e) {
    e.preventDefault();
    var pwd = $('vaultPassword').value;
    var card = $('vaultCard');
    if (!pwd) { vaultMsg('رمز عبور را وارد کنید.'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); return; }
    var btn = $('vaultSubmitBtn');
    btn.disabled = true; btn.classList.add('loading');
    vaultMsg(''); card.classList.remove('denied');
    fetch('/api/database/verifyVaultAccess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Hana-CSRF': '1' },
      body: JSON.stringify({ password: pwd })
    }).then(function (r) {
      var ct = r.headers.get('content-type') || '';
      if (ct.indexOf('application/json') === -1) throw new Error(r.status === 429 ? 'تلاش‌های ناموفق زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید.' : 'پاسخ نامعتبر از سرور (کد ' + fa(r.status) + ').');
      return r.json();
    }).then(function (res) {
      btn.disabled = false; btn.classList.remove('loading');
      if (!res.success) {
        vaultMsg(res.message || 'رمز عبور اشتباه است.');
        card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake', 'denied');
        $('vaultPassword').value = ''; $('vaultPassword').focus();
        return;
      }
      S.vault = res.vaultToken;
      try { sessionStorage.setItem('dbVaultToken', res.vaultToken); } catch (e2) { /* ignore */ }
      store.set('dbadmin.lastUnlock', new Date().toISOString());
      $('vaultPassword').value = '';
      return hideGate().then(function () { return enterApp(); });
    }).catch(function (err) {
      btn.disabled = false; btn.classList.remove('loading');
      vaultMsg(errMsg(err));
      card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    });
  }

  /* =========================================================================
   * ۷ — وضعیت اتصال، Sidebar، ناوبری
   * ========================================================================= */
  function enterApp(pre) {
    S.activity = [];
    logAct('ورود به پنل دیتابیس (ولت باز شد)', 'ok', 'lock');
    var p = pre ? Promise.resolve(pre) : call('getStatus', {});
    return p.then(function (res) { applyStatus(res, true); }).catch(fail);
  }

  var lastSig = '';
  function applyStatus(res, force) {
    S.status = res.status;
    var sig = JSON.stringify([res.tables.map(function (t) { return t.name + ':' + t.rowCount; }), res.status && res.status.pendingWrites]);
    S.tables = res.tables;
    S.tmap = {}; S.tables.forEach(function (t) { S.tmap[t.name] = t; });
    buildPkOwners();
    renderConn(res.status);
    if (force || sig !== lastSig) { lastSig = sig; renderSidebar(); if (S.mode === 'table' && S.cur) renderMeta(); }
  }

  /** وضعیت اتصال را بی‌صدا تازه می‌کند (بعد از تغییر داده و به‌صورت دوره‌ای). */
  function refreshStatus() {
    if (!S.vault) return Promise.resolve();
    return api('getStatus', {}).then(function (res) { if (res.success) applyStatus(res); }).catch(function () { /* بی‌صدا */ });
  }

  function renderConn(st) {
    if (!st) return;
    var dot = $('connDot'), chip = $('driverChip'), pend = $('pendChip');
    var bad = (st.driver === 'mysql' && !st.connected) || st.fellBackToJson;
    var warn = !bad && (st.driver === 'json' || st.pendingWrites > 0);
    dot.className = 'dot' + (bad ? ' off' : warn ? ' warn' : '');
    chip.textContent = st.driver === 'mysql' ? (st.connected ? 'MariaDB · متصل' : 'MariaDB · قطع') : 'فایل JSON';
    if (st.pendingWrites > 0) { pend.textContent = fa(st.pendingWrites) + ' در صف'; pend.classList.remove('hidden'); } else pend.classList.add('hidden');
    $('connPill').title = 'وضعیت اتصال — برای جزئیات «فضا و سلامت» را باز کنید';
    renderBanner(st);
  }

  function renderBanner(st) {
    var el = $('dbStatusBanner');
    var w = ic('warn');
    if (st.fellBackToJson || (st.driver === 'mysql' && !st.connected)) {
      el.className = 'status-banner danger';
      el.innerHTML = w + '<span class="msg"><b>اتصال به MariaDB برقرار نیست.</b> سیستم موقتاً روی فایل <b>' + esc(st.effectiveJsonFile || 'JSON') + '</b> کار می‌کند تا مشکل اتصال برطرف شود. ' +
        (st.lastError ? 'آخرین خطا: «' + esc(st.lastError) + '». ' : '') + 'تنظیمات DB_HOST / DB_USER / DB_PASSWORD / DB_NAME را بررسی و سرور را دوباره راه‌اندازی کنید.</span>';
    } else if (st.driver === 'json') {
      el.className = 'status-banner warn';
      el.innerHTML = w + '<span class="msg">این نمونه روی حالت توسعه‌ای <b>فایل JSON</b> کار می‌کند (' + esc(st.effectiveJsonFile || '') + '). برای استقرار نهایی، اتصال به MariaDB (DB_DRIVER=mysql) توصیه می‌شود.</span>';
    } else if (st.pendingWrites > 0) {
      el.className = 'status-banner warn';
      el.innerHTML = w + '<span class="msg">' + fa(st.pendingWrites) + ' نوشتار در صف ذخیره‌سازی روی MariaDB است (چند لحظه‌ی دیگر تمام می‌شود).</span>';
    } else { el.className = 'status-banner hidden'; el.innerHTML = ''; }
  }

  /* ---- جدول‌های مرتبط (FK استنباطی از روی نام ستون‌ها) ---- */
  function buildPkOwners() {
    S.pkOwner = {};
    S.tables.forEach(function (t) {
      var k = String(t.primaryKey || '').toLowerCase();
      if (k.length < 5 || !/id$/.test(k)) return;      // Key / Code / Token / ID کوتاه: ابهام زیاد
      (S.pkOwner[k] = S.pkOwner[k] || []).push(t.name);
    });
  }
  /** کدام جدول، صاحبِ این نام کلید است؟ (وقتی چند جدول همنام‌اند، جدولِ «اصلی» مثل Students برای StudentID) */
  function ownerOfKey(k) {
    var owners = S.pkOwner[k];
    if (!owners) return null;
    if (owners.length === 1) return owners[0];
    var prefix = k.slice(0, -2);
    var c = owners.filter(function (n) { var l = n.toLowerCase(); return l === prefix || l === prefix + 's' || l === prefix + 'es'; });
    return c.length === 1 ? c[0] : null;
  }
  function fkFor(table, col) {
    var meta = S.tmap[table];
    if (!meta || col === meta.primaryKey) return null;
    var lc = col.toLowerCase(), best = null;
    Object.keys(S.pkOwner).forEach(function (k) {
      if (lc.slice(-k.length) !== k) return;
      var owner = ownerOfKey(k);
      if (!owner || owner === table) return;
      if (!best || k.length > best.k.length) best = { k: k, table: owner };
    });
    return best ? { table: best.table, pk: S.tmap[best.table].primaryKey } : null;
  }

  /* ---- Sidebar ---- */
  function norm(s) { return toEn(String(s || '')).trim().toLowerCase(); }
  function hl(text, q) {
    if (!q) return esc(text);
    var i = String(text).toLowerCase().indexOf(q);
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
  }

  function renderSidebar() {
    var q = norm($('tableFilterInput').value);
    var host = $('tableList');
    var list = S.tables.filter(function (t) { return !q || t.name.toLowerCase().indexOf(q) > -1 || tlabel(t.name).toLowerCase().indexOf(q) > -1; });

    // آمار کوچک بالای فهرست
    var totalRows = S.tables.reduce(function (s, t) { return s + (t.rowCount || 0); }, 0);
    $('sbStats').innerHTML = '<div><b>' + nf(S.tables.length) + '</b><span>جدول</span></div><div><b>' + nf(totalRows) + '</b><span>ردیف</span></div>';

    if (!list.length) { host.innerHTML = '<div class="tl-empty">' + (S.tables.length ? 'جدولی با این نام یافت نشد' : 'جدولی وجود ندارد') + '</div>'; return; }

    var html = '';
    GROUPS.forEach(function (g) {
      var items = list.filter(function (t) { return groupOf(t.name) === g; });
      if (!items.length) return;
      var closed = !q && S.groupsClosed[g.id];
      html += '<button class="tl-group-head" data-group="' + g.id + '" aria-expanded="' + (!closed) + '" style="--g:' + g.color + '" title="' + esc(g.label) + '">' +
        ic('chevl', 12, 'chev') + '<i class="gdot"></i><span>' + esc(g.label) + '</span><i class="gcnt">' + fa(items.length) + '</i></button>' +
        '<div class="tl-group-body' + (closed ? ' closed' : '') + '"><div>' +
        items.map(function (t) {
          var active = S.cur && S.cur.name === t.name && S.mode === 'table';
          return '<button class="tl-item' + (active ? ' active' : '') + (t.rowCount ? '' : ' empty') + '" data-table="' + esc(t.name) + '" style="--g:' + g.color + '" title="' + esc(tlabel(t.name)) + ' · ' + esc(t.name) + '"' + (active ? ' aria-current="page"' : '') + '>' +
            '<span class="tl-ic">' + ic(tableIcon(t.name)) + '</span>' +
            '<span class="nm"><b>' + hl(tlabel(t.name), q) + '</b><small>' + hl(t.name, q) + '</small></span>' +
            '<span class="cnt">' + nf(t.rowCount) + '</span></button>';
        }).join('') + '</div></div>';
    });
    host.innerHTML = html;
  }

  function wireSidebar() {
    var host = $('tableList');
    host.addEventListener('click', function (e) {
      var gh = e.target.closest('.tl-group-head');
      if (gh) {
        var id = gh.getAttribute('data-group');
        S.groupsClosed[id] = !S.groupsClosed[id];
        store.set('dbadmin.groupsClosed', S.groupsClosed);
        renderSidebar();
        return;
      }
      var it = e.target.closest('[data-table]');
      if (it) { selectTable(it.getAttribute('data-table')); closeMobileSidebar(); }
    });
    host.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var items = Array.prototype.slice.call(host.querySelectorAll('.tl-item,.tl-group-head'));
      var i = items.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var n = items[clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, items.length - 1)];
      if (n) n.focus();
    });
    var f = $('tableFilterInput');
    f.addEventListener('input', debounce(renderSidebar, 80));
    f.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { var first = host.querySelector('[data-table]'); if (first) { selectTable(first.getAttribute('data-table')); closeMobileSidebar(); } }
      else if (e.key === 'ArrowDown') { var fi = host.querySelector('.tl-item'); if (fi) { e.preventDefault(); fi.focus(); } }
      else if (e.key === 'Escape' && f.value) { f.value = ''; renderSidebar(); e.stopPropagation(); }
    });
    // در حالت جمع‌شده، کلیک روی جستجو، سایدبار را باز می‌کند
    f.addEventListener('focus', function () { if ($('shell').classList.contains('collapsed') && window.innerWidth > 860) toggleSidebar(true); });
    $('sidebarToggle').addEventListener('click', function () { toggleSidebar(); });
    $('dbSidebarScrim').addEventListener('click', closeMobileSidebar);
  }

  function isMobile() { return window.innerWidth <= 860; }
  function toggleSidebar(forceOpen) {
    var sb = $('dbSidebar'), shell = $('shell');
    if (isMobile()) {
      var open = forceOpen === true ? true : !sb.classList.contains('open');
      sb.classList.toggle('open', open); $('dbSidebarScrim').classList.toggle('show', open);
      $('sidebarToggle').setAttribute('aria-expanded', String(open));
    } else {
      var collapsed = forceOpen === true ? false : !shell.classList.contains('collapsed');
      shell.classList.toggle('collapsed', collapsed);
      S.sbCollapsed = collapsed; store.set('dbadmin.sbCollapsed', collapsed);
      $('sidebarToggle').setAttribute('aria-expanded', String(!collapsed));
    }
  }
  function closeMobileSidebar() {
    $('dbSidebar').classList.remove('open'); $('dbSidebarScrim').classList.remove('show');
    if (isMobile()) $('sidebarToggle').setAttribute('aria-expanded', 'false');
  }

  /* ---- حالت‌های صفحه + Breadcrumb ---- */
  function setMode(mode) {
    S.mode = mode;
    var t = mode === 'table';
    ['tableMetaBar', 'dbToolbar', 'footBar'].forEach(function (id) { $(id).classList.toggle('hidden', !t); });
    if (!t) { $('filterChips').classList.add('hidden'); $('bulkBar').classList.add('hidden'); }
    $('gridWrap').classList.toggle('hidden', mode === 'storage');
    $('storageWrap').classList.toggle('hidden', mode !== 'storage');
  }

  function renderCrumb() {
    var h = '<button class="crumb-item" data-crumb="home">' + ic('database', 14) + 'پایگاه داده</button>';
    var sep = ic('chevl', 14, 'crumb-sep');
    S.trail.forEach(function (t, i) { h += sep + '<button class="crumb-item" data-crumb="' + i + '">' + esc(tlabel(t.name)) + '</button>'; });
    if (S.mode === 'storage') h += sep + '<span class="crumb-item cur" aria-current="page">فضا و سلامت</span>';
    else if (S.cur) {
      var via = S.cur.via ? '<span class="mono">' + esc(S.cur.via) + '</span>' : '';
      h += sep + '<span class="crumb-item cur" aria-current="page">' + esc(tlabel(S.cur.name)) + via + '</span>';
    }
    $('crumb').innerHTML = h;
  }

  function selectHome() {
    S.cur = null; S.trail = [];
    setMode('home');
    $('gridWrap').innerHTML = HOME_HTML;
    renderCrumb(); renderSidebar();
  }

  /**
   * باز کردن یک جدول.
   * o: {search, filters:[{col,op,v,v2}], focusKey, keepTrail, via}
   */
  function selectTable(name, o) {
    o = o || {};
    var meta = S.tmap[name];
    if (!meta) { toast('جدول «' + name + '» پیدا نشد.', 'err'); return; }
    if (!o.keepTrail) S.trail = [];
    if (S.cur && S.cur.abort) S.cur.abort.abort();
    S.reveal = false;
    S.cur = {
      name: name, pk: meta.primaryKey, columns: meta.columns.slice(),
      rows: [], view: [], total: 0, loaded: 0, search: o.search || '',
      filters: (o.filters || []).map(function (f) { return { id: uid(), col: f.col, op: f.op, v: f.v, v2: f.v2 }; }),
      sorts: [], types: {}, fk: {}, order: [], hidden: {}, widths: {}, autoW: {}, vis: [],
      sel: new Set(), selAll: false, focus: -1, anchor: -1, editKey: null, seq: 0,
      loading: true, err: null, abort: null, busyMore: false, via: o.via || null,
      readonly: !!SERVER_MASKED[meta.primaryKey]
    };
    setMode('table');
    $('rowSearchInput').value = S.cur.search;
    renderCrumb(); renderSidebar(); renderMeta(); renderToolbarState(); renderFilterChips(); renderBulk(); renderFoot();
    loadRows({ focusKey: o.focusKey });
  }

  function trailPush() {
    if (!S.cur) return;
    S.trail.push({ name: S.cur.name, search: S.cur.search, filters: S.cur.filters.map(function (f) { return { col: f.col, op: f.op, v: f.v, v2: f.v2 }; }), via: S.cur.via });
  }
  /** ناوبری رابطه‌ای: رفتن به ردیف مرتبط در جدول دیگر. */
  function gotoRelation(table, col, value, label) {
    if (!S.tmap[table]) return;
    trailPush();
    selectTable(table, { keepTrail: true, filters: [{ col: col, op: 'eq', v: String(value) }], focusKey: col === S.tmap[table].primaryKey ? String(value) : null, via: label || (col + ' = ' + value) });
  }
  function gotoTrail(i) {
    var t = S.trail[i]; if (!t) return;
    S.trail = S.trail.slice(0, i);
    selectTable(t.name, { keepTrail: true, search: t.search, filters: t.filters, via: t.via });
  }

  /* =========================================================================
   * ۸ — بارگذاری، نوع‌یابی و استخراج نما (فیلتر + مرتب‌سازی)
   * ========================================================================= */
  function cellText(v) { return v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); }
  function isEmpty(v) { return v == null || v === ''; }
  function parseNum(v) {
    if (typeof v === 'number') return v;
    if (typeof v === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return parseFloat(v);
    return NaN;
  }
  var SECRET_RE = /^(PasswordHash|Salt|Token|CardPan|CardNumber|Sheba|Authority|Endpoint|P256dh|Auth|Secret\w*|ApiKey\w*)$/i;
  var NO_NUM_RE = /(Phone|NationalID|PostalCode|BirthCertNo|BirthCertSerial|Serial|Code|Sheba|CardNumber|CardPan|Zip|Mobile)/i;
  var DATE_RE = /^\d{4}[-\/]\d{1,2}[-\/]\d{1,2}([T ]\d{1,2}:\d{2}.*)?$/;

  function inferType(c, col, sample) {
    if (SECRET_RE.test(col)) return 'secret';
    if (c.fk[col]) return 'relation';
    var vals = [];
    for (var i = 0; i < sample.length && vals.length < 200; i++) { var v = sample[i][col]; if (!isEmpty(v)) vals.push(v); }
    var byName = /(Date|At|Time|Until)(J)?$/.test(col) ? 'date' : /^(Is|Has|Can)[A-Z]/.test(col) || /^(Pinned|Active|Enabled|Read|Seen|MustChangePassword)$/.test(col) ? 'boolean' : 'string';
    if (!vals.length) return byName;
    if (vals.every(function (v) { return typeof v === 'boolean' || v === 'true' || v === 'false'; })) return 'boolean';
    if (vals.every(function (v) { return typeof v === 'object'; })) return 'json';
    if (vals.every(function (v) { return typeof v === 'string' && /^\s*[\[{]/.test(v) && (function () { try { JSON.parse(v); return true; } catch (e) { return false; } })(); })) return 'json';
    if (vals.every(function (v) { return typeof v === 'string' && DATE_RE.test(toEn(v)); })) return 'date';
    if (!NO_NUM_RE.test(col) && vals.every(function (v) {
      if (typeof v === 'number') return true;
      return typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) && v.length <= 15 && !/^-?0\d/.test(v);
    })) return 'number';
    return byName === 'date' && vals.some(function (v) { return DATE_RE.test(toEn(String(v))); }) ? 'date' : 'string';
  }

  var TYPE_BADGE = { string: 'str', number: 'num', boolean: 'bool', date: 'date', json: 'json', relation: 'fk', secret: 'secret' };

  function autoWidth(c, col, sample) {
    var t = c.types[col], max = 0;
    for (var i = 0; i < sample.length && i < 120; i++) { var l = cellText(sample[i][col]).length; if (l > max) max = l; }
    var head = col.length * 7.2 + 58, w;
    if (col === c.pk) w = clamp(max * 7.6 + 30, 150, 270);
    else if (t === 'number') w = clamp(max * 8 + 28, 96, 170);
    else if (t === 'boolean') w = 104;
    else if (t === 'date') w = 156;
    else if (t === 'relation') w = clamp(max * 7.6 + 54, 170, 270);
    else if (t === 'secret') w = 140;
    else if (t === 'json') w = 230;
    else w = clamp(max * 7 + 28, 120, 330);
    return Math.round(Math.max(w, head));
  }

  function analyze(c) {
    var sample = c.rows.slice(0, 300);
    c.fk = {};
    c.columns.forEach(function (col) { var f = fkFor(c.name, col); if (f) c.fk[col] = f; });
    c.types = {};
    c.columns.forEach(function (col) { c.types[col] = inferType(c, col, sample); });
    var pref = PREFS[c.name] || {};
    var known = {}; c.columns.forEach(function (x) { known[x] = 1; });
    var order = (pref.order || []).filter(function (x) { return known[x] && x !== c.pk; });
    c.columns.forEach(function (x) { if (x !== c.pk && order.indexOf(x) === -1) order.push(x); });
    c.order = order;
    c.hidden = {}; (pref.hidden || []).forEach(function (x) { if (known[x] && x !== c.pk) c.hidden[x] = true; });
    c.widths = {}; Object.keys(pref.widths || {}).forEach(function (k) { if (known[k]) c.widths[k] = pref.widths[k]; });
    c.autoW = {}; c.columns.forEach(function (x) { c.autoW[x] = autoWidth(c, x, sample); });
  }
  function savePref(c) {
    PREFS[c.name] = { order: c.order, hidden: Object.keys(c.hidden), widths: c.widths };
    savePrefs();
  }
  function visibleCols(c) { return [c.pk].concat(c.order.filter(function (x) { return !c.hidden[x]; })); }
  function colW(c, col) { return c.widths[col] || c.autoW[col] || 140; }
  function rowKey(c, row) { return String(row[c.pk]); }

  /** آیا مقدار این سلول باید پنهان باشد؟ (مقدار سرور-مخفی هرگز در دسترس نیست) */
  function isMasked(c, row, col) {
    if (SERVER_MASKED[col] || row[col] === MASK_STR) return true;
    if (c.types[col] === 'secret') return !S.reveal;
    if (c.name === 'Settings' && col === 'Value' && /(secret|token|pass(word)?|api[_-]?key|merchant|private)/i.test(String(row.Key || ''))) return !S.reveal;
    return false;
  }
  function canReveal(c, col) { return !SERVER_MASKED[col]; }

  /**
   * بارگذاری ردیف‌ها (با لغو درخواست‌های کهنه). append=true → ادامه‌ی ردیف‌ها.
   * جستجو سمت سرور (full-text) است؛ فیلتر پیشرفته و مرتب‌سازی چندستونه روی ردیف‌های بارگذاری‌شده.
   */
  function loadRows(o) {
    o = o || {};
    var c = S.cur; if (!c) return Promise.resolve();
    var seq = ++c.seq;
    if (!o.append && c.abort) c.abort.abort();
    var ac = new AbortController(); if (!o.append) c.abort = ac;
    if (!o.append) { c.loading = true; c.err = null; c.sel.clear(); c.selAll = false; c.focus = -1; c.editKey = null; renderBulk(); renderGrid(); }
    var sbox = document.querySelector('.search-box'); if (sbox && c.search) sbox.classList.add('busy');
    return call('getTableRows', { table: c.name, limit: CHUNK, offset: o.append ? c.rows.length : 0, search: c.search }, { signal: ac.signal })
      .then(function (res) {
        if (S.cur !== c || seq !== c.seq) return;
        if (sbox) sbox.classList.remove('busy');
        c.total = res.total;
        c.rows = o.append ? c.rows.concat(res.rows) : res.rows;
        c.loaded = c.rows.length;
        if (!o.append) { c.pk = res.primaryKey || c.pk; c.columns = res.columns || c.columns; analyze(c); c.loading = false; }
        applyView();
        renderMeta(); renderFoot(); renderToolbarState(); renderFilterChips();
        if (o.append) updateBody(false); else { renderGrid(); }
        if (o.focusKey) revealRow(o.focusKey);
      })
      .catch(function (e) {
        if (sbox) sbox.classList.remove('busy');
        if (e.name === 'AbortError' || S.cur !== c || seq !== c.seq) return;
        c.loading = false; c.err = errMsg(e);
        renderGrid(); if (!e.handled) toast(errMsg(e), 'err');
      });
  }

  /** ادامه‌ی بارگذاری (یک بخش بعدی یا تا سقف). */
  function loadMore(all) {
    var c = S.cur; if (!c || c.busyMore || c.loaded >= c.total) return Promise.resolve();
    c.busyMore = true; renderFoot();
    var target = all ? Math.min(c.total, MAX_ALL) : Math.min(c.total, c.loaded + CHUNK);
    function step() {
      if (S.cur !== c || c.loaded >= target) return Promise.resolve();
      var before = c.loaded;
      return loadRows({ append: true }).then(function () { if (c.loaded === before) return; return step(); });
    }
    return step().then(function () { c.busyMore = false; renderFoot(); if (all && c.total > MAX_ALL) toast('سقف بارگذاری ' + nf(MAX_ALL) + ' ردیف است؛ برای باقی از جستجو استفاده کنید.', 'warn'); });
  }

  /* ---- موتور فیلتر ---- */
  var OPS = {
    eq: '=', neq: '≠', contains: 'شامل', ncontains: 'شامل نباشد', starts: 'شروع با', ends: 'پایان با',
    gt: '>', gte: '≥', lt: '<', lte: '≤', between: 'بین', empty: 'خالی است', nempty: 'خالی نیست'
  };
  var OPS_BY_TYPE = {
    string: ['contains', 'eq', 'neq', 'ncontains', 'starts', 'ends', 'empty', 'nempty'],
    number: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between', 'empty', 'nempty'],
    date: ['between', 'eq', 'gt', 'gte', 'lt', 'lte', 'neq', 'empty', 'nempty'],
    boolean: ['eq', 'neq', 'empty', 'nempty'],
    relation: ['eq', 'neq', 'contains', 'starts', 'empty', 'nempty'],
    json: ['contains', 'ncontains', 'empty', 'nempty'],
    secret: ['empty', 'nempty']
  };
  function opNeedsValue(op) { return op !== 'empty' && op !== 'nempty'; }
  function normDate(s) { return toEn(cellText(s)).replace(/\//g, '-').toLowerCase(); }
  function cmpVals(a, b) {
    var na = parseNum(a), nb = parseNum(toEn(b));
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    var sa = normDate(a), sb = normDate(b);
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  }
  function makePred(f) {
    var op = f.op, col = f.col;
    var X = String(f.v == null ? '' : f.v).trim(), X2 = String(f.v2 == null ? '' : f.v2).trim();
    if (opNeedsValue(op) && X === '' && op !== 'eq' && op !== 'neq') return null;
    if (op === 'between' && X2 === '') return null;
    var xs = [X.toLowerCase()]; var xe = toEn(X).toLowerCase(); if (xe !== xs[0]) xs.push(xe);
    function t(v) { return cellText(v).toLowerCase(); }
    switch (op) {
      case 'eq': return function (r) { return xs.indexOf(t(r[col])) > -1; };
      case 'neq': return function (r) { return xs.indexOf(t(r[col])) === -1; };
      case 'contains': return function (r) { var s = t(r[col]); return xs.some(function (x) { return s.indexOf(x) > -1; }); };
      case 'ncontains': return function (r) { var s = t(r[col]); return !xs.some(function (x) { return s.indexOf(x) > -1; }); };
      case 'starts': return function (r) { var s = t(r[col]); return xs.some(function (x) { return s.indexOf(x) === 0; }); };
      case 'ends': return function (r) { var s = t(r[col]); return xs.some(function (x) { return x && s.slice(-x.length) === x; }); };
      case 'empty': return function (r) { return isEmpty(r[col]); };
      case 'nempty': return function (r) { return !isEmpty(r[col]); };
      case 'gt': return function (r) { return !isEmpty(r[col]) && cmpVals(r[col], X) > 0; };
      case 'gte': return function (r) { return !isEmpty(r[col]) && cmpVals(r[col], X) >= 0; };
      case 'lt': return function (r) { return !isEmpty(r[col]) && cmpVals(r[col], X) < 0; };
      case 'lte': return function (r) { return !isEmpty(r[col]) && cmpVals(r[col], X) <= 0; };
      case 'between': return function (r) { return !isEmpty(r[col]) && cmpVals(r[col], X) >= 0 && cmpVals(r[col], X2) <= 0; };
    }
    return null;
  }
  var collator = null;
  function makeCmp(c) {
    collator = collator || new Intl.Collator('fa', { numeric: true, sensitivity: 'base' });
    return function (a, b) {
      for (var i = 0; i < c.sorts.length; i++) {
        var s = c.sorts[i], va = a[s.col], vb = b[s.col], ea = isEmpty(va), eb = isEmpty(vb);
        if (ea && eb) continue;
        if (ea) return 1; if (eb) return -1;            // خالی‌ها همیشه آخر
        var na = parseNum(va), nb = parseNum(vb);
        var r = (!isNaN(na) && !isNaN(nb)) ? na - nb : collator.compare(cellText(va), cellText(vb));
        if (r) return s.dir === 'desc' ? -r : r;
      }
      return 0;
    };
  }
  function applyView() {
    var c = S.cur; if (!c) return;
    var rows = c.rows;
    var preds = c.filters.map(makePred).filter(Boolean);
    if (preds.length) rows = rows.filter(function (r) { return preds.every(function (p) { return p(r); }); });
    if (c.sorts.length) rows = rows.slice().sort(makeCmp(c));
    c.view = rows;
  }
  function viewIndexOf(key) {
    var c = S.cur; if (!c) return -1;
    for (var i = 0; i < c.view.length; i++) if (rowKey(c, c.view[i]) === String(key)) return i;
    return -1;
  }

  /* =========================================================================
   * ۹ — گرید مجازی
   *  فقط ردیف‌های دیدنی (± OVERSCAN) در DOM ساخته می‌شوند؛ هر ردیف با translateY
   *  جایگذاری می‌شود. ستون‌های «انتخاب / عملیات / کلید اصلی» سنجاق‌شده‌اند.
   * ========================================================================= */
  function rowH() { return document.body.classList.contains('compact') ? 32 : 44; }

  function skeletonHtml() {
    var rows = '';
    for (var i = 0; i < 16; i++) rows += '<div class="sk-row"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>';
    return '<div class="sk-grid" aria-busy="true" aria-label="در حال بارگذاری"><div class="sk-head"></div>' + rows + '</div>';
  }
  function stateHtml(icon, title, text, btns, tone) {
    return '<div class="empty-state"><div class="es-art"' + (tone === 'bad' ? ' style="color:var(--danger);box-shadow:inset 0 0 0 1px rgba(239,68,68,.4)"' : '') + '>' + ic(icon, 60) + '</div><h2>' + esc(title) + '</h2><p>' + text + '</p>' + (btns || '') + '</div>';
  }

  function renderGrid(o) {
    o = o || {};
    var wrap = $('gridWrap'), c = S.cur;
    var st = o.keepScroll ? { t: wrap.scrollTop, l: wrap.scrollLeft } : null;
    if (!c) { wrap.innerHTML = HOME_HTML; return; }
    if (c.loading) { wrap.innerHTML = skeletonHtml(); return; }
    if (c.err) { wrap.innerHTML = stateHtml('warn', 'بارگذاری ناموفق بود', esc(c.err), '<button class="btn" data-act="retry">' + ic('refresh') + 'تلاش دوباره</button>', 'bad'); return; }
    if (!c.rows.length) {
      wrap.innerHTML = c.search
        ? stateHtml('search', 'نتیجه‌ای پیدا نشد', 'برای «' + esc(c.search) + '» ردیفی در جدول «' + esc(tlabel(c.name)) + '» نیست.', '<button class="btn" data-act="clear-search">پاک‌کردن جستجو</button>')
        : stateHtml('table', 'این جدول خالی است', 'هنوز هیچ ردیفی در «' + esc(tlabel(c.name)) + '» ثبت نشده است.', c.readonly ? '' : '<button class="btn primary" data-act="add">' + ic('plus') + 'افزودن اولین ردیف</button>');
      return;
    }
    if (!c.view.length) {
      wrap.innerHTML = stateHtml('filter', 'هیچ ردیفی با این فیلترها نمی‌خواند', 'از ' + nf(c.loaded) + ' ردیف بارگذاری‌شده، موردی مطابق نبود.' + (c.loaded < c.total ? ' (فیلتر فقط روی ردیف‌های بارگذاری‌شده اعمال می‌شود.)' : ''), '<button class="btn" data-act="clear-filters">' + ic('x') + 'حذف همه‌ی فیلترها</button>');
      return;
    }
    wrap.innerHTML = '<div class="vg" id="vg" role="grid" aria-rowcount="' + (c.view.length + 1) + '" aria-colcount="' + (c.columns.length + 2) + '"><div class="vg-head" id="vgHead" role="row"></div><div class="vg-body" id="vgBody"></div></div>';
    c.win = null;
    layoutCols(); renderHead(); updateBody(!st);
    if (st) { wrap.scrollTop = st.t; wrap.scrollLeft = st.l; renderWindow(true); }
  }

  function layoutCols() {
    var c = S.cur, vg = $('vg'); if (!c || !vg) return;
    c.vis = visibleCols(c);
    var ws = [W_CHECK, W_ACT].concat(c.vis.map(function (col) { return colW(c, col); }));
    vg.style.setProperty('--cols', ws.map(function (w) { return w + 'px'; }).join(' '));
    vg.style.setProperty('--vg-w', ws.reduce(function (a, b) { return a + b; }, 0) + 'px');
  }

  function renderHead() {
    var c = S.cur, el = $('vgHead'); if (!c || !el) return;
    var h = '<div class="vh pin pin-check" role="columnheader" style="align-items:center;cursor:default"><input type="checkbox" class="cb" id="selAll" aria-label="انتخاب همه‌ی ردیف‌های نمایش‌داده‌شده"' + (c.readonly ? ' disabled' : '') + '></div>' +
      '<div class="vh pin pin-act" role="columnheader" style="cursor:default"><span class="nm" style="font-family:var(--sans)">عملیات</span></div>';
    c.vis.forEach(function (col) {
      var t = c.types[col], isPk = col === c.pk;
      var si = -1; c.sorts.forEach(function (s, i) { if (s.col === col) si = i; });
      var s = si > -1 ? c.sorts[si] : null;
      h += '<div class="vh' + (isPk ? ' pin pin-pk pk pin-last' : '') + '" role="columnheader" data-col="' + esc(col) + '"' + (isPk ? '' : ' draggable="true"') +
        ' aria-sort="' + (s ? (s.dir === 'asc' ? 'ascending' : 'descending') : 'none') + '" title="' + esc(col) + ' — کلیک: مرتب‌سازی · Shift+کلیک: چندستونه · دابل‌کلیک روی لبه: اندازه‌ی خودکار">' +
        '<span class="vh-main">' + (isPk ? ic('key', 12, 'ic key') : '') + '<span class="nm">' + esc(col) + '</span>' +
        (s ? '<span class="sort">' + ic(s.dir === 'asc' ? 'up' : 'down') + (c.sorts.length > 1 ? fa(si + 1) : '') + '</span>' : '') + '</span>' +
        '<span class="vh-sub"><i class="tbadge" data-t="' + t + '">' + TYPE_BADGE[t] + '</i>' + (isPk ? '<i class="tbadge" data-t="relation">PK</i>' : '') +
        (c.fk[col] ? '<span class="ic link" title="کلید خارجی ← ' + esc(c.fk[col].table) + '">' + ic('link', 12) + '</span>' : '') + '</span>' +
        '<i class="rsz" data-rsz></i></div>';
    });
    el.innerHTML = h;
    syncSelectAllCb();
  }

  /* ---- سلول‌ها ---- */
  var STATUS_OK = /^(active|paid|published|approved|signed|present|success|done|completed|open|true|فعال|پرداخت‌شده)$/i;
  var STATUS_WARN = /^(pending|draft|partial|waiting|review|unpaid|sent|late|در انتظار)$/i;
  var STATUS_BAD = /^(inactive|cancel+ed|failed|rejected|absent|expired|locked|overdue|blocked|deleted|refunded|archived|غیرفعال)$/i;

  function editable(c, r, col) {
    if (c.readonly || col === c.pk || SERVER_MASKED[col] || c.types[col] === 'secret') return false;
    var v = r[col];
    if (v !== null && typeof v === 'object') return false;
    if (/\n/.test(cellText(v))) return false;
    if (isMasked(c, r, col)) return false;
    return true;
  }
  function isBoolish(c, r, col) { var v = r[col]; return c.types[col] === 'boolean' && (typeof v === 'boolean' || v === 'true' || v === 'false' || isEmpty(v)); }

  function editInput(c, r, col) {
    var v = r[col];
    if (isBoolish(c, r, col)) {
      var cur = v === true || v === 'true' ? 'true' : v === false || v === 'false' ? 'false' : '';
      return '<select class="cell-select" data-f="' + esc(col) + '"><option value=""' + (cur === '' ? ' selected' : '') + '>—</option><option value="true"' + (cur === 'true' ? ' selected' : '') + '>true</option><option value="false"' + (cur === 'false' ? ' selected' : '') + '>false</option></select>';
    }
    return '<input class="cell-input" data-f="' + esc(col) + '" value="' + esc(cellText(v)) + '" spellcheck="false" aria-label="' + esc(col) + '">';
  }

  function cellHtml(c, r, col, editing) {
    var v = r[col], t = c.types[col], isPk = col === c.pk;
    var cls = 'vc' + (isPk ? ' pin pin-pk pk pin-last' : '');
    if (editing && !isPk) {
      if (editable(c, r, col)) return '<div class="' + cls + '" role="gridcell">' + editInput(c, r, col) + '</div>';
      cls += ' readonly-c';
    }
    var inner, title = '';
    var q = c.hq;
    if (isMasked(c, r, col)) inner = '<span class="maskv">' + ic('lock', 12) + MASK_STR + '</span>';
    else if (v == null) { inner = '<span class="nullv">NULL</span>'; cls += ' null-c'; }
    else if (v === '') { inner = '<span class="nullv">خالی</span>'; cls += ' null-c'; }
    else {
      var text = cellText(v);
      if (isPk) inner = hl(text, q);
      else if (t === 'relation') { cls += ' mono-cell'; inner = '<button class="fk-link" data-fk="' + esc(col) + '" data-v="' + esc(text) + '" title="رفتن به ' + esc(c.fk[col].table) + '">' + ic('link', 11) + '<span>' + esc(text) + '</span></button>'; }
      else if (t === 'boolean' && (typeof v === 'boolean' || v === 'true' || v === 'false')) { var on = v === true || v === 'true'; inner = '<span class="pill ' + (on ? 'ok' : '') + '">' + (on ? 'true' : 'false') + '</span>'; }
      else if (t === 'json' || typeof v === 'object') { inner = '<span class="jsonv">' + esc(text.length > 70 ? text.slice(0, 70) + '…' : text) + '</span>'; title = text.slice(0, 600); }
      else if (/^(Status|State)$/i.test(col) && t === 'string') { inner = '<span class="statusv ' + (STATUS_OK.test(text) ? 'ok' : STATUS_WARN.test(text) ? 'warn' : STATUS_BAD.test(text) ? 'bad' : 'mute') + '">' + hl(text, q) + '</span>'; }
      else {
        if (t === 'number') cls += ' t-num'; else if (t === 'date') cls += ' t-date';
        inner = hl(text, q);
        if (text.length > 24) title = text.slice(0, 400);
      }
    }
    return '<div class="' + cls + '" role="gridcell"' + (title ? ' title="' + esc(title) + '"' : '') + '>' + inner + '</div>';
  }

  function actionsHtml(c, editing) {
    if (editing) return '<button class="ibtn save" data-act="save" title="ذخیره (Enter)" aria-label="ذخیره">' + ic('save') + '</button><button class="ibtn" data-act="cancel" title="انصراف (Esc)" aria-label="انصراف">' + ic('x') + '</button>';
    var h = '<button class="ibtn ql" data-act="ql" title="نمای کامل (Enter)" aria-label="نمای کامل">' + ic('eye') + '</button>';
    if (!c.readonly) h += '<button class="ibtn edit" data-act="edit" title="ویرایش درجا (e)" aria-label="ویرایش">' + ic('edit') + '</button>' +
      '<button class="ibtn dup" data-act="dup" title="تکثیر ردیف" aria-label="تکثیر">' + ic('copy') + '</button>' +
      '<button class="ibtn del" data-act="del" title="حذف (Del)" aria-label="حذف">' + ic('trash') + '</button>';
    return h;
  }

  function rowHtml(c, i) {
    var r = c.view[i], k = rowKey(c, r), sel = c.sel.has(k), editing = c.editKey === k;
    var h = '<div class="vr' + (sel ? ' sel' : '') + (c.focus === i ? ' focus' : '') + (editing ? ' editing' : '') + '" role="row" data-i="' + i + '" data-k="' + esc(k) + '" aria-selected="' + sel + '" style="transform:translateY(' + (i * rowH()) + 'px)">' +
      '<div class="vc pin pin-check c-check" role="gridcell"><input type="checkbox" class="cb" data-sel' + (sel ? ' checked' : '') + (c.readonly ? ' disabled' : '') + ' aria-label="انتخاب ردیف"></div>' +
      '<div class="vc pin pin-act c-act" role="gridcell">' + actionsHtml(c, editing) + '</div>';
    for (var j = 0; j < c.vis.length; j++) h += cellHtml(c, r, c.vis[j], editing);
    return h + '</div>';
  }

  /** ارتفاع بدنه و پنجره‌ی ردیف‌ها را به‌روز می‌کند. */
  function updateBody(resetScroll) {
    var c = S.cur, body = $('vgBody'); if (!c || !body) return;
    c.hq = String(c.search || '').trim().toLowerCase();
    body.style.setProperty('--body-h', (c.view.length * rowH()) + 'px');
    if (resetScroll) $('gridWrap').scrollTop = 0;
    c.win = null; renderWindow(true);
  }

  function captureEdit() {
    var el = document.querySelector('#vgBody .vr.editing'); if (!el) return null;
    var vals = {}; el.querySelectorAll('[data-f]').forEach(function (i) { vals[i.getAttribute('data-f')] = i.value; });
    var a = document.activeElement;
    return { k: el.getAttribute('data-k'), vals: vals, fc: a && a.getAttribute && a.getAttribute('data-f'), ss: a && a.selectionStart, se: a && a.selectionEnd };
  }
  function restoreEdit(s) {
    if (!s) return;
    var el = document.querySelector('#vgBody .vr.editing[data-k="' + CSS.escape(s.k) + '"]'); if (!el) return;
    Object.keys(s.vals).forEach(function (col) {
      var inp = el.querySelector('[data-f="' + CSS.escape(col) + '"]');
      if (inp) { inp.value = s.vals[col]; if (S.cur && inp.value !== cellText(S.cur.view[+el.getAttribute('data-i')][col])) inp.classList.add('changed'); }
    });
    if (s.fc) { var f = el.querySelector('[data-f="' + CSS.escape(s.fc) + '"]'); if (f) { f.focus({ preventScroll: true }); try { f.setSelectionRange(s.ss, s.se); } catch (e) { /* select */ } } }
  }

  function renderWindow(force) {
    var c = S.cur, wrap = $('gridWrap'), body = $('vgBody'); if (!c || !body) return;
    var h = rowH(), top = wrap.scrollTop, vh = wrap.clientHeight, n = c.view.length;
    var vFirst = Math.floor(top / h), vLast = Math.ceil((top + vh) / h);
    var w = c.win;
    if (!force && w) {
      var okTop = w.first === 0 || vFirst >= w.first + 3, okBot = w.last >= n || vLast <= w.last - 3;
      if (okTop && okBot) return;
    }
    var first = Math.max(0, vFirst - OVERSCAN), last = Math.min(n, vLast + OVERSCAN);
    c.win = { first: first, last: last };
    var eb = captureEdit();
    var html = '';
    for (var i = first; i < last; i++) html += rowHtml(c, i);
    body.innerHTML = html;
    restoreEdit(eb);
    syncSelectAllCb();
  }

  function refreshRowEl(i) {
    var c = S.cur, body = $('vgBody'); if (!c || !body || i < 0 || i >= c.view.length) return;
    var el = body.querySelector('[data-i="' + i + '"]'); if (!el) return;
    var tmp = document.createElement('div'); tmp.innerHTML = rowHtml(c, i);
    el.replaceWith(tmp.firstElementChild);
  }

  function rowEl(key) { var body = $('vgBody'); return body ? body.querySelector('.vr[data-k="' + CSS.escape(String(key)) + '"]') : null; }
  function flashRow(key, cls) {
    var el = rowEl(key); if (!el) return;
    el.classList.remove('flash', 'target'); void el.offsetWidth; el.classList.add(cls || 'flash');
    setTimeout(function () { var e2 = rowEl(key); if (e2) e2.classList.remove('flash', 'target'); }, 2500);
  }
  function scrollRowIntoView(i) {
    var c = S.cur, wrap = $('gridWrap'); if (!c || !wrap) return;
    var h = rowH(), y = i * h, avail = wrap.clientHeight - 56;
    if (y < wrap.scrollTop) wrap.scrollTop = y;
    else if (y + h > wrap.scrollTop + avail) wrap.scrollTop = y + h - avail;
    renderWindow(false);
  }
  /** ردیفی را پیدا، فوکوس و چشمک‌زن می‌کند (برای ناوبری رابطه‌ای و ردیف تازه‌افزوده). */
  function revealRow(key) {
    var c = S.cur; if (!c) return;
    var i = viewIndexOf(key);
    if (i < 0) { toast('این ردیف در نمای فعلی (فیلتر/جستجو) دیده نمی‌شود.', 'info'); return; }
    setFocus(i, true);
    setTimeout(function () { flashRow(key, 'target'); }, 60);
  }
  function setFocus(i, scroll) {
    var c = S.cur; if (!c) return;
    var old = c.focus; c.focus = c.view.length ? clamp(i, -1, c.view.length - 1) : -1;
    var body = $('vgBody'); if (!body) return;
    if (scroll && c.focus > -1) scrollRowIntoView(c.focus);
    [old, c.focus].forEach(function (x) {
      if (x < 0) return;
      var el = body.querySelector('[data-i="' + x + '"]'); if (el) el.classList.toggle('focus', x === c.focus);
    });
  }
  function moveFocus(d) {
    var c = S.cur; if (!c || !c.view.length) return;
    setFocus(c.focus < 0 ? (d > 0 ? 0 : c.view.length - 1) : clamp(c.focus + d, 0, c.view.length - 1), true);
  }

  /* ---- انتخاب ---- */
  function syncSelectAllCb() {
    var c = S.cur, cb = $('selAll'); if (!c || !cb) return;
    var n = 0; for (var i = 0; i < c.view.length; i++) if (c.sel.has(rowKey(c, c.view[i]))) n++;
    cb.checked = c.view.length > 0 && n === c.view.length;
    cb.indeterminate = n > 0 && n < c.view.length;
  }
  function paintSel() {
    var c = S.cur, body = $('vgBody'); if (!c || !body) return;
    body.querySelectorAll('.vr').forEach(function (el) {
      var on = c.sel.has(el.getAttribute('data-k'));
      el.classList.toggle('sel', on); el.setAttribute('aria-selected', String(on));
      var cb = el.querySelector('[data-sel]'); if (cb) cb.checked = on;
    });
    syncSelectAllCb();
  }
  function toggleSel(i, on, range) {
    var c = S.cur; if (!c || c.readonly) return;
    function set(row) { var k = rowKey(c, row); if (on) c.sel.add(k); else c.sel.delete(k); }
    if (range && c.anchor > -1) { for (var j = Math.min(c.anchor, i); j <= Math.max(c.anchor, i); j++) set(c.view[j]); }
    else set(c.view[i]);
    c.anchor = i; c.selAll = false;
    paintSel(); renderBulk();
  }
  function selectAllView(on) {
    var c = S.cur; if (!c || c.readonly) return;
    c.view.forEach(function (r) { var k = rowKey(c, r); if (on) c.sel.add(k); else c.sel.delete(k); });
    c.selAll = false; paintSel(); renderBulk();
  }
  function clearSel() { var c = S.cur; if (!c) return; c.sel.clear(); c.selAll = false; paintSel(); renderBulk(); }
  function pruneSel() {
    var c = S.cur; if (!c || !c.sel.size) return;
    var keep = new Set(c.view.map(function (r) { return rowKey(c, r); }));
    c.sel.forEach(function (k) { if (!keep.has(k)) c.sel.delete(k); });
    c.selAll = false;
  }

  /* ---- ویرایش درجا (فقط فیلدهای تغییرکرده ارسال می‌شود) ---- */
  function startEdit(i) {
    var c = S.cur; if (!c) return;
    if (c.readonly) { toast('کلید اصلی این جدول سمت سرور پنهان است؛ ردیف‌ها فقط‌خواندنی‌اند.', 'warn'); return; }
    var r = c.view[i]; if (!r) return;
    if (c.editKey != null) cancelEdit();
    c.editKey = rowKey(c, r); c.focus = i;
    refreshRowEl(i);
    var inp = document.querySelector('#vgBody .vr.editing [data-f]');
    if (!inp) { c.editKey = null; refreshRowEl(i); toast('هیچ فیلد قابل‌ویرایش درجایی در این ردیف نیست؛ از «نمای کامل ← ویرایش کامل» استفاده کنید.', 'info'); return; }
    inp.focus(); if (inp.select) inp.select();
  }
  function cancelEdit() {
    var c = S.cur; if (!c || c.editKey == null) return;
    var i = viewIndexOf(c.editKey); c.editKey = null; if (i > -1) refreshRowEl(i);
  }
  function coerce(orig, s) {
    if (typeof orig === 'number') { var n = parseNum(toEn(s)); return isNaN(n) ? s : n; }
    if (typeof orig === 'boolean') return s === 'true' ? true : s === 'false' ? false : s;
    return s;
  }
  function replaceRow(key, fresh) {
    var c = S.cur; if (!c || !fresh) return;
    for (var i = 0; i < c.rows.length; i++) if (rowKey(c, c.rows[i]) === String(key)) { c.rows[i] = fresh; break; }
    applyView();
  }
  function saveInline() {
    var c = S.cur; if (!c || c.editKey == null) return Promise.resolve();
    var key = c.editKey, el = rowEl(key), idx = viewIndexOf(key);
    if (!el || idx < 0) { c.editKey = null; return Promise.resolve(); }
    var r = c.view[idx], patch = {};
    el.querySelectorAll('[data-f]').forEach(function (inp) {
      var col = inp.getAttribute('data-f'), orig = r[col];
      if (isEmpty(orig) && inp.value === '') return;
      if (inp.value !== cellText(orig)) patch[col] = coerce(orig, inp.value);
    });
    if (!Object.keys(patch).length) { cancelEdit(); toast('تغییری برای ذخیره نبود.', 'info'); return Promise.resolve(); }
    el.querySelectorAll('.ibtn').forEach(function (b) { b.disabled = true; });
    return call('updateRow', { table: c.name, rowKey: key, data: patch }).then(function (res) {
      if (S.cur !== c) return;
      c.editKey = null;
      replaceRow(key, res.row);
      updateBody(false); flashRow(key, 'flash');
      toast('ردیف ذخیره شد (' + fa(Object.keys(patch).length) + ' فیلد).', 'ok');
      logAct('ویرایش ' + c.name + ' ← ' + key + ' (' + Object.keys(patch).join('، ') + ')', 'info', 'edit');
    }).catch(function (e) {
      el.querySelectorAll('.ibtn').forEach(function (b) { b.disabled = false; });
      fail(e);
    });
  }

  /* ---- مرتب‌سازی / ستون‌ها ---- */
  function toggleSort(col, multi) {
    var c = S.cur; if (!c) return;
    var i = -1; c.sorts.forEach(function (s, k) { if (s.col === col) i = k; });
    if (multi) {
      if (i > -1) { if (c.sorts[i].dir === 'asc') c.sorts[i].dir = 'desc'; else c.sorts.splice(i, 1); }
      else c.sorts.push({ col: col, dir: 'asc' });
    } else if (i > -1 && c.sorts.length === 1) {
      if (c.sorts[0].dir === 'asc') c.sorts[0].dir = 'desc'; else c.sorts = [];
    } else c.sorts = [{ col: col, dir: 'asc' }];
    c.focus = -1; applyView(); renderGrid(); renderFoot();
  }

  function setDensity(d) {
    S.density = d === 'compact' ? 'compact' : 'comfortable';
    document.body.classList.toggle('compact', S.density === 'compact');
    store.set('dbadmin.density', S.density);
    document.querySelectorAll('#densitySeg button').forEach(function (b) { var on = b.getAttribute('data-d') === S.density; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    if (S.mode === 'table' && S.cur && !S.cur.loading) renderGrid({ keepScroll: true });
  }

  function wireGrid() {
    var wrap = $('gridWrap');
    wrap.addEventListener('scroll', raf(function () { renderWindow(false); }), { passive: true });
    window.addEventListener('resize', raf(function () { if (S.cur) renderWindow(true); }));

    wrap.addEventListener('click', function (e) {
      var c = S.cur; if (!c) return;
      var stateBtn = e.target.closest('[data-act]');
      if (stateBtn && !stateBtn.closest('.vr')) {
        var a = stateBtn.getAttribute('data-act');
        if (a === 'retry') loadRows();
        else if (a === 'clear-search') { $('rowSearchInput').value = ''; c.search = ''; loadRows(); }
        else if (a === 'clear-filters') clearFilters();
        else if (a === 'add') openRowForm({ mode: 'new' });
        return;
      }
      if (e.target.id === 'selAll') { selectAllView(e.target.checked); return; }
      var hd = e.target.closest('.vh');
      if (hd) {
        if (e.target.closest('[data-rsz]') || Date.now() - (S.resizedAt || 0) < 250) return;
        var col = hd.getAttribute('data-col'); if (col) toggleSort(col, e.shiftKey);
        return;
      }
      var re = e.target.closest('.vr'); if (!re) return;
      var i = +re.getAttribute('data-i');
      var fk = e.target.closest('[data-fk]');
      if (fk) { var fcol = fk.getAttribute('data-fk'); gotoRelation(c.fk[fcol].table, c.fk[fcol].pk, fk.getAttribute('data-v'), fcol + ' ← ' + tlabel(c.name)); return; }
      var ab = e.target.closest('[data-act]');
      if (ab) { rowAction(ab.getAttribute('data-act'), i); return; }
      var cb = e.target.closest('[data-sel]');
      if (cb) { toggleSel(i, cb.checked, e.shiftKey); return; }
      if (e.target.closest('.cell-input,.cell-select')) return;
      setFocus(i);
    });
    wrap.addEventListener('dblclick', function (e) {
      var c = S.cur; if (!c) return;
      var rsz = e.target.closest('[data-rsz]');
      if (rsz) { var col = rsz.closest('.vh').getAttribute('data-col'); delete c.widths[col]; savePref(c); layoutCols(); return; }
      if (e.target.closest('.vh,.ibtn,.fk-link,.cb,.cell-input,.cell-select')) return;
      var re = e.target.closest('.vr'); if (re && c.editKey == null) openQuickLook(+re.getAttribute('data-i'));
    });
    wrap.addEventListener('keydown', function (e) {
      var inp = e.target.closest('.cell-input,.cell-select');
      if (!inp) return;
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); saveInline(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelEdit(); var c = S.cur; if (c && c.focus > -1) wrap.focus({ preventScroll: true }); }
    });
    wrap.addEventListener('input', function (e) {
      var inp = e.target.closest('.cell-input'); if (!inp) return;
      var c = S.cur, r = c && c.view[+inp.closest('.vr').getAttribute('data-i')];
      if (r) inp.classList.toggle('changed', inp.value !== cellText(r[inp.getAttribute('data-f')]));
    });

    /* تغییر اندازه‌ی ستون */
    wrap.addEventListener('pointerdown', function (e) {
      var h = e.target.closest('[data-rsz]'); if (!h) return;
      var c = S.cur; if (!c) return;
      e.preventDefault(); e.stopPropagation();
      var hd = h.closest('.vh'), col = hd.getAttribute('data-col'), x0 = e.clientX, w0 = colW(c, col);
      hd.classList.add('resizing'); hd.setAttribute('draggable', 'false');
      function move(ev) { c.widths[col] = clamp(Math.round(w0 + (x0 - ev.clientX)), 70, 720); layoutCols(); }   // RTL: حرکت به چپ = عریض‌تر
      function up() {
        document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
        hd.classList.remove('resizing'); hd.setAttribute('draggable', 'true'); S.resizedAt = Date.now(); savePref(c);
      }
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
    });

    /* جابه‌جایی ستون‌ها با کشیدن هدر (ستون کلید اصلی ثابت است) */
    var dragCol = null;
    wrap.addEventListener('dragstart', function (e) {
      var hd = e.target.closest && e.target.closest('.vh[draggable="true"]'); if (!hd) return;
      dragCol = hd.getAttribute('data-col'); hd.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragCol); } catch (x) { /* ignore */ }
    });
    wrap.addEventListener('dragover', function (e) {
      if (!dragCol) return;
      var hd = e.target.closest('.vh[data-col]'); if (!hd || hd.classList.contains('pk')) return;
      e.preventDefault();
      wrap.querySelectorAll('.vh.dragover').forEach(function (x) { if (x !== hd) x.classList.remove('dragover'); });
      hd.classList.add('dragover');
    });
    wrap.addEventListener('drop', function (e) {
      var c = S.cur; var hd = e.target.closest('.vh[data-col]');
      if (!dragCol || !c || !hd) return;
      e.preventDefault();
      var to = hd.getAttribute('data-col');
      if (to !== dragCol && to !== c.pk) {
        var s = c.order.indexOf(dragCol), t = c.order.indexOf(to);
        c.order.splice(t, 0, c.order.splice(s, 1)[0]);
        savePref(c); renderGrid({ keepScroll: true });
      }
    });
    wrap.addEventListener('dragend', function () { dragCol = null; wrap.querySelectorAll('.vh.dragging,.vh.dragover').forEach(function (x) { x.classList.remove('dragging', 'dragover'); }); });
  }

  function rowAction(act, i) {
    var c = S.cur; if (!c) return;
    var r = c.view[i]; if (!r) return;
    setFocus(i);
    if (act === 'ql') openQuickLook(i);
    else if (act === 'edit') startEdit(i);
    else if (act === 'dup') openRowForm({ mode: 'dup', row: r });
    else if (act === 'del') deleteFlow(rowKey(c, r));
    else if (act === 'save') saveInline();
    else if (act === 'cancel') cancelEdit();
  }

  /* =========================================================================
   * ۱۰ — Meta Bar، Toolbar، فیلتر پیشرفته، ستون‌ها، Footer
   * ========================================================================= */
  function renderMeta() {
    var c = S.cur, el = $('tableMetaBar'); if (!c) return;
    var g = groupOf(c.name);
    el.innerHTML =
      '<div class="meta-title"><span class="meta-ic" style="--g:' + g.color + '">' + ic(tableIcon(c.name), 19) + '</span>' +
      '<div><h2>' + esc(tlabel(c.name)) + '</h2><small>' + esc(c.name) + '</small></div></div>' +
      '<div class="meta-stats"><span class="mstat">ردیف <b>' + (c.loading ? '…' : nf(c.total)) + '</b></span>' +
      '<span class="mstat">ستون <b>' + nf(c.columns.length) + '</b></span>' +
      '<span class="mstat">کلید اصلی <span class="mono">' + esc(c.pk) + '</span></span>' +
      (c.via ? '<span class="mstat">از رابطه <span class="mono">' + esc(c.via) + '</span></span>' : '') +
      (c.readonly ? '<span class="mstat" style="color:#fcd34d" title="کلید اصلی این جدول سمت سرور پنهان است">فقط‌خواندنی</span>' : '') + '</div>' +
      '<div class="spacer"></div>' +
      '<div class="meta-actions">' +
      '<button class="btn sm" data-meta="schema">' + ic('layers') + '<span class="t">ساختار</span></button>' +
      '<button class="btn sm" data-meta="export">' + ic('download') + '<span class="t">خروجی</span></button>' +
      '<button class="btn sm" data-meta="optimize" title="آزادسازی فضای خالی این جدول">' + ic('zap') + '<span class="t">بهینه‌سازی</span></button>' +
      '<button class="btn sm danger" data-meta="truncate">' + ic('broom') + '<span class="t">خالی‌کردن جدول</span></button></div>';
  }

  function renderToolbarState() {
    var c = S.cur; if (!c) return;
    var n = c.filters.filter(makePred).length;
    var fc = $('filterCount'); fc.textContent = fa(n); fc.classList.toggle('hidden', !n);
    $('addRowBtn').disabled = c.readonly;
    $('filterBtn').classList.toggle('primary', n > 0);
    document.querySelectorAll('#densitySeg button').forEach(function (b) { var on = b.getAttribute('data-d') === S.density; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }

  function filterLabel(c, f) {
    var v = opNeedsValue(f.op) ? (f.op === 'between' ? f.v + ' … ' + f.v2 : f.v) : '';
    return '<span class="c">' + esc(f.col) + '</span><span class="o">' + esc(OPS[f.op]) + '</span>' + (v !== '' ? '<span class="v">' + esc(v) + '</span>' : '');
  }
  function renderFilterChips() {
    var c = S.cur, el = $('filterChips'); if (!c || S.mode !== 'table') return;
    var act = c.filters.filter(makePred);
    if (!act.length) { el.classList.add('hidden'); el.innerHTML = ''; return; }
    el.classList.remove('hidden');
    el.innerHTML = '<span style="font-size:11.5px;color:var(--text-3)">فیلترها:</span>' + act.map(function (f) {
      return '<span class="fchip">' + filterLabel(c, f) + '<button data-rm="' + f.id + '" aria-label="حذف فیلتر">' + ic('x') + '</button></span>';
    }).join('') + '<button class="clear" data-clear>حذف همه</button>';
  }
  function onFiltersChanged() {
    var c = S.cur; if (!c) return;
    applyView(); pruneSel(); c.focus = -1;
    renderGrid(); renderFilterChips(); renderToolbarState(); renderFoot(); renderBulk();
  }
  function clearFilters() { var c = S.cur; if (!c) return; c.filters = []; onFiltersChanged(); }

  function renderFoot() {
    var c = S.cur, el = $('footBar'); if (!c || S.mode !== 'table') return;
    if (c.loading) { el.innerHTML = '<span>در حال بارگذاری…</span>'; return; }
    var partial = c.loaded < c.total, filtered = c.filters.some(makePred);
    var h = '<span><b>' + nf(c.view.length) + '</b> ردیف نمایش‌داده‌شده' + ((filtered || partial) ? ' از ' + nf(c.loaded) + ' بارگذاری‌شده' : '') +
      ' · مجموع <b>' + nf(c.total) + '</b>' + (c.search ? ' (منطبق با جستجو)' : '') + '</span>';
    if (partial) {
      h += '<span class="loadbar" role="progressbar" aria-valuenow="' + Math.round(c.loaded / c.total * 100) + '"><i style="width:' + Math.round(c.loaded / c.total * 100) + '%"></i></span>' +
        '<button class="btn sm' + (c.busyMore ? ' spinning' : '') + '" data-f="more"' + (c.busyMore ? ' disabled' : '') + '>' + ic('down') + 'بارگذاری ' + nf(Math.min(CHUNK, c.total - c.loaded)) + ' ردیف بعدی</button>' +
        '<button class="btn sm" data-f="all"' + (c.busyMore ? ' disabled' : '') + '>بارگذاری همه</button>';
      if (c.sorts.length || filtered) h += '<span class="warn-note">' + ic('warn') + 'مرتب‌سازی و فیلتر فقط روی ردیف‌های بارگذاری‌شده اعمال می‌شود</span>';
    }
    h += '<div class="spacer"></div>';
    if (c.sorts.length) h += '<span>مرتب‌سازی: ' + c.sorts.map(function (s) { return '<span class="mono">' + esc(s.col) + (s.dir === 'asc' ? ' ↑' : ' ↓') + '</span>'; }).join('، ') + '</span><button class="lnk bulk-lnk" data-f="clear-sort" style="border:0;background:none;color:var(--text-2);text-decoration:underline;font-size:11.5px">حذف مرتب‌سازی</button>';
    el.innerHTML = h;
  }

  /* ---- Popover فیلتر پیشرفته ---- */
  function openFilterPop() {
    var c = S.cur; if (!c) return;
    var allCols = [c.pk].concat(c.order);
    var draft = c.filters.map(function (f) { return { id: f.id, col: f.col, op: f.op, v: f.v, v2: f.v2 }; });
    if (!draft.length) draft.push({ id: uid(), col: c.order[0] || c.pk, op: 'contains', v: '', v2: '' });

    function valHtml(f) {
      var t = c.types[f.col] || 'string';
      if (!opNeedsValue(f.op)) return '<span style="color:var(--text-3);font-size:11px;padding-inline:6px">بدون مقدار</span>';
      if (t === 'boolean' && (f.op === 'eq' || f.op === 'neq')) return '<select class="select" data-k="v"><option value="true"' + (f.v === 'true' ? ' selected' : '') + '>true</option><option value="false"' + (f.v === 'false' ? ' selected' : '') + '>false</option></select>';
      var ph = t === 'date' ? 'YYYY-MM-DD' : t === 'number' ? 'عدد' : 'مقدار';
      var h = '<input class="input input-sm mono" data-k="v" value="' + esc(f.v || '') + '" placeholder="' + ph + '" dir="auto" spellcheck="false">';
      if (f.op === 'between') h += '<input class="input input-sm mono" data-k="v2" value="' + esc(f.v2 || '') + '" placeholder="تا" dir="auto" spellcheck="false">';
      return h;
    }
    function rowsHtml() {
      return draft.map(function (f) {
        var t = c.types[f.col] || 'string', ops = OPS_BY_TYPE[t] || OPS_BY_TYPE.string;
        if (ops.indexOf(f.op) < 0) f.op = ops[0];
        if (t === 'boolean' && (f.op === 'eq' || f.op === 'neq') && f.v !== 'true' && f.v !== 'false') f.v = 'true';
        return '<div class="frow" data-id="' + f.id + '">' +
          '<select class="select" data-k="col" aria-label="ستون">' + allCols.map(function (col) { return '<option' + (col === f.col ? ' selected' : '') + '>' + esc(col) + '</option>'; }).join('') + '</select>' +
          '<select class="select" data-k="op" aria-label="عملگر">' + ops.map(function (o) { return '<option value="' + o + '"' + (o === f.op ? ' selected' : '') + '>' + esc(OPS[o]) + '</option>'; }).join('') + '</select>' +
          '<div class="vals">' + valHtml(f) + '</div>' +
          '<button class="ibtn del" data-rm aria-label="حذف شرط">' + ic('x') + '</button></div>';
      }).join('');
    }
    var pop = openPopover($('filterBtn'), {
      width: 560, label: 'فیلتر پیشرفته',
      html: '<div class="pop-head">' + ic('filter', 16) + 'فیلتر پیشرفته<span class="spacer"></span><span style="font-size:11px;color:var(--text-3);font-weight:400">همه‌ی شرط‌ها با «و» ترکیب می‌شوند</span></div>' +
        '<div class="pop-body" id="fpRows">' + rowsHtml() + '</div>' +
        '<div class="pop-foot"><button class="btn sm" data-add>' + ic('plus') + 'افزودن شرط</button><button class="btn sm ghost" data-reset>پاک‌کردن همه</button><button class="btn sm primary" data-apply style="flex:1.4">اعمال فیلتر</button></div>'
    });
    var rows = pop.el.querySelector('#fpRows');
    function find(el) { var id = el.closest('.frow').getAttribute('data-id'); return draft.filter(function (f) { return f.id === id; })[0]; }
    function rerender() { rows.innerHTML = rowsHtml(); pop.place(); }
    pop.el.addEventListener('change', function (e) {
      var k = e.target.getAttribute('data-k'); if (!k) return;
      var f = find(e.target); if (!f) return;
      f[k] = e.target.value;
      if (k === 'col') { var t = c.types[f.col] || 'string'; f.op = (OPS_BY_TYPE[t] || OPS_BY_TYPE.string)[0]; f.v = ''; f.v2 = ''; rerender(); }
      else if (k === 'op') rerender();
    });
    pop.el.addEventListener('input', function (e) { var k = e.target.getAttribute('data-k'); if (k === 'v' || k === 'v2') { var f = find(e.target); if (f) f[k] = e.target.value; } });
    pop.el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); apply(); } });
    pop.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-rm]')) { var f = find(e.target.closest('[data-rm]')); draft = draft.filter(function (x) { return x !== f; }); if (!draft.length) draft.push({ id: uid(), col: c.order[0] || c.pk, op: 'contains', v: '', v2: '' }); rerender(); }
      else if (e.target.closest('[data-add]')) { draft.push({ id: uid(), col: c.order[0] || c.pk, op: 'contains', v: '', v2: '' }); rerender(); var ins = rows.querySelectorAll('.frow:last-child input'); if (ins[0]) ins[0].focus(); }
      else if (e.target.closest('[data-reset]')) { c.filters = []; pop.close(); onFiltersChanged(); }
      else if (e.target.closest('[data-apply]')) apply();
    });
    function apply() {
      c.filters = draft.filter(function (f) { return makePred(f); }).map(function (f) { return { id: f.id, col: f.col, op: f.op, v: f.v, v2: f.v2 }; });
      pop.close(); onFiltersChanged();
      if (c.filters.length && c.loaded < c.total) toast('فیلتر فقط روی ' + nf(c.loaded) + ' ردیف بارگذاری‌شده اعمال شد.', 'info');
    }
  }

  /* ---- Popover ستون‌ها ---- */
  function openColsPop() {
    var c = S.cur; if (!c) return;
    var secretCols = c.columns.filter(function (x) { return c.types[x] === 'secret' && canReveal(c, x); });
    function list() {
      return [c.pk].concat(c.order).map(function (col) {
        var isPk = col === c.pk;
        return '<label><input type="checkbox" class="cb" data-col="' + esc(col) + '"' + (c.hidden[col] ? '' : ' checked') + (isPk ? ' disabled' : '') + '><span class="mono">' + esc(col) + '</span><i class="tbadge" data-t="' + c.types[col] + '">' + (isPk ? 'PK' : TYPE_BADGE[c.types[col]]) + '</i></label>';
      }).join('');
    }
    var pop = openPopover($('colsBtn'), {
      width: 340, label: 'ستون‌ها',
      html: '<div class="pop-head">' + ic('cols', 16) + 'ستون‌های نمایش‌داده‌شده</div><div class="pop-body">' +
        '<div class="cols-tools"><button class="btn sm" data-all>همه</button><button class="btn sm" data-none>فقط کلید اصلی</button><button class="btn sm ghost" data-reset>بازنشانی</button></div>' +
        '<div class="cols-list" id="colsList">' + list() + '</div>' +
        (secretCols.length ? '<div class="callout warn" style="margin-top:12px"><label style="display:flex;gap:10px;align-items:center;cursor:pointer"><input type="checkbox" class="cb" id="revealSw"' + (S.reveal ? ' checked' : '') + '><span>نمایش مقادیر حساس (' + secretCols.map(esc).join('، ') + ')</span></label></div>' : '') +
        '<p style="font-size:11px;color:var(--text-3);line-height:1.9;margin:10px 0 0">ستون‌های هش رمز، Salt و Token را سرور هیچ‌وقت نمی‌فرستد و قابل نمایش نیستند. ترتیب ستون‌ها را با کشیدن هدر جدول عوض کنید.</p></div>'
    });
    function commit() { savePref(c); renderGrid({ keepScroll: true }); }
    pop.el.addEventListener('change', function (e) {
      if (e.target.id === 'revealSw') { S.reveal = e.target.checked; renderGrid({ keepScroll: true }); logAct(S.reveal ? 'نمایش مقادیر حساس روشن شد' : 'نمایش مقادیر حساس خاموش شد', 'warn', 'eye'); return; }
      var col = e.target.getAttribute('data-col'); if (!col) return;
      if (e.target.checked) delete c.hidden[col]; else c.hidden[col] = true;
      commit();
    });
    pop.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-all]')) { c.hidden = {}; }
      else if (e.target.closest('[data-none]')) { c.hidden = {}; c.order.forEach(function (x) { c.hidden[x] = true; }); }
      else if (e.target.closest('[data-reset]')) { c.hidden = {}; c.order = c.columns.filter(function (x) { return x !== c.pk; }); c.widths = {}; }
      else return;
      pop.el.querySelector('#colsList').innerHTML = list(); commit();
    });
  }

  function wireToolbar() {
    var search = $('rowSearchInput');
    search.addEventListener('input', debounce(function () {
      var c = S.cur; if (!c) return;
      c.search = search.value.trim(); loadRows();
    }, 350));
    search.addEventListener('keydown', function (e) { if (e.key === 'Escape' && search.value) { search.value = ''; e.stopPropagation(); var c = S.cur; if (c) { c.search = ''; loadRows(); } } });
    $('filterBtn').addEventListener('click', function () { if (curPop && $('filterBtn').getAttribute('aria-expanded') === 'true') curPop.close(); else openFilterPop(); });
    $('colsBtn').addEventListener('click', function () { if (curPop && $('colsBtn').getAttribute('aria-expanded') === 'true') curPop.close(); else openColsPop(); });
    $('addRowBtn').addEventListener('click', function () { openRowForm({ mode: 'new' }); });
    $('refreshBtn').addEventListener('click', function () { loadRows(); refreshStatus(); });
    $('densitySeg').addEventListener('click', function (e) { var b = e.target.closest('[data-d]'); if (b) setDensity(b.getAttribute('data-d')); });

    $('filterChips').addEventListener('click', function (e) {
      var c = S.cur; if (!c) return;
      var rm = e.target.closest('[data-rm]');
      if (rm) { c.filters = c.filters.filter(function (f) { return f.id !== rm.getAttribute('data-rm'); }); onFiltersChanged(); }
      else if (e.target.closest('[data-clear]')) clearFilters();
    });
    $('footBar').addEventListener('click', function (e) {
      var c = S.cur; var b = e.target.closest('[data-f]'); if (!c || !b) return;
      var a = b.getAttribute('data-f');
      if (a === 'more') loadMore(false); else if (a === 'all') loadMore(true);
      else if (a === 'clear-sort') { c.sorts = []; applyView(); renderGrid(); renderFoot(); }
    });
    $('tableMetaBar').addEventListener('click', function (e) {
      var c = S.cur; var b = e.target.closest('[data-meta]'); if (!c || !b) return;
      var a = b.getAttribute('data-meta');
      if (a === 'schema') openSchema();
      else if (a === 'export') openExportPop(b);
      else if (a === 'optimize') runOptimize(c.name, b);
      else if (a === 'truncate') truncateFlow();
    });
    $('bulkBar').addEventListener('click', function (e) {
      var c = S.cur; var b = e.target.closest('[data-bulk]'); if (!c || !b) return;
      var a = b.getAttribute('data-bulk');
      if (a === 'all-matching') { c.selAll = true; renderBulk(); }
      else if (a === 'clear') clearSel();
      else if (a === 'delete') bulkDeleteFlow();
      else if (a === 'update') bulkUpdateFlow();
      else if (a === 'csv' || a === 'json') exportSelection(a);
    });
  }

  /* =========================================================================
   * ۱۱ — ردیف: Quick Look، فرم، حذف با Impact، Schema Inspector
   * ========================================================================= */
  function prettyJson(v) {
    try { return JSON.stringify(typeof v === 'string' ? JSON.parse(v) : v, null, 2); } catch (e) { return String(v); }
  }
  function plainRow(c, r) {
    var o = {}; c.columns.forEach(function (col) { o[col] = (SERVER_MASKED[col] || r[col] === MASK_STR) ? MASK_STR : (c.types[col] === 'secret' ? MASK_STR : r[col]); });
    return o;
  }

  function openQuickLook(i) {
    var c = S.cur; if (!c || !c.view[i]) return;
    var idx = i, token = 0;
    var d = openDrawer({
      title: '', icon: 'eye', wide: true, noFocus: true,
      headExtra: '<div class="ql-nav"><button class="ibtn" data-ql="prev" title="ردیف قبلی (↑)" aria-label="ردیف قبلی">' + ic('up') + '</button><button class="ibtn" data-ql="next" title="ردیف بعدی (↓)" aria-label="ردیف بعدی">' + ic('down') + '</button></div>',
      body: '',
      foot: (c.readonly ? '' : '<button class="btn primary" data-ql="edit">' + ic('edit') + 'ویرایش کامل <kbd>e</kbd></button>') +
        '<button class="btn" data-ql="json">' + ic('copy') + 'کپی JSON</button>' +
        (c.readonly ? '' : '<button class="btn danger" data-ql="del">' + ic('trash') + 'حذف</button>'),
      onClose: function () { S.ql = null; }
    });
    S.ql = d;
    function fill() {
      var r = c.view[idx]; if (!r) return;
      var key = rowKey(c, r), my = ++token;
      d.setTitle(tlabel(c.name) + ' · ردیف ' + fa(idx + 1) + ' از ' + nf(c.view.length), c.pk + ' = ' + key);
      d.body.innerHTML = '<div class="ql-list">' + [c.pk].concat(c.order).map(function (col) {
        var v = r[col], t = c.types[col], masked = isMasked(c, r, col), val;
        if (masked) val = '<span class="maskv">' + ic('lock', 12) + MASK_STR + '</span>' + (SERVER_MASKED[col] ? ' <span class="ql-empty">(سرور این مقدار را نمی‌فرستد)</span>' : ' <span class="ql-empty">(از «ستون‌ها» نمایش را روشن کنید)</span>');
        else if (v == null) val = '<span class="ql-empty">NULL</span>';
        else if (v === '') val = '<span class="ql-empty">خالی</span>';
        else if (t === 'json' || typeof v === 'object') val = '<pre>' + esc(prettyJson(v)) + '</pre>';
        else if (t === 'relation') val = '<button class="fk-link" data-fk="' + esc(col) + '" data-v="' + esc(cellText(v)) + '">' + ic('link', 11) + '<span>' + esc(cellText(v)) + '</span></button> <span class="ql-empty">' + esc(tlabel(c.fk[col].table)) + '</span>';
        else val = esc(cellText(v));
        return '<div class="ql-item"><div class="k"><span>' + (col === c.pk ? '<span class="pkmark">🔑 </span>' : '') + esc(col) + '</span><i class="tbadge" data-t="' + t + '">' + TYPE_BADGE[t] + '</i></div><div class="v' + (t === 'number' || t === 'date' || col === c.pk ? ' mono' : '') + '">' + val + '</div>' +
          '<div class="acts">' + (masked || v == null ? '' : '<button class="ibtn" data-copy="' + esc(col) + '" title="کپی مقدار" aria-label="کپی">' + ic('copy') + '</button>') + '</div></div>';
      }).join('') + '</div>' +
        '<div class="sc-section" style="margin-top:22px"><h3>داده‌های وابسته در جدول‌های دیگر</h3><div id="qlRel"><div class="sk-block" style="height:56px"></div></div></div>';
      d.el.querySelector('[data-ql=prev]').disabled = idx <= 0;
      d.el.querySelector('[data-ql=next]').disabled = idx >= c.view.length - 1;
      c.focus = idx; setFocus(idx, true);
      if (c.readonly) { d.body.querySelector('#qlRel').innerHTML = '<span class="ql-empty">برای این جدول در دسترس نیست.</span>'; return; }
      call('getDeleteImpact', { table: c.name, rowKey: key }).then(function (res) {
        if (my !== token || !d.el.isConnected) return;
        var box = d.body.querySelector('#qlRel'); if (!box) return;
        var im = res.impacts || [];
        box.innerHTML = im.length ? im.map(function (x) {
          return '<button class="rel-card" data-rel-t="' + esc(x.table) + '" data-rel-c="' + esc(x.column) + '">' + ic('link', 15, 'arrow') + '<b>' + esc(tlabel(x.table)) + '</b><span class="mono">' + esc(x.column) + '</span><small>' + fa(x.count) + ' ردیف · ' + esc(x.label) + '</small></button>';
        }).join('') : '<span class="ql-empty">این ردیف هیچ داده‌ی وابسته‌ای ندارد.</span>';
      }).catch(function () { var box = d.body.querySelector('#qlRel'); if (box) box.innerHTML = '<span class="ql-empty">بارگذاری وابستگی‌ها ممکن نشد.</span>'; });
    }
    function go(n) { if (n < 0 || n >= c.view.length) return; idx = n; fill(); d.body.scrollTop = 0; }
    d.el.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-ql]'))) {
        var a = b.getAttribute('data-ql'), r = c.view[idx];
        if (a === 'prev') go(idx - 1); else if (a === 'next') go(idx + 1);
        else if (a === 'edit') { d.close(); openRowForm({ mode: 'edit', row: r }); }
        else if (a === 'del') { d.close(); deleteFlow(rowKey(c, r)); }
        else if (a === 'json') copyText(JSON.stringify(plainRow(c, r), null, 2)).then(function () { toast('JSON ردیف کپی شد.', 'ok'); }, function () { toast('کپی ممکن نشد.', 'err'); });
      } else if ((b = e.target.closest('[data-copy]'))) {
        copyText(cellText(c.view[idx][b.getAttribute('data-copy')])).then(function () { toast('مقدار کپی شد.', 'ok', 1800); }, function () { toast('کپی ممکن نشد.', 'err'); });
      } else if ((b = e.target.closest('[data-fk]'))) {
        var col = b.getAttribute('data-fk'); d.close(); gotoRelation(c.fk[col].table, c.fk[col].pk, b.getAttribute('data-v'), col + ' ← ' + tlabel(c.name));
      } else if ((b = e.target.closest('[data-rel-t]'))) {
        var rk = rowKey(c, c.view[idx]), rt = b.getAttribute('data-rel-t'), rc = b.getAttribute('data-rel-c');
        d.close(); gotoRelation(rt, rc, rk, rc + ' = ' + rk);
      }
    });
    d.el.addEventListener('keydown', function (e) {
      if (e.target.closest('input,textarea,select')) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); go(idx + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); go(idx - 1); }
      else if (e.key === 'e' && !c.readonly) { e.preventDefault(); d.close(); openRowForm({ mode: 'edit', row: c.view[idx] }); }
    });
    fill();
    d.el.setAttribute('tabindex', '-1'); d.el.focus({ preventScroll: true });
  }

  /** فرم کامل ردیف: افزودن / تکثیر / ویرایش (فقط فیلدهای تغییرکرده در ویرایش ارسال می‌شود). */
  function openRowForm(o) {
    var c = S.cur; if (!c) return;
    if (c.readonly) { toast('این جدول فقط‌خواندنی است.', 'warn'); return; }
    var mode = o.mode, row = o.row || {}, cols = [c.pk].concat(c.order);
    var titles = { new: 'ردیف جدید', dup: 'تکثیر ردیف', edit: 'ویرایش کامل ردیف' };
    function longish(col) { var v = row[col]; return c.types[col] === 'json' || (v !== null && typeof v === 'object') || /\n/.test(cellText(v)) || cellText(v).length > 90; }
    function field(col, k) {
      var t = c.types[col], isPk = col === c.pk, secret = SERVER_MASKED[col] || t === 'secret';
      var v = mode === 'new' ? '' : row[col];
      if (mode === 'dup' && isPk) v = '';
      var id = 'rf_' + k, dis = '', hint = '', ctl, full = '';
      if (isPk && mode === 'edit') { dis = ' disabled'; hint = 'کلید اصلی قابل تغییر نیست (برای حفظ ارجاع‌های دیگر جدول‌ها).'; }
      else if (isPk) hint = 'اختیاری — خالی بگذارید تا خودکار ساخته شود.';
      if (secret && mode !== 'new') { dis = ' disabled'; hint = 'مقدار حساس از این پنل ویرایش نمی‌شود.'; v = ''; }
      if (c.fk[col]) hint = (hint ? hint + ' ' : '') + 'ارجاع به ' + tlabel(c.fk[col].table) + '.';
      if (t === 'boolean' && !secret) {
        var cur = v === true || v === 'true' ? 'true' : v === false || v === 'false' ? 'false' : '';
        ctl = '<select class="select" id="' + id + '" data-c="' + esc(col) + '"' + dis + '><option value=""' + (cur === '' ? ' selected' : '') + '>— (خالی)</option><option value="true"' + (cur === 'true' ? ' selected' : '') + '>true</option><option value="false"' + (cur === 'false' ? ' selected' : '') + '>false</option></select>';
      } else if (longish(col) && !secret) {
        full = ' full';
        var txt = v !== null && typeof v === 'object' ? JSON.stringify(v, null, 2) : cellText(v);
        ctl = '<textarea class="textarea' + (t === 'json' ? ' mono' : '') + '" id="' + id + '" data-c="' + esc(col) + '" rows="' + (t === 'json' ? 6 : 4) + '" spellcheck="false"' + dis + '>' + esc(txt) + '</textarea>';
      } else {
        ctl = '<input class="input mono" id="' + id + '" data-c="' + esc(col) + '" value="' + esc(secret ? '' : cellText(v)) + '" dir="auto" spellcheck="false" autocomplete="off"' + (secret ? ' placeholder="' + MASK_STR + '"' : '') + dis + '>';
      }
      return '<div class="field rf-field' + full + (secret ? ' secret' : '') + '" data-fcol="' + esc(col) + '"><label for="' + id + '"><span class="mono">' + esc(col) + '</span><i class="tbadge" data-t="' + t + '">' + (isPk ? 'PK' : TYPE_BADGE[t]) + '</i></label>' + ctl + (hint ? '<small class="hint">' + esc(hint) + '</small>' : '') + '</div>';
    }
    var d = openDrawer({
      title: titles[mode], sub: tlabel(c.name) + ' · ' + c.name + (mode === 'edit' ? ' · ' + rowKey(c, row) : ''), icon: mode === 'edit' ? 'edit' : 'plus', wide: true,
      body: (cols.length > 14 ? '<input class="input rf-search" id="rfSearch" placeholder="جستجوی ستون…" aria-label="جستجوی ستون" data-autofocus>' : '') + '<div class="rf-grid" id="rfGrid">' + cols.map(field).join('') + '</div>',
      foot: '<button class="btn primary" data-save>' + ic('save') + (mode === 'edit' ? 'ذخیره تغییرات' : 'افزودن ردیف') + ' <kbd>Ctrl S</kbd></button><button class="btn" data-cancel>انصراف</button>',
      onClose: function () { S.formSave = null; }
    });
    var form = d.el;
    var saving = false;
    function jsonStoredAsString(col) { return c.rows.some(function (r) { return typeof r[col] === 'string' && /^\s*[\[{]/.test(r[col]); }); }
    function collect() {
      var data = {}, errs = [];
      cols.forEach(function (col) {
        var el = form.querySelector('[data-c="' + CSS.escape(col) + '"]'); if (!el || el.disabled) return;
        var raw = el.value, t = c.types[col], orig = row[col];
        el.classList.remove('bad');
        function bad(msg) { errs.push(col + ': ' + msg); el.classList.add('bad'); el.style.borderColor = 'var(--danger)'; }
        if (mode === 'edit') {
          if (orig !== null && typeof orig === 'object') {
            var p; try { p = JSON.parse(raw); } catch (e) { return bad('JSON نامعتبر'); }
            if (JSON.stringify(p) !== JSON.stringify(orig)) data[col] = p;
            return;
          }
          if (isEmpty(orig) && raw === '') return;
          if (raw === cellText(orig)) return;
          if (t === 'json' && raw.trim()) { try { JSON.parse(raw); } catch (e2) { return bad('JSON نامعتبر'); } }
          data[col] = coerce(orig, raw);
        } else {
          if (col === c.pk) { if (raw.trim() !== '') data[col] = raw.trim(); return; }
          var v = raw;
          if (t === 'json' && raw.trim()) { var pj; try { pj = JSON.parse(raw); } catch (e3) { return bad('JSON نامعتبر'); } v = jsonStoredAsString(col) ? raw : pj; }
          else if (t === 'number' && raw.trim() !== '' && !isNaN(parseNum(toEn(raw)))) v = parseNum(toEn(raw));
          else if (t === 'boolean') v = raw === 'true' ? true : raw === 'false' ? false : '';
          data[col] = v;
        }
      });
      return { data: data, errs: errs };
    }
    function save() {
      if (saving) return;
      var r = collect();
      if (r.errs.length) { toast(r.errs[0], 'err'); return; }
      if (mode === 'edit' && !Object.keys(r.data).length) { toast('تغییری ثبت نشد.', 'info'); return; }
      saving = true;
      var btn = form.querySelector('[data-save]'); btn.disabled = true; btn.classList.add('spinning');
      var key = mode === 'edit' ? rowKey(c, row) : null;
      var p = mode === 'edit'
        ? call('updateRow', { table: c.name, rowKey: key, data: r.data })
        : call('insertRow', { table: c.name, data: r.data });
      p.then(function (res) {
        d.close(true);
        if (S.cur !== c) return;
        if (mode === 'edit') {
          replaceRow(key, res.row); updateBody(false); flashRow(key, 'flash');
          toast('تغییرات ذخیره شد (' + fa(Object.keys(r.data).length) + ' فیلد).', 'ok');
          logAct('ویرایش کامل ' + c.name + ' ← ' + key, 'info', 'edit');
        } else {
          var nk = res.row ? String(res.row[c.pk]) : null;
          toast('ردیف جدید افزوده شد.', 'ok');
          logAct('افزودن ردیف به ' + c.name + (nk ? ' ← ' + nk : ''), 'ok', 'plus');
          c.sorts = []; loadRows({ focusKey: nk }); refreshStatus();
        }
      }).catch(function (e) { saving = false; btn.disabled = false; btn.classList.remove('spinning'); fail(e); });
    }
    S.formSave = save;
    form.addEventListener('click', function (e) {
      if (e.target.closest('[data-save]')) save();
      else if (e.target.closest('[data-cancel]')) d.close();
    });
    form.addEventListener('input', function (e) {
      if (e.target.id === 'rfSearch') {
        var q = norm(e.target.value);
        form.querySelectorAll('.rf-field').forEach(function (f) { f.classList.toggle('hidden', !!q && f.getAttribute('data-fcol').toLowerCase().indexOf(q) < 0); });
      } else if (e.target.style && e.target.style.borderColor) e.target.style.borderColor = '';
    });
    form.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.matches('input.input') && e.target.id !== 'rfSearch') { e.preventDefault(); save(); }
    });
    if (!form.querySelector('#rfSearch')) { var first = form.querySelector('[data-c]:not([disabled])'); if (first) first.focus(); }
  }

  /** حذف یک ردیف با پیش‌نمایش داده‌های وابسته (Delete Impact). */
  function deleteFlow(key) {
    var c = S.cur; if (!c) return;
    if (c.readonly) { toast('این جدول فقط‌خواندنی است.', 'warn'); return; }
    var load = toast('در حال بررسی داده‌های وابسته…', 'info', 1500);
    return call('getDeleteImpact', { table: c.name, rowKey: key }).then(function (res) {
      load.close();
      var im = res.impacts || [];
      var body;
      if (!im.length) body = '<div class="impact-none">' + ic('checkc') + '<div>این ردیف هیچ داده‌ی وابسته‌ای در جدول‌های دیگر ندارد؛ حذف آن کاملاً ایمن است.</div></div>';
      else body = '<div class="impact-sum"><div class="hot"><b id="imRows">' + nf(res.totalRelatedRows) + '</b><span>ردیف وابسته (انتخاب‌شده)</span></div><div><b>' + nf(im.length) + '</b><span>جدول درگیر</span></div></div>' +
        im.map(function (x, k) {
          return '<div class="impact-row"><input type="checkbox" class="cb" id="im_' + k + '" checked data-t="' + esc(x.table) + '" data-c="' + esc(x.column) + '" data-n="' + x.count + '">' +
            '<div class="t"><label for="im_' + k + '"><div class="r1"><b>' + esc(tlabel(x.table)) + '</b><span class="pill warn">' + fa(x.count) + ' سطر</span></div><div class="lbl">' + esc(x.label) + ' · <span class="mono">' + esc(x.column) + '</span></div>' +
            (x.samples && x.samples.length ? '<div class="samples">' + x.samples.map(esc).join('<br>') + (x.count > x.samples.length ? '<br>…' : '') + '</div>' : '') + '</label></div></div>';
        }).join('');
      var html = '<div class="modal-head"><h2><span class="warn-ic">' + ic('warn') + '</span>حذف «' + esc(res.target.summary) + '»</h2><p>جدول <span class="mono">' + esc(c.name) + '</span> — ' + (im.length ? 'مواردی که تیک دارند همراه این ردیف حذف می‌شوند؛ بدون تیک‌ها دست‌نخورده می‌مانند (ولی ارجاع‌شان یتیم می‌شود).' : 'قبل از حذف نهایی تأیید کنید.') + '</p></div>' +
        '<div class="modal-body">' + body + '</div>' +
        '<div class="modal-foot"><button class="btn" data-no>انصراف</button><button class="btn danger solid" data-yes>' + ic('trash') + '<span id="imLbl">حذف قطعی</span></button></div>';
      var m = openModal({ html: html, size: 'lg' });
      var yes = m.el.querySelector('[data-yes]');
      function recount() {
        var sum = 0; m.el.querySelectorAll('.impact-row .cb:checked').forEach(function (x) { sum += +x.getAttribute('data-n'); });
        var r = m.el.querySelector('#imRows'); if (r) r.textContent = nf(sum);
        m.el.querySelector('#imLbl').textContent = 'حذف قطعی' + (sum ? ' (' + fa(sum + 1) + ' ردیف)' : '');
      }
      recount();
      m.el.addEventListener('change', recount);
      m.el.querySelector('[data-no]').addEventListener('click', function () { m.close(); });
      yes.addEventListener('click', function () {
        var cascade = []; m.el.querySelectorAll('.impact-row .cb:checked').forEach(function (x) { cascade.push({ table: x.getAttribute('data-t'), column: x.getAttribute('data-c') }); });
        yes.disabled = true; yes.classList.add('spinning');
        call('deleteRowCascade', { table: c.name, rowKey: key, cascade: cascade }).then(function (r) {
          m.close(true);
          if (S.cur === c) {
            c.rows = c.rows.filter(function (x) { return rowKey(c, x) !== String(key); });
            c.total = Math.max(0, c.total - 1); c.loaded = c.rows.length; c.sel.delete(String(key));
            applyView(); c.focus = -1;
            if (c.view.length) updateBody(false); else renderGrid();
            renderMeta(); renderFoot(); renderBulk();
          }
          toast(r.message + (r.cascadeReport && r.cascadeReport.length ? ' (' + r.cascadeReport.join('، ') + ')' : ''), 'ok');
          logAct('حذف ' + c.name + ' ← ' + key + (r.cascadeReport && r.cascadeReport.length ? ' + ' + r.cascadeReport.join('، ') : ''), 'bad', 'trash');
          refreshStatus();
        }).catch(function (e) { yes.disabled = false; yes.classList.remove('spinning'); fail(e); });
      });
    }).catch(function (e) { load.close(); fail(e); });
  }

  /** Schema Inspector: ساختار، پروفایل داده، روابط. */
  function openSchema() {
    var c = S.cur; if (!c) return;
    var cols = [c.pk].concat(c.order);
    var incoming = [];
    S.tables.forEach(function (t) {
      if (t.name === c.name) return;
      t.columns.forEach(function (col) { var f = fkFor(t.name, col); if (f && f.table === c.name) incoming.push({ table: t.name, col: col }); });
    });
    var n = c.rows.length;
    function stats(col) {
      var nulls = 0, set = {}, sample = '';
      for (var i = 0; i < n && i < 5000; i++) {
        var v = c.rows[i][col];
        if (isEmpty(v)) { nulls++; continue; }
        var s = cellText(v); set[s] = 1; if (!sample) sample = s;
      }
      var m = Math.min(n, 5000);
      return { nulls: m ? Math.round(nulls / m * 100) : 0, distinct: Object.keys(set).length, sample: sample, m: m };
    }
    var rowsHtml = cols.map(function (col, k) {
      var s = stats(col), t = c.types[col], masked = SERVER_MASKED[col] || t === 'secret';
      return '<tr><td class="mono">' + fa(k + 1) + '</td><td><span class="mono">' + esc(col) + '</span></td><td><i class="tbadge" data-t="' + t + '">' + TYPE_BADGE[t] + '</i></td>' +
        '<td>' + (col === c.pk ? '<span class="pill info">PK</span> ' : '') + (c.fk[col] ? '<span class="pill" title="استنباط‌شده از نام ستون">FK → ' + esc(c.fk[col].table) + '</span>' : '') + '</td>' +
        '<td class="mono">' + fa(s.nulls) + '٪</td><td class="mono">' + nf(s.distinct) + '</td><td><div class="smp">' + (masked ? MASK_STR : esc(s.sample.slice(0, 40))) + '</div></td></tr>';
    }).join('');
    var out = c.fk && Object.keys(c.fk).map(function (col) {
      return '<button class="rel-card" data-open="' + esc(c.fk[col].table) + '">' + ic('link', 15, 'arrow') + '<span class="mono">' + esc(c.name + '.' + col) + '</span> ← <b>' + esc(tlabel(c.fk[col].table)) + '</b><small>' + esc(c.fk[col].table + '.' + c.fk[col].pk) + '</small></button>';
    }).join('');
    var inc = incoming.map(function (x) {
      return '<button class="rel-card" data-open="' + esc(x.table) + '">' + ic('link', 15, 'arrow') + '<b>' + esc(tlabel(x.table)) + '</b><span class="mono">' + esc(x.col) + '</span><small>→ ' + esc(c.name + '.' + c.pk) + '</small></button>';
    }).join('');
    var d = openDrawer({
      title: 'ساختار جدول', sub: tlabel(c.name) + ' · ' + c.name, icon: 'layers', wide: true,
      body: '<div class="sc-section"><h3>خلاصه</h3><div class="meta-stats"><span class="mstat">ردیف <b>' + nf(c.total) + '</b></span><span class="mstat">ستون <b>' + nf(cols.length) + '</b></span><span class="mstat">کلید اصلی <span class="mono">' + esc(c.pk) + '</span></span><span class="mstat">پروفایل بر پایه‌ی <b>' + nf(Math.min(n, 5000)) + '</b> ردیف بارگذاری‌شده</span></div></div>' +
        '<div class="sc-section"><h3>ستون‌ها<i>' + fa(cols.length) + '</i></h3><div style="overflow-x:auto"><table class="sc-table"><thead><tr><th>#</th><th>نام</th><th>نوع</th><th>کلید</th><th>خالی</th><th>یکتا</th><th>نمونه</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div></div>' +
        '<div class="sc-section"><h3>ارجاع‌های خروجی<i>' + fa(Object.keys(c.fk).length) + '</i></h3>' + (out || '<span class="ql-empty">ستونی به جدول دیگر اشاره نمی‌کند.</span>') + '</div>' +
        '<div class="sc-section"><h3>ارجاع‌های ورودی (جدول‌هایی که به این جدول اشاره می‌کنند)<i>' + fa(incoming.length) + '</i></h3>' + (inc || '<span class="ql-empty">موردی پیدا نشد.</span>') + '</div>' +
        '<div class="callout info"><span>' + ic('info') + '</span><div>نوع ستون‌ها و ارجاع‌ها از روی <b>نام ستون و نمونه‌ی داده</b> استنباط می‌شوند (دیتابیس سند‌محور است و FK واقعی ندارد). ایندکس‌های ثانویه از طریق API فعلی در دسترس نیست؛ فقط کلید اصلی <span class="mono">' + esc(c.pk) + '</span> شناخته‌شده است. حذف آبشاریِ واقعی با نقشه‌ی <span class="mono">REVERSE_REFS</span> سرور انجام می‌شود و در «نمای کامل ← داده‌های وابسته» دیده می‌شود.</div></div>',
      foot: '<button class="btn" data-copyschema>' + ic('copy') + 'کپی ساختار (JSON)</button>'
    });
    d.el.addEventListener('click', function (e) {
      var o = e.target.closest('[data-open]');
      if (o) { d.close(); selectTable(o.getAttribute('data-open')); }
      else if (e.target.closest('[data-copyschema]')) {
        var js = { table: c.name, primaryKey: c.pk, columns: cols.map(function (col) { return { name: col, type: c.types[col], primaryKey: col === c.pk, references: c.fk[col] ? c.fk[col].table + '.' + c.fk[col].pk : null }; }) };
        copyText(JSON.stringify(js, null, 2)).then(function () { toast('ساختار کپی شد.', 'ok'); }, function () { toast('کپی ممکن نشد.', 'err'); });
      }
    });
  }

  /* =========================================================================
   * ۱۲ — عملیات گروهی و Export
   * ========================================================================= */
  function bulkCount(c) { return c.selAll ? c.total : c.sel.size; }

  function renderBulk() {
    var c = S.cur, bar = $('bulkBar'); if (!bar) return;
    if (!c || S.mode !== 'table') { bar.classList.add('hidden'); return; }
    var n = bulkCount(c);
    if (!n) { bar.classList.add('hidden'); bar.innerHTML = ''; return; }
    var allView = c.view.length > 0 && c.view.every(function (r) { return c.sel.has(rowKey(c, r)); });
    var offerAll = !c.selAll && allView && c.loaded < c.total && !c.filters.some(makePred);
    bar.classList.remove('hidden');
    bar.innerHTML = '<span><b>' + nf(n) + '</b> ردیف انتخاب‌شده' + (c.selAll ? ' (همه‌ی ردیف‌های منطبق)' : '') + '</span>' +
      (offerAll ? '<button class="lnk" data-bulk="all-matching">انتخاب همه‌ی ' + nf(c.total) + ' ردیف' + (c.search ? ' منطبق با جستجو' : ' این جدول') + '</button>' : '') +
      '<div class="spacer"></div>' +
      '<button class="btn sm" data-bulk="csv">' + ic('download') + 'CSV</button><button class="btn sm" data-bulk="json">' + ic('code') + 'JSON</button>' +
      '<button class="btn sm" data-bulk="update">' + ic('diff') + 'به‌روزرسانی یک فیلد</button><span class="sep"></span>' +
      '<button class="lnk" data-bulk="clear">لغو انتخاب</button>' +
      '<button class="btn sm danger" data-bulk="delete">' + ic('trash') + 'حذف ' + nf(n) + ' ردیف</button>';
  }

  /* ---- Export ---- */
  function csvCell(v) {
    var s = cellText(v);
    // جلوگیری از «تزریق فرمول» هنگام باز کردن در Excel (مقدارهای عددی منفی دست‌نخورده می‌مانند)
    if (/^[=+@]/.test(s) || /^-[^\d.]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function exportRows(rows, fmt, label) {
    var c = S.cur; if (!c) return;
    var date = new Date().toISOString().slice(0, 10), name = c.name + (label ? '-' + label : '') + '-' + date;
    if (fmt === 'csv') {
      var lines = [c.columns.map(csvCell).join(',')];
      rows.forEach(function (r) { lines.push(c.columns.map(function (col) { return csvCell(isMasked(c, r, col) ? MASK_STR : r[col]); }).join(',')); });
      downloadBlob(name + '.csv', '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    } else {
      var arr = rows.map(function (r) { var o = {}; c.columns.forEach(function (col) { o[col] = isMasked(c, r, col) ? MASK_STR : r[col]; }); return o; });
      downloadBlob(name + '.json', JSON.stringify(arr, null, 2), 'application/json');
    }
    toast(nf(rows.length) + ' ردیف خروجی گرفته شد (' + fmt.toUpperCase() + ').', 'ok');
    logAct('خروجی ' + fmt.toUpperCase() + ' از ' + c.name + ' (' + rows.length + ' ردیف)', 'info', 'download');
  }
  function openExportPop(anchor) {
    var c = S.cur; if (!c) return;
    var partial = c.loaded < c.total;
    var pop = openPopover(anchor, {
      width: 320, label: 'خروجی',
      html: '<div class="pop-head">' + ic('download', 16) + 'خروجی ردیف‌ها</div><div class="pop-body"><p style="margin:0 0 10px;font-size:12px;color:var(--text-2);line-height:1.9"><b style="color:var(--text)">' + nf(c.view.length) + '</b> ردیف نمایش‌داده‌شده' + (partial ? ' — ' + nf(c.total - c.loaded) + ' ردیف هنوز بارگذاری نشده؛ با «همه‌ی ردیف‌ها» ابتدا بارگذاری می‌شوند' : '') + '.</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-x="csv:view">' + ic('download') + 'CSV</button><button class="btn" data-x="json:view">' + ic('code') + 'JSON</button>' +
        (partial ? '<button class="btn" data-x="csv:all">CSV همه‌ی ردیف‌ها</button><button class="btn" data-x="json:all">JSON همه‌ی ردیف‌ها</button>' : '') + '</div>' +
        '<p style="margin:10px 0 0;font-size:10.8px;color:var(--text-3);line-height:1.8">مقادیر حساس (هش رمز، Token و …) در خروجی هرگز نوشته نمی‌شوند. برای پشتیبان کامل از «دانلود پشتیبان کامل» استفاده کنید.</p></div>'
    });
    pop.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-x]'); if (!b) return;
      var p = b.getAttribute('data-x').split(':'); pop.close();
      var go = function () { exportRows(c.view, p[0], c.filters.length ? 'filtered' : ''); };
      if (p[1] === 'all' && c.loaded < c.total) { toast('در حال بارگذاری همه‌ی ردیف‌ها…', 'info'); loadMore(true).then(go); } else go();
    });
  }
  function exportSelection(fmt) {
    var c = S.cur; if (!c) return;
    var go = function () {
      var rows = c.selAll ? c.view : c.view.filter(function (r) { return c.sel.has(rowKey(c, r)); });
      exportRows(rows, fmt, 'selected');
    };
    if (c.selAll && c.loaded < c.total) { toast('در حال بارگذاری همه‌ی ردیف‌ها…', 'info'); loadMore(true).then(go); } else go();
  }

  /* ---- حذف گروهی (با نمایش Impact تجمیعی) ---- */
  function impactAgg(c, keys, onProgress) {
    var agg = {}, done = 0, i = 0, failed = 0;
    return new Promise(function (resolve) {
      function next() {
        if (i >= keys.length) { if (done + failed >= keys.length) resolve({ agg: agg, failed: failed }); return; }
        var k = keys[i++];
        call('getDeleteImpact', { table: c.name, rowKey: k }).then(function (r) {
          (r.impacts || []).forEach(function (x) { var a = agg[x.table] = agg[x.table] || { count: 0, label: x.label, column: x.column }; a.count += x.count; });
        }).catch(function () { failed++; }).then(function () { done++; if (onProgress) onProgress(done, keys.length); if (done + failed >= keys.length + failed) { /* */ } next(); if (done >= keys.length) resolve({ agg: agg, failed: failed }); });
      }
      for (var w = 0; w < Math.min(6, keys.length); w++) next();
      if (!keys.length) resolve({ agg: agg, failed: 0 });
    });
  }

  function bulkDeleteFlow() {
    var c = S.cur; if (!c || c.readonly) return;
    var n = bulkCount(c);
    var keys = c.selAll ? c.rows.map(function (r) { return rowKey(c, r); }) : Array.from(c.sel);
    var sample = keys.slice(0, 60);
    var html = '<div class="modal-head"><h2><span class="danger-ic">' + ic('warn') + '</span>حذف ' + nf(n) + ' ردیف از «' + esc(tlabel(c.name)) + '»</h2><p>این عملیات قابل بازگشت نیست. سرور برای هر ردیف، <b>همه‌ی داده‌های وابسته‌اش در جدول‌های دیگر</b> را هم به‌طور خودکار حذف می‌کند.</p></div>' +
      '<div class="modal-body"><div id="bdImpact" class="impact-loading"><div class="sk-block" style="height:64px"></div><span style="font-size:11.5px;color:var(--text-3)" id="bdProg">در حال محاسبه‌ی تأثیر روی جدول‌های دیگر…</span></div>' +
      '<div class="typebox"><label for="bdType">برای تأیید، عبارت <code>حذف</code> را تایپ کنید:</label><input id="bdType" autocomplete="off" spellcheck="false" data-autofocus></div></div>' +
      '<div class="modal-foot"><button class="btn" data-no>انصراف</button><button class="btn danger solid" data-yes disabled>' + ic('trash') + 'حذف قطعی ' + nf(n) + ' ردیف</button></div>';
    var m = openModal({ html: html, size: 'lg' });
    var yes = m.el.querySelector('[data-yes]'), typed = m.el.querySelector('#bdType'), ready = false;
    function upd() { var ok = ready && typed.value.trim() === 'حذف'; yes.disabled = !ok; typed.classList.toggle('match', typed.value.trim() === 'حذف'); }
    typed.addEventListener('input', upd);
    m.el.querySelector('[data-no]').addEventListener('click', function () { m.close(); });
    impactAgg(c, sample, function (d, t) { var p = m.el.querySelector('#bdProg'); if (p) p.textContent = 'بررسی وابستگی‌ها… ' + fa(d) + ' از ' + fa(t); }).then(function (r) {
      if (!m.el.isConnected) return;
      var tabs = Object.keys(r.agg), total = tabs.reduce(function (s, t) { return s + r.agg[t].count; }, 0);
      var box = m.el.querySelector('#bdImpact');
      box.className = '';
      box.innerHTML = (tabs.length
        ? '<div class="impact-sum"><div class="hot"><b>' + nf(total) + '</b><span>ردیف وابسته' + (sample.length < n ? ' (در ' + fa(sample.length) + ' ردیف اول)' : '') + '</span></div><div><b>' + nf(tabs.length) + '</b><span>جدول درگیر</span></div></div>' +
          tabs.map(function (t) { return '<div class="impact-row"><div class="t"><div class="r1"><b>' + esc(tlabel(t)) + '</b><span class="pill warn">' + fa(r.agg[t].count) + ' سطر</span></div><div class="lbl">' + esc(r.agg[t].label) + '</div></div></div>'; }).join('')
        : '<div class="impact-none" style="padding:10px 0">' + ic('checkc', 30) + '<div>' + (r.failed ? 'بررسی همه‌ی وابستگی‌ها ممکن نشد.' : 'هیچ داده‌ی وابسته‌ای پیدا نشد.') + '</div></div>') +
        (sample.length < n ? '<div class="callout warn">' + ic('warn') + '<div>تأثیر فقط بر پایه‌ی ' + fa(sample.length) + ' ردیف اول از ' + nf(n) + ' محاسبه شد؛ بقیه هم با همین منطق حذف می‌شوند.</div></div>' : '');
      ready = true; upd();
    });
    yes.addEventListener('click', function () {
      yes.disabled = true; yes.classList.add('spinning');
      var payload = { table: c.name };
      if (c.selAll) { payload.allMatching = true; payload.search = c.search; } else payload.rowKeys = keys;
      call('deleteRowsBulk', payload).then(function (r) {
        m.close(true);
        toast(r.message, 'ok');
        logAct('حذف گروهی ' + nf(r.deletedCount) + ' ردیف از ' + c.name, 'bad', 'trash');
        if (S.cur === c) { c.sel.clear(); c.selAll = false; loadRows(); }
        refreshStatus();
      }).catch(function (e) { yes.disabled = false; yes.classList.remove('spinning'); fail(e); });
    });
  }

  /* ---- به‌روزرسانی گروهی یک فیلد (با updateRow برای هر ردیف؛ سقف ۵۰۰) ---- */
  function bulkUpdateFlow() {
    var c = S.cur; if (!c || c.readonly) return;
    if (c.selAll && c.loaded < c.total) { toast('برای به‌روزرسانی گروهی، ردیف‌ها را مستقیم انتخاب کنید (یا ابتدا «بارگذاری همه»).', 'warn'); return; }
    var keys = c.selAll ? c.rows.map(function (r) { return rowKey(c, r); }) : Array.from(c.sel);
    if (keys.length > 500) { toast('حداکثر ۵۰۰ ردیف در هر به‌روزرسانی گروهی مجاز است.', 'warn'); return; }
    var cand = c.order.filter(function (col) { return col !== c.pk && !SERVER_MASKED[col] && c.types[col] !== 'secret'; });
    if (!cand.length) { toast('ستون قابل‌ویرایشی وجود ندارد.', 'warn'); return; }
    var html = '<div class="modal-head"><h2><span class="info-ic">' + ic('diff') + '</span>به‌روزرسانی گروهی</h2><p>مقدار یک فیلد در <b>' + nf(keys.length) + '</b> ردیف انتخاب‌شده یکسان می‌شود.</p></div>' +
      '<div class="modal-body"><div class="field"><label for="buCol">فیلد</label><select class="select" id="buCol">' + cand.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field" style="margin-top:12px"><label for="buVal">مقدار جدید</label><div id="buValBox"></div></div>' +
      '<div class="callout warn" id="buSum"></div><div id="buProg" class="hidden" style="margin-top:12px"><div class="gauge"><i id="buBar"></i></div><div class="gauge-stats"><span id="buTxt"></span></div></div></div>' +
      '<div class="modal-foot"><button class="btn" data-no>انصراف</button><button class="btn primary" data-yes>' + ic('check') + 'اعمال روی ' + nf(keys.length) + ' ردیف</button></div>';
    var m = openModal({ html: html });
    var sel = m.el.querySelector('#buCol'), box = m.el.querySelector('#buValBox');
    function drawVal() {
      var col = sel.value, t = c.types[col];
      box.innerHTML = t === 'boolean' ? '<select class="select" id="buVal"><option value="true">true</option><option value="false">false</option></select>' : '<input class="input mono" id="buVal" dir="auto" spellcheck="false" data-autofocus>';
      sum();
    }
    function sum() { var v = m.el.querySelector('#buVal'); m.el.querySelector('#buSum').innerHTML = ic('warn') + '<div>فیلد <b class="mono">' + esc(sel.value) + '</b> در ' + nf(keys.length) + ' ردیف روی «<b class="mono">' + esc(v ? v.value : '') + '</b>» تنظیم می‌شود. مقدار خالی هم مجاز است.</div>'; }
    sel.addEventListener('change', drawVal); m.el.addEventListener('input', sum); drawVal();
    m.el.querySelector('[data-no]').addEventListener('click', function () { m.close(); });
    m.el.querySelector('[data-yes]').addEventListener('click', function () {
      var col = sel.value, raw = m.el.querySelector('#buVal').value;
      var yes = m.el.querySelector('[data-yes]'); yes.disabled = true; yes.classList.add('spinning');
      m.el.querySelector('#buProg').classList.remove('hidden');
      var i = 0, done = 0, bad = 0, sample = {};
      c.rows.forEach(function (r) { sample[rowKey(c, r)] = r; });
      function tick() { var p = Math.round(done / keys.length * 100); m.el.querySelector('#buBar').style.width = p + '%'; m.el.querySelector('#buTxt').textContent = fa(done) + ' از ' + fa(keys.length) + (bad ? ' · ' + fa(bad) + ' خطا' : ''); }
      function worker() {
        if (i >= keys.length) return Promise.resolve();
        var k = keys[i++], orig = sample[k] ? sample[k][col] : undefined;
        var data = {}; data[col] = coerce(orig, raw);
        return call('updateRow', { table: c.name, rowKey: k, data: data }).then(function () { done++; }, function () { bad++; done++; }).then(function () { tick(); return worker(); });
      }
      Promise.all([worker(), worker(), worker(), worker()]).then(function () {
        m.close(true);
        toast(bad ? fa(keys.length - bad) + ' ردیف به‌روز شد، ' + fa(bad) + ' ردیف ناموفق بود.' : nf(keys.length) + ' ردیف به‌روز شد.', bad ? 'warn' : 'ok');
        logAct('به‌روزرسانی گروهی ' + c.name + '.' + col + ' روی ' + (keys.length - bad) + ' ردیف', 'info', 'diff');
        if (S.cur === c) loadRows();
      });
    });
  }

  /* =========================================================================
   * ۱۳ — Storage & Health
   * ========================================================================= */
  function fetchStorageStats(force) {
    var host = $('storageWrap');
    if (!S.storage.data || force) host.innerHTML = '<div class="storage"><div class="sk-list" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div>';
    return call('getStorageStats', {}).then(function (res) {
      S.storage.data = res;
      if (S.mode === 'storage') renderStorageView();
    }).catch(function (e) {
      fail(e);
      if (S.mode === 'storage') host.innerHTML = stateHtml('warn', 'خواندن آمار فضا ممکن نشد', errMsg(e), '<button class="btn" data-st="refresh">' + ic('refresh') + 'تلاش دوباره</button>', 'bad');
    });
  }

  function openStorageView() {
    if (S.cur && S.cur.abort) S.cur.abort.abort();
    S.cur = null; S.trail = [];
    setMode('storage');
    renderCrumb(); renderSidebar(); closeMobileSidebar();
    if (S.storage.data) renderStorageView();
    fetchStorageStats(!S.storage.data);
  }

  function renderStorageView() {
    var d = S.storage.data, host = $('storageWrap');
    if (!d) return;
    var tables = d.tables || [];
    var totalRows = tables.reduce(function (s, t) { return s + (t.rowCount || 0); }, 0);
    var reclaim = tables.reduce(function (s, t) { return s + (t.freeBytes || 0); }, 0);
    var disk = d.disk;
    var diskPct = disk ? Math.round(disk.usedBytes / disk.totalBytes * 100) : 0;
    var diskTone = diskPct >= 90 ? 'danger' : diskPct >= 75 ? 'warn' : '';
    var st = S.status || {};
    var isMy = d.driver === 'mysql';

    var html = '<div class="st-top"><h2>' + ic('drive') + 'فضا و سلامت</h2><span class="chip">' + (isMy ? 'MariaDB' : 'فایل JSON') + '</span><span class="spacer"></span>' +
      '<button class="btn" data-st="refresh">' + ic('refresh') + '<span class="t">تازه‌سازی</span></button>' +
      '<button class="btn primary" data-st="opt-all">' + ic('broom') + '<span class="t">' + (isMy ? 'بهینه‌سازی همه' : 'فشرده‌سازی فایل') + '</span></button></div>';

    html += '<div class="st-cards">' +
      '<div class="st-card"><span class="lb">' + ic('database') + 'حجم دیتابیس</span><span class="vl">' + fmtBytes(d.totalBytes) + '</span><small>' + (d.filePath ? esc(d.filePath) : 'داده + ایندکس') + '</small></div>' +
      '<div class="st-card"><span class="lb">' + ic('table') + 'جدول‌ها / ردیف‌ها</span><span class="vl">' + nf(tables.length) + ' / ' + nf(totalRows) + '</span><small>مجموع همه‌ی جدول‌ها</small></div>' +
      '<div class="st-card' + (reclaim > 0 ? ' warn' : ' ok') + '"><span class="lb">' + ic('broom') + 'فضای قابل‌آزادسازی</span><span class="vl">' + fmtBytes(reclaim) + '</span><small>' + (reclaim > 0 ? 'با بهینه‌سازی قابل بازیابی است' : 'چیزی برای آزادسازی نیست') + '</small></div>' +
      '<div class="st-card ' + ((st.driver === 'mysql' && !st.connected) || st.fellBackToJson ? 'bad' : st.pendingWrites > 0 ? 'warn' : 'ok') + '"><span class="lb">' + ic('zap') + 'سلامت اتصال</span><span class="vl">' +
      ((st.driver === 'mysql' && !st.connected) || st.fellBackToJson ? 'قطع' : st.pendingWrites > 0 ? fa(st.pendingWrites) + ' در صف' : 'سالم') + '</span><small>' + (st.lastError ? esc(st.lastError) : 'نوشتارها همگام هستند') + '</small></div></div>';

    function gaugePanel(title, icon, used, quota, parts, note) {
      var pc = quota > 0 ? Math.min(100, Math.round(used / quota * 100)) : 0;
      var tn = pc >= 90 ? 'danger' : pc >= 75 ? 'warn' : '';
      return '<div class="st-panel"><h3>' + ic(icon, 15) + title + '<span class="spacer"></span>' + (quota > 0 ? '<b class="mono">' + fa(pc) + '٪</b>' : '') + '</h3>' +
        (quota > 0 ? '<div class="gauge ' + tn + '"><i style="width:' + pc + '%"></i></div>' : '') +
        '<div class="gauge-stats"><span>استفاده‌شده <b>' + fmtBytes(used) + '</b></span>' +
        (quota > 0 ? '<span>آزاد <b>' + fmtBytes(Math.max(0, quota - used)) + '</b></span><span>کل <b>' + fmtBytes(quota) + '</b></span>' : '') + '</div>' +
        (parts ? '<div class="gauge-stats" style="margin-top:6px;opacity:.8">' + parts + '</div>' : '') +
        (note ? '<p style="margin:8px 0 0;font-size:12px;color:var(--text-3)">' + note + '</p>' : '') + '</div>';
    }
    if (disk) {
      html += gaugePanel('دیسکِ سرویس', 'drive', disk.usedBytes, disk.quotaBytes,
        '<span>کد و وابستگی‌ها <b>' + fmtBytes(disk.codeBytes) + '</b></span><span>پوشه‌ی داده <b>' + fmtBytes(disk.dataBytes) + '</b></span><span>آپلودها <b>' + fmtBytes(disk.uploadBytes) + '</b></span>',
        'سقفِ دیسک از متغیرِ <span class="mono">DISK_QUOTA_GB</span> خوانده می‌شود (پیش‌فرض ۱)؛ پس از افزایشِ حجم، همین مقدار را تغییر دهید.');
      if (isMy) html += gaugePanel('فضایِ دیتابیس (MariaDB)', 'database', d.totalBytes || 0, disk.dbQuotaBytes, '',
        disk.dbQuotaBytes ? '' : 'برایِ نمایشِ درصد، سقفِ دیتابیس را در <span class="mono">DB_QUOTA_MB</span> بگذارید.');
    }

    // سهم هر گروه از حجم
    var gsum = {}, tot = 0;
    tables.forEach(function (t) { var g = groupOf(t.name); gsum[g.id] = (gsum[g.id] || 0) + (t.totalBytes || 0); tot += t.totalBytes || 0; });
    if (tot > 0) {
      var gs = GROUPS.filter(function (g) { return gsum[g.id]; }).sort(function (a, b) { return gsum[b.id] - gsum[a.id]; });
      html += '<div class="st-panel"><h3>' + ic('layers', 15) + 'سهم گروه‌ها از حجم</h3><div class="stack-bar" role="img" aria-label="سهم گروه‌ها از حجم">' +
        gs.map(function (g) { return '<i style="--g:' + g.color + ';width:' + (gsum[g.id] / tot * 100).toFixed(2) + '%" title="' + esc(g.label) + '"></i>'; }).join('') + '</div>' +
        '<div class="legend">' + gs.map(function (g) { return '<span style="--g:' + g.color + '">' + esc(g.label) + ' <b>' + fmtBytes(gsum[g.id]) + '</b></span>'; }).join('') + '</div></div>';
    }

    // جدول جزئیات
    var q = norm(S.storage.q);
    var list = tables.filter(function (t) { return !q || t.name.toLowerCase().indexOf(q) > -1 || tlabel(t.name).indexOf(S.storage.q.trim()) > -1; });
    var key = S.storage.sort;
    list = list.slice().sort(function (a, b) {
      if (key === 'name') return a.name.localeCompare(b.name);
      if (key === 'rows') return (b.rowCount || 0) - (a.rowCount || 0);
      if (key === 'free') return (b.freeBytes || 0) - (a.freeBytes || 0);
      return (b.totalBytes || 0) - (a.totalBytes || 0);
    });
    var max = list.reduce(function (m, t) { return Math.max(m, t.totalBytes || 0); }, 1);
    html += '<div class="st-tools"><label class="search-box">' + ic('search') + '<input type="search" id="stQ" placeholder="جستجوی جدول…" value="' + esc(S.storage.q) + '" aria-label="جستجوی جدول"></label>' +
      '<div class="seg" role="group" aria-label="مرتب‌سازی">' +
      [['size', 'حجم'], ['rows', 'ردیف'], ['free', 'آزادشدنی'], ['name', 'نام']].map(function (s) { return '<button data-st-sort="' + s[0] + '" aria-pressed="' + (key === s[0]) + '"' + (key === s[0] ? ' class="on"' : '') + '>' + s[1] + '</button>'; }).join('') + '</div></div>';
    html += '<div class="st-table-wrap"><table class="st-table"><thead><tr><th>جدول</th><th>ردیف</th><th>حجم</th><th>ایندکس</th><th>آزادشدنی</th><th>سهم</th><th></th></tr></thead><tbody>';
    if (!list.length) html += '<tr><td colspan="7" class="st-empty">جدولی یافت نشد</td></tr>';
    list.forEach(function (t) {
      var g = groupOf(t.name);
      var sysT = !!SYSTEM_TABLES[t.name];
      html += '<tr' + (sysT ? ' class="sys-row"' : ' data-open="' + esc(t.name) + '" tabindex="0"') + '><td class="nm"><span class="tl-ic" style="--g:' + g.color + '">' + ic(tableIcon(t.name), 14) + '</span>' + esc(tlabel(t.name)) + (sysT ? ' <span class="chip">سیستمی</span>' : '') + ' <small>' + esc(t.name) + '</small></td>' +
        '<td class="num">' + nf(t.rowCount) + '</td><td class="num strong">' + fmtBytes(t.totalBytes) + '</td><td class="num">' + (t.indexBytes ? fmtBytes(t.indexBytes) : '—') + '</td>' +
        '<td class="num' + (t.freeBytes > 0 ? ' warn' : '') + '">' + (t.freeBytes ? fmtBytes(t.freeBytes) : '—') + '</td>' +
        '<td class="barc"><div class="mini-bar" style="--g:' + g.color + '"><i style="width:' + Math.max(1, Math.round((t.totalBytes || 0) / max * 100)) + '%"></i></div></td>' +
        '<td>' + (t.optimizable ? '<button class="btn sm" data-opt="' + esc(t.name) + '">' + ic('broom', 13) + 'بهینه‌سازی</button>' : '') + '</td></tr>';
    });
    html += '</tbody></table></div>';
    var keepQ = document.activeElement && document.activeElement.id === 'stQ';
    host.innerHTML = '<div class="storage">' + html + '</div>';
    if (keepQ) { var i = $('stQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }

  function wireStorage() {
    var host = $('storageWrap');
    host.addEventListener('click', function (e) {
      var b = e.target.closest('[data-st]');
      if (b) {
        var a = b.getAttribute('data-st');
        if (a === 'refresh') fetchStorageStats(true).then(function () { return refreshStatus(); });
        else if (a === 'opt-all') runOptimize(null, b);
        return;
      }
      var s = e.target.closest('[data-st-sort]');
      if (s) { S.storage.sort = s.getAttribute('data-st-sort'); renderStorageView(); return; }
      var o = e.target.closest('[data-opt]');
      if (o) { e.stopPropagation(); runOptimize(o.getAttribute('data-opt'), o); return; }
      var r = e.target.closest('[data-open]');
      if (r) selectTable(r.getAttribute('data-open'));
    });
    host.addEventListener('keydown', function (e) {
      var r = e.target.closest && e.target.closest('tr[data-open]');
      if (r && e.key === 'Enter' && e.target === r) selectTable(r.getAttribute('data-open'));
    });
    host.addEventListener('input', debounce(function (e) {
      if (e.target.id === 'stQ') { S.storage.q = e.target.value; renderStorageView(); }
    }, 120));
  }

  /** بهینه‌سازی یک جدول (یا همه وقتی table=null). */
  function runOptimize(table, btn) {
    if (btn) { btn.disabled = true; btn.classList.add('spinning'); }
    var body = table ? { table: table } : {};
    return call('optimizeTable', body).then(function (r) {
      var msg = r.freedBytes > 0 ? fmtBytes(r.freedBytes) + ' فضا آزاد شد.' : 'اجرا شد؛ فضای قابل‌توجهی برای آزادسازی نبود.';
      toast((table ? 'جدول «' + tlabel(table) + '»: ' : 'همه‌ی جدول‌ها: ') + msg, 'ok');
      logAct('بهینه‌سازی ' + (table || 'همه‌ی جدول‌ها') + ' — ' + msg, 'ok', 'broom');
      return Promise.all([fetchStorageStats(true), refreshStatus()]);
    }).catch(fail).then(function () { if (btn) { btn.disabled = false; btn.classList.remove('spinning'); } });
  }

  /* =========================================================================
   * ۱۴ — Backup / Restore / Wipe / Truncate
   * ========================================================================= */
  function stamp() { var d = new Date(); function p(n) { return String(n).padStart(2, '0'); } return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); }

  function backupDownload(btn, quiet) {
    if (btn) { btn.disabled = true; btn.classList.add('spinning'); }
    return call('exportBackup', {}).then(function (res) {
      downloadBlob('hana-backup-' + stamp() + '.json', JSON.stringify({ exportedAt: res.exportedAt, data: res.data }), 'application/json');
      if (!quiet) toast('فایل پشتیبان کامل دانلود شد.', 'ok');
      logAct('دریافت پشتیبان کامل دیتابیس', 'ok', 'download');
    }).catch(function (e) { fail(e); throw e; }).then(function (v) { if (btn) { btn.disabled = false; btn.classList.remove('spinning'); } return v; },
      function (e) { if (btn) { btn.disabled = false; btn.classList.remove('spinning'); } throw e; });
  }

  var PRE_CHECK = '<label class="callout info" style="display:flex;gap:10px;align-items:center;cursor:pointer;margin-top:12px"><input type="checkbox" class="cb" id="cdPre" checked><span>پیش از اجرا، یک نسخه‌ی پشتیبان از وضعیت فعلی دانلود شود <b>(پیشنهادی)</b></span></label>';

  function restoreFromFile(file) {
    if (!file) return;
    if (file.size > 60 * 1024 * 1024) { toast('فایل بیش از حد بزرگ است (حداکثر ۶۰ مگابایت).', 'err'); return; }
    var rd = new FileReader();
    rd.onerror = function () { toast('خواندن فایل ممکن نشد.', 'err'); };
    rd.onload = function () {
      var j;
      try { j = JSON.parse(rd.result); } catch (e) { toast('فایل JSON معتبر نیست.', 'err'); return; }
      var data = j && j.data && typeof j.data === 'object' ? j.data : j;
      if (!data || typeof data !== 'object' || Array.isArray(data)) { toast('ساختار فایل پشتیبان معتبر نیست.', 'err'); return; }
      var names = Object.keys(data).filter(function (k) { return Array.isArray(data[k]); });
      if (!names.length) { toast('هیچ جدولی در فایل پیدا نشد.', 'err'); return; }
      var known = names.filter(function (n) { return S.tmap[n]; });
      var unknown = names.filter(function (n) { return !S.tmap[n]; });
      var rows = known.reduce(function (s, n) { return s + data[n].length; }, 0);
      var missing = S.tables.filter(function (t) { return names.indexOf(t.name) < 0; });
      var body = '<div class="callout danger">همه‌ی داده‌های فعلی <b>با محتوای این فایل جایگزین می‌شود</b> و این کار بازگشت‌پذیر نیست.</div>' +
        '<div class="sum-grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px">' +
        '<div class="st-card"><span class="lb">جدول معتبر</span><span class="vl">' + nf(known.length) + '</span></div>' +
        '<div class="st-card"><span class="lb">ردیف</span><span class="vl">' + nf(rows) + '</span></div>' +
        '<div class="st-card' + (unknown.length ? ' warn' : '') + '"><span class="lb">ناشناخته</span><span class="vl">' + nf(unknown.length) + '</span></div></div>' +
        (j.exportedAt ? '<p style="margin:10px 0 0;font-size:12px;color:var(--text-3)">زمان تهیه‌ی فایل: ' + esc(faDateTime(new Date(j.exportedAt))) + '</p>' : '') +
        (unknown.length ? '<p style="font-size:12px;color:var(--text-3)">جدول‌های نادیده‌گرفته‌شده: <span class="mono">' + esc(unknown.slice(0, 6).join(', ')) + (unknown.length > 6 ? '…' : '') + '</span></p>' : '') +
        (missing.length ? '<p style="font-size:12px;color:#fcd34d">' + fa(missing.length) + ' جدول فعلی در فایل نیست و خالی می‌شود.</p>' : '') + PRE_CHECK;
      confirmDialog({
        title: 'بازگردانی از فایل پشتیبان', tone: 'danger', icon: 'upload', body: body, typePhrase: RESTORE_PHRASE, hold: 1500,
        confirmLabel: 'بازنویسی دیتابیس', confirmIcon: 'upload', size: 'md',
        onConfirm: function () {
          var pre = document.getElementById('cdPre');
          var p = pre && pre.checked ? backupDownload(null, true) : Promise.resolve();
          return p.then(function () { return call('importBackup', { data: data, confirmText: RESTORE_PHRASE }); }).then(function (res) {
            toast(res.message || 'بازگردانی انجام شد.', 'ok', 5000);
            logAct('بازگردانی دیتابیس از «' + file.name + '»', 'warn', 'upload');
          });
        }
      }).then(function (ok) {
        if (!ok) return;
        S.storage.data = null;
        return call('getStatus', {}).then(function (res) { applyStatus(res, true); selectHome(); });
      }).catch(fail);
    };
    rd.readAsText(file);
  }

  /* ---------- پاک‌سازیِ سه‌حالته: کامل | حفظِ تنظیماتِ مهم | انتخابی ---------- */
  function wipeFlow() {
    var btn = $('wipeAllBtn'); if (btn) btn.disabled = true;
    call('getWipePlan', {}).then(openWipeWizard).catch(fail).then(function () { if (btn) btn.disabled = false; });
  }

  function openWipeWizard(plan) {
    var PH = { all: WIPE_PHRASE, keep: plan.phrases.keepImportant, custom: plan.phrases.custom };
    var st = { mode: 'keep', keepNews: false, keepClasses: false, sel: {}, grp: {}, q: '', backup: true, sweep: true, noteShown: false };
    var tmap = {}; plan.tables.forEach(function (t) { tmap[t.name] = t; });
    var MODES = [
      { id: 'all', icon: 'trash', tone: 'danger', title: 'پاکسازی کامل', tag: 'حالتِ فعلی', sub: 'همه‌چیز پاک می‌شود؛ فقط حسابِ مؤسس می‌ماند.' },
      { id: 'keep', icon: 'shield', tone: 'warn', title: 'حفظِ تنظیماتِ مهم', tag: 'پیشنهادی', sub: 'داده‌هایِ کاربران پاک می‌شود، اما توکن‌ها و رسانه‌ی صفحه‌ی اول می‌ماند.' },
      { id: 'custom', icon: 'sliders', tone: 'info', title: 'انتخابی', tag: 'دلخواه', sub: 'فهرستِ جدول‌ها را ببینید و هر کدام را خواستید پاک کنید.' }
    ];
    var KEEP_LIST = [
      ['users', 'حسابِ مؤسس (نام‌کاربری و رمز)'], ['wallet', 'توکن و تنظیماتِ درگاهِ پرداخت و شماره‌کارت'], ['message', 'توکنِ بله، ایتا، پیامک و ماتریسِ رویدادها'],
      ['bell', 'کلیدهایِ اعلانِ مرورگر (Push)'], ['image', 'رسانه و محتوایِ صفحه‌ی اول (هیرو، لوگو، عکسِ فضا، آمار)'], ['pen', 'مهرِ رسمی و امضایِ مؤسس'], ['sliders', 'تنظیماتِ عمومی (آدرسِ سامانه، گزارش‌ها)']
    ];
    var DROP_LIST = 'دانش‌آموزان، معلمان، مدیران، کلاس‌ها، مالی، پیام‌ها، آلبوم، حضور و غیاب، گزارش‌ها، امضاهایِ دیگران، لاگ‌ها و نشست‌ها';

    function selCount() { return Object.keys(st.sel).filter(function (k) { return st.sel[k]; }).length + Object.keys(st.grp).filter(function (k) { return st.grp[k]; }).length; }
    function selRows() { return Object.keys(st.sel).reduce(function (s, k) { return s + (st.sel[k] && tmap[k] ? tmap[k].rowCount : 0); }, 0); }
    function ready() { return st.mode !== 'custom' || selCount() > 0; }

    function modesHtml() {
      return '<div class="wz-modes" role="radiogroup" aria-label="حالتِ پاک‌سازی">' + MODES.map(function (m) {
        return '<button type="button" class="wz-mode ' + m.tone + (st.mode === m.id ? ' on' : '') + '" role="radio" aria-checked="' + (st.mode === m.id) + '" data-mode="' + m.id + '">' +
          '<span class="wz-ic">' + ic(m.icon) + '</span><span class="wz-tx"><b>' + m.title + '<em>' + m.tag + '</em></b><small>' + m.sub + '</small></span><i class="wz-dot" aria-hidden="true"></i></button>';
      }).join('') + '</div>';
    }

    function keepHtml() {
      return '<div class="wz-two"><div class="wz-box keep"><h4>' + ic('checkc') + 'می‌ماند</h4><ul>' + KEEP_LIST.map(function (k) { return '<li>' + ic(k[0]) + '<span>' + k[1] + '</span></li>'; }).join('') + '</ul></div>' +
        '<div class="wz-box drop"><h4>' + ic('trash') + 'پاک می‌شود</h4><p>' + DROP_LIST + '.</p>' +
        '<label class="wz-opt"><input type="checkbox" class="cb" data-keep="news"' + (st.keepNews ? ' checked' : '') + '><span>اخبار و اطلاعیه‌هایِ سایت هم بماند</span></label>' +
        '<label class="wz-opt"><input type="checkbox" class="cb" data-keep="classes"' + (st.keepClasses ? ' checked' : '') + '><span>کلاس‌ها هم بماند <small>(معلمِ هر کلاس خالی می‌شود)</small></span></label></div></div>';
    }
    function allHtml() {
      return '<div class="callout bad">' + ic('warn') + '<div>همه‌ی جدول‌ها خالی می‌شود و <b>فقط حساب‌هایِ مؤسس</b> می‌ماند. توکن‌هایِ پرداخت، بله، رسانه‌ی صفحه‌ی اول و بقیه‌ی تنظیمات هم <b>پاک می‌شود</b>. نشست‌ها پاک می‌شود و باید دوباره وارد شوید.</div></div>';
    }

    function rowHtml(t) {
      var on = !!st.sel[t.name], empty = !t.rowCount;
      var deps = (t.dependents || []).filter(function (d) { return tmap[d] && tmap[d].rowCount; });
      return '<label class="wz-row' + (on ? ' on' : '') + (empty ? ' empty' : '') + '" data-name="' + esc(t.name.toLowerCase() + ' ' + tlabel(t.name)) + '">' +
        '<input type="checkbox" class="cb" data-t="' + esc(t.name) + '"' + (on ? ' checked' : '') + '>' +
        '<span class="wz-nm"><b>' + esc(tlabel(t.name)) + '</b><code>' + esc(t.name) + '</code></span>' +
        (t.name === 'Users' ? '<small class="wz-hint">به‌جز مؤسس</small>' : '') + (t.name === 'Sessions' ? '<small class="wz-hint warn">خروج از سیستم</small>' : '') +
        (deps.length && on ? '<small class="wz-hint">+ ' + nf(deps.length) + ' وابسته</small>' : '') +
        '<span class="wz-cnt">' + (empty ? 'خالی' : nf(t.rowCount)) + '</span></label>';
    }
    function customHtml() {
      var q = st.q.trim().toLowerCase();
      var out = '<div class="wz-tools"><label class="search-box wz-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>' +
        '<input type="search" id="wzQ" placeholder="جستجو در فهرست…" autocomplete="off" value="' + esc(st.q) + '"></label>' +
        '<button type="button" class="btn sm" data-act="all">انتخابِ همه‌ی پُرها</button><button type="button" class="btn sm ghost" data-act="none">هیچ‌کدام</button></div><div class="wz-list">';
      // تنظیماتِ سیستم (گروه‌هایِ جدولِ Settings)
      var gs = plan.settingsGroups.filter(function (g) { return g.keyCount && (!q || (g.label + ' ' + g.desc).toLowerCase().indexOf(q) > -1); });
      if (gs.length) {
        out += '<section class="wz-grp"><header style="--gc:#f59e0b"><span>' + ic('sliders') + '</span><b>تنظیماتِ سیستم</b><small>توکن‌ها، رسانه‌ی صفحه‌ی اول و …</small></header>' +
          gs.map(function (g) {
            return '<label class="wz-row' + (st.grp[g.id] ? ' on' : '') + '"><input type="checkbox" class="cb" data-g="' + g.id + '"' + (st.grp[g.id] ? ' checked' : '') + '>' +
              '<span class="wz-nm"><b>' + esc(g.label) + (g.sensitive ? '<em class="wz-sens">حساس</em>' : '') + '</b><small>' + esc(g.desc) + '</small></span><span class="wz-cnt">' + nf(g.keyCount) + ' کلید</span></label>';
          }).join('') + '</section>';
      }
      GROUPS.forEach(function (g) {
        var list = plan.tables.filter(function (t) { return groupOf(t.name) === g && (!q || t.name.toLowerCase().indexOf(q) > -1 || tlabel(t.name).toLowerCase().indexOf(q) > -1); });
        if (!list.length) return;
        out += '<section class="wz-grp"><header style="--gc:' + g.color + '"><span>' + ic(g.icon) + '</span><b>' + esc(g.label) + '</b><small>' + nf(list.length) + ' جدول</small></header>' + list.map(rowHtml).join('') + '</section>';
      });
      if (out.indexOf('wz-grp') < 0) out += '<div class="empty-note">موردی پیدا نشد.</div>';
      out += '</div><div class="wz-sum" id="wzSum"></div>';
      return out;
    }

    function optsHtml() {
      return '<div class="wz-opts"><label class="wz-opt"><input type="checkbox" class="cb" id="wzBackup"' + (st.backup ? ' checked' : '') + '><span>پیش از اجرا، یک نسخه‌ی پشتیبان دانلود شود <b>(پیشنهادی)</b></span></label>' +
        '<label class="wz-opt"><input type="checkbox" class="cb" id="wzSweep"' + (st.sweep ? ' checked' : '') + '><span>فایل‌هایِ آپلودیِ بی‌صاحب (عکس‌ها و رسیدهایِ باقی‌مانده) هم پاک شود' +
        (plan.uploads.count ? ' <small>— ' + nf(plan.uploads.count) + ' فایل، ' + (plan.uploads.bytes >= 1048576 ? nf(Math.round(plan.uploads.bytes / 104857.6) / 10) + ' مگابایت' : nf(Math.max(1, Math.round(plan.uploads.bytes / 1024))) + ' کیلوبایت') + '</small>' : '') + '</span></label>' +
        '<p class="wz-note">' + ic('info') + 'پیش از هر پاک‌سازی، سرور خودش هم یک نسخه‌ی ایمنی در پوشه‌ی <code>backups</code> کنارِ دیتابیس ذخیره می‌کند.</p></div>';
    }

    var html =
      '<div class="modal-head"><h2><span class="danger-ic">' + ic('broom') + '</span>پاک‌سازیِ داده‌ها</h2><p>یکی از سه حالت را انتخاب کنید؛ پیش از اجرا دقیقاً می‌بینید چه چیزی پاک و چه چیزی حفظ می‌شود.</p></div>' +
      '<div class="modal-body wz-body">' + modesHtml() + '<div id="wzPanel"></div><div id="wzOpts">' + optsHtml() + '</div>' +
        '<div class="typebox"><label for="wzType">برای تأییدِ نهایی، این عبارت را دقیقاً تایپ کنید: <code id="wzPhrase"></code></label><input id="wzType" type="text" autocomplete="off" spellcheck="false" dir="rtl"></div></div>' +
      '<div class="modal-foot"><button class="btn" data-no>انصراف</button><button class="btn danger solid holdbtn" data-yes disabled><i class="fill"></i><span id="wzYes"></span></button></div>';

    var done = false;
    var m = openModal({ html: html, size: 'lg', onClose: function () { if (!done) done = true; } });
    var el = m.el, panel = el.querySelector('#wzPanel'), yes = el.querySelector('[data-yes]'), typed = el.querySelector('#wzType');

    function syncConfirm() {
      var ok = typed.value.trim() === PH[st.mode] && ready();
      yes.disabled = !ok; typed.classList.toggle('match', typed.value.trim() === PH[st.mode]);
    }
    function renderSum() {
      var s = el.querySelector('#wzSum'); if (!s) return;
      var n = selCount();
      s.innerHTML = n ? '<b>' + nf(n) + '</b> مورد انتخاب شده' + (selRows() ? ' — حدودِ <b>' + nf(selRows()) + '</b> ردیف' : '') : 'هیچ موردی انتخاب نشده است.';
      s.classList.toggle('on', !!n);
    }
    function renderPanel() {
      panel.innerHTML = st.mode === 'all' ? allHtml() : st.mode === 'keep' ? keepHtml() : customHtml();
      if (st.mode === 'custom') renderSum();
      el.querySelector('#wzPhrase').textContent = PH[st.mode];
      var label = st.mode === 'all' ? 'پاکسازیِ کامل' : st.mode === 'keep' ? 'پاک‌سازی و حفظِ تنظیمات' : 'پاک‌کردنِ موارد انتخابی';
      el.querySelector('#wzYes').innerHTML = ic('trash') + 'نگه دارید: ' + label;
      Array.prototype.forEach.call(el.querySelectorAll('.wz-mode'), function (b) { var on = b.getAttribute('data-mode') === st.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      syncConfirm();
    }
    function setT(name, on, auto) {
      st.sel[name] = on;
      if (on && !auto) {
        var added = [];
        ((tmap[name] && tmap[name].dependents) || []).forEach(function (d) { if (tmap[d] && tmap[d].rowCount && !st.sel[d]) { st.sel[d] = true; added.push(tlabel(d)); } });
        if (added.length) toast('جدول‌هایِ وابسته هم انتخاب شد: ' + added.slice(0, 4).join('، ') + (added.length > 4 ? ' و …' : '') + ' (در صورتِ نیاز تیکشان را بردارید)', 'info', 4500);
      }
    }
    el.addEventListener('click', function (e) {
      var mb = e.target.closest('.wz-mode'); if (mb) { st.mode = mb.getAttribute('data-mode'); typed.value = ''; renderPanel(); return; }
      var a = e.target.closest('[data-act]');
      if (a) {
        var all = a.getAttribute('data-act') === 'all';
        plan.tables.forEach(function (t) { st.sel[t.name] = all && t.rowCount > 0 && t.name !== 'Sessions'; });
        plan.settingsGroups.forEach(function (g) { st.grp[g.id] = false; });
        var keepQ = st.q; renderPanel(); st.q = keepQ;
      }
    });
    el.addEventListener('change', function (e) {
      var t = e.target;
      if (t.hasAttribute('data-t')) { setT(t.getAttribute('data-t'), t.checked); var q = st.q; renderPanel(); st.q = q; var qi = el.querySelector('#wzQ'); if (qi) qi.value = q; }
      else if (t.hasAttribute('data-g')) { st.grp[t.getAttribute('data-g')] = t.checked; t.closest('.wz-row').classList.toggle('on', t.checked); renderSum(); syncConfirm(); }
      else if (t.hasAttribute('data-keep')) { if (t.getAttribute('data-keep') === 'news') st.keepNews = t.checked; else st.keepClasses = t.checked; }
      else if (t.id === 'wzBackup') st.backup = t.checked;
      else if (t.id === 'wzSweep') st.sweep = t.checked;
    });
    el.addEventListener('input', function (e) {
      if (e.target.id === 'wzQ') {
        st.q = e.target.value; var pos = e.target.selectionStart;
        var wrap = el.querySelector('.wz-list'); var tmp = document.createElement('div'); tmp.innerHTML = customHtml();
        wrap.replaceWith(tmp.querySelector('.wz-list')); renderSum(); void pos;
      }
    });
    typed.addEventListener('input', syncConfirm);
    el.querySelector('[data-no]').addEventListener('click', function () { m.close(); });

    function go() {
      if (yes.disabled || done) return;
      yes.disabled = true; yes.classList.add('spinning');
      var mode = st.mode;
      var p = st.backup ? backupDownload(null, true) : Promise.resolve();
      p.then(function () {
        var phrase = PH[mode];
        if (mode === 'all') return call('wipeAllKeepFounder', { confirmText: phrase, sweepFiles: st.sweep });
        if (mode === 'keep') return call('wipeData', { mode: 'keepImportant', confirmText: phrase, sweepFiles: st.sweep, keep: { news: st.keepNews, classes: st.keepClasses } });
        return call('wipeData', {
          mode: 'custom', confirmText: phrase, sweepFiles: st.sweep,
          tables: Object.keys(st.sel).filter(function (k) { return st.sel[k]; }),
          settingsGroups: Object.keys(st.grp).filter(function (k) { return st.grp[k]; })
        });
      }).then(function (res) {
        done = true; m.close(true);
        toast(res.message || 'پاک‌سازی انجام شد.', 'ok', 7000);
        logAct('پاک‌سازیِ داده‌ها (' + (mode === 'all' ? 'کامل' : mode === 'keep' ? 'با حفظِ تنظیمات' : 'انتخابی') + ')', 'warn', 'trash');
        var out = mode !== 'custom' || res.loggedOut;
        if (out) {
          ['token', 'hana_in'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e2) { /* ignore */ } });
          try { sessionStorage.removeItem('dbVaultToken'); } catch (e3) { /* ignore */ }
          setTimeout(function () { window.location.href = '/'; }, 2200);
        } else {
          S.storage.data = null;
          return call('getStatus', {}).then(function (r2) { applyStatus(r2, true); selectHome(); });
        }
      }).catch(function (err) { yes.classList.remove('spinning'); syncConfirm(); fail(err); m.shake(); });
    }
    bindHold(yes, 2000, go);
    renderPanel();
  }

  function truncateFlow() {
    var c = S.cur; if (!c) return;
    if (c.name === 'Users') { toast('جدول کاربران را نمی‌توان خالی کرد؛ برای پاک‌سازی از «پاکسازی کامل» استفاده کنید.', 'warn', 5000); return; }
    var name = c.name;
    confirmDialog({
      title: 'خالی‌کردن جدول «' + tlabel(name) + '»', tone: 'danger', icon: 'trash', typePhrase: name, hold: 1500,
      typeLabel: 'برای تأیید، نام انگلیسی جدول را دقیقاً تایپ کنید:',
      desc: 'همه‌ی <b>' + nf(c.total) + '</b> ردیف این جدول حذف می‌شود.',
      body: '<div class="callout danger">این عملیات بازگشت‌پذیر نیست و ردیف‌های وابسته در جدول‌های دیگر را اصلاح نمی‌کند.</div>' +
        (name === 'Sessions' ? '<div class="callout warn" style="margin-top:10px">با خالی‌کردن نشست‌ها، همه‌ی کاربران (از جمله شما) از سیستم خارج می‌شوند.</div>' : ''),
      confirmLabel: 'خالی کن',
      onConfirm: function () { return call('truncateTable', { table: name, confirmTable: name }).then(function (r) { toast(r.message || 'جدول خالی شد.', 'ok'); logAct('خالی‌کردن جدول ' + name, 'bad', 'trash'); }); }
    }).then(function (ok) {
      if (!ok) return;
      refreshStatus();
      if (S.cur && S.cur.name === name) selectTable(name);
    });
  }

  /* =========================================================================
   * ۱۵ — Activity، Shortcuts، Command Palette، کیبورد سراسری
   * ========================================================================= */
  function renderActivity() {
    var d = S.actDrawer; if (!d) return;
    var a = S.activity;
    var map = { ok: 'ok', err: 'bad', bad: 'bad', warn: 'warn', info: 'info' };
    d.setTitle('گزارش فعالیت نشست', fa(a.length) + ' رویداد (فقط در همین نشست؛ با بستن صفحه پاک می‌شود)');
    d.body.innerHTML = a.length ? a.map(function (x) {
      return '<div class="act-item"><span class="act-dot ' + (map[x.tone] || 'info') + '">' + ic(x.icon) + '</span><div class="tx">' + esc(x.text) + '<small>' + esc(faTime(x.t)) + '</small></div></div>';
    }).join('') : stateHtml('activity', 'هنوز فعالیتی ثبت نشده', 'تغییرات، خروجی‌ها و عملیات حساس این نشست اینجا نمایش داده می‌شود.');
  }
  function openActivity() {
    if (S.actDrawer) { S.actDrawer.close(); return; }
    var d = openDrawer({ title: 'گزارش فعالیت نشست', icon: 'activity', body: '', noFocus: false, onClose: function () { S.actDrawer = null; },
      foot: '<button class="btn" id="actClear">' + ic('trash') + 'پاک‌کردن</button><button class="btn" id="actExport">' + ic('download') + 'دریافت JSON</button>' });
    S.actDrawer = d;
    renderActivity();
    d.el.querySelector('#actClear').addEventListener('click', function () { S.activity = []; var b = $('activityBadge'); if (b) b.classList.add('hidden'); renderActivity(); });
    d.el.querySelector('#actExport').addEventListener('click', function () {
      downloadBlob('hana-activity-' + stamp() + '.json', JSON.stringify(S.activity.map(function (x) { return { time: x.t.toISOString(), text: x.text, tone: x.tone }; }), null, 2), 'application/json');
    });
  }

  var SHORTCUTS = [
    ['عمومی', [['Ctrl K', 'پالت فرمان'], ['?', 'راهنمای میانبرها'], ['Esc', 'بستن بالاترین لایه'], ['g ، h', 'خانه'], ['g ، s', 'فضا و سلامت'], ['g ، l', 'گزارش فعالیت'], ['g ، t', 'جستجوی جدول‌ها']]],
    ['جدول', [['/', 'جستجوی ردیف‌ها'], ['n', 'ردیف جدید'], ['f', 'فیلتر پیشرفته'], ['g ، r', 'بارگذاری دوباره'], ['j / ↓', 'ردیف بعدی'], ['k / ↑', 'ردیف قبلی'], ['Home / End', 'اولین / آخرین ردیف'], ['x', 'انتخاب ردیف'], ['Ctrl A', 'انتخاب همه‌ی نتایج'], ['Enter', 'Quick Look'], ['e', 'ویرایش درجا'], ['Del', 'حذف (با بررسی وابستگی)']]],
    ['ویرایش', [['Enter', 'ذخیره‌ی سلول'], ['Esc', 'لغو ویرایش'], ['Ctrl S', 'ذخیره (فرم یا سلول)']]]
  ];
  function openShortcuts() {
    var html = '<div class="modal-head"><h2><span class="info-ic">' + ic('kbd') + '</span>میانبرهای صفحه‌کلید</h2></div><div class="modal-body"><div class="sk-cols">' +
      SHORTCUTS.map(function (g) {
        return '<div class="sk-group">' + g[0] + '</div>' + g[1].map(function (s) {
          var keys = s[0].split(' ').filter(Boolean).map(function (k) { return k === '،' ? '<span class="then">سپس</span>' : k === '/' && s[0].indexOf(' / ') > -1 ? '<span class="then">یا</span>' : '<kbd>' + esc(k) + '</kbd>'; }).join('');
          return '<div class="sk-line"><span>' + s[1] + '</span><span class="keys">' + keys + '</span></div>';
        }).join('');
      }).join('') + '</div></div><div class="modal-foot"><button class="btn" data-no>بستن</button></div>';
    var m = openModal({ html: html, size: 'lg', label: 'میانبرها' });
    m.el.querySelector('[data-no]').addEventListener('click', function () { m.close(); });
  }

  function cmdItems() {
    var items = [];
    var need = !!S.cur && S.mode === 'table';
    items.push({ g: 'ناوبری', lb: 'خانه', ic: 'database', run: selectHome, kw: 'home' });
    items.push({ g: 'ناوبری', lb: 'فضا و سلامت', ic: 'drive', run: openStorageView, kw: 'storage health disk' });
    items.push({ g: 'ناوبری', lb: 'گزارش فعالیت', ic: 'activity', run: openActivity, kw: 'activity log' });
    items.push({ g: 'ناوبری', lb: 'میانبرهای صفحه‌کلید', ic: 'kbd', run: openShortcuts, kw: 'shortcuts help' });
    if (need) {
      items.push({ g: 'جدول فعلی', lb: 'ردیف جدید', ic: 'plus', kb: 'n', run: function () { openRowForm({ mode: 'new' }); }, kw: 'add new' });
      items.push({ g: 'جدول فعلی', lb: 'فیلتر پیشرفته', ic: 'filter', kb: 'f', run: function () { $('filterBtn').click(); }, kw: 'filter' });
      items.push({ g: 'جدول فعلی', lb: 'ساختار جدول (Schema)', ic: 'code', run: openSchema, kw: 'schema columns' });
      items.push({ g: 'جدول فعلی', lb: 'تازه‌سازی داده‌ها', ic: 'refresh', run: function () { $('refreshBtn').click(); }, kw: 'reload refresh' });
      items.push({ g: 'جدول فعلی', lb: 'خروجی CSV', ic: 'download', run: function () { exportSelection('csv'); }, kw: 'export csv' });
      items.push({ g: 'جدول فعلی', lb: 'خروجی JSON', ic: 'download', run: function () { exportSelection('json'); }, kw: 'export json' });
    }
    items.push({ g: 'سیستم', lb: 'دریافت پشتیبان کامل', ic: 'download', run: function () { backupDownload(); }, kw: 'backup' });
    items.push({ g: 'سیستم', lb: 'جمع‌کردن / بازکردن سایدبار', ic: 'sidebar', run: function () { toggleSidebar(); }, kw: 'sidebar' });
    items.push({ g: 'سیستم', lb: 'تراکم: فشرده / راحت', ic: 'grid', run: function () { setDensity(S.density === 'compact' ? 'comfortable' : 'compact'); }, kw: 'density' });
    items.push({ g: 'سیستم', lb: 'قفل‌کردن پنل', ic: 'lock', run: function () { lockApp('پنل قفل شد.'); }, kw: 'lock' });
    S.tables.forEach(function (t) {
      var g = groupOf(t.name);
      items.push({ g: 'جدول‌ها', lb: tlabel(t.name), sm: t.name, ic: tableIcon(t.name), color: g.color, cnt: nf(t.rowCount), run: function () { selectTable(t.name); }, kw: t.name });
    });
    return items;
  }

  function openPalette() {
    if (!S.vault) return;
    var all = cmdItems(), shown = [], idx = 0;
    var html = '<div class="cmdk-box" role="dialog" aria-modal="true" aria-label="پالت فرمان"><div class="cmdk-in">' + ic('search') +
      '<input type="text" id="cmdkIn" placeholder="جدول یا فرمان را جستجو کنید…" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="cmdkList"><kbd>Esc</kbd></div>' +
      '<div class="cmdk-list" id="cmdkList" role="listbox"></div>' +
      '<div class="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> حرکت</span><span><kbd>Enter</kbd> اجرا</span><span><kbd>Esc</kbd> بستن</span></div></div>';
    var m = openModal({ html: html, raw: true, cls: 'cmdk-overlay', label: 'پالت فرمان' });
    var inp = m.el.querySelector('#cmdkIn'), list = m.el.querySelector('#cmdkList');
    function score(it, q) {
      var s = (it.lb + ' ' + (it.sm || '') + ' ' + (it.kw || '')).toLowerCase();
      var i = s.indexOf(q); if (i < 0) return -1;
      return (it.lb.toLowerCase().indexOf(q) === 0 ? 0 : i === 0 ? 1 : 2) * 100 + i;
    }
    function paint() {
      var q = norm(inp.value);
      shown = q ? all.map(function (it) { return { it: it, s: score(it, q) }; }).filter(function (x) { return x.s >= 0; }).sort(function (a, b) { return a.s - b.s; }).map(function (x) { return x.it; }) : all;
      idx = clamp(idx, 0, Math.max(0, shown.length - 1));
      if (!shown.length) { list.innerHTML = '<div class="cmdk-empty">نتیجه‌ای پیدا نشد</div>'; return; }
      var last = '', h = '';
      shown.forEach(function (it, i) {
        if (it.g !== last) { last = it.g; h += '<div class="cmdk-group" role="presentation">' + esc(it.g) + '</div>'; }
        h += '<button class="cmdk-item' + (i === idx ? ' on' : '') + '" role="option" aria-selected="' + (i === idx) + '" data-i="' + i + '"' + (it.color ? ' style="--g:' + it.color + '"' : '') + '><span class="ic">' + ic(it.ic) + '</span>' +
          '<span class="lb">' + hl(it.lb, q) + (it.sm ? '<small>' + hl(it.sm, q) + '</small>' : '') + '</span>' +
          (it.cnt ? '<span class="mono" style="color:var(--text-3);font-size:11px">' + it.cnt + '</span>' : '') + (it.kb ? '<span class="kb"><kbd>' + it.kb + '</kbd></span>' : '') + '</button>';
      });
      list.innerHTML = h;
      var on = list.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    }
    function run(i) { var it = shown[i]; if (!it) return; m.close(); setTimeout(it.run, 60); }
    inp.addEventListener('input', function () { idx = 0; paint(); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(shown.length - 1, idx + 1); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(0, idx - 1); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(idx); }
    });
    list.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b) run(+b.getAttribute('data-i')); });
    list.addEventListener('mousemove', function (e) { var b = e.target.closest('[data-i]'); if (b && +b.getAttribute('data-i') !== idx) { idx = +b.getAttribute('data-i'); var o = list.querySelector('.on'); if (o) { o.classList.remove('on'); o.setAttribute('aria-selected', 'false'); } b.classList.add('on'); b.setAttribute('aria-selected', 'true'); } });
    paint();
  }

  /* ---- کیبورد سراسری ---- */
  var gPending = 0;
  function typing(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  function onKey(e) {
    if (!S.vault || !$('vaultGate').classList.contains('hidden')) return;
    var k = e.key, mod = e.ctrlKey || e.metaKey;
    if (mod && (k === 'k' || k === 'K')) { e.preventDefault(); if (!LAYERS.length) openPalette(); return; }
    if (mod && (k === 's' || k === 'S')) {
      e.preventDefault();
      if (S.formSave) S.formSave(); else if (S.cur && S.cur.editKey) saveInline();
      return;
    }
    if (k === 'Escape') {
      if (closeTopLayer()) { e.preventDefault(); return; }
      var c0 = S.cur;
      if (c0 && S.mode === 'table') {
        if (c0.editKey) { cancelEdit(); return; }
        if (c0.sel.size || c0.selAll) { clearSel(); return; }
      }
      if (typing(e.target)) e.target.blur();
      return;
    }
    if (mod && (k === 'a' || k === 'A') && !typing(e.target) && S.cur && S.mode === 'table' && !LAYERS.length) { e.preventDefault(); selectAllView(true); return; }
    if (mod || e.altKey || LAYERS.length || typing(e.target)) return;
    if (e.target.closest && e.target.closest('#dbSidebar')) { if (k !== '/' && k !== '?') return; }

    if (gPending && Date.now() - gPending < 1200) {
      gPending = 0;
      var kk = k.toLowerCase();
      if (kk === 'h') { e.preventDefault(); selectHome(); }
      else if (kk === 's') { e.preventDefault(); openStorageView(); }
      else if (kk === 'l') { e.preventDefault(); openActivity(); }
      else if (kk === 't') { e.preventDefault(); if ($('shell').classList.contains('collapsed')) toggleSidebar(true); $('tableFilterInput').focus(); }
      else if (kk === 'r' && S.cur && S.mode === 'table') { e.preventDefault(); $('refreshBtn').click(); }
      return;
    }
    if (k === 'g') { gPending = Date.now(); return; }
    if (k === '?') { e.preventDefault(); openShortcuts(); return; }
    if (k === '/') {
      e.preventDefault();
      if (S.mode === 'table') { $('rowSearchInput').focus(); $('rowSearchInput').select(); } else $('tableFilterInput').focus();
      return;
    }
    var c = S.cur;
    if (!c || S.mode !== 'table') return;
    if (k === 'n') { e.preventDefault(); openRowForm({ mode: 'new' }); }
    else if (k === 'f') { e.preventDefault(); $('filterBtn').click(); }
    else if (k === 'j' || k === 'ArrowDown') { e.preventDefault(); moveFocus(1); }
    else if (k === 'k' || k === 'ArrowUp') { e.preventDefault(); moveFocus(-1); }
    else if (k === 'Home') { e.preventDefault(); if (c.view.length) setFocus(0, true); }
    else if (k === 'End') { e.preventDefault(); if (c.view.length) setFocus(c.view.length - 1, true); }
    else if (k === 'x' && c.focus > -1) { e.preventDefault(); toggleSel(c.focus, !c.sel.has(rowKey(c, c.view[c.focus])), false); }
    else if (k === 'Enter' && c.focus > -1) { e.preventDefault(); rowAction('ql', c.focus); }
    else if (k === 'e' && c.focus > -1) { e.preventDefault(); rowAction('edit', c.focus); }
    else if (k === 'Delete' || k === 'Backspace') {
      if (c.sel.size || c.selAll) { e.preventDefault(); bulkDeleteFlow(); }
      else if (c.focus > -1 && c.view[c.focus]) { e.preventDefault(); deleteFlow(rowKey(c, c.view[c.focus])); }
    }
  }

  /* =========================================================================
   * ۱۶ — Boot
   * ========================================================================= */
  function wireGate() {
    $('vaultForm').addEventListener('submit', submitVault);
    var pw = $('vaultPassword');
    $('vaultToggle').addEventListener('click', function () {
      var show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      this.setAttribute('aria-pressed', String(show)); this.setAttribute('aria-label', show ? 'پنهان‌کردن رمز عبور' : 'نمایش رمز عبور');
      this.innerHTML = ic(show ? 'eyeoff' : 'eye'); pw.focus();
    });
    function caps(e) { if (e.getModifierState) $('vaultCaps').classList.toggle('hidden', !e.getModifierState('CapsLock')); }
    pw.addEventListener('keydown', caps); pw.addEventListener('keyup', caps);
    pw.addEventListener('blur', function () { $('vaultCaps').classList.add('hidden'); });
    pw.addEventListener('input', function () { vaultMsg(''); $('vaultCard').classList.remove('denied'); });
  }

  function wireTopbar() {
    $('cmdkBtn').addEventListener('click', openPalette);
    $('activityBtn').addEventListener('click', openActivity);
    $('storageNavBtn').addEventListener('click', openStorageView);
    $('connPill').addEventListener('click', openStorageView);
    $('shortcutsBtn').addEventListener('click', openShortcuts);
    $('lockVaultBtn').addEventListener('click', function () { lockApp('پنل قفل شد؛ برای ورود دوباره رمز را وارد کنید.'); });
    $('crumb').addEventListener('click', function (e) {
      var b = e.target.closest('[data-crumb]'); if (!b) return;
      var v = b.getAttribute('data-crumb');
      if (v === 'home') selectHome(); else gotoTrail(+v);
    });
    $('backupBtnSidebar').addEventListener('click', function () { backupDownload(this).catch(function () { /* خطا قبلاً نمایش داده شد */ }); });
    $('restoreBtn').addEventListener('click', function () { $('restoreFile').click(); });
    $('restoreFile').addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; restoreFromFile(f); });
    $('wipeAllBtn').addEventListener('click', wipeFlow);
  }

  function wireLifecycle() {
    document.addEventListener('keydown', onKey);
    var touch = function () { S.lastInput = Date.now(); };
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, touch, { passive: true }); });
    setInterval(function () {
      if (S.vault && Date.now() - S.lastInput > IDLE_LOCK_MS) lockApp('به‌دلیل ' + fa(Math.round(IDLE_LOCK_MS / 60000)) + ' دقیقه بی‌فعالیتی، ولت قفل شد.');
    }, 30000);
    setInterval(function () { if (!document.hidden && S.vault) refreshStatus(); }, STATUS_POLL_MS);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && S.vault) refreshStatus(); });
    window.addEventListener('resize', debounce(function () { if (!isMobile()) closeMobileSidebar(); }, 150));
  }

  function boot() {
    if (!S.token) { window.location.href = '/'; return; }
    HOME_HTML = $('gridWrap').innerHTML;
    S.sbCollapsed = !!store.get('dbadmin.sbCollapsed', false);
    S.groupsClosed = store.get('dbadmin.groupsClosed', {}) || {};
    S.density = store.get('dbadmin.density', 'comfortable');
    if (S.sbCollapsed && !isMobile()) $('shell').classList.add('collapsed');
    $('sidebarToggle').setAttribute('aria-expanded', String(!(S.sbCollapsed && !isMobile())));
    setDensity(S.density, true);

    wireGate(); wireSidebar(); wireGrid(); wireToolbar(); wireStorage(); wireTopbar(); wireLifecycle();
    setMode('home'); renderCrumb();

    if (S.vault) {
      // نشست ولت از قبل در همین تب باز بوده (مثلاً Refresh)
      api('getStatus', {}).then(function (res) {
        if (res && res.success) {
          $('vaultGate').classList.add('hidden'); $('appRoot').classList.remove('hidden');
          return enterApp(res);
        }
        showGate();
      }).catch(function (e) { if (!e || !e.handled) showGate(); });
    } else showGate();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
