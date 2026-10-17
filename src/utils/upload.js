/**
 * ذخیره‌سازیِ تصویر — نسخه‌ی فایل‌محور (جایگزینِ base64-in-row).
 *
 * ⚠️ تاریخچه برای هرکس بعداً این فایل را ویرایش می‌کند:
 * نسخه‌ی اول این تابع تصویر را به‌صورت فایلِ فیزیکی زیرِ public/uploads/
 * می‌نوشت؛ روی هاستِ Git-based PaaS آن پوشه بخشی از دیپلوی نبود و با هر
 * ری‌استارت خالی می‌شد → عکس‌ها گم می‌شدند. نسخه‌ی دوم برای رفعِ همان باگ،
 * تصویر را مستقیماً به‌صورت data-URI (base64) داخلِ همان ستونِ دیتابیس
 * (مثلاً ClassAlbum.ImageUrl) ذخیره می‌کرد — این واقعاً پایدار بود (چون
 * همراهِ خودِ رکورد persist می‌شد)، اما هزینه‌ی سنگینی داشت: هر عکس تا
 * ~5.3 مگابایتِ متن داخلِ یک ردیفِ JSON، که با معماریِ «کل فایل را در هر
 * نوشتن بازنویسی کن» (نگاه کنید به db/index.js) یعنی هر ثبتِ حضور و غیاب
 * یا هر لایک، کل حجمِ عکس‌های ذخیره‌شده را دوباره سریالایز می‌کرد.
 *
 * نسخه‌ی سوم (همین فایل): تصویر روی دیسک، زیرِ همان پوشه‌ای که db.json هم
 * آنجا نگه داشته می‌شود (DATA_DIR — یعنی همان جایی که مستندات/میزبانیِ
 * فعلی تضمین می‌کند پایدار و مستقل از دیپلوی است)، با یک نامِ تصادفیِ
 * محتوا-پایه ذخیره می‌شود؛ در دیتابیس فقط یک URL کوتاه مثلِ
 * «/uploads/album/9f3a1c2b4d5e.webp» نگه داشته می‌شود. نتیجه: هم پایداری
 * نسخه‌ی دوم را دارد (چون DATA_DIR همان دیسکِ پایدار است)، هم دیگر باعثِ
 * حجیم‌شدنِ ردیف‌های دیتابیس و بازنویسیِ کندِ آن نمی‌شود.
 *
 * فشرده‌سازی: اگر پکیجِ اختیاریِ «sharp» نصب باشد، تصویر پیش از ذخیره
 * resize/re-encode می‌شود (حداکثر بُعد ۱۶۰۰px، خروجیِ WebP با کیفیتِ ۸۲) —
 * هم حجمِ دیسک کمتر می‌شود هم بارگذاریِ صفحه در مرورگرِ کاربر سریع‌تر. اگر
 * sharp نصب/قابل‌اجرا نبود (مثلاً محیطِ میزبانیِ محدود که کامپایلِ بایناریِ
 * native را اجازه نمی‌دهد)، به‌صورتِ خودکار به ذخیره‌ی فایلِ خام (بدون
 * فشرده‌سازی) برمی‌گردد — هیچ‌وقت آپلود کاملاً از کار نمی‌افتد.
 *
 * سازگاریِ عقب‌رو: رکوردهای قدیمی که هنوز مقدارِ کاملِ «data:image/...;
 * base64,...» را ذخیره کرده‌اند دست‌نخورده می‌مانند و مثلِ قبل در
 * <img src="..."> کار می‌کنند؛ اسکریپتِ scripts/migrate-images-to-files.js
 * برای مهاجرتِ یک‌بارِ آن‌ها به همین قالبِ فایل‌محور نوشته شده است.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const PUBLIC_PATH_PREFIX = '/uploads/'; // نگاه کنید به server.js برای static-serve همین مسیر

const MIME_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const MIME_ALLOWLIST = new Set(Object.keys(MIME_EXT));
// امضای بایتِ اول فایل‌ها (magic number) — برای اطمینان از این‌که mimeType ادعاشده با محتوایِ واقعیِ
// بافر یکی است (دفاعِ سبک در برابرِ آپلودِ فایلِ غیرِ-تصویر با mimeType جعلی).
const MAGIC_CHECKS = {
  'image/png': (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/jpeg': (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8,
  'image/jpg': (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8,
  'image/gif': (b) => b.length > 3 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46,
  'image/webp': (b) => b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
};

const MAX_BYTES = 10 * 1024 * 1024; // سقفِ ورودیِ خام (پیش از فشرده‌سازی)؛ چون سرور خودش کوچک می‌کند، سقفِ بالاتری معقول است

let sharp = null;
try {
  // eslint-disable-next-line global-require, import/no-extraneous-dependencies
  sharp = require('sharp');
} catch (e) {
  sharp = null; // اختیاری: نبودش آپلود را خراب نمی‌کند، فقط فشرده‌سازی را غیرفعال می‌کند
}

function ensureUploadsRoot() {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function safeSubfolder(sub) {
  const cleaned = String(sub || 'misc').replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || 'misc';
}

function decodeDataUrl(base64Data, mimeType) {
  let mime = mimeType || '';
  let raw = String(base64Data);
  const m = raw.match(/^data:([^;]+);base64,(.*)$/s);
  if (m) { mime = mime || m[1]; raw = m[2]; }
  mime = String(mime).toLowerCase();
  raw = raw.replace(/\s/g, '');
  return { mime, raw };
}

/**
 * فشرده‌سازیِ اختیاری با sharp. هرگز throw نمی‌کند — در صورتِ هر خطایی
 * (فرمتِ غیرمنتظره، تصویرِ خراب، …) همان بافرِ اصلی را برمی‌گرداند تا
 * آپلود شکست نخورد.
 */
const COMPRESS_PROFILES = { profiles: { dim: 512, quality: 80 }, general: { dim: 900, quality: 80 }, logo: { dim: 512, quality: 90 } };

async function compressIfPossible(buffer, mime, sub) {
  if (!sharp) return { buffer, ext: MIME_EXT[mime], mime };
  try {
    const prof = COMPRESS_PROFILES[sub] || { dim: 1600, quality: 82 };
    const MAX_DIMENSION = prof.dim;
    const out = await sharp(buffer, { limitInputPixels: 40 * 1000 * 1000, failOn: 'error' }) // ~40MP؛ پیش‌فرضِ sharp 268MP است (بمبِ رمزگشایی → چند GB رم)
      .rotate() // چرخشِ خودکار بر اساسِ EXIF (عکسِ گوشی‌های موبایل معمولاً EXIF چرخشی دارند)
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: prof.quality })
      .toBuffer();
    // اگر به هر دلیلی نسخه‌ی «فشرده‌شده» بزرگ‌تر از اصلی شد (تصاویرِ خیلی کوچک/ساده)، همان اصلی را نگه دار.
    if (out.length > 0 && out.length < buffer.length) return { buffer: out, ext: 'webp', mime: 'image/webp' };
    return { buffer, ext: MIME_EXT[mime], mime };
  } catch (e) {
    if (/pixel limit|exceeds/i.test(String(e && e.message))) return { rejected: true };
    return { buffer, ext: MIME_EXT[mime], mime };
  }
}

/**
 * اعتبارسنجی + ذخیره‌ی یک تصویرِ base64 به‌صورتِ فایل روی دیسکِ پایدار.
 * ورودی: { base64Data, mimeType, subfolder }.
 * خروجی: Promise<{ success, url, message? }> — url یک مسیرِ نسبیِ کوتاه
 * («/uploads/<subfolder>/<id>.<ext>») است که مستقیماً در <img src="..."> و
 * در دیتابیس قابل‌استفاده است.
 */
async function saveBase64Image({ base64Data, mimeType, subfolder }) {
  if (!base64Data) return { success: false, message: 'تصویری ارسال نشده است.' };
  const { mime, raw } = decodeDataUrl(base64Data, mimeType);
  if (!MIME_ALLOWLIST.has(mime)) return { success: false, message: 'فرمتِ تصویر پشتیبانی نمی‌شود (فقط PNG/JPEG/WEBP/GIF).' };

  let buffer;
  try { buffer = Buffer.from(raw, 'base64'); } catch (e) { return { success: false, message: 'دادهٔ تصویر نامعتبر است.' }; }
  if (!buffer.length) return { success: false, message: 'دادهٔ تصویر نامعتبر است.' };
  if (buffer.length > MAX_BYTES) return { success: false, message: 'حجمِ تصویر بیش از حدِ مجاز است.' };

  const magicCheck = MAGIC_CHECKS[mime];
  if (magicCheck && !magicCheck(buffer)) {
    return { success: false, message: 'محتوایِ فایل با فرمتِ اعلام‌شده مطابقت ندارد.' };
  }

  const sub = safeSubfolder(subfolder);
  const compressed = await compressIfPossible(buffer, mime, sub);
  if (compressed.rejected) return { success: false, message: 'ابعادِ تصویر بیش از حدِ مجاز است.' };
  const dir = path.join(UPLOADS_DIR, sub);
  ensureUploadsRoot();
  fs.mkdirSync(dir, { recursive: true });

  const id = crypto.randomBytes(16).toString('hex');
  const fileName = `${id}.${compressed.ext}`;
  const filePath = path.join(dir, fileName);
  try {
    await fs.promises.writeFile(filePath, compressed.buffer);
  } catch (e) {
    return { success: false, message: `خطا در ذخیره‌سازیِ فایل: ${e.message}` };
  }

  // نسخه‌ی پشتیبان در MariaDB (غیرمسدودکننده برای موفقیتِ آپلود: اگر شکست خورد فایلِ دیسک همچنان هست و راه‌اندازیِ بعدی دوباره پشتیبان می‌گیرد)
  try { await require('../db').blobPut(`${sub}/${fileName}`, compressed.mime || mime, compressed.buffer); } catch (e) { console.warn('⚠️ پشتیبان‌گیریِ عکس در دیتابیس انجام نشد:', e.message); }

  return { success: true, url: `${PUBLIC_PATH_PREFIX}${sub}/${fileName}` };
}

/** آیا این مقدار یک ارجاعِ فایلِ آپلودی (چه فرمتِ جدید، چه data-URI قدیمی) است؟ برای منطقِ «آیا رسید/عکس ضمیمه شده» */
function isUploadedImageRef(value) {
  if (!value || typeof value !== 'string') return false;
  return value.indexOf('data:') === 0 || value.indexOf(PUBLIC_PATH_PREFIX) === 0;
}

/** حذفِ فیزیکیِ یک فایلِ آپلودشده از رویِ دیسک (برای پاک‌سازی هنگامِ حذفِ رکورد/جایگزینیِ عکس). بی‌خطر روی data-URI/عدمِ‌وجود. */
function deleteUploadedFile(url) {
  if (!url || typeof url !== 'string' || url.indexOf(PUBLIC_PATH_PREFIX) !== 0) return;
  const rel = url.slice(PUBLIC_PATH_PREFIX.length).split('?')[0];
  const root = path.resolve(UPLOADS_DIR);
  const filePath = path.resolve(root, rel);
  // فقط فایل‌های داخلِ UPLOADS_DIR؛ هر مسیری که با ../ یا مسیرِ مطلق بیرون بزند رد می‌شود (به‌جایِ حذفِ رشته‌ایِ «..»)
  if (!filePath.startsWith(root + path.sep)) return;
  try { Promise.resolve(require('../db').blobDelete(rel)).catch(() => {}); } catch (e) { /* */ }
  fs.unlink(filePath, () => {}); // best-effort — اگر فایل نبود یا خطا داد، بی‌سروصدا رد شو
}

module.exports = {
  saveBase64Image, isUploadedImageRef, deleteUploadedFile, UPLOADS_DIR, PUBLIC_PATH_PREFIX
};
