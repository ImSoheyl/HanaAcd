/**
 * پورتِ Parent.gs — داشبوردِ ولی: فهرستِ فرزندان + خلاصه‌وضعیتِ هر فرزند
 * (حضور و غیاب، آخرین گزارشِ روزانه، آخرین ثبتِ رشد، وضعیتِ مالی).
 * همه‌جا فقط با db.filter/find خوانده می‌شود؛ هیچ نوشتنی این‌جا انجام نمی‌شود.
 */
const db = require('../db');
const { effectiveChildImage, parentUserOf } = require('../utils/profilePhotos');
const { getParentChildrenList, isParentOfStudent, resolveParentStudentId } = require('../utils/parent');
const { computeStudentBalance } = require('../utils/finance');
const { dateToClientStr, formatJalaliLongDate } = require('../utils/jalali');
const { wrapDocument, safeFileName } = require('../pdf/helpers');
const { deliverDocument } = require('../pdf/deliver');
const { buildWeeklyReportHtml_, getWeeklyReportPdfCss_ } = require('../pdf/weeklyReportDoc');
const { logAction } = require('../utils/log');

const ATTENDANCE_WINDOW_DAYS = 30;

/** POST /api/parent/getParentChildrenList — فهرستِ فرزندانِ من + وضعیتِ مالیِ خلاصه‌شده‌ی هرکدام */
function getParentChildrenList_(req, res) {
  try {
    const children = getParentChildrenList(req.session.userId);
    if (!children.length) {
      return res.json({ success: true, children: [], message: 'هنوز هیچ دانش‌آموزی به حساب شما متصل نشده است.' });
    }
    const out = children.map((c) => {
      const fin = computeStudentBalance(c.id);
      return {
        id: c.id, fullName: c.fullName, classId: c.classId, className: c.className,
        status: c.status, imageUrl: c.imageUrl, balance: fin.balance, financeStatus: fin.status
      };
    });
    res.json({ success: true, children: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/parent/getParentChildDashboard  { studentId? } — خلاصه‌ی کاملِ وضعیتِ یک فرزند */
function getParentChildDashboard_(req, res) {
  const { studentId: requested } = req.body || {};
  try {
    const studentId = resolveParentStudentId(req.session, requested);
    if (!studentId || !isParentOfStudent(req.session.userId, studentId)) {
      return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });
    }

    const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
    if (!student) return res.json({ success: false, message: 'پرونده‌ی این دانش‌آموز پیدا نشد.' });
    const cls = db.find('Classes', (c) => c.ClassID === student.ClassID);
    const teacher = cls ? db.find('Teachers', (t) => t.TeacherID === cls.TeacherID) : null;

    // --- حضور و غیابِ ۳۰ روزِ اخیر ---
    const since = Date.now() - ATTENDANCE_WINDOW_DAYS * 86400000;
    const attRows = db.filter('Attendance', (a) => String(a.StudentID) === String(studentId) && new Date(a.Date).getTime() >= since);
    const attendance = { present: 0, absent: 0, excused: 0, total: attRows.length };
    attRows.forEach((a) => {
      if (a.Status === 'Present') attendance.present += 1;
      else if (a.Status === 'Absent') attendance.absent += 1;
      else if (a.Status === 'Excused') attendance.excused += 1;
    });
    attendance.rate = attendance.total ? Math.round((attendance.present / attendance.total) * 100) : null;
    // ریزِ روزانه برای نمایشِ گاه‌شمار (heatmap) در داشبورد
    attendance.days = attRows
      .map((a) => ({ date: dateToClientStr(a.Date), status: a.Status }))
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    // --- آخرین گزارشِ روزانه ---
    const reports = db.filter('Reports', (r) => String(r.StudentID) === String(studentId))
      .sort((a, b) => new Date(b.Date) - new Date(a.Date));
    const latestReport = reports[0] ? {
      date: dateToClientStr(reports[0].Date), dateLabel: formatJalaliLongDate(new Date(reports[0].Date)),
      mood: reports[0].Mood || '', meal: reports[0].Meal || '',
      activities: reports[0].Activities || '', skillsNotes: reports[0].SkillsNotes || '', narrative: reports[0].Narrative || '', homeTip: reports[0].HomeTip || ''
    } : null;

    // --- آخرین ثبت‌های رشد (حداکثر ۳ مورد) ---
    const growthLogs = db.filter('GrowthLogs', (g) => String(g.StudentID) === String(studentId))
      .sort((a, b) => new Date(b.Date) - new Date(a.Date))
      .slice(0, 3)
      .map((g) => ({
        date: dateToClientStr(g.Date), area: g.Area || '', note: g.Note || '',
        durationMinutes: g.DurationMinutes || 0, isTalentNote: !!g.IsTalentNote
      }));

    // --- وضعیتِ مالی (خلاصه، بدونِ ریزِ تراکنش‌ها) ---
    const fin = computeStudentBalance(studentId);

    res.json({
      success: true,
      student: {
        id: student.StudentID, fullName: student.FullName, imageUrl: effectiveChildImage(student, parentUserOf(student)),
        birthDate: student.BirthDate || '', status: student.Status, allergies: student.Allergies || '',
        className: cls ? cls.ClassName : '—', teacherName: teacher ? teacher.FullName : '', teacherPhone: teacher ? teacher.Phone : ''
      },
      attendance, latestReport, growthLogs,
      finance: { totalCharged: fin.totalCharged, totalPaid: fin.totalPaid, balance: fin.balance, status: fin.status }
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/**
 * POST /api/parent/generateWeeklyReportPdf  { studentId? } — گزارشِ هفتگیِ PDF برای اولیا
 * (خلاصه‌ی ۷ روزِ اخیر: گزارش‌های روزانه + حضور و غیاب + ثبت‌های رشد).
 */
async function generateWeeklyReportPdf_(req, res) {
  const { studentId: requested } = req.body || {};
  try {
    const studentId = resolveParentStudentId(req.session, requested);
    if (!studentId || !isParentOfStudent(req.session.userId, studentId)) {
      return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });
    }
    const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
    if (!student) return res.json({ success: false, message: 'پرونده‌ی این دانش‌آموز پیدا نشد.' });
    const cls = db.find('Classes', (c) => c.ClassID === student.ClassID);
    const teacher = cls ? db.find('Teachers', (t) => t.TeacherID === cls.TeacherID) : null;

    const since = Date.now() - 6 * 86400000; // ۷ روزِ اخیر شاملِ امروز
    const inRange = (dateVal) => new Date(dateVal).getTime() >= since;

    const reportRows = db.filter('Reports', (r) => String(r.StudentID) === String(studentId) && inRange(r.Date));
    const attRows = db.filter('Attendance', (a) => String(a.StudentID) === String(studentId) && inRange(a.Date));
    const growthRows = db.filter('GrowthLogs', (g) => String(g.StudentID) === String(studentId) && inRange(g.Date))
      .sort((a, b) => new Date(b.Date) - new Date(a.Date));

    // ۷ روزِ اخیر به ترتیب، حتی روزهایی که گزارش ندارند (تا خالی بودن هم دیده شود)
    const days = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(Date.now() - i * 86400000);
      const dStr = dateToClientStr(d);
      const rep = reportRows.find((r) => dateToClientStr(r.Date) === dStr);
      days.push({
        date: d,
        mood: rep ? rep.Mood : '', meal: rep ? rep.Meal : '',
        activities: rep ? rep.Activities : '', skillsNotes: rep ? rep.SkillsNotes : '', narrative: rep ? (rep.Narrative || '') : '', homeTip: rep ? (rep.HomeTip || '') : ''
      });
    }

    const present = attRows.filter((a) => a.Status === 'Present').length;
    const rate = attRows.length ? Math.round((present / attRows.length) * 100) : null;

    const html = wrapDocument(
      `گزارش هفتگی - ${student.FullName}`,
      getWeeklyReportPdfCss_(),
      buildWeeklyReportHtml_({
        student: {
          fullName: student.FullName, imageUrl: effectiveChildImage(student, parentUserOf(student)),
          className: cls ? cls.ClassName : '', teacherName: teacher ? teacher.FullName : ''
        },
        periodLabel: `${formatJalaliLongDate(days[0].date)} تا ${formatJalaliLongDate(days[6].date)}`,
        days, attendance: { rate }, growthLogs: growthRows.map((g) => ({ area: g.Area, note: g.Note, durationMinutes: g.DurationMinutes, date: g.Date }))
      })
    );

    const doc = await deliverDocument(html, `گزارش-هفتگی-${safeFileName(student.FullName) || studentId}.pdf`);
    logAction(req.session.userId, req.session.fullName, 'PARENT_WEEKLY_REPORT_PDF_DOWNLOADED', studentId);
    res.json({ success: true, ...doc });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی هنگام ساخت PDF: ${err.message}` });
  }
}

module.exports = {
  getParentChildrenList: getParentChildrenList_, getParentChildDashboard: getParentChildDashboard_,
  generateWeeklyReportPdf: generateWeeklyReportPdf_
};
