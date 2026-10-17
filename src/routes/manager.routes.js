const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/manager.controller');
const financeCtrl = require('../controllers/finance.controller');

// نقشه‌ی مهاجرت: Manager.gs (+ بخشی از Dashboard.gs)  →  نقش‌های مجاز: Founder, Manager

const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager'));

router.post('/getClassesList', ctrl.getClassesList);
router.post('/addStudent', ctrl.addStudent);
router.post('/addTeacher', ctrl.addTeacher);
router.post('/getStudentsList', ctrl.getStudentsList);
router.post('/getTeachersList', ctrl.getTeachersList);
router.post('/getManagerBootstrapData', ctrl.getManagerBootstrapData);
router.post('/resetStudentParentPassword', ctrl.resetStudentParentPassword);
router.post('/updateStudent', ctrl.updateStudent);
router.post('/toggleStudentStatus', ctrl.toggleStudentStatus);
router.post('/updateTeacher', ctrl.updateTeacher);
router.post('/toggleTeacherStatus', ctrl.toggleTeacherStatus);
router.post('/resetTeacherPassword', ctrl.resetTeacherPassword);
// اضافه بر نقشه‌ی اولیه: getDashboardStats در Manager.gs/JavaScript.html هم مستقل هم داخل bootstrap صدا زده می‌شد
router.post('/getDashboardStats', ctrl.getDashboardStats);
router.post('/getAttendanceForDateGrouped', ctrl.getAttendanceForDateGrouped);
router.post('/getMyPayslips', financeCtrl.getMyPayslips);
router.post('/generateMyPayslipPdf', financeCtrl.generateMyPayslipPdf);

module.exports = router;
