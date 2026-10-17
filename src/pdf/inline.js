/**
 * تبدیلِ تصاویرِ محلی (/uploads/...) به data-URI پیش از ساختِ PDF/HTMLِ چاپی.
 *
 * ریشه‌ی باگِ «امضا/مهر در PDF نمی‌آید»: موتورِ PDF برای امنیت هر src/url غیرِ data: را خالی می‌کند
 * (engine.js ← neutralizeForPdf)، ولی قالب‌های قرارداد/رضایت‌نامه آدرسِ نسبیِ /uploads/… می‌گذاشتند.
 * این ماژول فقط فایل‌های خودِ سامانه (پوشه‌های مجاز زیرِ UPLOADS_DIR) را می‌خواند؛ مسیرِ دلخواه/خارج از پوشه رد می‌شود.
 */
const fs = require('fs');
const path = require('path');
const { UPLOADS_DIR } = require('../utils/upload');

const OK_DIRS = new Set(['signatures', 'stamps', 'profiles', 'album', 'site', 'news', 'logo', 'receipts']);
const MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml' };
const cache = new Map(); // key: path|mtime|size → data URI
let sharp = null; try { sharp = require('sharp'); } catch (e) { sharp = null; }

async function toDataUri(sub, file) {
  const root = path.resolve(UPLOADS_DIR);
  const fp = path.resolve(root, sub, file);
  if (!fp.startsWith(root + path.sep)) return null;
  let st; try { st = fs.statSync(fp); } catch (e) { return null; }
  if (!st.isFile() || st.size > 12 * 1024 * 1024) return null;
  const key = `${fp}|${st.mtimeMs}|${st.size}`;
  if (cache.has(key)) return cache.get(key);
  let buf = fs.readFileSync(fp); const ext = path.extname(file).slice(1).toLowerCase(); let mime = MIME[ext] || 'application/octet-stream';
  if (sharp && ext !== 'svg') {
    try {
      const isMark = sub === 'signatures' || sub === 'stamps' || sub === 'logo';
      // امضا/مهر/لوگو: PNGِ شفاف (سازگار با همه‌ی موتورهای PDF)؛ عکس‌ها: JPEG سبک
      const img = sharp(buf).resize({ width: isMark ? 900 : 1100, withoutEnlargement: true });
      buf = await (isMark ? img.png({ compressionLevel: 9 }) : img.flatten({ background: '#ffffff' }).jpeg({ quality: 82 })).toBuffer();
      mime = isMark ? 'image/png' : 'image/jpeg';
    } catch (e) { /* خودِ فایلِ اصلی */ }
  }
  const uri = `data:${mime};base64,${buf.toString('base64')}`;
  if (cache.size > 200) cache.clear();
  cache.set(key, uri);
  return uri;
}

async function inlineLocalImages(html) {
  const s = String(html || '');
  const found = new Set(s.match(/\/uploads\/[a-z]+\/[\w.-]+\.(?:webp|png|jpe?g|gif|svg)/gi) || []);
  if (!found.size) return s;
  let out = s;
  for (const u of found) {
    const m = /^\/uploads\/([a-z]+)\/([\w.-]+)$/i.exec(u);
    if (!m || !OK_DIRS.has(m[1].toLowerCase())) continue;
    const uri = await toDataUri(m[1].toLowerCase(), m[2]);
    if (uri) out = out.split(u).join(uri);
  }
  return out;
}

module.exports = { inlineLocalImages };
