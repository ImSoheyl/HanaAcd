/** اتصال و تنظیمِ اعلان‌های پیام‌رسان (بله/ایتا/پیامک). کاربر فقط حسابِ خودش را وصل می‌کند؛ پیکربندی فقط مدیر/مؤسس. */
const notify = require('../utils/notify');
const { logAction } = require('../utils/log');
const isStaff = (req) => ['Manager', 'Founder'].includes(req.session.role);

/** POST /api/notify/getNotifyOverview */
function getNotifyOverview(req, res) {
  const cfg = notify.publicConfig();
  const links = notify.linksOf(req.session.userId).map((l) => ({ channel: l.Channel, linkedAt: l.LinkedAt }));
  res.json({ success: true, links, bale: { enabled: cfg.bale.enabled && cfg.bale.hasToken, botUsername: cfg.bale.botUsername }, config: isStaff(req) ? cfg : null });
}
/** POST /api/notify/createLinkCode { channel: 'bale' } */
function createLinkCode(req, res) {
  const cfg = notify.publicConfig();
  if (!(cfg.bale.enabled && cfg.bale.hasToken)) return res.json({ success: false, message: 'اتصال به بله هنوز توسطِ مدیریت فعال نشده است.' });
  const r = notify.createLinkCode(req.session.userId, 'bale');
  const bot = cfg.bale.botUsername;
  res.json({ success: true, code: r.code, expiresInSec: r.expiresInSec, botUsername: bot, deepLink: bot ? `https://ble.ir/${bot}?start=${r.code}` : '' });
}
/** POST /api/notify/unlink { channel } */
function unlink(req, res) {
  notify.unlink(req.session.userId, req.body && req.body.channel === 'bale' ? 'bale' : '');
  res.json({ success: true, message: 'اتصال قطع شد.' });
}
/** POST /api/notify/saveNotifyConfig — فقط مدیر/مؤسس */
function saveNotifyConfig(req, res) {
  if (!isStaff(req)) return res.json({ success: false, message: 'فقط مدیر/مؤسس.' });
  const config = notify.saveConfig(req.body && req.body.config);
  logAction(req.session.userId, req.session.fullName, 'NOTIFY_CONFIG_SAVED', '');
  res.json({ success: true, config });
}
/** POST /api/notify/sendTest { channel, phone? } — فقط مدیر/مؤسس */
async function sendTest(req, res) {
  if (!isStaff(req)) return res.json({ success: false, message: 'فقط مدیر/مؤسس.' });
  const { channel, phone } = req.body || {};
  const r = await notify.test(channel, req.session.userId, phone);
  res.json(r.ok ? { success: true, message: 'پیامِ آزمایشی ارسال شد.' } : { success: false, message: r.error || ('ارسال ناموفق بود' + (r.status ? ` (کد ${r.status})` : '')) });
}
module.exports = { getNotifyOverview, createLinkCode, unlink, saveNotifyConfig, sendTest };
