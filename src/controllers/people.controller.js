/**
 * پروفایلِ تکمیلیِ دانش‌آموز (پدر/مادر، تحصیلات و شغل، نشانی‌ها، تلفنِ شاد، تماسِ اضطراری، …)
 * و پروفایلِ معلم/مدیر (مشخصاتِ تکمیلی + حقوقِ توافقی). فقط Manager و Founder.
 */
const db = require('../db');
const { logAction } = require('../utils/log');
const { isValidNationalId } = require('../utils/validation');
const { parseAnyDate, jstr, jshow, ageText } = require('../utils/jalali');

// کلیدِ فرم (camelCase) → ستونِ دیتابیس ؛ نوع: s = متن کوتاه، l = متن بلند، p = تلفن، n = کدملی، i = عدد
const STUDENT_FIELDS = {
  fatherNationalId: ['FatherNationalID', 'n'], fatherJob: ['FatherJob', 's'], fatherEducation: ['FatherEducation', 's'], fatherMobile: ['FatherMobile', 'p'],
  fatherWorkPhone: ['FatherWorkPhone', 'p'], fatherWorkAddress: ['FatherWorkAddress', 'l'],
  motherNationalId: ['MotherNationalID', 'n'], motherJob: ['MotherJob', 's'], motherEducation: ['MotherEducation', 's'], motherMobile: ['MotherMobile', 'p'],
  motherWorkPhone: ['MotherWorkPhone', 'p'], motherWorkAddress: ['MotherWorkAddress', 'l'],
  shadPhone: ['ShadPhone', 'p'], shadOwner: ['ShadOwner', 's'], province: ['Province', 's'], city: ['City', 's'], neighborhood: ['Neighborhood', 's'],
  homeAddress: ['HomeAddress', 'l'], homeLandmark: ['HomeLandmark', 's'],
  emergencyName: ['EmergencyName', 's'], emergencyRelation: ['EmergencyRelation', 's'], emergencyPhone: ['EmergencyPhone', 'p'],
  authorizedPickup: ['AuthorizedPickup', 'l'], livesWith: ['LivesWith', 's'], siblingsCount: ['SiblingsCount', 'i'], birthOrder: ['BirthOrder', 'i'],
  previousSchool: ['PreviousSchool', 's'], bloodType: ['BloodType', 's'], medicalNotes: ['MedicalNotes', 'l'], extraNotes: ['ExtraNotes', 'l']
};
const STAFF_FIELDS = {
  monthlySalary: ['MonthlySalary', 'i'], payDay: ['PayDay', 'i'], contractType: ['ContractType', 's'], startDate: ['StartDate', 'd'], education: ['Education', 's'],
  fieldOfStudy: ['FieldOfStudy', 's'], mobile2: ['Mobile2', 'p'], address: ['Address', 'l'], bankName: ['BankName', 's'], sheba: ['Sheba', 's'],
  cardNumber: ['CardNumber', 's'], note: ['Note', 'l']
};

const digits = (v) => require('../utils/jalali').normalizeDigits(v);
function clean(type, val) {
  if (val === undefined || val === null) return '';
  const v = String(val).trim();
  if (!v) return '';
  if (type === 'p') return digits(v).replace(/[^\d+]/g, '').slice(0, 15);
  if (type === 'n') return digits(v).replace(/\D/g, '').slice(0, 10);
  if (type === 'i') { const n = Math.round(Number(digits(v))); return Number.isFinite(n) && n >= 0 ? n : ''; }
  if (type === 'd') { const d = parseAnyDate(v); return d ? d.toISOString() : ''; }
  return v.slice(0, type === 'l' ? 600 : 160);
}

/** نگاشتِ فرم → ردیف؛ فقط کلیدهای ارسال‌شده تغییر می‌کنند (نبودِ کلید = حفظِ مقدارِ قبلی) */
function buildPatch(fields, input) {
  const patch = {}; const errors = [];
  Object.keys(fields).forEach((k) => {
    if (input[k] === undefined) return;
    const [col, type] = fields[k];
    const val = clean(type, input[k]);
    if (type === 'n' && val && !isValidNationalId(val)) errors.push(`کد ملی «${k === 'fatherNationalId' ? 'پدر' : 'مادر'}» معتبر نیست.`);
    if (type === 'p' && val && val.length < 8) errors.push('شماره‌ی تلفنِ واردشده کوتاه است.');
    patch[col] = val;
  });
  return { patch, errors };
}

function upsertStudentProfile(studentId, input, by) {
  const { patch, errors } = buildPatch(STUDENT_FIELDS, input || {});
  if (errors.length) return { ok: false, message: errors[0] };
  patch.UpdatedAt = new Date().toISOString(); patch.UpdatedBy = by || '';
  const exists = db.find('StudentProfiles', (p) => p.StudentID === studentId);
  if (exists) db.update('StudentProfiles', (p) => p.StudentID === studentId, patch);
  else {
    const row = { StudentID: studentId };
    Object.keys(STUDENT_FIELDS).forEach((k) => { row[STUDENT_FIELDS[k][0]] = ''; });
    db.insert('StudentProfiles', Object.assign(row, patch));
  }
  return { ok: true };
}

function mapStudentProfile(row) {
  const out = {};
  Object.keys(STUDENT_FIELDS).forEach((k) => { out[k] = row ? (row[STUDENT_FIELDS[k][0]] === undefined ? '' : row[STUDENT_FIELDS[k][0]]) : ''; });
  return out;
}

/** POST /api/people/getStudentProfile  { studentId } → پروفایلِ تکمیلی + خلاصه‌ی سجلی */
function getStudentProfile(req, res) {
  const { studentId } = req.body || {};
  const s = db.find('Students', (x) => x.StudentID === studentId);
  if (!s) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
  const row = db.find('StudentProfiles', (p) => p.StudentID === studentId);
  res.json({
    success: true, studentId, profile: mapStudentProfile(row), updatedAtJ: row ? jstr(row.UpdatedAt) : '', updatedBy: row ? row.UpdatedBy : '',
    student: { birthDateJ: jstr(s.BirthDate), age: ageText(s.BirthDate), enrollDateJ: jstr(s.EnrollDate) }
  });
}

/** POST /api/people/saveStudentProfile  { studentId, profile:{...} } */
function saveStudentProfile(req, res) {
  const { studentId, profile } = req.body || {};
  const s = db.find('Students', (x) => x.StudentID === studentId);
  if (!s) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
  const r = upsertStudentProfile(studentId, profile, req.session.fullName);
  if (!r.ok) return res.json({ success: false, message: r.message });
  logAction(req.session.userId, '', 'STUDENT_PROFILE_SAVED', s.FullName);
  res.json({ success: true, message: 'اطلاعات تکمیلی ذخیره شد.' });
}

/* -------------------- معلم / مدیر -------------------- */
const staffKey = (type, id) => `${type}:${id}`;
function findStaff(type, id) {
  if (type === 'Manager') return db.find('Users', (u) => u.UserID === id && u.Role === 'Manager');
  return db.find('Teachers', (t) => t.TeacherID === id);
}
function mapStaffProfile(row) {
  const out = {};
  Object.keys(STAFF_FIELDS).forEach((k) => {
    const v = row ? row[STAFF_FIELDS[k][0]] : '';
    out[k] = STAFF_FIELDS[k][1] === 'd' ? (v ? jstr(v) : '') : (v === undefined ? '' : v);
  });
  return out;
}

/** POST /api/people/getStaffProfile  { payeeType:'Teacher'|'Manager', payeeId } */
function getStaffProfile(req, res) {
  const { payeeType, payeeId } = req.body || {};
  const type = payeeType === 'Manager' ? 'Manager' : 'Teacher';
  if (!findStaff(type, payeeId)) return res.json({ success: false, message: 'فرد یافت نشد.' });
  const row = db.find('StaffProfiles', (p) => p.ProfileID === staffKey(type, payeeId));
  res.json({ success: true, payeeType: type, payeeId, profile: mapStaffProfile(row), updatedAtJ: row ? jstr(row.UpdatedAt) : '' });
}

/** ثبت/به‌روزرسانیِ پروفایلِ معلم/مدیر (برای استفاده‌ی مستقیمِ کنترلرهای دیگر). خروجی {ok,message?} */
function upsertStaffProfile(type, payeeId, input) {
  const { patch, errors } = buildPatch(STAFF_FIELDS, input || {});
  if (errors.length) return { ok: false, message: errors[0] };
  if (patch.PayDay !== undefined && patch.PayDay !== '' && (patch.PayDay < 1 || patch.PayDay > 31)) return { ok: false, message: 'روزِ پرداختِ حقوق باید بین ۱ تا ۳۱ باشد.' };
  patch.UpdatedAt = new Date().toISOString();
  const key = staffKey(type, payeeId);
  if (db.find('StaffProfiles', (p) => p.ProfileID === key)) db.update('StaffProfiles', (p) => p.ProfileID === key, patch);
  else {
    const row = { ProfileID: key, PayeeType: type, PayeeID: payeeId };
    Object.keys(STAFF_FIELDS).forEach((k) => { row[STAFF_FIELDS[k][0]] = ''; });
    db.insert('StaffProfiles', Object.assign(row, patch));
  }
  return { ok: true };
}

/** POST /api/people/saveStaffProfile  { payeeType, payeeId, profile:{monthlySalary, payDay, …} } */
function saveStaffProfile(req, res) {
  const { payeeType, payeeId, profile } = req.body || {};
  const type = payeeType === 'Manager' ? 'Manager' : 'Teacher';
  const who = findStaff(type, payeeId);
  if (!who) return res.json({ success: false, message: 'فرد یافت نشد.' });
  const r = upsertStaffProfile(type, payeeId, profile);
  if (!r.ok) return res.json({ success: false, message: r.message });
  logAction(req.session.userId, '', 'STAFF_PROFILE_SAVED', who.FullName);
  res.json({ success: true, message: 'اطلاعات تکمیلی ذخیره شد.' });
}

/** POST /api/people/getStaffProfilesSummary — نقشه‌ی «حقوقِ توافقی» برای فرم‌ها */
function getStaffSalaryMap(req, res) {
  const out = {};
  db.all('StaffProfiles').forEach((p) => { out[p.ProfileID] = Number(p.MonthlySalary) || 0; });
  res.json({ success: true, map: out });
}

/* ==================== افزوده‌های رابطِ جدیدِ «دانش‌آموزان و کادر» ==================== */
const { dateToClientStr, formatJalaliLongDate } = require('../utils/jalali');
const { computeStudentBalance } = require('../utils/finance');

/**
 * POST /api/people/getStudentOverview  { studentId }
 * خلاصه‌ی یک‌جای پرونده برای مدیر/مؤسس: حضورِ ۳۰ روز، گزارش‌های روزانه، بازخوردِ خانه، رشد،
 * قرارداد/رضایت‌نامه‌ها، فرزندانِ دیگرِ همین ولی، خلاصه‌ی مالی و وضعیتِ حسابِ ولی.
 */
function getStudentOverview(req, res) {
  const { studentId } = req.body || {};
  const s = db.find('Students', (x) => x.StudentID === studentId);
  if (!s) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
  try {
    const same = (r) => String(r.StudentID) === String(studentId);
    const since = Date.now() - 30 * 86400000;
    const attRows = db.filter('Attendance', (a) => same(a) && new Date(a.Date).getTime() >= since);
    const attendance = { present: 0, absent: 0, excused: 0, total: attRows.length };
    attRows.forEach((a) => {
      if (a.Status === 'Present') attendance.present += 1;
      else if (a.Status === 'Absent') attendance.absent += 1;
      else if (a.Status === 'Excused') attendance.excused += 1;
    });
    attendance.rate = attendance.total ? Math.round((attendance.present / attendance.total) * 100) : null;
    attendance.days = attRows.map((a) => ({ date: dateToClientStr(a.Date), status: a.Status })).sort((a, b) => new Date(a.date) - new Date(b.date));

    const MOOD_FA = { Happy: 'شاد و سرحال', Calm: 'آرام', Tired: 'خسته', Upset: 'ناراحت', Sick: 'بی‌حال/بیمار', Cranky: 'بی‌قرار/کج‌خلق', Crying: 'گریان' };
    const MEAL_FA = { Full: 'کامل خورد', Partial: 'تا حدی خورد', Little: 'کم خورد', None: 'میل نکرد' };
    const TRAIT_FA = {
      Energetic: 'پرانرژی', Quiet: 'ساکت‌تر از همیشه', Talkative: 'پرحرف', Affectionate: 'مهربان‌تر از همیشه',
      Clingy: 'به مادر/پدر چسبیده', BigAppetite: 'خیلی گرسنه بود', LowAppetite: 'کم‌اشتها بود',
      SleptWell: 'راحت خوابید', SleepTrouble: 'مشکلِ خواب داشت'
    };
    const reports = db.filter('Reports', same).sort((a, b) => new Date(b.Date) - new Date(a.Date)).slice(0, 6).map((r) => ({
      date: dateToClientStr(r.Date), dateJ: r.Date ? jstr(r.Date) : '', mood: MOOD_FA[r.Mood] || r.Mood || '', meal: MEAL_FA[r.Meal] || r.Meal || '',
      activities: r.Activities || '', skillsNotes: r.SkillsNotes || ''
    }));
    const feedback = db.filter('HomeFeedback', same).sort((a, b) => new Date(b.Date) - new Date(a.Date)).slice(0, 5).map((f) => ({
      dateJ: f.Date ? jstr(f.Date) : '', mood: MOOD_FA[f.Mood] || f.Mood || '', traits: String(f.Traits || '').split(',').map((t) => t.trim()).filter(Boolean).map((t) => TRAIT_FA[t] || t), note: f.Note || ''
    }));
    const growth = db.filter('GrowthLogs', same).sort((a, b) => new Date(b.Date) - new Date(a.Date)).slice(0, 6).map((g) => ({
      dateJ: g.Date ? jstr(g.Date) : '', area: g.Area || '', note: g.Note || '', minutes: Number(g.DurationMinutes) || 0, isTalentNote: !!g.IsTalentNote
    }));
    const skills = { total: 0, mastered: 0 };
    db.filter('SkillPortfolio', same).forEach((r) => { skills.total += 1; if (r.Status === 'Mastered') skills.mastered += 1; });
    const growthReports = db.filter('GrowthReports', same).sort((a, b) => new Date(b.CreatedAt) - new Date(a.CreatedAt)).slice(0, 4).map((g) => ({
      period: g.PeriodLabel || '', status: g.Status || '', createdAtJ: g.CreatedAt ? jstr(g.CreatedAt) : ''
    }));
    const contracts = db.filter('ContractSignatures', same).map((c) => ({ type: c.ContractType, signedBy: c.SignedByName || '', signedAtJ: c.SignedAt ? jstr(c.SignedAt) : '' }));
    const consentForms = new Map(db.all('ConsentForms').map((f) => [f.ID, f]));
    const consents = db.filter('ConsentSignatures', (c) => String(c.StudentId) === String(studentId)).map((c) => ({
      title: (consentForms.get(c.ConsentFormId) || {}).Title || 'فرم رضایت', decision: c.Decision || '', signedAtJ: c.SignedAt ? jstr(c.SignedAt) : '', note: c.ParentNote || ''
    }));
    const siblings = s.ParentUserID ? db.filter('Students', (x) => x.ParentUserID === s.ParentUserID && x.StudentID !== studentId)
      .map((x) => ({ id: x.StudentID, fullName: x.FullName, status: x.Status, imageUrl: x.ImageUrl || '' })) : [];
    const fin = computeStudentBalance(studentId);
    const cls = db.find('Classes', (c) => c.ClassID === s.ClassID);
    const teacher = cls ? db.find('Teachers', (t) => t.TeacherID === cls.TeacherID) : null;
    const parent = s.ParentUserID ? db.find('Users', (u) => u.UserID === s.ParentUserID) : null;
    const { accountState } = require('./manager.controller');
    res.json({
      success: true, attendance, reports, feedback, growth, skills, growthReports, contracts, consents, siblings,
      finance: { totalCharged: fin.totalCharged, totalPaid: fin.totalPaid, balance: fin.balance, status: fin.status },
      classInfo: { name: cls ? cls.ClassName : '—', teacherName: teacher ? teacher.FullName : '', teacherPhone: teacher ? teacher.Phone : '' },
      account: accountState(parent)
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/people/bulkMoveStudents  { studentIds:[], classId } — انتقالِ گروهیِ دانش‌آموزان به یک کلاس */
function bulkMoveStudents(req, res) {
  const { studentIds, classId } = req.body || {};
  const ids = Array.isArray(studentIds) ? studentIds.slice(0, 500) : [];
  if (!ids.length) return res.json({ success: false, message: 'هیچ دانش‌آموزی انتخاب نشده است.' });
  const cls = db.find('Classes', (c) => c.ClassID === classId);
  if (!cls) return res.json({ success: false, message: 'کلاسِ مقصد یافت نشد.' });
  let moved = 0;
  ids.forEach((id) => {
    const st = db.find('Students', (x) => x.StudentID === id);
    if (st && st.ClassID !== classId) { db.update('Students', (x) => x.StudentID === id, { ClassID: classId }); moved += 1; }
  });
  const active = db.filter('Students', (x) => x.ClassID === classId && x.Status === 'Active').length;
  logAction(req.session.userId, '', 'STUDENTS_BULK_MOVED', `${moved} نفر → ${cls.ClassName}`);
  const cap = Number(cls.Capacity) || 0;
  res.json({
    success: true, moved,
    message: `${moved} دانش‌آموز به «${cls.ClassName}» منتقل شد.` + (cap && active > cap ? ` توجه: ظرفیت (${cap}) پر و ${active} نفر فعال شده است.` : '')
  });
}

/**
 * POST /api/people/bulkSetStatus  { kind:'students'|'teachers', ids:[], status:'Active'|'Inactive' }
 * دانش‌آموز: حسابِ ولی فقط وقتی غیرفعال می‌شود که هیچ فرزندِ فعالِ دیگری نداشته باشد (برخلافِ تغییرِ تکی که همیشه ولی را هم می‌بندد).
 */
function bulkSetStatus(req, res) {
  const { kind, ids, status } = req.body || {};
  if (!['Active', 'Inactive'].includes(status)) return res.json({ success: false, message: 'وضعیتِ نامعتبر.' });
  const list = Array.isArray(ids) ? ids.slice(0, 500) : [];
  if (!list.length) return res.json({ success: false, message: 'موردی انتخاب نشده است.' });
  let changed = 0;
  if (kind === 'students') {
    const parents = new Set();
    list.forEach((id) => {
      const st = db.find('Students', (x) => x.StudentID === id);
      if (!st) return;
      if (st.Status !== status) { db.update('Students', (x) => x.StudentID === id, { Status: status }); changed += 1; }
      if (st.ParentUserID) parents.add(st.ParentUserID);
    });
    parents.forEach((pid) => {
      const anyActive = db.filter('Students', (x) => x.ParentUserID === pid && x.Status === 'Active').length > 0;
      db.update('Users', (u) => u.UserID === pid, { Status: anyActive ? 'Active' : 'Inactive' });
    });
  } else if (kind === 'teachers') {
    list.forEach((id) => {
      const t = db.find('Teachers', (x) => x.TeacherID === id);
      if (!t) return;
      if (t.Status !== status) { db.update('Teachers', (x) => x.TeacherID === id, { Status: status }); changed += 1; }
      db.update('Users', (u) => u.Role === 'Teacher' && u.LinkedID === id, { Status: status });
    });
  } else return res.json({ success: false, message: 'نوعِ نامعتبر.' });
  logAction(req.session.userId, '', 'PEOPLE_BULK_STATUS', `${kind} × ${changed} → ${status}`);
  res.json({ success: true, changed, message: `${changed} مورد ${status === 'Active' ? 'فعال' : 'غیرفعال'} شد.` });
}

/** POST /api/people/getPersonActivity  { name } — آخرین رخدادهای ثبت‌شده در Logs که به این نام اشاره دارند */
function getPersonActivity(req, res) {
  const name = String((req.body || {}).name || '').trim();
  if (!name) return res.json({ success: true, items: [] });
  const { ACTION_LABELS } = require('../utils/logMeta');
  const items = db.all('Logs').filter((l) => String(l.Details || '').includes(name)).slice(-40).reverse().slice(0, 20).map((l) => ({
    action: ACTION_LABELS[l.Action] || l.Action, when: l.Timestamp ? jstr(l.Timestamp) : '', details: l.Details || ''
  }));
  res.json({ success: true, items });
}

module.exports = { getStudentOverview, bulkMoveStudents, bulkSetStatus, getPersonActivity, getStudentProfile, saveStudentProfile, upsertStudentProfile, getStaffProfile, saveStaffProfile, upsertStaffProfile, getStaffSalaryMap, mapStudentProfile, jshow };
