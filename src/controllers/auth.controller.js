const db = require('../db');
const { effectiveParentImage } = require('../utils/profilePhotos');
const { generateSalt, hashPassword, verifyPassword, secureToken, hashSessionToken } = require('../utils/crypto');
const { logAction } = require('../utils/log');

// هشِ bcryptِ ثابت برای برابرسازیِ زمانِ پاسخ وقتی نام‌کاربری وجود ندارد (رمزِ آن هرگز استفاده نمی‌شود)
const DUMMY_BCRYPT_HASH = require('bcryptjs').hashSync(require('crypto').randomBytes(16).toString('hex'), 11);
const SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000; // ۱۲ ساعت — همان مقدار Auth.gs

// قفلِ حساب پس از تلاش‌های ناموفقِ پیاپی — لایه‌ی دومِ دفاعی (لایه‌ی اول: loginLimiter رویِ IP)
// ۱) قفلِ «جفتِ (نام‌کاربری + IP)»: ۵ تلاشِ ناموفق → ۵ دقیقه مسدود. فقط همان IP مسدود می‌شود، پس مهاجم نمی‌تواند حسابِ مؤسس را برای صاحبش قفل کند.
// ۲) قفلِ سراسریِ حساب فقط برای حمله‌ی توزیع‌شده: ۲۰ تلاشِ ناموفق (از هر IP) → ۱۵ دقیقه.
// (قبلاً ۳ تلاش از هر جا = قفلِ ۵ دقیقه‌ایِ همه‌ی ورودها: هر کسی که نام‌کاربریِ مؤسس را می‌دانست می‌توانست او را دائماً بیرون نگه دارد.)
const MAX_FAILED_ATTEMPTS = 20;
const LOCKOUT_MS = 15 * 60 * 1000;
const PAIR_MAX_FAILS = 5; const PAIR_BLOCK_MS = 5 * 60 * 1000; const PAIR_WINDOW_MS = 15 * 60 * 1000;
const pairFails = new Map(); // key → { n, first, until }
function pairKey(username, req) { return `${String(username).trim().toLowerCase().slice(0, 80)}|${req.ip || ''}`; }
function pairBlockedMins(key) {
  const e = pairFails.get(key); const now = Date.now();
  if (e && e.until > now) return Math.max(1, Math.ceil((e.until - now) / 60000));
  return 0;
}
function pairRecordFail(key) {
  const now = Date.now();
  if (pairFails.size > 5000) pairFails.forEach((v, k) => { if (v.until < now && now - v.first > PAIR_WINDOW_MS) pairFails.delete(k); });
  let e = pairFails.get(key);
  if (!e || (e.until < now && now - e.first > PAIR_WINDOW_MS)) e = { n: 0, first: now, until: 0 };
  e.n += 1; if (e.n >= PAIR_MAX_FAILS) { e.until = now + PAIR_BLOCK_MS; e.n = 0; e.first = now; }
  pairFails.set(key, e); return e.until > now;
}

function minutesLeft(untilIso) {
  return Math.max(1, Math.ceil((new Date(untilIso).getTime() - Date.now()) / 60000));
}

/**
 * کوکیِ «رسانه»: فقط برای مسیرِ /uploads (Path=/uploads)، HttpOnly و SameSite=Lax. مرورگر آن را خودکار با <img src="/uploads/…"> می‌فرستد،
 * پس بدونِ هیچ تغییری در فرانت، رسید/امضا/آلبوم/عکسِ کودکان فقط برای کاربرِ واردشده باز می‌شوند. به APIها فرستاده نمی‌شود (API فقط Bearer می‌پذیرد → بدونِ خطرِ CSRF).
 */
const sc = require('../utils/sessionCookie');
function setMediaCookie(req, res, token) { sc.setSessionCookie(req, res, token, SESSION_LIFETIME_MS); }
function clearMediaCookie(res) { sc.clearSessionCookie(res); }

/** POST /api/auth/login  { username, password } */
async function login(req, res) {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.json({ success: false, message: 'نام کاربری و رمز عبور را وارد کنید.' });
  }

  if (typeof username !== 'string' || typeof password !== 'string' || username.length > 80 || password.length > 256) {
    return res.json({ success: false, message: 'نام کاربری یا رمز عبور اشتباه است.' });
  }
  const pk = pairKey(username, req);
  const blockedMins = pairBlockedMins(pk); // برای کاربرِ موجود و ناموجود یکسان است (بدونِ افشای وجودِ حساب)
  if (blockedMins) {
    return res.json({ success: false, locked: true, message: `به‌دلیلِ تلاش‌های ناموفقِ زیاد از این دستگاه/شبکه، ورود موقتاً مسدود شد. حدودِ ${blockedMins} دقیقه‌ی دیگر دوباره امتحان کنید.` });
  }

  const { normalizeNationalId } = require('../utils/validation');
  let uname = require('../utils/jalali').normalizeDigits(String(username == null ? '' : username)).trim().toLowerCase();
  let user = db.find('Users', (u) => String(u.Username).toLowerCase() === uname);
  if (!user && /^\d{8,9}$/.test(uname)) { uname = normalizeNationalId(uname); user = db.find('Users', (u) => String(u.Username) === uname); } // صفرِ ابتدایی افتاده
  const GENERIC_FAIL = 'نام کاربری یا رمز عبور اشتباه است.';
  if (!user) {
    // هزینه‌ی زمانیِ یکسان با حالتِ «کاربر هست» (جلوگیری از timing-based enumeration)
    await verifyPassword(String(password), { PasswordHash: DUMMY_BCRYPT_HASH });
    logAction('', username, 'LOGIN_FAILED', 'کاربر یافت نشد');
    pairRecordFail(pk);
    return res.json({ success: false, message: GENERIC_FAIL });
  }

  // قفلِ فعال؟
  if (user.LockedUntil && new Date(user.LockedUntil).getTime() > Date.now()) {
    const mins = minutesLeft(user.LockedUntil);
    logAction(user.UserID, username, 'LOGIN_BLOCKED_LOCKED', `قفل تا ${user.LockedUntil}`);
    return res.json({ success: false, locked: true, message: `به‌دلیلِ تلاش‌های ناموفقِ زیاد، این حساب موقتاً قفل شده. حدودِ ${mins} دقیقه‌ی دیگر دوباره امتحان کنید.` });
  }

  const attempt = await verifyPassword(password, user);
  // حسابِ غیرفعال فقط پس از رمزِ درست پیام «غیرفعال» می‌گیرد؛ در غیر این صورت وجودِ حساب لو نمی‌رود
  if (attempt.ok && user.Status !== 'Active') {
    return res.json({ success: false, message: 'این حساب کاربری غیرفعال است. لطفاً با مدیریت تماس بگیرید.' });
  }
  if (!attempt.ok) {
    pairRecordFail(pk);
    const failCount = (Number(user.FailedLoginCount) || 0) + 1;
    if (failCount >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = new Date(Date.now() + LOCKOUT_MS).toISOString();
      db.update('Users', (u) => u.UserID === user.UserID, { FailedLoginCount: 0, LockedUntil: lockedUntil });
      logAction(user.UserID, username, 'LOGIN_LOCKED', `${failCount} تلاشِ ناموفقِ پیاپی`);
      return res.json({ success: false, locked: true, message: `به‌دلیلِ ${failCount} تلاشِ ناموفقِ پیاپی، این حساب به‌مدتِ ۱۵ دقیقه قفل شد.` });
    }
    db.update('Users', (u) => u.UserID === user.UserID, { FailedLoginCount: failCount });
    logAction(user.UserID, username, 'LOGIN_FAILED', 'رمز عبور نادرست');
    return res.json({ success: false, message: GENERIC_FAIL });
  }

  // توکنِ نشست: تصادفیِ رمزنگاری‌ایمن (crypto.randomBytes)، نه Math.random —
  // نگاه کنید به توضیحِ secureToken در utils/crypto.js.
  const token = secureToken('T-');
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_LIFETIME_MS);
  db.insert('Sessions', {
    Token: hashSessionToken(token),
    UserID: user.UserID,
    Role: user.Role,
    FullName: user.FullName,
    CreatedAt: now.toISOString(),
    ExpiresAt: expires.toISOString()
  });
  // موفقیت: صفرکردنِ شمارنده/قفل + (در صورتِ نیاز) ارتقایِ خاموشِ هشِ قدیمی به bcrypt
  pairFails.delete(pk);
  const patch = { LastLogin: now.toISOString(), FailedLoginCount: 0, LockedUntil: '' };
  if (attempt.upgradedHash) patch.PasswordHash = attempt.upgradedHash;
  db.update('Users', (u) => u.UserID === user.UserID, patch);
  logAction(user.UserID, username, 'LOGIN_SUCCESS', '');

  res.locals.loginOk = true; // برای loginLimiter: ورودِ موفق از سهمیه کم می‌شود
  setMediaCookie(req, res, token);
  return res.json({
    success: true,
    token,
    role: user.Role,
    fullName: user.FullName,
    userId: user.UserID,
    linkedId: user.LinkedID,
    imageUrl: effectiveParentImage(user),
    mustChangePassword: !!user.MustChangePassword
  });
}

/** GET /api/auth/session  (Authorization: Bearer <token>) */
function validateSessionHandler(req, res) {
  const session = req.session; // middleware/auth.js از قبل این را ست کرده
  if (!session) return res.json({ valid: false, message: 'نشست یافت نشد. لطفاً دوباره وارد شوید.' });
  // نشست‌های قبل از این نسخه کوکیِ رسانه ندارند؛ با اولین اعتبارسنجیِ پنل صادر می‌شود
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (bearer) setMediaCookie(req, res, bearer); // مهاجرتِ نشست‌های قدیمیِ localStorage → کوکیِ HttpOnly
  return res.json({ valid: true, ...session });
}

/** POST /api/auth/logout */
function logout(req, res) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || sc.cookieToken(req);
  db.remove('Sessions', (s) => s.Token === hashSessionToken(token));
  clearMediaCookie(res);
  // اگر کاربر دیگر نشستِ فعالی ندارد، سوکت‌هایش هم بسته شود
  if (req.session && !db.find('Sessions', (s) => s.UserID === req.session.userId)) {
    try { require('../realtime').disconnectUser(req.session.userId); } catch (e) { /* realtime اختیاری است */ }
  }
  return res.json({ success: true });
}

/** POST /api/auth/change-password  { oldPassword, newPassword } */
async function changePassword(req, res) {
  const session = req.session;
  if (!session) return res.json({ success: false, message: 'نشست نامعتبر است. لطفاً دوباره وارد شوید.' });

  const { oldPassword, newPassword } = req.body || {};
  if (typeof newPassword !== 'string' || typeof oldPassword !== 'string') {
    return res.json({ success: false, message: 'ورودی نامعتبر است.' });
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.json({ success: false, message: 'رمز جدید باید بین ۸ تا ۱۲۸ کاراکتر باشد.' });
  }
  if (newPassword === oldPassword) {
    return res.json({ success: false, message: 'رمز جدید باید با رمز فعلی متفاوت باشد.' });
  }
  const user = db.find('Users', (u) => u.UserID === session.userId);
  if (!user) return res.json({ success: false, message: 'کاربر یافت نشد.' });
  if (newPassword.trim().toLowerCase() === String(user.Username || '').trim().toLowerCase()) {
    return res.json({ success: false, message: 'رمز جدید نمی‌تواند همان نام کاربری (کد ملی) باشد.' });
  }

  const attempt = await verifyPassword(oldPassword, user);
  if (!attempt.ok) {
    return res.json({ success: false, message: 'رمز عبور فعلی نادرست است.' });
  }
  const newHash = await hashPassword(newPassword);
  // با تغییرِ موفقِ رمز، پرچمِ «رمزِ پیش‌فرض/اجباری» (در صورتِ وجود) هم پاک می‌شود.
  db.update('Users', (u) => u.UserID === user.UserID, { PasswordHash: newHash, Salt: generateSalt(), MustChangePassword: false });
  // تغییرِ رمز = باطل‌شدنِ همه‌ی نشست‌های دیگرِ این کاربر (دستگاهِ گم‌شده/نشستِ دزدیده‌شده)
  const currentToken = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || sc.cookieToken(req);
  db.remove('Sessions', (s) => s.UserID === user.UserID && s.Token !== hashSessionToken(currentToken));
  logAction(user.UserID, '', 'PASSWORD_CHANGED', '');
  return res.json({ success: true, message: 'رمز عبور با موفقیت تغییر یافت.' });
}

/**
 * POST /api/auth/keep-password  { password }
 * «ادامه با همین رمز»: پرچمِ تغییرِ اجباری را بدونِ عوض‌کردنِ رمز برمی‌دارد.
 * برایِ جلوگیری از سوءاستفاده از نشستِ دزدیده‌شده، لازم است رمزِ فعلی دوباره وارد شود.
 */
async function keepPassword(req, res) {
  const session = req.session;
  if (!session) return res.json({ success: false, message: 'نشست نامعتبر است. لطفاً دوباره وارد شوید.' });
  const { password } = req.body || {};
  if (typeof password !== 'string' || !password) return res.json({ success: false, message: 'رمز فعلی را وارد کنید.' });
  const user = db.find('Users', (u) => u.UserID === session.userId);
  if (!user) return res.json({ success: false, message: 'کاربر یافت نشد.' });
  const attempt = await verifyPassword(password, user);
  if (!attempt.ok) return res.json({ success: false, message: 'رمز عبور فعلی نادرست است.' });
  db.update('Users', (u) => u.UserID === user.UserID, { MustChangePassword: false });
  logAction(user.UserID, '', 'PASSWORD_KEPT', '');
  return res.json({ success: true });
}

module.exports = { login, validateSessionHandler, logout, changePassword, keepPassword };
