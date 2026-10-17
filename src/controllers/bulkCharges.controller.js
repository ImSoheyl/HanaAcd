/**
 * پورتِ BulkCharges.gs — شارژِ گروهیِ شهریه برای چند دانش‌آموزِ انتخابی /
 * یک کلاسِ کامل / کلِ مجموعه. هر ردیفِ ایجادشده یک ردیفِ معمولیِ Tuitions
 * است، پس بلافاصله در همان مسیرِ «شهریه و پرداخت‌ها»ی موجود قابل‌تسویه است.
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { parseFinanceDate, formatJalaliLongDate } = require('../utils/jalali');

/** POST /api/bulkCharges/getActiveStudentsForBulkCharge — فهرستِ سبک برای پیکِ چندانتخابی */
function getActiveStudentsForBulkCharge(req, res) {
  try {
    const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
    const out = db.filter('Students', (s) => s.Status === 'Active')
      .map((s) => ({ id: s.StudentID, fullName: s.FullName, className: classNameById[s.ClassID] || '—' }));
    res.json({ success: true, students: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, students: [] });
  }
}

function buildBulkTargetLabel(targetType, targetCount, classId) {
  if (targetType === 'school') return `کلِ پیش‌دبستانی (${targetCount} نفر)`;
  if (targetType === 'class') {
    const cls = db.find('Classes', (c) => c.ClassID === classId);
    return cls ? `کلاسِ «${cls.ClassName}» (${targetCount} نفر)` : `یک کلاس (${targetCount} نفر)`;
  }
  return `${targetCount} دانش‌آموزِ انتخابی`;
}

/** POST /api/bulkCharges/addBulkTuitionCharge  { form: {title, amount, dueDate, targetType, studentIds?, classId?} } */
function addBulkTuitionCharge(req, res) {
  const form = (req.body && req.body.form) || {};
  const title = String(form.title || '').trim();
  const amount = require('../utils/inputs').parseMoney(form.amount) || 0;
  const targetType = form.targetType;

  if (!title) return res.json({ success: false, message: 'عنوان الزامی است.' });
  if (!amount || amount <= 0) return res.json({ success: false, message: 'مبلغ وارد شده معتبر نیست.' });
  if (['students', 'class', 'school'].indexOf(targetType) === -1) return res.json({ success: false, message: 'نوعِ مشمولین نامعتبر است.' });
  if (targetType === 'class' && !form.classId) return res.json({ success: false, message: 'انتخابِ کلاس الزامی است.' });
  if (targetType === 'students' && (!Array.isArray(form.studentIds) || !form.studentIds.length)) {
    return res.json({ success: false, message: 'حداقل یک دانش‌آموز باید انتخاب شود.' });
  }

  try {
    const activeStudents = db.filter('Students', (s) => s.Status === 'Active');
    let targetIds = [];
    if (targetType === 'school') {
      targetIds = activeStudents.map((s) => s.StudentID);
    } else if (targetType === 'class') {
      targetIds = activeStudents.filter((s) => s.ClassID === form.classId).map((s) => s.StudentID);
    } else {
      const validIds = new Set(db.all('Students').map((s) => s.StudentID));
      targetIds = form.studentIds.filter((sid) => validIds.has(sid));
    }
    if (!targetIds.length) return res.json({ success: false, message: 'هیچ دانش‌آموزی در این محدوده یافت نشد.' });

    const dueDateParsed = parseFinanceDate(form.dueDate, false);
    const dueDateIso = dueDateParsed ? dueDateParsed.toISOString() : '';
    const now = new Date().toISOString();
    const bulkId = newId('BLK-');

    targetIds.forEach((sid) => {
      db.insert('Tuitions', {
        TuitionID: newId('TU-'), StudentID: sid, Title: title, Amount: amount, DueDate: dueDateIso,
        CreatedAt: now, CreatedBy: req.session.fullName || '', CreatedByUserId: req.session.userId, BulkChargeId: bulkId
      });
    });

    const targetLabel = buildBulkTargetLabel(targetType, targetIds.length, form.classId);
    db.insert('BulkCharges', {
      ID: bulkId, Title: title, AmountPerStudent: amount, DueDate: form.dueDate || '', TargetType: targetType,
      TargetLabel: targetLabel, StudentCount: targetIds.length, CreatedByUserId: req.session.userId,
      CreatedByName: req.session.fullName || '', CreatedAt: now
    });

    logAction(req.session.userId, req.session.fullName, 'BULK_TUITION_ADDED', `${title} — ${targetLabel} — ${amount}`);
    res.json({ success: true, message: `شهریه برای ${targetIds.length} دانش‌آموز با موفقیت ثبت شد.`, count: targetIds.length });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/bulkCharges/listBulkCharges — تاریخچه‌ی شارژهای گروهیِ اخیر */
function listBulkCharges(req, res) {
  try {
    const out = db.all('BulkCharges').map((r) => ({
      id: r.ID, title: r.Title, amount: r.AmountPerStudent, targetLabel: r.TargetLabel,
      studentCount: r.StudentCount, createdByName: r.CreatedByName, createdAt: formatJalaliLongDate(new Date(r.CreatedAt))
    })).reverse();
    res.json({ success: true, charges: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, charges: [] });
  }
}

module.exports = { getActiveStudentsForBulkCharge, addBulkTuitionCharge, listBulkCharges };
