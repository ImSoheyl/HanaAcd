const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/messages.controller');
const pro = require('../controllers/messagesPro.controller');

// نقشه‌ی مهاجرت: Messages.gs  →  نقش‌های مجاز: Founder, Manager, Teacher, Parent

const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager', 'Teacher', 'Parent'));

router.post('/getMessageableContacts', ctrl.getMessageableContacts);
router.post('/sendDirectMessage', ctrl.sendDirectMessage);
router.post('/getConversationThread', ctrl.getConversationThread);
router.post('/getUnreadMessageCount', ctrl.getUnreadMessageCount);
// نقشِ والد نباید اطلاعیه بسازد/حذف کند یا پیش‌نویس‌ها و صفِ تأییدِ مدیریت را ببیند (قبلاً فقط requireRole کلی روی روتر بود)
const staff = requireRole('Founder', 'Manager', 'Teacher');
const parentOnly = requireRole('Parent');
router.post('/sendAnnouncement', staff, ctrl.sendAnnouncement);
router.post('/getAnnouncementsForParent', parentOnly, ctrl.getAnnouncementsForParent);
router.post('/getAnnouncementsForManagement', staff, ctrl.getAnnouncementsForManagement);
router.post('/deleteAnnouncement', staff, ctrl.deleteAnnouncement);
router.post('/getMyClassStudentsForAnnouncement', requireRole('Teacher'), ctrl.getMyClassStudentsForAnnouncement);

// ----- پیام‌ها (نسخه‌یِ جدید) -----
['sendBulkDirect', 'deleteDirectMessage', 'restoreDirectMessage', 'updateScheduledMessage', 'reactToMessage'].forEach((n) => router.post('/' + n, ctrl[n]));
const STAFF_ONLY = ['updateAnnouncement', 'setAnnouncementStatus', 'restoreAnnouncementStatuses', 'restoreAnnouncement', 'reviewAnnouncement', 'undoReviewAnnouncement', 'getAnnouncementReach', 'remindUnread', 'getModerationQueue', 'resolveFlag', 'getMessagePolicy', 'saveMessagePolicy', 'getMessagingAnalytics'];
Object.keys(pro).forEach((n) => router.post('/' + n, STAFF_ONLY.indexOf(n) > -1 ? staff : (req, res, next) => next(), pro[n]));

module.exports = router;
