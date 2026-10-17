/** معادلِ getConfiguredSystemUrl_ — لینکِ تنظیم‌شده‌ی سامانه، یا آدرسِ واقعیِ همین درخواست، یا PUBLIC_URL */
const { KEYS, getSetting } = require('./settings');

function originOf(req) {
  // آدرس‌های بازگشتِ درگاه (callback_url/returnUrl) نباید از هدرِ Host/X-Forwarded-Host که مهاجم کنترل می‌کند ساخته شوند
  const fixed = String(process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (fixed) return fixed;
  if (!req) return '';
  const proto = (req.headers && req.headers['x-forwarded-proto']) || req.protocol || 'https';
  const host = (req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '';
  return host ? `${String(proto).split(',')[0]}://${host}` : (process.env.PUBLIC_URL || '');
}
function getConfiguredSystemUrl(req) {
  return String(getSetting(KEYS.systemUrl) || '').trim() || process.env.PUBLIC_URL || originOf(req);
}
module.exports = { getConfiguredSystemUrl, originOf };
