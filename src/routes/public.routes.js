const express = require('express');
const ctrl = require('../controllers/public.controller');

const router = express.Router();

router.get('/news', ctrl.getPublicNews);
router.get('/teachers', ctrl.getPublicTeachersShowcase);
router.get('/hero', ctrl.getPublicHero);
router.get('/stats', ctrl.getPublicStats);
router.get('/siteContent', ctrl.getPublicSiteContent);
router.get('/gallery', ctrl.getPublicGallery);
router.get('/sampleReport', ctrl.getPublicSampleReport);
router.get('/sampleReports', ctrl.getPublicSampleReports);
router.post('/submitEnrollment', ctrl.submitEnrollment);

module.exports = router;
