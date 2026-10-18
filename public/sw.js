/**
 * Service Worker — حاناکیدز
 *  ۱) نمایشِ اعلانِ Push با بهترین چیدمانی که Notification API اجازه می‌دهد
 *     (آیکن، ویبره‌ی موبایل، دکمه‌های اقدام، جهتِ RTL) — رنگ/فونتِ اعلان را
 *     خودِ سیستم‌عامل تعیین می‌کند، نه صفحه.
 *  ۲) زیرساختِ آماده برایِ فازِ بعدی (PWA آفلاینِ معلم) — همین فایل در آن
 *     مرحله تکمیل می‌شود؛ فعلاً فقط پوششِ Push را دارد.
 */
/**
 * Service Worker — حاناکیدز
 *  ۱) نمایشِ اعلانِ Push (آیکن، ویبره‌ی موبایل، دکمه‌های اقدام، جهتِ RTL).
 *  ۲) PWA آفلاین — پیش‌ذخیره‌سازیِ اسکلتِ برنامه (HTML/CSS/JS) تا معلم بتواند
 *     حتی بدونِ اینترنت پنل را باز کند. درخواست‌هایِ API (POST به /api/...) هرگز
 *     توسطِ این فایل رهگیری نمی‌شوند — صفِ آفلاینِ حضور و غیاب در خودِ صفحه
 *     (panel-offline-attendance.js) با IndexedDB مدیریت می‌شود، نه این‌جا؛
 *     چون آن لایه به دیتای واقعی/اعتبارسنجی دسترسی دارد و امن‌تر است.
 */
const SHELL_CACHE = 'hana-shell-v36';
const SHELL_ASSETS = [
  '/panel.html',
  '/manifest.webmanifest', '/favicon.ico', '/images/logo-mark.png', '/images/icon.svg',
  '/css/fonts.css', '/css/main.css', '/css/panel.css', '/css/hana-panel-x.css',
  '/css/hana-nav.css', '/css/hana-sections.css', '/css/hana-jdate.css',
  '/css/hana-people.css', '/css/hana-finance.css', '/css/hana-messages.css', '/css/hana-safety.css', '/css/hana-consent.css',
  '/css/hana-x.css', '/css/hana-dashboard.css', '/css/hana-ui.css', '/css/hana-theme.css', '/css/hana-dark.css', '/css/hana-modules.css', '/css/hana-pastel.css', '/css/hana-attendance.css', '/css/hana-dailyreport.css', '/css/hana-growth.css', '/css/hana-reports.css', '/css/hana-bridge.css', '/css/hana-album.css', '/css/hana-overview.css', '/css/hana-settings.css', '/css/hana-extras.css', '/css/hana-dash.css',
  '/js/hana-theme.js',
  '/js/hana-jalali.js', '/js/panel-ui.js', '/js/panel.js', '/js/panel-roster.js',
  '/js/panel-people.js', '/js/panel-finance.js', '/js/panel-finance2.js',
  '/js/panel-myfinance.js', '/js/panel-mypayslip.js', '/js/panel-pdf.js',
  '/js/panel-messages.js', '/js/panel-safety-ui.js', '/js/panel-pickup.js', '/js/panel-incidents.js', '/js/panel-messages-ann.js', '/js/panel-messages-admin.js', '/js/panel-consent.js', '/js/panel-consent-studio.js', '/js/panel-consent-parent.js', '/js/panel-consent-admin.js', '/js/panel-push.js', '/js/panel-offline-attendance.js', '/js/panel-attendance.js', '/js/panel-dailyreport.js', '/js/panel-growth.js', '/js/panel-skillmap.js', '/js/panel-reports.js', '/js/panel-album.js', '/js/panel-album-parent.js', '/js/panel-overview.js', '/js/hana-money.js', '/js/panel-profile.js', '/js/panel-sitemedia.js', '/js/panel-signature.js', '/js/panel-homefeedback.js', '/js/panel-garden.js', '/js/panel-manager.js', '/js/panel-notify.js', '/js/panel-dashboard.js', '/js/panel-dashboard-roles.js',
  '/js/landing.js'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/**
 * استراتژیِ Fetch:
 *  - هر درخواستِ API (/api/…) یا سوکت (/socket.io/…) هرگز رهگیری نمی‌شود — مستقیم به شبکه.
 *  - همه‌ی درخواست‌های هم‌مبدأ (صفحه، CSS/JS/فونت/آیکن) → «اول شبکه، فقط اگر آفلاین بودی از کش».
 *    این‌طوری تا وقتی اینترنت وصل است همیشه تازه‌ترین نسخه (طراحی/دیتا/بخش‌های جدید) دیده
 *    می‌شود؛ کش فقط برای لحظه‌ای‌ست که واقعاً اتصال قطع است (PWA آفلاینِ معلم).
 */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return;

  // ظاهر و کدِ برنامه (HTML/CSS/JS) همیشه مستقیم از سرور، بدونِ عبور از کشِ HTTPِ مرورگر
  const isShell = req.mode === 'navigate' || /\.(html|css|js|webmanifest)$/.test(url.pathname);
  // فقط اسکلتِ برنامه برایِ حالتِ آفلاین ذخیره می‌شود؛ عکس‌های آپلودی و داده هرگز در این کش نمی‌نشینند
  const cacheable = isShell || /\.(woff2?|svg)$/.test(url.pathname);

  event.respondWith(
    fetch(req, isShell ? { cache: 'no-cache' } : undefined).then((res) => {
      if (cacheable && res && res.ok) caches.open(SHELL_CACHE).then((c) => c.put(req, res.clone()));
      return res;
    }).catch(() => caches.match(req).then((cached) => cached || (req.mode === 'navigate' ? caches.match('/panel.html') : undefined)))
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { title: 'حاناکیدز', body: event.data ? event.data.text() : '' }; }

  const title = data.title || 'حاناکیدز';
  const options = {
    body: data.body || '',
    icon: data.icon || '/images/logo-192.png?v=4',
    badge: data.badge || '/images/favicon-96.png',
    tag: data.tag || 'hana-general',
    dir: 'rtl',
    lang: 'fa',
    vibrate: [80, 40, 80],
    requireInteraction: !!data.requireInteraction,
    renotify: true,
    timestamp: Date.now(),
    data: { url: data.url || '/panel.html' },
    silent: false,
    actions: [
      { action: 'open', title: 'مشاهده' },
      { action: 'dismiss', title: 'بستن' }
    ]
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;
  const url = (event.notification.data && event.notification.data.url) || '/panel.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          // اپِ باز: فقط hash را عوض کن تا صفحه ریلود نشود؛ اگر navigate مجاز نبود، فقط فوکوس
          return c.focus().then((f) => { try { return (f || c).navigate(url); } catch (e) { return null; } }).catch(() => null);
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
      return null;
    })
  );
});

/* اگر مرورگر اشتراک را نو/باطل کند (مثلاً بعد از پاک‌شدنِ داده‌ها یا تغییرِ کلید)، بدونِ نیاز به باز کردنِ اپ دوباره ثبت می‌شود */
function urlB64ToUint8(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    try {
      const hdr = { 'Content-Type': 'application/json', 'X-Hana-CSRF': '1' };
      const k = await (await fetch('/api/push/publicKey', { method: 'POST', headers: hdr, body: '{}', credentials: 'same-origin' })).json();
      if (!k || !k.key) return;
      const sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(k.key) });
      await fetch('/api/push/subscribe', { method: 'POST', headers: hdr, body: JSON.stringify({ subscription: sub.toJSON() }), credentials: 'same-origin' });
    } catch (e) { /* در بارِ بعدیِ بازشدنِ اپ، panel-push.js دوباره ثبت می‌کند */ }
  })());
});
