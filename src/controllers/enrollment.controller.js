/**
 * پورتِ بخشِ مدیریتیِ Enrollment.gs — بخشِ عمومیِ ثبتِ درخواست (submitEnrollment)
 * در public.controller.js پیاده شده چون بدون ورود صدا زده می‌شود؛ این فایل فقط
 * جنبه‌ی مدیریتی (دیدن لیست + تغییر وضعیتِ پیگیری) را پوشش می‌دهد.
 */
const db = require('../db');
const { logAction } = require('../utils/log');

const ALLOWED_STATUSES = ['New', 'Contacted', 'Closed'];

/** POST /api/enrollment/getEnrollmentsList */
function getEnrollmentsList(req, res) {
  try {
    const out = db.all('Enrollments').map((e) => {
      const ts = e.SubmittedAt ? new Date(e.SubmittedAt) : null;
      return {
        id: e.EnrollmentID, fullName: e.FullName, phone: e.Phone, course: e.Course, note: e.Note,
        submittedAt: ts ? ts.toLocaleDateString('en-CA') : '', submittedTime: ts ? ts.toLocaleTimeString('en-GB') : '',
        submittedAtRaw: ts ? ts.getTime() : 0, status: e.Status || 'New'
      };
    }).sort((a, b) => b.submittedAtRaw - a.submittedAtRaw);
    res.json({ success: true, enrollments: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, enrollments: [] });
  }
}

/** POST /api/enrollment/updateEnrollmentStatus  { enrollmentId, status } */
function updateEnrollmentStatus(req, res) {
  const { enrollmentId, status } = req.body || {};
  if (!ALLOWED_STATUSES.includes(status)) return res.json({ success: false, message: 'وضعیت نامعتبر است.' });

  const row = db.find('Enrollments', (e) => e.EnrollmentID === enrollmentId);
  if (!row) return res.json({ success: false, message: 'درخواست یافت نشد.' });

  db.update('Enrollments', (e) => e.EnrollmentID === enrollmentId, { Status: status });
  logAction(req.session.userId, '', 'ENROLLMENT_STATUS_UPDATED', `${enrollmentId} -> ${status}`);
  res.json({ success: true, message: 'وضعیت درخواست به‌روزرسانی شد.' });
}

module.exports = { getEnrollmentsList, updateEnrollmentStatus };
