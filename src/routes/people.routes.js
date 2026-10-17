const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/people.controller');

// پروفایلِ تکمیلیِ دانش‌آموز/معلم/مدیر — فقط Manager و Founder
const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager'));

router.post('/getStudentProfile', ctrl.getStudentProfile);
router.post('/saveStudentProfile', ctrl.saveStudentProfile);
router.post('/getStaffProfile', ctrl.getStaffProfile);
router.post('/saveStaffProfile', ctrl.saveStaffProfile);
router.post('/getStaffSalaryMap', ctrl.getStaffSalaryMap);
router.post('/getStudentOverview', ctrl.getStudentOverview);
router.post('/bulkMoveStudents', ctrl.bulkMoveStudents);
router.post('/bulkSetStatus', ctrl.bulkSetStatus);
router.post('/getPersonActivity', ctrl.getPersonActivity);

module.exports = router;
