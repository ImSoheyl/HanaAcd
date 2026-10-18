const db = require('../db');
const { effectiveParentImage } = require('../utils/profilePhotos');
const { hashSessionToken } = require('../utils/crypto');
const { cookieToken, sameOrigin } = require('../utils/sessionCookie');

/**
 * توکن → session (یا null)؛ همان منطقِ attachSession، استخراج‌شده تا هم توسطِ
 * میان‌افزارِ HTTP و هم توسطِ اتصالِ Socket.io (بخشِ پیام‌رسانیِ زنده) استفاده شود.
 */
function resolveSessionByToken(token) {
  if (!token || typeof token !== 'string' || token.length > 200) return null;
  const th = hashSessionToken(token); // در DB فقط هشِ توکن نگهداری می‌شود
  const s = db.find('Sessions', (row) => row.Token === th);
  if (!s) return null;
  if (new Date(s.ExpiresAt).getTime() < Date.now()) {
    db.remove('Sessions', (row) => row.Token === th);
    return null;
  }
  const now = Date.now();
  if (!s.LastActiveAt || now - new Date(s.LastActiveAt).getTime() > 60000) {
    db.update('Sessions', (row) => row.Token === th, { LastActiveAt: new Date(now).toISOString() });
  }
  const user = db.find('Users', (u) => u.UserID === s.UserID);
  // کاربرِ حذف‌شده یا غیرفعال‌شده نباید با نشستِ قدیمی تا ۱۲ ساعت دسترسی داشته باشد
  if (!user || user.Status !== 'Active') {
    db.remove('Sessions', (row) => row.Token === th);
    return null;
  }
  return {
    userId: s.UserID,
    role: user.Role,              // نقشِ زنده از Users (نه snapshotِ لحظه‌ی ورود) تا تغییرِ نقش فوراً اعمال شود
    fullName: user.FullName || s.FullName,
    linkedId: user.LinkedID,
    imageUrl: effectiveParentImage(user),
    mustChangePassword: !!user.MustChangePassword
  };
}

/**
 * «تغییر نقش به معلم» — فقط برای مؤسس/مدیر. هدرِ X-Hana-Act-As: Teacher (سمتِ کلاینت) فقط یک «درخواست» است؛
 * اینجا بر اساسِ نقشِ زنده‌ی کاربر در DB اعتبارسنجی می‌شود، پس هیچ نقشِ دیگری نمی‌تواند با دستکاریِ هدر معلم شود.
 * role همچنان نقشِ واقعی می‌ماند؛ فقط actAsTeacher / actClassId اضافه می‌شود.
 */
function applyActAs(session, headers) {
  if (!session) return session;
  const want = String(headers['x-hana-act-as'] || '').toLowerCase();
  if (want === 'teacher' && (session.role === 'Founder' || session.role === 'Manager')) {
    session.actAsTeacher = true;
    const cls = String(headers['x-hana-act-class'] || '').slice(0, 80);
    session.actClassId = /^[\w.\-]+$/.test(cls) ? cls : '';
  }
  return session;
}

/**
 * توکن را از هدر Authorization: Bearer <token> می‌خواند، در جدول Sessions
 * پیدا می‌کند، منقضی‌بودن را چک می‌کند و session را روی req می‌گذارد.
 * چه نشست معتبر باشد چه نه، next() صدا زده می‌شود؛ خودِ route تصمیم
 * می‌گیرد که به req.session نیاز اجباری دارد یا نه (با requireAuth زیر).
 */
function attachSession(req, res, next) {
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (bearer) { req.session = applyActAs(resolveSessionByToken(bearer), req.headers); return next(); }
  const ck = cookieToken(req);
  if (!ck) { req.session = null; return next(); }
  // احرازِ کوکیایی: درخواست‌های تغییردهنده فقط با هدرِ سفارشیِ ضد-CSRF و Originِ هم‌میزبان پذیرفته می‌شوند
  const unsafe = !/^(GET|HEAD|OPTIONS)$/i.test(req.method);
  if (unsafe && (req.headers['x-hana-csrf'] !== '1' || !sameOrigin(req.headers))) { req.session = null; return next(); }
  req.session = applyActAs(resolveSessionByToken(ck), req.headers);
  req.sessionViaCookie = true;
  next();
}

/**
 * تا زمانی که MustChangePassword فعال است، فقط /api/auth/* (تغییر رمز، خروج، بررسی نشست) مجاز است.
 * پیش‌تر فقط فرانت این را اعمال می‌کرد؛ با curl می‌شد با رمزِ پیش‌فرض/موقت بدونِ تغییرِ آن به کل API دسترسی داشت.
 */
function enforcePasswordChange(req, res, next) {
  if (req.session && req.session.mustChangePassword && !req.path.startsWith('/auth/')) {
    return res.status(403).json({ success: false, code: 'MUST_CHANGE_PASSWORD', message: 'ابتدا باید رمز عبور خود را تغییر دهید.' });
  }
  next();
}

/** برای route هایی که حتماً باید کاربر لاگین کرده باشد */
function requireAuth(req, res, next) {
  if (!req.session) return res.status(401).json({ success: false, message: 'نشست نامعتبر است. لطفاً دوباره وارد شوید.' });
  next();
}

/** برای route هایی که فقط نقش‌های خاص اجازه دارند (مثلاً requireRole('Founder','Manager')) */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session) return res.status(401).json({ success: false, message: 'نشست نامعتبر است.' });
    // مؤسس/مدیر در «حالتِ معلم» به مسیرهایِ مخصوصِ معلم هم دسترسی دارد (محدوده‌ی کلاس در کنترلرها اعمال می‌شود)
    if (!roles.includes(req.session.role) && !(req.session.actAsTeacher && roles.includes('Teacher'))) {
      return res.status(403).json({ success: false, message: 'شما دسترسی لازم برای این عملیات را ندارید.' });
    }
    next();
  };
}

module.exports = { attachSession, requireAuth, requireRole, resolveSessionByToken, enforcePasswordChange };
