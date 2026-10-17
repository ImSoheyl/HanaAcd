const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/consentForms.controller');
const pro = require('../controllers/consentPro.controller');

// نقشه‌ی مهاجرت: ConsentForms.gs → نقش‌های مجاز: Founder, Manager, Teacher, Parent
// دسترسیِ ریزتر (مثلاً «فقط سازنده» یا «فقط والدِ همان دانش‌آموز») داخلِ
// خودِ consentForms.controller.js چک می‌شود.

const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager', 'Teacher', 'Parent'));

router.post('/getConsentScopeOptions', requireRole('Founder', 'Manager', 'Teacher'), ctrl.getConsentScopeOptions);
router.post('/createConsentForm', requireRole('Founder', 'Manager', 'Teacher'), ctrl.createConsentForm);
router.post('/listConsentForms', requireRole('Founder', 'Manager', 'Teacher'), ctrl.listConsentForms);
router.post('/approveConsentForm', requireRole('Founder', 'Manager'), ctrl.approveConsentForm);
router.post('/rejectConsentForm', requireRole('Founder', 'Manager'), ctrl.rejectConsentForm);
router.post('/deleteConsentForm', requireRole('Founder', 'Manager', 'Teacher'), ctrl.deleteConsentForm);
router.post('/getConsentFormSigningStatus', requireRole('Founder', 'Manager', 'Teacher'), ctrl.getConsentFormSigningStatus);
router.post('/getMyConsentForms', requireRole('Parent'), ctrl.getMyConsentForms);
router.post('/getConsentFormDetail', ctrl.getConsentFormDetail);
router.post('/signConsentForm', requireRole('Parent'), ctrl.signConsentForm);
router.post('/declineConsentForm', requireRole('Parent'), ctrl.declineConsentForm);
router.post('/generateConsentSigningStatusPdf', requireRole('Founder', 'Manager', 'Teacher'), ctrl.generateConsentSigningStatusPdf);

// ---- لایه‌یِ حرفه‌ایِ فرم‌هایِ رضایت (مرکز، ماتریس، استودیو، قالب‌ها، انطباق، امضایِ تک‌ضربه) ----
const STAFF = ['Founder', 'Manager', 'Teacher']; const ADMIN = ['Founder', 'Manager'];
[['getConsentHub', STAFF], ['getConsentMatrix', STAFF], ['getConsentRoster', STAFF], ['saveConsentFormPro', STAFF], ['duplicateConsentForm', STAFF],
 ['patchConsentForm', STAFF], ['restoreConsentFormFields', STAFF], ['restoreConsentForm', STAFF], ['undoConsentReview', ADMIN], ['approveAndNotify', ADMIN],
 ['remindConsent', STAFF], ['getConsentTemplates', STAFF], ['saveConsentTemplate', STAFF], ['deleteConsentTemplate', STAFF], ['restoreConsentTemplate', STAFF],
 ['getConsentCompliance', ADMIN], ['getConsentAudit', STAFF], ['getMyConsentFormsPro', ['Parent']], ['getConsentDetailPro', ['Parent']],
 ['signConsentFormPro', ['Parent']], ['declineConsentFormPro', ['Parent']], ['retractConsentResponse', ['Parent']], ['getConsentBadge', ['Founder', 'Manager', 'Teacher', 'Parent']]
].forEach(([name, roles]) => router.post('/' + name, requireRole.apply(null, roles), pro[name]));

module.exports = router;
