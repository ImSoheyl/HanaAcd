/**
 * موتورِ تبدیلِ HTML → PDF (جایگزینِ Utilities.newBlob(html).getAs('application/pdf') در Apps Script)
 *
 * ترتیبِ تلاش:
 *   ۱) WeasyPrint (پایتون) — سبک‌ترین گزینه (بدونِ مرورگر)، برای هاستِ کم‌حافظه توصیه می‌شود
 *   ۲) puppeteer-core / puppeteer  (+ CHROME_PATH یا @sparticuz/chromium یا کروم/کرومیومِ نصب‌شده روی سیستم)
 *   ۳) wkhtmltopdf (اگر روی سرور نصب باشد)
 *   ۴) هیچ‌کدام → null  و  سند به‌صورتِ HTML خام تحویل داده می‌شود (کلاینت با html2canvas خودش PDF می‌سازد —
 *      این حالت به‌خاطرِ عدمِ پشتیبانیِ CSSِ پیشرفته/گرادیان/فونتِ فارسی، کیفیتِ پایینی دارد).
 * هیچ‌کدام از این‌ها اجباری نیستند؛ نبودنشان برنامه را خراب نمی‌کند.
 */
const fs = require('fs');
const { spawn } = require('child_process');

/**
 * ⚠️ چرا PDFها روی PaaS «مزخرف» می‌شدند؟
 * @sparticuz/chromium کتابخانه‌های سیستمیِ همراهِ خودش (nss، atk، …) را فقط وقتی باز می‌کند که محیط
 * «Lambda/AL2023» تشخیص داده شود. روی کانتینرِ حداقلیِ پارس‌پک (RHEL/UBI) بدونِ این‌ها کرومیوم با
 * «error while loading shared libraries» بالا نمی‌آید، موتور بی‌صدا null برمی‌گرداند و همه‌ی PDFها
 * به html2canvas (عکس‌گرفتن از صفحه — محو و کج‌وکوله) برمی‌گردند.
 * این بلوک قبل از require شدنِ پکیج، پرچمِ لازم را می‌گذارد. غیرفعال‌کردن: CHROMIUM_BUNDLED_LIBS=off
 */
if (process.platform === 'linux' && String(process.env.CHROMIUM_BUNDLED_LIBS || '').toLowerCase() !== 'off'
    && !process.env.AWS_EXECUTION_ENV && !process.env.AWS_LAMBDA_JS_RUNTIME) {
  const major = Number(process.versions.node.split('.')[0]);
  if (major >= 20) process.env.AWS_LAMBDA_JS_RUNTIME = `nodejs${major >= 24 ? 24 : major >= 22 ? 22 : 20}.x`;
}

const SYSTEM_CHROME_PATHS = [
  process.env.CHROME_PATH, process.env.PUPPETEER_EXECUTABLE_PATH,
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
  '/snap/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean);

const WEASYPRINT_BINS = [process.env.WEASYPRINT_PATH, 'weasyprint', '/usr/bin/weasyprint', '/usr/local/bin/weasyprint'].filter(Boolean);
const WEASYPRINT_TIMEOUT_MS = 20000;

const LAUNCH_TIMEOUT_MS = 45000;    // حداکثرِ انتظار برای بالا آمدنِ مرورگر (اولین اجرا روی هاستِ کند باینری را از حالتِ فشرده باز می‌کند)
const TOTAL_BUDGET_MS = 30000;      // حداکثرِ زمانِ کلِ ساختِ یک PDF؛ بعدش HTML چاپی تحویل داده می‌شود
const DISABLE_MS = 90 * 1000;       // بعد از شکست، این‌قدر دوباره تلاش نکن (قبلاً ۱۰ دقیقه بود و یک کندیِ لحظه‌ای PDFها را ۱۰ دقیقه خراب می‌کرد)
const BROWSER_IDLE_MS = 3 * 60 * 1000; // بعدِ این‌همه بی‌کاری، کرومیوم بسته می‌شود تا روی هاستِ کم‌حافظه چیزی اشغال نکند
let browserPromise = null;
let lastEngine = 'none';
let disabledUntil = 0;
let lastUsedAt = 0;
let weasyprintMissing = false; // بعدِ اولین ENOENT دیگر هر بار تلاش نکن
let lastError = null;          // آخرین دلیلِ شکستِ موتور — در /api/health (فیلدِ pdf.lastError) و لاگ دیده می‌شود
let warmState = 'pending';     // pending | ok | failed | skipped

function noteError(where, e) {
  const msg = String((e && e.message) || e || 'unknown').split('\n')[0].slice(0, 300);
  lastError = `${where}: ${msg}`;
  console.error(`⚠️  موتورِ PDF (${where}) ناموفق بود → ${msg}`);
}

// هر ۶۰ ثانیه چک کن: اگر مرورگر مدتی استفاده نشده، ببندش (رَم را روی هاستِ محدود آزاد نگه‌دار)
setInterval(() => {
  if (browserPromise && Date.now() - lastUsedAt > BROWSER_IDLE_MS) {
    const bp = browserPromise; browserPromise = null;
    bp.then((b) => { try { b && b.close(); } catch (e) { /* */ } }).catch(() => {});
  }
}, 60000).unref();

/**
 * خنثی‌سازیِ HTML پیش از رندر: قالب‌ها خودکفا هستند (فونت base64، تصاویر data:)، پس هیچ تگِ بارگیرنده/اجراکننده‌ای لازم نیست.
 * اگر نامِ دانش‌آموز/متنِ گزارش یا هر داده‌ی دیگری با escape ناقص وارد قالب شود، مرورگرِ headless (دسترسی به شبکه‌ی داخلی/file://)
 * یا WeasyPrint (پیوستِ فایلِ محلی با <link rel=attachment>) می‌توانست فایل/آدرسِ داخلی بخواند و در PDF بگذارد.
 */
function neutralizeForPdf(html) {
  let h = String(html || '');
  h = h.replace(/<(script|iframe|object|embed|link|base|frame|frameset|applet)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  h = h.replace(/<(script|iframe|object|embed|link|base|frame|frameset|applet)\b[^>]*\/?>/gi, '');
  h = h.replace(/<meta\b(?![^>]*\bcharset\b)[^>]*>/gi, ''); // meta charset (فارسی) می‌ماند؛ meta refresh/… حذف
  h = h.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // هر آدرسِ غیر از data:/#/about: (http(s)، file، ftp، //host، javascript) در src/href/poster/xlink:href/url()
  h = h.replace(/\b(src|href|poster|xlink:href|background)\s*=\s*("([^"]*)"|'([^']*)')/gi, (m, attr, q, a, b) => {
    const v = String(a !== undefined ? a : b).trim();
    return /^(data:|#|about:blank)/i.test(v) ? m : `${attr}=""`;
  });
  h = h.replace(/url\(\s*(['"]?)\s*(?!data:|#)[^)'"]*\1\s*\)/gi, 'url()');
  h = h.replace(/@import[^;]*;/gi, '');
  return h;
}

function tryRequire(name) { try { return require(name); } catch (e) { return null; } }

/**
 * رندرِ HTML با WeasyPrint (پایتون) — بدونِ مرورگر، حافظه‌ی خیلی کمتری نسبت به کرومیوم مصرف می‌کند
 * و از @page/گرادیان/فونتِ فارسی/RTL به‌درستی پشتیبانی می‌کند. اگر نصب نباشد (ENOENT)، فقط یک‌بار
 * تلاش می‌کند و بعدش تا ری‌استارتِ پردازه سراغش نمی‌رود.
 */
function renderWithWeasyprint(html) {
  if (weasyprintMissing) return Promise.resolve(null);
  return new Promise((resolve) => {
    const bin = WEASYPRINT_BINS[0];
    const child = spawn(bin, ['-', '-'], { stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks = [];
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const timer = setTimeout(() => { try { child.kill(); } catch (e) { /* */ } finish(null); }, WEASYPRINT_TIMEOUT_MS);
    child.stdout.on('data', (c) => chunks.push(c));
    child.stderr.on('data', () => {}); // هشدارهای بی‌خطرِ CSS را نادیده بگیر
    child.on('error', (e) => { clearTimeout(timer); if (e && e.code === 'ENOENT') weasyprintMissing = true; finish(null); });
    child.on('close', () => {
      clearTimeout(timer);
      const buf = Buffer.concat(chunks);
      if (buf.length > 500) { lastEngine = 'weasyprint'; finish(buf); } else finish(null);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(html);
  });
}

async function launchBrowser() {
  // فقط puppeteer-core لود می‌شود؛ این پکیج (برخلافِ puppeteer کامل) هیچ باینریِ
  // کرومی را در زمانِ npm install دانلود نمی‌کند، پس build را خراب نمی‌کند.
  const pptr = tryRequire('puppeteer-core');
  if (!pptr) { noteError('puppeteer-core', 'پکیج نصب نیست'); return null; }
  const baseArgs = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--font-render-hinting=none'];

  // ۱) @sparticuz/chromium — باینریِ کرومیومِ فشرده‌شده که همراهِ خودِ پکیجِ npm نصب
  //    می‌شود (بدونِ نیازِ به دانلودِ جداگانه از storage.googleapis.com که روی
  //    هاستِ ما با خطای ۴۰۳ بلاک می‌شد)؛ گزینه‌ی اصلی و قابلِ‌اتکا روی PaaS.
  const sp = tryRequire('@sparticuz/chromium');
  if (sp) {
    const chromium = sp.default || sp;
    try {
      chromium.setGraphicsMode = false; // بدونِ WebGL؛ برای PDF لازم نیست و رَم کمتری مصرف می‌کند
      const exe = await chromium.executablePath();
      if (exe) return await pptr.launch({ executablePath: exe, args: chromium.args.concat(baseArgs), headless: 'shell', timeout: LAUNCH_TIMEOUT_MS });
    } catch (e) { noteError('chromium', e); }
  } else {
    noteError('chromium', '@sparticuz/chromium نصب نیست');
  }
  // ۲) کروم/کرومیومِ مشخص‌شده یا از قبل روی سیستم نصب‌شده (اگر باشد)
  for (const p of SYSTEM_CHROME_PATHS) {
    if (p && fs.existsSync(p)) {
      try { return await pptr.launch({ executablePath: p, args: baseArgs, headless: 'shell', timeout: LAUNCH_TIMEOUT_MS }); } catch (e) { noteError('system-chrome', e); }
    }
  }
  return null;
}

async function getBrowser() {
  if (!browserPromise) browserPromise = launchBrowser().catch((e) => { noteError('chromium', e); return null; });
  const b = await browserPromise;
  if (!b || (b.isConnected && !b.isConnected())) { browserPromise = null; return null; }
  lastUsedAt = Date.now();
  return b;
}

async function renderWithChromium(html) {
  const browser = await getBrowser();
  if (!browser) return null;
  const page = await browser.newPage();
  try {
    // PDF به جاوااسکریپت و شبکه نیاز ندارد: JS خاموش، و هر درخواستی جز data:/about:/blob: قطع می‌شود (SSRF/file:// بسته)
    await page.setJavaScriptEnabled(false).catch(() => {});
    await page.setRequestInterception(true);
    page.on('request', (rq) => { const u = rq.url(); if (/^(data:|about:|blob:)/i.test(u)) rq.continue(); else rq.abort('blockedbyclient').catch(() => {}); });
    await page.setContent(html, { waitUntil: 'load', timeout: 25000 });
    await page.evaluate(() => (document.fonts && document.fonts.ready) || null).catch(() => {});
    const buf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true, margin: { top: '0', right: '0', bottom: '0', left: '0' } });
    lastEngine = 'chromium';
    return Buffer.from(buf);
  } finally {
    await page.close().catch(() => {});
  }
}

function renderWithWkhtml(html) {
  return new Promise((resolve) => {
    let bin = null;
    for (const p of ['/usr/bin/wkhtmltopdf', '/usr/local/bin/wkhtmltopdf']) { if (fs.existsSync(p)) { bin = p; break; } }
    if (!bin) return resolve(null);
    const child = spawn(bin, ['--quiet', '--encoding', 'utf-8', '--page-size', 'A4', '--disable-local-file-access', '--disable-javascript', '--disable-external-links', '--disable-internal-links', '-', '-']);
    const chunks = [];
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const timer = setTimeout(() => { try { child.kill(); } catch (e) { /* */ } finish(null); }, 30000);
    child.stdout.on('data', (c) => chunks.push(c));
    child.on('error', () => { clearTimeout(timer); finish(null); });
    child.on('close', () => { clearTimeout(timer); const buf = Buffer.concat(chunks); lastEngine = 'wkhtmltopdf'; finish(buf.length > 200 ? buf : null); });
    child.stdin.on('error', () => {});
    child.stdin.end(html);
  });
}

function withTimeout(promise, ms) {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve('__timeout__'), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve(null); });
  });
}

async function renderPdfInner(html) {
  try {
    const w = await renderWithWeasyprint(html);
    if (w) return w;
  } catch (e) { /* ادامه */ }
  try {
    const a = await renderWithChromium(html);
    if (a && a.length > 500) return a;
  } catch (e) { noteError('chromium-render', e); browserPromise = null; }
  try {
    const b = await renderWithWkhtml(html);
    if (b) return b;
  } catch (e) { /* ادامه */ }
  return null;
}

/** HTML → Buffer(PDF) یا null اگر هیچ موتوری در دسترس نباشد / زمان تمام شود (هرگز گیر نمی‌کند) */
async function renderPdf(html) {
  if (process.env.PDF_ENGINE === 'off') return null;
  if (Date.now() < disabledUntil) return null;
  const r = await withTimeout(renderPdfInner(neutralizeForPdf(html)), TOTAL_BUDGET_MS);
  if (r && r !== '__timeout__') return r;
  // موتور در دسترس نیست یا کند است → چند لحظه دوباره امتحان نکن و مرورگرِ احتمالاً-آویزان را ببند
  disabledUntil = Date.now() + DISABLE_MS;
  if (r === '__timeout__' || !r) {
    const bp = browserPromise; browserPromise = null;
    if (bp) bp.then((b) => { try { b && b.close(); } catch (e) { /* */ } }).catch(() => {});
  }
  return null;
}

function getEngineStatus() { return { lastEngine, disabled: Date.now() < disabledUntil, warmUp: warmState, lastError }; }

/**
 * گرم‌کردنِ موتور هنگامِ بالا آمدنِ سرور: باینریِ کرومیوم یک‌بار باز و مرورگر امتحان می‌شود؛ اگر تا چند دقیقه کسی PDF نخواست
 * تایمرِ بی‌کاری خودش آن را می‌بندد (رَمِ اضافه نگه نمی‌دارد). این‌طوری اولین PDFِ کاربر با «شروعِ سرد» کند نمی‌شود، و اگر موتور کار نکند
 * دلیلش همان لحظه در لاگِ Node نوشته می‌شود. غیرفعال‌کردن: PDF_WARMUP=off
 */
async function warmUp() {
  if (process.env.PDF_ENGINE === 'off' || String(process.env.PDF_WARMUP || '').toLowerCase() === 'off') { warmState = 'skipped'; return; }
  try {
    const b = await getBrowser();
    if (b) {
      warmState = 'ok'; lastEngine = 'chromium';
      console.log('✅ موتورِ PDF (کرومیوم) آماده است');
      // عمداً همین‌جا بسته نمی‌شود: اگر هم‌زمان درخواستی به همین مرورگر رسیده باشد، بستنِ دستی رندرش را خراب می‌کرد.
      // تایمرِ بی‌کاری (BROWSER_IDLE_MS) بعد از چند دقیقه بی‌استفاده بودن خودش آن را می‌بندد و رَم آزاد می‌شود.
    } else {
      warmState = 'failed';
      console.error('❌ موتورِ PDF بالا نیامد؛ PDFها با کیفیتِ پایینِ مرورگر ساخته می‌شوند. دلیل:', lastError || 'نامشخص');
    }
  } catch (e) { warmState = 'failed'; noteError('warmup', e); }
}

process.on('exit', () => { /* مرورگر با خروجِ پردازه بسته می‌شود */ });

module.exports = { renderPdf, getEngineStatus, warmUp, _neutralizeForPdf: neutralizeForPdf };
