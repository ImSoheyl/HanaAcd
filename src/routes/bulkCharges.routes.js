const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/bulkCharges.controller');

// نقشه‌ی مهاجرت: BulkCharges.gs  →  نقش‌های مجاز: Founder, Manager

const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager'));

router.post('/getActiveStudentsForBulkCharge', ctrl.getActiveStudentsForBulkCharge);
router.post('/addBulkTuitionCharge', ctrl.addBulkTuitionCharge);
router.post('/listBulkCharges', ctrl.listBulkCharges);

module.exports = router;
