/** پورتِ teacherOwnClassId_ / studentClassId_ از Growth.gs — چندین ماژول (Teacher, DailyReport, Growth, HomeFeedback) از این‌ها استفاده می‌کنند */
const db = require('../db');

/** شناسه‌ی کلاسِ معلمِ فعلی؛ اگر متصل نبود null برمی‌گرداند. ورودی همان linkedId معلم است (از req.session.linkedId) */
function teacherOwnClassId(teacherId) {
  if (!teacherId) return null;
  const teacher = db.find('Teachers', (t) => String(t.TeacherID) === String(teacherId));
  return (teacher && teacher.ClassID) || null;
}

function studentClassId(studentId) {
  const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
  return (student && student.ClassID) || null;
}

/* ============================================================
 *  «تغییر نقش به معلم» برای مؤسس/مدیر
 *  فرانت در حالتِ معلم هدرِ X-Hana-Act-As: Teacher (و اختیاری X-Hana-Act-Class) می‌فرستد؛
 *  middleware/auth.js فقط برای Founder/Manager آن را به session.actAsTeacher تبدیل می‌کند.
 *  نقشِ واقعیِ session (role) هرگز عوض نمی‌شود؛ پس دسترسی‌های اصلیِ کاربر دست‌نخورده می‌ماند.
 * ============================================================ */

/** آیا این نشست «معلم» است؟ (معلمِ واقعی، یا مؤسس/مدیر در حالتِ معلم) */
function isTeacherLike(session) {
  return !!session && (session.role === 'Teacher' || !!session.actAsTeacher);
}

/** مؤسس/مدیری که الان در حالتِ معلم است */
function isActingTeacher(session) {
  return !!session && !!session.actAsTeacher && (session.role === 'Founder' || session.role === 'Manager');
}

/**
 * محدوده‌ی کلاسِ فعلی:
 *  - معلمِ واقعی: فقط کلاسِ خودش
 *  - مؤسس/مدیر در حالتِ معلم: کلاسِ انتخاب‌شده، یا (اگر انتخاب نشده) همه‌ی کلاس‌ها
 * خروجی: { all: bool, classId: string|null }
 */
function teacherScope(session) {
  if (isActingTeacher(session)) {
    const cid = session.actClassId ? String(session.actClassId) : '';
    if (cid && db.find('Classes', (c) => String(c.ClassID) === cid)) return { all: false, classId: cid };
    return { all: true, classId: null };
  }
  return { all: false, classId: teacherOwnClassId(session && session.linkedId) };
}

/** آیا دانش‌آموزِ داده‌شده داخلِ محدوده‌ی معلم است؟ */
function studentInTeacherScope(session, studentId) {
  const sc = teacherScope(session);
  if (sc.all) return !!db.find('Students', (s) => String(s.StudentID) === String(studentId));
  const cid = studentClassId(studentId);
  return !!sc.classId && !!cid && String(cid) === String(sc.classId);
}

/** فیلترِ دانش‌آموزان بر اساسِ محدوده‌ی معلم (آرایه‌ی ردیف‌های Students) */
function teacherScopeStudents(session, extraFilter) {
  const sc = teacherScope(session);
  return db.filter('Students', (s) => {
    if (!sc.all && (!sc.classId || String(s.ClassID) !== String(sc.classId))) return false;
    if (sc.all && !s.ClassID) return false;
    return extraFilter ? extraFilter(s) : true;
  });
}

module.exports = { teacherOwnClassId, studentClassId, isTeacherLike, isActingTeacher, teacherScope, studentInTeacherScope, teacherScopeStudents };
