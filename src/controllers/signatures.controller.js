/**
 * پورتِ Signatures.gs — امضای دیجیتالِ شخصی (هر ۴ نقش) + مهرِ رسمیِ مؤسسه
 * (فقط مدیر/مؤسس). ذخیره‌سازیِ فایل به‌جای گوگل‌درایو، محلی است
 * (utils/upload.js)؛ بقیه‌ی منطق دقیقاً همان نسخه‌ی اپس‌اسکریپت است.
 */
const db = require('../db');
const { logAction } = require('../utils/log');
const { saveBase64Image, deleteUploadedFile } = require('../utils/upload');
const { KEYS, getSetting, setSetting } = require('../utils/settings');
const { isAssetReferenced } = require('../utils/signatures');

function getUserSignatureUrl(userId) {
  const row = db.find('Signatures', (s) => String(s.UserID) === String(userId));
  return row ? row.SignatureUrl : '';
}
function getUserSignatureRow(userId) { return db.find('Signatures', (s) => String(s.UserID) === String(userId)) || null; }
function upsertUserSignature(userId, url, mode) {
  const patch = { SignatureUrl: url, UpdatedAt: new Date().toISOString(), Mode: mode };
  if (getUserSignatureRow(userId)) db.update('Signatures', (s) => String(s.UserID) === String(userId), patch);
  else db.insert('Signatures', Object.assign({ UserID: userId }, patch));
}
/** فایلِ قدیمیِ امضا/مهر فقط وقتی پاک می‌شود که در هیچ سندِ امضاشده‌ای استفاده نشده باشد */
function dropIfUnused(url) { if (url && !isAssetReferenced(url)) deleteUploadedFile(url); }

/** POST /api/signatures/saveMySignature  { base64Data, mimeType, fileName? } — هر ۴ نقش، فقط امضای خودشان */
async function saveMySignature(req, res) {
  const { base64Data, mimeType } = req.body || {};
  const mode = (req.body && req.body.mode) === 'draw' ? 'draw' : 'upload';
  try {
    const oldUrl = getUserSignatureUrl(req.session.userId);
    const result = await saveBase64Image({ base64Data, mimeType, subfolder: 'signatures' });
    if (!result.success) return res.json(result);
    upsertUserSignature(req.session.userId, result.url, mode);
    if (oldUrl !== result.url) dropIfUnused(oldUrl);
    logAction(req.session.userId, req.session.fullName, 'SIGNATURE_UPDATED', '');
    res.json({ success: true, url: result.url, message: 'امضای شما با موفقیت ذخیره شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطا در آپلودِ امضا: ${err.message}` });
  }
}

/** POST /api/signatures/removeMySignature — امضای فعلی حذف می‌شود؛ اسنادِ قبلاً امضاشده دست‌نخورده می‌مانند */
function removeMySignature(req, res) {
  const row = getUserSignatureRow(req.session.userId);
  if (!row || !row.SignatureUrl) return res.json({ success: true, message: 'امضایی ثبت نشده بود.' });
  const old = row.SignatureUrl;
  db.update('Signatures', (s) => String(s.UserID) === String(req.session.userId), { SignatureUrl: '', UpdatedAt: new Date().toISOString(), Mode: '' });
  dropIfUnused(old);
  logAction(req.session.userId, req.session.fullName, 'SIGNATURE_REMOVED', '');
  res.json({ success: true, message: 'امضای شما حذف شد. اسنادِ قبلاً امضاشده تغییری نمی‌کنند.' });
}

/** POST /api/signatures/getMySignature */
function getMySignature(req, res) {
  try {
    res.json({ success: true, url: getUserSignatureUrl(req.session.userId) });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/signatures/saveInstitutionStamp  { base64Data, mimeType } — فقط Manager/Founder */
async function saveInstitutionStamp(req, res) {
  if (req.session.role !== 'Manager' && req.session.role !== 'Founder') {
    return res.json({ success: false, message: 'فقط مدیر یا مؤسس می‌توانند مهرِ رسمیِ مؤسسه را تغییر دهند.' });
  }
  const { base64Data, mimeType } = req.body || {};
  try {
    const oldUrl = getSetting(KEYS.institutionStampUrl);
    const result = await saveBase64Image({ base64Data, mimeType, subfolder: 'stamps' });
    if (!result.success) return res.json(result);
    setSetting(KEYS.institutionStampUrl, result.url);
    if (oldUrl !== result.url) dropIfUnused(oldUrl);
    logAction(req.session.userId, req.session.fullName, 'INSTITUTION_STAMP_UPDATED', '');
    res.json({ success: true, url: result.url, message: 'مهرِ مؤسسه با موفقیت ذخیره شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطا در آپلودِ مهر: ${err.message}` });
  }
}

/** POST /api/signatures/getSignatureSettingsBundle — همه‌چیزِ لازم برای بخشِ «امضا» در تنظیمات، یک‌جا */
function getSignatureSettingsBundle(req, res) {
  try {
    const row = getUserSignatureRow(req.session.userId);
    const out = { success: true, mySignatureUrl: row ? row.SignatureUrl : '', mySignatureMode: row ? (row.Mode || '') : '', mySignatureUpdatedAt: row ? (row.UpdatedAt || '') : '' };
    if (req.session.role === 'Manager' || req.session.role === 'Founder') {
      out.institutionStampUrl = getSetting(KEYS.institutionStampUrl) || '';
    }
    res.json(out);
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

module.exports = { saveMySignature, removeMySignature, getMySignature, saveInstitutionStamp, getSignatureSettingsBundle };
