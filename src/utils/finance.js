/**
 * ==================================================
 *  ابزارهای مشترکِ مالی — پورتِ computeAllBalances_ / studentBalanceStatus_
 *  از Finance.gs و addStudentInstallmentPlan_ از Installments.gs
 * ==================================================
 * این توابع را چند ماژول (Manager, Classes, Finance, Installments) با هم
 * استفاده می‌کنند، برای همین این‌جا یک‌بار پیاده شده‌اند تا منطقِ محاسبه‌ی
 * مانده‌حساب همه‌جا دقیقاً یکی باشد.
 */
const db = require('../db');
const { newId } = require('./crypto');
const {
  addJalaliMonths, toPersianDigits, dateToClientStr, formatJalaliLongDate, parseAnyDate, jstr, daysBetween, startOfDay, toIsoDay
} = require('./jalali');

/** مجموع شهریه‌های ثبت‌شده و مجموع پرداخت‌ها به‌ازای هر دانش‌آموز */
function computeAllBalances() {
  const chargeTotals = {};
  const paidTotals = {};
  db.all('Tuitions').forEach((row) => {
    if (!row.StudentID) return;
    chargeTotals[row.StudentID] = (chargeTotals[row.StudentID] || 0) + (Number(row.Amount) || 0);
  });
  db.all('Payments').forEach((row) => {
    if (!row.StudentID) return;
    paidTotals[row.StudentID] = (paidTotals[row.StudentID] || 0) + (Number(row.Amount) || 0);
  });
  return { chargeTotals, paidTotals };
}

/** مانده‌حساب و وضعیتِ مالیِ یک دانش‌آموز را از روی مجموع‌های بالا مشخص می‌کند */
function studentBalanceStatus(totalCharged, totalPaid) {
  const balance = totalCharged - totalPaid;
  let status = 'no-charge';
  if (totalCharged > 0) {
    if (balance <= 0) status = 'paid';
    else if (totalPaid > 0) status = 'partial';
    else status = 'debt';
  }
  return { balance, status };
}

/**
 * جدولِ اقساط را محاسبه می‌کند: مبلغِ کل بینِ تعدادِ اقساط تقسیم می‌شود
 * (باقیمانده‌ی تقسیم به آخرین قسط اضافه می‌شود تا جمع دقیقاً برابرِ مبلغِ
 * کل بماند) و سررسیدِ هر قسط، یک ماهِ *جلالی* بعد از قسطِ قبلی است.
 */
function computeInstallmentSchedule(totalAmount, count, startDate, titleBase) {
  // count=0/NaN/منفی → تقسیم بر صفر و قسط‌های Infinity؛ تعدادِ قسط ۱…۶۰ و مبلغِ هر قسط حداقل ۱ تومان
  count = Math.min(60, Math.max(1, Math.round(Number(count)) || 1));
  if (totalAmount < count) count = Math.max(1, Math.floor(totalAmount));
  const perAmount = Math.floor(totalAmount / count);
  const remainder = totalAmount - (perAmount * count);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push({
      seq: i + 1,
      title: `${titleBase} — قسط ${toPersianDigits(i + 1)} از ${toPersianDigits(count)}`,
      amount: perAmount + (i === count - 1 ? remainder : 0),
      dueDate: addJalaliMonths(startDate, i)
    });
  }
  return out;
}

/**
 * ثبتِ برنامه‌ی تقسیط برای یک دانش‌آموز: چند ردیفِ Tuitions با یک PlanID
 * مشترک (در ستون BulkChargeId) + یک ردیف در InstallmentPlans.
 * opts: { totalAmount, count, startDate: Date, titleBase }
 */
function addStudentInstallmentPlan(studentId, opts, session) {
  const schedule = computeInstallmentSchedule(opts.totalAmount, opts.count, opts.startDate, opts.titleBase);
  const planId = newId('INST-');
  const now = new Date().toISOString();

  schedule.forEach((item) => {
    db.insert('Tuitions', {
      TuitionID: newId('TU-'),
      StudentID: studentId,
      Title: item.title,
      Amount: item.amount,
      DueDate: item.dueDate.toISOString(),
      CreatedAt: now,
      CreatedBy: session.fullName || '',
      CreatedByUserId: session.userId || '',
      BulkChargeId: planId,
      PlanID: planId,
      InstallmentNo: item.seq,
      Category: 'Tuition',
      Note: ''
    });
  });

  db.insert('InstallmentPlans', {
    PlanID: planId,
    StudentID: studentId,
    Title: opts.titleBase,
    TotalAmount: opts.totalAmount,
    InstallmentCount: opts.count,
    StartDate: opts.startDate.toISOString(),
    CreatedAt: now,
    CreatedByName: session.fullName || '',
    CreatedByUserId: session.userId || ''
  });

  return { planId, schedule };
}

function findStudentName(studentId) {
  const s = db.find('Students', (r) => String(r.StudentID) === String(studentId));
  return s ? s.FullName : '';
}

/* ==================================================================
 *  سطحِ فوریتِ یک سررسید — همه‌ی رنگ‌بندی‌ها (سرور و کلاینت) از همین یک تابع می‌آیند
 *  daysLate > 0 یعنی از سررسید گذشته؛ منفی یعنی هنوز مانده.
 *    late3  بیش از ۳۰ روز گذشته      (قرمزِ تیره)
 *    late2  ۸ تا ۳۰ روز گذشته        (قرمز)
 *    late1  ۱ تا ۷ روز گذشته         (نارنجی)
 *    today  سررسیدِ امروز            (کهربایی)
 *    soon   تا ۷ روزِ آینده          (زرد)
 *    upcoming تا ۳۰ روزِ آینده       (آبی)
 *    later  بیش از ۳۰ روزِ آینده     (سبزِ ملایم)
 *    nodate بدونِ سررسید             (خاکستری)
 *    paid   تسویه‌شده
 * ================================================================== */
function dueLevel(daysLate, hasDate, remaining) {
  if (remaining <= 0) return 'paid';
  if (!hasDate) return 'nodate';
  if (daysLate > 30) return 'late3';
  if (daysLate > 7) return 'late2';
  if (daysLate > 0) return 'late1';
  if (daysLate === 0) return 'today';
  if (daysLate >= -7) return 'soon';
  if (daysLate >= -30) return 'upcoming';
  return 'later';
}
function sortByUrgency(list) {
  // معوق‌ها (daysLate>0) اول و از بیشترین تاخیر؛ سپس امروز؛ سپس آینده از نزدیک به دور؛ بدونِ سررسید آخر
  const bucket = (x) => (x.level === 'nodate' ? 3 : (x.daysLate > 0 ? 0 : (x.daysLate === 0 ? 1 : 2)));
  return list.sort((a, b) => {
    const ba = bucket(a); const bb = bucket(b);
    if (ba !== bb) return ba - bb;
    if (ba === 0) return b.daysLate - a.daysLate;
    if (ba === 2) return b.daysLate - a.daysLate; // daysLate منفی: نزدیک‌تر (بزرگ‌تر) اول
    return 0;
  });
}

/** ردیفِ شهریه (Tuitions) → آبجکتِ کاری */
function chargeFromRow(r) {
  return {
    id: r.TuitionID, title: r.Title, amount: Number(r.Amount) || 0, dueDate: r.DueDate || '', createdAt: r.CreatedAt,
    planId: r.PlanID || r.BulkChargeId || '', installmentNo: Number(r.InstallmentNo) || 0, category: r.Category || '', note: r.Note || ''
  };
}

/** فهرستِ شهریه‌ها + پرداخت‌ها + تخصیص‌های صریح به‌ازای هر دانش‌آموز (یک‌بار خواندنِ جدول‌ها) */
function loadStudentFinanceIndex() {
  const byStudent = {};
  const ensure = (sid) => { if (!byStudent[sid]) byStudent[sid] = { charges: [], totalPaid: 0, explicit: {}, payments: [] }; return byStudent[sid]; };
  db.all('Tuitions').forEach((r) => { if (r.StudentID) ensure(r.StudentID).charges.push(chargeFromRow(r)); });
  db.all('Payments').forEach((r) => {
    if (!r.StudentID) return;
    const rec = ensure(r.StudentID);
    rec.totalPaid += Number(r.Amount) || 0;
    rec.payments.push(r);
  });
  db.all('PaymentAllocations').forEach((a) => {
    if (!a.StudentID) return;
    const rec = ensure(a.StudentID);
    rec.explicit[a.TuitionID] = (rec.explicit[a.TuitionID] || 0) + (Number(a.Amount) || 0);
  });
  return byStudent;
}

function sortChargesByDueDate(list) {
  list.sort((a, b) => {
    const da = parseAnyDate(a.dueDate); const dbb = parseAnyDate(b.dueDate);
    if (da && dbb) { const d = da - dbb; if (d) return d; }
    else if (da && !dbb) return -1;
    else if (!da && dbb) return 1;
    const c1 = parseAnyDate(a.createdAt); const c2 = parseAnyDate(b.createdAt);
    const d2 = (c1 && c2) ? c1 - c2 : 0;
    if (d2) return d2;
    return (a.installmentNo || 0) - (b.installmentNo || 0);
  });
}

/**
 * تخصیصِ پرداخت‌ها روی ردیف‌ها: اول تخصیص‌های صریح (ولی/مدیر مشخص کرده کدام قسط)،
 * بعد باقیِ پرداخت‌ها به‌صورتِ FIFO روی قدیمی‌ترین سررسیدها. باقیِ اضافه = اعتبار (credit).
 */
function applyAllocation(list, totalPaid, explicitMap) {
  let pool = Math.max(0, totalPaid);
  list.forEach((c) => {
    const want = Math.min(c.amount, Math.max(0, (explicitMap && explicitMap[c.id]) || 0));
    const got = Math.min(want, pool);
    c.paidAmount = got; pool -= got;
  });
  list.forEach((c) => {
    const extra = Math.min(c.amount - c.paidAmount, pool);
    c.paidAmount += extra; pool -= extra;
  });
  const today = startOfDay(new Date());
  list.forEach((c) => {
    c.remaining = c.amount - c.paidAmount;
    c.status = c.remaining <= 0 ? 'paid' : (c.paidAmount > 0 ? 'partial' : 'unpaid');
    const due = parseAnyDate(c.dueDate);
    c.dueDateIso = due ? startOfDay(due).toISOString() : '';
    c.dueDateJ = due ? jstr(due) : '';
    c.daysLate = due ? daysBetween(due, today) : 0;
    c.level = dueLevel(c.daysLate, !!due, c.remaining);
  });
  return pool; // اعتبارِ تخصیص‌نیافته
}

/** پورتِ computeStudentBalance_ در Finance.gs — جزئیاتِ کاملِ مالیِ یک دانش‌آموز (فهرستِ شهریه‌ها + پرداخت‌ها) */
function computeStudentBalance(studentId) {
  const chargeList = db.filter('Tuitions', (r) => String(r.StudentID) === String(studentId)).map((r) => ({
    id: r.TuitionID, title: r.Title, amount: Number(r.Amount) || 0,
    dueDate: dateToClientStr(r.DueDate), dueDateJ: r.DueDate ? jstr(r.DueDate) : '',
    createdAt: dateToClientStr(r.CreatedAt), createdAtJ: jstr(r.CreatedAt), _raw: r.DueDate || r.CreatedAt
  }));
  const paymentList = db.filter('Payments', (r) => String(r.StudentID) === String(studentId)).map((r) => ({
    id: r.PaymentID, amount: Number(r.Amount) || 0, date: dateToClientStr(r.Date), dateJ: jstr(r.Date),
    method: r.Method || '', note: r.Note || '', recordedBy: r.RecordedBy || '', reference: r.Reference || '', _raw: r.Date
  }));

  const t = (x) => { const d = parseAnyDate(x._raw); return d ? d.getTime() : 0; };
  chargeList.sort((a, b) => t(b) - t(a));
  paymentList.sort((a, b) => t(b) - t(a));
  chargeList.forEach((c) => { delete c._raw; });
  paymentList.forEach((p) => { delete p._raw; });

  const totalCharged = chargeList.reduce((s, c) => s + c.amount, 0);
  const totalPaid = paymentList.reduce((s, p) => s + p.amount, 0);
  const { balance, status } = studentBalanceStatus(totalCharged, totalPaid);

  return { totalCharged, totalPaid, balance, status, charges: chargeList, payments: paymentList };
}

/**
 * پورتِ computeStudentChargeAllocation_ در Installments.gs — تخصیصِ پرداخت‌ها روی ردیف‌های شهریه
 * (صریح + FIFO) تا مشخص شود کدام قسط پرداخت‌شده/نیمه/معوق است.
 */
function computeStudentChargeAllocation(studentId) {
  const all = loadStudentFinanceIndex();
  const rec = all[studentId] || { charges: [], totalPaid: 0, explicit: {}, payments: [] };
  sortChargesByDueDate(rec.charges);
  const credit = applyAllocation(rec.charges, rec.totalPaid, rec.explicit);
  return { charges: rec.charges, totalCharged: rec.charges.reduce((s, c) => s + c.amount, 0), totalPaid: rec.totalPaid, credit };
}

/** همانِ الگوریتمِ بالا برایِ همه‌ی دانش‌آموزها با یک‌بار خواندنِ جدول‌ها — برایِ داشبوردِ سررسیدهای مدیر */
function computeAllChargeAllocations() {
  const byStudent = loadStudentFinanceIndex();
  Object.keys(byStudent).forEach((sid) => {
    const rec = byStudent[sid];
    sortChargesByDueDate(rec.charges);
    rec.credit = applyAllocation(rec.charges, rec.totalPaid, rec.explicit);
  });
  return byStudent;
}

/** تبدیلِ فهرستِ چارج‌هایِ تخصیص‌یافته به شکلِ آماده‌ی نمایش در جدولِ اقساط */
function buildInstallmentViewItems(chargeList) {
  return chargeList.map((c, idx) => ({
    id: c.id, seq: idx + 1, title: c.title, amount: c.amount, paidAmount: c.paidAmount, remaining: c.remaining,
    dueDateLabel: c.dueDate ? formatJalaliLongDate(parseAnyDate(c.dueDate)) : 'بدونِ سررسیدِ مشخص',
    dueDateJ: c.dueDateJ, dueDateRaw: c.dueDate ? parseAnyDate(c.dueDate).getTime() : null,
    status: c.status, level: c.level, isInstallment: !!c.planId && String(c.planId).indexOf('INST-') === 0,
    daysPast: c.remaining > 0 && c.daysLate > 0 ? c.daysLate : 0, daysLate: c.daysLate, installmentNo: c.installmentNo
  }));
}

/**
 * اعتبارسنجیِ تخصیص‌ها: هر ردیف باید مالِ همین دانش‌آموز باشد و از «مانده‌ی فعلی»ش بیشتر نشود،
 * یک قسط دوبار نیاید. خروجی: { ok, clean:[{tuitionId,amount}], sum, message? }
 */
function validateAllocations(studentId, allocIn) {
  const list = Array.isArray(allocIn) ? allocIn : [];
  if (!list.length) return { ok: true, clean: [], sum: 0 };
  const cur = computeStudentChargeAllocation(studentId);
  const byId = Object.fromEntries(cur.charges.map((c) => [c.id, c]));
  const seen = {}; const clean = []; let sum = 0;
  for (const a of list) {
    const tid = a && a.tuitionId; const amt = Math.round(Number(a && a.amount) || 0);
    if (!tid || !byId[tid]) return { ok: false, message: 'یکی از اقساطِ انتخاب‌شده برای این دانش‌آموز یافت نشد.' };
    if (seen[tid]) return { ok: false, message: 'یک قسط بیش از یک‌بار انتخاب شده است.' };
    seen[tid] = true;
    if (amt <= 0) continue;
    if (amt > byId[tid].remaining) return { ok: false, message: `مبلغِ «${byId[tid].title}» از مانده‌ی آن (${byId[tid].remaining.toLocaleString('en-US')} تومان) بیشتر است.` };
    sum += amt; clean.push({ tuitionId: tid, amount: amt });
  }
  return { ok: true, clean, sum };
}

/**
 * ثبتِ یک پرداخت + تخصیص‌های صریحِ آن روی اقساط.
 * alloc = [{tuitionId, amount}] (اختیاری)؛ جمعِ تخصیص‌ها از مبلغِ پرداخت بیشتر نشود؛ باقیِ مبلغ (اگر بود) FIFO می‌شود.
 * خروجی: { ok:true, payment } یا { ok:false, message }
 */
function recordPayment(studentId, opts) {
  if (!db.find('Students', (s) => String(s.StudentID) === String(studentId))) return { ok: false, message: 'دانش‌آموز یافت نشد.' };
  const amount = require('./inputs').parseMoney(opts.amount);
  if (!amount) return { ok: false, message: 'مبلغ وارد شده معتبر نیست.' };
  const v = validateAllocations(studentId, opts.allocations);
  if (!v.ok) return v;
  if (v.sum > amount) return { ok: false, message: 'جمعِ مبلغ اقساطِ انتخاب‌شده از مبلغِ پرداخت بیشتر است.' };
  const nowIso = new Date().toISOString();
  const paymentId = newId('PM-');
  const when = parseAnyDate(opts.date) || new Date();
  const payment = {
    PaymentID: paymentId, StudentID: studentId, Amount: amount, Date: when.toISOString(), Method: String(opts.method || 'نقدی').slice(0, 40),
    Note: String(opts.note || '').slice(0, 1000), RecordedBy: opts.recordedBy || '', CreatedAt: nowIso,
    Reference: opts.reference || '', Gateway: opts.gateway || '', RequestID: opts.requestId || ''
  };
  db.insert('Payments', payment);
  v.clean.forEach((a) => {
    db.insert('PaymentAllocations', { AllocID: newId('AL-'), PaymentID: paymentId, TuitionID: a.tuitionId, StudentID: studentId, Amount: a.amount, CreatedAt: nowIso });
  });
  return { ok: true, payment, allocated: v.sum };
}

/** حذفِ یک پرداخت همراهِ تخصیص‌هایش */
function deletePaymentCascade(paymentId) {
  db.remove('PaymentAllocations', (a) => a.PaymentID === paymentId);
  return db.remove('Payments', (p) => p.PaymentID === paymentId);
}
/** اگر مبلغِ پرداخت کم شد و دیگر تخصیص‌ها جا نمی‌شوند، تخصیص‌های صریحش پاک می‌شود (بقیه FIFO می‌شود) */
function reconcileAllocationsAfterAmountChange(paymentId, newAmount) {
  const allocs = db.filter('PaymentAllocations', (a) => a.PaymentID === paymentId);
  const sum = allocs.reduce((s, a) => s + (Number(a.Amount) || 0), 0);
  if (sum > newAmount) db.remove('PaymentAllocations', (a) => a.PaymentID === paymentId);
}
/** حذفِ تخصیص‌هایی که ردیفِ شهریه‌شان دیگر وجود ندارد */
function dropOrphanAllocationsForTuition(tuitionId) {
  db.remove('PaymentAllocations', (a) => a.TuitionID === tuitionId);
}

module.exports = {
  computeAllBalances,
  studentBalanceStatus,
  computeInstallmentSchedule,
  addStudentInstallmentPlan,
  computeStudentBalance,
  computeStudentChargeAllocation,
  computeAllChargeAllocations,
  buildInstallmentViewItems,
  findStudentName,
  dueLevel,
  sortByUrgency,
  recordPayment,
  validateAllocations,
  deletePaymentCascade,
  reconcileAllocationsAfterAmountChange,
  dropOrphanAllocationsForTuition
};
