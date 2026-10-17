const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/pickup.controller');

const router = express.Router();
router.use(requireAuth);

// ولی
router.post('/listPeople', requireRole('Parent'), ctrl.listPeople);
router.post('/savePerson', requireRole('Parent'), ctrl.savePerson);
router.post('/removePerson', requireRole('Parent'), ctrl.removePerson);
router.post('/createPickup', requireRole('Parent'), ctrl.createPickup);
router.post('/myPickups', requireRole('Parent'), ctrl.myPickups);
router.post('/getTicket', requireRole('Parent'), ctrl.getTicket);
router.post('/cancelPickup', requireRole('Parent'), ctrl.cancelPickup);
router.post('/respondApproval', requireRole('Parent'), ctrl.respondApproval);
// کادر
router.post('/verify', requireRole('Teacher', 'Manager', 'Founder'), ctrl.verify);
router.post('/confirmHandover', requireRole('Teacher', 'Manager', 'Founder'), ctrl.confirmHandover);
router.post('/rejectPickup', requireRole('Teacher', 'Manager', 'Founder'), ctrl.rejectPickup);
router.post('/peek', requireRole('Teacher', 'Manager', 'Founder'), ctrl.peek);
router.post('/board', requireRole('Teacher', 'Manager', 'Founder'), ctrl.board);
// مدیر/مؤسس
router.post('/history', requireRole('Manager', 'Founder'), ctrl.history);
router.post('/pickupDetail', requireRole('Manager', 'Founder'), ctrl.pickupDetail);
router.post('/getSettings', requireRole('Manager', 'Founder'), ctrl.getSettings);
router.post('/saveSettings', requireRole('Manager', 'Founder'), ctrl.saveSettings);

module.exports = router;
