/**
 * مهاجرتِ سبکِ داده‌ی قبلی به ساختارِ جدید — هر بار هنگامِ بالا آمدنِ سرور اجرا می‌شود و idempotent است
 * (اجرای چندباره چیزی را خراب یا دوباره‌کاری نمی‌کند).
 */
const db = require('./index');

function migrate() {
  const report = { jalaliRows: 0, salaries: 0, tuitions: 0 };

  // ۱) دیتای قدیمیِ حقوق: همه معلم بودند
  db.all('Salaries').forEach((r) => {
    if (r.PayeeType) return;
    db.update('Salaries', (x) => x.SalaryID === r.SalaryID, {
      PayeeType: 'Teacher', PayeeID: r.TeacherID || '', BaseAmount: Number(r.Amount) || 0, Bonus: 0, Deduction: 0
    });
    report.salaries += 1;
  });

  // ۲) شناسه‌ی برنامه‌ی اقساط: قبلاً در BulkChargeId (با پیشوند INST-) نگه داشته می‌شد
  db.all('Tuitions').forEach((r) => {
    if (r.PlanID || !r.BulkChargeId || String(r.BulkChargeId).indexOf('INST-') !== 0) return;
    db.update('Tuitions', (x) => x.TuitionID === r.TuitionID, { PlanID: r.BulkChargeId });
    report.tuitions += 1;
  });

  // ۳) ستون‌های شمسی
  report.jalaliRows = db.backfillJalaliColumns();
  return report;
}

module.exports = { migrate };
