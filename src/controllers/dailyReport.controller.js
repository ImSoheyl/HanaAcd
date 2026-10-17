/**
 * پورتِ DailyReport.gs — گزارشِ روزانه‌ی فرزند (خلق‌وخو، تغذیه، خواب، فعالیت‌ها).
 * یک ردیف در Reports به‌ازای هر (دانش‌آموز + تاریخ) — upsert: اگر همان روز
 * دوباره ثبت شود، همان ردیف به‌روزرسانی می‌شود نه ردیفِ تکراری.
 *
 * دسترسی: ثبت/ویرایش فقط معلمِ همان کلاس (اگر مدیریت فعال کرده باشد) یا
 * Manager/Founder همیشه؛ مشاهده معلمِ همان کلاس + Manager/Founder + والدِ
 * همان دانش‌آموز — همه‌چیز در authorizeWrite/authorizeRead زیر چک می‌شود.
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { teacherOwnClassId, studentClassId } = require('../utils/classHelpers');
const { isFeatureEnabled, KEYS } = require('../utils/settings');
const { isParentOfStudent, resolveParentStudentId } = require('../utils/parent');
const { dateToClientStr, formatJalaliLongDate } = require('../utils/jalali');
const { isIsoDate, clampStr } = require('../utils/inputs');
const isStaff = (req) => req.session.role === 'Manager' || req.session.role === 'Founder';
const { sendPushToUser } = require('../utils/push');
const { compose: composeSmart, polish: polishSmart } = require('../utils/smartReport');

const MOOD_LABELS = { Happy: 'شاد و سرحال 😊', Calm: 'آرام 🙂', Tired: 'خسته 😴', Upset: 'ناراحت 😕', Sick: 'بی‌حال/بیمار 🤒' };
const MEAL_LABELS = { Full: 'کامل خورد 🍽️', Partial: 'تا حدی خورد', Little: 'کم خورد', None: 'میل نکرد' };
const SLEEP_LABELS = { Good: 'خوب خوابید 😴', Partial: 'کمی خوابید', None: 'نخوابید' };

/** بررسیِ دسترسیِ نوشتن: معلمِ همان کلاس (فقط اگر فعال شده) یا Manager/Founder همیشه */
function authorizeWrite(req, studentId) {
  if (req.session.role !== 'Teacher' && !isStaff(req)) return { ok: false, message: 'شما اجازه‌ی ثبت گزارش را ندارید.' };
  if (!db.find('Students', (s) => String(s.StudentID) === String(studentId))) return { ok: false, message: 'دانش‌آموز یافت نشد.' };
  if (req.session.role === 'Teacher') {
    if (!isFeatureEnabled(KEYS.dailyReportsEnabled)) {
      return { ok: false, message: 'نگارش گزارش روزانه هنوز توسط مدیریت فعال نشده است. لطفاً با مدیر/مؤسس هماهنگ کنید.' };
    }
    const myClassId = teacherOwnClassId(req.session.linkedId);
    if (!myClassId || String(studentClassId(studentId)) !== String(myClassId)) {
      return { ok: false, message: 'شما فقط برای دانش‌آموزان کلاس خودتان می‌توانید گزارش ثبت کنید.' };
    }
  }
  return { ok: true };
}

/** بررسیِ دسترسیِ خواندن برای Teacher/Manager/Founder/Parent */
function authorizeRead(req, studentId) {
  if (req.session.role === 'Teacher') {
    const myClassId = teacherOwnClassId(req.session.linkedId);
    if (!myClassId || String(studentClassId(studentId)) !== String(myClassId)) {
      return { ok: false, message: 'شما فقط به دانش‌آموزان کلاس خودتان دسترسی دارید.' };
    }
  } else if (req.session.role === 'Parent') {
    if (!isParentOfStudent(req.session.userId, studentId)) {
      return { ok: false, message: 'شما فقط به پرونده‌ی فرزندان خودتان دسترسی دارید.' };
    }
  }
  return { ok: true };
}

function mapRow(row) {
  return {
    id: row.ReportID, studentId: row.StudentID, date: row.Date,
    mood: row.Mood || '', moodLabel: MOOD_LABELS[row.Mood] || '',
    meal: row.Meal || '', mealLabel: MEAL_LABELS[row.Meal] || '',
    sleep: row.Sleep || '', sleepLabel: SLEEP_LABELS[row.Sleep] || '',
    activities: row.Activities || '', skillsNotes: row.SkillsNotes || '', narrative: row.Narrative || '', homeTip: row.HomeTip || '', teacherId: row.TeacherID || '',
    createdAt: row.CreatedAt ? dateToClientStr(row.CreatedAt) : ''
  };
}

/** POST /api/dailyReport/getDailyReportForDate  { studentId, dateStr } */
function getDailyReportForDate(req, res) {
  const { studentId, dateStr } = req.body || {};
  if (!isIsoDate(dateStr)) return res.json({ success: false, message: 'تاریخ نامعتبر است.', report: null });
  const check = authorizeRead(req, studentId);
  if (!check.ok) return res.json({ success: false, message: check.message, report: null });

  try {
    const row = db.find('Reports', (r) => String(r.StudentID) === String(studentId) && r.Date === dateStr);
    res.json({ success: true, report: row ? mapRow(row) : null });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, report: null });
  }
}

/** POST /api/dailyReport/saveDailyReport  { studentId, dateStr, form: {mood,meal,sleep,activities,skillsNotes} } */
function saveDailyReport(req, res) {
  const { studentId, dateStr, form = {} } = req.body || {};
  const check = authorizeWrite(req, studentId);
  if (!check.ok) return res.json({ success: false, message: check.message });
  if (!isIsoDate(dateStr)) return res.json({ success: false, message: 'تاریخ گزارش نامعتبر است.' });

  const mood = MOOD_LABELS[form.mood] ? form.mood : '';
  const meal = MEAL_LABELS[form.meal] ? form.meal : '';
  const sleep = SLEEP_LABELS[form.sleep] ? form.sleep : '';
  const activities = clampStr(form.activities, 2000);
  const skillsNotes = clampStr(form.skillsNotes, 2000);
  const narrative = clampStr(form.narrative, 1200), homeTip = clampStr(form.homeTip, 300);
  if (!mood && !meal && !sleep && !activities && !skillsNotes && !narrative) {
    return res.json({ success: false, message: 'حداقل یکی از فیلدهای گزارش را پر کنید.' });
  }

  try {
    const authorId = req.session.linkedId || `USER:${req.session.userId}`;
    const existing = db.find('Reports', (r) => String(r.StudentID) === String(studentId) && r.Date === dateStr);
    if (existing) {
      db.update('Reports', (r) => r.ReportID === existing.ReportID, { Mood: mood, Meal: meal, Sleep: sleep, Activities: activities, SkillsNotes: skillsNotes, Narrative: narrative, HomeTip: homeTip, TeacherID: authorId });
    } else {
      db.insert('Reports', {
        ReportID: newId('RP-'), StudentID: studentId, Date: dateStr, Mood: mood, Meal: meal, Sleep: sleep,
        Activities: activities, SkillsNotes: skillsNotes, Narrative: narrative, HomeTip: homeTip, TeacherID: authorId, CreatedAt: new Date().toISOString()
      });
    }
    logAction(req.session.userId, '', 'DAILY_REPORT_SAVED', dateStr);

    // اعلانِ لحظه‌ای به ولیِ دانش‌آموز — بدونِ منتظر ماندنِ پاسخ (fire-and-forget)
    try {
      const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
      if (student && student.ParentUserID) {
        sendPushToUser(student.ParentUserID, {
          title: 'گزارشِ روزانه ثبت شد 📋',
          body: `گزارشِ امروزِ ${student.FullName || 'فرزندتان'} (${formatJalaliLongDate(new Date(dateStr))}) آماده‌ی مشاهده است.`,
          tag: 'hana-daily-report',
          url: '/panel.html#/dailyreport'
        }).catch(() => {});
      }
    } catch (e) { /* شکستِ اعلان نباید ثبتِ گزارش را متوقف کند */ }

    res.json({ success: true, message: 'گزارش روزانه با موفقیت ثبت شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/**
 * POST /api/dailyReport/toggleReportPublicVisible  { reportId } — فقط Manager/Founder.
 * سوییچِ «نمایش در سایتِ عمومی»؛ فقط گزارش‌های روشن (و به‌صورتِ ناشناس) وارد چرخه‌ی
 * رندومِ نمونه‌ی گزارشِ روزانه در صفحه‌ی اول می‌شوند.
 */
function toggleReportPublicVisible(req, res) {
  if (req.session.role !== 'Manager' && req.session.role !== 'Founder') {
    return res.json({ success: false, message: 'این عملیات فقط برای مدیر/مؤسس مجاز است.' });
  }
  const { reportId } = req.body || {};
  try {
    const rep = db.find('Reports', (r) => r.ReportID === reportId);
    if (!rep) return res.json({ success: false, message: 'گزارش موردنظر یافت نشد.' });
    const next = !rep.PublicVisible;
    db.update('Reports', (r) => r.ReportID === reportId, { PublicVisible: next });
    logAction(req.session.userId, '', 'REPORT_PUBLIC_VISIBLE_TOGGLED', `${reportId}:${next}`);
    res.json({ success: true, publicVisible: next });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/dailyReport/getMyClassDailyReportStatus  { dateStr } — Teacher: کدام بچه‌های کلاسم امروز گزارش دارند */
function getMyClassDailyReportStatus(req, res) {
  if (req.session.role !== 'Teacher') return res.json({ success: false, message: 'این بخش فقط برای معلم است.', records: {} });
  const { dateStr } = req.body || {};
  try {
    const myClassId = teacherOwnClassId(req.session.linkedId);
    const myStudentIds = new Set(myClassId ? db.filter('Students', (s) => s.ClassID === myClassId).map((s) => s.StudentID) : []);
    const out = {};
    db.filter('Reports', (r) => r.Date === dateStr && myStudentIds.has(r.StudentID)).forEach((r) => { out[r.StudentID] = true; });
    res.json({ success: true, records: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, records: {} });
  }
}

/** POST /api/dailyReport/getAllStudentsDailyReportStatus  { dateStr } — Manager/Founder: وضعیتِ همه‌ی دانش‌آموزان */
function getAllStudentsDailyReportStatus(req, res) {
  // قبلاً هر نقشی (از جمله والد) می‌توانست بپرسد «امروز برای کدام دانش‌آموزان گزارش ثبت شده»
  if (!isStaff(req)) return res.json({ success: false, message: 'این بخش فقط برای مدیر/مؤسس است.', records: {} });
  const { dateStr } = req.body || {};
  try {
    const out = {};
    db.filter('Reports', (r) => r.Date === dateStr).forEach((r) => { out[r.StudentID] = true; });
    res.json({ success: true, records: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, records: {} });
  }
}

/** POST /api/dailyReport/getDailyReportsForChild  { studentId?, limit? } — Parent */
function getDailyReportsForChild(req, res) {
  if (req.session.role !== 'Parent') return res.json({ success: false, message: 'این بخش فقط برای ولی است.', reports: [] });
  const { studentId: requested } = req.body || {};
  const limit = Math.min(Math.max(parseInt((req.body || {}).limit, 10) || 30, 1), 200);
  try {
    const studentId = resolveParentStudentId(req.session, requested);
    if (!studentId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.', reports: [] });

    const out = db.filter('Reports', (r) => String(r.StudentID) === String(studentId)).map(mapRow);
    out.sort((a, b) => (a.date < b.date ? 1 : -1));
    res.json({ success: true, reports: out.slice(0, limit), moodLabels: MOOD_LABELS, mealLabels: MEAL_LABELS, sleepLabels: SLEEP_LABELS });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, reports: [] });
  }
}

/**
 * POST /api/dailyReport/saveDailyReportsBulk  { dateStr, entries: [{studentId, form}] }
 * ثبتِ گروهیِ گزارشِ روزانه برای چند دانش‌آموز در یک درخواست (برای معلم: کل یا بخشی از کلاس).
 * هر ردیف مستقل بررسی و ذخیره می‌شود؛ یک ردیفِ نامعتبر باقیِ ردیف‌ها را متوقف نمی‌کند.
 */
function saveDailyReportsBulk(req, res) {
  const { dateStr, entries } = req.body || {};
  if (!isIsoDate(dateStr)) return res.json({ success: false, message: 'تاریخ گزارش نامعتبر است.' });
  const list = Array.isArray(entries) ? entries.slice(0, 200) : [];
  if (!list.length) return res.json({ success: false, message: 'هیچ گزارشی برای ثبت انتخاب نشده است.' });

  const authorId = req.session.linkedId || `USER:${req.session.userId}`;
  let saved = 0; const errors = [];
  list.forEach((it) => {
    const studentId = it && it.studentId; const form = (it && it.form) || {};
    const check = authorizeWrite(req, studentId);
    if (!check.ok) { errors.push({ studentId, message: check.message }); return; }
    const mood = MOOD_LABELS[form.mood] ? form.mood : '';
    const meal = MEAL_LABELS[form.meal] ? form.meal : '';
    const sleep = SLEEP_LABELS[form.sleep] ? form.sleep : '';
    const activities = clampStr(form.activities, 2000);
    const skillsNotes = clampStr(form.skillsNotes, 2000);
    const narrative = clampStr(form.narrative, 1200), homeTip = clampStr(form.homeTip, 300);
    if (!mood && !meal && !sleep && !activities && !skillsNotes && !narrative) { errors.push({ studentId, message: 'گزارش خالی است.' }); return; }
    try {
      const existing = db.find('Reports', (r) => String(r.StudentID) === String(studentId) && r.Date === dateStr);
      if (existing) {
        db.update('Reports', (r) => r.ReportID === existing.ReportID, { Mood: mood, Meal: meal, Sleep: sleep, Activities: activities, SkillsNotes: skillsNotes, Narrative: narrative, HomeTip: homeTip, TeacherID: authorId });
      } else {
        db.insert('Reports', {
          ReportID: newId('RP-'), StudentID: studentId, Date: dateStr, Mood: mood, Meal: meal, Sleep: sleep,
          Activities: activities, SkillsNotes: skillsNotes, Narrative: narrative, HomeTip: homeTip, TeacherID: authorId, CreatedAt: new Date().toISOString()
        });
      }
      saved += 1;
      try {
        const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
        if (student && student.ParentUserID) {
          sendPushToUser(student.ParentUserID, {
            title: 'گزارشِ روزانه ثبت شد 📋',
            body: `گزارشِ امروزِ ${student.FullName || 'فرزندتان'} (${formatJalaliLongDate(new Date(dateStr))}) آماده‌ی مشاهده است.`,
            tag: 'hana-daily-report', url: '/panel.html#/dailyreport'
          }).catch(() => {});
        }
      } catch (e) { /* اعلان اختیاری است */ }
    } catch (err) { errors.push({ studentId, message: err.message }); }
  });
  if (saved) logAction(req.session.userId, '', 'DAILY_REPORT_BULK_SAVED', `${dateStr} × ${saved}`);
  res.json({
    success: saved > 0, saved, errors,
    message: saved === list.length ? `${saved} گزارش با موفقیت ثبت شد.` : saved > 0 ? `${saved} گزارش ثبت شد؛ ${errors.length} مورد ثبت نشد.` : 'هیچ گزارشی ثبت نشد.'
  });
}

/** POST /api/dailyReport/getMyClassDailyReportsForDate  { dateStr } — Teacher: متنِ کاملِ گزارش‌های امروزِ کلاسِ من (برایِ فرمِ گروهی) */
function getMyClassDailyReportsForDate(req, res) {
  if (req.session.role !== 'Teacher') return res.json({ success: false, message: 'این بخش فقط برای معلم است.', reports: {} });
  const { dateStr } = req.body || {};
  try {
    const myClassId = teacherOwnClassId(req.session.linkedId);
    const myStudentIds = new Set(myClassId ? db.filter('Students', (s) => s.ClassID === myClassId).map((s) => s.StudentID) : []);
    const out = {};
    db.filter('Reports', (r) => r.Date === dateStr && myStudentIds.has(r.StudentID)).forEach((r) => { out[r.StudentID] = mapRow(r); });
    res.json({ success: true, reports: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, reports: {} });
  }
}

/**
 * POST /api/dailyReport/composeSmartReports  { dateStr, variant?, entries:[{ studentId, mood, meal, sleep, activities, skillsNotes }] }
 * متنِ گرمِ گزارش + «پیشنهادِ امشب در خانه» برای هر کودک (قالبیِ متنوع؛ اگر ANTHROPIC_API_KEY باشد روان‌تر می‌شود).
 */
async function composeSmartReports(req, res) {
  const { dateStr, entries, variant } = req.body || {};
  if (!Array.isArray(entries) || !entries.length || entries.length > 80) return res.json({ success: false, message: 'فهرستِ دانش‌آموزان نامعتبر است.' });
  try {
    const { MONTESSORI_SKILL_CATALOG } = require('./growth.controller');
    const areaOf = {}; MONTESSORI_SKILL_CATALOG.forEach((g) => g.skills.forEach((k) => { areaOf[k.key] = g.area; }));
    const jobs = [];
    const skipped = [];
    entries.forEach((e) => {
      // ساختنِ متن چیزی ذخیره نمی‌کند؛ پس فقط دسترسیِ «خواندنِ» همان کودک لازم است (نه فعال‌بودنِ ثبت)
      if (req.session.role !== 'Teacher' && !isStaff(req)) { skipped.push('شما اجازه‌ی استفاده از نویسنده‌ی هوشمند را ندارید.'); return; }
      const ar = authorizeRead(req, e.studentId);
      if (ar && ar.ok === false) { skipped.push(ar.message); return; }
      const st = db.find('Students', (x) => String(x.StudentID) === String(e.studentId)); if (!st) { skipped.push('دانش‌آموز یافت نشد.'); return; }
      const rows = db.filter('SkillPortfolio', (p) => String(p.StudentID) === String(st.StudentID));
      let practicing = rows.filter((p) => p.Status === 'Practicing' && areaOf[p.SkillKey]).map((p) => ({ key: p.SkillKey, area: areaOf[p.SkillKey] }));
      if (!practicing.length) { // نقشه‌ی پیش‌نیاز: مهارتِ «آماده‌ی ارائه» به‌جای پیشنهادِ عمومی
        try { const m = {}; rows.forEach((p) => { m[p.SkillKey] = { status: p.Status, updatedAt: p.UpdatedAt }; });
          practicing = require('../utils/skillMap').evaluate(m).next.filter((x) => x.kind === 'Ready' && areaOf[x.key]).map((x) => ({ key: x.key, area: areaOf[x.key] })); } catch (e) { /* بی‌صدا به رفتار قبلی برمی‌گردد */ }
      }
      const ratio = {}; MONTESSORI_SKILL_CATALOG.forEach((g) => { const m = rows.filter((p) => p.Status === 'Mastered' && areaOf[p.SkillKey] === g.area).length; ratio[g.area] = m / g.skills.length; });
      const area = Object.keys(ratio).sort((a, b) => ratio[a] - ratio[b])[0];
      const r = composeSmart({ firstName: String(st.FullName || '').split(' ')[0], mood: e.mood, meal: e.meal, sleep: e.sleep, activities: e.activities, skillsNotes: e.skillsNotes,
        practicing, area, variant: Number(variant) || 0, seedKey: `${st.StudentID}:${dateStr || ''}` });
      jobs.push({ studentId: st.StudentID, firstName: String(st.FullName || '').split(' ')[0], text: r.text, tip: r.tip });
    });
    if (!jobs.length) return res.json({ success: false, message: skipped[0] || 'متنی ساخته نشد.' });
    const polished = await Promise.all(jobs.slice(0, 12).map((j) => polishSmart(j.text, j.tip, j.firstName)));
    const results = jobs.map((j, i) => ({ studentId: j.studentId, text: polished[i] || j.text, tip: j.tip, source: polished[i] ? 'ai' : 'smart' }));
    res.json({ success: true, results, ai: results.filter((r) => r.source === 'ai').length });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

module.exports = {
  composeSmartReports,
  getDailyReportForDate, saveDailyReport, saveDailyReportsBulk, getMyClassDailyReportStatus, getMyClassDailyReportsForDate,
  getAllStudentsDailyReportStatus, getDailyReportsForChild, toggleReportPublicVisible
};
