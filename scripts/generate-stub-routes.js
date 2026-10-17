/**
 * این اسکریپت فقط یک‌بار (همین الان) اجرا شده تا فایل‌های src/routes/*.stub.js
 * را بسازد. لازم نیست دوباره اجرایش کنید — فقط برای مستندسازیِ نقشه‌ی
 * مهاجرت نگه داشته شده. هر endpoint فعلاً 501 برمی‌گرداند تا وقتی منطق
 * واقعی‌اش (از فایل .gs مربوطه) پیاده‌سازی شود.
 */
const fs = require('fs');
const path = require('path');

const MODULES = {
  founder: { gsFile: 'Founder.gs', roles: ['Founder'], fns: ['getManagersList', 'addManager', 'resetManagerPassword', 'updateManager', 'toggleManagerStatus', 'getFounderLogs'] },
  manager: { gsFile: 'Manager.gs', roles: ['Founder', 'Manager'], fns: ['getClassesList', 'addStudent', 'addTeacher', 'getStudentsList', 'getTeachersList', 'getManagerBootstrapData', 'resetStudentParentPassword', 'updateStudent', 'toggleStudentStatus', 'updateTeacher', 'toggleTeacherStatus', 'resetTeacherPassword'] },
  teacher: { gsFile: 'Teacher.gs', roles: ['Teacher'], fns: ['getMyClassInfo', 'getAttendanceForDate', 'saveAttendance'] },
  parent: { gsFile: 'Parent.gs', roles: ['Parent'], fns: ['getParentChildrenList', 'getParentChildDashboard'] },
  finance: { gsFile: 'Finance.gs', roles: ['Founder', 'Manager'], fns: ['addTuitionCharge', 'addPayment', 'updateTuitionCharge', 'updatePayment', 'deleteTuitionCharge', 'deletePayment', 'getFinanceOverview', 'getStudentFinanceDetail', 'getMyChildrenFinanceSummary', 'getMyChildFinance', 'addExpense', 'updateExpense', 'deleteExpense', 'getExpensesList', 'addSalaryPayment', 'updateSalaryPayment', 'deleteSalaryPayment', 'getSalariesList', 'getTeachersForSalaryForm', 'addOtherIncome', 'updateOtherIncome', 'deleteOtherIncome', 'getIncomeList', 'getAccountingReport'] },
  payments: { gsFile: 'Payments.gs', roles: ['Founder', 'Manager', 'Parent'], fns: ['getPaymentSettings', 'savePaymentSettings', 'createZarinpalPaymentRequest', 'submitTuitionPayment', 'getMyPaymentRequests', 'getPaymentRequestsForReview', 'reviewPaymentRequest', 'editPaymentRequest', 'deletePaymentRequest'] },
  growth: { gsFile: 'Growth.gs', roles: ['Teacher', 'Manager', 'Founder', 'Parent'], fns: ['getSkillCatalog', 'getStudentGrowthProfile', 'updateSkillStatus', 'addGrowthLog'] },
  growthReport: { gsFile: 'GrowthReport.gs', roles: ['Teacher', 'Manager', 'Founder', 'Parent'], fns: ['getGrowthReportAnalytics', 'saveGrowthReport', 'getMyGrowthReports', 'getGrowthReportsForReview', 'reviewGrowthReport', 'getApprovedGrowthReportsForParent', 'parentRequestGrowthReportRevision', 'getGrowthReportPrintData', 'generateGrowthReportPdfDirect'] },
  messages: { gsFile: 'Messages.gs', roles: ['Founder', 'Manager', 'Teacher', 'Parent'], fns: ['getMessageableContacts', 'sendDirectMessage', 'getConversationThread', 'getUnreadMessageCount', 'sendAnnouncement', 'getAnnouncementsForParent', 'getAnnouncementsForManagement', 'deleteAnnouncement', 'getMyClassStudentsForAnnouncement'] },
  album: { gsFile: 'Album.gs', roles: ['Founder', 'Manager', 'Teacher', 'Parent'], fns: ['publishClassAlbumPhoto', 'addClassAlbumPost', 'deleteClassAlbumPost', 'toggleAlbumPostLike', 'addAlbumComment', 'deleteAlbumComment', 'getAlbumComments', 'getAlbumEngagementSummary', 'getStudentsForAlbumPicker', 'getClassAlbumForTeacher', 'getClassAlbumForManager', 'getClassAlbumForParent'] },
  enrollment: { gsFile: 'Enrollment.gs', roles: ['Founder', 'Manager'], fns: ['submitEnrollment', 'getEnrollmentsList', 'updateEnrollmentStatus'] },
  dailyReport: { gsFile: 'DailyReport.gs', roles: ['Teacher', 'Manager', 'Founder', 'Parent'], fns: ['getDailyReportForDate', 'saveDailyReport', 'getMyClassDailyReportStatus', 'getAllStudentsDailyReportStatus', 'getDailyReportsForChild'] },
  consentForms: { gsFile: 'ConsentForms.gs', roles: ['Founder', 'Manager', 'Teacher', 'Parent'], fns: ['getConsentScopeOptions', 'createConsentForm', 'listConsentForms', 'approveConsentForm', 'rejectConsentForm', 'deleteConsentForm', 'getConsentFormSigningStatus', 'getMyConsentForms', 'getConsentFormDetail', 'signConsentForm', 'declineConsentForm', 'generateConsentSigningStatusPdf'] },
  signatures: { gsFile: 'Signatures.gs', roles: ['Founder', 'Manager', 'Teacher', 'Parent'], fns: ['saveMySignature', 'getMySignature', 'saveInstitutionStamp', 'getSignatureSettingsBundle'] },
  bulkCharges: { gsFile: 'BulkCharges.gs', roles: ['Founder', 'Manager'], fns: ['getActiveStudentsForBulkCharge', 'addBulkTuitionCharge', 'listBulkCharges'] },
  installments: { gsFile: 'Installments.gs', roles: ['Founder', 'Manager', 'Parent'], fns: ['addInstallmentPlanForStudent', 'convertChargeToInstallmentPlan', 'getMyInstallmentSchedule', 'getStudentInstallmentScheduleForManager', 'getOverdueDuesOverview'] },
  homeFeedback: { gsFile: 'HomeFeedback.gs', roles: ['Parent', 'Teacher', 'Manager', 'Founder'], fns: ['getHomeFeedbackForDate', 'saveHomeFeedback', 'getHomeFeedbackForChild', 'getMyClassHomeFeedback', 'getAllHomeFeedback'] },
  systemSettings: { gsFile: 'SystemSettings.gs', roles: ['Founder'], fns: ['getSystemSettings', 'saveSystemSettings', 'getAllStudentsForReports'] },
  classes: { gsFile: 'Classes.gs', roles: ['Founder', 'Manager'], fns: ['getClassesListFull', 'addClass', 'updateClass', 'deleteClass', 'getClassDetail', 'getAvailableStudentsForClass', 'addExistingStudentToClass', 'assignClassTeacher'] },
  news: { gsFile: 'News.gs', roles: ['Founder', 'Manager'], fns: ['getNewsListForManager', 'addNews', 'updateNews', 'toggleNewsStatus', 'deleteNews'] }
};

const outDir = path.join(__dirname, '..', 'src', 'routes');

Object.entries(MODULES).forEach(([name, mod]) => {
  const lines = [];
  lines.push(`const express = require('express');`);
  lines.push(`const { requireAuth, requireRole } = require('../middleware/auth');`);
  lines.push('');
  lines.push(`// نقشه‌ی مهاجرت: ${mod.gsFile}  →  نقش‌های مجاز: ${mod.roles.join(', ')}`);
  lines.push(`// هر مسیر زیر معادل یک تابعِ google.script.run در ${mod.gsFile} است.`);
  lines.push(`// فرانت‌اند به‌جای google.script.run.fn(args) باید fetch('/api/${name}/fn', {method:'POST', body: JSON.stringify(args)}) بزند.`);
  lines.push('');
  lines.push('const router = express.Router();');
  lines.push(`router.use(requireAuth, requireRole(${mod.roles.map((r) => `'${r}'`).join(', ')}));`);
  lines.push('');
  mod.fns.forEach((fn) => {
    lines.push(`// TODO: پیاده‌سازی ${fn}() — منطق اصلی را از ${mod.gsFile} به این‌جا منتقل کنید.`);
    lines.push(`router.post('/${fn}', (req, res) => {`);
    lines.push(`  res.status(501).json({ success: false, message: '${fn} هنوز از ${mod.gsFile} مهاجرت نکرده است.' });`);
    lines.push('});');
    lines.push('');
  });
  lines.push('module.exports = router;');
  fs.writeFileSync(path.join(outDir, `${name}.routes.js`), lines.join('\n') + '\n', 'utf8');
});

console.log('✅ فایل‌های route برای', Object.keys(MODULES).length, 'ماژول ساخته شد.');
