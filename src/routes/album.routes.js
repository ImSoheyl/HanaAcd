const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/album.controller');

// نقشه‌ی مهاجرت: Album.gs  →  نقش‌های مجاز: Founder, Manager, Teacher, Parent
// getClassAlbumForTeacher (Teacher) و getClassAlbumForManager (Manager/Founder) داخل کنترلر محدودتر شده‌اند.

const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager', 'Teacher', 'Parent'));

router.post('/publishClassAlbumPhoto', ctrl.publishClassAlbumPhoto);
router.post('/addClassAlbumPost', ctrl.addClassAlbumPost);
router.post('/deleteClassAlbumPost', ctrl.deleteClassAlbumPost);
router.post('/toggleAlbumPostLike', ctrl.toggleAlbumPostLike);
router.post('/addAlbumComment', ctrl.addAlbumComment);
router.post('/deleteAlbumComment', ctrl.deleteAlbumComment);
router.post('/getAlbumComments', ctrl.getAlbumComments);
router.post('/getAlbumEngagementSummary', ctrl.getAlbumEngagementSummary);
router.post('/getStudentsForAlbumPicker', ctrl.getStudentsForAlbumPicker);
router.post('/getClassAlbumForTeacher', ctrl.getClassAlbumForTeacher);
router.post('/getClassAlbumForManager', ctrl.getClassAlbumForManager);
router.post('/getClassAlbumForParent', ctrl.getClassAlbumForParent);
router.post('/toggleAlbumPublicVisible', ctrl.toggleAlbumPublicVisible);
router.post('/getAlbumFeed', ctrl.getAlbumFeed);
router.post('/updateAlbumPosts', ctrl.updateAlbumPosts);
router.post('/deleteAlbumPosts', ctrl.deleteAlbumPosts);
router.post('/getAlbumPendingCount', ctrl.getAlbumPendingCount);

module.exports = router;
