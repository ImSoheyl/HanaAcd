/**
 * کمک‌کننده‌های امضا/مهر.
 *
 * قاعده‌ی «اسنادِ امضاشده تغییر نمی‌کنند»:
 *  • امضای ولی در لحظه‌ی امضا در ردیفِ سند (SignatureUrlSnapshot) کپی می‌شود.
 *  • امضا/مهرِ طرفِ مؤسسه هم در همان لحظه «منجمد» می‌شود (StaffSignatureSnapshot / StaffStampSnapshot / StaffFrozen=1).
 *  • فایلِ تصویریِ هر امضا/مهری که هنوز در یک سند استفاده شده باشد هرگز پاک نمی‌شود (isAssetReferenced).
 *  → کاربر هر وقت امضای خودش را عوض کند فقط اسنادِ بعدی تغییر می‌کند.
 */
const db = require('../db');
const { KEYS, getSetting } = require('./settings');

function getUserSignatureUrl(userId) {
  const row = db.find('Signatures', (s) => String(s.UserID) === String(userId));
  return row ? row.SignatureUrl : '';
}
function getInstitutionStampUrl() { return getSetting(KEYS.institutionStampUrl) || ''; }

const SNAPSHOT_COLS = {
  ContractSignatures: ['SignatureUrlSnapshot', 'StaffSignatureSnapshot', 'StaffStampSnapshot'],
  ConsentSignatures: ['SignatureUrlSnapshot', 'StaffSignatureSnapshot', 'StaffStampSnapshot']
};

/** آیا این فایل (امضا/مهر) هنوز در سندِ امضاشده‌ای استفاده می‌شود؟ */
function isAssetReferenced(url) {
  if (!url) return false;
  const u = String(url);
  return Object.keys(SNAPSHOT_COLS).some((t) => db.all(t).some((r) => SNAPSHOT_COLS[t].some((c) => String(r[c] || '') === u)));
}

/** مقادیرِ فعلیِ طرفِ مؤسسه برای «انجماد» در لحظه‌ی امضا */
function freezeStaff(userId) {
  return { StaffSignatureSnapshot: getUserSignatureUrl(userId) || '', StaffStampSnapshot: getInstitutionStampUrl() || '', StaffFrozen: '1' };
}

/**
 * امضا/مهرِ طرفِ مؤسسه برای نمایش در سند:
 *  - ردیفِ امضاشده‌ی منجمد → همان مقدارِ منجمد
 *  - ردیفِ امضاشده‌ی قدیمی (قبل از این قابلیت) → همین حالا منجمد و ذخیره می‌شود تا از این به بعد ثابت بماند
 *  - سندِ امضانشده → مقدارِ فعلی
 */
function staffAssetsFor(table, row, staffUserId, match) {
  if (!row) return { signatureUrl: staffUserId ? getUserSignatureUrl(staffUserId) : '', stampUrl: getInstitutionStampUrl() };
  if (String(row.StaffFrozen) !== '1') {
    const f = freezeStaff(staffUserId);
    db.update(table, match, f);
    return { signatureUrl: f.StaffSignatureSnapshot, stampUrl: f.StaffStampSnapshot };
  }
  return { signatureUrl: row.StaffSignatureSnapshot || '', stampUrl: row.StaffStampSnapshot || '' };
}

module.exports = { getUserSignatureUrl, getInstitutionStampUrl, isAssetReferenced, freezeStaff, staffAssetsFor };
