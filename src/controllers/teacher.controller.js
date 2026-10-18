/**
 * پورتِ Teacher.gs — پنلِ معلم: اطلاعاتِ کلاسِ خودش + حضور و غیابِ روزانه.
 * فقط Teacher به این توابع دسترسی دارد و همیشه فقط به کلاسِ متصل به
 * پرونده‌ی خودش (req.session.linkedId) دسترسی می‌یابد.
 * استثنا: مؤسس/مدیر در «حالتِ معلم» (actAsTeacher) به کلاسِ انتخاب‌شده یا همه‌ی کلاس‌ها دسترسی دارد.
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { teacherOwnClassId, isActingTeacher, teacherScope, teacherScopeStudents, studentInTeacherScope } = require('../utils/classHelpers');
const { isIsoDate } = require('../utils/inputs');

/**
 * «تأخیر» به‌صورتِ Status='Present' + Notes='late' ذخیره می‌شود؛ این‌طوری همه‌ی بخش‌هایِ دیگر
 * (اولیا، مدیر، گزارشِ رشد، نرخِ حضور) بدونِ تغییر، تأخیر را «حاضر» حساب می‌کنند.
 * status خالی ('') یعنی «علامتِ این روز برداشته شد» → ردیف حذف می‌شود.
 */
const LATE_NOTE = 'late';
const ALLOWED_STATUS = new Set(['Present', 'Late', 'Absent', 'Excused', '']);

/** POST /api/teacher/getMyClassInfo — اطلاعاتِ کلاسِ من + فهرستِ دانش‌آموزانِ فعالِ آن.
 *  مؤسس/مدیر در حالتِ معلم: کلاسِ انتخاب‌شده، یا (classId='ALL') همه‌ی دانش‌آموزانِ فعال + فهرستِ کلاس‌ها برایِ انتخابگر */
function getMyClassInfo(req, res) {
  const mapStudent = (s) => ({
    id: s.StudentID, fullName: s.FullName, imageUrl: s.ImageUrl || '',
    allergies: s.Allergies || '', parentName: s.ParentName || '', parentPhone: s.ParentPhone || '',
    birthDate: s.BirthDate || '', classId: s.ClassID || ''
  });
  const byName = (a, b) => a.fullName.localeCompare(b.fullName, 'fa');

  if (isActingTeacher(req.session)) {
    try {
      const sc = teacherScope(req.session);
      const classes = db.all('Classes').filter((c) => c.ClassID).map((c) => ({ id: c.ClassID, name: c.ClassName }));
      const students = teacherScopeStudents(req.session, (s) => s.Status === 'Active').map(mapStudent).sort(byName);
      const cls = sc.classId ? db.find('Classes', (c) => String(c.ClassID) === String(sc.classId)) : null;
      return res.json({
        success: true, actingAsTeacher: true, allClasses: sc.all, classes,
        classId: sc.all ? 'ALL' : sc.classId, className: sc.all ? 'همه‌ی کلاس‌ها' : (cls ? cls.ClassName : ''), students
      });
    } catch (err) {
      return res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
    }
  }

  const teacherId = req.session.linkedId;
  if (!teacherId) return res.json({ success: false, message: 'حساب شما به هیچ پرونده‌ی معلمی متصل نیست.' });

  try {
    const classId = teacherOwnClassId(teacherId);
    if (!classId) return res.json({ success: true, classId: '', className: '', students: [] });

    const cls = db.find('Classes', (c) => c.ClassID === classId);
    const students = db.filter('Students', (s) => s.ClassID === classId && s.Status === 'Active').map(mapStudent).sort(byName);

    res.json({ success: true, classId, className: cls ? cls.ClassName : '', students });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/teacher/getAttendanceForDate  { dateStr } — پیش‌نمایشِ حضور و غیابِ ثبت‌شده برای یک روز */
function getAttendanceForDate(req, res) {
  const { dateStr } = req.body || {};
  try {
    const out = {};
    // فقط دانش‌آموزانِ کلاسِ خودِ معلم (قبلاً حضورِ کلِ مدرسه برگردانده می‌شد)
    const mine = new Set(teacherScopeStudents(req.session).map((s) => String(s.StudentID)));
    db.filter('Attendance', (a) => a.Date === dateStr && mine.has(String(a.StudentID))).forEach((a) => {
      out[a.StudentID] = (a.Status === 'Present' && a.Notes === LATE_NOTE) ? 'Late' : a.Status;
    });
    res.json({ success: true, records: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, records: {} });
  }
}

/**
 * POST /api/teacher/saveAttendance  { dateStr, records: [{studentId,status}] }
 * فقط برای دانش‌آموزانِ کلاسِ خودِ همین معلم (حتی اگر کلاینت دستکاری شود، سرور فیلتر می‌کند).
 */
function saveAttendance(req, res) {
  const { dateStr, records } = req.body || {};
  if (!isIsoDate(dateStr)) return res.json({ success: false, message: 'تاریخ نامعتبر است.' });
  if (!Array.isArray(records) || !records.length || records.length > 300) {
    return res.json({ success: false, message: 'داده‌ای برای ثبت حضور و غیاب وجود ندارد.' });
  }
  try {
    const scope = teacherScope(req.session);
    if (!scope.all && !scope.classId) return res.json({ success: false, message: 'حساب شما به هیچ کلاسی متصل نیست.' });

    const myStudentIds = new Set(teacherScopeStudents(req.session).map((s) => s.StudentID));
    const validRecords = records.filter((r) => r && myStudentIds.has(r.studentId) && ALLOWED_STATUS.has(r.status));
    if (!validRecords.length) return res.json({ success: false, message: 'هیچ‌کدام از دانش‌آموزان ارسال‌شده در کلاس شما نیستند.' });

    validRecords.forEach((r) => {
      const isLate = r.status === 'Late';
      const status = isLate ? 'Present' : r.status;
      const notes = isLate ? LATE_NOTE : '';
      const existing = db.find('Attendance', (a) => a.StudentID === r.studentId && a.Date === dateStr);
      if (status === '') {
        if (existing) db.remove('Attendance', (a) => a.AttendanceID === existing.AttendanceID);
      } else if (existing) {
        db.update('Attendance', (a) => a.AttendanceID === existing.AttendanceID, { Status: status, Notes: notes, RecordedBy: req.session.fullName || '' });
      } else {
        db.insert('Attendance', {
          AttendanceID: newId('A-'), StudentID: r.studentId, Date: dateStr,
          Status: status, RecordedBy: req.session.fullName || '', Notes: notes
        });
      }
    });

    logAction(req.session.userId, '', 'ATTENDANCE_SAVED', `${dateStr} (${validRecords.length} نفر)`);
    res.json({ success: true, message: `حضور و غیاب تاریخ ${dateStr} با موفقیت ثبت شد.` });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/teacher/getStudentAttendanceHistory  { studentId } — سابقه‌ی ۳۰ روزِ اخیرِ یک دانش‌آموزِ کلاسِ خودِ معلم */
function getStudentAttendanceHistory(req, res) {
  const { studentId } = req.body || {};
  try {
    if (!studentInTeacherScope(req.session, studentId)) {
      return res.json({ success: false, message: 'این دانش‌آموز در کلاسِ شما نیست.', days: [], rate: null });
    }
    const since = Date.now() - 30 * 86400000;
    const days = db.filter('Attendance', (a) => String(a.StudentID) === String(studentId) && new Date(a.Date).getTime() >= since)
      .map((a) => ({ date: a.Date, status: a.Status })).sort((a, b) => new Date(a.date) - new Date(b.date));
    const total = days.length; const present = days.filter((d) => d.status === 'Present').length;
    res.json({ success: true, days, rate: total ? Math.round((present / total) * 100) : null });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, days: [], rate: null });
  }
}

module.exports = { getMyClassInfo, getAttendanceForDate, saveAttendance, getStudentAttendanceHistory };
