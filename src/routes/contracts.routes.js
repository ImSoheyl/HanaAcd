const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/contracts.controller');

// نقشه‌ی مهاجرت: ContractPdfServer.gs
const router = express.Router();
router.use(requireAuth);
router.post('/generateStudentContractsPdf', requireRole('Founder', 'Manager'), ctrl.generateStudentContractsPdf);
router.post('/getContractsOverview', requireRole('Founder', 'Manager'), ctrl.getContractsOverview);
router.post('/getMyContractsStatus', requireRole('Parent'), ctrl.getMyContractsStatus);
router.post('/signMyChildContracts', requireRole('Parent'), ctrl.signMyChildContracts);
router.post('/downloadMyChildContractsPdf', requireRole('Parent'), ctrl.downloadMyChildContractsPdf);
module.exports = router;
