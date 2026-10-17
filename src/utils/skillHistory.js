/** ثبتِ هر تغییرِ وضعیتِ مهارت (برای تاریخچه و «زمانِ رسیدن به تسلط»). هرگز عملیاتِ اصلی را نمی‌شکند. */
const db = require('../db');
const { newId } = require('./crypto');
function recordSkillChange(studentId, skillKey, from, to, by) {
  try {
    if ((from || 'NotStarted') === to) return;
    db.insert('SkillHistory', { RowID: newId('SH-'), StudentID: studentId, SkillKey: skillKey, FromStatus: from || 'NotStarted', ToStatus: to, At: new Date().toISOString(), By: by || '' });
  } catch (e) { /* silent */ }
}
module.exports = { recordSkillChange };
