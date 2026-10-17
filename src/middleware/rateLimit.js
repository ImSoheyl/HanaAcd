/**
 * محدودیتِ نرخِ درخواست — لایه‌ی دفاعیِ اول در برابرِ brute-force، جدا از
 * قفلِ حساب که در auth.controller.js پیاده شده (آن روی «هر حساب»، این روی
 * «هر IP» کار می‌کند؛ با هم یک دفاعِ دو لایه می‌سازند).
 */
const rateLimit = require('express-rate-limit');

/** لاگین: حداکثر ۱۰ تلاش در ۱۵ دقیقه از یک IP (صرف‌نظر از این‌که کدام حساب را هدف بگیرد). */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  // پشتِ NATِ مدرسه/مهدکودک ده‌ها والد از یک IP وارد می‌شوند؛ فقط تلاش‌های «ناموفق» باید شمرده شوند
  // login همیشه HTTP 200 برمی‌گرداند؛ کنترلر در موفقیت res.locals.loginOk=true می‌گذارد
  skipSuccessfulRequests: true,
  requestWasSuccessful: (req, res) => res.locals && res.locals.loginOk === true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'تعدادِ تلاش‌های ورود از این IP زیاد بوده؛ چند دقیقه صبر کنید.' },
  handler: (req, res, next, options) => res.status(options.statusCode).json(options.message)
});

/** حساس‌ترِ عمومی (تغییرِ رمز، ورودِ دیتابیس‌ولت): سخت‌گیرانه‌تر. */
const sensitiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'تعدادِ درخواست‌ها زیاد بوده؛ چند دقیقه صبر کنید.' },
  handler: (req, res, next, options) => res.status(options.statusCode).json(options.message)
});

/** عمومی روی کل /api: خط دفاعیِ حداقلی در برابرِ اسکریپت‌های تکرارشونده روی مسیرهای نوشتاری بدون rate-limit اختصاصی. سخاوتمندانه تا کاربرِ عادی هرگز به آن برخورد نکند. */
const generalApiLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'تعدادِ درخواست‌ها از این IP در بازه‌ی کوتاه زیاد بوده؛ کمی صبر کنید.' },
  handler: (req, res, next, options) => res.status(options.statusCode).json(options.message)
});

module.exports = { loginLimiter, sensitiveLimiter, generalApiLimiter };
