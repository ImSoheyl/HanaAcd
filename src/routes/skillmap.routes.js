const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/skillMap.controller');

const router = express.Router();
router.use(requireAuth, requireRole('Teacher', 'Manager', 'Founder', 'Parent'));
router.post('/getSkillGraph', ctrl.getSkillGraph);
router.post('/getStudentSkillMap', ctrl.getStudentSkillMap);
router.post('/getClassSkillMap', requireRole('Teacher', 'Manager', 'Founder'), ctrl.getClassSkillMap);
router.post('/getSkillHistory', ctrl.getSkillHistory);
router.post('/savePrereqs', requireRole('Manager', 'Founder'), ctrl.savePrereqs);
router.post('/resetPrereqs', requireRole('Manager', 'Founder'), ctrl.resetPrereqs);
module.exports = router;
