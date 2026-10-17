/**
 * «آنلاین بودن» برای پیام‌رسان — بدونِ وب‌سوکت: هر nnstance از auth middleware، ستونِ
 * LastActiveAt نشستِ جاری را (حداکثر هر ۳۰ ثانیه) به‌روز می‌کند؛ اینجا فقط همان را می‌خوانیم.
 */
const db = require('../db');
const { isSocketOnline } = require('../realtime');

const ONLINE_WINDOW_MS = 90 * 1000; // در ۹۰ ثانیه‌ی اخیر فعال بوده = «آنلاین» (fallback وقتی سوکتِ زنده‌ای نیست)

/** جدیدترین LastActiveAt/CreatedAt میانِ نشست‌های معتبرِ یک کاربر (ISO یا null) */
function lastActiveOf(userId) {
  const rows = db.filter('Sessions', (s) => String(s.UserID) === String(userId));
  let best = null;
  rows.forEach((s) => {
    const t = s.LastActiveAt || s.CreatedAt;
    if (t && (!best || new Date(t) > new Date(best))) best = t;
  });
  return best;
}
function isOnline(userId) {
  if (isSocketOnline(userId)) return true; // اتصالِ زنده‌ی Socket.io → قطعاً آنلاین، بدونِ نیاز به پنجره‌ی زمانی
  const t = lastActiveOf(userId);
  return !!t && (Date.now() - new Date(t).getTime()) < ONLINE_WINDOW_MS;
}
/** {online, lastActiveAt} برای چندین کاربر با یک‌بار خواندنِ جدولِ Sessions */
function presenceMap(userIds) {
  const rows = db.all('Sessions');
  const best = {};
  rows.forEach((s) => {
    const t = s.LastActiveAt || s.CreatedAt; if (!t) return;
    const k = String(s.UserID);
    if (!best[k] || new Date(t) > new Date(best[k])) best[k] = t;
  });
  const out = {};
  (userIds || []).forEach((id) => {
    const t = best[String(id)] || null;
    const heartbeatOnline = !!t && (Date.now() - new Date(t).getTime()) < ONLINE_WINDOW_MS;
    out[id] = { lastActiveAt: t, online: isSocketOnline(id) || heartbeatOnline };
  });
  return out;
}

module.exports = { isOnline, lastActiveOf, presenceMap, ONLINE_WINDOW_MS };
