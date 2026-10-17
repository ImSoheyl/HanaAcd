const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/news.controller');

// نقشه‌ی مهاجرت: News.gs  →  نقش‌های مجاز: Founder, Manager

const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager'));

router.post('/getNewsListForManager', ctrl.getNewsListForManager);
router.post('/addNews', ctrl.addNews);
router.post('/updateNews', ctrl.updateNews);
router.post('/toggleNewsStatus', ctrl.toggleNewsStatus);
router.post('/deleteNews', ctrl.deleteNews);

module.exports = router;
