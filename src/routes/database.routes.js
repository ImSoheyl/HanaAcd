const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const { requireVaultAccess } = require('../middleware/dbVault');
const { sensitiveLimiter } = require('../middleware/rateLimit');
const ctrl = require('../controllers/database.controller');

// کنترل مستقیمِ دیتابیس — فقط مؤسس، و فقط بعد از تاییدِ دوبارهٔ رمز عبور (ولت)

const router = express.Router();
router.use(requireAuth, requireRole('Founder'));

// گیتِ ورودی: نیازی به ولت ندارد (خودش ولت را صادر می‌کند)
router.post('/verifyVaultAccess', sensitiveLimiter, ctrl.verifyVaultAccess);

// همه‌ی مسیرهای دیگر، از این‌جا به بعد، نیازمندِ هدرِ X-DB-Vault معتبر هستند
router.use(requireVaultAccess);

router.post('/getStatus', ctrl.getStatus);
router.post('/getStorageStats', ctrl.getStorageStats);
router.post('/optimizeTable', ctrl.optimizeTable);
router.post('/getTableRows', ctrl.getTableRows);
router.post('/insertRow', ctrl.insertRow);
router.post('/updateRow', ctrl.updateRow);
router.post('/getDeleteImpact', ctrl.getDeleteImpact);
router.post('/deleteRowCascade', ctrl.deleteRowCascade);
router.post('/deleteRow', ctrl.deleteRow);
router.post('/deleteRowsBulk', ctrl.deleteRowsBulk);
router.post('/wipeAllKeepFounder', ctrl.wipeAllKeepFounder);
router.post('/getWipePlan', ctrl.getWipePlan);
router.post('/wipeData', ctrl.wipeData);
router.post('/truncateTable', ctrl.truncateTable);
router.post('/exportBackup', ctrl.exportBackup);
router.post('/importBackup', ctrl.importBackup);

module.exports = router;
