/**
 * پورتِ کاملِ GrowthReport.gs — گزارش رشد قابل‌چاپ با گردش‌کارِ تایید:
 * معلم می‌نویسد → مدیر/مؤسس تایید/رد می‌کند → ولی می‌بیند/چاپ می‌کند/درخواستِ
 * بازبینی می‌دهد. همان وضعیت‌ها، همان قوانینِ دسترسی، همان پاک‌سازیِ HTML.
 */
const { buildGrowthReportNarrativeHtmlSrv_, getGrowthReportPdfCss_ } = require('../pdf/growthDoc');
const { wrapDocument, safeFileName } = require('../pdf/helpers');
const { deliverDocument } = require('../pdf/deliver');
const { isAlbumLive } = require('../utils/albumStatus');
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { teacherOwnClassId, studentClassId, isTeacherLike } = require('../utils/classHelpers');
const { isParentOfStudent } = require('../utils/parent');
const { KEYS, isFeatureEnabled } = require('../utils/settings');
const { dateToClientStr } = require('../utils/jalali');

const GROWTH_REPORT_STATUS_LABELS = {
  Draft: 'پیش‌نویس',
  PendingApproval: 'در انتظار تایید مدیریت',
  Approved: 'تایید شده ✅',
  Rejected: 'رد شده توسط مدیریت ⛔',
  RevisionRequested: 'ولی درخواست بازبینی داد 🔁'
};

// همان فهرستِ مهارت‌های مونته‌سوری استفاده‌شده در growth.controller.js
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

/* ============== تحلیلِ خودکارِ رشد ============== */
function computeGrowthAnalytics(studentId) {
  const statusMap = {};
  db.filter('SkillPortfolio', (p) => String(p.StudentID) === String(studentId))
    .forEach((p) => { statusMap[p.SkillKey] = p.Status; });

  let overallTotal = 0, overallMastered = 0;
  const areaStats = MONTESSORI_SKILL_CATALOG.map((group) => {
    let total = 0, mastered = 0, practicing = 0;
    group.skills.forEach((sk) => {
      total++; overallTotal++;
      const st = statusMap[sk.key] || 'NotStarted';
      if (st === 'Mastered') { mastered++; overallMastered++; }
      else if (st === 'Practicing') practicing++;
    });
    return {
      area: group.area, areaLabel: group.areaLabel, total, mastered, practicing,
      notStarted: total - mastered - practicing,
      percentMastered: total ? Math.round((mastered / total) * 100) : 0
    };
  });

  const workMinutesByArea = {};
  let totalWorkMinutes = 0;
  db.filter('GrowthLogs', (g) => String(g.StudentID) === String(studentId)).forEach((g) => {
    const area = g.Area || '';
    const minutes = Number(g.DurationMinutes) || 0;
    totalWorkMinutes += minutes;
    if (area) workMinutesByArea[area] = (workMinutesByArea[area] || 0) + minutes;
  });

  const attRows = db.filter('Attendance', (a) => String(a.StudentID) === String(studentId));
  const total = attRows.length;
  const present = attRows.filter((a) => String(a.Status || '').toLowerCase().indexOf('present') === 0).length;

  return {
    areaStats,
    overallPercentMastered: overallTotal ? Math.round((overallMastered / overallTotal) * 100) : 0,
    workMinutesByArea, totalWorkMinutes,
    attendance: { present, total, percentage: total ? Math.round((present / total) * 10000) / 100 : 0 }
  };
}

/* ============== دسترسی نوشتن ============== */
function authorizeGrowthReportWrite(session, studentId) {
  if (!['Teacher', 'Manager', 'Founder'].includes(session.role)) {
    return { ok: false, message: 'شما دسترسی لازم برای این عملیات را ندارید.' };
  }
  if (session.role === 'Teacher') {
    if (!isFeatureEnabled(KEYS.growthReportsEnabled)) {
      return { ok: false, message: 'نگارش گزارش رشد هنوز توسط مدیریت فعال نشده است. لطفاً با مدیر/مؤسس هماهنگ کنید.' };
    }
    const myClassId = teacherOwnClassId(session.linkedId);
    if (!myClassId || String(studentClassId(studentId)) !== String(myClassId)) {
      return { ok: false, message: 'شما فقط برای دانش‌آموزان کلاس خودتان می‌توانید گزارش رشد بنویسید.' };
    }
  }
  return { ok: true };
}

function mapGrowthReportRow(r) {
  let photoUrls = [];
  try { photoUrls = JSON.parse(r.PhotoUrlsJson || '[]'); } catch (e) { photoUrls = []; }
  return {
    id: r.ReportID, studentId: r.StudentID, studentName: r.StudentName, classId: r.ClassID,
    teacherUserId: r.TeacherUserID, teacherName: r.TeacherName, periodLabel: r.PeriodLabel,
    reportText: r.ReportText, photoUrls, status: r.Status,
    statusLabel: GROWTH_REPORT_STATUS_LABELS[r.Status] || r.Status,
    createdAt: r.CreatedAt ? dateToClientStr(r.CreatedAt) : '',
    createdAtRaw: r.CreatedAt ? new Date(r.CreatedAt).getTime() : 0,
    submittedAt: r.SubmittedAt ? dateToClientStr(r.SubmittedAt) : '',
    reviewedBy: r.ReviewedBy || '', reviewedAt: r.ReviewedAt ? dateToClientStr(r.ReviewedAt) : '',
    reviewNote: r.ReviewNote || '', parentEditedText: r.ParentEditedText || '',
    parentEditedAt: r.ParentEditedAt ? dateToClientStr(r.ParentEditedAt) : ''
  };
}

/* ============== پاک‌سازیِ HTML متن گزارش ============== */
const RT_ALLOWED_CLASSES = { 'rt-box': 1, 'rt-color-blue': 1, 'rt-color-green': 1, 'rt-color-red': 1, 'rt-color-orange': 1 };
const ALLOWED_TAGS = { b: 1, strong: 1, i: 1, em: 1, u: 1, font: 1, br: 1, p: 1, div: 1, span: 1, ul: 1, ol: 1, li: 1 };

function sanitizeReportHtml(html) {
  html = String(html || '').slice(0, 60000);
  // ۱) حذفِ کاملِ تگ‌های خطرناک «به‌همراهِ محتوا»
  html = html.replace(/<(script|style|iframe|object|embed|link|meta|svg|math|form|textarea|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  // ۲) تگ‌ها را «توکن‌به‌توکن» بازسازی می‌کنیم: تگِ مجاز فقط با class مجاز؛ هر چیزِ دیگر حذف؛
  //    و هر `<` یا `>`ِ باقی‌مانده در متن escape می‌شود. قبلاً `<img src=x onerror=alert(1)//` (بدونِ `>`) دست‌نخورده می‌ماند و
  //    با `>`ِ تگِ بعدیِ خروجی یک تگِ زنده می‌شد (XSS ذخیره‌شده از معلم → والد/مدیر/PDF).
  const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s[^<>]*)?)\/?>/g;
  const esc = (t) => t.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let out = ''; let last = 0; let m;
  while ((m = TAG.exec(html)) !== null) {
    out += esc(html.slice(last, m.index));
    last = TAG.lastIndex;
    let tag = m[2].toLowerCase();
    if (!ALLOWED_TAGS[tag]) continue;
    if (tag === 'font') tag = 'span';
    if (m[1] === '/') { out += `</${tag}>`; continue; }
    if (tag === 'br') { out += '<br>'; continue; }
    let keep = '';
    if (tag === 'span' || tag === 'div') {
      const cm = m[3].match(/\sclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (cm) {
        const kept = (cm[1] !== undefined ? cm[1] : cm[2]).split(/\s+/).filter((c) => RT_ALLOWED_CLASSES[c]);
        if (kept.length) keep = ` class="${kept.join(' ')}"`;
      }
    }
    out += `<${tag}${keep}>`;
  }
  out += esc(html.slice(last));
  return out.trim();
}

function stripHtmlToText(html) {
  return String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div)>/gi, '\n')
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
}

function stripHeavyReportPayload(report) {
  const DATA_URI_RE = /data:[^"')\s]+/gi;
  report.reportText = String(report.reportText || '').replace(DATA_URI_RE, '');
  const MAX_TEXT_LEN = 20000;
  if (report.reportText.length > MAX_TEXT_LEN) report.reportText = `${report.reportText.slice(0, MAX_TEXT_LEN)} …`;
  report.photoUrls = (report.photoUrls || []).filter((u) => typeof u === 'string' && u.indexOf('data:') !== 0).slice(0, 12);
  return report;
}

/* ============== توابعِ API ============== */

function getSkillCatalog(req, res) {
  res.json({ success: true, catalog: MONTESSORI_SKILL_CATALOG });
}

function getGrowthReportAnalytics(req, res) {
  const { studentId } = req.body || {};
  const check = authorizeGrowthReportWrite(req.session, studentId);
  if (!check.ok) return res.json({ success: false, message: check.message });
  try {
    const analytics = computeGrowthAnalytics(studentId);
    const classId = studentClassId(studentId);
    const photos = db.filter('ClassAlbum', (a) => isAlbumLive(a) && ((a.Scope === 'Student' && String(a.ScopeId) === String(studentId))
        || (a.Scope === 'Class' && String(a.ScopeId) === String(classId))))
      .map((a) => ({
        postId: a.PostID, imageUrl: a.ImageUrl, caption: a.Caption,
        createdAtRaw: a.CreatedAt ? new Date(a.CreatedAt).getTime() : 0
      }))
      .sort((a, b) => b.createdAtRaw - a.createdAtRaw)
      .slice(0, 40);
    res.json({ success: true, analytics, pickablePhotos: photos });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

function saveGrowthReport(req, res) {
  const { studentId, form: rawForm, existingReportId } = req.body || {};
  const check = authorizeGrowthReportWrite(req.session, studentId);
  if (!check.ok) return res.json({ success: false, message: check.message });
  const form = rawForm || {};
  const periodLabel = String(form.periodLabel || '').trim().slice(0, 120);
  const reportText = sanitizeReportHtml(form.reportText || '');
  // فقط تصاویرِ داخلی (/uploads/…) یا data:image؛ آدرسِ بیرونی = ردیابیِ والدین/نشتِ IP
  const photoUrls = Array.isArray(form.photoUrls) ? form.photoUrls.map((u) => require('../utils/inputs').safeImageRef(u)).filter(Boolean).slice(0, 12) : [];
  const submit = !!form.submit;
  if (!periodLabel) return res.json({ success: false, message: 'عنوان/بازه‌ی گزارش را وارد کنید (مثلاً «آذر ۱۴۰۴»).' });
  if (submit && stripHtmlToText(reportText).length < 20) {
    return res.json({ success: false, message: 'برای ارسال جهت تایید، متن گزارش باید حداقل ۲۰ کاراکتر باشد.' });
  }
  try {
    const now = new Date().toISOString();
    const status = submit ? 'PendingApproval' : 'Draft';
    let existing = existingReportId ? db.find('GrowthReports', (r) => String(r.ReportID) === String(existingReportId)) : null;

    if (existing) {
      if (String(existing.TeacherUserID) !== String(req.session.userId)) {
        return res.json({ success: false, message: 'شما فقط گزارش‌های خودتان را می‌توانید ویرایش کنید.' });
      }
      if (existing.Status === 'Approved') {
        return res.json({ success: false, message: 'این گزارش قبلاً تایید شده و قابل ویرایش نیست.' });
      }
      db.update('GrowthReports', (r) => r.ReportID === existing.ReportID, {
        PeriodLabel: periodLabel, ReportText: reportText, PhotoUrlsJson: JSON.stringify(photoUrls),
        Status: status, SubmittedAt: submit ? now : existing.SubmittedAt,
        ReviewedBy: '', ReviewedAt: '', ReviewNote: '', ParentEditedText: '', ParentEditedAt: ''
      });
      logAction(req.session.userId, req.session.fullName, 'GROWTH_REPORT_UPDATED', `${existing.StudentName} — ${periodLabel}`);
      return res.json({ success: true, message: submit ? 'گزارش برای تایید مدیریت ارسال شد.' : 'پیش‌نویس ذخیره شد.', reportId: existing.ReportID });
    }

    const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
    const studentName = student ? student.FullName : '';
    const classId = studentClassId(studentId);
    const id = newId('GR-');
    db.insert('GrowthReports', {
      ReportID: id, StudentID: studentId, StudentName: studentName, ClassID: classId,
      TeacherUserID: req.session.userId, TeacherName: req.session.fullName || '',
      PeriodLabel: periodLabel, ReportText: reportText, PhotoUrlsJson: JSON.stringify(photoUrls),
      Status: status, CreatedAt: now, SubmittedAt: submit ? now : '',
      ReviewedBy: '', ReviewedAt: '', ReviewNote: '', ParentEditedText: '', ParentEditedAt: ''
    });
    logAction(req.session.userId, req.session.fullName, 'GROWTH_REPORT_CREATED', `${studentName} — ${periodLabel}`);
    res.json({ success: true, message: submit ? 'گزارش برای تایید مدیریت ارسال شد.' : 'پیش‌نویس ذخیره شد.', reportId: id });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

function getMyGrowthReports(req, res) {
  if (!['Teacher', 'Manager', 'Founder'].includes(req.session.role)) {
    return res.json({ success: false, message: 'دسترسی مجاز نیست.', reports: [] });
  }
  try {
    const reports = db.filter('GrowthReports', (r) => String(r.TeacherUserID) === String(req.session.userId))
      .map(mapGrowthReportRow).sort((a, b) => b.createdAtRaw - a.createdAtRaw);
    res.json({ success: true, reports });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, reports: [] });
  }
}

function getGrowthReportsForReview(req, res) {
  if (!['Manager', 'Founder'].includes(req.session.role)) {
    return res.json({ success: false, message: 'دسترسی مجاز نیست.', pending: [], reviewed: [] });
  }
  try {
    const all = db.all('GrowthReports').filter((r) => r.ReportID).map(mapGrowthReportRow);
    const pending = all.filter((r) => r.status === 'PendingApproval').sort((a, b) => a.createdAtRaw - b.createdAtRaw);
    const reviewed = all.filter((r) => r.status !== 'Draft' && r.status !== 'PendingApproval')
      .sort((a, b) => b.createdAtRaw - a.createdAtRaw).slice(0, 40);
    res.json({ success: true, pending, reviewed });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, pending: [], reviewed: [] });
  }
}

function reviewGrowthReport(req, res) {
  if (!['Manager', 'Founder'].includes(req.session.role)) return res.json({ success: false, message: 'دسترسی مجاز نیست.' });
  const { reportId, decision, reviewNote } = req.body || {};
  if (!['Approve', 'Reject'].includes(decision)) return res.json({ success: false, message: 'تصمیم نامعتبر است.' });
  try {
    const report = db.find('GrowthReports', (r) => String(r.ReportID) === String(reportId));
    if (!report) return res.json({ success: false, message: 'گزارش یافت نشد.' });
    if (report.Status !== 'PendingApproval') return res.json({ success: false, message: 'این گزارش در وضعیت «در انتظار تایید» نیست.' });
    const newStatus = decision === 'Approve' ? 'Approved' : 'Rejected';
    db.update('GrowthReports', (r) => r.ReportID === report.ReportID, {
      Status: newStatus, ReviewedBy: req.session.fullName || '', ReviewedAt: new Date().toISOString(),
      ReviewNote: String(reviewNote || '').trim()
    });
    logAction(req.session.userId, req.session.fullName, `GROWTH_REPORT_${newStatus.toUpperCase()}`, reportId);
    res.json({
      success: true,
      message: decision === 'Approve' ? 'گزارش تایید شد و اکنون برای ولی قابل مشاهده و دریافت PDF است.' : 'گزارش رد شد و برای بازبینی به معلم بازگردانده شد.'
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

function getApprovedGrowthReportsForParent(req, res) {
  if (req.session.role !== 'Parent') return res.json({ success: false, message: 'دسترسی مجاز نیست.', reports: [] });
  const { studentId: requestedStudentId } = req.body || {};
  try {
    const { resolveParentStudentId } = require('../utils/parent');
    const studentId = resolveParentStudentId(req.session, requestedStudentId);
    if (!studentId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.', reports: [] });
    const reports = db.filter('GrowthReports', (r) => String(r.StudentID) === String(studentId)
        && ['Approved', 'RevisionRequested'].includes(r.Status))
      .map(mapGrowthReportRow).sort((a, b) => b.createdAtRaw - a.createdAtRaw);
    res.json({ success: true, reports });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, reports: [] });
  }
}

function parentRequestGrowthReportRevision(req, res) {
  if (req.session.role !== 'Parent') return res.json({ success: false, message: 'دسترسی مجاز نیست.' });
  const { reportId, note: rawNote } = req.body || {};
  const note = String(rawNote || '').trim().slice(0, 1000);
  if (!note) return res.json({ success: false, message: 'لطفاً دلیل درخواست بازبینی را بنویسید تا معلم بداند چه چیزی را اصلاح کند.' });
  try {
    const report = db.find('GrowthReports', (r) => String(r.ReportID) === String(reportId));
    if (!report) return res.json({ success: false, message: 'گزارش یافت نشد.' });
    if (!isParentOfStudent(req.session.userId, report.StudentID)) return res.json({ success: false, message: 'این گزارش متعلق به فرزند شما نیست.' });
    if (report.Status !== 'Approved') return res.json({ success: false, message: 'فقط گزارش‌های تاییدشده قابل درخواست بازبینی هستند.' });
    db.update('GrowthReports', (r) => r.ReportID === report.ReportID, {
      Status: 'RevisionRequested',
      ReviewedBy: `${req.session.fullName || 'ولی'} (والد)`, ReviewedAt: new Date().toISOString(), ReviewNote: note
    });
    logAction(req.session.userId, req.session.fullName, 'GROWTH_REPORT_REVISION_REQUESTED', reportId);
    res.json({ success: true, message: 'درخواست بازبینی شما برای معلم ارسال شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/* ============== بارگذاریِ مشترکِ چاپ/PDF ============== */
function loadGrowthReportForPrint(session, reportId) {
  const row = db.find('GrowthReports', (r) => String(r.ReportID) === String(reportId));
  if (!row) return { ok: false, message: 'گزارش یافت نشد.' };
  let report = mapGrowthReportRow(row);
  report = stripHeavyReportPayload(report);

  if (session.role === 'Parent') {
    if (!isParentOfStudent(session.userId, report.studentId)) return { ok: false, message: 'این گزارش متعلق به فرزند شما نیست.' };
    if (!['Approved', 'RevisionRequested'].includes(report.status)) return { ok: false, message: 'این گزارش هنوز توسط مدیریت تایید نشده است.' };
  } else if (session.role === 'Teacher') {
    if (String(report.teacherUserId) !== String(session.userId)) return { ok: false, message: 'شما فقط به گزارش‌های خودتان دسترسی دارید.' };
  }

  const analytics = computeGrowthAnalytics(report.studentId);
  const student = db.find('Students', (s) => String(s.StudentID) === String(report.studentId));
  const studentImageUrl = (student && student.ImageUrl) || '';
  const profile = {
    birthDate: (student && student.BirthDate) || '',
    parentName: (student && student.ParentName) || '',
    className: ''
  };
  const cls = db.find('Classes', (c) => String(c.ClassID) === String(report.classId));
  if (cls) profile.className = cls.ClassName;

  return { ok: true, report, analytics, studentImageUrl, profile };
}

function getGrowthReportPrintData(req, res) {
  const { reportId } = req.body || {};
  try {
    const loaded = loadGrowthReportForPrint(req.session, reportId);
    if (!loaded.ok) return res.json({ success: false, message: loaded.message });
    logAction(req.session.userId, req.session.fullName, 'GROWTH_REPORT_PRINTED', reportId);
    res.json({ success: true, report: loaded.report, analytics: loaded.analytics, studentImageUrl: loaded.studentImageUrl, profile: loaded.profile });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی هنگام آماده‌سازی گزارش: ${err.message}` });
  }
}

/* ============== ساختِ سندِ کارنامه (پورتِ عینیِ GrowthReportPdfServer.gs) ============== */
/** نشانِ روی صفحه برایِ نسخه‌هایِ غیرنهایی (پیش‌نویس/در انتظار/ردشده)؛ والد فقط نسخه‌هایِ تاییدشده را می‌بیند و نشان ندارد */
const UNOFFICIAL_MARKS = {
  Draft: 'پیش‌نویس · غیررسمی',
  PendingApproval: 'در انتظارِ تأیید · غیررسمی',
  Rejected: 'ردشده · غیررسمی'
};
const UNOFFICIAL_CSS = '.gr-wm{position:fixed;top:44%;left:-10%;right:-10%;text-align:center;font-size:58px;font-weight:900;'
  + 'color:rgba(190,60,90,.14);transform:rotate(-24deg);white-space:nowrap;pointer-events:none;z-index:9999;letter-spacing:.02em}';

function buildGrowthReportDocumentHtml(loaded) {
  const inner = buildGrowthReportNarrativeHtmlSrv_(loaded);
  const mark = UNOFFICIAL_MARKS[loaded.report.status];
  const css = getGrowthReportPdfCss_() + (mark ? UNOFFICIAL_CSS : '');
  return wrapDocument(`کارنامه رشد - ${loaded.report.studentName}`, css, (mark ? `<div class="gr-wm">${mark}</div>` : '') + inner);
}

function getGrowthReportPrintHtml(req, res) {
  const { reportId } = req.body || {};
  try {
    const loaded = loadGrowthReportForPrint(req.session, reportId);
    if (!loaded.ok) return res.json({ success: false, message: loaded.message });
    const html = buildGrowthReportDocumentHtml(loaded).replace('</body>', '<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},400)})</script></body>');
    res.json({ success: true, html });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** PDF واقعی (اگر موتورِ PDF در دسترس باشد)، وگرنه HTMLِ قابل‌چاپ — نگاه کنید به src/pdf/engine.js */
async function generateGrowthReportPdfDirect(req, res) {
  const { reportId } = req.body || {};
  try {
    const loaded = loadGrowthReportForPrint(req.session, reportId);
    if (!loaded.ok) return res.json({ success: false, message: loaded.message });
    const doc = await deliverDocument(buildGrowthReportDocumentHtml(loaded), `کارنامه-رشد-${safeFileName(loaded.report.studentName) || reportId}.pdf`);
    logAction(req.session.userId, req.session.fullName, 'GROWTH_REPORT_PDF_DOWNLOADED', reportId);
    res.json({ success: true, ...doc });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی هنگام ساخت PDF: ${err.message}` });
  }
}

/* ============== عملیاتِ گروهی و بازگشت‌پذیر (فقط معلمِ صاحبِ گزارش) ============== */

/** گزارشِ متعلق به همین معلم + بررسیِ فعال‌بودنِ قابلیت و عضویتِ دانش‌آموز در کلاسِ او */
function ownReportOrError(session, reportId) {
  const r = db.find('GrowthReports', (x) => String(x.ReportID) === String(reportId));
  if (!r || String(r.TeacherUserID) !== String(session.userId)) return { ok: false, message: 'گزارش پیدا نشد.' };
  const check = authorizeGrowthReportWrite(session, r.StudentID);
  if (!check.ok) return { ok: false, message: check.message };
  return { ok: true, row: r };
}
function reportIdsFrom(req) {
  const ids = (req.body || {}).reportIds;
  return Array.isArray(ids) ? ids.filter((x) => !!x).slice(0, 100) : [];
}

/** POST /api/growthReport/submitGrowthReportsBulk { reportIds } — پیش‌نویس‌ها را یک‌جا برایِ تاییدِ مدیریت می‌فرستد */
function submitGrowthReportsBulk(req, res) {
  if (!isTeacherLike(req.session)) return res.json({ success: false, message: 'فقط معلم می‌تواند ارسال کند.' });
  const ids = reportIdsFrom(req);
  if (!ids.length) return res.json({ success: false, message: 'کارنامه‌ای انتخاب نشده است.' });
  const submitted = [], failed = [];
  try {
    const now = new Date().toISOString();
    ids.forEach((id) => {
      const o = ownReportOrError(req.session, id);
      if (!o.ok) { failed.push({ id, reason: o.message }); return; }
      if (o.row.Status !== 'Draft') { failed.push({ id, reason: 'فقط پیش‌نویس‌ها را می‌توان ارسال کرد.' }); return; }
      if (stripHtmlToText(o.row.ReportText).length < 20) { failed.push({ id, reason: 'متنِ کارنامه باید حداقل ۲۰ کاراکتر باشد.' }); return; }
      db.update('GrowthReports', (r) => r.ReportID === o.row.ReportID, { Status: 'PendingApproval', SubmittedAt: now, ReviewedBy: '', ReviewedAt: '', ReviewNote: '' });
      submitted.push(id);
    });
    if (submitted.length) logAction(req.session.userId, req.session.fullName, 'GROWTH_REPORT_BULK_SUBMITTED', `${submitted.length} مورد`);
    res.json({ success: submitted.length > 0, submitted, failed, message: submitted.length ? `${submitted.length} کارنامه برایِ تایید ارسال شد.` : 'هیچ کارنامه‌ای ارسال نشد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/growthReport/withdrawGrowthReports { reportIds } — «بازگردانیِ ارسال»: در انتظارِ تایید ← پیش‌نویس */
function withdrawGrowthReports(req, res) {
  if (!isTeacherLike(req.session)) return res.json({ success: false, message: 'دسترسی مجاز نیست.' });
  const ids = reportIdsFrom(req);
  const withdrawn = [], failed = [];
  try {
    ids.forEach((id) => {
      const o = ownReportOrError(req.session, id);
      if (!o.ok) { failed.push({ id, reason: o.message }); return; }
      if (o.row.Status !== 'PendingApproval') { failed.push({ id, reason: 'این کارنامه دیگر در انتظارِ تایید نیست.' }); return; }
      db.update('GrowthReports', (r) => r.ReportID === o.row.ReportID, { Status: 'Draft', SubmittedAt: '' });
      withdrawn.push(id);
    });
    if (withdrawn.length) logAction(req.session.userId, req.session.fullName, 'GROWTH_REPORT_WITHDRAWN', `${withdrawn.length} مورد`);
    res.json({ success: withdrawn.length > 0, withdrawn, failed, message: withdrawn.length ? 'به پیش‌نویس برگشت.' : ((failed[0] && failed[0].reason) || 'انجام نشد.') });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/growthReport/deleteGrowthReportDrafts { reportIds } — فقط پیش‌نویس؛ برایِ «بازگردانیِ» ساختِ خودکار */
function deleteGrowthReportDrafts(req, res) {
  if (!isTeacherLike(req.session)) return res.json({ success: false, message: 'دسترسی مجاز نیست.' });
  const ids = reportIdsFrom(req);
  const deleted = [], failed = [];
  try {
    ids.forEach((id) => {
      const o = ownReportOrError(req.session, id);
      if (!o.ok) { failed.push({ id, reason: o.message }); return; }
      if (o.row.Status !== 'Draft') { failed.push({ id, reason: 'فقط پیش‌نویس قابلِ حذف است.' }); return; }
      db.remove('GrowthReports', (r) => r.ReportID === o.row.ReportID);
      deleted.push(id);
    });
    if (deleted.length) logAction(req.session.userId, req.session.fullName, 'GROWTH_REPORT_DRAFTS_DELETED', `${deleted.length} مورد`);
    res.json({ success: deleted.length > 0, deleted, failed, message: deleted.length ? 'پیش‌نویس‌ها حذف شد.' : ((failed[0] && failed[0].reason) || 'انجام نشد.') });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

module.exports = {
  getSkillCatalog, getGrowthReportAnalytics, saveGrowthReport, getMyGrowthReports,
  getGrowthReportsForReview, reviewGrowthReport, getApprovedGrowthReportsForParent,
  parentRequestGrowthReportRevision, getGrowthReportPrintData, getGrowthReportPrintHtml,
  generateGrowthReportPdfDirect, submitGrowthReportsBulk, withdrawGrowthReports, deleteGrowthReportDrafts,
  _sanitizeReportHtml: sanitizeReportHtml
};
