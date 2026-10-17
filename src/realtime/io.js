/**
 * لایه‌ی پیام‌رسانیِ زنده (Socket.io) — نشسته روی همان REST API موجود:
 *  • REST همچنان تنها منبعِ حقیقت است (ثبت پیام/برچسبِ خوانده‌شده در DB، با همان
 *    قوانینِ دسترسیِ messages.controller.js) — این ماژول فقط «فوریِ» بودن را
 *    اضافه می‌کند: هر رویدادی که REST قبلاً رخ داده را بلافاصله به طرفِ مقابل
 *    خبر می‌دهد، به‌جای این‌که او تا چرخه‌ی بعدیِ polling صبر کند.
 *  • «در حال تایپ…» کاملاً گذرا/بی‌نیاز از دیتابیس است؛ فقط بینِ دو سوکت رد‌وبدل می‌شود.
 *  • هر کاربر می‌تواند از چند دستگاه/تب هم‌زمان وصل باشد؛ رویداد به همه‌ی سوکت‌هایش می‌رود.
 */
const { Server } = require('socket.io');
const { resolveSessionByToken } = require('../middleware/auth');

let io = null;
const userSockets = new Map(); // userId(string) → Set<socketId>

function addSocket(userId, socketId) {
  const key = String(userId);
  if (!userSockets.has(key)) userSockets.set(key, new Set());
  userSockets.get(key).add(socketId);
}
function removeSocket(userId, socketId) {
  const key = String(userId);
  const set = userSockets.get(key);
  if (!set) return;
  set.delete(socketId);
  if (!set.size) userSockets.delete(key);
}

/** آیا این کاربر همین الان حداقل یک اتصالِ زنده دارد؟ (برایِ تصمیمِ «پوش بفرستیم یا نه») */
function isSocketOnline(userId) {
  const set = userSockets.get(String(userId));
  return !!set && set.size > 0;
}

/** ارسالِ یک رویداد به همه‌ی اتصال‌های زنده‌ی یک کاربر. اگر آفلاین بود، بی‌صدا نادیده گرفته می‌شود. */
function emitToUser(userId, event, payload) {
  if (!io) return false;
  const set = userSockets.get(String(userId));
  if (!set || !set.size) return false;
  set.forEach((sid) => io.to(sid).emit(event, payload));
  return true;
}

function initRealtime(httpServer) {
  io = new Server(httpServer, {
    path: '/socket.io',
    cors: false,
    pingInterval: 20000,
    pingTimeout: 20000
  });

  io.use((socket, next) => {
    const session = resolveSessionByToken(socket.handshake.auth && socket.handshake.auth.token);
    if (!session) return next(new Error('نشستِ نامعتبر'));
    socket.session = session;
    next();
  });

  io.on('connection', (socket) => {
    const { userId } = socket.session;
    addSocket(userId, socket.id);
    // به کسانی که همین الان با این کاربر گفتگو باز دارند اطلاع بده که آنلاین شد
    socket.broadcast.emit('presence:update', { userId, online: true });

    socket.on('typing', (data) => {
      const toUserId = data && data.toUserId;
      if (!toUserId) return;
      emitToUser(toUserId, 'typing', { fromUserId: userId, typing: !!(data && data.typing) });
    });

    socket.on('disconnect', () => {
      removeSocket(userId, socket.id);
      if (!isSocketOnline(userId)) socket.broadcast.emit('presence:update', { userId, online: false });
    });
  });

  return io;
}

module.exports = { initRealtime, emitToUser, isSocketOnline };
