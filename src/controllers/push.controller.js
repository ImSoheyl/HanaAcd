const { getPublicKey, saveSubscription, removeSubscription, deviceCount, sendPushToUser, getDiagnostics } = require('../utils/push');
const { logAction } = require('../utils/log');

/** POST|GET /api/push/publicKey — کلیدِ عمومیِ VAPID برایِ subscribe در فرانت (بدونِ نیاز به احراز) */
function publicKey(req, res) {
  res.json({ success: true, key: getPublicKey() });
}

/** POST /api/push/subscribe  { subscription } — نیازمندِ نشستِ معتبر */
function subscribe(req, res) {
  try {
    const ok = saveSubscription(req.session.userId, req.body && req.body.subscription, req.headers['user-agent']);
    if (!ok) return res.json({ success: false, message: 'اطلاعاتِ اشتراکِ اعلان ناقص است.' });
    logAction(req.session.userId, '', 'PUSH_SUBSCRIBED', '');
    res.json({ success: true, devices: deviceCount(req.session.userId) });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/push/unsubscribe  { endpoint } */
function unsubscribe(req, res) {
  try {
    const { endpoint } = req.body || {};
    if (typeof endpoint === 'string' && endpoint) removeSubscription(endpoint, req.session.userId);
    res.json({ success: true, devices: deviceCount(req.session.userId) });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/push/status — چند دستگاه برایِ همین کاربر ثبت شده؟ (برایِ کارتِ «اعلان‌ها» در پروفایل) */
function status(req, res) {
  res.json({ success: true, devices: deviceCount(req.session.userId) });
}

/** POST /api/push/test — یک اعلانِ آزمایشی به همه‌یِ دستگاه‌هایِ خودِ کاربر؛ نتیجه‌یِ واقعیِ ارسال را برمی‌گرداند */
async function test(req, res) {
  try {
    const r = await sendPushToUser(req.session.userId, { title: 'اعلانِ آزمایشی حاناکیدز', body: 'اگر این پیام را می‌بینید، اعلان‌ها روی این دستگاه درست کار می‌کنند ✅', tag: 'hana-test', url: '/panel.html#/messages' });
    res.json({ success: true, sent: r.sent, total: r.total, failed: r.failed, errors: r.errors.map((e) => ({ status: e.status, message: e.message })) });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/push/diagnostics — فقط مدیر/مؤسس */
function diagnostics(req, res) {
  if (!req.session || (req.session.role !== 'Founder' && req.session.role !== 'Manager')) return res.status(403).json({ success: false, message: 'دسترسی غیرمجاز' });
  res.json({ success: true, diagnostics: getDiagnostics() });
}

module.exports = { publicKey, subscribe, unsubscribe, status, test, diagnostics };
