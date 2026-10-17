/**
 * پورتِ Classes.gs — مدیریتِ کلاس‌ها (افزودن/ویرایش/حذف/جزئیات/تعیینِ معلم).
 * فقط Manager و Founder به این توابع دسترسی دارند (چک‌شده در classes.routes.js).
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { computeAllBalances, studentBalanceStatus } = require('../utils/finance');
const { deliverDocument } = require('../pdf/deliver');
const { buildRosterPdfHtml_, formatMobile } = require('../pdf/rosterDoc');
const { safeFileName } = require('../pdf/helpers');

/**
 * هماهنگ‌سازی دوطرفه‌ی رابطه‌ی «معلم ↔ کلاس» تا ستونِ ClassID روی Teachers و
 * ستونِ TeacherID روی Classes همیشه با هم سازگار بمانند — پورتِ
 * syncTeacherClassAssignment_ در Manager.gs. newClassId می‌تواند خالی باشد
 * (یعنی معلم از کلاسِ فعلی‌اش برداشته شود). این تابع را manager.controller.js
 * هم برای addTeacher/updateTeacher استفاده می‌کند.
 */
function syncTeacherClassAssignment(teacherId, newClassId) {
  const teacher = db.find('Teachers', (t) => t.TeacherID === teacherId);
  const oldClassId = teacher ? (teacher.ClassID || '') : '';

  if (oldClassId && oldClassId !== newClassId) {
    const oldClass = db.find('Classes', (c) => c.ClassID === oldClassId);
    if (oldClass && oldClass.TeacherID === teacherId) {
      db.update('Classes', (c) => c.ClassID === oldClassId, { TeacherID: '' });
    }
  }

  if (newClassId) {
    const targetClass = db.find('Classes', (c) => c.ClassID === newClassId);
    if (targetClass && targetClass.TeacherID && targetClass.TeacherID !== teacherId) {
      db.update('Teachers', (t) => t.TeacherID === targetClass.TeacherID, { ClassID: '' });
    }
    db.update('Classes', (c) => c.ClassID === newClassId, { TeacherID: teacherId });
  }
}

/** POST /api/classes/getClassesListFull */
function getClassesListFull(req, res) {
  try {
    const classes = db.all('Classes');
    const teachers = db.all('Teachers');
    const teacherNameById = Object.fromEntries(teachers.map((t) => [t.TeacherID, t.FullName]));

    const countByClass = {};
    db.filter('Students', (s) => s.Status === 'Active').forEach((s) => {
      countByClass[s.ClassID] = (countByClass[s.ClassID] || 0) + 1;
    });

    const out = classes.map((c) => ({
      id: c.ClassID,
      name: c.ClassName,
      capacity: c.Capacity,
      teacherId: c.TeacherID || '',
      teacherName: teacherNameById[c.TeacherID] || 'بدون معلم',
      studentCount: countByClass[c.ClassID] || 0
    }));
    res.json({ success: true, classes: out });
  } catch (err) {
    res.json({ success: false, message: err.message, classes: [] });
  }
}

/** POST /api/classes/addClass  { name, capacity } */
function addClass(req, res) {
  const { name: rawName, capacity: rawCap } = req.body || {};
  const name = typeof rawName === 'string' ? rawName.trim().slice(0, 60) : '';
  if (!name) return res.json({ success: false, message: 'نام کلاس الزامی است.' });
  const cap = rawCap === undefined || rawCap === '' || rawCap === null ? 15 : Math.round(Number(rawCap));
  if (!Number.isFinite(cap) || cap < 1 || cap > 200) return res.json({ success: false, message: 'ظرفیت باید عددی بین ۱ تا ۲۰۰ باشد.' });
  if (db.find('Classes', (c) => String(c.ClassName).trim().toLowerCase() === name.toLowerCase())) return res.json({ success: false, message: 'کلاسی با همین نام از قبل وجود دارد.' });

  const classId = newId('C-');
  db.insert('Classes', { ClassID: classId, ClassName: name, Capacity: cap, TeacherID: '' });
  logAction(req.session.userId, '', 'CLASS_ADDED', name);
  res.json({ success: true, message: 'کلاس با موفقیت ثبت شد.', id: classId });
}

/** POST /api/classes/updateClass  { classId, name, capacity } */
function updateClass(req, res) {
  const { classId, name: rawName, capacity: rawCap } = req.body || {};
  const cls = db.find('Classes', (c) => c.ClassID === classId);
  if (!cls) return res.json({ success: false, message: 'کلاس یافت نشد.' });
  const name = typeof rawName === 'string' ? rawName.trim().slice(0, 60) : '';
  if (!name) return res.json({ success: false, message: 'نام کلاس الزامی است.' });
  let cap = cls.Capacity;
  if (rawCap !== undefined && rawCap !== '' && rawCap !== null) {
    cap = Math.round(Number(rawCap));
    if (!Number.isFinite(cap) || cap < 1 || cap > 200) return res.json({ success: false, message: 'ظرفیت باید عددی بین ۱ تا ۲۰۰ باشد.' });
  }
  if (db.find('Classes', (c) => c.ClassID !== classId && String(c.ClassName).trim().toLowerCase() === name.toLowerCase())) return res.json({ success: false, message: 'کلاسی با همین نام از قبل وجود دارد.' });

  db.update('Classes', (c) => c.ClassID === classId, { ClassName: name, Capacity: cap });
  logAction(req.session.userId, '', 'CLASS_UPDATED', name);
  res.json({ success: true, message: 'کلاس ویرایش شد.' });
}

/** POST /api/classes/deleteClass  { classId } */
function deleteClass(req, res) {
  const { classId } = req.body || {};
  const cls = db.find('Classes', (c) => c.ClassID === classId);
  if (!cls) return res.json({ success: false, message: 'کلاس یافت نشد.' });

  const hasActiveStudents = db.filter('Students', (s) => s.ClassID === classId && s.Status === 'Active').length > 0;
  if (hasActiveStudents) {
    return res.json({ success: false, message: 'این کلاس دانش‌آموز فعال دارد و قابل حذف نیست.' });
  }
  // معلمِ این کلاس نباید به شناسه‌ی کلاسِ حذف‌شده معلق بماند (teacherOwnClassId همان را برمی‌گرداند و پنلِ معلم خالی/معیوب می‌شد)
  db.update('Teachers', (t) => String(t.ClassID) === String(classId), { ClassID: '' });
  db.remove('Classes', (c) => c.ClassID === classId);
  logAction(req.session.userId, '', 'CLASS_DELETED', cls.ClassName);
  res.json({ success: true, message: 'کلاس حذف شد.' });
}

/** POST /api/classes/getClassDetail  { classId } */
function getClassDetail(req, res) {
  const { classId } = req.body || {};
  const cls = db.find('Classes', (c) => c.ClassID === classId);
  if (!cls) return res.json({ success: false, message: 'کلاس یافت نشد.' });

  try {
    const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
    const teachers = db.filter('Teachers', (t) => !!t.TeacherID);
    const teacherList = teachers.map((t) => ({
      id: t.TeacherID,
      fullName: t.FullName,
      imageUrl: t.ImageUrl || '',
      currentClassId: t.ClassID || '',
      currentClassName: t.ClassID ? (classNameById[t.ClassID] || '') : ''
    }));
    const teacherNameById = Object.fromEntries(teachers.map((t) => [t.TeacherID, t.FullName]));
    const teacherImageById = Object.fromEntries(teachers.map((t) => [t.TeacherID, t.ImageUrl || '']));

    let bal = { chargeTotals: {}, paidTotals: {} };
    try { bal = computeAllBalances(); } catch (balErr) { /* لیست دانش‌آموزان مهم‌تر از بدهی است */ }

    const students = db.filter('Students', (s) => s.ClassID === classId).map((s) => {
      const totalCharged = bal.chargeTotals[s.StudentID] || 0;
      const totalPaid = bal.paidTotals[s.StudentID] || 0;
      const bs = studentBalanceStatus(totalCharged, totalPaid);
      return {
        id: s.StudentID, fullName: s.FullName, imageUrl: s.ImageUrl || '',
        parentName: s.ParentName, parentPhone: s.ParentPhone,
        allergies: s.Allergies || '', birthDate: s.BirthDate || '',
        status: s.Status, balance: bs.balance, financeStatus: bs.status
      };
    }).sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'));

    res.json({
      success: true,
      id: cls.ClassID, name: cls.ClassName, capacity: cls.Capacity, teacherId: cls.TeacherID || '',
      teacherName: teacherNameById[cls.TeacherID] || '', teacherImageUrl: teacherImageById[cls.TeacherID] || '',
      teachers: teacherList,
      students
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/classes/getAvailableStudentsForClass  { classId } */
function getAvailableStudentsForClass(req, res) {
  const { classId } = req.body || {};
  try {
    const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
    const out = db.filter('Students', (s) => s.Status === 'Active').map((s) => ({
      id: s.StudentID,
      fullName: s.FullName,
      nationalId: s.NationalID || '',
      imageUrl: s.ImageUrl || '',
      classId: s.ClassID || '',
      className: s.ClassID ? (classNameById[s.ClassID] || '') : '',
      inThisClass: s.ClassID === classId
    })).sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'));
    res.json({ success: true, students: out });
  } catch (err) {
    res.json({ success: false, message: err.message, students: [] });
  }
}

/** POST /api/classes/addExistingStudentToClass  { studentId, classId } */
function addExistingStudentToClass(req, res) {
  const { studentId, classId } = req.body || {};
  if (!studentId || !classId) return res.json({ success: false, message: 'دانش‌آموز و کلاس باید مشخص باشند.' });

  const student = db.find('Students', (s) => s.StudentID === studentId);
  if (!student) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
  // قبلاً شناسه‌ی ناموجود پذیرفته می‌شد و دانش‌آموز از همه‌ی فهرست‌های کلاس ناپدید می‌شد
  if (!db.find('Classes', (c) => c.ClassID === classId)) return res.json({ success: false, message: 'کلاس یافت نشد.' });

  db.update('Students', (s) => s.StudentID === studentId, { ClassID: classId });
  logAction(req.session.userId, '', 'STUDENT_MOVED_CLASS', student.FullName);
  res.json({ success: true, message: 'دانش‌آموز به این کلاس افزوده شد.' });
}

/** POST /api/classes/assignClassTeacher  { classId, teacherId } — teacherId خالی یعنی حذفِ معلم از کلاس */
function assignClassTeacher(req, res) {
  const { classId, teacherId } = req.body || {};
  const cls = db.find('Classes', (c) => c.ClassID === classId);
  if (!cls) return res.json({ success: false, message: 'کلاس یافت نشد.' });

  let teacherName = '';
  if (teacherId) {
    const teacher = db.find('Teachers', (t) => t.TeacherID === teacherId);
    if (!teacher) return res.json({ success: false, message: 'معلم یافت نشد.' });
    teacherName = teacher.FullName;
    syncTeacherClassAssignment(teacherId, classId);
    db.update('Teachers', (t) => t.TeacherID === teacherId, { ClassID: classId });
  } else {
    if (cls.TeacherID) {
      db.update('Teachers', (t) => t.TeacherID === cls.TeacherID && t.ClassID === classId, { ClassID: '' });
    }
    db.update('Classes', (c) => c.ClassID === classId, { TeacherID: '' });
  }

  logAction(req.session.userId, '', 'CLASS_TEACHER_ASSIGNED', `${cls.ClassName} -> ${teacherName || '—'}`);
  res.json({ success: true, message: teacherId ? 'معلم کلاس با موفقیت تعیین شد.' : 'معلم کلاس حذف شد.', teacherName });
}

/* ============================================================
 *  PDFِ لیستِ دانش‌آموزان — «دانش‌آموز، ولی، موبایل، نشانی»
 * ============================================================ */

/** نشانیِ کامل: اولویت با پروفایلِ تکمیلی (استان/شهر/محله + نشانی)، بعد فیلدِ Address خودِ دانش‌آموز */
function composeAddress_(student, profile) {
  const t = (x) => String(x == null ? '' : x).trim();
  const home = t(profile && profile.HomeAddress);
  if (home) {
    const pre = [profile.Province, profile.City, profile.Neighborhood].map(t).filter((x, i, a) => x && !home.includes(x) && a.indexOf(x) === i);
    return pre.concat(home).join('، ');
  }
  const own = t(student.Address);
  if (own) return own;
  return profile ? [profile.Province, profile.City, profile.Neighborhood].map(t).filter((x, i, a) => x && a.indexOf(x) === i).join('، ') : '';
}

function rosterRow_(s, profileByStudent) {
  const p = profileByStudent[s.StudentID] || null;
  const t = (x) => String(x == null ? '' : x).trim();
  const parent = t(s.ParentName) || t(s.FatherName) || t(s.MotherName);
  const mobile = formatMobile(s.ParentPhone) || formatMobile(p && p.FatherMobile) || formatMobile(p && p.MotherMobile) || formatMobile(p && p.ShadPhone) || formatMobile(s.HomePhone);
  return { name: t(s.FullName), parent, mobile, address: composeAddress_(s, p) };
}

/** POST /api/classes/generateStudentRosterPdf  { classId: 'all' | <id>, status: 'Active'|'Inactive'|'all' } — Manager/Founder */
async function generateStudentRosterPdf(req, res) {
  try {
    const body = req.body || {};
    const status = ['Active', 'Inactive', 'all'].includes(body.status) ? body.status : 'Active';
    const classId = !body.classId || body.classId === 'all' ? 'all' : String(body.classId);
    const isAll = classId === 'all';

    const classes = db.all('Classes');
    if (!isAll && !classes.some((c) => c.ClassID === classId)) return res.json({ success: false, message: 'کلاس پیدا نشد.' });

    const teacherNameById = Object.fromEntries(db.all('Teachers').map((t) => [t.TeacherID, t.FullName]));
    const profileByStudent = Object.fromEntries(db.all('StudentProfiles').map((p) => [p.StudentID, p]));
    const students = db.all('Students').filter((s) => status === 'all' || s.Status === status);
    const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'fa');

    const sections = [];
    (isAll ? classes : classes.filter((c) => c.ClassID === classId)).forEach((c) => {
      const rows = students.filter((s) => s.ClassID === c.ClassID).map((s) => rosterRow_(s, profileByStudent)).sort(byName);
      if (rows.length || !isAll) sections.push({ className: c.ClassName, teacherName: teacherNameById[c.TeacherID] || '', capacity: c.Capacity, rows });
    });
    if (isAll) {
      const known = new Set(classes.map((c) => c.ClassID));
      const orphans = students.filter((s) => !known.has(s.ClassID)).map((s) => rosterRow_(s, profileByStudent)).sort(byName);
      if (orphans.length) sections.push({ className: 'بدون کلاس', teacherName: '', capacity: 0, rows: orphans });
    }

    const total = sections.reduce((n, x) => n + x.rows.length, 0);
    if (!total) return res.json({ success: false, message: isAll ? 'دانش‌آموزی برای این فیلتر پیدا نشد.' : 'در این کلاس دانش‌آموزی ثبت نشده است.' });

    const html = buildRosterPdfHtml_({
      mode: isAll ? 'all' : 'class',
      statusLabel: status === 'Active' ? 'فعال' : status === 'Inactive' ? 'غیرفعال' : 'همه‌ی وضعیت‌ها',
      sections,
      generatedByName: req.session.fullName || ''
    });
    const fileName = isAll ? 'لیست-کلی-دانش‌آموزان.pdf' : `لیست-دانش‌آموزان-${safeFileName(sections[0].className)}.pdf`;
    const doc = await deliverDocument(html, fileName);
    logAction(req.session.userId, '', 'STUDENT_ROSTER_PDF_DOWNLOADED', isAll ? `all (${total})` : `${sections[0].className} (${total})`);
    res.json({ success: true, ...doc });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی هنگام ساخت PDF: ${err.message}` });
  }
}

module.exports = {
  syncTeacherClassAssignment,
  getClassesListFull,
  addClass,
  updateClass,
  deleteClass,
  getClassDetail,
  getAvailableStudentsForClass,
  addExistingStudentToClass,
  assignClassTeacher,
  generateStudentRosterPdf
};
