/**
 * پورتِ DailyReport.gs — گزارشِ روزانه‌ی فرزند (خلق‌وخو، تغذیه، فعالیت‌ها، یادداشتِ مهارتی).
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
const { teacherOwnClassId, studentClassId, isTeacherLike, teacherScopeStudents } = require('../utils/classHelpers');
const { isFeatureEnabled, KEYS } = require('../utils/settings');
const { isParentOfStudent, resolveParentStudentId } = require('../utils/parent');
const { dateToClientStr, formatJalaliLongDate } = require('../utils/jalali');
const { isIsoDate, clampStr } = require('../utils/inputs');
const isStaff = (req) => req.session.role === 'Manager' || req.session.role === 'Founder';
const { sendPushToUser } = require('../utils/push');
const { compose: composeSmart, polish: polishSmart } = require('../utils/smartReport');

const MOOD_LABELS = { Happy: 'شاد و سرحال 😊', Calm: 'آرام 🙂', Tired: 'خسته 😴', Upset: 'ناراحت 😕', Sick: 'بی‌حال/بیمار 🤒' };
const MEAL_LABELS = { Full: 'کامل خورد 🍽️', Partial: 'تا حدی خورد', Little: 'کم خورد', None: 'میل نکرد' };
// خواب: در مجموعه خواب نداریم؛ فیلدِ Sleep دیگر نوشته/نمایش داده نمی‌شود (مقدارهای قدیمی در دیتابیس دست‌نخورده می‌مانند).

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

/** POST /api/dailyReport/saveDailyReport  { studentId, dateStr, form: {mood,meal,activities,skillsNotes} } */
function saveDailyReport(req, res) {
  const { studentId, dateStr, form = {} } = req.body || {};
  const check = authorizeWrite(req, studentId);
  if (!check.ok) return res.json({ success: false, message: check.message });
  if (!isIsoDate(dateStr)) return res.json({ success: false, message: 'تاریخ گزارش نامعتبر است.' });

  const mood = MOOD_LABELS[form.mood] ? form.mood : '';
  const meal = MEAL_LABELS[form.meal] ? form.meal : '';
  const activities = clampStr(form.activities, 2000);
  const skillsNotes = clampStr(form.skillsNotes, 2000);
  const narrative = clampStr(form.narrative, 1200), homeTip = clampStr(form.homeTip, 300);
  if (!mood && !meal && !activities && !skillsNotes && !narrative) {
    return res.json({ success: false, message: 'حداقل یکی از فیلدهای گزارش را پر کنید.' });
  }

  try {
    const authorId = req.session.linkedId || `USER:${req.session.userId}`;
    const existing = db.find('Reports', (r) => String(r.StudentID) === String(studentId) && r.Date === dateStr);
    if (existing) {
      db.update('Reports', (r) => r.ReportID === existing.ReportID, { Mood: mood, Meal: meal, Activities: activities, SkillsNotes: skillsNotes, Narrative: narrative, HomeTip: homeTip, TeacherID: authorId });
    } else {
      db.insert('Reports', {
        ReportID: newId('RP-'), StudentID: studentId, Date: dateStr, Mood: mood, Meal: meal, Sleep: '',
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
  if (!isTeacherLike(req.session)) return res.json({ success: false, message: 'این بخش فقط برای معلم است.', records: {} });
  const { dateStr } = req.body || {};
  try {
    const myStudentIds = new Set(teacherScopeStudents(req.session).map((s) => s.StudentID));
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
    res.json({ success: true, reports: out.slice(0, limit), moodLabels: MOOD_LABELS, mealLabels: MEAL_LABELS });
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
      const activities = clampStr(form.activities, 2000);
    const skillsNotes = clampStr(form.skillsNotes, 2000);
    const narrative = clampStr(form.narrative, 1200), homeTip = clampStr(form.homeTip, 300);
    if (!mood && !meal && !activities && !skillsNotes && !narrative) { errors.push({ studentId, message: 'گزارش خالی است.' }); return; }
    try {
      const existing = db.find('Reports', (r) => String(r.StudentID) === String(studentId) && r.Date === dateStr);
      if (existing) {
        db.update('Reports', (r) => r.ReportID === existing.ReportID, { Mood: mood, Meal: meal, Activities: activities, SkillsNotes: skillsNotes, Narrative: narrative, HomeTip: homeTip, TeacherID: authorId });
      } else {
        db.insert('Reports', {
          ReportID: newId('RP-'), StudentID: studentId, Date: dateStr, Mood: mood, Meal: meal, Sleep: '',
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
  if (!isTeacherLike(req.session)) return res.json({ success: false, message: 'این بخش فقط برای معلم است.', reports: {} });
  const { dateStr } = req.body || {};
  try {
    const myStudentIds = new Set(teacherScopeStudents(req.session).map((s) => s.StudentID));
    const out = {};
    db.filter('Reports', (r) => r.Date === dateStr && myStudentIds.has(r.StudentID)).forEach((r) => { out[r.StudentID] = mapRow(r); });
    res.json({ success: true, reports: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, reports: {} });
  }
}

/**
 * POST /api/dailyReport/composeSmartReports  { dateStr, variant?, entries:[{ studentId, mood, meal, activities, skillsNotes }] }
 * متنِ گرمِ گزارش + «پیشنهادِ امشب در خانه» برای هر کودک (قالبیِ متنوع؛ اگر ANTHROPIC_API_KEY باشد روان‌تر می‌شود).
 */
async function composeSmartReports(req, res) {
  const { dateStr, entries, variant } = req.body || {};
  if (!Array.isArray(entries) || !entries.length || entries.length > 80) return res.json({ success: false, message: 'فهرستِ دانش‌آموزان نامعتبر است.' });
  try {
    const { MONTESSORI_SKILL_CATALOG } = require('./growth.controller');
    const areaOf = {}; MONTESSORI_SKILL_CATALOG.forEach((g) => g.skills.forEach((k) => { areaOf[k.key] = g.area; }));
    const jobs = [];
    const skipped = [], noContent = [];
    const usedTexts = new Set();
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
      const firstName = String(st.FullName || '').split(' ')[0];
      // بدونِ فعالیت یا یادداشتِ مهارتی فقط یک متنِ کلیشه‌ای («شاد بود و غذا خورد») ساخته می‌شود؛ پس نمی‌سازیم
      if (!String(e.activities || '').trim() && !String(e.skillsNotes || '').trim()) { noContent.push(st.FullName || firstName); return; }
      const args = { firstName, mood: e.mood, meal: e.meal, activities: e.activities, skillsNotes: e.skillsNotes,
        practicing, area, seedKey: `${st.StudentID}:${dateStr || ''}` };
      // وقتی چند کودک انتخاب‌ها و یادداشتِ یکسان دارند، متنِ هیچ‌دو کودکی نباید عیناً تکراری شود
      let r = null;
      for (let k = 0; k < 8; k += 1) {
        r = composeSmart(Object.assign({ variant: (Number(variant) || 0) * 10 + k }, args));
        if (!usedTexts.has(r.text)) break;
      }
      usedTexts.add(r.text);
      jobs.push({ studentId: st.StudentID, firstName, text: r.text, tip: r.tip });
    });
    if (!jobs.length) return res.json({ success: false, noContent, message: skipped[0] || (noContent.length ? 'برای هیچ‌کدام فعالیت یا یادداشتِ مهارتی ثبت نشده؛ اول فعالیت‌هایِ امروز را انتخاب کنید.' : 'متنی ساخته نشد.') });
    // روان‌سازیِ اختیاری با هوش مصنوعی برایِ همه‌ی کودکان (دسته‌های ۶تایی تا فشاری نیاید)
    const polished = [];
    if (process.env.ANTHROPIC_API_KEY) {
      for (let i = 0; i < jobs.length && i < 60; i += 6) {
        const part = await Promise.all(jobs.slice(i, i + 6).map((j) => polishSmart(j.text, j.tip, j.firstName)));
        part.forEach((x) => polished.push(x));
      }
    }
    const results = jobs.map((j, i) => ({ studentId: j.studentId, text: polished[i] || j.text, tip: j.tip, source: polished[i] ? 'ai' : 'smart' }));
    res.json({ success: true, results, noContent, ai: results.filter((r) => r.source === 'ai').length });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/* ============================================================
 *  رشدِ دانش‌آموز از روی گزارشِ روزانه (پیشنهاد ← تاییدِ معلم ← ثبت)
 * ============================================================ */
const growthFromReport = require('../utils/growthFromReport');

/**
 * POST /api/dailyReport/suggestGrowthFromReports  { dateStr, studentIds? } — معلم (یا مؤسس/مدیر در حالتِ معلم)
 * از روی گزارش‌هایِ «ذخیره‌شده»ی آن روز برایِ هر کودک پیشنهادِ یادداشتِ رشد و مهارت می‌سازد. چیزی ذخیره نمی‌شود.
 * اگر قبلاً از همین گزارش یادداشتی ثبت شده باشد، متنِ ثبت‌شده برمی‌گردد (exists=true) تا ویرایش و دوباره تایید شود.
 */
function suggestGrowthFromReports(req, res) {
  if (!isTeacherLike(req.session)) return res.json({ success: false, message: 'این بخش فقط برای معلم است.', suggestions: [] });
  const { dateStr } = req.body || {};
  if (!isIsoDate(dateStr)) return res.json({ success: false, message: 'تاریخ نامعتبر است.', suggestions: [] });
  try {
    const { studentInTeacherScope } = require('../utils/classHelpers');
    const wanted = Array.isArray((req.body || {}).studentIds) ? new Set(req.body.studentIds.slice(0, 300).map(String)) : null;
    const scope = teacherScopeStudents(req.session).filter((s) => !wanted || wanted.has(String(s.StudentID)));
    const suggestions = []; const skipped = [];
    scope.forEach((st) => {
      if (!studentInTeacherScope(req.session, st.StudentID)) return;
      const rep = db.find('Reports', (r) => String(r.StudentID) === String(st.StudentID) && r.Date === dateStr);
      if (!rep) { if (wanted) skipped.push({ studentId: st.StudentID, name: st.FullName, reason: 'گزارشِ این روز هنوز ذخیره نشده است.' }); return; }
      const statusMap = {};
      db.filter('SkillPortfolio', (p) => String(p.StudentID) === String(st.StudentID)).forEach((p) => { statusMap[p.SkillKey] = p.Status; });
      const sg = growthFromReport.suggest({ firstName: String(st.FullName || '').split(' ')[0], reportId: rep.ReportID, dateStr, activities: rep.Activities, skillsNotes: rep.SkillsNotes, mood: rep.Mood }, statusMap);
      if (!sg.entries.length && !sg.skills.length) { skipped.push({ studentId: st.StudentID, name: st.FullName, reason: 'در گزارش فعالیت یا یادداشتِ مهارتی برای ساختنِ پیشنهادِ رشد نیست.' }); return; }
      sg.entries.forEach((en) => {
        const old = db.find('GrowthLogs', (g) => g.LogID === en.logId);
        en.exists = !!old;
        if (old) { en.note = old.Note || en.note; en.isTalentNote = old.IsTalentNote === true || old.IsTalentNote === 'TRUE' || old.IsTalentNote === 'true'; en.durationMinutes = Number(old.DurationMinutes) || 0; }
      });
      suggestions.push({ studentId: st.StudentID, name: st.FullName, imageUrl: st.ImageUrl || '', reportId: rep.ReportID, entries: sg.entries, skills: sg.skills });
    });
    res.json({ success: true, suggestions, skipped, areaLabels: growthFromReport.AREA_LABEL });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, suggestions: [] });
  }
}

/**
 * POST /api/dailyReport/applyGrowthSuggestions  { dateStr, items:[{ studentId, entries:[{area,note,isTalentNote,durationMinutes}], skills:[skillKey] }] }
 * پس از «تاییدِ» معلم: یادداشتِ رشد (با شناسه‌ی قطعی ← تکراری نمی‌شود) و مهارت‌هایِ «در حالِ تمرین» ثبت می‌شود.
 */
function applyGrowthSuggestions(req, res) {
  if (!isTeacherLike(req.session)) return res.json({ success: false, message: 'این بخش فقط برای معلم است.' });
  const { dateStr, items } = req.body || {};
  if (!isIsoDate(dateStr)) return res.json({ success: false, message: 'تاریخ نامعتبر است.' });
  const list = Array.isArray(items) ? items.slice(0, 300) : [];
  if (!list.length) return res.json({ success: false, message: 'موردی برای ثبت انتخاب نشده است.' });
  const { canWriteGrowth, VALID_SKILL_KEYS } = require('./growth.controller');
  const { recordSkillChange } = require('../utils/skillHistory');
  const AREAS = growthFromReport.AREA_LABEL;
  let logs = 0, skills = 0, students = 0; const errors = [];
  const now = new Date().toISOString();
  const logDate = new Date(`${dateStr}T09:00:00.000Z`).toISOString();
  list.forEach((it) => {
    const studentId = it && it.studentId;
    const check = canWriteGrowth(req.session, studentId);
    if (!check.ok) { errors.push({ studentId, message: check.message }); return; }
    const rep = db.find('Reports', (r) => String(r.StudentID) === String(studentId) && r.Date === dateStr);
    if (!rep) { errors.push({ studentId, message: 'گزارشِ این روز ذخیره نشده است.' }); return; }
    let did = false;
    try {
      (Array.isArray(it.entries) ? it.entries.slice(0, 5) : []).forEach((en) => {
        const area = en && AREAS[en.area] ? en.area : '';
        const note = clampStr(en && en.note, 2000);
        if (!note) return;
        const dur = Math.min(Math.max(Math.round(Number(en.durationMinutes) || 0), 0), 600);
        const logId = growthFromReport.logIdFor(rep.ReportID, area);
        // اگر معلم حوزه‌ی پیشنهادی را عوض کرده، یادداشتِ قبلیِ همین گزارش در حوزه‌ی قدیم تکراری نماند
        const from = en && typeof en.fromArea === 'string' && AREAS[en.fromArea] ? en.fromArea : (en && en.fromArea === '' ? '' : null);
        if (from !== null && from !== area) db.remove('GrowthLogs', (g) => g.LogID === growthFromReport.logIdFor(rep.ReportID, from) && String(g.StudentID) === String(studentId));
        const fields = { Area: area, DurationMinutes: dur, Note: note, IsTalentNote: !!en.isTalentNote };
        const old = db.find('GrowthLogs', (g) => g.LogID === logId);
        if (old) db.update('GrowthLogs', (g) => g.LogID === logId, fields);
        else db.insert('GrowthLogs', Object.assign({ LogID: logId, StudentID: studentId, TeacherID: req.session.linkedId || '', Date: logDate, CreatedAt: now }, fields));
        logs += 1; did = true;
      });
      (Array.isArray(it.skills) ? it.skills.slice(0, 8) : []).forEach((k) => {
        const skillKey = typeof k === 'string' ? k : (k && k.skillKey);
        if (!VALID_SKILL_KEYS.has(skillKey)) return;
        const existing = db.find('SkillPortfolio', (p) => String(p.StudentID) === String(studentId) && p.SkillKey === skillKey);
        if (existing && existing.Status && existing.Status !== 'NotStarted') return; // هرگز پیشرفته‌تر را عقب نمی‌بریم
        if (existing) db.update('SkillPortfolio', (p) => p.RowID === existing.RowID, { Status: 'Practicing', UpdatedAt: now, UpdatedBy: req.session.fullName || '' });
        else db.insert('SkillPortfolio', { RowID: newId('SP-'), StudentID: studentId, SkillKey: skillKey, Status: 'Practicing', UpdatedAt: now, UpdatedBy: req.session.fullName || '' });
        recordSkillChange(studentId, skillKey, 'NotStarted', 'Practicing', req.session.fullName);
        skills += 1; did = true;
      });
      if (did) students += 1;
    } catch (err) { errors.push({ studentId, message: err.message }); }
  });
  if (students) logAction(req.session.userId, req.session.fullName || '', 'GROWTH_FROM_DAILY_REPORT', `${dateStr} × ${students}`);
  res.json({
    success: students > 0, students, logs, skills, errors,
    message: students ? `رشدِ ${students} دانش‌آموز ثبت شد (${logs} یادداشت${skills ? ' و ' + skills + ' مهارت' : ''}).` : 'چیزی ثبت نشد.'
  });
}

module.exports = {
  suggestGrowthFromReports, applyGrowthSuggestions,
  composeSmartReports,
  getDailyReportForDate, saveDailyReport, saveDailyReportsBulk, getMyClassDailyReportStatus, getMyClassDailyReportsForDate,
  getAllStudentsDailyReportStatus, getDailyReportsForChild, toggleReportPublicVisible
};
