/* ==========================================================================
   app-page.js — صفحه‌ی /app و بخش «اپلیکیشن» در صفحه‌ی اول
   • عکس‌های واقعیِ برنامه (public/images/app/*.jpg) اگر موجود باشند جایگزینِ صفحه‌ی پیش‌فرضِ گوشی می‌شوند.
   • تشخیصِ دستگاه، تب‌ها، دکمه‌ی دانلودِ APK (وضعیت از /app-info.json)، نصبِ وب‌اپ (PWA/iOS)،
     راهنمای استفاده‌ی تعاملی. بدونِ وابستگی؛ CSP-safe (بدونِ inline handler).
   ========================================================================== */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var faDigits = function (v) { return String(v).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); };

  /* ---------- عکس‌های برنامه: فقط اگر واقعاً وجود داشته باشند نمایش داده می‌شوند ---------- */
  $$('img[data-shot]').forEach(function (img) {
    var src = img.getAttribute('data-shot'), probe = new Image();
    probe.onload = function () { img.src = src; var box = img.closest('[data-shot-box]'); if (box) box.classList.add('has-shot'); };
    probe.src = src;
  });

  /* ---------- toast ---------- */
  var toastEl = $('#xaToast'), toastT;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 4200);
  }

  /* ---------- وضعیتِ فایلِ اندروید ---------- */
  var info = { android: { available: false } };
  var ua = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/i.test(ua);

  function applyInfo() {
    var a = info.android || {}, btn = $('#dlAndroid'), small = $('#dlSmall');
    if (btn) {
      btn.setAttribute('data-state', a.available ? 'ok' : 'missing');
      if (small) small.textContent = a.available
        ? 'فایل APK' + (a.version ? ' · نسخه ' + faDigits(a.version) : '') + (a.sizeMB ? ' · ' + faDigits(a.sizeMB) + ' مگابایت' : '')
        : 'فایل به‌زودی بارگذاری می‌شود';
    }
    $$('[data-apk-size]').forEach(function (el) {
      el.textContent = a.available ? ('فایل APK' + (a.sizeMB ? ' · ' + faDigits(a.sizeMB) + ' مگابایت' : '')) : 'اندروید · به‌زودی';
    });
    var meta = $('#dlMeta');
    if (meta && a.available && a.updated) {
      var li = document.createElement('li'); li.textContent = 'آخرین به‌روزرسانی: ' + a.updated; meta.appendChild(li);
    }
  }
  if (window.fetch) {
    fetch('/app-info.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j) info = j; }).catch(function () {}).then(applyInfo);
  } else applyInfo();

  /* ---------- تب‌های نصب ---------- */
  var tabs = $$('.xa-tab');
  function selectTab(name, focus) {
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1;
      var p = document.getElementById(t.getAttribute('aria-controls')); if (p) p.hidden = !on;
      if (on && focus) t.focus();
    });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { selectTab(t.getAttribute('data-tab')); });
    t.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0; // RTL
      if (!d) return; e.preventDefault();
      selectTab(tabs[(i + d + tabs.length) % tabs.length].getAttribute('data-tab'), true);
    });
  });
  if (tabs.length) selectTab(isIOS ? 'ios' : isAndroid ? 'android' : 'web');

  function scrollToInstall() { var s = $('#install'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function downloadApk() {
    if (info.android && info.android.available) { toast('دانلود شروع شد…'); window.location.href = info.android.url || '/download/android'; return; }
    toast('فایل اندروید هنوز بارگذاری نشده است. فعلاً از «وب‌اپ» استفاده کنید؛ همان سامانه است.');
    selectTab('web'); scrollToInstall();
  }

  /* ---------- نصبِ وب‌اپ (PWA) ---------- */
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', function () { deferred = null; toast('نصب شد 🎉 از صفحه‌ی اصلی گوشی باز کنید.'); });
  function installPwa() {
    if (deferred) { deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; }); return; }
    if (isIOS) { selectTab('ios'); toast('در آیفون از دکمه‌ی اشتراک‌گذاری ← Add to Home Screen استفاده کنید.'); return; }
    toast('از منوی مرورگر (⋮) گزینه‌ی «Install app» یا «افزودن به صفحه‌ی اصلی» را بزنید.');
  }
  function copyUrl() {
    var u = location.origin + '/';
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(function () { toast('آدرس کپی شد؛ در Safari جای‌گذاری کنید.'); }, function () { toast(u); });
    else toast(u);
  }

  var dlA = $('#dlAndroid'); if (dlA) dlA.addEventListener('click', downloadApk);
  var dlI = $('#dlIos'); if (dlI) dlI.addEventListener('click', function () { selectTab('ios'); scrollToInstall(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-act]'); if (!b) return;
    var a = b.getAttribute('data-act');
    if (a === 'android') downloadApk(); else if (a === 'pwa') installPwa(); else if (a === 'copy') copyUrl();
  });

  /* ---------- راهنمای استفاده ---------- */
  var GUIDE = {
    parent: [
      { k: 'login', ic: '🔑', t: 'ورود به حساب', s: 'اولین بار چطور وارد شوم؟', sub: 'با همان نام کاربری و رمزی که مجموعه به شما داده وارد می‌شوید.',
        steps: ['اپ را باز کنید و <b>نام کاربری</b> و <b>رمز عبور</b> را بزنید.', 'بار اول، سامانه از شما یک <b>رمز جدید</b> می‌خواهد؛ رمزی انتخاب کنید که فقط خودتان بدانید.', 'برای ورودِ سریع‌تر، رمز را در گوشی ذخیره کنید.'],
        tip: 'رمز را فراموش کردید؟ با مدیریتِ مجموعه تماس بگیرید تا دوباره صادر شود.' },
      { k: 'dashboard', ic: '🏠', t: 'داشبورد و فرزندان', s: 'نمای کلی از امروز', sub: 'خلاصه‌ی وضعیتِ فرزندتان را همین‌جا می‌بینید.',
        steps: ['از منو روی <b>داشبورد</b> بزنید.', 'اگر <b>چند فرزند</b> دارید، از بالای صفحه بینشان جابه‌جا شوید؛ نیازی به حسابِ جدا نیست.', 'روی هر کارت بزنید تا به بخشِ کاملش بروید.'] },
      { k: 'daily-report', ic: '📋', t: 'گزارش روزانه', s: 'امروز چه کار کرد؟', sub: 'هر روز مربی غذا، فعالیت‌ها، یادداشتِ مهارتی و یک پیامِ گرم می‌نویسد.',
        steps: ['منوی <b>فرزند من ← گزارش روزانه</b> را باز کنید.', 'روزِ موردنظر را انتخاب کنید و گزارش را بخوانید.', 'می‌توانید در بخش <b>بازخورد خانه</b> برای مربی نظر بگذارید.'],
        tip: 'با روشن‌کردنِ اعلان یا اتصال به «بله»، همان‌لحظه که گزارش ثبت شد خبردار می‌شوید.' },
      { k: 'growth', ic: '🌱', t: 'رشد و کارنامه', s: 'مهارت‌ها و پیشرفت', sub: 'مسیرِ رشدِ فرزندتان تنها با خودش سنجیده می‌شود.',
        steps: ['<b>رشد و مهارت</b> را باز کنید تا مهارت‌های ثبت‌شده را ببینید.', 'در <b>کارنامه‌های رشد</b>، کارنامه‌ی رسمی را باز کنید.', 'با دکمه‌ی دانلود، <b>PDF</b> کارنامه را ذخیره یا چاپ کنید.'] },
      { k: 'finance', ic: '💳', t: 'شهریه و پرداخت', s: 'اقساط و رسیدها', sub: 'وضعیتِ مالی همیشه شفاف و به‌روز است.',
        steps: ['<b>شهریه و پرداخت</b> را باز کنید؛ مانده و جدولِ اقساط را می‌بینید.', 'روی قسطِ موردنظر <b>پرداخت</b> را بزنید و به درگاهِ امن بروید.', 'بعد از پرداخت، رسید در همین بخش می‌ماند.'],
        tip: 'یادآورِ سررسیدها در اپ و (در صورتِ اتصال) در بله برایتان می‌آید.' },
      { k: 'contract', ic: '📜', t: 'قرارداد من', s: 'مطالعه، امضا و دانلود', sub: 'قراردادِ ثبت‌نام را می‌توانید دیجیتال امضا کنید.',
        steps: ['اول در <b>تنظیمات ← امضا</b> امضای خود را بکشید یا عکسش را بارگذاری کنید.', '<b>قرارداد من</b> را باز کنید و متن را کامل بخوانید.', 'روی <b>مطالعه، امضا و صدور</b> بزنید؛ نسخه‌ی امضاشده برای دانلود آماده می‌شود.'],
        tip: 'می‌توانید به‌جای امضای دیجیتال، نسخه‌ی چاپی را با خودکار امضا کنید؛ هر دو یک‌اندازه معتبرند.' },
      { k: 'messages', ic: '💬', t: 'پیام‌ها', s: 'ارتباط با مربی و مدیریت', sub: 'پیام مستقیم و اطلاعیه‌های مجموعه.',
        steps: ['<b>پیام‌ها</b> را باز کنید.', 'گفتگوی تازه با مربی یا مدیریت شروع کنید.', 'اطلاعیه‌ها و تعطیلی‌ها هم همین‌جا (و در اعلان) می‌آید.'] },
      { k: 'album', ic: '🖼️', t: 'آلبوم عکس', s: 'لحظه‌های کلاس', sub: 'عکس‌های فعالیت‌ها و رویدادها، فقط برای خانواده‌ها.',
        steps: ['<b>آلبوم عکس</b> را باز کنید.', 'روی هر عکس بزنید تا بزرگ شود.', 'عکس‌ها را می‌توانید در گوشی ذخیره کنید.'] },
      { k: 'consent', ic: '🛡️', t: 'فرم‌های رضایت', s: 'اردو، تصویر و…', sub: 'رضایت‌نامه‌ها را آنلاین بخوانید و امضا کنید.',
        steps: ['<b>فرم‌های رضایت</b> را باز کنید؛ موردهای منتظرِ امضا بالا هستند.', 'متن را بخوانید و <b>موافقت یا مخالفت</b> را ثبت کنید.', 'نسخه‌ی امضاشده بعداً همین‌جا در دسترس است.'] },
      { k: 'bale', ic: '🔔', t: 'اعلان در بله', s: 'خبر بدونِ باز کردن اپ', sub: 'حسابتان را یک‌بار به رباتِ حاناکیدز در بله وصل کنید.',
        steps: ['<b>تنظیمات ← اعلان‌ها</b> را باز کنید و <b>اتصال به بله</b> را بزنید.', 'در بله دکمه‌ی <b>Start</b> را بزنید.', 'پیامِ «حسابتان وصل شد» می‌آید؛ از این پس گزارش‌ها آنجا می‌رسد.'],
        tip: 'راهنمای تصویری: PDF بله (بخشِ پایین همین صفحه).' }
    ],
    teacher: [
      { k: 'attendance', ic: '📅', t: 'حضور و غیاب', s: 'ثبتِ سریع', sub: 'حتی بدونِ اینترنت ثبت می‌شود و بعداً هم‌گام می‌شود.',
        steps: ['منوی <b>کلاس من ← حضور و غیاب</b> را باز کنید.', 'برای هر کودک وضعیت (حاضر/غایب/تأخیر) را بزنید.', 'اگر اینترنت قطع بود، ثبت می‌ماند و بعد از وصل‌شدن خودکار ارسال می‌شود.'] },
      { k: 'daily-report', ic: '📋', t: 'گزارش روزانه', s: 'هر عصر برای هر کودک', sub: 'غذا، فعالیت، یادداشتِ مهارتی و پیامِ گرم.',
        steps: ['<b>گزارش روزانه</b> را باز کنید و کودک را انتخاب کنید.', 'غذا و فعالیت‌ها را علامت بزنید، یادداشتِ مهارتی بنویسید و با «بنویس برایِ همه» برایِ هر کودک پیامِ جدا بسازید.', 'با <b>ثبت</b>، گزارش برای خانواده ارسال می‌شود.'] },
      { k: 'growth', ic: '🌱', t: 'رشد و مهارت', s: 'کارنامه‌ی کودک', sub: 'مشاهده به‌جای مقایسه.',
        steps: ['<b>رشد و مهارت</b> را باز کنید.', 'مهارت‌ها و یادداشت‌های مشاهده را ثبت کنید.', 'از <b>کارنامه و بازخورد خانه</b> کارنامه‌ی PDF بسازید.'] },
      { k: 'album', ic: '🖼️', t: 'آلبوم عکس', s: 'لحظه‌های کلاس', sub: 'عکس‌ها را برای خانواده‌های کلاس بگذارید.',
        steps: ['<b>آلبوم عکس</b> را باز کنید.', 'عکس‌ها را انتخاب و بارگذاری کنید.', 'قبل از انتشار، رضایتِ تصویریِ کودکان را در نظر داشته باشید.'] },
      { k: 'messages', ic: '💬', t: 'پیام‌ها', s: 'ارتباط با خانواده‌ها', sub: 'پیامِ مستقیم به والدین کلاس.',
        steps: ['<b>پیام‌ها</b> را باز کنید.', 'گفتگو با ولیِ موردنظر را شروع کنید.', 'پاسخ‌ها در اعلان هم برایتان می‌آید.'] }
    ]
  };
  var role = 'parent', cur = 0;
  var nav = $('#gdNav'), det = $('#gdDetail');
  function renderGuide(animate) {
    if (!nav || !det) return;
    var list = GUIDE[role];
    nav.innerHTML = '';
    list.forEach(function (g, i) {
      var li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === cur ? 'true' : 'false'); b.id = 'gd-t-' + g.k;
      b.innerHTML = '<span class="ic" aria-hidden="true">' + g.ic + '</span><span>' + g.t + '<small>' + g.s + '</small></span>';
      b.addEventListener('click', function () { cur = i; renderGuide(true); });
      li.appendChild(b); nav.appendChild(li);
    });
    var g = list[cur];
    det.setAttribute('aria-labelledby', 'gd-t-' + g.k);
    if (animate) { det.removeAttribute('data-anim'); void det.offsetWidth; det.setAttribute('data-anim', ''); }
    det.innerHTML = '<div><h3>' + g.t + '</h3><p class="sub">' + g.sub + '</p><ol>' + g.steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>' +
      (g.tip ? '<p class="xa-tip"><b>نکته:</b> ' + g.tip + '</p>' : '') + '</div>' +
      '<div class="xa-phone sm"><div class="xa-screen" data-shot-box><img alt="' + g.t + '" decoding="async"><div class="xa-fallback"><span class="xa-fb-ic" style="font-size:28px">' + g.ic + '</span><b>' + g.t + '</b><small>' + g.s + '</small></div></div></div>';
    var img = $('img', det), probe = new Image(), src = '/images/app/guide-' + (role === 'teacher' ? 'teacher-' : '') + g.k + '.jpg';
    probe.onload = function () { img.src = src; img.closest('[data-shot-box]').classList.add('has-shot'); }; probe.src = src;
  }
  $$('.xa-roles button').forEach(function (b) {
    b.addEventListener('click', function () {
      role = b.getAttribute('data-role'); cur = 0;
      $$('.xa-roles button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      renderGuide(true);
    });
  });
  renderGuide(false);

  /* ---------- ناوبری: بخشِ فعال ---------- */
  var links = $$('#xNavLinks a[data-sec]');
  if (links.length && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { var on = a.getAttribute('data-sec') === e.target.id; a.classList.toggle('is-active', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      });
    }, { rootMargin: '-35% 0px -55% 0px' });
    links.forEach(function (a) { var s = document.getElementById(a.getAttribute('data-sec')); if (s) io.observe(s); });
  }
})();
