/**
 * پورتِ ConsentForms.gs — فرم‌های رضایت/مجوز (مثلاً مجوزِ اردو، رضایتِ
 * عکاسی و ...). یک گردشِ کارِ دو مرحله‌ای:
 *   ۱) معلم/مدیر/مؤسس یک فرم می‌سازد (createConsentForm) با یک دامنه‌ی
 *      هدف (همه/یک کلاس/یک دانش‌آموزِ خاص). اگر سازنده Manager/Founder
 *      باشد، فرم بلافاصله «تاییدشده» است؛ اگر Teacher باشد، ابتدا باید
 *      Manager/Founder آن را تایید (approveConsentForm) یا رد
 *      (rejectConsentForm) کند.
 *   ۲) بعد از تایید، والدینِ دانش‌آموزانِ هدف آن را می‌بینند و باید
 *      امضا (signConsentForm) یا رد (declineConsentForm) کنند — با
 *      استفاده از همان امضای دیجیتالِ شخصیِ ذخیره‌شده‌شان (Signatures.gs).
 * وضعیتِ امضا برای هر دانش‌آموز جداگانه ثبت می‌شود (نه فقط برای کل فرم)،
 * چون ولیِ چندفرزنده ممکن است برای هر فرزند تصمیمِ متفاوت بگیرد.
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { teacherOwnClassId, studentClassId } = require('../utils/classHelpers');
const { getParentChildrenList } = require('../utils/parent');
const { dateToClientStr, formatJalaliLongDate } = require('../utils/jalali');
const { getInstitutionStampUrl, getUserSignatureUrl: staffSigUrl, freezeStaff } = require('../utils/signatures');
const { audit, targetsOf, isExpired, isArchived, personalize } = require('../utils/consentHelpers');
const { buildConsentPdf_, buildConsentStatusReportPdf_ } = require('../pdf/consentDoc');
const { deliverDocument } = require('../pdf/deliver');
const { safeFileName, dateLabel } = require('../pdf/helpers');

const STATUS_LABELS = { Pending: 'در انتظارِ تاییدِ مدیریت', Approved: 'تاییدشده — در دسترسِ والدین', Rejected: 'ردشده' };
const DECISION_LABELS = { Signed: 'امضا شد', Declined: 'رد شد', Pending: 'در انتظارِ پاسخ' };

function classNameMap() { return Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName])); }
function getUserSignatureUrl(userId) {
  const row = db.find('Signatures', (s) => String(s.UserID) === String(userId));
  return row ? row.SignatureUrl : '';
}

/** فهرستِ دقیقِ دانش‌آموزهایی که یک (scopeType, scopeId) هدف قرار می‌دهد */
function resolveTargetStudents(scopeType, scopeId) {
  if (scopeType === 'Student') {
    const s = db.find('Students', (x) => String(x.StudentID) === String(scopeId));
    return s ? [s] : [];
  }
  if (scopeType === 'Class') return db.filter('Students', (x) => String(x.ClassID) === String(scopeId) && x.Status === 'Active');
  return db.filter('Students', (x) => x.Status === 'Active'); // All
}

function mapFormRow(row) {
  return {
    id: row.ID, title: row.Title, bodyText: row.BodyText,
    scopeType: row.ScopeType, scopeId: row.ScopeId, scopeLabel: row.ScopeLabel,
    createdByName: row.CreatedByName, createdByRole: row.CreatedByRole, createdAt: row.CreatedAt ? dateToClientStr(row.CreatedAt) : '',
    status: row.Status, statusLabel: STATUS_LABELS[row.Status] || row.Status,
    approvedByName: row.ApprovedByName || '', approvedAt: row.ApprovedAt ? dateToClientStr(row.ApprovedAt) : '',
    rejectionNote: row.RejectionNote || ''
  };
}

/** POST /api/consentForms/getConsentScopeOptions — کلاس‌ها/دانش‌آموزهایی که این کاربر مجاز است هدف بگیرد */
function getConsentScopeOptions(req, res) {
  try {
    const role = req.session.role;
    if (role === 'Teacher') {
      const myClassId = teacherOwnClassId(req.session.linkedId);
      const classes = myClassId ? db.filter('Classes', (c) => c.ClassID === myClassId) : [];
      const students = myClassId ? db.filter('Students', (s) => s.ClassID === myClassId && s.Status === 'Active') : [];
      return res.json({
        success: true, allowAllScope: false,
        classes: classes.map((c) => ({ id: c.ClassID, name: c.ClassName })),
        students: students.map((s) => ({ id: s.StudentID, name: s.FullName, classId: s.ClassID }))
      });
    }
    const classes = db.all('Classes');
    const students = db.filter('Students', (s) => s.Status === 'Active');
    res.json({
      success: true, allowAllScope: true,
      classes: classes.map((c) => ({ id: c.ClassID, name: c.ClassName })),
      students: students.map((s) => ({ id: s.StudentID, name: s.FullName, classId: s.ClassID }))
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/consentForms/createConsentForm  { title, bodyText, scopeType, scopeId } */
function createConsentForm(req, res) {
  const { title, bodyText, scopeType, scopeId } = req.body || {};
  if (!title || !String(title).trim()) return res.json({ success: false, message: 'عنوانِ فرم الزامی است.' });
  if (!bodyText || !String(bodyText).trim()) return res.json({ success: false, message: 'متنِ فرمِ رضایت الزامی است.' });
  if (!['All', 'Class', 'Student'].includes(scopeType)) return res.json({ success: false, message: 'دامنه‌ی هدف نامعتبر است.' });

  const role = req.session.role;
  if (role === 'Teacher') {
    if (scopeType === 'All') return res.json({ success: false, message: 'معلم فقط می‌تواند برای کلاسِ خودش یا یک دانش‌آموزِ خاص فرم بسازد.' });
    const myClassId = teacherOwnClassId(req.session.linkedId);
    if (scopeType === 'Class' && String(scopeId) !== String(myClassId)) return res.json({ success: false, message: 'شما فقط می‌توانید برای کلاسِ خودتان فرم بسازید.' });
    if (scopeType === 'Student' && String(studentClassId(scopeId)) !== String(myClassId)) return res.json({ success: false, message: 'این دانش‌آموز در کلاسِ شما نیست.' });
  }

  try {
    let scopeLabel = 'همه‌ی دانش‌آموزان';
    if (scopeType === 'Class') {
      const c = db.find('Classes', (x) => x.ClassID === scopeId);
      scopeLabel = c ? c.ClassName : '—';
    } else if (scopeType === 'Student') {
      const s = db.find('Students', (x) => x.StudentID === scopeId);
      scopeLabel = s ? s.FullName : '—';
    }
    const isAutoApproved = role === 'Manager' || role === 'Founder';
    const row = {
      ID: newId('CF-'), Title: String(title).trim(), BodyText: String(bodyText).trim(),
      ScopeType: scopeType, ScopeId: scopeType === 'All' ? '' : scopeId, ScopeLabel: scopeLabel,
      CreatedByUserId: req.session.userId, CreatedByName: req.session.fullName, CreatedByRole: role,
      Status: isAutoApproved ? 'Approved' : 'Pending',
      ApprovedByUserId: isAutoApproved ? req.session.userId : '', ApprovedByName: isAutoApproved ? req.session.fullName : '',
      ApprovedAt: isAutoApproved ? new Date().toISOString() : '', RejectionNote: '', CreatedAt: new Date().toISOString()
    };
    db.insert('ConsentForms', row);
    logAction(req.session.userId, req.session.fullName, 'CONSENT_FORM_CREATED', title);
    res.json({ success: true, message: isAutoApproved ? 'فرمِ رضایت ساخته و منتشر شد.' : 'فرمِ رضایت ساخته شد و برای تاییدِ مدیریت ارسال شد.', form: mapFormRow(row) });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/consentForms/listConsentForms  { statusFilter? } */
function listConsentForms(req, res) {
  const { statusFilter } = req.body || {};
  try {
    const role = req.session.role;
    let rows;
    if (role === 'Manager' || role === 'Founder') {
      rows = db.all('ConsentForms');
    } else { // Teacher: فقط فرم‌های خودش
      rows = db.filter('ConsentForms', (f) => String(f.CreatedByUserId) === String(req.session.userId));
    }
    if (statusFilter) rows = rows.filter((f) => f.Status === statusFilter);
    rows = rows.slice().sort((a, b) => (a.CreatedAt < b.CreatedAt ? 1 : -1));

    const out = rows.map((f) => {
      const mapped = mapFormRow(f);
      if (f.Status === 'Approved') {
        const targets = targetsOf(f);
        const sigs = db.filter('ConsentSignatures', (sg) => sg.ConsentFormId === f.ID);
        const signed = sigs.filter((sg) => sg.Decision === 'Signed').length;
        const declined = sigs.filter((sg) => sg.Decision === 'Declined').length;
        mapped.progress = { total: targets.length, signed, declined, pending: Math.max(0, targets.length - signed - declined) };
      }
      return mapped;
    });
    res.json({ success: true, forms: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, forms: [] });
  }
}

/** POST /api/consentForms/approveConsentForm  { formId } — فقط Manager/Founder */
function approveConsentForm(req, res) {
  const { formId } = req.body || {};
  try {
    const form = db.find('ConsentForms', (f) => f.ID === formId);
    if (!form) return res.json({ success: false, message: 'فرم یافت نشد.' });
    if (form.Status === 'Approved') return res.json({ success: false, message: 'این فرم قبلاً تایید شده است.' });
    db.update('ConsentForms', (f) => f.ID === formId, {
      Status: 'Approved', ApprovedByUserId: req.session.userId, ApprovedByName: req.session.fullName, ApprovedAt: new Date().toISOString(), PublishedAt: new Date().toISOString(), RejectionNote: ''
    });
    logAction(req.session.userId, req.session.fullName, 'CONSENT_FORM_APPROVED', form.Title);
    audit(req.session, form, '', 'Approved', '');
    res.json({ success: true, message: 'فرم تایید و برای والدین منتشر شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/consentForms/rejectConsentForm  { formId, rejectionNote } — فقط Manager/Founder */
function rejectConsentForm(req, res) {
  const { formId, rejectionNote } = req.body || {};
  if (!rejectionNote || !String(rejectionNote).trim()) return res.json({ success: false, message: 'دلیلِ رد الزامی است.' });
  try {
    const form = db.find('ConsentForms', (f) => f.ID === formId);
    if (!form) return res.json({ success: false, message: 'فرم یافت نشد.' });
    db.update('ConsentForms', (f) => f.ID === formId, { Status: 'Rejected', RejectionNote: String(rejectionNote).trim() });
    logAction(req.session.userId, req.session.fullName, 'CONSENT_FORM_REJECTED', form.Title);
    audit(req.session, form, '', 'Rejected', String(rejectionNote).trim());
    res.json({ success: true, message: 'فرم رد شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/consentForms/deleteConsentForm  { formId } */
function deleteConsentForm(req, res) {
  const { formId } = req.body || {};
  try {
    const form = db.find('ConsentForms', (f) => f.ID === formId);
    if (!form) return res.json({ success: false, message: 'فرم یافت نشد.' });
    const role = req.session.role;
    if (role === 'Teacher') {
      if (String(form.CreatedByUserId) !== String(req.session.userId)) return res.json({ success: false, message: 'شما فقط می‌توانید فرم‌های خودتان را حذف کنید.' });
      if (form.Status === 'Approved') return res.json({ success: false, message: 'فرمِ تاییدشده را فقط مدیریت می‌تواند حذف کند.' });
    } else if (role !== 'Manager' && role !== 'Founder') {
      return res.json({ success: false, message: 'دسترسیِ لازم را ندارید.' });
    }
    const snapshot = { form, signatures: db.filter('ConsentSignatures', (sg) => sg.ConsentFormId === formId) };
    require('../utils/undoTrash').put('consentForm', formId, req.session.userId, snapshot); // restore فقط از همین نسخه‌ی سمتِ سرور
    db.remove('ConsentForms', (f) => f.ID === formId);
    db.remove('ConsentSignatures', (sg) => sg.ConsentFormId === formId);
    audit(req.session, form, '', 'Deleted', '');
    logAction(req.session.userId, req.session.fullName, 'CONSENT_FORM_DELETED', form.Title);
    res.json({ success: true, message: 'فرم حذف شد.', snapshot });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/consentForms/getConsentFormSigningStatus  { formId } — ریزِ وضعیتِ امضا به‌ازای هر دانش‌آموزِ هدف */
function getConsentFormSigningStatus(req, res) {
  const { formId } = req.body || {};
  try {
    const form = db.find('ConsentForms', (f) => f.ID === formId);
    if (!form) return res.json({ success: false, message: 'فرم یافت نشد.' });
    if (req.session && req.session.role === 'Teacher' && form.CreatedByUserId !== req.session.userId) {
      return res.json({ success: false, message: 'شما فقط به وضعیتِ امضای فرم‌هایی که خودتان ساخته‌اید دسترسی دارید.' });
    }

    const targets = targetsOf(form);
    const sigsByStudent = {};
    db.filter('ConsentSignatures', (sg) => sg.ConsentFormId === formId).forEach((sg) => { sigsByStudent[sg.StudentId] = sg; });

    const rows = targets.map((s) => {
      const sig = sigsByStudent[s.StudentID];
      return {
        studentId: s.StudentID, studentName: s.FullName, className: classNameMap()[s.ClassID] || '—', parentName: s.ParentName || '',
        decision: (sig && sig.Decision) || 'Pending', decisionLabel: DECISION_LABELS[(sig && sig.Decision) || 'Pending'],
        signedByName: sig ? sig.SignedByName : '', signedAt: sig && sig.SignedAt ? dateToClientStr(sig.SignedAt) : '',
        parentNote: sig ? sig.ParentNote || '' : ''
      };
    });
    rows.sort((a, b) => a.studentName.localeCompare(b.studentName, 'fa'));
    const signedCount = rows.filter((r) => r.decision === 'Signed').length;
    const declinedCount = rows.filter((r) => r.decision === 'Declined').length;
    res.json({ success: true, form: mapFormRow(form), rows, signedCount, declinedCount, pendingCount: rows.length - signedCount - declinedCount });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/consentForms/getMyConsentForms — Parent: همه‌ی فرم‌های تاییدشده‌ی مربوط به فرزند(های) او */
function getMyConsentForms(req, res) {
  try {
    const children = getParentChildrenList(req.session.userId).filter((c) => c.status === 'Active');
    const approvedForms = db.filter('ConsentForms', (f) => f.Status === 'Approved' && !isArchived(f));
    const out = [];
    children.forEach((child) => {
      approvedForms.forEach((f) => {
        const targets = targetsOf(f).map((s) => s.StudentID);
        if (targets.indexOf(child.id) === -1) return;
        const sig = db.find('ConsentSignatures', (sg) => sg.ConsentFormId === f.ID && String(sg.StudentId) === String(child.id));
        out.push(Object.assign(mapFormRow(f), {
          studentId: child.id, studentName: child.fullName,
          decision: (sig && sig.Decision) || 'Pending', decisionLabel: DECISION_LABELS[(sig && sig.Decision) || 'Pending'],
          parentNote: sig ? sig.ParentNote || '' : ''
        }));
      });
    });
    out.sort((a, b) => {
      if ((a.decision === 'Pending') !== (b.decision === 'Pending')) return a.decision === 'Pending' ? -1 : 1;
      return (a.createdAt < b.createdAt ? 1 : -1);
    });
    res.json({ success: true, forms: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, forms: [] });
  }
}

/** POST /api/consentForms/getConsentFormDetail  { formId, studentId } — Parent: متنِ کامل + وضعیتِ فعلی برای همان فرزند */
function getConsentFormDetail(req, res) {
  const { formId, studentId } = req.body || {};
  try {
    const form = db.find('ConsentForms', (f) => f.ID === formId && f.Status === 'Approved');
    if (!form) return res.json({ success: false, message: 'فرم یافت نشد یا هنوز منتشر نشده است.' });
    if (req.session.role === 'Parent') {
      const children = getParentChildrenList(req.session.userId).map((c) => c.id);
      if (children.indexOf(studentId) === -1) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });
    }
    const sig = db.find('ConsentSignatures', (sg) => sg.ConsentFormId === formId && String(sg.StudentId) === String(studentId));
    res.json({
      success: true, form: mapFormRow(form),
      decision: (sig && sig.Decision) || 'Pending', signedAt: sig && sig.SignedAt ? dateToClientStr(sig.SignedAt) : '', parentNote: sig ? sig.ParentNote || '' : '',
      mySignatureUrl: getUserSignatureUrl(req.session.userId)
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

function upsertSignature(formId, studentId, session, decision, parentNote, signatureUrl, staffFreeze) {
  const existing = db.find('ConsentSignatures', (sg) => sg.ConsentFormId === formId && String(sg.StudentId) === String(studentId));
  const patch = {
    Decision: decision, SignedByUserId: session.userId, SignedByName: session.fullName,
    SignatureUrlSnapshot: signatureUrl || '', ParentNote: parentNote || '', SignedAt: new Date().toISOString()
  };
  if (staffFreeze) Object.assign(patch, staffFreeze);
  if (existing) db.update('ConsentSignatures', (sg) => sg.ID === existing.ID, patch);
  else db.insert('ConsentSignatures', Object.assign({ ID: newId('CS-'), ConsentFormId: formId, StudentId: studentId }, patch));
}

/** POST /api/consentForms/signConsentForm  { formId, studentId, parentNote? } — فقط Parent */
async function signConsentForm(req, res) {
  const { formId, studentId, parentNote } = req.body || {};
  try {
    const form = db.find('ConsentForms', (f) => f.ID === formId && f.Status === 'Approved');
    if (!form) return res.json({ success: false, message: 'فرم یافت نشد یا هنوز منتشر نشده است.' });
    if (isExpired(form) || isArchived(form)) return res.json({ success: false, message: 'مهلتِ این فرم به پایان رسیده است.' });
    const children = getParentChildrenList(req.session.userId).map((c) => c.id);
    if (children.indexOf(studentId) === -1) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });
    const sigUrl = getUserSignatureUrl(req.session.userId);
    if (!sigUrl) return res.json({ success: false, message: 'ابتدا امضای خود را در «تنظیمات ← امضای دیجیتالِ من» ثبت کنید (کشیدنِ امضا یا آپلودِ عکس).', needsSignatureSetup: true });
    if (targetsOf(form).map((x) => String(x.StudentID)).indexOf(String(studentId)) === -1) {
      return res.json({ success: false, message: 'این رضایت‌نامه شاملِ این دانش‌آموز نمی‌شود.' });
    }
    const frozen = freezeStaff(form.CreatedByUserId);
    upsertSignature(formId, studentId, req.session, 'Signed', parentNote, sigUrl, frozen);
    logAction(req.session.userId, req.session.fullName, 'CONSENT_FORM_SIGNED', `${form.Title} — ${studentId}`);

    // PDFِ رضایت‌نامه‌ی امضاشده برای دانلودِ فوری (مثلِ signConsentForm در ConsentForms.gs)
    let pdf = null;
    try {
      const st = db.find('Students', (x) => String(x.StudentID) === String(studentId));
      const parentUser = st ? db.find('Users', (u) => u.UserID === st.ParentUserID) : null;
      const html = buildConsentPdf_({
        scopeLabel: form.ScopeLabel, createdAt: formatJalaliLongDate(new Date(form.CreatedAt)), createdByName: form.CreatedByName,
        studentName: st ? st.FullName : '—', className: st ? (classNameMap()[st.ClassID] || '—') : '—',
        parentName: st ? st.ParentName : '—', parentNationalId: parentUser ? parentUser.Username : '—',
        bodyText: form.BodyText, note: String(parentNote || '').trim(), signatureUrl: sigUrl, signedDateLabel: formatJalaliLongDate(new Date()),
        staffSignatureUrl: frozen.StaffSignatureSnapshot
      });
      pdf = await deliverDocument(html, `رضایت‌نامه-${safeFileName(form.Title)}-${safeFileName(st ? st.FullName : studentId)}.pdf`);
    } catch (pdfErr) { console.error('[Consent] PDF:', pdfErr.message); }
    res.json({ success: true, message: 'رضایت‌نامه با موفقیت امضا شد.', pdf });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/consentForms/declineConsentForm  { formId, studentId, parentNote } — فقط Parent */
function declineConsentForm(req, res) {
  const { formId, studentId, parentNote } = req.body || {};
  if (!parentNote || !String(parentNote).trim()) return res.json({ success: false, message: 'برای ردِ فرم، ذکرِ دلیل الزامی است.' });
  try {
    const form = db.find('ConsentForms', (f) => f.ID === formId && f.Status === 'Approved');
    if (!form) return res.json({ success: false, message: 'فرم یافت نشد یا هنوز منتشر نشده است.' });
    const children = getParentChildrenList(req.session.userId).map((c) => c.id);
    if (children.indexOf(studentId) === -1) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });
    upsertSignature(formId, studentId, req.session, 'Declined', parentNote, '');
    logAction(req.session.userId, req.session.fullName, 'CONSENT_FORM_DECLINED', form.Title);
    res.json({ success: true, message: 'پاسخِ شما (عدمِ رضایت) ثبت شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/consentForms/generateConsentSigningStatusPdf  { formId } — همان داده‌ی وضعیت، آماده برای چاپ/PDF در مرورگر */
async function generateConsentSigningStatusPdf(req, res) {
  const { formId } = req.body || {};
  try {
    const form = db.find('ConsentForms', (f) => f.ID === formId);
    if (!form) return res.json({ success: false, message: 'فرم یافت نشد.' });
    // دسترسیِ معلم: فقط فرم‌های خودش (مثلِ getConsentFormSigningStatus)
    let captured = null;
    getConsentFormSigningStatus({ body: { formId }, session: req.session }, { json: (o) => { captured = o; } });
    if (!captured || !captured.success) return res.json({ success: false, message: (captured && captured.message) || 'خطا در دریافتِ وضعیت.' });
    const list = captured.rows.map((r) => ({
      fullName: r.studentName, className: r.className, parentName: r.parentName || r.signedByName || '—',
      signed: r.decision === 'Signed', declined: r.decision === 'Declined', decidedAt: r.signedAt ? dateLabel(r.signedAt) : '', note: r.parentNote
    }));
    const html = buildConsentStatusReportPdf_({
      title: form.Title, scopeLabel: form.ScopeLabel, list, signedCount: captured.signedCount, declinedCount: captured.declinedCount,
      pendingCount: captured.pendingCount, generatedAt: formatJalaliLongDate(new Date()), preparedByName: req.session.fullName || ''
    });
    const doc = await deliverDocument(html, `گزارش-امضاها-${safeFileName(form.Title)}.pdf`);
    logAction(req.session.userId, req.session.fullName, 'CONSENT_STATUS_PDF_DOWNLOADED', form.Title);
    res.json({ success: true, ...doc });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی هنگام ساختِ PDF: ${err.message}` });
  }
}

module.exports = {
  getConsentScopeOptions, createConsentForm, listConsentForms, approveConsentForm, rejectConsentForm,
  deleteConsentForm, getConsentFormSigningStatus, getMyConsentForms, getConsentFormDetail,
  signConsentForm, declineConsentForm, generateConsentSigningStatusPdf
};
