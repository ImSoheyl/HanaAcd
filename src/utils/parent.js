/**
 * پورتِ isParentOfStudent_ / getParentChildrenList_ / resolveParentStudentId_
 * از Common.gs — ولیِ چندفرزنده: یک حساب کاربریِ ولی می‌تواند هم‌زمان به چند
 * دانش‌آموز متصل باشد؛ رابطه از رویِ ستونِ ParentUserID در Students خوانده
 * می‌شود (نه از رویِ LinkedID تک‌مقداریِ Users).
 */
const db = require('../db');

/** آیا studentId واقعاً فرزندِ همین کاربرِ ولی (parentUserId) است؟ */
function isParentOfStudent(parentUserId, studentId) {
  if (!parentUserId || !studentId) return false;
  return !!db.find('Students', (s) => String(s.StudentID) === String(studentId) && String(s.ParentUserID) === String(parentUserId));
}

/** فهرست همه‌ی فرزندانِ یک ولی (فعال + غیرفعال)، مرتب‌شده: فعال‌ها ابتدا */
function getParentChildrenList(parentUserId) {
  const { effectiveChildImage } = require('./profilePhotos');
  const parentUser = db.find('Users', (u) => String(u.UserID) === String(parentUserId));
  const kidRows = db.filter('Students', (s) => String(s.ParentUserID) === String(parentUserId));
  const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
  const out = kidRows.map((s) => ({
    id: s.StudentID, fullName: s.FullName, classId: s.ClassID,
    className: classNameById[s.ClassID] || '—', status: s.Status, imageUrl: effectiveChildImage(s, parentUser, kidRows)
  }));
  out.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'Active' ? -1 : 1;
    return a.fullName.localeCompare(b.fullName, 'fa');
  });
  return out;
}

/**
 * شناسه‌ی دانش‌آموزی که ولی مجاز است برای آن عملیات انجام دهد را مشخص می‌کند:
 * اگر requestedStudentId داده شده، مالکیتش بررسی می‌شود؛ وگرنه فرزندِ فعالِ
 * پیش‌فرضِ همان ولی برگردانده می‌شود. خروجیِ نامعتبر با null نشان داده می‌شود.
 */
function resolveParentStudentId(session, requestedStudentId) {
  if (requestedStudentId) {
    return isParentOfStudent(session.userId, requestedStudentId) ? requestedStudentId : null;
  }
  const children = getParentChildrenList(session.userId);
  const firstActive = children.find((c) => c.status === 'Active');
  if (firstActive) return firstActive.id;
  if (children.length) return children[0].id;
  return session.linkedId || null;
}

module.exports = { isParentOfStudent, getParentChildrenList, resolveParentStudentId };
