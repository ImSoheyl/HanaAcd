// تمامِ محاسباتِ «امروز»، سررسید و ماهِ شمسی باید به وقتِ ایران باشد (حتی اگر سرور در UTC اجرا شود)
process.env.TZ = process.env.TZ || 'Asia/Tehran';
require('dotenv').config();
const express = require('express');
// باید بلافاصله بعدِ require('express') و پیش از تعریفِ هر route لود شود؛ Router.prototype
// را پچ می‌کند تا throw/reject داخلِ هر async route handler به‌جایِ «تا ابد معلق ماندنِ
// درخواست» (چون Express 4 خودش promiseِ برگشتی از handler را await نمی‌کند)، به‌طورِ خودکار
// به همان errorHandlerِ سراسریِ پایینِ همین فایل برسد.
require('express-async-errors');
const path = require('path');
const fs = require('fs');
const http = require('http');

const db = require('./src/db');
const { seedIfEmpty } = require('./src/db/seed');
const { isAlbumLive } = require('./src/utils/albumStatus');
const { attachSession, enforcePasswordChange, resolveSessionByToken } = require('./src/middleware/auth');
const { initRealtime } = require('./src/realtime');
const { generalApiLimiter } = require('./src/middleware/rateLimit');
const { UPLOADS_DIR } = require('./src/utils/upload');

const app = express();
// پشتِ پروکسیِ PaaS (Nginx/Cloudflare/…) همه‌ی درخواست‌ها از یک IP دیده می‌شوند؛ بدونِ این تنظیم،
// loginLimiter و generalApiLimiter «همه‌ی کاربران» را یک نفر حساب می‌کنند و با چند لاگینِ هم‌زمان
// مدرسه قفل می‌شود. مقدار = تعدادِ پروکسی‌های مورداعتماد؛ اگر مستقیم (بدونِ پروکسی) اجرا می‌کنید TRUST_PROXY=0.
{
  const tp = process.env.TRUST_PROXY === undefined ? 1 : (isNaN(Number(process.env.TRUST_PROXY)) ? process.env.TRUST_PROXY : Number(process.env.TRUST_PROXY));
  if (tp) app.set('trust proxy', tp);
}
const PORT = process.env.PORT || 3000;
const httpServer = http.createServer(app);

// هدرهای امنیتیِ حداقلی (بدونِ وابستگیِ جدید). CSP عمداً اضافه نشده چون پنل inline-script دارد؛ نگاه کنید به گزارش.
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  // CSP: هیچ اسکریپتِ inline/eval/بیرونی اجرا نمی‌شود (XSSِ ذخیره‌شده حتی با escapeِ ناقص قابلِ‌اجرا نیست). استایلِ inline مجاز است (استفاده‌ی گسترده در UI).
  const host = req.headers.host || '';
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com", "img-src 'self' data: blob:", "media-src 'self' blob:",
    `connect-src 'self' ws://${host} wss://${host}`, "frame-src 'self' blob: about:" + ((req.path === '/' || req.path === '/index.html') ? ' https://www.openstreetmap.org' : ''), "worker-src 'self'", "manifest-src 'self'",
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'self'"
  ].join('; '));
  if (req.path !== '/db-admin' && !req.path.startsWith('/payping') && !req.path.startsWith('/zarinpal')) res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});
// مسیرهای بدونِ نیاز به ورود (login/ثبتِ‌نام عمومی) نباید بتوانند ۱۵ مگابایت JSON را به حافظه بکشند.
// body-parser فقط یک‌بار بدنه را می‌خواند؛ پس این parserِ کوچک‌تر باید پیش از parserِ سراسری بیاید.
app.use(['/api/auth', '/api/public'], express.json({ limit: '32kb' }));
app.use(express.json({ limit: '15mb' }));
// فقط مسیرهای API نشست می‌خواهند؛ فایل‌های استاتیک/صفحات/callbackهای درگاه دو جستجوی خطیِ بی‌فایده در Sessions/Users نمی‌سوزانند
app.use('/api', attachSession);
// شماره‌ی نسخه‌ی برنامه (کنار «خروج از حساب»): با هر دیپلوی ۰٫۰۱ بالا می‌رود — src/utils/buildVersion.js
app.get('/api/version', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ version: require('./src/utils/buildVersion').version() });
});
app.use('/api', enforcePasswordChange);
// Digital Asset Links برای اپ اندروید (TWA) — express.static پوشه‌های نقطه‌دار را سرو نمی‌کند
app.use('/.well-known', express.static(path.join(__dirname, 'public', '.well-known'), { dotfiles: 'allow' }));
app.use(express.static(path.join(__dirname, 'public'), {
  // HTML/JS/CSS/سرویس‌ورکر همیشه با سرور اعتبارسنجی شوند تا بعد از هر دیپلوی نسخه‌ی قدیمی (مرورگر/CDN) نمایش داده نشود
  setHeaders: function (res, file) { if (/\.(html|js|css)$/.test(file)) res.setHeader('Cache-Control', 'no-cache, must-revalidate'); }
}));
// عکس‌های آپلودشده (پروفایل/آلبوم/امضا/…) — روی همان DATA_DIRِ پایدار، نه public/uploads.
// نامِ فایل‌ها تصادفی و یکتاست (محتوا هرگز جایگزین نمی‌شود، فقط فایلِ جدید ساخته می‌شود)،
// پس کشِ طولانی‌مدت (immutable) کاملاً امن است.
// کنترلِ دسترسی: فقط پوشه‌های عمومیِ سایت (site/news) بدونِ ورود باز می‌شوند. عکسِ معلم‌ها (profiles) فقط وقتی بدونِ ورود باز است که در
// ویترینِ عمومیِ معلمانِ فعال استفاده شده باشد. بقیه (رسید، امضا، آلبوم، عکسِ کودکان…) نیازمندِ کوکیِ نشستِ معتبر است.
const PUBLIC_UPLOAD_DIRS = new Set(['site', 'news', 'logo']); // logo: لوگوی صفحه‌ی اول
function mediaSession(req) {
  const t = require('./src/utils/sessionCookie').cookieToken(req);
  return t ? resolveSessionByToken(t) : null;
}
app.use('/uploads', (req, res, next) => {
  const parts = req.path.split('/').filter(Boolean);
  const dir = parts[0] || '';
  if (PUBLIC_UPLOAD_DIRS.has(dir)) return next();
  if (dir === 'profiles') {
    const url = `/uploads${req.path}`;
    if (db.find('Teachers', (t) => t.Status === 'Active' && t.ImageUrl === url)) return next();
  }
  if (dir === 'album') { // گالریِ عمومیِ سایت فقط عکس‌هایی را نشان می‌دهد که مدیریت «عمومی» کرده و منتشرشده‌اند
    const url = `/uploads${req.path}`;
    if (db.find('ClassAlbum', (p) => !!p.PublicVisible && p.ImageUrl === url && isAlbumLive(p))) return next();
  }
  if (!mediaSession(req)) return res.status(401).type('text/plain').send('ورود لازم است.');
  return next();
}, express.static(UPLOADS_DIR, {
  maxAge: '30d', immutable: true, fallthrough: true,
  setHeaders: (res, file) => { // پوشه‌های خصوصی هرگز در کشِ مشترک (CDN/پروکسی) نمی‌نشینند
    const rel = path.relative(UPLOADS_DIR, file).split(path.sep)[0];
    if (!PUBLIC_UPLOAD_DIRS.has(rel)) res.setHeader('Cache-Control', 'private, max-age=86400');
  }
}), require('./src/utils/uploadSync').serveFromDb); // فایل روی دیسک نبود (دیسکِ ناپایدار) → از نسخه‌ی پشتیبانِ MariaDB
// خطِ دفاعیِ حداقلیِ نرخ روی کلِ API (نگاه کنید به rateLimit.js) — جدا از loginLimiter/sensitiveLimiter
// که رویِ مسیرهای حساس، سخت‌گیرانه‌تر عمل می‌کنند.
app.use('/api', generalApiLimiter);

// --- بدون نیاز به ورود ---
app.use('/api/auth', require('./src/routes/auth.routes'));
app.use('/api/public', require('./src/routes/public.routes'));

// --- نیازمند ورود (نقش‌ها داخل هر فایل route چک می‌شوند) ---
app.use('/api/founder', require('./src/routes/founder.routes'));
app.use('/api/manager', require('./src/routes/manager.routes'));
app.use('/api/insights', require('./src/routes/insights.routes'));
app.use('/api/memoryBook', require('./src/routes/memoryBook.routes'));
app.use('/api/notify', require('./src/routes/notify.routes'));
app.use('/api/teacher', require('./src/routes/teacher.routes'));
app.use('/api/parent', require('./src/routes/parent.routes'));
app.use('/api/people', require('./src/routes/people.routes'));
app.use('/api/finance', require('./src/routes/finance.routes'));
app.use('/api/payments', require('./src/routes/payments.routes'));
app.use('/api/contracts', require('./src/routes/contracts.routes'));
app.use('/api/growth', require('./src/routes/growth.routes'));
app.use('/api/skillmap', require('./src/routes/skillmap.routes'));
app.use('/api/growthReport', require('./src/routes/growthReport.routes'));
app.use('/api/messages', require('./src/routes/messages.routes'));
app.use('/api/album', require('./src/routes/album.routes'));
app.use('/api/enrollment', require('./src/routes/enrollment.routes'));
app.use('/api/dailyReport', require('./src/routes/dailyReport.routes'));
app.use('/api/consentForms', require('./src/routes/consentForms.routes'));
app.use('/api/signatures', require('./src/routes/signatures.routes'));
app.use('/api/bulkCharges', require('./src/routes/bulkCharges.routes'));
app.use('/api/installments', require('./src/routes/installments.routes'));
app.use('/api/homeFeedback', require('./src/routes/homeFeedback.routes'));
app.use('/api/systemSettings', require('./src/routes/systemSettings.routes'));
app.use('/api/classes', require('./src/routes/classes.routes'));
app.use('/api/news', require('./src/routes/news.routes'));
app.use('/api/database', require('./src/routes/database.routes'));
app.use('/api/uploads', require('./src/routes/uploads.routes'));
app.use('/api/push', require('./src/routes/push.routes'));
app.use('/api/pickup', require('./src/routes/pickup.routes'));
app.use('/api/incidents', require('./src/routes/incidents.routes'));
// صفحه‌یِ عمومیِ کارتِ تحویل (مقصدِ QR) — بدونِ ورود؛ فقط اطلاعاتِ حداقلی
app.get('/p/:token', require('./src/controllers/pickup.controller').publicCard);
app.use('/api/siteMedia', require('./src/routes/siteMedia.routes'));

app.get('/api/health', (req, res) => {
  const dbs = db.getStatus();
  res.status(dbs.failedWrites ? 503 : 200).json({ status: dbs.failedWrites ? 'degraded' : 'ok', message: 'سرور در حال اجراست', time: new Date().toISOString(), db: db.getStatus(), pdf: require('./src/pdf/engine').getEngineStatus() });
});

// بازگشت از درگاه پی‌پینگ (معادلِ doGet با پارامترهای code/refid در Code.gs)
app.get('/payping/callback', async (req, res) => {
  const pay = require('./src/controllers/payments.controller');
  const q = req.query || {};
  const result = await pay.handlePaypingCallback(q.code, q.refid || q.refId, q.clientrefid || q.clientRefId);
  res.type('html').send(pay.renderPaypingResultPage(result, require('./src/utils/systemUrl').originOf(req) + '/panel.html'));
});

// بازگشت از درگاه زرین‌پال (Authority + Status در query)
app.get('/zarinpal/callback', async (req, res) => {
  const pay = require('./src/controllers/payments.controller');
  const result = await pay.handleZarinpalCallback(req.query || {});
  res.type('html').send(pay.renderPaypingResultPage(result, `${require('./src/utils/systemUrl').originOf(req)}/panel.html#/myfinance`));
});

// PWA: مانیفست و سرویس‌ورکرِ حداقلی (معادلِ renderWebAppManifest_/renderServiceWorker_)
app.get('/manifest.webmanifest', (req, res) => {
  res.set('Cache-Control', 'no-cache').type('application/manifest+json').send(fs.readFileSync(path.join(__dirname, 'public', 'manifest.webmanifest'), 'utf8'));
});

/* ----------------------------------------------------------------------------
 *  اپلیکیشنِ اندروید (APK) + صفحه‌ی دانلود
 *   • فایل را در  public/downloads/hanakids.apk  بگذارید  (یا مسیرِ دیگر: APK_FILE=/path/app.apk)
 *   • یا اگر فایل جای دیگری میزبانی می‌شود:  APK_URL=https://…/Hanakids.apk  (دانلود به آن‌جا ریدایرکت می‌شود)
 *   • نسخه/تاریخ (اختیاری): public/downloads/app-version.json  →  {"version":"1.0.0","updated":"۲۱ مهر ۱۴۰۵"}
 *   صفحه‌ی /app از  /app-info.json  می‌فهمد فایل آماده است یا نه (تا دکمه‌ی دانلود «لینکِ مرده» نشود).
 * -------------------------------------------------------------------------- */
const APK_FILE = process.env.APK_FILE || path.join(__dirname, 'public', 'downloads', 'hanakids.apk');
function readAppVersion() { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'downloads', 'app-version.json'), 'utf8')) || {}; } catch (e) { return {}; } }
app.get('/app-info.json', (req, res) => {
  const v = readAppVersion(); let available = false; let sizeMB = null;
  if (process.env.APK_URL) available = true;
  else { try { const st = fs.statSync(APK_FILE); if (st.isFile() && st.size > 0) { available = true; sizeMB = Math.max(1, Math.round(st.size / 1048576)); } } catch (e) { /* فایل هنوز نیست */ } }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ android: { available, sizeMB, version: v.version || '', updated: v.updated || '', minAndroid: v.minAndroid || '7' } });
});
app.get('/download/android', (req, res) => {
  if (process.env.APK_URL) return res.redirect(302, process.env.APK_URL);
  if (!fs.existsSync(APK_FILE)) return res.status(404).type('text/plain; charset=utf-8').send('فایل اپلیکیشن هنوز بارگذاری نشده است.');
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Cache-Control', 'no-cache');
  res.download(APK_FILE, 'Hanakids.apk');
});
// صفحه‌ی دانلودِ اپ (اندروید + وب‌اپ آیفون) — /app  و  /download
app.get(['/app', '/download'], (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'app.html'));
});

// (مسیرِ /sw.js حذف شد: فایلِ public/sw.js قبل‌تر توسط express.static سرو می‌شد و این نسخه هرگز اجرا نمی‌شد)

// میانبر: /panel هم به همان پنل مدیریت اشاره می‌کند
app.get('/panel', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'panel.html'));
});

// صفحه‌ی جداگانه‌ی مدیریتِ دیتابیس (فقط مؤسس، با گیتِ رمزِ جداگانه)
app.get('/db-admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'db-admin.html'));
});

// هر مسیر ناشناخته‌ی غیر-API را به صفحه‌ی اصلی (SPA) برمی‌گرداند
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// خطای پیش‌بینی‌نشده در یک هندلر، هرگز نباید سرور را از کار بیندازد
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[server] خطای پیش‌بینی‌نشده:', err && err.stack ? err.stack : err);
  if (res.headersSent) return;
  if (err && err.type === 'entity.too.large') return res.status(413).json({ success: false, message: 'حجم فایل ارسالی بیش از حد مجاز است.' });
  res.status(500).json({ success: false, message: 'خطای داخلی سرور.' });
});
process.on('unhandledRejection', (e) => console.error('[server] unhandledRejection:', e && e.stack ? e.stack : e));

// خطایی که هیچ try/catch یا errorHandlerِ Express آن را نگرفته: ادامه‌ی اجرای پردازه در این حالت
// نامطمئن است (حافظه/state ممکن است خراب باشد) — امن‌ترین کار، تلاش برای ذخیره‌ی نوشتارهای
// معلقِ دیتابیس و سپس خروجِ کنترل‌شده است (بهتر از کرشِ خام یا ادامه‌ی نامطمئن).
process.on('uncaughtException', (e) => {
  console.error('[server] uncaughtException:', e && e.stack ? e.stack : e);
  db.flushSync();
  process.exit(1);
});

/** خاموشیِ آرام: دیگر اتصالِ جدید نگیر، منتظرِ اتصال‌های در حال پردازش بمان، نوشتارهای معلقِ دیتابیس را روی دیسک بنشان، بعد خارج شو. PaaSها معمولاً پیش از kill کردنِ کانتینر همین سیگنال‌ها را می‌فرستند؛ بدونِ این هندلر، نوشتارهای اخیر (که هنوز debounce نشده‌اند، یا در حالتِ MariaDB هنوز در صف‌اند) ممکن است در همان لحظه گم شوند. */
function gracefulShutdown(signal) {
  console.log(`\n🛑 دریافتِ ${signal} — درحالِ خاموشیِ آرام...`);
  httpServer.close(async () => {
    try {
      await db.waitForMysqlWrites();
      db.flushSync();
      console.log('✅ سرور بسته شد و دیتابیس ذخیره شد.');
    } catch (e) {
      console.error('⚠️ خطا هنگامِ خاموشیِ آرام (نادیده گرفته شد):', e.message);
    } finally {
      process.exit(0);
    }
  });
  // اگر بعد از ۱۰ ثانیه بسته نشد (اتصالِ آویزان)، به‌زور خارج شو تا دیپلوی گیر نکند
  setTimeout(() => { db.flushSync(); process.exit(0); }, 10000).unref();
}
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

async function start() {
  await db.ready();       // اول: اتصال به MariaDB (یا بارگذاریِ فایلِ JSON) کامل شود
  await seedIfEmpty();    // بعد: دادهٔ اولیه فقط اگر خالی بود ساخته شود
  try {
    const rep = await db.withBatch(() => require('./src/db/migrate').migrate()); // ساختارِ جدیدِ جدول‌ها/ستون‌های شمسی برای داده‌ی قبلی
    if (rep.jalaliRows || rep.salaries || rep.tuitions) console.log('🔧 مهاجرتِ داده:', JSON.stringify(rep));
  } catch (e) { console.error('⚠️ مهاجرتِ داده ناموفق بود:', e.message); }
  require('./src/utils/maintenance').startMaintenanceScheduler();
  require('./src/utils/push').ensureVapid();
  require('./src/utils/tuitionReminder').startTuitionReminderScheduler();
  require('./src/utils/notify').restartPolling();   // دریافتِ «کدِ اتصال» از ربات بله (فقط اگر فعال باشد)
  initRealtime(httpServer);
  httpServer.listen(PORT, () => {
    const info = db.getStatus();
    console.log(`✅ Hana ACD server is running on port ${PORT}`);
    console.log(`   حالتِ دیتابیس: ${info.driver === 'mysql' ? `MariaDB (${info.database})` : `فایل JSON (${info.database})`}`);
    // عیب‌یابیِ پایداریِ دیسک: یک فایلِ نشانه در DATA_DIR؛ اگر بعد از دیپلوی هنوز هست، دیسک پایدار است
    try {
      const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
      const marker = path.join(dataDir, '.persist-check');
      fs.mkdirSync(dataDir, { recursive: true });
      let upN = 0; try { upN = fs.readdirSync(path.join(dataDir, 'uploads')).reduce((n, d) => { try { return n + fs.readdirSync(path.join(dataDir, 'uploads', d)).length; } catch (e) { return n; } }, 0); } catch (e) { /* خالی */ }
      console.log(`   📁 DATA_DIR = ${path.resolve(dataDir)} — ${upN} فایلِ آپلودی`);
      if (fs.existsSync(marker)) console.log(`   ✅ دیسکِ داده از دیپلوی/ری‌استارتِ قبلی باقی مانده است (نشانه‌یِ ${fs.readFileSync(marker, 'utf8').trim()})`);
      else { fs.writeFileSync(marker, new Date().toISOString()); console.log('   ⚠️ نشانه‌یِ دیپلویِ قبلی پیدا نشد: یا اولین اجراست، یا DATA_DIR پایدار نیست (پوشه‌یِ دائمی باید همین مسیر باشد).'); }
    } catch (e) { console.log('   ⚠️ بررسیِ پایداریِ DATA_DIR ممکن نشد:', e.message); }
    require('./src/utils/uploadSync').syncUploads(); // برگرداندنِ عکس‌های گم‌شده از MariaDB + پشتیبان‌گیریِ عکس‌های فقط-دیسکی
    setTimeout(() => { require('./src/pdf/engine').warmUp().catch(() => {}); }, 3000).unref(); // گرم‌کردنِ موتورِ PDF (بعدِ بالا آمدنِ سرور)
  });
}
start().catch((err) => {
  console.error('❌ راه‌اندازیِ سرور با خطا مواجه شد:', err.message);
  process.exit(1);
});
