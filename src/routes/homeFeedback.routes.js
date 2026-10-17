const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/homeFeedback.controller');

// نقشه‌ی مهاجرت: HomeFeedback.gs  →  نقش‌های مجاز: Parent, Teacher, Manager, Founder
// getMyClassHomeFeedback (Teacher) و getAllHomeFeedback (Manager/Founder) داخل کنترلر محدودتر شده‌اند.

const router = express.Router();
router.use(requireAuth, requireRole('Parent', 'Teacher', 'Manager', 'Founder'));

router.post('/getHomeFeedbackForDate', ctrl.getHomeFeedbackForDate);
router.post('/saveHomeFeedback', ctrl.saveHomeFeedback);
router.post('/getHomeFeedbackForChild', ctrl.getHomeFeedbackForChild);
router.post('/getMyClassHomeFeedback', ctrl.getMyClassHomeFeedback);
router.post('/getMyClassHomeFeedbackRange', ctrl.getMyClassHomeFeedbackRange);
router.post('/getAllHomeFeedback', ctrl.getAllHomeFeedback);

module.exports = router;
