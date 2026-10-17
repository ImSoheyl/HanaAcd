const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/teacher.controller');
const financeCtrl = require('../controllers/finance.controller');

// نقشه‌ی مهاجرت: Teacher.gs  →  نقش‌های مجاز: Teacher

const router = express.Router();
router.use(requireAuth, requireRole('Teacher'));

router.post('/getMyClassInfo', ctrl.getMyClassInfo);
router.post('/getAttendanceForDate', ctrl.getAttendanceForDate);
router.post('/saveAttendance', ctrl.saveAttendance);
router.post('/getStudentAttendanceHistory', ctrl.getStudentAttendanceHistory);
router.post('/getMyPayslips', financeCtrl.getMyPayslips);
router.post('/generateMyPayslipPdf', financeCtrl.generateMyPayslipPdf);

module.exports = router;
