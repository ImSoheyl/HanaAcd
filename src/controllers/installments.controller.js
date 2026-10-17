/**
 * پورتِ Installments.gs — برنامه‌ی تقسیط برایِ دانش‌آموزِ ثبت‌شده، تبدیلِ یک
 * شهریه‌ی موجود به چند قسط، جدولِ اقساط (ولی/مدیر)، و داشبوردِ سررسیدها.
 */
const db = require('../db');
const { toPersianDigits, formatJalaliLongDate, parseFinanceDate } = require('../utils/jalali');
const { logAction } = require('../utils/log');
const {
  addStudentInstallmentPlan, computeStudentChargeAllocation, computeAllChargeAllocations, buildInstallmentViewItems
} = require('../utils/finance');
const { resolveParentStudentId } = require('../utils/parent');

/** POST /api/installments/addInstallmentPlanForStudent  { studentId, totalAmount, count, startDate, titleBase } */
function addInstallmentPlanForStudent(req, res) {
  const { studentId, totalAmount: rawTotal, count: rawCount, startDate, titleBase } = req.body || {};
  if (!studentId) return res.json({ success: false, message: 'دانش‌آموز مشخص نشده است.' });

  const totalAmount = require('../utils/inputs').parseMoney(rawTotal) || 0;
  const count = Math.round(Number(rawCount) || 0);
  if (!totalAmount || totalAmount <= 0) return res.json({ success: false, message: 'مبلغِ کل باید بزرگ‌تر از صفر باشد.' });
  if (count < 2 || count > 24) return res.json({ success: false, message: 'تعدادِ اقساط باید عددی بینِ ۲ تا ۲۴ باشد.' });

  const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
  if (!student) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
  if (student.Status !== 'Active') return res.json({ success: false, message: 'این دانش‌آموز غیرفعال است.' });

  const title = String(titleBase || 'شهریه').trim().slice(0, 100);
  const plan = addStudentInstallmentPlan(studentId, {
    totalAmount, count, startDate: parseFinanceDate(startDate, true), titleBase: title
  }, req.session);

  logAction(req.session.userId, '', 'TUITION_INSTALLMENTS_ADDED', `${student.FullName} — ${title} — ${toPersianDigits(count)} قسط — جمعاً ${totalAmount}`);
  res.json({
    success: true, message: 'برنامه‌ی تقسیط با موفقیت ثبت شد.',
    schedule: plan.schedule.map((it) => ({ seq: it.seq, title: it.title, amount: it.amount, dueDateLabel: formatJalaliLongDate(it.dueDate) }))
  });
}

/**
 * POST /api/installments/convertChargeToInstallmentPlan  { tuitionId, count, startDate?, titleBase? }
 * ردیفِ شهریه‌ی قبلی حذف و دقیقاً همان مبلغ بینِ N قسط تقسیم می‌شود — مجموعِ
 * بدهیِ دانش‌آموز تغییر نمی‌کند.
 */
function convertChargeToInstallmentPlan(req, res) {
  const { tuitionId, count: rawCount, startDate, titleBase } = req.body || {};
  if (!tuitionId) return res.json({ success: false, message: 'شهریه‌ی موردنظر مشخص نشده است.' });
  const count = Math.round(Number(rawCount) || 0);
  if (count < 2 || count > 24) return res.json({ success: false, message: 'تعدادِ اقساط باید عددی بینِ ۲ تا ۲۴ باشد.' });

  const charge = db.find('Tuitions', (r) => String(r.TuitionID) === String(tuitionId));
  if (!charge) return res.json({ success: false, message: 'ردیفِ شهریه یافت نشد.' });
  const originalAmount = Number(charge.Amount) || 0;
  if (!originalAmount || originalAmount <= 0) return res.json({ success: false, message: 'مبلغِ این ردیف نامعتبر است.' });

  const student = db.find('Students', (s) => String(s.StudentID) === String(charge.StudentID));
  if (!student) return res.json({ success: false, message: 'دانش‌آموزِ مرتبط یافت نشد.' });

  const title = String(titleBase || charge.Title || 'شهریه').trim().slice(0, 100);
  const startDateObj = startDate ? parseFinanceDate(startDate, true) : new Date();

  db.remove('Tuitions', (r) => r.TuitionID === tuitionId);
  const plan = addStudentInstallmentPlan(charge.StudentID, {
    totalAmount: originalAmount, count, startDate: startDateObj, titleBase: title
  }, req.session);

  logAction(req.session.userId, '', 'TUITION_CONVERTED_TO_INSTALLMENTS',
    `${student.FullName} — ${title} — ${toPersianDigits(count)} قسط — جمعاً ${originalAmount} (بدونِ افزایشِ بدهی)`);
  res.json({
    success: true, message: `شهریه‌ی قبلی با موفقیت به ${toPersianDigits(count)} قسط تبدیل شد (بدونِ افزایشِ مبلغِ کل).`,
    schedule: plan.schedule.map((it) => ({ seq: it.seq, title: it.title, amount: it.amount, dueDateLabel: formatJalaliLongDate(it.dueDate) }))
  });
}

/** POST /api/installments/getMyInstallmentSchedule  { studentId? } — Parent */
function getMyInstallmentSchedule(req, res) {
  const { studentId: requested } = req.body || {};
  const studentId = resolveParentStudentId(req.session, requested);
  if (!studentId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });

  const alloc = computeStudentChargeAllocation(studentId);
  res.json({
    success: true, studentId, items: buildInstallmentViewItems(alloc.charges),
    totalCharged: alloc.totalCharged, totalPaid: alloc.totalPaid, totalRemaining: alloc.charges.reduce((s, c) => s + c.remaining, 0), credit: alloc.credit || 0
  });
}

/** POST /api/installments/getStudentInstallmentScheduleForManager  { studentId } — Manager/Founder */
function getStudentInstallmentScheduleForManager(req, res) {
  const { studentId } = req.body || {};
  if (!studentId) return res.json({ success: false, message: 'دانش‌آموز مشخص نشده است.' });
  const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
  if (!student) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });

  const alloc = computeStudentChargeAllocation(studentId);
  res.json({
    success: true, studentId, studentName: student.FullName, items: buildInstallmentViewItems(alloc.charges),
    totalCharged: alloc.totalCharged, totalPaid: alloc.totalPaid, totalRemaining: alloc.totalCharged - alloc.totalPaid
  });
}

/**
 * POST /api/installments/getOverdueDuesOverview — Manager/Founder: هر ردیفِ
 * شهریه‌ای که سررسیدش گذشته و هنوز مانده دارد — «سررسید شده» (۰ تا ۱۵ روز)
 * در برابرِ «بیش از ۱۵ روز گذشته».
 */
function getOverdueDuesOverview(req, res) {
  try {
    const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
    const allocations = computeAllChargeAllocations();
    const today = new Date();
    const due = []; const overdue = [];
    let sumDue = 0; let sumOverdue = 0;

    db.filter('Students', (s) => s.Status === 'Active').forEach((s) => {
      const rec = allocations[s.StudentID];
      if (!rec) return;
      rec.charges.forEach((ch) => {
        if (!ch.dueDate || ch.remaining <= 0) return;
        const dueDateObj = new Date(ch.dueDate);
        const daysPast = Math.floor((today - dueDateObj) / 86400000);
        if (daysPast < 0) return;

        const item = {
          studentId: s.StudentID, studentName: s.FullName, className: classNameById[s.ClassID] || '—',
          parentName: s.ParentName, parentPhone: s.ParentPhone, title: ch.title, amount: ch.remaining,
          dueDateLabel: formatJalaliLongDate(dueDateObj), daysPast
        };
        if (daysPast > 15) { overdue.push(item); sumOverdue += ch.remaining; } else { due.push(item); sumDue += ch.remaining; }
      });
    });

    due.sort((a, b) => b.daysPast - a.daysPast);
    overdue.sort((a, b) => b.daysPast - a.daysPast);
    res.json({ success: true, due, overdue, sumDue, sumOverdue });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, due: [], overdue: [] });
  }
}

module.exports = {
  addInstallmentPlanForStudent, convertChargeToInstallmentPlan,
  getMyInstallmentSchedule, getStudentInstallmentScheduleForManager, getOverdueDuesOverview
};
