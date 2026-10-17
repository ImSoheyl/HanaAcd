/**
 * پورتِ کاملِ ContractPdfServer.gs — صدورِ قراردادِ یکپارچه‌ی ثبت‌نام (PDF)، امضای دیجیتالِ ولی،
 * دانلودِ قرارداد و نمای کلیِ وضعیتِ قراردادها برای مدیر/مؤسس.
 *
 * خروجیِ سندها: { filename, base64 (PDF واقعی؛ اگر موتورِ PDF در دسترس باشد), html (نسخه‌ی قابل‌چاپ) }
 */
const db = require('../db');
const { newId, verifyPassword } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { resolveParentStudentId } = require('../utils/parent');
const { getUserSignatureUrl, getInstitutionStampUrl, freezeStaff, staffAssetsFor } = require('../utils/signatures');
const { getConfiguredSystemUrl } = require('../utils/systemUrl');
const { formatJalaliLongDate } = require('../utils/jalali');
const { INSTITUTION_NAME, safeFileName, shortCode } = require('../pdf/helpers');
const { buildUnifiedContractHtml_ } = require('../pdf/contractDoc');
const { qrDataUri } = require('../pdf/qr');
const { deliverDocument } = require('../pdf/deliver');

/* ---------------- امضای ثبت‌شده‌ی ولی (جدول ContractSignatures) ---------------- */
function getContractParentSign(studentId, contractType) {
  const row = db.find('ContractSignatures', (r) => String(r.StudentID) === String(studentId) && r.ContractType === contractType);
  if (!row) return null;
  return { url: row.SignatureUrlSnapshot, dateLabel: row.SignedAt ? formatJalaliLongDate(new Date(row.SignedAt)) : '' };
}

/** امضای «مؤثر»: نوعِ unified، یا (سازگاری با مدلِ قدیمی) وقتی هر دو سندِ قدیمیِ مالی و کلی امضا شده باشند */
function getEffectiveParentSign(studentId) {
  const unified = getContractParentSign(studentId, 'unified');
  if (unified) return unified;
  const fin = getContractParentSign(studentId, 'financial');
  const gen = getContractParentSign(studentId, 'general');
  if (fin && gen) return fin;
  return null;
}

function upsertContractSignature(studentId, contractType, session, signatureUrl, staffFreeze) {
  const match = (r) => String(r.StudentID) === String(studentId) && r.ContractType === contractType;
  const now = new Date().toISOString();
  const patch = Object.assign({ SignedByUserId: session.userId, SignedByName: session.fullName || '', SignatureUrlSnapshot: signatureUrl, SignedAt: now }, staffFreeze || {});
  if (db.find('ContractSignatures', match)) db.update('ContractSignatures', match, patch);
  else db.insert('ContractSignatures', Object.assign({ ID: newId('CS-'), StudentID: studentId, ContractType: contractType }, patch));
}

/* ---------------- خواندنِ اطلاعاتِ خامِ قرارداد (معادلِ loadContractSourceRows_) ---------------- */
function loadContractSourceRows(studentId) {
  const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
  if (!student) return null;
  const cls = db.find('Classes', (c) => c.ClassID === student.ClassID);
  const parentUser = db.find('Users', (u) => u.UserID === student.ParentUserID);

  const plans = db.filter('InstallmentPlans', (p) => String(p.StudentID) === String(studentId));
  let latestPlan = null;
  plans.forEach((p) => { if (!latestPlan || new Date(p.CreatedAt) > new Date(latestPlan.CreatedAt)) latestPlan = p; });

  let installmentSchedule = null;
  let tuitionTitle = 'شهریه ثبت‌نام'; let tuitionAmount = 0; let preparedByUserId = ''; let preparedByName = INSTITUTION_NAME;

  if (latestPlan) {
    const rows = db.filter('Tuitions', (t) => String(t.StudentID) === String(studentId) && t.BulkChargeId === latestPlan.PlanID)
      .map((t) => {
        preparedByName = t.CreatedBy || preparedByName; preparedByUserId = t.CreatedByUserId || preparedByUserId;
        return { title: t.Title, amount: Number(t.Amount) || 0, dueDate: t.DueDate ? new Date(t.DueDate) : null };
      });
    rows.sort((a, b) => (a.dueDate || 0) - (b.dueDate || 0));
    installmentSchedule = rows.map((r, idx) => ({ seq: idx + 1, title: r.title, amount: r.amount, dueDate: r.dueDate }));
    tuitionTitle = latestPlan.Title; tuitionAmount = Number(latestPlan.TotalAmount) || 0;
  } else {
    db.filter('Tuitions', (t) => String(t.StudentID) === String(studentId) && !t.BulkChargeId).forEach((t) => {
      tuitionTitle = t.Title; tuitionAmount = Number(t.Amount) || 0;
      preparedByName = t.CreatedBy || preparedByName; preparedByUserId = t.CreatedByUserId || preparedByUserId;
    });
  }

  return {
    student, className: cls ? cls.ClassName : '—', parentUsername: parentUser ? parentUser.Username : '—',
    tuitionTitle, tuitionAmount, installmentSchedule, preparedByUserId, preparedByName
  };
}

/**
 * ساختِ سندِ یکپارچه (قرارداد + امضا + صفحه‌ی دسترسی + جدولِ اقساط).
 * opts همان opts در buildEnrollmentContractPdfs_ است؛ خروجی: { contract: {filename, base64, html} }
 */
async function buildEnrollmentContractPdfs(opts, req, buildOpts) {
  const now = new Date();
  const systemUrl = getConfiguredSystemUrl(req);
  const qr = await qrDataUri(systemUrl);
  // امضای طرفِ مؤسسه: اگر ولی امضا کرده، همان نسخه‌ی «منجمد» در لحظه‌ی امضا؛ وگرنه مقدارِ فعلی
  const signedRow = db.find('ContractSignatures', (r) => String(r.StudentID) === String(opts.studentId) && r.ContractType === 'unified')
    || db.find('ContractSignatures', (r) => String(r.StudentID) === String(opts.studentId) && r.ContractType === 'financial');
  const assets = staffAssetsFor('ContractSignatures', signedRow, opts.preparedByUserId,
    (r) => signedRow && r.ID === signedRow.ID);
  const staff = { name: opts.preparedByName, signatureUrl: assets.signatureUrl }; // مهرِ مؤسسه در قرارداد درج نمی‌شود
  let installmentSchedule = null;
  if (opts.installmentSchedule && opts.installmentSchedule.length) {
    installmentSchedule = opts.installmentSchedule.map((it) => ({
      seq: it.seq, title: it.title, amount: it.amount, dueDateLabel: it.dueDate ? formatJalaliLongDate(it.dueDate) : '—'
    }));
  }
  const html = buildUnifiedContractHtml_({
    contractCode: shortCode('QY', opts.studentId, now), contractDate: formatJalaliLongDate(now),
    studentName: opts.studentName, studentNationalId: opts.studentNationalId, className: opts.className,
    parentName: opts.parentName, parentNationalId: opts.parentNationalId, parentPhone: opts.parentPhone,
    tuitionTitle: opts.tuitionTitle, tuitionAmount: opts.tuitionAmount, installmentSchedule,
    credentials: opts.credentials, systemUrl, qrDataUri: qr, preparedByName: opts.preparedByName, staff,
    parentSign: getEffectiveParentSign(opts.studentId)
  });
  const doc = await deliverDocument(html, `قرارداد-ثبت‌نام-${safeFileName(opts.studentName || opts.studentId)}.pdf`, buildOpts);
  return { contract: doc };
}

function optsFromSource(studentId, src) {
  return {
    studentId, studentName: src.student.FullName, studentNationalId: src.student.NationalID, className: src.className,
    parentName: src.student.ParentName, parentNationalId: src.parentUsername, parentPhone: src.student.ParentPhone,
    tuitionTitle: src.tuitionTitle, tuitionAmount: src.tuitionAmount, installmentSchedule: src.installmentSchedule,
    credentials: { username: src.parentUsername, password: null },
    preparedByUserId: src.preparedByUserId, preparedByName: src.preparedByName
  };
}

/** POST /api/contracts/generateStudentContractsPdf  { studentId } — Manager/Founder (صدورِ مجدد) */
async function generateStudentContractsPdf(req, res) {
  const { studentId, initialPassword } = req.body || {};
  if (!studentId) return res.json({ success: false, message: 'دانش‌آموز مشخص نشده است.' });
  try {
    const src = loadContractSourceRows(studentId);
    if (!src) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
    const opts = optsFromSource(studentId, src);
    // فقط پنجره‌ی «بعد از ثبتِ دانش‌آموز» رمزِ اولیه را می‌فرستد تا در برگه‌ی اطلاعاتِ کاربری چاپ شود؛
    // رمز فقط وقتی درج می‌شود که واقعاً با رمزِ فعلیِ حسابِ ولی یکی باشد (متنِ دلخواه هرگز چاپ نمی‌شود).
    if (initialPassword) {
      const parentUser = db.find('Users', (u) => u.UserID === src.student.ParentUserID);
      if (parentUser && (await verifyPassword(initialPassword, parentUser)).ok) opts.credentials.password = String(initialPassword);
    }
    const pdfs = await buildEnrollmentContractPdfs(opts, req);
    logAction(req.session.userId, '', 'ENROLLMENT_CONTRACTS_REISSUED', src.student.FullName);
    res.json({ success: true, contract: pdfs.contract });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی هنگام ساخت قراردادها: ${err.message}` });
  }
}

/** POST /api/contracts/getMyContractsStatus  { studentId? } — Parent */
function getMyContractsStatus(req, res) {
  try {
    const resolvedId = resolveParentStudentId(req.session, (req.body || {}).studentId);
    if (!resolvedId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });
    const src = loadContractSourceRows(resolvedId);
    if (!src) return res.json({ success: false, message: 'اطلاعاتِ دانش‌آموز یافت نشد.' });
    const sign = getEffectiveParentSign(resolvedId);
    res.json({
      success: true, studentId: resolvedId, studentName: src.student.FullName,
      tuitionTitle: src.tuitionTitle, tuitionAmount: src.tuitionAmount,
      hasInstallments: !!(src.installmentSchedule && src.installmentSchedule.length),
      hasMySignature: !!getUserSignatureUrl(req.session.userId),
      contractSigned: !!sign, contractSignedAt: sign ? sign.dateLabel : null
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/contracts/signMyChildContracts  { studentId } — Parent */
async function signMyChildContracts(req, res) {
  const { studentId } = req.body || {};
  if (!studentId) return res.json({ success: false, message: 'دانش‌آموز مشخص نشده است.' });
  try {
    const resolvedId = resolveParentStudentId(req.session, studentId);
    if (!resolvedId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });
    const mySignatureUrl = getUserSignatureUrl(req.session.userId);
    if (!mySignatureUrl) {
      return res.json({ success: false, message: 'ابتدا امضای خود را در «تنظیمات ← امضای دیجیتالِ من» ثبت کنید (کشیدنِ امضا یا آپلودِ عکس).', needsSignatureSetup: true });
    }
    const src = loadContractSourceRows(resolvedId);
    if (!src) return res.json({ success: false, message: 'اطلاعاتِ دانش‌آموز یافت نشد.' });
    upsertContractSignature(resolvedId, 'unified', req.session, mySignatureUrl, freezeStaff(src.preparedByUserId));
    const pdfs = await buildEnrollmentContractPdfs(optsFromSource(resolvedId, src), req);
    logAction(req.session.userId, '', 'CONTRACT_SIGNED_BY_PARENT', src.student.FullName);
    res.json({ success: true, message: 'قرارداد با موفقیت امضا شد. نسخه‌ی نهایی برای دانلود آماده است.', contract: pdfs.contract });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/contracts/downloadMyChildContractsPdf  { studentId } — Parent */
async function downloadMyChildContractsPdf(req, res) {
  const { studentId } = req.body || {};
  if (!studentId) return res.json({ success: false, message: 'دانش‌آموز مشخص نشده است.' });
  try {
    const resolvedId = resolveParentStudentId(req.session, studentId);
    if (!resolvedId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });
    const src = loadContractSourceRows(resolvedId);
    if (!src) return res.json({ success: false, message: 'اطلاعاتِ دانش‌آموز یافت نشد.' });
    const pdfs = await buildEnrollmentContractPdfs(optsFromSource(resolvedId, src), req);
    res.json({ success: true, contract: pdfs.contract });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/contracts/getContractsOverview — Manager/Founder */
function getContractsOverview(req, res) {
  try {
    const classMap = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
    const signMap = {};
    db.all('ContractSignatures').forEach((r) => {
      try {
        const sid = String(r.StudentID); if (!sid) return;
        if (!signMap[sid]) signMap[sid] = {};
        let dateLabel = '';
        if (r.SignedAt) { try { dateLabel = formatJalaliLongDate(new Date(r.SignedAt)); } catch (e) { dateLabel = ''; } }
        signMap[sid][r.ContractType] = { dateLabel };
      } catch (e) { /* ردیفِ خراب */ }
    });
    const tuitionMap = {};
    db.all('Tuitions').forEach((t) => { if (t.StudentID) tuitionMap[String(t.StudentID)] = (tuitionMap[String(t.StudentID)] || 0) + (Number(t.Amount) || 0); });

    let totalActive = 0; let fullySigned = 0; let pending = 0;
    const out = [];
    db.all('Students').forEach((s) => {
      if (!s.StudentID) return;
      const id = String(s.StudentID);
      const sm = signMap[id] || {};
      const eff = sm.unified || ((sm.financial && sm.general) ? sm.financial : null);
      const signed = !!eff;
      if (s.Status === 'Active') { totalActive += 1; if (signed) fullySigned += 1; else pending += 1; }
      out.push({
        id, fullName: s.FullName, nationalId: s.NationalID || '—', classId: s.ClassID, className: classMap[s.ClassID] || '—',
        parentName: s.ParentName, parentPhone: s.ParentPhone, status: s.Status, imageUrl: s.ImageUrl || '',
        tuitionAmount: tuitionMap[id] || 0, contractSigned: signed, contractSignedAt: signed ? eff.dateLabel : null
      });
    });
    res.json({ success: true, students: out, summary: { totalActive, fullySigned, pending } });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, students: [] });
  }
}

module.exports = {
  generateStudentContractsPdf, getMyContractsStatus, signMyChildContracts, downloadMyChildContractsPdf, getContractsOverview,
  // برای استفاده‌ی داخلی (addStudent)
  buildEnrollmentContractPdfs
};
