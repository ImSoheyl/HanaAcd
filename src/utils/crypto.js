/**
 * هشِ رمزِ عبور و توکن‌سازیِ امن.
 *
 * پیش‌تر SHA-256("password::salt") استفاده می‌شد که یک الگوریتمِ *سریع* است
 * (برایِ مقاصدِ checksum طراحی شده، نه رمزِ عبور) و در برابرِ حمله‌ی brute-force/
 * GPU-cracking عملاً ضعیف است. الان از bcrypt (کُندِ عمدی + salt-per-hash درونی)
 * استفاده می‌شود.
 *
 * سازگاریِ عقب‌رو: حساب‌هایی که هنوز هشِ SHA-256 قدیمی دارند (ستونِ PasswordHash
 * با فرمتِ hex-64 و نه با پیشوندِ «$2») همچنان با verifyPassword قابلِ ورود
 * هستند؛ در همان اولین ورودِ موفق، هش به‌صورتِ خودکار به bcrypt ارتقا پیدا
 * می‌کند (فراخوان باید ستونِ Users.PasswordHash را با result.upgradedHash
 * به‌روزرسانی کند). هیچ کاربری مجبور به تغییرِ رمز نمی‌شود (مگر اینکه
 * MustChangePassword روی حسابش فعال باشد — نگاه کنید به schema.js).
 *
 * ⚠️ توجهِ مهم برایِ هرکس این فایل را بعداً ویرایش می‌کند:
 * hashPassword/verifyPassword دیگر sync نیستند (bcrypt.hash/bcrypt.compare
 * به‌جایِ hashSync/compareSync استفاده می‌شوند) — هر دو یک Promise
 * برمی‌گردانند و باید با await صدا زده شوند. دلیل: نسخه‌ی sync، در طولِ
 * محاسبه (که با ۱۱ راند می‌تواند چند ده میلی‌ثانیه طول بکشد)، کاملِ
 * event loop را قفل می‌کند — یعنی در ساعتِ شلوغِ ورود، همه‌ی درخواست‌های
 * هم‌زمانِ سرور (نه فقط لاگین) معطل می‌مانند. نسخه‌ی async این مشکل را ندارد.
 */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const BCRYPT_ROUNDS = 11;

function generateSalt() {
  // فقط برایِ سازگاریِ اسکیمای قدیمی/ردیف‌هایِ Legacy نگه داشته شده؛
  // bcrypt نیازی به ستونِ Salt جدا ندارد (salt داخلِ خودِ هش تعبیه است).
  return crypto.randomUUID().replace(/-/g, '').substring(0, 16);
}

/** هشِ SHA-256 قدیمی — فقط برایِ *تأییدِ* حساب‌های قدیمی، هرگز برایِ هشِ جدید. */
function legacyHashPassword(password, salt) {
  return crypto.createHash('sha256').update(`${password}::${salt}`).digest('hex');
}

function isBcryptHash(hash) {
  return typeof hash === 'string' && /^\$2[aby]?\$/.test(hash);
}

/** هشِ bcryptِ جدید برایِ ثبت/بازنشانیِ رمز (async). آرگومانِ دومِ قدیمی (salt) دیگر پذیرفته نمی‌شود؛ bcrypt خودش تولیدش می‌کند. */
function hashPassword(password) {
  return bcrypt.hash(String(password), BCRYPT_ROUNDS);
}

/**
 * تأییدِ رمز در برابرِ ردیفِ Users (async). خروجی: Promise<{ ok, upgradedHash }>.
 * اگر حسابِ کاربر هنوز روی SHA-256 قدیمی باشد و رمز درست باشد، upgradedHash
 * پر می‌شود تا کنترلرِ فراخوان آن را در دیتابیس ذخیره کند (ارتقایِ شفاف).
 */
async function verifyPassword(password, user) {
  if (!user || !user.PasswordHash) return { ok: false, upgradedHash: null };
  if (isBcryptHash(user.PasswordHash)) {
    const ok = await bcrypt.compare(String(password), user.PasswordHash);
    return { ok, upgradedHash: null };
  }
  const ok = legacyHashPassword(String(password).trim(), user.Salt) === user.PasswordHash;
  return { ok, upgradedHash: ok ? await hashPassword(String(password).trim()) : null };
}

/** شناسه‌ی خوانا برای رکوردها (StudentID، TuitionID، …) — نیازی به تصادفیِ رمزنگاری‌ایمن ندارد. */
function newId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/**
 * توکنِ امن برایِ چیزهایی که حدس‌ناپذیریِ رمزنگاری‌ایمن لازم دارند (نشستِ ورود، …).
 * برخلافِ newId (که از Math.random استفاده می‌کند و فقط برایِ یکتاییِ شناسه کافی
 * است، نه امنیت)، این تابع از crypto.randomBytes می‌خواند — یک CSPRNG واقعی.
 * ۳۲ بایت = ۲۵۶ بیتِ آنتروپی، به‌صورتِ hex (۶۴ کاراکتر).
 */
function secureToken(prefix, bytes = 32) {
  return `${prefix || ''}${crypto.randomBytes(bytes).toString('hex')}`;
}

/**
 * توکنِ نشست «هش‌شده» در جدولِ Sessions ذخیره می‌شود (SHA-256). قبلاً توکنِ خام در DB بود؛ پس هر نسخه‌ی پشتیبان، خروجیِ db-admin یا
 * دسترسیِ خواندنیِ DB به معنای «ورود به‌جای همه‌ی کاربرانِ فعال» بود. حالا نشتِ DB دیگر توکنِ قابل‌استفاده نمی‌دهد.
 */
function hashSessionToken(token) {
  return 's256$' + require('crypto').createHash('sha256').update(String(token)).digest('hex');
}

module.exports = {
  hashSessionToken,
  generateSalt, hashPassword, verifyPassword, isBcryptHash, newId, secureToken
};
