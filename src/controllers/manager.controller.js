/**
 * پورتِ Manager.gs + بخشی از Dashboard.gs — ثبتِ دانش‌آموز/معلم، صدورِ حسابِ
 * ولی، لیست‌ها و بارگذاریِ یک‌جای پنلِ مدیر/مؤسس هنگامِ ورود.
 * فقط Manager و Founder به این توابع دسترسی دارند (چک‌شده در manager.routes.js).
 */
const db = require('../db');
const { newId, generateSalt, hashPassword } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { isValidNationalId, generateDefaultPassword, normalizeNationalId, displayNationalId } = require('../utils/validation');
const { computeAllBalances, studentBalanceStatus, addStudentInstallmentPlan } = require('../utils/finance');
const { parseFinanceDate, formatJalaliLongDate, toPersianDigits } = require('../utils/jalali');
const { syncTeacherClassAssignment } = require('./classes.controller');
const { upsertStudentProfile, upsertStaffProfile } = require('./people.controller');
const { clampStr, safeImageRef } = require('../utils/inputs');
const { parseAnyDate, jstr, ageText } = require('../utils/jalali');

/** تاریخِ تولد (شمسی یا میلادی) → «yyyy-mm-dd» میلادی برای ذخیره؛ خالی/نامعتبر → '' */
function normBirthDate(val) {
  const d = parseAnyDate(val);
  if (!d) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * زمینه‌ی مشترکِ لیست‌ها (یک‌بار در هر درخواست): وضعیتِ حسابِ ولی/معلم، نرخِ حضورِ ۳۰ روزِ اخیر،
 * پرچمِ سلامت و وضعیتِ امضای قرارداد. فقط فیلدهای افزوده‌ی «دانش‌آموزان و کادر» را می‌سازد؛ قراردادهای قبلیِ API تغییر نمی‌کند.
 */
function accountState(u) {
  if (!u) return null;
  const locked = !!(u.LockedUntil && new Date(u.LockedUntil).getTime() > Date.now());
  return {
    username: u.Username || '', mustChangePassword: !!u.MustChangePassword, status: u.Status || '',
    lastLogin: u.LastLogin || '', lastLoginJ: u.LastLogin ? jstr(u.LastLogin) : '',
    locked, lockedUntil: locked ? u.LockedUntil : '', failedLoginCount: Number(u.FailedLoginCount) || 0
  };
}
function buildPeopleCtx() {
  const ctx = { usersById: {}, teacherUserByLinked: {}, att: {}, medical: {}, signed: {}, kidsByParent: {}, activeByClass: {}, profiles: {} };
  try {
    db.all('Users').forEach((u) => {
      ctx.usersById[u.UserID] = u;
      if (u.Role === 'Teacher' && u.LinkedID) ctx.teacherUserByLinked[u.LinkedID] = u;
    });
    const since = Date.now() - 30 * 86400000;
    db.all('Attendance').forEach((a) => {
      if (!a.StudentID || new Date(a.Date).getTime() < since) return;
      const r = ctx.att[a.StudentID] || (ctx.att[a.StudentID] = { p: 0, t: 0 });
      r.t += 1; if (a.Status === 'Present') r.p += 1;
    });
    db.all('StudentProfiles').forEach((p) => {
      ctx.profiles[p.StudentID] = p;
      if (String(p.MedicalNotes || '').trim()) ctx.medical[p.StudentID] = true;
    });
    db.all('ContractSignatures').forEach((c) => { ctx.signed[c.StudentID] = true; });
    db.all('Students').forEach((s) => {
      if (s.ParentUserID) ctx.kidsByParent[s.ParentUserID] = (ctx.kidsByParent[s.ParentUserID] || 0) + 1;
      if (s.Status === 'Active') ctx.activeByClass[s.ClassID] = (ctx.activeByClass[s.ClassID] || 0) + 1;
    });
    db.all('StaffProfiles').forEach((p) => { ctx.profiles[p.ProfileID] = p; });
  } catch (e) { /* افزوده‌ها اختیاری‌اند؛ لیستِ اصلی نباید خراب شود */ }
  return ctx;
}

/**
 * نگاشتِ یک ردیفِ دانش‌آموز به شکلِ خروجیِ کلاینت — هم در getStudentsList و
 * هم در getManagerBootstrapData استفاده می‌شود تا فیلدهای سیدا یک‌جا اضافه/ویرایش شوند.
 */
function mapStudentForList(s, classNameById, bal, ctx) {
  ctx = ctx || null;
  const totalCharged = bal.chargeTotals[s.StudentID] || 0;
  const totalPaid = bal.paidTotals[s.StudentID] || 0;
  const bs = studentBalanceStatus(totalCharged, totalPaid);
  return {
    id: s.StudentID, fullName: s.FullName, birthDate: s.BirthDate || '', birthDateJ: s.BirthDate ? jstr(s.BirthDate) : '', enrollDateJ: s.EnrollDate ? jstr(s.EnrollDate) : '',
    age: s.BirthDate ? ageText(s.BirthDate) : '', classId: s.ClassID,
    className: classNameById[s.ClassID] || '—', parentName: s.ParentName, parentPhone: s.ParentPhone,
    allergies: s.Allergies, notes: s.Notes, status: s.Status, nationalId: s.NationalID ? displayNationalId(s.NationalID) : '—',
    imageUrl: s.ImageUrl || '',
    gender: s.Gender || '', nationality: s.Nationality || '', fatherName: s.FatherName || '',
    motherName: s.MotherName || '', birthCertNo: s.BirthCertNo || '', birthCertSerial: s.BirthCertSerial || '',
    birthPlace: s.BirthPlace || '', issuePlace: s.IssuePlace || '', homePhone: s.HomePhone || '',
    postalCode: s.PostalCode || '', address: s.Address || '',
    totalCharged, totalPaid, balance: bs.balance, financeStatus: bs.status,
    // --- افزوده‌ها (additive) ---
    parentUserId: s.ParentUserID || '',
    parentAccount: ctx ? accountState(ctx.usersById[s.ParentUserID]) : null,
    siblingsLinked: ctx ? Math.max(0, (ctx.kidsByParent[s.ParentUserID] || 1) - 1) : 0,
    attendanceRate30d: ctx && ctx.att[s.StudentID] && ctx.att[s.StudentID].t ? Math.round((ctx.att[s.StudentID].p / ctx.att[s.StudentID].t) * 100) : null,
    hasMedicalFlag: !!(String(s.Allergies || '').trim() || (ctx && ctx.medical[s.StudentID])),
    contractsSigned: ctx ? !!ctx.signed[s.StudentID] : false,
    bloodType: ctx && ctx.profiles[s.StudentID] ? (ctx.profiles[s.StudentID].BloodType || '') : ''
  };
}

/** نگاشتِ ردیفِ معلم به خروجیِ کلاینت (+ قرارداد، روزِ پرداخت، وضعیتِ حساب و تعدادِ دانش‌آموز) */
function mapTeacherForList(t, classNameById, ctx) {
  const prof = ctx ? ctx.profiles['Teacher:' + t.TeacherID] : null;
  return {
    id: t.TeacherID, fullName: t.FullName, phone: t.Phone, classId: t.ClassID,
    className: classNameById[t.ClassID] || '—', specialty: t.Specialty, status: t.Status,
    nationalId: t.NationalID ? displayNationalId(t.NationalID) : '—', imageUrl: t.ImageUrl || '', hireDateJ: t.HireDate ? jstr(t.HireDate) : '',
    contractType: prof ? prof.ContractType || '' : '', payDay: prof && prof.PayDay ? Number(prof.PayDay) : 0,
    hasSalary: !!(prof && Number(prof.MonthlySalary) > 0),
    studentCount: ctx ? (ctx.activeByClass[t.ClassID] || 0) : 0,
    account: ctx ? accountState(ctx.teacherUserByLinked[t.TeacherID]) : null
  };
}

/** POST /api/manager/getClassesList — نسخه‌ی خلاصه، فقط برای پرکردنِ select */
function getClassesList(req, res) {
  const out = db.all('Classes').map((c) => ({ id: c.ClassID, name: c.ClassName, capacity: c.Capacity }));
  res.json({ success: true, classes: out });
}

/**
 * POST /api/manager/addStudent
 * form: { fullName, nationalId, birthDate, classId, parentNationalId, parentName,
 *         parentPhone, allergies, notes, imageUrl, tuitionAmount, tuitionTitle,
 *         installmentCount, installmentStartDate }
 *
 * نامِ کاربری/رمزِ ولی از رویِ کدِ ملیِ خودِ ولی ساخته می‌شود. اگر ولی از قبل
 * حسابِ فعال دارد (فرزندِ دیگری قبلاً ثبت شده)، به‌جایِ ساختِ حسابِ تکراری،
 * همان حساب به فرزندِ جدید هم متصل می‌شود.
 *
 * نکته: تولیدِ خودکارِ PDF قراردادِ ثبت‌نام (که در نسخه‌ی Apps Script توسط
 * Contractpdfserver.gs انجام می‌شد) هنوز به این نسخه منتقل نشده؛ این تابع
 * ثبتِ دانش‌آموز/شهریه/اقساط را کامل انجام می‌دهد اما فیلدِ contracts را در
 * پاسخ برنمی‌گرداند. این مهم‌ترین قطعه‌ی باقی‌مانده برای فاز بعدی است.
 */
async function addStudent(req, res) {
  const form = req.body || {};
  // ورودی‌های غیررشته‌ای (آبجکت/آرایه) در .trim() خطای 500 می‌دادند و نیمه‌کاره ثبت می‌شدند
  ['fullName', 'nationalId', 'parentNationalId', 'parentName', 'parentPhone', 'classId'].forEach((k) => { if (form[k] !== undefined) form[k] = typeof form[k] === 'string' ? form[k].trim() : ''; });
  form.nationalId = normalizeNationalId(form.nationalId); form.parentNationalId = normalizeNationalId(form.parentNationalId); // ارقام فارسی/صفرِ افتاده
  form.fullName = clampStr(form.fullName, 120); form.parentName = clampStr(form.parentName, 120); form.parentPhone = clampStr(form.parentPhone, 30);
  form.imageUrl = safeImageRef(form.imageUrl);
  if (form.classId && !db.find('Classes', (c) => c.ClassID === form.classId)) return res.json({ success: false, message: 'کلاس انتخاب‌شده وجود ندارد.' });
  if (!form.fullName || !form.nationalId || !form.parentNationalId
    || !form.parentName || !form.parentPhone || !form.classId) {
    return res.json({ success: false, message: 'نام دانش‌آموز، کد ملی دانش‌آموز، کد ملی ولی، نام ولی، شماره تماس و کلاس الزامی است.' });
  }
  if (!isValidNationalId(form.nationalId)) return res.json({ success: false, message: 'کد ملی دانش‌آموز معتبر نیست.' });
  if (!isValidNationalId(form.parentNationalId)) return res.json({ success: false, message: 'کد ملی ولی معتبر نیست.' });

  const tuitionAmount = Number(form.tuitionAmount);
  if (!tuitionAmount || tuitionAmount <= 0) {
    return res.json({ success: false, message: 'مبلغ شهریه‌ی دانش‌آموز الزامی است و باید بزرگ‌تر از صفر باشد.' });
  }
  const tuitionTitle = String(form.tuitionTitle || 'شهریه ثبت‌نام').trim().slice(0, 100);

  let installmentCount = Math.round(Number(form.installmentCount) || 1);
  if (installmentCount < 1) installmentCount = 1;
  if (installmentCount > 24) return res.json({ success: false, message: 'تعدادِ اقساط نمی‌تواند بیشتر از ۲۴ باشد.' });

  const studentNationalId = String(form.nationalId).trim();
  if (db.find('Students', (s) => String(s.NationalID).trim() === studentNationalId)) {
    return res.json({ success: false, message: 'دانش‌آموزی با این کد ملی قبلاً ثبت شده است.' });
  }

  const parentUsername = String(form.parentNationalId).trim();
  const existingParent = db.find('Users', (u) => String(u.Username).toLowerCase() === parentUsername.toLowerCase());
  let parentUserId; let isNewParent = false; let rawPassword = null;

  if (existingParent) {
    if (existingParent.Role !== 'Parent') {
      return res.json({ success: false, message: 'این کد ملی قبلاً برای حساب کاربری دیگری (غیر از ولی) در سیستم ثبت شده است.' });
    }
    if (existingParent.Status !== 'Active') {
      return res.json({ success: false, message: 'حساب ولی با این کد ملی غیرفعال است. ابتدا آن را از فهرست دانش‌آموزان فعال کنید.' });
    }
    parentUserId = existingParent.UserID;
  } else {
    isNewParent = true;
    rawPassword = generateDefaultPassword(parentUsername);
    const salt = generateSalt();
    parentUserId = newId('U-');
    db.insert('Users', {
      UserID: parentUserId, Username: parentUsername, PasswordHash: await hashPassword(rawPassword), Salt: salt,
      Role: 'Parent', FullName: form.parentName.trim(), LinkedID: '', Status: 'Active',
      CreatedAt: new Date().toISOString(), LastLogin: '', ProfileImageUrl: '',
      // رمزِ اولیه = کدِ ملی (همان نام‌کاربری)؛ اولین ورود باید رمز را عوض کند.
      MustChangePassword: true
    });
  }

  const studentId = newId('S-');
  db.insert('Students', {
    StudentID: studentId, FullName: form.fullName, BirthDate: normBirthDate(form.birthDate), ClassID: form.classId,
    ParentUserID: parentUserId, ParentName: form.parentName.trim(), ParentPhone: form.parentPhone.trim(),
    Allergies: form.allergies || '', Notes: form.notes || '', EnrollDate: new Date().toISOString(),
    Status: 'Active', NationalID: studentNationalId, ImageUrl: form.imageUrl || '',
    // اطلاعاتِ تکمیلیِ سیدا (اختیاری) — دقیقاً معادلِ ستون‌های ۱۳ تا ۲۳ در Manager.gs
    Gender: form.gender || '', Nationality: String(form.nationality || '').trim(),
    FatherName: String(form.fatherName || '').trim(), MotherName: String(form.motherName || '').trim(),
    BirthCertNo: String(form.birthCertNo || '').trim(), BirthCertSerial: String(form.birthCertSerial || '').trim(),
    BirthPlace: String(form.birthPlace || '').trim(), IssuePlace: String(form.issuePlace || '').trim(),
    HomePhone: String(form.homePhone || '').trim(), PostalCode: String(form.postalCode || '').trim(),
    Address: String(form.address || '').trim()
  });
  // LinkedID را روی همین اولین فرزند تنظیم می‌کنیم — فقط به‌عنوان «فرزندِ پیش‌فرض» برای
  // سازگاری با کدهای قدیمی‌تر؛ فهرستِ کاملِ فرزندان همیشه از رویِ ParentUserID خوانده می‌شود.
  if (isNewParent) db.update('Users', (u) => u.UserID === parentUserId, { LinkedID: studentId });

  let installmentSchedule = null;
  if (installmentCount > 1) {
    const startDate = parseFinanceDate(form.installmentStartDate, true);
    const plan = addStudentInstallmentPlan(studentId, {
      totalAmount: tuitionAmount, count: installmentCount, startDate, titleBase: tuitionTitle
    }, req.session);
    installmentSchedule = plan.schedule;
    logAction(req.session.userId, '', 'TUITION_INSTALLMENTS_ADDED',
      `${form.fullName.trim()} — ${tuitionTitle} — ${toPersianDigits(installmentCount)} قسط — جمعاً ${tuitionAmount}`);
  } else {
    db.insert('Tuitions', {
      TuitionID: newId('TU-'), StudentID: studentId, Title: tuitionTitle, Amount: tuitionAmount, DueDate: '',
      CreatedAt: new Date().toISOString(), CreatedBy: req.session.fullName || '', CreatedByUserId: req.session.userId
    });
    logAction(req.session.userId, '', 'TUITION_ADDED', `${form.fullName.trim()} — ${tuitionTitle} — ${tuitionAmount}`);
  }

  if (form.profile && typeof form.profile === 'object') upsertStudentProfile(studentId, form.profile, req.session.fullName);
  logAction(req.session.userId, '', 'STUDENT_ADDED', form.fullName);

  const result = {
    success: true,
    message: isNewParent
      ? 'دانش‌آموز با موفقیت ثبت شد و حساب کاربری جدید برای ولی صادر شد.'
      : `دانش‌آموز با موفقیت ثبت شد و به حساب کاربریِ موجودِ «${form.parentName.trim()}» متصل شد (بدون تغییر رمز عبور قبلی).`
  };
  if (isNewParent) result.credentials = { username: parentUsername, password: rawPassword, forWhom: `ولی ${form.fullName}` };
  if (installmentSchedule) {
    result.installmentSchedule = installmentSchedule.map((it) => ({
      seq: it.seq, title: it.title, amount: it.amount, dueDateLabel: formatJalaliLongDate(it.dueDate)
    }));
  }
  // قرارداد دیگر هنگامِ ثبت ساخته نمی‌شود؛ دکمه‌ی «دریافت قرارداد» همان PDFِ بخشِ «قراردادها» را (contracts/generateStudentContractsPdf) می‌سازد.
  result.studentId = studentId;
  res.json(result);
}

/** POST /api/manager/addTeacher  { fullName, nationalId, phone, classId, specialty, imageUrl } */
async function addTeacher(req, res) {
  const form = req.body || {};
  ['fullName', 'nationalId', 'phone', 'classId'].forEach((k) => { if (form[k] !== undefined) form[k] = typeof form[k] === 'string' ? form[k].trim() : ''; });
  form.nationalId = normalizeNationalId(form.nationalId);
  form.fullName = clampStr(form.fullName, 120); form.phone = clampStr(form.phone, 30); form.imageUrl = safeImageRef(form.imageUrl);
  if (form.classId && !db.find('Classes', (c) => c.ClassID === form.classId)) return res.json({ success: false, message: 'کلاس انتخاب‌شده وجود ندارد.' });
  if (!form.fullName || !form.nationalId || !form.phone || !form.classId) {
    return res.json({ success: false, message: 'نام، کد ملی، شماره تماس و کلاس معلم الزامی است.' });
  }
  if (!isValidNationalId(form.nationalId)) return res.json({ success: false, message: 'کد ملی وارد شده معتبر نیست.' });

  const username = String(form.nationalId).trim();
  if (db.find('Users', (u) => String(u.Username).toLowerCase() === username.toLowerCase())) {
    return res.json({ success: false, message: 'حسابی با این کد ملی قبلاً ثبت شده است.' });
  }

  const rawPassword = generateDefaultPassword(username);
  const salt = generateSalt();
  const teacherUserId = newId('U-');
  const teacherId = newId('T-');

  db.insert('Users', {
    UserID: teacherUserId, Username: username, PasswordHash: await hashPassword(rawPassword), Salt: salt,
    Role: 'Teacher', FullName: form.fullName, LinkedID: teacherId, Status: 'Active',
    CreatedAt: new Date().toISOString(), LastLogin: '', ProfileImageUrl: '',
    MustChangePassword: true
  });
  db.insert('Teachers', {
    TeacherID: teacherId, FullName: form.fullName, Phone: form.phone, ClassID: form.classId,
    Specialty: form.specialty || '', HireDate: new Date().toISOString(), Status: 'Active',
    NationalID: username, ImageUrl: form.imageUrl || ''
  });
  syncTeacherClassAssignment(teacherId, form.classId);
  if (form.profile && typeof form.profile === 'object') upsertStaffProfile('Teacher', teacherId, form.profile);

  logAction(req.session.userId, '', 'TEACHER_ADDED', form.fullName);
  res.json({ success: true, teacherId, message: 'معلم با موفقیت ثبت شد.', credentials: { username, password: rawPassword, forWhom: form.fullName } });
}

/** POST /api/manager/getStudentsList */
function getStudentsList(req, res) {
  try {
    const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
    let bal = { chargeTotals: {}, paidTotals: {} };
    try { bal = computeAllBalances(); } catch (balErr) { /* لیست دانش‌آموزان مهم‌تر از بدهی است */ }

    const ctx = buildPeopleCtx();
    const out = db.all('Students').map((s) => mapStudentForList(s, classNameById, bal, ctx));
    res.json({ success: true, students: out });
  } catch (err) {
    res.json({ success: false, message: err.message, students: [] });
  }
}

/** POST /api/manager/getTeachersList */
function getTeachersList(req, res) {
  try {
    const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
    const ctx = buildPeopleCtx();
    const out = db.all('Teachers').map((t) => mapTeacherForList(t, classNameById, ctx));
    res.json({ success: true, teachers: out });
  } catch (err) {
    res.json({ success: false, message: err.message, teachers: [] });
  }
}

/**
 * آمارِ داشبورد — پورتِ getDashboardStats در Dashboard.gs: کارت‌های شمارشی،
 * توزیعِ دانش‌آموزان بینِ کلاس‌ها، ۳ دانش‌آموزِ برترِ حضور، و خلاصه‌ی مالی.
 */
function getDashboardStats(req, res) {
  try {
    const students = db.all('Students');
    const teachers = db.all('Teachers');
    const classes = db.all('Classes');
    const attendance = db.all('Attendance');

    const activeStudents = students.filter((s) => s.Status === 'Active');
    const parentIds = new Set(activeStudents.map((s) => s.ParentUserID).filter(Boolean));
    const activeTeachers = teachers.filter((t) => t.Status === 'Active');

    const classCount = {};
    activeStudents.forEach((s) => { classCount[s.ClassID] = (classCount[s.ClassID] || 0) + 1; });
    const chartColors = ['#5B3FA0', '#22C55E', '#F59E0B', '#F472B6'];
    const classDistribution = classes
      .map((c, idx) => ({ id: c.ClassID, name: c.ClassName, count: classCount[c.ClassID] || 0, color: chartColors[idx % chartColors.length] }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);

    const attStats = {};
    attendance.forEach((a) => {
      if (!a.StudentID) return;
      if (!attStats[a.StudentID]) attStats[a.StudentID] = { present: 0, total: 0 };
      attStats[a.StudentID].total += 1;
      if (String(a.Status || '').toLowerCase().startsWith('present') || a.Status === 'حاضر') attStats[a.StudentID].present += 1;
    });
    const studentById = Object.fromEntries(activeStudents.map((s) => [s.StudentID, s]));
    const topStudents = Object.keys(attStats)
      .filter((sid) => studentById[sid] && attStats[sid].total > 0)
      .map((sid) => ({
        id: sid, fullName: studentById[sid].FullName, imageUrl: studentById[sid].ImageUrl || '',
        percentage: Math.round((attStats[sid].present / attStats[sid].total) * 10000) / 100
      }))
      .sort((a, b) => b.percentage - a.percentage)
      .slice(0, 3);

    let finance = { totalIncome: 0, totalOutflow: 0, netProfit: 0, outstandingDebt: 0 };
    try {
      const sum = (rows, field) => rows.reduce((acc, r) => acc + (Number(r[field]) || 0), 0);
      const tuitionIncome = sum(db.all('Payments'), 'Amount');
      const otherIncome = sum(db.all('OtherIncome'), 'Amount');
      const totalExpenses = sum(db.all('Expenses'), 'Amount');
      const totalSalaries = sum(db.all('Salaries'), 'Amount');
      const totalCharged = sum(db.all('Tuitions'), 'Amount');
      finance = {
        totalIncome: tuitionIncome + otherIncome,
        totalOutflow: totalExpenses + totalSalaries,
        netProfit: (tuitionIncome + otherIncome) - (totalExpenses + totalSalaries),
        outstandingDebt: totalCharged - tuitionIncome
      };
    } catch (finErr) { /* نمای کلی نباید به‌خاطر خطای مالی خراب شود */ }

    res.json({
      success: true,
      counts: { classes: classes.length, teachers: activeTeachers.length, students: activeStudents.length, parents: parentIds.size },
      classDistribution,
      topStudents,
      finance
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/**
 * POST /api/manager/getManagerBootstrapData — بارگذاریِ یک‌جایِ پنلِ مدیر/مؤسس
 * هنگامِ ورود (کلاس‌ها + دانش‌آموزان + معلمان + اخبار + مدیران + آمار) در یک
 * رفت‌وبرگشتِ واحد، به‌جایِ ۵-۶ درخواستِ جدا — همان دلیلِ عملکردی‌ای که در
 * Manager.gs توضیح داده شده بود.
 */
function getManagerBootstrapData(req, res) {
  try {
    const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
    const teacherNameById = Object.fromEntries(db.all('Teachers').map((t) => [t.TeacherID, t.FullName]));
    const countByClass = {};
    db.filter('Students', (s) => s.Status === 'Active').forEach((s) => { countByClass[s.ClassID] = (countByClass[s.ClassID] || 0) + 1; });
    const classes = db.all('Classes').map((c) => ({
      id: c.ClassID, name: c.ClassName, capacity: c.Capacity, teacherId: c.TeacherID || '',
      teacherName: teacherNameById[c.TeacherID] || 'بدون معلم', studentCount: countByClass[c.ClassID] || 0
    }));

    let bal = { chargeTotals: {}, paidTotals: {} };
    try { bal = computeAllBalances(); } catch (e) { /* noop */ }
    const pctx = buildPeopleCtx();
    const students = db.all('Students').map((s) => mapStudentForList(s, classNameById, bal, pctx));

    const teachers = db.all('Teachers').map((t) => mapTeacherForList(t, classNameById, pctx));

    const news = db.filter('News', (n) => true).map((n) => ({
      id: n.NewsID, title: n.Title, content: n.Content, category: n.Category,
      date: n.PublishDate, author: n.Author, status: n.Status,
      imageUrls: n.ImageUrls ? String(n.ImageUrls).split(',').filter(Boolean) : []
    })).sort((a, b) => new Date(b.date) - new Date(a.date));

    let managers = [];
    if (req.session.role === 'Founder') {
      managers = db.filter('Users', (u) => u.Role === 'Manager').map((u) => ({
        id: u.UserID, username: u.Username, fullName: u.FullName, status: u.Status,
        createdAt: u.CreatedAt ? jstr(u.CreatedAt) : '', createdAtJ: u.CreatedAt ? jstr(u.CreatedAt) : '', imageUrl: u.ProfileImageUrl || '',
        account: accountState(u),
        contractType: (pctx.profiles['Manager:' + u.UserID] || {}).ContractType || ''
      }));
    }

    const statsRes = { success: true };
    getDashboardStats({ }, { json: (payload) => Object.assign(statsRes, payload) });

    res.json({ success: true, classes, students, teachers, news, managers, stats: statsRes.success ? statsRes : null });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/manager/resetStudentParentPassword  { studentId } */
async function resetStudentParentPassword(req, res) {
  const { studentId } = req.body || {};
  const student = db.find('Students', (s) => s.StudentID === studentId);
  if (!student) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });

  const parent = db.find('Users', (u) => u.UserID === student.ParentUserID);
  if (!parent) return res.json({ success: false, message: 'حساب کاربری ولی یافت نشد.' });

  const newSalt = generateSalt();
  const tempPassword = generateDefaultPassword(parent.Username);
  const newHash = await hashPassword(tempPassword);
  db.update('Users', (u) => u.UserID === parent.UserID, { PasswordHash: newHash, Salt: newSalt, MustChangePassword: true, FailedLoginCount: 0, LockedUntil: '' });
  db.remove('Sessions', (s) => s.UserID === parent.UserID); // نشست‌های قبلیِ آن حساب بسته شود
  logAction(req.session.userId, '', 'PASSWORD_RESET', `ولی ${student.FullName}`);
  res.json({ success: true, message: `رمز عبور ولیِ «${student.FullName}» بازنشانی شد؛ رمز اولیه (کد ملی) را به او بدهید؛ در اولین ورود باید آن را تغییر دهد.`,
    credentials: { username: parent.Username, password: tempPassword, forWhom: `ولی ${student.FullName}` } });
}

/** POST /api/manager/updateStudent  { studentId, fullName, birthDate, classId, parentName, parentPhone, allergies, notes, imageUrl } */
function updateStudent(req, res) {
  const { studentId } = req.body || {};
  const form = req.body || {};
  ['fullName', 'parentName', 'parentPhone', 'classId'].forEach((k) => { if (form[k] !== undefined) form[k] = typeof form[k] === 'string' ? form[k].trim() : ''; });
  if (form.imageUrl !== undefined) form.imageUrl = safeImageRef(form.imageUrl);
  if (form.classId && !db.find('Classes', (c) => c.ClassID === form.classId)) return res.json({ success: false, message: 'کلاس انتخاب‌شده وجود ندارد.' });
  if (!form.fullName || !form.parentName || !form.parentPhone || !form.classId) {
    return res.json({ success: false, message: 'نام دانش‌آموز، نام ولی، شماره تماس و کلاس الزامی است.' });
  }
  const student = db.find('Students', (s) => s.StudentID === studentId);
  if (!student) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });

  const patch = {
    FullName: form.fullName.trim(), BirthDate: form.birthDate !== undefined ? normBirthDate(form.birthDate) : student.BirthDate, ClassID: form.classId,
    ParentName: form.parentName.trim(), ParentPhone: form.parentPhone.trim(),
    Allergies: form.allergies || '', Notes: form.notes || ''
  };
  if (form.imageUrl) patch.ImageUrl = form.imageUrl; else if (form.removeImage === true) patch.ImageUrl = '';
  // اطلاعاتِ تکمیلیِ سیدا — دقیقاً مثلِ Manager.gs: اگر فیلدی اصلاً ارسال نشده
  // باشد (undefined)، مقدارِ قبلی حفظ می‌شود؛ رشته‌ی خالیِ صریح یعنی «پاک‌شود».
  const sedadFields = {
    gender: 'Gender', nationality: 'Nationality', fatherName: 'FatherName', motherName: 'MotherName',
    birthCertNo: 'BirthCertNo', birthCertSerial: 'BirthCertSerial', birthPlace: 'BirthPlace',
    issuePlace: 'IssuePlace', homePhone: 'HomePhone', postalCode: 'PostalCode', address: 'Address'
  };
  Object.keys(sedadFields).forEach((formKey) => {
    const col = sedadFields[formKey];
    patch[col] = form[formKey] != null ? String(form[formKey]).trim() : (student[col] || '');
  });
  db.update('Students', (s) => s.StudentID === studentId, patch);
  db.update('Users', (u) => u.UserID === student.ParentUserID, { FullName: form.parentName.trim() });
  if (form.profile && typeof form.profile === 'object') upsertStudentProfile(studentId, form.profile, req.session.fullName);

  logAction(req.session.userId, '', 'STUDENT_UPDATED', form.fullName);
  res.json({ success: true, message: 'اطلاعات دانش‌آموز به‌روزرسانی شد.' });
}

/** POST /api/manager/toggleStudentStatus  { studentId } */
function toggleStudentStatus(req, res) {
  const { studentId } = req.body || {};
  const student = db.find('Students', (s) => s.StudentID === studentId);
  if (!student) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });

  const newStatus = student.Status === 'Active' ? 'Inactive' : 'Active';
  db.update('Students', (s) => s.StudentID === studentId, { Status: newStatus });
  db.update('Users', (u) => u.UserID === student.ParentUserID, { Status: newStatus });

  logAction(req.session.userId, '', 'STUDENT_STATUS_TOGGLED', `${student.FullName} -> ${newStatus}`);
  res.json({
    success: true, status: newStatus,
    message: newStatus === 'Active' ? 'پرونده دانش‌آموز فعال شد.' : 'پرونده دانش‌آموز غیرفعال شد و ولی او دیگر نمی‌تواند وارد شود.'
  });
}

/** POST /api/manager/updateTeacher  { teacherId, fullName, phone, classId, specialty, imageUrl } */
function updateTeacher(req, res) {
  const { teacherId } = req.body || {};
  const form = req.body || {};
  if (!form.fullName || !form.phone || !form.classId) {
    return res.json({ success: false, message: 'نام، شماره تماس و کلاس معلم الزامی است.' });
  }
  const teacher = db.find('Teachers', (t) => t.TeacherID === teacherId);
  if (!teacher) return res.json({ success: false, message: 'معلم یافت نشد.' });

  // باید پیش از تغییرِ ستونِ کلاسِ خودِ این معلم صدا زده شود، وگرنه تابعِ
  // هماهنگ‌ساز کلاسِ قبلیِ او را نمی‌بیند.
  syncTeacherClassAssignment(teacherId, form.classId);

  const patch = { FullName: form.fullName.trim(), Phone: form.phone.trim(), ClassID: form.classId, Specialty: form.specialty || '' };
  if (form.imageUrl) patch.ImageUrl = form.imageUrl; else if (form.removeImage === true) patch.ImageUrl = '';
  db.update('Teachers', (t) => t.TeacherID === teacherId, patch);
  db.update('Users', (u) => u.Role === 'Teacher' && u.LinkedID === teacherId, { FullName: form.fullName.trim() });
  if (form.profile && typeof form.profile === 'object') upsertStaffProfile('Teacher', teacherId, form.profile);

  logAction(req.session.userId, '', 'TEACHER_UPDATED', form.fullName);
  res.json({ success: true, message: 'اطلاعات معلم به‌روزرسانی شد.' });
}

/** POST /api/manager/toggleTeacherStatus  { teacherId } */
function toggleTeacherStatus(req, res) {
  const { teacherId } = req.body || {};
  const teacher = db.find('Teachers', (t) => t.TeacherID === teacherId);
  if (!teacher) return res.json({ success: false, message: 'معلم یافت نشد.' });

  const newStatus = teacher.Status === 'Active' ? 'Inactive' : 'Active';
  db.update('Teachers', (t) => t.TeacherID === teacherId, { Status: newStatus });
  db.update('Users', (u) => u.Role === 'Teacher' && u.LinkedID === teacherId, { Status: newStatus });

  logAction(req.session.userId, '', 'TEACHER_STATUS_TOGGLED', `${teacher.FullName} -> ${newStatus}`);
  res.json({
    success: true, status: newStatus,
    message: newStatus === 'Active' ? 'حساب معلم فعال شد.' : 'حساب معلم غیرفعال شد و دیگر نمی‌تواند وارد شود.'
  });
}

/** POST /api/manager/resetTeacherPassword  { teacherId } */
async function resetTeacherPassword(req, res) {
  const { teacherId } = req.body || {};
  const teacher = db.find('Teachers', (t) => t.TeacherID === teacherId);
  if (!teacher) return res.json({ success: false, message: 'معلم یافت نشد.' });

  const user = db.find('Users', (u) => u.Role === 'Teacher' && u.LinkedID === teacherId);
  if (!user) return res.json({ success: false, message: 'حساب کاربری معلم یافت نشد.' });

  const newSalt = generateSalt();
  const tempPassword = generateDefaultPassword(user.Username);
  const newHash = await hashPassword(tempPassword);
  db.update('Users', (u) => u.UserID === user.UserID, { PasswordHash: newHash, Salt: newSalt, MustChangePassword: true, FailedLoginCount: 0, LockedUntil: '' });
  db.remove('Sessions', (s) => s.UserID === user.UserID);
  logAction(req.session.userId, '', 'PASSWORD_RESET', teacher.FullName);
  res.json({ success: true, message: `رمز عبور «${teacher.FullName}» بازنشانی شد؛ رمز اولیه (کد ملی) را به او بدهید؛ در اولین ورود باید آن را تغییر دهد.`,
    credentials: { username: user.Username, password: tempPassword, forWhom: teacher.FullName } });
}


/** POST /api/manager/getAttendanceForDateGrouped  { dateStr } — پورتِ Dashboard.gs: حاضر/غایبِ هر کلاس در یک روز */
function getAttendanceForDateGrouped(req, res) {
  const { dateStr } = req.body || {};
  if (!dateStr) return res.json({ success: false, message: 'تاریخ نامعتبر است.', classes: [] });
  try {
    const statusByStudent = {};
    db.filter('Attendance', (a) => a.Date === dateStr).forEach((a) => { statusByStudent[a.StudentID] = a.Status; });
    const classMap = {};
    db.all('Classes').forEach((c) => { if (c.ClassID) classMap[c.ClassID] = { classId: c.ClassID, className: c.ClassName, present: [], absent: [] }; });
    db.filter('Students', (s) => s.StudentID && s.Status === 'Active').forEach((s) => {
      const c = classMap[s.ClassID]; if (!c) return;
      const st = statusByStudent[s.StudentID];
      const entry = { id: s.StudentID, fullName: s.FullName, imageUrl: s.ImageUrl || '' };
      if (st && String(st).toLowerCase().indexOf('present') === 0) c.present.push(entry);
      else if (st) c.absent.push(entry);
    });
    const out = Object.values(classMap).filter((c) => c.present.length || c.absent.length).sort((a, b) => a.className.localeCompare(b.className, 'fa'));
    res.json({ success: true, classes: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, classes: [] });
  }
}

module.exports = {
  accountState, buildPeopleCtx,
  getAttendanceForDateGrouped,
  getClassesList, addStudent, addTeacher, getStudentsList, getTeachersList,
  getManagerBootstrapData, resetStudentParentPassword, updateStudent, toggleStudentStatus,
  updateTeacher, toggleTeacherStatus, resetTeacherPassword, getDashboardStats
};
