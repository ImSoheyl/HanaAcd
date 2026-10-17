/**
 * پورتِ HomeFeedback.gs — برعکسِ «گزارش روزانه»: اینجا خودِ اولیا، بعد از
 * تحویل‌گرفتنِ فرزندشان، خلق‌وخو/رفتارِ کودک را در خانه ثبت می‌کنند تا
 * معلم/مدیر متوجهِ الگوهای غیرعادی (بی‌قراریِ پیاپی، بی‌خوابی و…) بشوند.
 * یک ردیف به‌ازای هر (دانش‌آموز + تاریخ) — upsert، دقیقاً مثلِ DailyReport.
 *
 * دسترسی: ثبت/ویرایش فقط والدِ همان دانش‌آموز؛ مشاهده والدِ همان دانش‌آموز +
 * معلمِ همان کلاس + مدیر/مؤسس.
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { teacherOwnClassId, studentClassId } = require('../utils/classHelpers');
const { isParentOfStudent, resolveParentStudentId } = require('../utils/parent');
const { dateToClientStr } = require('../utils/jalali');
const { isIsoDate, clampStr } = require('../utils/inputs');

const HOME_MOOD_LABELS = { Happy: 'شاد و سرحال 😊', Calm: 'آرام 🙂', Tired: 'خسته 😴', Cranky: 'بی‌قرار/کج‌خلق 😣', Crying: 'گریان 😢' };
const HOME_TRAIT_LABELS = {
  Energetic: 'پرانرژی', Quiet: 'ساکت‌تر از همیشه', Talkative: 'پرحرف', Affectionate: 'مهربان‌تر از همیشه',
  Clingy: 'به مادر/پدر چسبیده', BigAppetite: 'خیلی گرسنه بود', LowAppetite: 'کم‌اشتها بود',
  SleptWell: 'راحت خوابید', SleepTrouble: 'مشکلِ خواب داشت'
};

function mapRow(row) {
  const traitKeys = String(row.Traits || '').split(',').map((s) => s.trim()).filter(Boolean);
  return {
    id: row.FeedbackID, studentId: row.StudentID, date: row.Date,
    mood: row.Mood || '', moodLabel: HOME_MOOD_LABELS[row.Mood] || '',
    traits: traitKeys, traitLabels: traitKeys.map((k) => HOME_TRAIT_LABELS[k] || k),
    note: row.Note || '', createdAt: row.CreatedAt ? dateToClientStr(row.CreatedAt) : ''
  };
}

/** فقط والدِ همان دانش‌آموز؛ اگر studentId خالی باشد فرزندِ خودِ والد پیدا می‌شود */
function authorizeWrite(req, studentId) {
  if (req.session.role !== 'Parent') return { ok: false, message: 'فقط والد می‌تواند ثبت کند.' };
  const resolvedId = resolveParentStudentId(req.session, studentId);
  if (!resolvedId) return { ok: false, message: 'فرزندی به حساب شما متصل نیست.' };
  return { ok: true, studentId: resolvedId };
}
function authorizeRead(req, studentId) {
  if (req.session.role === 'Teacher') {
    const myClassId = teacherOwnClassId(req.session.linkedId);
    if (!myClassId || String(studentClassId(studentId)) !== String(myClassId)) {
      return { ok: false, message: 'شما فقط به دانش‌آموزانِ کلاسِ خودتان دسترسی دارید.' };
    }
  } else if (req.session.role === 'Parent') {
    const resolvedId = resolveParentStudentId(req.session, studentId);
    if (!resolvedId) return { ok: false, message: 'شما فقط به پرونده‌ی فرزندانِ خودتان دسترسی دارید.' };
    studentId = resolvedId;
  }
  return { ok: true, studentId };
}

/** POST /api/homeFeedback/getHomeFeedbackForDate  { studentId?, dateStr } */
function getHomeFeedbackForDate(req, res) {
  const { studentId, dateStr } = req.body || {};
  const check = authorizeRead(req, studentId);
  if (!check.ok) return res.json({ success: false, message: check.message, entry: null });
  try {
    const row = db.find('HomeFeedback', (r) => String(r.StudentID) === String(check.studentId) && r.Date === dateStr);
    res.json({ success: true, entry: row ? mapRow(row) : null });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, entry: null });
  }
}

/** POST /api/homeFeedback/saveHomeFeedback  { studentId?, dateStr, form: {mood, traits[], note} } — فقط والد */
function saveHomeFeedback(req, res) {
  const { studentId, dateStr: rawDate, form: rawForm } = req.body || {};
  const check = authorizeWrite(req, studentId);
  if (!check.ok) return res.json({ success: false, message: check.message });
  const dateStr = String(rawDate || '').trim();
  if (!isIsoDate(dateStr)) return res.json({ success: false, message: 'تاریخ نامعتبر است.' });
  if (dateStr > new Date(Date.now() + 86400000).toISOString().slice(0, 10)) return res.json({ success: false, message: 'ثبت برای تاریخِ آینده ممکن نیست.' });
  const form = rawForm || {};
  const mood = HOME_MOOD_LABELS[form.mood] ? form.mood : '';
  const traits = Array.isArray(form.traits) ? form.traits.filter((t) => HOME_TRAIT_LABELS[t]) : [];
  const note = clampStr(form.note, 2000);
  if (!mood && !traits.length && !note) return res.json({ success: false, message: 'حداقل یکی از فیلدها را پر کنید.' });

  try {
    const traitsStr = traits.join(',');
    const existing = db.find('HomeFeedback', (r) => String(r.StudentID) === String(check.studentId) && r.Date === dateStr);
    if (existing) {
      db.update('HomeFeedback', (r) => r.FeedbackID === existing.FeedbackID, { Mood: mood, Traits: traitsStr, Note: note });
    } else {
      db.insert('HomeFeedback', {
        FeedbackID: newId('HF-'), StudentID: check.studentId, Date: dateStr, Mood: mood, Traits: traitsStr, Note: note, CreatedAt: new Date().toISOString()
      });
    }
    logAction(req.session.userId, req.session.fullName, 'HOME_FEEDBACK_SAVED', dateStr);
    res.json({ success: true, message: 'اطلاعات با موفقیت ثبت شد. سپاسگزاریم 🌱' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/homeFeedback/getHomeFeedbackForChild  { studentId?, limit? } — Parent (فرزند خودش) یا Teacher/Manager/Founder */
function getHomeFeedbackForChild(req, res) {
  let studentId = req.body && req.body.studentId;
  const limit = Math.min(Math.max(parseInt(req.body && req.body.limit, 10) || 30, 1), 200);
  if (req.session.role === 'Parent') {
    studentId = resolveParentStudentId(req.session, studentId);
    if (!studentId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.', entries: [] });
  }
  const check = authorizeRead(req, studentId);
  if (!check.ok) return res.json({ success: false, message: check.message, entries: [] });
  try {
    const out = db.filter('HomeFeedback', (r) => String(r.StudentID) === String(check.studentId))
      .map(mapRow).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, limit);
    res.json({ success: true, entries: out, moodLabels: HOME_MOOD_LABELS, traitLabels: HOME_TRAIT_LABELS });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, entries: [] });
  }
}

/** POST /api/homeFeedback/getMyClassHomeFeedback  { dateStr } — Teacher: ثبت‌های اولیای کلاسِ خودش برای یک تاریخ */
function getMyClassHomeFeedback(req, res) {
  if (req.session.role !== 'Teacher') return res.json({ success: false, message: 'این بخش فقط برای معلم در دسترس است.', entries: [] });
  const { dateStr } = req.body || {};
  try {
    const myClassId = teacherOwnClassId(req.session.linkedId);
    const nameById = {};
    db.filter('Students', (s) => String(s.ClassID) === String(myClassId)).forEach((s) => { nameById[s.StudentID] = s.FullName; });
    const out = db.filter('HomeFeedback', (r) => nameById[r.StudentID] && r.Date === dateStr)
      .map((r) => Object.assign(mapRow(r), { studentName: nameById[r.StudentID] }));
    res.json({ success: true, entries: out, moodLabels: HOME_MOOD_LABELS, traitLabels: HOME_TRAIT_LABELS });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, entries: [] });
  }
}

/** POST /api/homeFeedback/getAllHomeFeedback  { dateStr } — Manager/Founder: همه‌ی مجموعه برای یک تاریخ */
function getAllHomeFeedback(req, res) {
  if (req.session.role !== 'Manager' && req.session.role !== 'Founder') return res.json({ success: false, message: 'این بخش فقط برای مدیر/مؤسس در دسترس است.', entries: [] });
  const { dateStr } = req.body || {};
  try {
    const nameById = Object.fromEntries(db.all('Students').map((s) => [s.StudentID, s.FullName]));
    const out = db.filter('HomeFeedback', (r) => r.Date === dateStr)
      .map((r) => Object.assign(mapRow(r), { studentName: nameById[r.StudentID] || '—' }));
    res.json({ success: true, entries: out, moodLabels: HOME_MOOD_LABELS, traitLabels: HOME_TRAIT_LABELS });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, entries: [] });
  }
}

/**
 * POST /api/homeFeedback/getMyClassHomeFeedbackRange  { fromDate, toDate } — Teacher
 * ثبت‌هایِ اولیایِ کلاسِ خودش در یک بازه (برایِ ماتریسِ «حالِ کلاس در خانه» و تشخیصِ الگوهایِ تکرارشونده).
 * تاریخ‌ها همان رشته‌ی YYYY-MM-DD ذخیره‌شده‌اند؛ مقایسه‌ی رشته‌ای کافی است.
 */
function getMyClassHomeFeedbackRange(req, res) {
  if (req.session.role !== 'Teacher') return res.json({ success: false, message: 'این بخش فقط برای معلم در دسترس است.', entries: [] });
  const from = String((req.body || {}).fromDate || ''), to = String((req.body || {}).toDate || '');
  if (!from || !to) return res.json({ success: false, message: 'بازه‌ی تاریخ نامعتبر است.', entries: [] });
  try {
    const myClassId = teacherOwnClassId(req.session.linkedId);
    const nameById = {};
    db.filter('Students', (s) => String(s.ClassID) === String(myClassId)).forEach((s) => { nameById[s.StudentID] = s.FullName; });
    const out = db.filter('HomeFeedback', (r) => nameById[r.StudentID] && r.Date >= from && r.Date <= to)
      .map((r) => Object.assign(mapRow(r), { studentName: nameById[r.StudentID] }))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    res.json({ success: true, entries: out, moodLabels: HOME_MOOD_LABELS, traitLabels: HOME_TRAIT_LABELS });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, entries: [] });
  }
}

module.exports = { getHomeFeedbackForDate, saveHomeFeedback, getHomeFeedbackForChild, getMyClassHomeFeedback, getMyClassHomeFeedbackRange, getAllHomeFeedback };
