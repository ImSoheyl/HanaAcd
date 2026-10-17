/**
 * زیرساختِ اعلانِ لحظه‌ای (Web Push) — کار می‌کند رویِ موبایل و دسکتاپ، هم برایِ
 * پنلِ نصب‌شده (PWA/APK) و هم مرورگرِ معمولی (در پس‌زمینه، حتی وقتی تبِ سایت بسته است).
 *
 * کلیدهایِ VAPID یک‌بار (در اولین اجرایِ سرور) ساخته و در جدولِ Settings ذخیره
 * می‌شوند تا با ری‌استارتِ سرور عوض نشوند (وگرنه همه‌ی subscriptionهایِ قبلی باطل می‌شدند).
 *
 * نکته‌یِ عملیاتی (مهم): Push در کروم/اندروید از مسیرِ سرورهایِ گوگل (FCM) می‌گذرد. اگر سرور در ایران
 * میزبانی شده و به fcm.googleapis.com دسترسی ندارد، ارسال «بی‌صدا» شکست می‌خورد. برای همین:
 *   • هر نتیجه‌یِ ارسال (موفق/ناموفق + دلیل) ثبت می‌شود و در GET/POST /api/push/diagnostics (مدیر/مؤسس) دیده می‌شود؛
 *   • با متغیرِ محیطیِ PUSH_PROXY (مثلاً http://user:pass@host:port) می‌توان ارسال را از یک پراکسیِ خروجی عبور داد؛
 *   • VAPID_SUBJECT (mailto: یا https:) قابل‌تنظیم است — اپل/Safari سوژه‌یِ نامعتبر (مثلِ دامنه‌یِ .local) را رد می‌کند.
 */
const webpush = require('web-push');
const db = require('../db');
const { newId } = require('./crypto');
const { KEYS, getSetting, setSetting } = require('./settings');

let ready = false;
const LOG = [];                       // حلقه‌یِ حافظه‌ایِ آخرین نتیجه‌هایِ ارسال (برای عیب‌یابی)
const LOG_MAX = 80;
const SEND_TIMEOUT_MS = Number(process.env.PUSH_TIMEOUT_MS) || 15000;

function pushLog(entry) {
  LOG.unshift(Object.assign({ at: new Date().toISOString() }, entry));
  if (LOG.length > LOG_MAX) LOG.length = LOG_MAX;
}

function vapidSubject() {
  const env = String(process.env.VAPID_SUBJECT || '').trim();
  if (/^(mailto:|https:\/\/)/i.test(env)) return env;
  const url = String(process.env.PUBLIC_URL || getSetting(KEYS.systemUrl) || '').trim();
  if (/^https:\/\//i.test(url)) return url.replace(/\/+$/, '');
  return 'mailto:admin@hanaacd.ir';
}

/** اطمینان از وجودِ کلیدهایِ VAPID (ساخت در اولین اجرا) + پیکربندیِ web-push. idempotent. */
function ensureVapid() {
  if (ready) return;
  let pub = getSetting(KEYS.vapidPublicKey);
  let priv = getSetting(KEYS.vapidPrivateKey);
  if (!pub || !priv) {
    const pair = webpush.generateVAPIDKeys();
    pub = pair.publicKey; priv = pair.privateKey;
    setSetting(KEYS.vapidPublicKey, pub);
    setSetting(KEYS.vapidPrivateKey, priv);
    // eslint-disable-next-line no-console
    console.log('🔑 کلیدهایِ VAPIDِ Push یک‌بار ساخته و در دیتابیس ذخیره شدند.');
  }
  webpush.setVapidDetails(vapidSubject(), pub, priv);
  ready = true;
}

function getPublicKey() {
  ensureVapid();
  return getSetting(KEYS.vapidPublicKey);
}

/** ثبتِ یک subscription جدید برایِ کاربر (اگر همان Endpoint از قبل بود، به‌روزرسانی/به کاربرِ فعلی منتقل می‌شود). */
function saveSubscription(userId, sub, userAgent) {
  if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint || sub.endpoint.length > 1000) return false;
  if (!sub.keys || !sub.keys.p256dh || !sub.keys.auth) return false;
  if (!/^https:\/\//i.test(sub.endpoint)) return false;
  const existing = db.find('PushSubscriptions', (r) => r.Endpoint === sub.endpoint);
  const row = {
    UserID: userId, Endpoint: sub.endpoint, P256dh: sub.keys.p256dh, Auth: sub.keys.auth,
    UserAgent: String(userAgent || '').slice(0, 300), CreatedAt: new Date().toISOString()
  };
  if (existing) db.update('PushSubscriptions', (r) => r.Endpoint === sub.endpoint, row);
  else db.insert('PushSubscriptions', Object.assign({ SubID: newId('PUSH-') }, row));
  return true;
}

function removeSubscription(endpoint, userId) {
  // با userId فقط اشتراکِ «خودِ» کاربر حذف می‌شود
  db.remove('PushSubscriptions', (r) => r.Endpoint === endpoint && (userId === undefined || String(r.UserID) === String(userId)));
}

function deviceCount(userId) {
  return db.filter('PushSubscriptions', (r) => String(r.UserID) === String(userId)).length;
}

function hostOf(endpoint) { try { return new URL(endpoint).host; } catch (e) { return 'invalid'; } }

/**
 * ارسالِ اعلان به همه‌ی دستگاه‌هایِ ثبت‌شده‌یِ یک کاربر.
 * payload: { title, body, icon?, badge?, tag?, url?, requireInteraction?, urgency?, ttl? }
 * subscriptionِ منقضی/باطل (404/410) و ناسازگار با کلیدِ فعلی (403) به‌صورتِ خودکار حذف می‌شود.
 * خروجی: { sent, total, failed, errors:[{host,status,message}] }
 */
async function sendPushToUser(userId, payload) {
  payload = payload || {};
  try { require('./notify').fromPush(userId, payload); } catch (e) { /* اعلانِ بیرونی (بله/پیامک/ایتا) اختیاری است */ }
  ensureVapid();
  const subs = db.filter('PushSubscriptions', (r) => String(r.UserID) === String(userId));
  if (!subs.length) { pushLog({ userId, ok: false, status: 0, message: 'هیچ دستگاهی برایِ این کاربر ثبت نشده است', title: payload.title }); return { sent: 0, total: 0, failed: 0, errors: [] }; }
  const body = JSON.stringify({
    title: payload.title || 'حاناکیدز',
    body: payload.body || '',
    icon: payload.icon || '/images/logo-192.png?v=4',
    badge: payload.badge || '/images/favicon-96.png',
    tag: payload.tag || 'hana-general',
    url: payload.url || '/panel.html',
    requireInteraction: !!payload.requireInteraction
  });
  const options = { TTL: payload.ttl || 86400, urgency: payload.urgency || 'high', timeout: SEND_TIMEOUT_MS };
  if (process.env.PUSH_PROXY) options.proxy = process.env.PUSH_PROXY;
  let sent = 0; const errors = [];
  await Promise.all(subs.map(async (s) => {
    const host = hostOf(s.Endpoint);
    try {
      await webpush.sendNotification({ endpoint: s.Endpoint, keys: { p256dh: s.P256dh, auth: s.Auth } }, body, options);
      sent += 1;
      pushLog({ userId, host, ok: true, status: 201, title: payload.title });
    } catch (err) {
      const status = err && err.statusCode ? err.statusCode : 0;
      const message = String((err && (err.body || err.message || err.code)) || 'خطای نامشخص').slice(0, 160);
      errors.push({ host, status, message });
      pushLog({ userId, host, ok: false, status, message, title: payload.title });
      if (status === 404 || status === 410 || status === 403) removeSubscription(s.Endpoint);
    }
  }));
  if (errors.length) console.warn(`⚠️ Push: ${errors.length}/${subs.length} ارسال ناموفق (${errors.map((e) => e.host + ' ' + (e.status || e.message)).join(' | ').slice(0, 200)})`);
  return { sent, total: subs.length, failed: errors.length, errors };
}

async function sendPushToUsers(userIds, payload) {
  const uniq = [...new Set((userIds || []).map(String))];
  const results = await Promise.all(uniq.map((id) => sendPushToUser(id, payload)));
  return results.reduce((s, r) => s + r.sent, 0);
}

/** برایِ صفحه‌یِ عیب‌یابی (فقط مدیر/مؤسس) — هیچ کلید/اندپوینتِ کامل برنمی‌گردد */
function getDiagnostics() {
  const all = db.all('PushSubscriptions');
  const byHost = {};
  all.forEach((s) => { const h = hostOf(s.Endpoint); byHost[h] = (byHost[h] || 0) + 1; });
  const recent = LOG.slice(0, 40);
  const ok = recent.filter((r) => r.ok).length;
  return {
    subscriptions: all.length, byHost, subject: vapidSubject(), proxy: !!process.env.PUSH_PROXY, timeoutMs: SEND_TIMEOUT_MS,
    recent, recentOk: ok, recentFailed: recent.filter((r) => !r.ok && r.status !== 0).length
  };
}

module.exports = { ensureVapid, getPublicKey, saveSubscription, removeSubscription, deviceCount, sendPushToUser, sendPushToUsers, getDiagnostics };
