const express = require('express');
const { requireAuth } = require('../middleware/auth');
const ctrl = require('../controllers/push.controller');

const router = express.Router();

// کلیدِ عمومی نیاز به احراز ندارد (فرانت و Service Worker پیش از هر subscribeیی به آن نیاز دارند)
router.get('/publicKey', ctrl.publicKey);
router.post('/publicKey', ctrl.publicKey);

router.use(requireAuth);
router.post('/subscribe', ctrl.subscribe);
router.post('/unsubscribe', ctrl.unsubscribe);
router.post('/status', ctrl.status);
router.post('/test', ctrl.test);
router.post('/diagnostics', ctrl.diagnostics);

module.exports = router;
