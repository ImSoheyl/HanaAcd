const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/systemSettings.controller');

// نقشه‌ی مهاجرت: SystemSettings.gs
// برخلاف بقیه‌ی ماژول‌ها، سطحِ دسترسی این‌جا یکسان نیست: خواندن برایِ هر
// نقشِ واردشده‌ای آزاد است، نوشتن فقط Manager/Founder (لینکِ سامانه فقط Founder).

const router = express.Router();
router.use(requireAuth);

router.post('/getSystemSettings', ctrl.getSystemSettings);
router.post('/saveSystemSettings', requireRole('Founder', 'Manager'), ctrl.saveSystemSettings);
router.post('/getAllStudentsForReports', requireRole('Founder', 'Manager'), ctrl.getAllStudentsForReports);

module.exports = router;
