const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/signatures.controller');

// نقشه‌ی مهاجرت: Signatures.gs  →  نقش‌های مجاز: Founder, Manager, Teacher, Parent
// saveInstitutionStamp داخل کنترلر به Manager/Founder محدود شده (دقیقاً مثل Signatures.gs).

const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager', 'Teacher', 'Parent'));

router.post('/saveMySignature', ctrl.saveMySignature);
router.post('/removeMySignature', ctrl.removeMySignature);
router.post('/getMySignature', ctrl.getMySignature);
router.post('/saveInstitutionStamp', ctrl.saveInstitutionStamp);
router.post('/getSignatureSettingsBundle', ctrl.getSignatureSettingsBundle);

module.exports = router;
