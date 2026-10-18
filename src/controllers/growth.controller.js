/**
 * پورتِ Growth.gs — رشدِ فردیِ مونته‌سوری: پورتفولیوی مهارت (بدون نمره/رتبه)،
 * چرخه‌ی کار (Work Cycle) و مشاهدات/استعدادیابیِ معلم.
 *
 * دسترسی‌ها (دقیقاً مثل نسخه‌ی اپس‌اسکریپت):
 *  - نوشتن (چک‌لیستِ مهارت، ثبتِ چرخه‌ی کار): فقط معلمِ همان کلاس.
 *  - خواندن: معلمِ همان کلاس + مدیر/مؤسس (همه) + ولی (فقط فرزندِ خودش).
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { recordSkillChange } = require('../utils/skillHistory');
const { teacherOwnClassId, studentClassId, isTeacherLike, isActingTeacher, teacherScopeStudents, studentInTeacherScope } = require('../utils/classHelpers');
const { isParentOfStudent } = require('../utils/parent');

/** فهرستِ ثابتِ مهارت‌ها به‌تفکیکِ ۵ حوزه‌ی مونته‌سوری — بدون رتبه‌بندی */
const MONTESSORI_SKILL_CATALOG = [
  { area: 'PracticalLife', areaLabel: 'زندگی عملی', skills: [
    { key: 'pl_pour', label: 'ریختن و انتقال (آب/دانه)' },
    { key: 'pl_button', label: 'دکمه/زیپ/بند کفش' },
    { key: 'pl_clean', label: 'نظافت و مرتب‌سازی وسایل خود' },
    { key: 'pl_care', label: 'مراقبت از گیاه/محیط' }
  ] },
  { area: 'Sensorial', areaLabel: 'حسی', skills: [
    { key: 'se_sort', label: 'تفکیک رنگ/شکل/اندازه' },
    { key: 'se_texture', label: 'تشخیص بافت و جنس' },
    { key: 'se_sound', label: 'تشخیص صداها' }
  ] },
  { area: 'Math', areaLabel: 'ریاضی', skills: [
    { key: 'ma_count', label: 'شمارش تا ۱۰' },
    { key: 'ma_number', label: 'تشخیص اعداد و نمادها' },
    { key: 'ma_compare', label: 'مقایسه (کم/زیاد، کوچک/بزرگ)' }
  ] },
  { area: 'Language', areaLabel: 'زبان', skills: [
    { key: 'la_vocab', label: 'دایره واژگان و بیان جمله' },
    { key: 'la_letters', label: 'آشنایی با حروف/صداها' },
    { key: 'la_listen', label: 'گوش‌دادن فعال و پیگیریِ دستور' }
  ] },
  { area: 'Culture', areaLabel: 'فرهنگ و علوم', skills: [
    { key: 'cu_nature', label: 'کنجکاوی درباره‌ی طبیعت/جانوران' },
    { key: 'cu_social', label: 'همکاری و تعاملِ اجتماعی' },
    { key: 'cu_art', label: 'بیانِ هنری (نقاشی/رنگ)' }
  ] }
];
const GROWTH_SKILL_STATUS_LABELS = { NotStarted: 'هنوز شروع نشده', Practicing: 'در حال تمرین', Mastered: 'تسلط یافته' };
const GROWTH_AREA_LABELS = { PracticalLife: 'زندگی عملی', Sensorial: 'حسی', Math: 'ریاضی', Language: 'زبان', Culture: 'فرهنگ و علوم' };

function getSkillCatalog(req, res) {
  res.json({ success: true, catalog: MONTESSORI_SKILL_CATALOG, statusLabels: GROWTH_SKILL_STATUS_LABELS, areaLabels: GROWTH_AREA_LABELS });
}

/** بررسیِ دسترسیِ خواندن؛ خروجی: { ok, message } */
function canReadGrowth(session, studentId) {
  if (session.role === 'Teacher') {
    const myClassId = teacherOwnClassId(session.linkedId);
    if (!myClassId || String(studentClassId(studentId)) !== String(myClassId)) {
      return { ok: false, message: 'شما فقط به دانش‌آموزانِ کلاسِ خودتان دسترسی دارید.' };
    }
  } else if (session.role === 'Parent') {
    if (!isParentOfStudent(session.userId, studentId)) return { ok: false, message: 'شما فقط به پرونده‌ی فرزندانِ خودتان دسترسی دارید.' };
  }
  return { ok: true };
}
/** بررسیِ دسترسیِ نوشتن: فقط معلمِ همان کلاس */
function canWriteGrowth(session, studentId) {
  if (isActingTeacher(session)) {
    return studentInTeacherScope(session, studentId) ? { ok: true } : { ok: false, message: 'دانش‌آموز یافت نشد.' };
  }
  if (session.role !== 'Teacher') return { ok: false, message: 'فقط معلم می‌تواند ثبت کند.' };
  const myClassId = teacherOwnClassId(session.linkedId);
  if (!myClassId || String(studentClassId(studentId)) !== String(myClassId)) {
    return { ok: false, message: 'شما فقط برای دانش‌آموزانِ کلاسِ خودتان می‌توانید ثبت کنید.' };
  }
  return { ok: true };
}

function getStudentGrowthProfile(req, res) {
  const { studentId } = req.body || {};
  const check = canReadGrowth(req.session, studentId);
  if (!check.ok) return res.json({ success: false, message: check.message });
  try {
    const statusMap = {};
    db.filter('SkillPortfolio', (p) => String(p.StudentID) === String(studentId)).forEach((p) => {
      statusMap[p.SkillKey] = { status: p.Status, updatedAt: p.UpdatedAt };
    });
    const checklist = MONTESSORI_SKILL_CATALOG.map((group) => ({
      area: group.area, areaLabel: group.areaLabel,
      skills: group.skills.map((sk) => ({ key: sk.key, label: sk.label, status: (statusMap[sk.key] && statusMap[sk.key].status) || 'NotStarted' }))
    }));

    const areaMinutes = {};
    const logs = db.filter('GrowthLogs', (g) => String(g.StudentID) === String(studentId)).map((g) => {
      const area = g.Area || '';
      const minutes = Number(g.DurationMinutes) || 0;
      if (area) areaMinutes[area] = (areaMinutes[area] || 0) + minutes;
      return {
        id: g.LogID, date: (g.Date || '').slice(0, 10), area, areaLabel: GROWTH_AREA_LABELS[area] || area,
        durationMinutes: minutes, note: g.Note || '', isTalentNote: !!g.IsTalentNote
      };
    }).sort((a, b) => (a.date < b.date ? 1 : -1));

    res.json({
      success: true, checklist, statusLabels: GROWTH_SKILL_STATUS_LABELS, areaLabels: GROWTH_AREA_LABELS,
      workCycleSummary: areaMinutes, logs: logs.slice(0, 40), talentNotes: logs.filter((l) => l.isTalentNote).slice(0, 20)
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

function updateSkillStatus(req, res) {
  const { studentId, skillKey, status } = req.body || {};
  const check = canWriteGrowth(req.session, studentId);
  if (!check.ok) return res.json({ success: false, message: check.message });
  if (['NotStarted', 'Practicing', 'Mastered'].indexOf(status) === -1) return res.json({ success: false, message: 'وضعیت نامعتبر است.' });
  if (!VALID_SKILL_KEYS.has(skillKey)) return res.json({ success: false, message: 'مهارت نامعتبر است.' }); // کلیدِ دلخواه جدول را باد می‌کرد
  try {
    const now = new Date().toISOString();
    const existing = db.find('SkillPortfolio', (p) => String(p.StudentID) === String(studentId) && p.SkillKey === skillKey);
    if (existing) {
      db.update('SkillPortfolio', (p) => p.RowID === existing.RowID, { Status: status, UpdatedAt: now, UpdatedBy: req.session.fullName || '' });
    } else {
      db.insert('SkillPortfolio', { RowID: newId('SP-'), StudentID: studentId, SkillKey: skillKey, Status: status, UpdatedAt: now, UpdatedBy: req.session.fullName || '' });
    }
    recordSkillChange(studentId, skillKey, existing ? existing.Status : 'NotStarted', status, req.session.fullName);
    res.json({ success: true, message: 'وضعیتِ مهارت به‌روزرسانی شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

function addGrowthLog(req, res) {
  const { studentId, entry: rawEntry } = req.body || {};
  const check = canWriteGrowth(req.session, studentId);
  if (!check.ok) return res.json({ success: false, message: check.message });
  const entry = rawEntry || {};
  const area = entry.area || '';
  const durationMinutes = Math.min(Math.max(Math.round(Number(entry.durationMinutes) || 0), 0), 600);
  const note = typeof entry.note === 'string' ? entry.note.trim().slice(0, 2000) : '';
  if (!area && !note) return res.json({ success: false, message: 'حداقل حوزه‌ی کار یا یادداشت را وارد کنید.' });
  if (area && !GROWTH_AREA_LABELS[area]) return res.json({ success: false, message: 'حوزه‌ی نامعتبر است.' });
  try {
    const now = new Date().toISOString();
    const logId = newId('GL-');
    db.insert('GrowthLogs', {
      LogID: logId, StudentID: studentId, TeacherID: req.session.linkedId || '', Date: now,
      Area: area, DurationMinutes: durationMinutes, Note: note, IsTalentNote: !!entry.isTalentNote, CreatedAt: now
    });
    logAction(req.session.userId, req.session.fullName, 'GROWTH_LOG_ADDED', `${GROWTH_AREA_LABELS[area] || 'یادداشت'} برای دانش‌آموز`);
    res.json({
      success: true, message: 'با موفقیت ثبت شد.',
      log: { id: logId, date: now.slice(0, 10), area, areaLabel: GROWTH_AREA_LABELS[area] || area, durationMinutes, note, isTalentNote: !!entry.isTalentNote }
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** مجموعِ کلیدهایِ معتبرِ مهارت (برایِ اعتبارسنجیِ ثبتِ گروهی) */
const VALID_SKILL_KEYS = new Set(MONTESSORI_SKILL_CATALOG.reduce((acc, g) => acc.concat(g.skills.map((sk) => sk.key)), []));
const VALID_SKILL_STATUS = ['NotStarted', 'Practicing', 'Mastered'];

/**
 * POST /api/growth/getMyClassGrowthOverview — فقط معلم.
 * نمایی فشرده از کلِ کلاس در یک درخواست: وضعیتِ همه‌ی مهارت‌هایِ هر دانش‌آموز + تعدادِ یادداشت‌ها و آخرین ثبت.
 * (برایِ «نقشه‌ی کلاس» در پنلِ معلم؛ هیچ رتبه‌بندی یا نمره‌ای محاسبه نمی‌شود.)
 */
function getMyClassGrowthOverview(req, res) {
  if (!isTeacherLike(req.session)) return res.json({ success: false, message: 'این بخش فقط برایِ معلم است.' });
  try {
    const students = {};
    {
      const ids = new Set();
      teacherScopeStudents(req.session).forEach((s) => {
        ids.add(String(s.StudentID));
        students[s.StudentID] = { skills: {}, logCount: 0, talentCount: 0, lastLog: '' };
      });
      db.filter('SkillPortfolio', (p) => ids.has(String(p.StudentID))).forEach((p) => {
        if (students[p.StudentID]) students[p.StudentID].skills[p.SkillKey] = p.Status;
      });
      db.filter('GrowthLogs', (g) => ids.has(String(g.StudentID))).forEach((g) => {
        const st = students[g.StudentID]; if (!st) return;
        st.logCount += 1; if (g.IsTalentNote) st.talentCount += 1;
        const d = (g.Date || '').slice(0, 10); if (d > st.lastLog) st.lastLog = d;
      });
    }
    res.json({ success: true, catalog: MONTESSORI_SKILL_CATALOG, statusLabels: GROWTH_SKILL_STATUS_LABELS, areaLabels: GROWTH_AREA_LABELS, students });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/**
 * POST /api/growth/updateSkillsBulk  { changes: [{ studentId, skillKey, status }] } — فقط معلمِ همان کلاس.
 * ثبتِ گروهیِ وضعیتِ مهارت (چند دانش‌آموز و/یا چند مهارت) در یک درخواست؛ همین برایِ «بازگردانی» هم استفاده می‌شود.
 * هر مورد مستقل بررسی می‌شود؛ موردهایِ ناموفق در failed برمی‌گردند تا رابط آن‌ها را به حالتِ قبل برگرداند.
 */
function updateSkillsBulk(req, res) {
  const list = Array.isArray((req.body || {}).changes) ? req.body.changes.slice(0, 500) : [];
  if (!list.length) return res.json({ success: false, message: 'تغییری برایِ ثبت ارسال نشده است.' });
  const allowed = {}; const failed = []; let applied = 0;
  try {
    const now = new Date().toISOString();
    list.forEach((c) => {
      const studentId = c && c.studentId, skillKey = c && c.skillKey, status = c && c.status;
      if (!VALID_SKILL_KEYS.has(skillKey) || VALID_SKILL_STATUS.indexOf(status) === -1) { failed.push({ studentId, skillKey }); return; }
      if (allowed[studentId] === undefined) allowed[studentId] = canWriteGrowth(req.session, studentId).ok;
      if (!allowed[studentId]) { failed.push({ studentId, skillKey }); return; }
      const existing = db.find('SkillPortfolio', (p) => String(p.StudentID) === String(studentId) && p.SkillKey === skillKey);
      if (existing) {
        db.update('SkillPortfolio', (p) => p.RowID === existing.RowID, { Status: status, UpdatedAt: now, UpdatedBy: req.session.fullName || '' });
      } else {
        db.insert('SkillPortfolio', { RowID: newId('SP-'), StudentID: studentId, SkillKey: skillKey, Status: status, UpdatedAt: now, UpdatedBy: req.session.fullName || '' });
      }
      recordSkillChange(studentId, skillKey, existing ? existing.Status : 'NotStarted', status, req.session.fullName);
      applied += 1;
    });
    res.json({ success: applied > 0, applied, failed, message: applied ? 'ذخیره شد.' : 'هیچ موردی ثبت نشد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/growth/deleteGrowthLog  { logId } — فقط معلمِ همان کلاس (برایِ «بازگردانیِ» یادداشتِ تازه‌ثبت‌شده) */
function deleteGrowthLog(req, res) {
  const { logId } = req.body || {};
  try {
    const log = db.find('GrowthLogs', (g) => g.LogID === logId);
    if (!log) return res.json({ success: false, message: 'یادداشت پیدا نشد.' });
    const check = canWriteGrowth(req.session, log.StudentID);
    if (!check.ok) return res.json({ success: false, message: check.message });
    db.remove('GrowthLogs', (g) => g.LogID === logId);
    logAction(req.session.userId, req.session.fullName, 'GROWTH_LOG_DELETED', logId);
    res.json({ success: true, message: 'یادداشت حذف شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

module.exports = { canWriteGrowth, VALID_SKILL_KEYS, MONTESSORI_SKILL_CATALOG, getSkillCatalog, getStudentGrowthProfile, updateSkillStatus, addGrowthLog, getMyClassGrowthOverview, updateSkillsBulk, deleteGrowthLog };
