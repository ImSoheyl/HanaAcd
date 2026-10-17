/**
 * «کتابِ خاطراتِ رشد» — PDFِ ۷ صفحه‌ای از داده‌های موجودِ کودک (آلبوم، گزارش‌های روزانه، حضور، مهارت‌ها، یادداشت‌های مربی).
 * ولی فقط برای فرزندِ خودش؛ معلم فقط کلاسِ خودش؛ مدیر/مؤسس همه. هیچ داده‌ی جدیدی ذخیره نمی‌شود.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const db = require('../db');
const { deliverDocument } = require('../pdf/deliver');
const { buildMemoryBookHtml_ } = require('../pdf/memoryBookDoc');
const { calcAgeLabelSrv_ } = require('../pdf/growthDoc');
const { INSTITUTION_NAME, safeFileName, formatJalaliLongDate } = require('../pdf/helpers');
const { MONTESSORI_SKILL_CATALOG } = require('./growth.controller');
const { isAlbumLive } = require('../utils/albumStatus');
const { isParentOfStudent } = require('../utils/parent');
const { teacherOwnClassId } = require('../utils/classHelpers');
const { getUserSignatureUrl } = require('../utils/signatures');
const { getSiteContent } = require('../utils/settings');
const { jstr } = require('../utils/jalali');
const { logAction } = require('../utils/log');

// همان باغِ سمتِ کلاینت (یک منبعِ حقیقت): فایلِ panel-garden.js داخلِ vm اجرا می‌شود
let GARDEN = null;
function garden() {
  if (GARDEN) return GARDEN;
  const sb = { window: {} }; vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'panel-garden.js'), 'utf8'), sb);
  GARDEN = sb.window.HanaGarden; return GARDEN;
}

const MOODS = { Happy: ['😊', 'شاد'], Calm: ['🙂', 'آرام'], Tired: ['😴', 'خسته'], Upset: ['😕', 'ناراحت'], Sick: ['🤒', 'بی‌حال'] };
const yearLabel = () => { const p = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric' }).formatToParts(new Date()); const y = +p.find((x) => x.type === 'year').value, m = +p.find((x) => x.type === 'month').value; return m >= 7 ? `${y}–${y + 1}` : `${y - 1}–${y}`; };


/**
 * متنِ کارنامه (ReportText) به‌صورت HTML ذخیره می‌شود؛ برایِ PDF آن را به بلوک‌هایِ متنیِ ایمن
 * (عنوان / پاراگراف / مورد) تبدیل می‌کنیم تا تگ‌ها خام چاپ نشوند. پاراگرافِ تکراریِ پشت‌سرهم حذف می‌شود.
 */
function letterBlocks(html, maxChars = 1400) {
  let src = String(html || '');
  if (!src.trim()) return [];
  const ent = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&laquo;': '«', '&raquo;': '»' };
  const clean = (t) => t.replace(/<[^>]*>/g, '').replace(/&(nbsp|amp|lt|gt|quot|#39|laquo|raquo);/g, (m) => ent[m]).replace(/\s+/g, ' ').trim();
  const blocks = [];
  if (/<\/?(p|ul|ol|li|b|strong|br|div|h\d)\b/i.test(src)) {
    const re = /<(li)\b[^>]*>([\s\S]*?)<\/li>|<(p|div|h\d)\b[^>]*>([\s\S]*?)<\/\3>/gi;
    let m;
    while ((m = re.exec(src))) {
      if (m[1]) { const t = clean(m[2]); if (t) blocks.push({ t: 'li', text: t }); }
      else {
        const inner = m[4];
        const t = clean(inner);
        if (!t) continue;
        // پاراگرافی که کلِ آن «بولد» است، عنوانِ بخش محسوب می‌شود
        const isHead = /^\s*<(b|strong)\b[^>]*>[\s\S]*<\/\1>\s*$/i.test(inner) || /^h\d$/i.test(m[3]);
        blocks.push({ t: isHead ? 'h' : 'p', text: t });
      }
    }
    if (!blocks.length) { const t = clean(src); if (t) blocks.push({ t: 'p', text: t }); }
  } else {
    src.split(/\n+/).forEach((l) => { const t = clean(l); if (t) blocks.push({ t: 'p', text: t }); });
  }
  const out = []; let used = 0;
  for (const b of blocks) {
    const prev = out[out.length - 1];
    if (prev && prev.t === b.t && prev.text === b.text) continue;
    if (used + b.text.length > maxChars) { if (b.t === 'h') break; if (!out.length) out.push({ t: b.t, text: b.text.slice(0, maxChars) }); break; }
    out.push(b); used += b.text.length;
  }
  while (out.length && out[out.length - 1].t === 'h') out.pop();
  return out;
}

function canBuild(session, student) {
  if (['Manager', 'Founder'].includes(session.role)) return true;
  if (session.role === 'Parent') return isParentOfStudent(session.userId, student.StudentID);
  if (session.role === 'Teacher') { const c = teacherOwnClassId(session.linkedId); return !!c && String(c) === String(student.ClassID); }
  return false;
}

function collect(student) {
  const sid = student.StudentID;
  const cls = db.find('Classes', (c) => c.ClassID === student.ClassID) || {};
  const teacher = db.find('Teachers', (t) => t.ClassID === student.ClassID && t.Status === 'Active') || db.find('Teachers', (t) => t.TeacherID === cls.TeacherID) || null;
  const tUser = teacher ? db.find('Users', (u) => u.Role === 'Teacher' && u.LinkedID === teacher.TeacherID) : null;
  const brand = getSiteContent().brand || {};

  const checklist = MONTESSORI_SKILL_CATALOG.map((g) => {
    const st = {}; db.filter('SkillPortfolio', (p) => String(p.StudentID) === String(sid)).forEach((p) => { st[p.SkillKey] = p.Status; });
    return { area: g.area, areaLabel: g.areaLabel, skills: g.skills.map((s) => ({ key: s.key, label: s.label, status: st[s.key] || 'NotStarted' })) };
  });
  const G = garden(), lv = G.level(checklist), stt = G.stats(checklist);

  const reports = db.filter('Reports', (r) => String(r.StudentID) === String(sid));
  const moods = {}; Object.keys(MOODS).forEach((k) => { moods[k] = { n: 0, emoji: MOODS[k][0], label: MOODS[k][1] }; });
  let meal = 0, sleep = 0; const words = {};
  reports.forEach((r) => {
    if (moods[r.Mood]) moods[r.Mood].n++; if (r.Meal === 'Full') meal++; if (r.Sleep === 'Good') sleep++;
    String(r.Activities || '').split(/[،,;\n/]+/).map((x) => x.trim()).filter((x) => x.length > 1 && x.length < 40).forEach((w) => { words[w] = (words[w] || 0) + 1; });
  });
  const att = db.filter('Attendance', (a) => String(a.StudentID) === String(sid));
  const present = att.filter((a) => a.Status === 'Present').length;

  const photos = db.filter('ClassAlbum', (a) => isAlbumLive(a) && ((a.Scope === 'Student' && String(a.ScopeId) === String(sid)) || (a.Scope === 'Class' && String(a.ScopeId) === String(student.ClassID))))
    .sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt)))
    .map((a) => ({ url: a.ImageUrl, caption: a.Caption || '', dateLabel: jstr(a.CreatedAt) })).filter((p) => p.url);
  const talents = db.filter('GrowthLogs', (g) => String(g.StudentID) === String(sid) && (g.IsTalentNote === true || g.IsTalentNote === 'TRUE' || g.IsTalentNote === 'true') && g.Note)
    .sort((a, b) => String(b.Date).localeCompare(String(a.Date))).map((g) => ({ note: String(g.Note).slice(0, 320), dateLabel: jstr(g.Date) }));
  const rep = db.filter('GrowthReports', (r) => String(r.StudentID) === String(sid) && r.Status === 'Approved').sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt)))[0];

  const fullName = student.FullName || '';
  return {
    schoolName: brand.name || INSTITUTION_NAME, logoUrl: brand.logoUrl || '',
    fullName, firstName: fullName.split(' ')[0] || 'کودک', className: cls.ClassName || '', parentName: student.ParentName || '',
    teacherName: (teacher && teacher.FullName) || '', photoUrl: student.ImageUrl || '',
    birthLabel: student.BirthDate ? jstr(student.BirthDate) : '', ageLabel: calcAgeLabelSrv_(student.BirthDate), yearLabel: yearLabel(), dateLabel: formatJalaliLongDate(new Date()),
    gardenSvg: G.svg(checklist), garden: lv, areas: stt.areas, badges: G.badges(checklist), photos, talents,
    letter: rep ? letterBlocks(rep.ReportText) : [],
    stats: { reports: reports.length, moods, attendanceRate: att.length ? Math.round(present / att.length * 100) : null, mealRate: reports.length ? Math.round(meal / reports.length * 100) : null,
      sleepRate: reports.length ? Math.round(sleep / reports.length * 100) : null, activities: Object.keys(words).sort((a, b) => words[b] - words[a]).slice(0, 10) },
    staffSignatureUrl: tUser ? getUserSignatureUrl(tUser.UserID) : ''
  };
}

/** POST /api/memoryBook/buildMemoryBook  { studentId, fast? } */
async function buildMemoryBook(req, res) {
  const { studentId, fast } = req.body || {};
  const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
  if (!student) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
  if (!canBuild(req.session, student)) return res.json({ success: false, message: 'به این دانش‌آموز دسترسی ندارید.' });
  try {
    const html = buildMemoryBookHtml_(collect(student));
    const doc = await deliverDocument(html, `کتاب-خاطرات-${safeFileName(student.FullName)}`, { fast: !!fast });
    logAction(req.session.userId, req.session.fullName, 'MEMORY_BOOK', student.FullName);
    res.json({ success: true, document: doc });
  } catch (err) {
    res.json({ success: false, message: `ساختِ کتاب انجام نشد: ${err.message}` });
  }
}

module.exports = { buildMemoryBook };
