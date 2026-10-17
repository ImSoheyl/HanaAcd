/* ==========================================================================
 *  panel-push.js — اعلانِ لحظه‌ای (Web Push): ثبتِ Service Worker، اجازه، subscribe و کارتِ «اعلان‌هایِ این دستگاه»
 *
 *  رفتار:
 *   • اگر اجازه داده شده باشد، در هر بار باز شدنِ پنل (حداکثر هر ۶ ساعت) اشتراک با سرور هم‌گام می‌شود؛
 *     اگر کلیدِ سرور عوض شده باشد اشتراکِ قدیمی خودکار پاک و دوباره ساخته می‌شود.
 *   • اگر هنوز نپرسیده‌ایم، یک نوارِ غیرمزاحم نشان می‌دهد؛ «فعلاً نه» فقط ۳ روز ساکت می‌کند (نه برای همیشه).
 *   • خطاها دیگر بی‌صدا بلعیده نمی‌شوند: در کارتِ تنظیمات → «اعلان‌ها» با دلیل نمایش داده می‌شوند.
 *   • در مرورگرهایی که Push ندارند (مرورگرِ داخلیِ پیام‌رسان‌ها، آیفونِ نصب‌نشده) دلیل و راهِ حل گفته می‌شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel;
  if (!H) return;
  var api = H.api, esc = H.escapeHtml;
  var DISMISS_KEY = 'hana_push_dismissed_at', SYNC_KEY = 'hana_push_synced_at';
  var DISMISS_MS = 3 * 24 * 3600 * 1000, SYNC_MS = 6 * 3600 * 1000;
  var lastError = '';

  var HAS_SW = 'serviceWorker' in navigator, HAS_PUSH = 'PushManager' in window, HAS_NOTIF = 'Notification' in window;
  var SUPPORTED = HAS_SW && HAS_PUSH && HAS_NOTIF && window.isSecureContext !== false;
  var IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var STANDALONE = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function toast(t, k) { try { H.toast(t, k); } catch (e) { /* ignore */ } }

  function unsupportedReason() {
    if (SUPPORTED) return '';
    if (IOS && !STANDALONE) return 'در آیفون/آیپد ابتدا از منوی اشتراک‌گذاریِ Safari گزینه‌ی «افزودن به صفحه‌ی اصلی» را بزنید و برنامه را از روی آیکنِ جدید باز کنید؛ بعد اعلان‌ها فعال می‌شوند.';
    if (window.isSecureContext === false) return 'اعلان فقط روی نشانیِ امن (https) کار می‌کند.';
    return 'این مرورگر از اعلانِ لحظه‌ای پشتیبانی نمی‌کند (مرورگرِ داخلیِ پیام‌رسان‌ها معمولاً پشتیبانی نمی‌کنند). سایت را در Chrome باز کنید یا اپِ نصب‌شده را استفاده کنید.';
  }

  function b64ToUint8(base64) {
    var pad = '='.repeat((4 - (base64.length % 4)) % 4);
    var raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var arr = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
    return arr;
  }
  function sameKey(sub, bytes) {
    try {
      var cur = sub.options && sub.options.applicationServerKey; if (!cur) return true;
      var a = new Uint8Array(cur); if (a.length !== bytes.length) return false;
      for (var i = 0; i < a.length; i++) if (a[i] !== bytes[i]) return false;
      return true;
    } catch (e) { return true; }
  }
  function friendly(err) {
    var n = err && err.name, m = (err && err.message) || '';
    if (n === 'NotAllowedError') return 'اجازه‌ی اعلان داده نشده است. در تنظیماتِ مرورگر/اپ، اعلان را برایِ این سایت «مجاز» کنید.';
    if (n === 'AbortError' || /push service error|registration failed/i.test(m)) return 'ثبتِ اعلان با سرویسِ پوشِ مرورگر (گوگل) انجام نشد. اینترنت/فیلترشکن و Google Play Services را بررسی کنید و دوباره تلاش کنید.';
    if (n === 'InvalidStateError') return 'سرویس‌ورکر هنوز آماده نیست؛ صفحه را یک‌بار ببندید و دوباره باز کنید.';
    return m || 'خطای نامشخص در فعال‌سازیِ اعلان.';
  }

  function getReg() { return navigator.serviceWorker.register('/sw.js').then(function () { return navigator.serviceWorker.ready; }); }

  /** اشتراکِ این دستگاه را با سرور هم‌گام می‌کند (idempotent) */
  function syncSubscription() {
    return getReg().then(function (reg) {
      return api('push', 'publicKey', {}).then(function (res) {
        if (!res || !res.success || !res.key) throw new Error('کلیدِ اعلان از سرور دریافت نشد.');
        var key = b64ToUint8(res.key);
        return reg.pushManager.getSubscription().then(function (sub) {
          if (sub && !sameKey(sub, key)) return sub.unsubscribe().then(function () { return null; });
          return sub;
        }).then(function (sub) { return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); });
      });
    }).then(function (sub) {
      return api('push', 'subscribe', { subscription: sub.toJSON() });
    }).then(function (r) {
      if (!r || !r.success) throw new Error((r && r.message) || 'ثبتِ اشتراک در سرور انجام نشد.');
      lsSet(SYNC_KEY, String(Date.now())); lastError = '';
      return r;
    }).catch(function (err) { lastError = friendly(err); throw err; });
  }

  /** درخواستِ اجازه + ثبتِ اشتراک (فقط باید از رویِ کلیکِ کاربر صدا زده شود) */
  function enable() {
    if (!SUPPORTED) return Promise.reject(new Error(unsupportedReason()));
    return Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') { lastError = perm === 'denied' ? 'اجازه‌ی اعلان رد شده است. از تنظیماتِ مرورگر/اپ می‌توانید آن را دوباره مجاز کنید.' : ''; return { permission: perm }; }
      return syncSubscription().then(function (r) { return { permission: 'granted', devices: r.devices }; });
    });
  }

  function status() {
    var base = { supported: SUPPORTED, reason: unsupportedReason(), permission: HAS_NOTIF ? Notification.permission : 'denied', error: lastError, devices: 0, subscribed: false };
    if (!SUPPORTED) return Promise.resolve(base);
    return api('push', 'status', {}).then(function (r) { base.devices = (r && r.devices) || 0; }).catch(function () { /* آفلاین */ })
      .then(function () { return navigator.serviceWorker.getRegistration(); })
      .then(function (reg) { return reg && reg.pushManager.getSubscription(); })
      .then(function (sub) { base.subscribed = !!sub; return base; }).catch(function () { return base; });
  }

  function test() { return api('push', 'test', {}); }

  H.push = { supported: SUPPORTED, status: status, enable: enable, test: test, sync: syncSubscription };

  /* ------------------------- نوارِ پیشنهاد ------------------------- */
  function removeBanner(el) { el.classList.remove('show'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 250); }
  function showBanner() {
    if (document.getElementById('pushBanner')) return;
    var el = document.createElement('div');
    el.id = 'pushBanner'; el.className = 'push-banner'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'فعال‌سازیِ اعلان');
    el.innerHTML =
      '<div class="push-banner-ic" aria-hidden="true">🔔</div>' +
      '<div class="push-banner-t"><b>اعلان‌هایِ لحظه‌ای را فعال کنید</b><span>از پیام‌هایِ جدید، گزارش‌هایِ روزانه و سررسیدِ شهریه باخبر شوید.</span></div>' +
      '<div class="push-banner-a"><button type="button" class="btn btn-sm push-yes">فعال‌سازی</button><button type="button" class="btn btn-sm btn-ghost push-no">بعداً</button></div>';
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    el.querySelector('.push-no').addEventListener('click', function () { lsSet(DISMISS_KEY, String(Date.now())); removeBanner(el); });
    el.querySelector('.push-yes').addEventListener('click', function () {
      var b = this; b.disabled = true;
      enable().then(function (r) {
        removeBanner(el);
        if (r.permission === 'granted') toast('اعلان‌ها فعال شد ✅', 'success');
        else { lsSet(DISMISS_KEY, String(Date.now())); if (r.permission === 'denied') toast('اجازه‌ی اعلان داده نشد. می‌توانید بعداً از «تنظیمات ← اعلان‌ها» فعالش کنید.', 'error'); }
      }).catch(function (err) { b.disabled = false; removeBanner(el); toast(friendly(err), 'error'); });
    });
  }

  function init() {
    if (!SUPPORTED) return;
    getReg().catch(function () { /* کارتِ تنظیمات خطا را نشان می‌دهد */ });
    if (Notification.permission === 'granted') {
      var last = Number(lsGet(SYNC_KEY) || 0);
      if (!last || Date.now() - last > SYNC_MS) syncSubscription().catch(function () { /* لاگ در lastError */ });
      return;
    }
    if (Notification.permission === 'denied') return;
    var d = Number(lsGet(DISMISS_KEY) || 0);
    if (d && Date.now() - d < DISMISS_MS) return;
    setTimeout(showBanner, 2500); // بگذار اول پنل کامل لود شود
  }
  if (H.STATE && H.STATE.token) init();

  /* ------------------------- کارتِ تنظیمات → اعلان‌ها ------------------------- */
  function chip(kind, text) { return '<span class="pd-chip pd-' + kind + '">' + esc(text) + '</span>'; }
  function cardHtml(s) {
    var state, body = '', acts = '';
    if (!s.supported) { state = chip('off', 'پشتیبانی نمی‌شود'); body = '<p class="pd-note">' + esc(s.reason) + '</p>'; }
    else if (s.permission === 'denied') { state = chip('bad', 'مسدود شده'); body = '<p class="pd-note">اجازه‌ی اعلان برای این سایت رد شده است. در تنظیماتِ مرورگر (یا اپ ← اعلان‌ها) آن را «مجاز» کنید و دوباره به همین صفحه بیایید.</p>'; }
    else if (s.permission === 'granted' && s.subscribed && s.devices > 0) {
      state = chip('ok', 'فعال');
      body = '<p class="pd-note">اعلان‌ها روی این دستگاه فعال است (' + H.fa(s.devices) + ' دستگاهِ ثبت‌شده برای حسابِ شما).</p>';
      acts = '<button type="button" class="btn btn-soft btn-sm" id="pdTest">ارسالِ اعلانِ آزمایشی</button>';
    } else {
      state = chip('warn', s.permission === 'granted' ? 'نیازمندِ هم‌گام‌سازی' : 'غیرفعال');
      body = '<p class="pd-note">برای دریافتِ پیام‌ها و یادآورِ شهریه حتی وقتی برنامه بسته است، اعلان را فعال کنید.</p>';
      acts = '<button type="button" class="btn btn-primary btn-sm" id="pdOn">فعال‌سازیِ اعلان</button>';
    }
    var err = s.error ? '<p class="pd-err" role="alert">' + esc(s.error) + '</p>' : '';
    var adm = (H.STATE.session && (H.STATE.session.role === 'Founder' || H.STATE.session.role === 'Manager')) ? '<button type="button" class="btn btn-ghost btn-sm" id="pdDiag">عیب‌یابیِ ارسال (مدیریت)</button>' : '';
    return '<div class="card card-pad pd-card"><div class="pd-head"><span class="pd-ico" aria-hidden="true">🔔</span><div><h2>اعلان‌هایِ این دستگاه</h2><p>پیامِ جدید، گزارشِ روزانه و سررسیدِ شهریه</p></div>' + state + '</div>' + body + err +
      '<div class="pd-acts">' + acts + adm + '</div><div id="pdOut" class="pd-out" aria-live="polite"></div></div>';
  }
  function renderDiag(d) {
    var hosts = Object.keys(d.byHost || {}).map(function (h) { return esc(h) + ': ' + H.fa(d.byHost[h]); }).join('، ') || '—';
    var rows = (d.recent || []).slice(0, 12).map(function (r) {
      return '<li class="' + (r.ok ? 'ok' : 'bad') + '"><b>' + (r.ok ? '✓' : '✗') + '</b><span>' + esc(r.title || '') + '</span><em>' + esc(r.host || '') + (r.ok ? '' : ' · ' + esc(String(r.status || '') + ' ' + (r.message || ''))) + '</em></li>';
    }).join('') || '<li><span>هنوز ارسالی ثبت نشده است.</span></li>';
    var hint = (d.recentFailed && !d.recentOk) ? '<p class="pd-err">همه‌ی ارسال‌هایِ اخیر ناموفق بوده‌اند. اگر خطاها از جنسِ timeout/ECONNRESET/403 به سمتِ fcm.googleapis.com است، سرور به سرویسِ پوشِ گوگل دسترسی ندارد؛ متغیرِ محیطیِ <code>PUSH_PROXY</code> را تنظیم کنید یا کانالِ «بله/پیامک» را فعال نگه دارید.</p>' : '';
    return '<div class="pd-diag"><p>دستگاه‌هایِ ثبت‌شده: <b>' + H.fa(d.subscriptions) + '</b> · سرویس‌هایِ پوش: ' + hosts + ' · پراکسی: ' + (d.proxy ? 'فعال' : 'ندارد') + '</p>' + hint + '<ul class="pd-log">' + rows + '</ul></div>';
  }
  if (H.registerSettingsPart) {
    H.registerSettingsPart({ id: 'push-device', section: 'notifications', order: -10, render: function () {
      return status().then(function (s) {
        return { html: cardHtml(s), wire: function (root) {
          var out = root.querySelector('#pdOut');
          function reload() { status().then(function (n) { var c = root.querySelector('.pd-card'); if (c) { c.outerHTML = cardHtml(n); wire2(root); } }); }
          function wire2(r) {
            var on = r.querySelector('#pdOn'), tt = r.querySelector('#pdTest'), dg = r.querySelector('#pdDiag'), o = r.querySelector('#pdOut');
            if (on) on.addEventListener('click', function () {
              on.disabled = true;
              enable().then(function (res) { if (res.permission === 'granted') toast('اعلان‌ها فعال شد ✅', 'success'); reload(); }).catch(function (e) { toast(friendly(e), 'error'); reload(); });
            });
            if (tt) tt.addEventListener('click', function () {
              tt.disabled = true; o.textContent = 'در حالِ ارسال…';
              test().then(function (r2) {
                tt.disabled = false;
                if (r2 && r2.success && r2.sent > 0) o.innerHTML = '<span class="pd-okt">ارسال شد؛ تا چند ثانیه‌یِ دیگر اعلان می‌رسد. اگر نرسید، اعلانِ مرورگر/اپ را در تنظیماتِ گوشی بررسی کنید.</span>';
                else if (r2 && r2.success && !r2.total) o.innerHTML = '<span class="pd-err">دستگاهی ثبت نشده است؛ «فعال‌سازی» را بزنید.</span>';
                else o.innerHTML = '<span class="pd-err">ارسال ناموفق بود' + (r2 && r2.errors && r2.errors[0] ? ' (' + esc(String(r2.errors[0].status || '') + ' ' + r2.errors[0].message) + ')' : '') + '. مدیر می‌تواند از «عیب‌یابیِ ارسال» دلیل را ببیند.</span>';
              }).catch(function (e) { tt.disabled = false; o.innerHTML = '<span class="pd-err">' + esc(e.message) + '</span>'; });
            });
            if (dg) dg.addEventListener('click', function () {
              o.textContent = 'در حالِ بارگذاری…';
              api('push', 'diagnostics', {}).then(function (r3) { o.innerHTML = r3 && r3.success ? renderDiag(r3.diagnostics) : '<span class="pd-err">' + esc((r3 && r3.message) || 'خطا') + '</span>'; })
                .catch(function (e) { o.innerHTML = '<span class="pd-err">' + esc(e.message) + '</span>'; });
            });
          }
          wire2(root); void out;
        } };
      });
    } });
  }
})();
