const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/enrollment.controller');

// نقشه‌ی مهاجرت: بخشِ مدیریتیِ Enrollment.gs  →  نقش‌های مجاز: Founder, Manager
// ثبتِ عمومیِ درخواست (بدون ورود) در public.routes.js است: POST /api/public/submitEnrollment

const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager'));

router.post('/getEnrollmentsList', ctrl.getEnrollmentsList);
router.post('/updateEnrollmentStatus', ctrl.updateEnrollmentStatus);

module.exports = router;
