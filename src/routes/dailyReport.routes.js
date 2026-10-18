const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/dailyReport.controller');

// نقشه‌ی مهاجرت: DailyReport.gs  →  نقش‌های مجاز: Teacher, Manager, Founder, Parent
// دسترسیِ ریزتر (مثلاً «فقط معلمِ همان کلاس» یا «فقط والدِ همان دانش‌آموز»)
// داخلِ خودِ dailyReport.controller.js چک می‌شود، نه این‌جا.

const router = express.Router();
router.use(requireAuth, requireRole('Teacher', 'Manager', 'Founder', 'Parent'));

router.post('/getDailyReportForDate', ctrl.getDailyReportForDate);
router.post('/saveDailyReport', ctrl.saveDailyReport);
router.post('/getMyClassDailyReportStatus', requireRole('Teacher'), ctrl.getMyClassDailyReportStatus);
router.post('/getMyClassDailyReportsForDate', requireRole('Teacher'), ctrl.getMyClassDailyReportsForDate);
router.post('/composeSmartReports', requireRole('Teacher', 'Manager', 'Founder'), ctrl.composeSmartReports);
router.post('/saveDailyReportsBulk', requireRole('Teacher', 'Manager', 'Founder'), ctrl.saveDailyReportsBulk);
router.post('/suggestGrowthFromReports', requireRole('Teacher', 'Manager', 'Founder'), ctrl.suggestGrowthFromReports);
router.post('/applyGrowthSuggestions', requireRole('Teacher', 'Manager', 'Founder'), ctrl.applyGrowthSuggestions);
router.post('/getAllStudentsDailyReportStatus', requireRole('Manager', 'Founder'), ctrl.getAllStudentsDailyReportStatus);
router.post('/getDailyReportsForChild', requireRole('Parent'), ctrl.getDailyReportsForChild);
router.post('/toggleReportPublicVisible', requireRole('Manager', 'Founder'), ctrl.toggleReportPublicVisible);

module.exports = router;
