const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/incidents.controller');

const router = express.Router();
router.use(requireAuth);
router.post('/meta', ctrl.meta);
router.post('/create', requireRole('Teacher', 'Manager', 'Founder'), ctrl.create);
router.post('/students', requireRole('Teacher', 'Manager', 'Founder'), ctrl.students);
router.post('/list', requireRole('Parent', 'Teacher', 'Manager', 'Founder'), ctrl.list);
router.post('/acknowledge', requireRole('Parent'), ctrl.acknowledge);
router.post('/update', requireRole('Manager', 'Founder'), ctrl.update);
router.post('/stats', requireRole('Manager', 'Founder'), ctrl.stats);
router.post('/getHealth', requireRole('Parent', 'Teacher', 'Manager', 'Founder'), ctrl.getHealth);
router.post('/saveHealth', requireRole('Parent', 'Manager', 'Founder'), ctrl.saveHealth);
module.exports = router;
