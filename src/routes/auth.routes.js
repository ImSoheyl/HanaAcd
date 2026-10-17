const express = require('express');
const ctrl = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth');
const { loginLimiter, sensitiveLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.post('/login', loginLimiter, ctrl.login);
router.get('/session', ctrl.validateSessionHandler);
router.post('/logout', ctrl.logout);
router.post('/change-password', requireAuth, sensitiveLimiter, ctrl.changePassword);
router.post('/keep-password', requireAuth, sensitiveLimiter, ctrl.keepPassword);

module.exports = router;
