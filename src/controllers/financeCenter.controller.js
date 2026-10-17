/**
 * مرکزِ مالی (نسخه‌ی مدیریتی) — تجمیع‌های آماده‌ی نمایش برای پنلِ مدیر/مؤسس:
 *   داشبوردِ مالی، برگه‌ی شهریه‌ی دانش‌آموزان، پرونده‌ی مالیِ یک دانش‌آموز (ریزِ اقساط + پرداخت‌ها) و تابلوی سررسیدها.
 * همه‌ی تاریخ‌ها شمسی محاسبه و برگردانده می‌شوند (فیلدهای …J = «1405/07/15»).
 */
const db = require('../db');
const {
  parseAnyDate, jstr, jlong, jmonthKey, jmonthLabel, lastJMonthKeys, jmonthRange, ageText, daysBetween, startOfDay, JALALI_MONTH_NAMES
} = require('../utils/jalali');
const {
  computeAllChargeAllocations, computeStudentChargeAllocation, sortByUrgency, studentBalanceStatus
} = require('../utils/finance');
const { rowTs } = require('./finance.controller');
const { getStudentOnlineAttempts, getRecentFailedOnlineCount } = require('./payments.controller');

const classMap = () => Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
const LEVEL_ORDER = ['late3', 'late2', 'late1', 'today', 'soon', 'upcoming', 'later', 'nodate'];

function sumIn(rows, monthKey) {
  const range = monthKey ? jmonthRange(monthKey) : null;
  return rows.reduce((s, r) => {
    if (range) { const t = rowTs(r); if (t < range.from.getTime() || t > range.to.getTime() + 86399999) return s; }
    return s + (Number(r.Amount) || 0);
  }, 0);
}

/** یک ردیفِ «سررسید» با اطلاعاتِ دانش‌آموز */
function dueItem(student, ch, cls) {
  return {
    tuitionId: ch.id, studentId: student.StudentID, studentName: student.FullName, className: cls[student.ClassID] || '—', imageUrl: student.ImageUrl || '',
    parentName: student.ParentName, parentPhone: student.ParentPhone, title: ch.title, amount: ch.amount, paid: ch.paidAmount, remaining: ch.remaining,
    status: ch.status, level: ch.level, daysLate: ch.daysLate, dueDateJ: ch.dueDateJ, dueDateLong: ch.dueDateIso ? jlong(ch.dueDateIso) : '',
    dueMonthKey: ch.dueDateIso ? jmonthKey(ch.dueDateIso) : '', installmentNo: ch.installmentNo, planId: ch.planId, dueTs: ch.dueDateIso ? new Date(ch.dueDateIso).getTime() : null
  };
}

function collectOpenDues() {
  const cls = classMap();
  const alloc = computeAllChargeAllocations();
  const out = [];
  db.filter('Students', (s) => s.Status === 'Active').forEach((s) => {
    const rec = alloc[s.StudentID]; if (!rec) return;
    rec.charges.forEach((ch) => { if (ch.remaining > 0) out.push(dueItem(s, ch, cls)); });
  });
  return out;
}

/** POST /api/finance/getDuesBoard — همه‌ی سررسیدهای بازِ دانش‌آموزانِ فعال، به ترتیبِ فوریت + خلاصه‌ها */
function getDuesBoard(req, res) {
  try {
    const items = sortByUrgency(collectOpenDues());
    const byLevel = {}; LEVEL_ORDER.forEach((l) => { byLevel[l] = { count: 0, amount: 0 }; });
    const monthMap = {};
    let overdueAmount = 0; let next7 = 0; let next30 = 0; let total = 0;
    items.forEach((it) => {
      byLevel[it.level].count += 1; byLevel[it.level].amount += it.remaining; total += it.remaining;
      if (it.daysLate > 0) overdueAmount += it.remaining;
      if (it.daysLate <= 0 && it.daysLate >= -7 && it.level !== 'nodate') next7 += it.remaining;
      if (it.daysLate <= 0 && it.daysLate >= -30 && it.level !== 'nodate') next30 += it.remaining;
      const k = it.dueMonthKey || 'none';
      if (!monthMap[k]) monthMap[k] = { key: k, label: k === 'none' ? 'بدونِ سررسید' : jmonthLabel(k), amount: 0, count: 0 };
      monthMap[k].amount += it.remaining; monthMap[k].count += 1;
    });
    const months = Object.keys(monthMap).sort().map((k) => monthMap[k]);
    res.json({ success: true, items, byLevel, months, summary: { total, overdueAmount, next7, next30, count: items.length, todayJ: jstr(new Date()), todayLong: jlong(new Date()) } });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, items: [] });
  }
}

/** POST /api/finance/getTuitionBoard — برگه‌ی شهریه‌ی همه‌ی دانش‌آموزان (فعال + غیرفعال دارای مانده) */
function getTuitionBoard(req, res) {
  try {
    const cls = classMap();
    const alloc = computeAllChargeAllocations();
    let sumCharged = 0; let sumPaid = 0; let sumOverdue = 0; let debtCount = 0;
    const students = db.all('Students').filter((s) => s.Status === 'Active' || (alloc[s.StudentID] && alloc[s.StudentID].charges.some((c) => c.remaining > 0))).map((s) => {
      const rec = alloc[s.StudentID] || { charges: [], totalPaid: 0, credit: 0 };
      const totalCharged = rec.charges.reduce((a, c) => a + c.amount, 0);
      const totalPaid = rec.totalPaid;
      const { balance, status } = studentBalanceStatus(totalCharged, totalPaid);
      const open = rec.charges.filter((c) => c.remaining > 0);
      const overdue = open.filter((c) => c.daysLate > 0).reduce((a, c) => a + c.remaining, 0);
      const dated = open.filter((c) => c.dueDateIso).sort((a, b) => a.daysLate - b.daysLate === 0 ? 0 : (b.daysLate - a.daysLate));
      const worst = open.filter((c) => c.daysLate > 0).sort((a, b) => b.daysLate - a.daysLate)[0];
      const nextDue = open.filter((c) => c.dueDateIso && c.daysLate <= 0).sort((a, b) => b.daysLate - a.daysLate)[0];
      const focus = worst || nextDue || dated[0] || null; // بحرانی‌ترین، وگرنه نزدیک‌ترین سررسید
      sumCharged += totalCharged; sumPaid += totalPaid; sumOverdue += overdue; if (balance > 0) debtCount += 1;
      return {
        id: s.StudentID, fullName: s.FullName, className: cls[s.ClassID] || '—', classId: s.ClassID, parentName: s.ParentName, parentPhone: s.ParentPhone,
        imageUrl: s.ImageUrl || '', status: s.Status, totalCharged, totalPaid, balance, financeStatus: status, overdue,
        paidPct: totalCharged > 0 ? Math.min(100, Math.round((totalPaid / totalCharged) * 100)) : 0,
        openCount: open.length, instCount: rec.charges.length,
        focus: focus ? { title: focus.title, dueDateJ: focus.dueDateJ, daysLate: focus.daysLate, level: focus.level, remaining: focus.remaining } : null
      };
    }).sort((a, b) => b.overdue - a.overdue || b.balance - a.balance);
    res.json({
      success: true, students,
      summary: { totalCharged: sumCharged, totalPaid: sumPaid, totalOutstanding: sumCharged - sumPaid, overdue: sumOverdue, debtCount, rate: sumCharged ? Math.round((sumPaid / sumCharged) * 100) : 0 },
      classes: db.all('Classes').map((c) => ({ id: c.ClassID, name: c.ClassName }))
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, students: [] });
  }
}

/** POST /api/finance/getStudentLedger  { studentId } — پرونده‌ی مالیِ کاملِ یک دانش‌آموز */
function getStudentLedger(req, res) {
  try {
    const studentId = (req.body || {}).studentId;
    const s = db.find('Students', (x) => String(x.StudentID) === String(studentId));
    if (!s) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
    const cls = classMap();
    const a = computeStudentChargeAllocation(studentId);
    const allocRows = db.filter('PaymentAllocations', (x) => x.StudentID === studentId);
    const chargeById = Object.fromEntries(a.charges.map((c) => [c.id, c]));

    // دسته‌بندیِ پرداخت‌های صریحِ هر قسط
    const paidBy = {};
    allocRows.forEach((x) => { (paidBy[x.TuitionID] = paidBy[x.TuitionID] || []).push({ paymentId: x.PaymentID, amount: Number(x.Amount) || 0 }); });

    const payRows = db.filter('Payments', (p) => p.StudentID === studentId).sort((x, y) => rowTs(y) - rowTs(x));
    const payDateById = Object.fromEntries(payRows.map((p) => [p.PaymentID, jstr(p.Date)]));
    const dues = a.charges.map((c) => ({
      id: c.id, title: c.title, amount: c.amount, paid: c.paidAmount, remaining: c.remaining, status: c.status, level: c.level, daysLate: c.daysLate,
      dueDateJ: c.dueDateJ, dueDateLong: c.dueDateIso ? jlong(c.dueDateIso) : '', installmentNo: c.installmentNo, planId: c.planId,
      pct: c.amount ? Math.round((c.paidAmount / c.amount) * 100) : 0,
      explicit: (paidBy[c.id] || []).map((e) => ({ ...e, dateJ: payDateById[e.paymentId] || '' }))
    }));
    const payments = payRows.map((p) => {
      const al = allocRows.filter((x) => x.PaymentID === p.PaymentID).map((x) => ({ tuitionId: x.TuitionID, title: (chargeById[x.TuitionID] || {}).title || '—', amount: Number(x.Amount) || 0 }));
      const alSum = al.reduce((t, x) => t + x.amount, 0);
      return {
        id: p.PaymentID, amount: Number(p.Amount) || 0, dateJ: jstr(p.Date), dateLong: jlong(p.Date), method: p.Method || '', reference: p.Reference || '', gateway: p.Gateway || '',
        note: p.Note || '', recordedBy: p.RecordedBy || '', allocations: al, unallocated: Math.max(0, (Number(p.Amount) || 0) - alSum)
      };
    });
    const requests = db.filter('PaymentRequests', (r) => r.StudentID === studentId).sort((x, y) => new Date(y.SubmittedAt) - new Date(x.SubmittedAt)).slice(0, 15).map((r) => ({
      id: r.RequestID, amount: Number(r.Amount) || 0, method: r.Method, status: r.Status, submittedJ: jstr(r.SubmittedAt), trackingRef: r.TrackingRef || '', note: r.Note || ''
    }));
    const plans = db.filter('InstallmentPlans', (p) => p.StudentID === studentId).map((p) => ({
      id: p.PlanID, title: p.Title, total: Number(p.TotalAmount) || 0, count: Number(p.InstallmentCount) || 0, startJ: jstr(p.StartDate)
    }));

    const overdue = a.charges.filter((c) => c.remaining > 0 && c.daysLate > 0).reduce((t, c) => t + c.remaining, 0);
    const remaining = a.charges.reduce((t, c) => t + c.remaining, 0);
    res.json({
      success: true,
      student: {
        id: s.StudentID, fullName: s.FullName, className: cls[s.ClassID] || '—', parentName: s.ParentName, parentPhone: s.ParentPhone, imageUrl: s.ImageUrl || '',
        status: s.Status, birthDateJ: jstr(s.BirthDate), age: ageText(s.BirthDate), enrollDateJ: jstr(s.EnrollDate), nationalId: s.NationalID || ''
      },
      totals: { charged: a.totalCharged, paid: a.totalPaid, remaining, overdue, credit: a.credit || 0, paidPct: a.totalCharged ? Math.round((a.totalPaid / a.totalCharged) * 100) : 0 },
      dues, payments, requests, plans, onlineAttempts: getStudentOnlineAttempts(studentId), todayJ: jstr(new Date())
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/finance/getFinanceDashboard — نمای کلیِ مالی (کارت‌ها، نمودارِ ۶ ماهه، بدهکاران برتر، سررسیدهای نزدیک) */
function getFinanceDashboard(req, res) {
  try {
    const cls = classMap();
    const monthKey = jmonthKey(new Date());
    const open = collectOpenDues();
    const alloc = computeAllChargeAllocations();

    const totalCharged = db.all('Tuitions').reduce((s, r) => s + (Number(r.Amount) || 0), 0);
    const totalCollected = db.all('Payments').reduce((s, r) => s + (Number(r.Amount) || 0), 0);
    const overdueItems = open.filter((d) => d.daysLate > 0);
    const soon = open.filter((d) => d.level !== 'nodate' && d.daysLate <= 0 && d.daysLate >= -7);

    const series = lastJMonthKeys(6).map((k) => {
      const income = sumIn(db.all('Payments'), k) + sumIn(db.all('OtherIncome'), k);
      const outflow = sumIn(db.all('Expenses'), k) + sumIn(db.all('Salaries'), k);
      return { key: k, label: JALALI_MONTH_NAMES[Number(k.split('/')[1]) - 1], income, outflow };
    });
    const cur = series[series.length - 1];

    const range6 = { from: jmonthRange(series[0].key).from.getTime(), to: jmonthRange(cur.key).to.getTime() + 86399999 };
    const catMap = {};
    db.all('Expenses').forEach((r) => { const t = rowTs(r); if (t >= range6.from && t <= range6.to) catMap[r.Category || 'سایر'] = (catMap[r.Category || 'سایر'] || 0) + (Number(r.Amount) || 0); });
    db.all('Salaries').forEach((r) => { const t = rowTs(r); if (t >= range6.from && t <= range6.to) catMap['حقوق و دستمزد'] = (catMap['حقوق و دستمزد'] || 0) + (Number(r.Amount) || 0); });
    const expenseByCategory = Object.keys(catMap).map((k) => ({ category: k, amount: catMap[k] })).sort((a, b) => b.amount - a.amount);

    const debtors = db.filter('Students', (s) => s.Status === 'Active').map((s) => {
      const rec = alloc[s.StudentID]; if (!rec) return null;
      const bal = rec.charges.reduce((t, c) => t + c.remaining, 0); if (bal <= 0) return null;
      const worst = rec.charges.filter((c) => c.remaining > 0 && c.daysLate > 0).sort((a, b) => b.daysLate - a.daysLate)[0];
      return { id: s.StudentID, name: s.FullName, className: cls[s.ClassID] || '—', imageUrl: s.ImageUrl || '', balance: bal, daysLate: worst ? worst.daysLate : 0, level: worst ? worst.level : 'soon' };
    }).filter(Boolean).sort((a, b) => b.daysLate - a.daysLate || b.balance - a.balance).slice(0, 6);

    res.json({
      success: true, monthKey, monthLabel: jmonthLabel(monthKey), todayLong: jlong(new Date()),
      kpis: {
        totalCharged, totalCollected, outstanding: Math.max(0, totalCharged - totalCollected),
        rate: totalCharged ? Math.round((totalCollected / totalCharged) * 100) : 0,
        overdueAmount: overdueItems.reduce((s, d) => s + d.remaining, 0), overdueCount: overdueItems.length,
        soonAmount: soon.reduce((s, d) => s + d.remaining, 0), soonCount: soon.length,
        monthIncome: cur.income, monthOutflow: cur.outflow, monthNet: cur.income - cur.outflow,
        pendingRequests: db.filter('PaymentRequests', (r) => r.Status === 'Pending').length,
        failedOnlineCount: getRecentFailedOnlineCount(),
        activeStudents: db.filter('Students', (s) => s.Status === 'Active').length
      },
      series, expenseByCategory, topDebtors: debtors, upcoming: sortByUrgency(open.slice()).slice(0, 6)
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

module.exports = { getDuesBoard, getTuitionBoard, getStudentLedger, getFinanceDashboard, collectOpenDues };
