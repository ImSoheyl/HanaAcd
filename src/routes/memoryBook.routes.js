const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/memoryBook.controller');
const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager', 'Teacher', 'Parent'));
router.post('/buildMemoryBook', ctrl.buildMemoryBook);
module.exports = router;
