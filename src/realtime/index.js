/**
 * پیام‌رسانیِ زنده — لایه‌ی نازکِ Socket.io رویِ همان REST API موجود.
 * REST هم‌چنان مرجعِ ذخیره‌سازی/مجوزهاست (پیام واقعاً از همان‌جا ثبت می‌شود)؛
 * این‌جا فقط اعلانِ لحظه‌ای (پیامِ جدید/دیده‌شد/در حال تایپ/آنلاین) رد و بدل
 * می‌شود — اگر سوکت قطع باشد، Pollingِ قبلیِ فرانت هم‌چنان به‌عنوانِ Fallback کار می‌کند.
 */
const { Server } = require('socket.io');
const { resolveSessionByToken } = require('../middleware/auth');
const { cookieToken, sameOrigin } = require('../utils/sessionCookie');
/** توکن از auth.token (کلاینتِ غیرمرورگری) یا از کوکیِ HttpOnly (مرورگر). برای کوکی، Origin باید هم‌میزبان باشد (ضدِ Cross-Site WebSocket Hijacking). */
function socketToken(s) {
  const t = s.handshake.auth && s.handshake.auth.token;
  if (typeof t === 'string' && t.length > 20) return t;
  if (!sameOrigin(s.handshake.headers || {})) return '';
  return cookieToken(s.handshake.headers && s.handshake.headers.cookie || '');
}

let io = null;
// userId (string) → Set<socket.id> — برایِ دانستنِ این‌که کاربر «الان» حداقل یک تبِ باز دارد
const onlineSockets = new Map();

function roomOf(userId) { return 'user:' + String(userId); }

function markOnline(userId, socketId) {
  const key = String(userId);
  if (!onlineSockets.has(key)) onlineSockets.set(key, new Set());
  onlineSockets.get(key).add(socketId);
  return onlineSockets.get(key).size === 1; // اولین اتصالِ این کاربر بود؟
}
function markOffline(userId, socketId) {
  const key = String(userId);
  const set = onlineSockets.get(key);
  if (!set) return false;
  set.delete(socketId);
  if (!set.size) { onlineSockets.delete(key); return true; } // آخرین اتصالِ این کاربر بود؟
  return false;
}
function isSocketOnline(userId) { return onlineSockets.has(String(userId)); }

function initRealtime(httpServer) {
  io = new Server(httpServer, { path: '/socket.io', cors: false, serveClient: true });

  io.use((socket, next) => {
    const session = resolveSessionByToken(socketToken(socket));
    if (!session) return next(new Error('unauthorized'));
    socket.session = session;
    next();
  });

  // سوکت‌های بازِ کاربرانِ منقضی/غیرفعال/خارج‌شده را هر ۶۰ ثانیه می‌بندد
  const sweeper = setInterval(() => {
    io.sockets.sockets.forEach((s) => {
      if (!resolveSessionByToken(socketToken(s))) s.disconnect(true);
    });
  }, 60000);
  sweeper.unref();

  io.on('connection', (socket) => {
    const { userId } = socket.session;
    socket.join(roomOf(userId));
    const firstConn = markOnline(userId, socket.id);
    // حریمِ خصوصی: حضورِ «کارکنان» (مؤسس/مدیر/معلم) برای همه پخش می‌شود (ولی می‌بیند مربی آنلاین است)، ولی حضورِ «والدین» فقط به کارکنان می‌رسد؛
    // قبلاً هر والد ورود/خروجِ همه‌ی والدینِ دیگر را می‌دید.
    const isStaffRole = ['Founder', 'Manager', 'Teacher'].indexOf(socket.session.role) > -1;
    if (isStaffRole) socket.join('staff');
    const audience = () => (isStaffRole ? io : io.to('staff'));
    if (firstConn) audience().emit('presence:update', { userId, online: true });

    // --- در حالِ تایپ (کاملاً زودگذر، بدونِ ذخیره‌سازی) ---
    // سقف نرخ: ۲۰ رویدادِ typing در ۱۰ ثانیه، و toUserId باید رشته باشد (جلوگیری از اسپم/آبجکتِ دلخواه)
    let tBucket = 0; const tTimer = setInterval(() => { tBucket = 0; }, 10000); tTimer.unref();
    const relayTyping = (typing) => (payload) => {
      const toUserId = payload && payload.toUserId;
      if (typeof toUserId !== 'string' || toUserId.length > 64 || ++tBucket > 20) return;
      io.to(roomOf(toUserId)).emit('typing:update', { fromUserId: userId, typing });
    };
    socket.on('typing:start', relayTyping(true));
    socket.on('typing:stop', relayTyping(false));
    socket.on('disconnect', () => clearInterval(tTimer));

    socket.on('disconnect', () => {
      const lastConn = markOffline(userId, socket.id);
      if (lastConn) audience().emit('presence:update', { userId, online: false, lastActiveAt: new Date().toISOString() });
    });
  });

  return io;
}

/** اعلانِ پیامِ مستقیمِ جدید — هم به گیرنده (بلافاصله پس از ثبتِ موفق) و هم به سایرِ نشست‌هایِ خودِ فرستنده (چند دستگاه) */
function notifyNewMessage(toUserId, fromUserId, message) {
  if (!io) return;
  io.to(roomOf(toUserId)).emit('dm:new', message);
  io.to(roomOf(fromUserId)).emit('dm:new', message);
}
/** اعلانِ «دیده‌شدنِ» پیام‌ها به فرستنده (برایِ آبی‌شدنِ آنیِ دو تیک) */
/** قطعِ همه‌ی سوکت‌های یک کاربر (خروج/غیرفعال‌شدن/تغییر رمز) — وگرنه سوکتِ باز بعد از logout پیام‌ها را دریافت می‌کرد */
function disconnectUser(userId) {
  if (!io) return;
  io.in(roomOf(userId)).disconnectSockets(true);
}
function notifyRead(toUserId, byUserId) {
  if (io) io.to(roomOf(toUserId)).emit('dm:read', { byUserId });
}

/** تغییرِ یک پیام (پس‌گرفتن/بازگرداندن/واکنش) برایِ هر دو طرفِ گفتگو */
function notifyUpdate(userIds, payload) {
  if (!io) return;
  [...new Set((userIds || []).map(String))].forEach((id) => io.to(roomOf(id)).emit('dm:update', payload));
}

module.exports = { initRealtime, notifyNewMessage, notifyRead, notifyUpdate, isSocketOnline, disconnectUser };
