/**
 * بینشِ مدیریتی — حضور و غیاب، پوششِ گزارش‌های روزانه، ظرفیتِ کلاس‌ها و خانواده‌های نیازمندِ توجه.
 * فقط Manager/Founder. فقط ترکیبِ داده‌های موجود است (هیچ جدولِ جدیدی لازم نیست).
 */
const db = require('../db');

const isoOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
function addDays(iso, n) { const p = iso.split('-').map(Number); const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)); return d.toISOString().slice(0, 10); }
const LATE_NOTE = 'late';
function statusOf(a) { return (a.Status === 'Present' && a.Notes === LATE_NOTE) ? 'Late' : a.Status; }

function getManagementOverview(req, res) {
  if (!['Manager', 'Founder'].includes(req.session.role)) return res.json({ success: false, message: 'این بخش فقط برای مدیر/مؤسس است.' });
  const today = new Date().toISOString().slice(0, 10);
  const dateStr = isoOk(req.body && req.body.dateStr) ? req.body.dateStr : today;
  try {
    const classes = db.all('Classes').filter((c) => c.ClassID);
    const students = db.filter('Students', (s) => s.StudentID && s.Status === 'Active');
    const teacherByClass = {}; db.filter('Teachers', (t) => t.Status === 'Active').forEach((t) => { if (t.ClassID) teacherByClass[t.ClassID] = t; });
    const userByTeacher = {}; const userById = {};
    db.all('Users').forEach((u) => { userById[u.UserID] = u; if (u.Role === 'Teacher' && u.LinkedID) userByTeacher[u.LinkedID] = u; });

    const from = addDays(dateStr, -13), week = addDays(dateStr, -6);
    const attByDay = {}, attByStudent = {};
    db.all('Attendance').forEach((a) => {
      if (!a.Date || a.Date < from || a.Date > dateStr) return;
      const st = statusOf(a); if (!st) return;
      (attByDay[a.Date] = attByDay[a.Date] || []).push(st);
      if (a.Date === dateStr) attByStudent[a.StudentID] = st;
      if (a.Date >= week && st === 'Absent') attByStudent['abs:' + a.StudentID] = (attByStudent['abs:' + a.StudentID] || 0) + 1;
    });
    const reportDone = {}; db.filter('Reports', (r) => r.Date === dateStr).forEach((r) => { reportDone[r.StudentID] = true; });

    const cls = classes.map((c) => {
      const kids = students.filter((s) => s.ClassID === c.ClassID);
      const t = teacherByClass[c.ClassID] || null, tu = t ? userByTeacher[t.TeacherID] : null;
      const row = { classId: c.ClassID, className: c.ClassName, capacity: Number(c.Capacity) || 0, total: kids.length, present: 0, late: 0, absent: 0, excused: 0, unrecorded: 0,
        absentList: [], reportsDone: 0, reportsMissing: [], teacher: t ? { name: t.FullName, userId: tu ? tu.UserID : '' } : null };
      kids.forEach((s) => {
        const st = attByStudent[s.StudentID];
        if (st === 'Present') row.present++; else if (st === 'Late') row.late++; else if (st === 'Excused') row.excused++;
        else if (st === 'Absent') { row.absent++; row.absentList.push({ id: s.StudentID, name: s.FullName, parentName: s.ParentName || '', parentPhone: s.ParentPhone || '' }); }
        else row.unrecorded++;
        if (reportDone[s.StudentID]) row.reportsDone++; else row.reportsMissing.push({ id: s.StudentID, name: s.FullName });
      });
      return row;
    }).filter((c) => c.total || c.capacity).sort((a, b) => a.className.localeCompare(b.className, 'fa'));

    const trend = []; for (let i = 13; i >= 0; i--) {
      const d = addDays(dateStr, -i), arr = attByDay[d] || [], pres = arr.filter((x) => x === 'Present' || x === 'Late').length;
      trend.push({ date: d, rate: arr.length ? Math.round((pres / arr.length) * 100) : null, recorded: arr.length });
    }
    const sum = cls.reduce((o, c) => { o.total += c.total; o.present += c.present + c.late; o.absent += c.absent; o.unrecorded += c.unrecorded; o.reportsDone += c.reportsDone; return o; }, { total: 0, present: 0, absent: 0, unrecorded: 0, reportsDone: 0 });
    const recorded = sum.present + sum.absent;
    const rated = trend.filter((t) => t.rate !== null);
    const summary = Object.assign(sum, {
      rateToday: recorded ? Math.round((sum.present / recorded) * 100) : null,
      rate14: rated.length ? Math.round(rated.reduce((a, t) => a + t.rate, 0) / rated.length) : null,
      teachers: Object.keys(teacherByClass).length, classes: cls.length
    });

    const risks = [];
    students.forEach((s) => {
      const n = attByStudent['abs:' + s.StudentID] || 0;
      if (n >= 3) risks.push({ kind: 'absence', studentId: s.StudentID, name: s.FullName, className: (classes.find((c) => c.ClassID === s.ClassID) || {}).ClassName || '', detail: n + ' غیبت در ۷ روز اخیر', parentName: s.ParentName || '', parentPhone: s.ParentPhone || '', weight: n });
      const pu = userById[s.ParentUserID];
      if (pu && !pu.LastLogin) risks.push({ kind: 'nologin', studentId: s.StudentID, name: s.FullName, className: (classes.find((c) => c.ClassID === s.ClassID) || {}).ClassName || '', detail: 'ولی هنوز وارد پنل نشده', parentName: s.ParentName || '', parentPhone: s.ParentPhone || '', weight: 1 });
    });
    risks.sort((a, b) => b.weight - a.weight);

    res.json({ success: true, dateStr, today, classes: cls, trend, summary, risks: risks.slice(0, 24) });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

module.exports = { getManagementOverview };
