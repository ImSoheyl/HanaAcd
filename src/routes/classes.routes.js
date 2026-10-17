const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/classes.controller');

// نقشه‌ی مهاجرت: Classes.gs  →  نقش‌های مجاز: Founder, Manager

const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager'));

router.post('/getClassesListFull', ctrl.getClassesListFull);
router.post('/addClass', ctrl.addClass);
router.post('/updateClass', ctrl.updateClass);
router.post('/deleteClass', ctrl.deleteClass);
router.post('/getClassDetail', ctrl.getClassDetail);
router.post('/getAvailableStudentsForClass', ctrl.getAvailableStudentsForClass);
router.post('/addExistingStudentToClass', ctrl.addExistingStudentToClass);
router.post('/assignClassTeacher', ctrl.assignClassTeacher);
router.post('/generateStudentRosterPdf', ctrl.generateStudentRosterPdf);

module.exports = router;
