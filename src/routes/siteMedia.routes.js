const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/siteMedia.controller');

const router = express.Router();
router.use(requireAuth, requireRole('Manager', 'Founder'));

router.post('/getSiteMediaOverview', ctrl.getSiteMediaOverview);
router.post('/setHeroImage', ctrl.setHeroImage);
router.post('/removeHeroImage', ctrl.removeHeroImage);
router.post('/getSiteContent', ctrl.getSiteContent);
router.post('/saveSiteContent', ctrl.saveSiteContent);
router.post('/setSiteImage', ctrl.setSiteImage);
router.post('/removeSiteImage', ctrl.removeSiteImage);

module.exports = router;
