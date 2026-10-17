const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/growth.controller');

// نقشه‌ی مهاجرت: Growth.gs  →  نقش‌های مجاز: Teacher, Manager, Founder, Parent
// نوشتن (updateSkillStatus/addGrowthLog) داخل کنترلر به «فقط معلمِ همان کلاس» محدود شده.

const router = express.Router();
router.use(requireAuth, requireRole('Teacher', 'Manager', 'Founder', 'Parent'));

router.post('/getSkillCatalog', ctrl.getSkillCatalog);
router.post('/getStudentGrowthProfile', ctrl.getStudentGrowthProfile);
router.post('/updateSkillStatus', ctrl.updateSkillStatus);
router.post('/addGrowthLog', ctrl.addGrowthLog);
router.post('/getMyClassGrowthOverview', requireRole('Teacher'), ctrl.getMyClassGrowthOverview);
router.post('/updateSkillsBulk', requireRole('Teacher'), ctrl.updateSkillsBulk);
router.post('/deleteGrowthLog', requireRole('Teacher'), ctrl.deleteGrowthLog);

module.exports = router;
