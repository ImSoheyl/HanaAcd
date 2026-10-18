/**
 * شماره‌ی نسخه‌ی خودکار — «۱٫۶۲»، «۱٫۶۳»، …
 *
 * با هر دیپلوی (یعنی هر بار که کدِ برنامه عوض شده باشد) ۰٫۰۱ بالا می‌رود.
 * شروع: ۱٫۶۲ (BASE_COUNTER = 162). اگر روی سرور فایلِ قدیمیِ شمارنده (با پایه‌ی دیگر، مثلاً ۲۰٫۰۰) باشد، یک‌بار به همین پایه بازنشانی می‌شود.
 * راه‌اندازیِ مجدد بدونِ تغییرِ کد (ری‌استارتِ ساده) نسخه را عوض نمی‌کند.
 *
 * روش: هنگامِ بالا آمدنِ سرور از فایل‌های کد (server.js، src/، public/ به‌جز رسانه‌ها) یک اثرانگشتِ محتوایی گرفته می‌شود
 * و با اثرانگشتِ ذخیره‌شده‌ی دیپلویِ قبلی (DATA_DIR/build-version.json) مقایسه می‌شود؛ اگر فرق داشت شمارنده یکی زیاد می‌شود.
 * شمارنده یک عددِ صحیح است و نمایش = شمارنده ÷ ۱۰۰ با دو رقمِ اعشار (۱۶۲ → ۱٫۶۲؛ بعد از ۱٫۹۹ → ۲٫۰۰).
 * اگر ذخیره‌ی فایل ممکن نباشد، برنامه خراب نمی‌شود و همان نسخه‌ی پایه نشان داده می‌شود.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', '..');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const STATE_FILE = path.join(DATA_DIR, 'build-version.json');
const BASE_COUNTER = 161; // دیپلویِ بعدی = ۱٫۶۲ (۱۶۲ ÷ ۱۰۰)

const SKIP_DIRS = new Set(['node_modules', '.git', 'data', 'uploads', 'downloads', 'images', 'fonts', 'android', 'docs', 'scripts', 'database']);
const CODE_EXT = new Set(['.js', '.css', '.html', '.json', '.webmanifest', '.svg', '.sql']);

function walk(dir, out) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  entries.sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const en of entries) {
    if (en.name.startsWith('.')) continue;
    const full = path.join(dir, en.name);
    if (en.isDirectory()) { if (!SKIP_DIRS.has(en.name)) walk(full, out); }
    else if (CODE_EXT.has(path.extname(en.name).toLowerCase())) out.push(full);
  }
}

function fingerprint() {
  const files = [path.join(ROOT, 'server.js')];
  walk(path.join(ROOT, 'src'), files);
  walk(path.join(ROOT, 'public'), files);
  const h = crypto.createHash('sha1');
  for (const f of files) {
    try { h.update(path.relative(ROOT, f)); h.update('\0'); h.update(fs.readFileSync(f)); h.update('\0'); } catch (e) { /* فایلِ ناپایدار را نادیده بگیر */ }
  }
  return h.digest('hex');
}

function format(counter) {
  const n = Math.max(BASE_COUNTER, Math.floor(Number(counter) || BASE_COUNTER));
  return (n / 100).toFixed(2);
}

let current = { counter: BASE_COUNTER, version: format(BASE_COUNTER) };

function init() {
  let state = null;
  try { state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch (e) { state = null; }
  let fp = '';
  try { fp = fingerprint(); } catch (e) { fp = ''; }
  // فایلِ شمارنده‌ی قدیمی (قبل از تغییرِ پایه به ۱٫۶۲) ← بازنشانی؛ فقط یک‌بار (state.base ثبت می‌شود)
  const legacy = !!state && state.base !== BASE_COUNTER;
  if (legacy) state = null;
  let counter = state && Number.isFinite(state.counter) ? state.counter : BASE_COUNTER;
  if (!state) counter = BASE_COUNTER + 1;                       // اولین دیپلوی روی این سرور (یا بعد از بازنشانی) = ۱٫۶۲
  else if (fp && state.fingerprint !== fp) counter += 1;        // کد تغییر کرده ← دیپلویِ جدید
  counter = Math.max(counter, BASE_COUNTER);
  current = { counter, version: format(counter) };
  if (!state || (fp && state.fingerprint !== fp)) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = STATE_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({ base: BASE_COUNTER, counter, version: current.version, fingerprint: fp, deployedAt: new Date().toISOString() }, null, 2));
      fs.renameSync(tmp, STATE_FILE);
    } catch (e) { console.warn('[version] ذخیره‌ی شماره‌ی نسخه ممکن نشد:', e.message); }
  }
  console.log('[version] نسخه‌ی برنامه: v' + current.version);
  return current;
}

init();
module.exports = { get: () => current, version: () => current.version };
