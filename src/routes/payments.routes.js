const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/payments.controller');

// نقشه‌ی مهاجرت: Payments.gs
// getPaymentSettings برایِ هر نقشِ واردشده‌ای آزاد است (مثلِ نسخه‌ی اصلی)؛
// بقیه محدود به نقشِ مربوطه‌اند.

const router = express.Router();
router.use(requireAuth);
const adminOnly = requireRole('Founder', 'Manager');
const parentOnly = requireRole('Parent');

router.post('/getPaymentSettings', ctrl.getPaymentSettings);
router.post('/savePaymentSettings', adminOnly, ctrl.savePaymentSettings);
router.post('/getPaymentRequestsForReview', adminOnly, ctrl.getPaymentRequestsForReview);
router.post('/reviewPaymentRequest', adminOnly, ctrl.reviewPaymentRequest);
router.post('/editPaymentRequest', adminOnly, ctrl.editPaymentRequest);
router.post('/deletePaymentRequest', adminOnly, ctrl.deletePaymentRequest);

router.post('/createPaypingPaymentRequest', parentOnly, ctrl.createPaypingPaymentRequest);
router.post('/createZarinpalPayment', parentOnly, ctrl.createZarinpalPayment);
router.post('/getPaymentRequestReceipt', ctrl.getPaymentRequestReceipt);
router.post('/getOnlineTransactions', adminOnly, ctrl.getOnlineTransactions);
router.post('/submitTuitionPayment', parentOnly, ctrl.submitTuitionPayment);
router.post('/getMyPaymentRequests', parentOnly, ctrl.getMyPaymentRequests);

module.exports = router;
