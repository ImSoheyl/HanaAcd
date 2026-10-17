/**
 * همگام‌سازیِ عکس‌های آپلودی بینِ دیسک (DATA_DIR/uploads) و MariaDB (جدولِ UploadBlobs).
 *
 * چرا؟ روی بعضی هاست‌ها (مثلِ چابکان) پوشه‌ی دائمی ممکن است درست نصب نشود یا با هر «استقرار مجدد» خالی شود؛
 * ولی MariaDB همیشه پایدار است. پس هر عکس هم روی دیسک و هم در دیتابیس نگه داشته می‌شود:
 *   ۱) هنگامِ بالا آمدن: عکس‌هایی که در دیتابیس هست ولی روی دیسک نیست، به دیسک برمی‌گردند.
 *   ۲) عکس‌هایی که فقط روی دیسک هستند (از قبل از این نسخه) یک‌بار به دیتابیس کپی می‌شوند.
 *   ۳) اگر درخواستی برای عکسی بیاید که روی دیسک نیست ولی در دیتابیس هست، همان لحظه از دیتابیس سرو می‌شود.
 */
const fs = require('fs');
const path = require('path');
const db = require('../db');
const { UPLOADS_DIR } = require('./upload');

const REL_RE = /^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\.(png|jpe?g|webp|gif)$/;
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const extOf = (rel) => rel.split('.').pop().toLowerCase();

function listDiskFiles() {
  const out = [];
  let dirs = []; try { dirs = fs.readdirSync(UPLOADS_DIR, { withFileTypes: true }); } catch (e) { return out; }
  dirs.filter((d) => d.isDirectory()).forEach((d) => {
    let files = []; try { files = fs.readdirSync(path.join(UPLOADS_DIR, d.name)); } catch (e) { return; }
    files.forEach((f) => { const rel = `${d.name}/${f}`; if (REL_RE.test(rel)) out.push(rel); });
  });
  return out;
}

async function syncUploads() {
  if (!db.blobsEnabled()) { console.log('   ℹ️ پشتیبان‌گیریِ عکس‌ها در دیتابیس غیرفعال است (فقط در حالتِ MariaDB کار می‌کند).'); return; }
  try {
    const inDb = new Set((await db.blobKeys()) || []);
    const onDisk = new Set(listDiskFiles());
    let restored = 0, backed = 0, failed = 0;
    for (const rel of inDb) { // دیتابیس → دیسک
      if (onDisk.has(rel) || !REL_RE.test(rel)) continue;
      try {
        const b = await db.blobGet(rel); if (!b) continue;
        const abs = path.join(UPLOADS_DIR, rel); fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, b.data); restored++;
      } catch (e) { failed++; }
    }
    for (const rel of onDisk) { // دیسک → دیتابیس
      if (inDb.has(rel)) continue;
      try { await db.blobPut(rel, MIME[extOf(rel)] || 'application/octet-stream', fs.readFileSync(path.join(UPLOADS_DIR, rel))); backed++; } catch (e) { failed++; }
    }
    console.log(`   🖼️ عکس‌ها: ${inDb.size} در دیتابیس، ${restored} مورد به دیسک برگردانده شد، ${backed} مورد در دیتابیس پشتیبان‌گیری شد${failed ? `، ${failed} خطا` : ''}.`);
  } catch (e) { console.warn('   ⚠️ همگام‌سازیِ عکس‌ها ناموفق بود:', e.message); }
}

/** میان‌افزارِ آخرِ مسیرِ /uploads: فایل روی دیسک نبود → از دیتابیس سرو کن (و روی دیسک هم برگردان). کنترلِ دسترسی پیش‌تر در server.js انجام شده. */
async function serveFromDb(req, res, next) {
  try {
    let rel; try { rel = decodeURIComponent(req.path).replace(/^\/+/, ''); } catch (e) { return next(); }
    if (!REL_RE.test(rel)) return next();
    const b = await db.blobGet(rel); if (!b) return next();
    try { const abs = path.join(UPLOADS_DIR, rel); fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, b.data); } catch (e) { /* فقط کش */ }
    res.type(b.mime).setHeader('Cache-Control', 'private, max-age=86400');
    return res.send(b.data);
  } catch (e) { return next(); }
}

module.exports = { syncUploads, serveFromDb };
