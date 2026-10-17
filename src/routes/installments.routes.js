const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/installments.controller');

// نقشه‌ی مهاجرت: Installments.gs  →  مدیریتی: Manager/Founder، مشاهده‌ی جدول: Parent

const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager', 'Parent'));
const adminOnly = requireRole('Founder', 'Manager');
const parentOnly = requireRole('Parent');

router.post('/addInstallmentPlanForStudent', adminOnly, ctrl.addInstallmentPlanForStudent);
router.post('/convertChargeToInstallmentPlan', adminOnly, ctrl.convertChargeToInstallmentPlan);
router.post('/getStudentInstallmentScheduleForManager', adminOnly, ctrl.getStudentInstallmentScheduleForManager);
router.post('/getOverdueDuesOverview', adminOnly, ctrl.getOverdueDuesOverview);
router.post('/getMyInstallmentSchedule', parentOnly, ctrl.getMyInstallmentSchedule);

module.exports = router;
