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

module.exports = { teacherOwnClassId, studentClassId };
