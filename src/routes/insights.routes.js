const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/insights.controller');
const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager'));
router.post('/getManagementOverview', ctrl.getManagementOverview);
module.exports = router;
