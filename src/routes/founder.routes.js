const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/founder.controller');

// نقشه‌ی مهاجرت: Founder.gs  →  نقش‌های مجاز: Founder

const router = express.Router();
router.use(requireAuth, requireRole('Founder'));

router.post('/getManagersList', ctrl.getManagersList);
router.post('/addManager', ctrl.addManager);
router.post('/resetManagerPassword', ctrl.resetManagerPassword);
router.post('/updateManager', ctrl.updateManager);
router.post('/toggleManagerStatus', ctrl.toggleManagerStatus);
router.post('/getFounderLogs', ctrl.getFounderLogs);
router.post('/diagnoseParentAccount', ctrl.diagnoseParentAccount);
router.post('/findBrokenParentLinks', ctrl.findBrokenParentLinks);
router.post('/runMaintenance', ctrl.runMaintenance);

module.exports = router;
