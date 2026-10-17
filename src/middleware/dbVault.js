/**
 * «ولت» دسترسیِ پنلِ دیتابیس — یک لایه‌ی امنیتیِ اضافه، جدا از نشستِ عادیِ
 * ورود. حتی مؤسسی که از قبل لاگین کرده، برای بازکردنِ صفحه‌ی دیتابیس باید
 * یک‌بارِ دیگر رمزِ عبورِ خودش را وارد کند (verifyVaultAccess). در صورتِ
 * موفقیت یک توکنِ کوتاه‌مدت (پیش‌فرض ۲ ساعت) صادر می‌شود که باید در هدرِ
 * X-DB-Vault برای تمامِ درخواست‌های دیگرِ /api/database/* ارسال شود.
 *
 * این توکن‌ها فقط در حافظه نگه‌داری می‌شوند (نه در دیتابیس) — یعنی با
 * ری‌استارتِ سرور همه باطل می‌شوند و باید دوباره رمز وارد شود؛ این رفتار
 * عمدی است (هرچه دسترسی به این صفحه سخت‌گیرانه‌تر، بهتر).
 */
const crypto = require('crypto');

const VAULT_LIFETIME_MS = 2 * 60 * 60 * 1000; // ۲ ساعت
const vaultTokens = new Map(); // token -> { userId, expiresAt }

function issueVaultToken(userId) {
  const token = 'VLT-' + crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + VAULT_LIFETIME_MS;
  vaultTokens.set(token, { userId, expiresAt });
  return { token, expiresAt };
}

function revokeVaultToken(token) {
  vaultTokens.delete(token);
}

/** پاک‌سازیِ توکن‌های منقضی‌شده (روی هر بررسی صدا زده می‌شود، هزینه‌اش ناچیز است) */
function sweepExpired() {
  const now = Date.now();
  vaultTokens.forEach((v, k) => { if (v.expiresAt < now) vaultTokens.delete(k); });
}

/** میان‌افزارِ Express: هدرِ X-DB-Vault را چک می‌کند و باید با userId نشستِ فعلی یکی باشد */
function requireVaultAccess(req, res, next) {
  sweepExpired();
  const token = req.headers['x-db-vault'] || '';
  const entry = token && vaultTokens.get(token);
  if (!entry || entry.userId !== req.session.userId || entry.expiresAt < Date.now()) {
    return res.status(401).json({ success: false, code: 'VAULT_REQUIRED', message: 'برای این بخش باید دوباره رمز عبور خود را تایید کنید.' });
  }
  // با هر استفاده، عمرِ توکن کمی تمدید می‌شود (کاربرِ فعال قطع نشود)
  entry.expiresAt = Date.now() + VAULT_LIFETIME_MS;
  next();
}

module.exports = { issueVaultToken, revokeVaultToken, requireVaultAccess };
