/**
 * پورتِ Finance.gs — ثبتِ شهریه/پرداخت، مرورِ کلیِ مالی، جزئیاتِ مالیِ هر
 * دانش‌آموز، دیدِ ولی از حساب فرزند(ها)، هزینه‌ها، حقوقِ معلمان، سایرِ
 * درآمدها، و گزارشِ جامعِ حسابداری.
 */
const db = require('../db');
const { parseMoney, clampStr } = require('../utils/inputs');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const {
  parseFinanceDate, dateToClientStr, parseAnyDate, jstr, jshow, jlong, jmonthKey, jmonthLabel, jmonthRange, startOfDay
} = require('../utils/jalali');
const {
  computeStudentBalance, findStudentName, recordPayment, deletePaymentCascade,
  reconcileAllocationsAfterAmountChange, dropOrphanAllocationsForTuition
} = require('../utils/finance');
const { getParentChildrenList, resolveParentStudentId } = require('../utils/parent');
const { buildFinanceOverviewPdfHtml_, buildStudentStatementPdfHtml_ } = require('../pdf/financeDoc');
const { buildSalaryPayslipPdfHtml_ } = require('../pdf/payslipDoc');
const { deliverDocument } = require('../pdf/deliver');
const { safeFileName, docNumber } = require('../pdf/helpers');
const { qrDataUri } = require('../pdf/qr');
const { getConfiguredSystemUrl } = require('../utils/systemUrl');

/* ================= شهریه (Tuitions) ================= */

/** POST /api/finance/addTuitionCharge  { studentId, title, amount, dueDate } */
function addTuitionCharge(req, res) {
  const form = req.body || {};
  if (!form.studentId || !form.title || !form.amount) return res.json({ success: false, message: 'دانش‌آموز، عنوان و مبلغ الزامی است.' });
  const amount = parseMoney(form.amount);
  if (!amount) return res.json({ success: false, message: 'مبلغ وارد شده معتبر نیست.' });

  const studentName = findStudentName(form.studentId);
  if (!studentName) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });

  db.insert('Tuitions', {
    TuitionID: newId('TU-'), StudentID: form.studentId, Title: clampStr(String(form.title), 200), Amount: amount,
    DueDate: parseFinanceDate(form.dueDate, false) ? startOfDay(parseFinanceDate(form.dueDate, false)).toISOString() : '',
    CreatedAt: new Date().toISOString(), CreatedBy: req.session.fullName || '', CreatedByUserId: req.session.userId, BulkChargeId: '',
    PlanID: '', InstallmentNo: 0, Category: clampStr(form.category, 60), Note: clampStr(form.note, 1000)
  });
  logAction(req.session.userId, '', 'TUITION_ADDED', `${studentName} — ${String(form.title).trim()} — ${amount}`);
  res.json({ success: true, message: 'شهریه با موفقیت ثبت شد.' });
}

/** POST /api/finance/updateTuitionCharge  { tuitionId, title, amount, dueDate } */
function updateTuitionCharge(req, res) {
  const { tuitionId, title, amount: rawAmount, dueDate } = req.body || {};
  if (!title || !rawAmount) return res.json({ success: false, message: 'عنوان و مبلغ الزامی است.' });
  const amount = parseMoney(rawAmount);
  if (!amount) return res.json({ success: false, message: 'مبلغ وارد شده معتبر نیست.' });

  const row = db.find('Tuitions', (r) => r.TuitionID === tuitionId);
  if (!row) return res.json({ success: false, message: 'ردیف یافت نشد.' });

  db.update('Tuitions', (r) => r.TuitionID === tuitionId, {
    Title: clampStr(String(title), 200), Amount: amount,
    DueDate: parseFinanceDate(dueDate, false) ? startOfDay(parseFinanceDate(dueDate, false)).toISOString() : ''
  });
  logAction(req.session.userId, '', 'TUITION_UPDATED', `${tuitionId} — ${String(title).trim()} — ${amount}`);
  res.json({ success: true, message: 'ردیف شهریه ویرایش شد.' });
}

/** POST /api/finance/deleteTuitionCharge  { tuitionId } */
function deleteTuitionCharge(req, res) {
  const { tuitionId } = req.body || {};
  const row = db.find('Tuitions', (r) => r.TuitionID === tuitionId);
  if (!row) return res.json({ success: false, message: 'ردیف یافت نشد.' });

  db.remove('Tuitions', (r) => r.TuitionID === tuitionId);
  dropOrphanAllocationsForTuition(tuitionId);
  logAction(req.session.userId, '', 'TUITION_DELETED', tuitionId);
  res.json({ success: true, message: 'ردیف شهریه حذف شد.' });
}

/* ================= پرداخت (Payments) ================= */

/**
 * POST /api/finance/addPayment
 * { studentId, amount, date (شمسی «1405/07/15»)، method, note, reference, allocations?: [{tuitionId, amount}] }
 * اگر allocations داده شود، مبلغ صریحاً روی همان اقساط می‌نشیند؛ باقی (اگر بود) FIFO می‌شود.
 */
function addPayment(req, res) {
  const form = req.body || {};
  if (!form.studentId || !form.amount) return res.json({ success: false, message: 'دانش‌آموز و مبلغ پرداخت الزامی است.' });
  const studentName = findStudentName(form.studentId);
  if (!studentName) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
  if (form.date && !parseAnyDate(form.date)) return res.json({ success: false, message: 'تاریخ پرداخت معتبر نیست (نمونه: ۱۴۰۵/۰۷/۱۵).' });

  const r = recordPayment(form.studentId, {
    amount: form.amount, date: form.date, method: form.method, note: form.note, reference: form.reference,
    recordedBy: req.session.fullName || '', allocations: form.allocations
  });
  if (!r.ok) return res.json({ success: false, message: r.message });
  logAction(req.session.userId, '', 'PAYMENT_RECORDED', `${studentName} — ${r.payment.Amount} — ${r.payment.Method}`);
  res.json({ success: true, message: 'پرداخت با موفقیت ثبت شد.', paymentId: r.payment.PaymentID });
}

/** POST /api/finance/updatePayment  { paymentId, amount, date, method, note, reference } */
function updatePayment(req, res) {
  const { paymentId, amount: rawAmount, date, method, note, reference } = req.body || {};
  if (!rawAmount) return res.json({ success: false, message: 'مبلغ پرداخت الزامی است.' });
  const amount = parseMoney(rawAmount);
  if (!amount) return res.json({ success: false, message: 'مبلغ وارد شده معتبر نیست.' });

  const row = db.find('Payments', (r) => r.PaymentID === paymentId);
  if (!row) return res.json({ success: false, message: 'ردیف یافت نشد.' });
  if (date && !parseAnyDate(date)) return res.json({ success: false, message: 'تاریخ پرداخت معتبر نیست.' });

  const patch = { Amount: amount, Note: clampStr(note, 1000) };
  if (date) patch.Date = parseAnyDate(date).toISOString();
  if (method) patch.Method = clampStr(method, 40);
  if (reference !== undefined) patch.Reference = clampStr(reference, 100);
  db.update('Payments', (r) => r.PaymentID === paymentId, patch);
  reconcileAllocationsAfterAmountChange(paymentId, patch.Amount);
  logAction(req.session.userId, '', 'PAYMENT_UPDATED', `${paymentId} — ${amount}`);
  res.json({ success: true, message: 'ردیف پرداخت ویرایش شد.' });
}

/** POST /api/finance/deletePayment  { paymentId } */
function deletePayment(req, res) {
  const { paymentId } = req.body || {};
  const row = db.find('Payments', (r) => r.PaymentID === paymentId);
  if (!row) return res.json({ success: false, message: 'ردیف یافت نشد.' });

  // اگر این پرداخت از یک «درخواست پرداخت» تایید شده بود، درخواست به حالتِ رد برمی‌گردد تا دوباره شمرده نشود
  db.update('PaymentRequests', (q) => q.LinkedPaymentId === paymentId, { LinkedPaymentId: '', Status: 'Rejected', ReviewNote: 'پرداختِ متصل توسط مدیریت حذف شد.' });
  deletePaymentCascade(paymentId);
  logAction(req.session.userId, '', 'PAYMENT_DELETED', paymentId);
  res.json({ success: true, message: 'ردیف پرداخت حذف شد.' });
}

/* ================= مرورِ کلی و جزئیات ================= */

/** POST /api/finance/getFinanceOverview — Manager/Founder: وضعیتِ مالیِ همه‌ی دانش‌آموزانِ فعال + جمعِ کل */
function buildFinanceOverview() {
  try {
    const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
    const chargeTotals = {}; const paidTotals = {};
    db.all('Tuitions').forEach((r) => { if (r.StudentID) chargeTotals[r.StudentID] = (chargeTotals[r.StudentID] || 0) + (Number(r.Amount) || 0); });
    db.all('Payments').forEach((r) => { if (r.StudentID) paidTotals[r.StudentID] = (paidTotals[r.StudentID] || 0) + (Number(r.Amount) || 0); });

    let sumCharged = 0; let sumPaid = 0; let debtCount = 0;
    const out = db.filter('Students', (s) => s.Status === 'Active').map((s) => {
      const totalCharged = chargeTotals[s.StudentID] || 0;
      const totalPaid = paidTotals[s.StudentID] || 0;
      const balance = totalCharged - totalPaid;
      let status = 'no-charge';
      if (totalCharged > 0) { status = balance <= 0 ? 'paid' : (totalPaid > 0 ? 'partial' : 'debt'); }
      if (status === 'debt' || status === 'partial') debtCount += 1;
      sumCharged += totalCharged; sumPaid += totalPaid;
      return {
        id: s.StudentID, fullName: s.FullName, className: classNameById[s.ClassID] || '—',
        parentName: s.ParentName, parentPhone: s.ParentPhone, totalCharged, totalPaid, balance, status
      };
    }).sort((a, b) => b.balance - a.balance);

    return { success: true, students: out, summary: { totalCharged: sumCharged, totalPaid: sumPaid, totalOutstanding: sumCharged - sumPaid, debtCount } };
  } catch (err) {
    return { success: false, message: err.message, students: [] };
  }
}

function getFinanceOverview(req, res) { res.json(buildFinanceOverview()); }

/** POST /api/finance/getStudentFinanceDetail  { studentId } — Manager/Founder */
function buildStudentFinanceDetail(studentId) {
  const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
  const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
  if (!student) return { success: false, message: 'دانش‌آموز یافت نشد.' };
  try {
    const fin = computeStudentBalance(studentId);
    return { success: true, studentId, studentName: student.FullName, className: classNameById[student.ClassID] || '—', ...fin };
  } catch (err) {
    return { success: false, message: `خطای سیستمی: ${err.message}` };
  }
}
function getStudentFinanceDetail(req, res) { res.json(buildStudentFinanceDetail((req.body || {}).studentId)); }

/* ================= PDFهای مالی (پورتِ FinancePdfServer.gs) ================= */

/** POST /api/finance/generateFinanceOverviewPdf — Manager/Founder */
async function generateFinanceOverviewPdf(req, res) {
  try {
    const overview = buildFinanceOverview();
    if (!overview.success) return res.json({ success: false, message: overview.message || 'خطا در دریافت اطلاعات مالی.' });
    const html = buildFinanceOverviewPdfHtml_(overview.students, overview.summary, req.session.fullName);
    const doc = await deliverDocument(html, 'گزارش-مالی-کلی.pdf');
    logAction(req.session.userId, '', 'FINANCE_OVERVIEW_PDF_DOWNLOADED', '');
    res.json({ success: true, ...doc });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی هنگام ساخت PDF: ${err.message}` });
  }
}

/** POST /api/finance/generateStudentStatementPdf  { studentId } — Manager/Founder */
async function generateStudentStatementPdf(req, res) {
  const { studentId } = req.body || {};
  try {
    const detail = buildStudentFinanceDetail(studentId);
    if (!detail.success) return res.json({ success: false, message: detail.message || 'خطا در دریافت اطلاعات مالی دانش‌آموز.' });
    const html = buildStudentStatementPdfHtml_(detail);
    const doc = await deliverDocument(html, `صورت‌حساب-${safeFileName(detail.studentName) || studentId}.pdf`);
    logAction(req.session.userId, '', 'STUDENT_STATEMENT_PDF_DOWNLOADED', studentId);
    res.json({ success: true, ...doc });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی هنگام ساخت PDF: ${err.message}` });
  }
}

/** POST /api/finance/getMyChildrenFinanceSummary  { detailStudentId? } — Parent */
function getMyChildrenFinanceSummary(req, res) {
  const { detailStudentId } = req.body || {};
  try {
    const children = getParentChildrenList(req.session.userId).filter((c) => c.status === 'Active');
    if (!children.length) return res.json({ success: false, message: 'حساب شما به هیچ پرونده‌ی دانش‌آموزِ فعالی متصل نیست.' });

    const chargeTotals = {}; const paidTotals = {};
    db.all('Tuitions').forEach((r) => { if (r.StudentID) chargeTotals[r.StudentID] = (chargeTotals[r.StudentID] || 0) + (Number(r.Amount) || 0); });
    db.all('Payments').forEach((r) => { if (r.StudentID) paidTotals[r.StudentID] = (paidTotals[r.StudentID] || 0) + (Number(r.Amount) || 0); });

    let famCharged = 0; let famPaid = 0; let famDebt = 0;
    const childrenOut = children.map((c) => {
      const charged = chargeTotals[c.id] || 0;
      const paid = paidTotals[c.id] || 0;
      const balance = charged - paid;
      const status = charged > 0 ? (balance <= 0 ? 'paid' : (paid > 0 ? 'partial' : 'debt')) : 'no-charge';
      famCharged += charged; famPaid += paid; famDebt += Math.max(balance, 0);
      return { id: c.id, fullName: c.fullName, className: c.className, imageUrl: c.imageUrl, totalCharged: charged, totalPaid: paid, balance, status };
    });

    const targetId = (detailStudentId && childrenOut.some((c) => c.id === detailStudentId)) ? detailStudentId : childrenOut[0].id;
    const detail = computeStudentBalance(targetId);
    detail.studentId = targetId;

    res.json({ success: true, children: childrenOut, family: { totalCharged: famCharged, totalPaid: famPaid, totalDebt: famDebt, childCount: childrenOut.length }, detail });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/finance/getMyChildFinance  { studentId? } — Parent */
function getMyChildFinance(req, res) {
  const { studentId: requested } = req.body || {};
  try {
    const studentId = resolveParentStudentId(req.session, requested);
    if (!studentId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست یا حساب شما به هیچ پرونده‌ی دانش‌آموزی متصل نیست.' });
    const fin = computeStudentBalance(studentId);
    res.json({ success: true, ...fin });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/* ================= ابزارِ مشترکِ هزینه/درآمد/حقوق ================= */

const EXPENSE_CATEGORIES = ['اجاره و قبوض', 'تغذیه و پذیرایی', 'لوازم آموزشی و کاردستی', 'نظافت و بهداشت', 'تعمیر و نگهداری', 'تبلیغات و بازاریابی', 'حمل‌ونقل و سرویس', 'خدمات و پیمانکاران', 'مالیات و بیمه', 'سایر'];
const INCOME_CATEGORIES = ['کلاس‌های فوق‌برنامه', 'اردو و رویداد', 'فروش کتاب و لوازم', 'اجاره‌ی فضا', 'کمک و حمایت مالی', 'سود بانکی', 'سایر'];
const PAY_METHODS = ['نقدی', 'کارت به کارت', 'انتقال بانکی', 'چک', 'آنلاین'];

const rowTs = (r) => { const d = parseAnyDate(r.Date); return d ? d.getTime() : 0; };

/** فیلترِ مشترکِ لیست‌ها: monthKey «1405/07»، category، q (جست‌وجو در عنوان/توضیح/طرفِ حساب) */
function filterRows(rows, q, textCols) {
  const range = q.monthKey ? jmonthRange(q.monthKey) : null;
  const needle = String(q.q || '').trim().toLowerCase();
  return rows.filter((r) => {
    if (range) { const t = rowTs(r); if (t < range.from.getTime() || t > range.to.getTime() + 86399999) return false; }
    if (q.category && q.category !== 'all' && r.Category !== q.category) return false;
    if (needle) { const hay = textCols.map((c) => r[c] || '').join(' ').toLowerCase(); if (hay.indexOf(needle) === -1) return false; }
    return true;
  });
}
function sumBy(rows, keyFn) {
  const m = {};
  rows.forEach((r) => { const k = keyFn(r); m[k] = (m[k] || 0) + (Number(r.Amount) || 0); });
  return Object.keys(m).map((k) => ({ key: k, amount: m[k] })).sort((a, b) => b.amount - a.amount);
}
function checkDateOrFail(res, date) {
  if (date && !parseAnyDate(date)) { res.json({ success: false, message: 'تاریخ معتبر نیست (نمونه: ۱۴۰۵/۰۷/۱۵).' }); return false; }
  return true;
}

/* ================= هزینه‌ها (Expenses) ================= */

function addExpense(req, res) {
  const form = req.body || {};
  if (!form.title || !form.amount) return res.json({ success: false, message: 'عنوان و مبلغ الزامی است.' });
  const amount = parseMoney(form.amount);
  if (!amount) return res.json({ success: false, message: 'مبلغ وارد شده معتبر نیست.' });
  if (!checkDateOrFail(res, form.date)) return undefined;

  db.insert('Expenses', {
    ExpenseID: newId('EX-'), Title: String(form.title).trim(), Category: form.category || 'سایر', Amount: amount,
    Date: (parseAnyDate(form.date) || new Date()).toISOString(), Note: form.note || '', RecordedBy: req.session.fullName || '', CreatedAt: new Date().toISOString(),
    Payee: String(form.payee || '').trim(), PayMethod: form.payMethod || '', Reference: String(form.reference || '').trim()
  });
  logAction(req.session.userId, '', 'EXPENSE_ADDED', `${String(form.title).trim()} — ${amount}`);
  return res.json({ success: true, message: 'هزینه با موفقیت ثبت شد.' });
}

function updateExpense(req, res) {
  const { expenseId, title, amount: rawAmount, category, date, note, payee, payMethod, reference } = req.body || {};
  if (!title || !rawAmount) return res.json({ success: false, message: 'عنوان و مبلغ الزامی است.' });
  const amount = parseMoney(rawAmount);
  if (!amount) return res.json({ success: false, message: 'مبلغ وارد شده معتبر نیست.' });
  const row = db.find('Expenses', (r) => r.ExpenseID === expenseId);
  if (!row) return res.json({ success: false, message: 'ردیف یافت نشد.' });
  if (!checkDateOrFail(res, date)) return undefined;

  const patch = { Title: String(title).trim(), Category: category || row.Category, Amount: amount, Note: note || '' };
  if (date) patch.Date = parseAnyDate(date).toISOString();
  if (payee !== undefined) patch.Payee = String(payee || '').trim();
  if (payMethod !== undefined) patch.PayMethod = payMethod || '';
  if (reference !== undefined) patch.Reference = String(reference || '').trim();
  db.update('Expenses', (r) => r.ExpenseID === expenseId, patch);
  logAction(req.session.userId, '', 'EXPENSE_UPDATED', `${expenseId} — ${amount}`);
  return res.json({ success: true, message: 'هزینه ویرایش شد.' });
}

function deleteExpense(req, res) {
  const { expenseId } = req.body || {};
  const row = db.find('Expenses', (r) => r.ExpenseID === expenseId);
  if (!row) return res.json({ success: false, message: 'ردیف یافت نشد.' });
  db.remove('Expenses', (r) => r.ExpenseID === expenseId);
  logAction(req.session.userId, '', 'EXPENSE_DELETED', expenseId);
  return res.json({ success: true, message: 'هزینه حذف شد.' });
}

/** POST /api/finance/getExpensesList  { monthKey?, category?, q? } */
function getExpensesList(req, res) {
  try {
    const q = req.body || {};
    const rows = filterRows(db.all('Expenses'), q, ['Title', 'Note', 'Payee', 'Category', 'Reference']).sort((a, b) => rowTs(b) - rowTs(a));
    const out = rows.map((r) => ({
      id: r.ExpenseID, title: r.Title, category: r.Category, amount: Number(r.Amount) || 0,
      date: dateToClientStr(r.Date), dateJ: jstr(r.Date), note: r.Note, recordedBy: r.RecordedBy,
      payee: r.Payee || '', payMethod: r.PayMethod || '', reference: r.Reference || ''
    }));
    res.json({
      success: true, expenses: out, total: out.reduce((s, e) => s + e.amount, 0), count: out.length,
      byCategory: sumBy(rows, (r) => r.Category || 'سایر').map((x) => ({ category: x.key, amount: x.amount })),
      categories: EXPENSE_CATEGORIES, payMethods: PAY_METHODS
    });
  } catch (err) {
    res.json({ success: false, message: err.message, expenses: [] });
  }
}

/* ================= حقوقِ معلمان و مدیران (Salaries) ================= */

/** طرفِ حساب را پیدا می‌کند: Teacher (جدول Teachers) یا Manager (Users با نقشِ Manager) */
function resolvePayee(type, id) {
  if (type === 'Manager') {
    const u = db.find('Users', (x) => x.UserID === id && x.Role === 'Manager');
    return u ? { type, id: u.UserID, name: u.FullName } : null;
  }
  const t = db.find('Teachers', (x) => x.TeacherID === id);
  return t ? { type: 'Teacher', id: t.TeacherID, name: t.FullName } : null;
}
function normMonthKey(v) {
  if (!v) return jmonthKey(new Date());
  const d = parseAnyDate(String(v).length <= 7 ? `${v}/01` : v);
  return d ? jmonthKey(d) : jmonthKey(new Date());
}

/**
 * POST /api/finance/addSalaryPayment
 * { payeeType:'Teacher'|'Manager', payeeId (یا teacherId قدیمی)، baseAmount|amount, bonus, deduction,
 *   forMonth «1405/07», date، method، reference، note }
 */
function addSalaryPayment(req, res) {
  const form = req.body || {};
  const payeeType = form.payeeType === 'Manager' ? 'Manager' : 'Teacher';
  const payeeId = form.payeeId || form.teacherId;
  if (!payeeId) return res.json({ success: false, message: 'فردِ دریافت‌کننده را انتخاب کنید.' });
  const base = parseMoney(form.baseAmount != null && form.baseAmount !== '' ? form.baseAmount : form.amount) || 0;
  const bonus = parseMoney(form.bonus == null || form.bonus === '' ? 0 : form.bonus, { allowZero: true }); const deduction = parseMoney(form.deduction == null || form.deduction === '' ? 0 : form.deduction, { allowZero: true });
  if (bonus === null || deduction === null) return res.json({ success: false, message: 'مبلغِ پاداش/کسورات معتبر نیست.' });
  const net = base + bonus - deduction;
  if (!base || base <= 0 || net <= 0) return res.json({ success: false, message: 'مبلغِ حقوق معتبر نیست.' });
  const payee = resolvePayee(payeeType, payeeId);
  if (!payee) return res.json({ success: false, message: payeeType === 'Manager' ? 'مدیر یافت نشد.' : 'معلم یافت نشد.' });
  if (!checkDateOrFail(res, form.date)) return undefined;

  db.insert('Salaries', {
    SalaryID: newId('SL-'), TeacherID: payee.type === 'Teacher' ? payee.id : '', TeacherName: payee.name, Amount: net,
    ForMonth: normMonthKey(form.forMonth), Date: (parseAnyDate(form.date) || new Date()).toISOString(), Note: form.note || '',
    RecordedBy: req.session.fullName || '', CreatedAt: new Date().toISOString(),
    PayeeType: payee.type, PayeeID: payee.id, BaseAmount: base, Bonus: bonus, Deduction: deduction,
    Method: form.method || '', Reference: String(form.reference || '').trim()
  });
  logAction(req.session.userId, '', 'SALARY_PAID', `${payee.name} — ${net}`);
  return res.json({ success: true, message: 'حقوق با موفقیت ثبت شد.' });
}

function updateSalaryPayment(req, res) {
  const { salaryId, baseAmount, amount: rawAmount, bonus, deduction, forMonth, note, date, method, reference } = req.body || {};
  const row = db.find('Salaries', (r) => r.SalaryID === salaryId);
  if (!row) return res.json({ success: false, message: 'ردیف یافت نشد.' });
  const base = parseMoney(baseAmount != null && baseAmount !== '' ? baseAmount : rawAmount) || 0;
  const b = parseMoney(bonus == null || bonus === '' ? 0 : bonus, { allowZero: true }); const d = parseMoney(deduction == null || deduction === '' ? 0 : deduction, { allowZero: true });
  if (b === null || d === null) return res.json({ success: false, message: 'مبلغِ پاداش/کسورات معتبر نیست.' });
  if (!base || base <= 0 || base + b - d <= 0) return res.json({ success: false, message: 'مبلغِ حقوق معتبر نیست.' });
  if (!checkDateOrFail(res, date)) return undefined;

  const patch = { Amount: base + b - d, BaseAmount: base, Bonus: b, Deduction: d, Note: note || '' };
  if (forMonth) patch.ForMonth = normMonthKey(forMonth);
  if (date) patch.Date = parseAnyDate(date).toISOString();
  if (method !== undefined) patch.Method = method || '';
  if (reference !== undefined) patch.Reference = String(reference || '').trim();
  db.update('Salaries', (r) => r.SalaryID === salaryId, patch);
  logAction(req.session.userId, '', 'SALARY_UPDATED', `${salaryId} — ${patch.Amount}`);
  return res.json({ success: true, message: 'ردیف حقوق ویرایش شد.' });
}

function deleteSalaryPayment(req, res) {
  const { salaryId } = req.body || {};
  const row = db.find('Salaries', (r) => r.SalaryID === salaryId);
  if (!row) return res.json({ success: false, message: 'ردیف یافت نشد.' });
  db.remove('Salaries', (r) => r.SalaryID === salaryId);
  logAction(req.session.userId, '', 'SALARY_DELETED', salaryId);
  return res.json({ success: true, message: 'ردیف حقوق حذف شد.' });
}

const salaryPayeeType = (r) => r.PayeeType || 'Teacher';
const salaryPayeeId = (r) => r.PayeeID || r.TeacherID || '';
function mapSalary(r) {
  return {
    id: r.SalaryID, payeeType: salaryPayeeType(r), payeeId: salaryPayeeId(r), teacherId: r.TeacherID, teacherName: r.TeacherName, payeeName: r.TeacherName,
    amount: Number(r.Amount) || 0, baseAmount: Number(r.BaseAmount) || Number(r.Amount) || 0, bonus: Number(r.Bonus) || 0, deduction: Number(r.Deduction) || 0,
    forMonth: r.ForMonth, forMonthLabel: /^\d{4}\/\d{1,2}$/.test(r.ForMonth || '') ? jmonthLabel(r.ForMonth) : (r.ForMonth || ''),
    date: dateToClientStr(r.Date), dateJ: jstr(r.Date), note: r.Note, recordedBy: r.RecordedBy, method: r.Method || '', reference: r.Reference || ''
  };
}

/** POST /api/finance/getSalariesList  { payeeType?, payeeId?, monthKey? (بر اساسِ ماهِ حقوق) } */
function getSalariesList(req, res) {
  try {
    const q = req.body || {};
    let rows = db.all('Salaries');
    if (q.payeeType) rows = rows.filter((r) => salaryPayeeType(r) === q.payeeType);
    if (q.payeeId) rows = rows.filter((r) => salaryPayeeId(r) === q.payeeId);
    if (q.monthKey) rows = rows.filter((r) => r.ForMonth === q.monthKey);
    rows = rows.slice().sort((a, b) => rowTs(b) - rowTs(a));
    const out = rows.map(mapSalary);
    res.json({ success: true, salaries: out, total: out.reduce((s, r) => s + r.amount, 0) });
  } catch (err) {
    res.json({ success: false, message: err.message, salaries: [] });
  }
}

function getTeachersForSalaryForm(req, res) {
  const out = db.all('Teachers').map((t) => ({ id: t.TeacherID, fullName: t.FullName, status: t.Status }));
  const managers = db.filter('Users', (u) => u.Role === 'Manager').map((u) => ({ id: u.UserID, fullName: u.FullName, status: u.Status }));
  res.json({ success: true, teachers: out, managers });
}

/**
 * POST /api/finance/getPayrollBoard  { payeeType:'Teacher'|'Manager', monthKey? }
 * برای هر نفر: حقوقِ توافقی (از StaffProfiles)، پرداخت‌شده در آن ماه، مانده و وضعیت.
 */
function getPayrollBoard(req, res) {
  try {
    const payeeType = (req.body || {}).payeeType === 'Manager' ? 'Manager' : 'Teacher';
    const monthKey = normMonthKey((req.body || {}).monthKey);
    const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
    const people = payeeType === 'Manager'
      ? db.filter('Users', (u) => u.Role === 'Manager').map((u) => ({ id: u.UserID, name: u.FullName, status: u.Status, imageUrl: u.ProfileImageUrl || '', sub: 'مدیر' }))
      : db.all('Teachers').map((t) => ({ id: t.TeacherID, name: t.FullName, status: t.Status, imageUrl: t.ImageUrl || '', sub: classNameById[t.ClassID] || t.Specialty || '' }));
    const profiles = db.filter('StaffProfiles', (p) => p.PayeeType === payeeType);
    const pay = db.filter('Salaries', (r) => salaryPayeeType(r) === payeeType && r.ForMonth === monthKey);

    let expected = 0; let paidTotal = 0; let paidCount = 0; let unpaidCount = 0;
    const rows = people.filter((p) => p.status === 'Active').map((p) => {
      const prof = profiles.find((x) => x.PayeeID === p.id) || {};
      const monthly = Number(prof.MonthlySalary) || 0;
      const mine = pay.filter((r) => salaryPayeeId(r) === p.id).sort((a, b) => rowTs(b) - rowTs(a));
      const paid = mine.reduce((s, r) => s + (Number(r.Amount) || 0), 0);
      const remaining = Math.max(0, monthly - paid);
      let status = 'nosalary';
      if (monthly > 0) status = paid >= monthly ? 'paid' : (paid > 0 ? 'partial' : 'unpaid');
      else if (paid > 0) status = 'paid';
      expected += monthly; paidTotal += paid;
      if (status === 'paid') paidCount += 1; else if (status === 'unpaid' || status === 'partial') unpaidCount += 1;
      return {
        id: p.id, name: p.name, imageUrl: p.imageUrl, sub: p.sub, monthlySalary: monthly, payDay: Number(prof.PayDay) || 0, paid, remaining, status,
        lastPaidJ: mine[0] ? jstr(mine[0].Date) : '', paymentsCount: mine.length, bank: prof.BankName || '', sheba: prof.Sheba || ''
      };
    });
    res.json({
      success: true, payeeType, monthKey, monthLabel: jmonthLabel(monthKey), rows,
      summary: { expected, paid: paidTotal, remaining: Math.max(0, expected - paidTotal), paidCount, unpaidCount }
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/* ================= فیشِ حقوقیِ PDF (معلم/مدیر) ================= */

/** داده‌ی لازم برایِ ساختِ فیشِ حقوقی از رویِ یک ردیفِ Salaries؛ خروجی: {ok,data|message} */
function buildSalarySlipData(salaryRow, req) {
  const payeeType = salaryPayeeType(salaryRow);
  const payeeId = salaryPayeeId(salaryRow);
  const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
  let roleSub = payeeType === 'Manager' ? 'مدیر' : '';
  if (payeeType === 'Teacher') {
    const t = db.find('Teachers', (x) => x.TeacherID === payeeId);
    if (t) roleSub = classNameById[t.ClassID] || t.Specialty || 'معلم';
  }
  const prof = db.find('StaffProfiles', (p) => p.PayeeType === payeeType && p.PayeeID === payeeId) || {};
  const net = Number(salaryRow.Amount) || 0;
  const base = Number(salaryRow.BaseAmount) || net;
  const bonus = Number(salaryRow.Bonus) || 0;
  const deduction = Number(salaryRow.Deduction) || 0;
  const docNo = docNumber('PAY', salaryRow.SalaryID, parseAnyDate(salaryRow.Date) || new Date());

  return {
    payeeName: salaryRow.TeacherName, payeeTypeLabel: payeeType === 'Manager' ? 'مدیر' : 'معلم', roleSub,
    forMonthLabel: /^\d{4}\/\d{1,2}$/.test(salaryRow.ForMonth || '') ? jmonthLabel(salaryRow.ForMonth) : (salaryRow.ForMonth || '—'),
    dateLabel: jlong(salaryRow.Date), method: salaryRow.Method || '', reference: salaryRow.Reference || '', note: salaryRow.Note || '',
    baseAmount: base, bonus, deduction, netAmount: net,
    bankName: prof.BankName || '', sheba: prof.Sheba || '', cardNumber: prof.CardNumber || '',
    docNo, preparedByName: req.session.fullName || ''
  };
}

/** POST /api/finance/generateSalaryPayslipPdf  { salaryId } — Manager/Founder، برای هر معلم/مدیری */
async function generateSalaryPayslipPdf(req, res) {
  try {
    const { salaryId } = req.body || {};
    const row = db.find('Salaries', (r) => r.SalaryID === salaryId);
    if (!row) return res.json({ success: false, message: 'ردیفِ حقوق یافت نشد.' });
    const data = buildSalarySlipData(row, req);
    data.qrDataUri = await qrDataUri(getConfiguredSystemUrl(req));
    const html = buildSalaryPayslipPdfHtml_(data);
    const doc = await deliverDocument(html, `فیش-حقوقی-${safeFileName(data.payeeName)}-${safeFileName(data.forMonthLabel)}.pdf`);
    logAction(req.session.userId, '', 'SALARY_PAYSLIP_PDF_DOWNLOADED', `${data.payeeName} — ${salaryId}`);
    res.json({ success: true, ...doc });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی هنگام ساخت فیش: ${err.message}` });
  }
}

/** فردِ درخواست‌کننده را از رویِ نشست به {type,id} خودشِ می‌رسانَد (فقط Teacher/Manager) */
function selfPayeeFromSession(session) {
  if (session.role === 'Manager') return { type: 'Manager', id: session.userId };
  if (session.role === 'Teacher') return { type: 'Teacher', id: session.linkedId };
  return null;
}

/** POST /api/{teacher|manager}/getMyPayslips — فهرستِ فیش‌های حقوقیِ خودِ کاربر (معلم/مدیر) */
function getMyPayslips(req, res) {
  try {
    const who = selfPayeeFromSession(req.session);
    if (!who || !who.id) return res.json({ success: false, message: 'دسترسی به فیشِ حقوقی برای این حساب تعریف نشده.', salaries: [] });
    const rows = db.filter('Salaries', (r) => salaryPayeeType(r) === who.type && salaryPayeeId(r) === who.id)
      .slice().sort((a, b) => rowTs(b) - rowTs(a));
    res.json({ success: true, salaries: rows.map(mapSalary) });
  } catch (err) {
    res.json({ success: false, message: err.message, salaries: [] });
  }
}

/** POST /api/{teacher|manager}/generateMyPayslipPdf  { salaryId } — فقط فیشِ متعلق به خودِ کاربر */
async function generateMyPayslipPdf(req, res) {
  try {
    const who = selfPayeeFromSession(req.session);
    if (!who || !who.id) return res.json({ success: false, message: 'دسترسی به فیشِ حقوقی برای این حساب تعریف نشده.' });
    const { salaryId } = req.body || {};
    const row = db.find('Salaries', (r) => r.SalaryID === salaryId);
    if (!row || salaryPayeeType(row) !== who.type || salaryPayeeId(row) !== who.id) return res.json({ success: false, message: 'این فیش متعلق به شما نیست.' });
    const data = buildSalarySlipData(row, req);
    data.qrDataUri = await qrDataUri(getConfiguredSystemUrl(req));
    const html = buildSalaryPayslipPdfHtml_(data);
    const doc = await deliverDocument(html, `فیش-حقوقی-${safeFileName(data.forMonthLabel)}.pdf`);
    logAction(req.session.userId, '', 'SALARY_PAYSLIP_PDF_DOWNLOADED', `self — ${salaryId}`);
    res.json({ success: true, ...doc });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی هنگام ساخت فیش: ${err.message}` });
  }
}

/* ================= سایرِ درآمدها (OtherIncome) ================= */

function addOtherIncome(req, res) {
  const form = req.body || {};
  if (!form.title || !form.amount) return res.json({ success: false, message: 'عنوان و مبلغ الزامی است.' });
  const amount = parseMoney(form.amount);
  if (!amount) return res.json({ success: false, message: 'مبلغ وارد شده معتبر نیست.' });
  if (!checkDateOrFail(res, form.date)) return undefined;

  db.insert('OtherIncome', {
    IncomeID: newId('IN-'), Title: String(form.title).trim(), Category: form.category || 'سایر', Amount: amount,
    Date: (parseAnyDate(form.date) || new Date()).toISOString(), Note: form.note || '', RecordedBy: req.session.fullName || '', CreatedAt: new Date().toISOString(),
    Source: String(form.source || '').trim(), PayMethod: form.payMethod || '', Reference: String(form.reference || '').trim()
  });
  logAction(req.session.userId, '', 'INCOME_ADDED', `${form.title.trim()} — ${amount}`);
  return res.json({ success: true, message: 'درآمد با موفقیت ثبت شد.' });
}

function updateOtherIncome(req, res) {
  const { incomeId, title, amount: rawAmount, category, date, note, source, payMethod, reference } = req.body || {};
  if (!title || !rawAmount) return res.json({ success: false, message: 'عنوان و مبلغ الزامی است.' });
  const amount = parseMoney(rawAmount);
  if (!amount) return res.json({ success: false, message: 'مبلغ وارد شده معتبر نیست.' });
  const row = db.find('OtherIncome', (r) => r.IncomeID === incomeId);
  if (!row) return res.json({ success: false, message: 'ردیف یافت نشد.' });
  if (!checkDateOrFail(res, date)) return undefined;

  const patch = { Title: String(title).trim(), Category: category || row.Category, Amount: amount, Note: note || '' };
  if (date) patch.Date = parseAnyDate(date).toISOString();
  if (source !== undefined) patch.Source = String(source || '').trim();
  if (payMethod !== undefined) patch.PayMethod = payMethod || '';
  if (reference !== undefined) patch.Reference = String(reference || '').trim();
  db.update('OtherIncome', (r) => r.IncomeID === incomeId, patch);
  logAction(req.session.userId, '', 'INCOME_UPDATED', `${incomeId} — ${amount}`);
  return res.json({ success: true, message: 'ردیف درآمد ویرایش شد.' });
}

function deleteOtherIncome(req, res) {
  const { incomeId } = req.body || {};
  const row = db.find('OtherIncome', (r) => r.IncomeID === incomeId);
  if (!row) return res.json({ success: false, message: 'ردیف یافت نشد.' });
  db.remove('OtherIncome', (r) => r.IncomeID === incomeId);
  logAction(req.session.userId, '', 'INCOME_DELETED', incomeId);
  return res.json({ success: true, message: 'ردیف درآمد حذف شد.' });
}

/** POST /api/finance/getIncomeList  { monthKey?, category?, q? } */
function getIncomeList(req, res) {
  try {
    const q = req.body || {};
    const rows = filterRows(db.all('OtherIncome'), q, ['Title', 'Note', 'Source', 'Category', 'Reference']).sort((a, b) => rowTs(b) - rowTs(a));
    const out = rows.map((r) => ({
      id: r.IncomeID, title: r.Title, category: r.Category, amount: Number(r.Amount) || 0,
      date: dateToClientStr(r.Date), dateJ: jstr(r.Date), note: r.Note, recordedBy: r.RecordedBy,
      source: r.Source || '', payMethod: r.PayMethod || '', reference: r.Reference || ''
    }));
    res.json({
      success: true, incomes: out, total: out.reduce((s, r) => s + r.amount, 0), count: out.length,
      byCategory: sumBy(rows, (r) => r.Category || 'سایر').map((x) => ({ category: x.key, amount: x.amount })),
      categories: INCOME_CATEGORIES, payMethods: PAY_METHODS
    });
  } catch (err) {
    res.json({ success: false, message: err.message, incomes: [] });
  }
}

/* ================= گزارشِ جامعِ حسابداری ================= */

/** POST /api/finance/getAccountingReport  { monthKey? } — بدونِ monthKey: کلِ دوره */
function getAccountingReport(req, res) {
  try {
    const q = req.body || {};
    const range = q.monthKey ? jmonthRange(q.monthKey) : null;
    const inRange = (r) => { if (!range) return true; const t = rowTs(r); return t >= range.from.getTime() && t <= range.to.getTime() + 86399999; };
    const sum = (rows) => rows.filter(inRange).reduce((acc, r) => acc + (Number(r.Amount) || 0), 0);
    const tuitionIncome = sum(db.all('Payments'));
    const otherIncome = sum(db.all('OtherIncome'));
    const totalExpenses = sum(db.all('Expenses'));
    const totalSalaries = sum(db.all('Salaries'));
    const totalCharged = db.all('Tuitions').reduce((acc, r) => acc + (Number(r.Amount) || 0), 0);
    const totalPaidAll = db.all('Payments').reduce((acc, r) => acc + (Number(r.Amount) || 0), 0);
    const totalIncome = tuitionIncome + otherIncome;
    const totalOutflow = totalExpenses + totalSalaries;

    res.json({
      success: true, monthKey: q.monthKey || '', tuitionIncome, otherIncome, totalIncome, totalExpenses, totalSalaries, totalOutflow,
      netProfit: totalIncome - totalOutflow, totalCharged, outstandingDebt: totalCharged - totalPaidAll
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

module.exports = {
  addTuitionCharge, updateTuitionCharge, deleteTuitionCharge,
  addPayment, updatePayment, deletePayment,
  getFinanceOverview, getStudentFinanceDetail, getMyChildrenFinanceSummary, getMyChildFinance,
  addExpense, updateExpense, deleteExpense, getExpensesList,
  addSalaryPayment, updateSalaryPayment, deleteSalaryPayment, getSalariesList, getTeachersForSalaryForm, getPayrollBoard,
  generateSalaryPayslipPdf, getMyPayslips, generateMyPayslipPdf,
  addOtherIncome, updateOtherIncome, deleteOtherIncome, getIncomeList,
  getAccountingReport, generateFinanceOverviewPdf, generateStudentStatementPdf,
  // برای ماژول‌های مالیِ دیگر
  EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAY_METHODS, salaryPayeeType, salaryPayeeId, rowTs
};
