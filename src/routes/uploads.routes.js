const express = require('express');
const { requireAuth } = require('../middleware/auth');
const ctrl = require('../controllers/uploads.controller');

// پورتِ Image.gs — محدودیتِ نقش داخلِ خودِ کنترلر چک می‌شود.
const router = express.Router();
router.use(requireAuth);
router.post('/uploadImage', ctrl.uploadImage);
router.post('/uploadNewsImage', ctrl.uploadNewsImage);
router.post('/uploadProfileImage', ctrl.uploadProfileImage);
router.post('/uploadPaymentReceipt', ctrl.uploadPaymentReceipt);
router.post('/uploadClassAlbumPhoto', ctrl.uploadClassAlbumPhoto);
router.post('/uploadOwnProfilePhoto', ctrl.uploadOwnProfilePhoto);
router.post('/removeOwnProfilePhoto', ctrl.removeOwnProfilePhoto);
router.post('/uploadChildProfilePhoto', ctrl.uploadChildProfilePhoto);
router.post('/removeChildProfilePhoto', ctrl.removeChildProfilePhoto);
router.post('/getPhotoSettings', ctrl.getPhotoSettings);
router.post('/setPhotoPrefs', ctrl.setPhotoPrefs);
module.exports = router;
