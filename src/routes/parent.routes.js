const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/parent.controller');

// نقشه‌ی مهاجرت: Parent.gs  →  نقش‌های مجاز: Parent
// هر مسیر زیر معادل یک تابعِ google.script.run در Parent.gs است.

const router = express.Router();
router.use(requireAuth, requireRole('Parent'));

router.post('/getParentChildrenList', ctrl.getParentChildrenList);
router.post('/getParentChildDashboard', ctrl.getParentChildDashboard);
router.post('/generateWeeklyReportPdf', ctrl.generateWeeklyReportPdf);

module.exports = router;
