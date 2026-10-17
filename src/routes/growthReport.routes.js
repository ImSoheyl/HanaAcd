const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/growthReport.controller');

// پورتِ کاملِ GrowthReport.gs — نقش‌های مجاز: Teacher, Manager, Founder, Parent

const router = express.Router();
router.use(requireAuth, requireRole('Teacher', 'Manager', 'Founder', 'Parent'));

router.post('/getSkillCatalog', ctrl.getSkillCatalog);
router.post('/getGrowthReportAnalytics', ctrl.getGrowthReportAnalytics);
router.post('/saveGrowthReport', ctrl.saveGrowthReport);
router.post('/getMyGrowthReports', ctrl.getMyGrowthReports);
router.post('/getGrowthReportsForReview', ctrl.getGrowthReportsForReview);
router.post('/reviewGrowthReport', ctrl.reviewGrowthReport);
router.post('/getApprovedGrowthReportsForParent', ctrl.getApprovedGrowthReportsForParent);
router.post('/parentRequestGrowthReportRevision', ctrl.parentRequestGrowthReportRevision);
router.post('/getGrowthReportPrintData', ctrl.getGrowthReportPrintData);
router.post('/getGrowthReportPrintHtml', ctrl.getGrowthReportPrintHtml);
router.post('/generateGrowthReportPdfDirect', ctrl.generateGrowthReportPdfDirect);
router.post('/submitGrowthReportsBulk', requireRole('Teacher'), ctrl.submitGrowthReportsBulk);
router.post('/withdrawGrowthReports', requireRole('Teacher'), ctrl.withdrawGrowthReports);
router.post('/deleteGrowthReportDrafts', requireRole('Teacher'), ctrl.deleteGrowthReportDrafts);

module.exports = router;
