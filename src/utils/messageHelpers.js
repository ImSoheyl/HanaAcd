/**
 * کمکی‌هایِ مشترکِ بخشِ پیام‌ها: سیاست‌ها، وضعیتِ گفتگو، مخاطبِ اطلاعیه، آزادسازیِ پیام/اطلاعیه‌هایِ زمان‌بندی‌شده.
 */
const db = require('../db');
const { getSetting, setSetting } = require('./settings');
const { sendPushToUser } = require('./push');
const { notifyNewMessage } = require('../realtime');

const POLICY_KEY = 'MESSAGES_POLICY_JSON';
const DEFAULT_POLICY = {
  teacherAnnounceApproval: false, // اطلاعیه‌یِ معلم پیش از انتشار تأییدِ مدیر بخواهد؟
  parentToTeacher: true,          // اولیا اجازه‌یِ پیام‌دادن به معلم دارند؟
  quietStart: '21:00', quietEnd: '07:00', // ساعتِ سکوت: فقط هشدارِ «زمان‌بندی برای صبح» در رابط
  maxLen: 2000
};
const PRIORITIES = ['Normal', 'Important', 'Urgent'];
const REACTION_SET = ['❤️', '👍', '🙏', '😊', '👏'];

function getPolicy() {
  let saved = {};
  try { saved = JSON.parse(getSetting(POLICY_KEY) || '{}') || {}; } catch (e) { saved = {}; }
  return Object.assign({}, DEFAULT_POLICY, saved);
}
function savePolicy(patch) {
  const cur = getPolicy();
  const next = Object.assign({}, cur);
  if (patch.teacherAnnounceApproval != null) next.teacherAnnounceApproval = !!patch.teacherAnnounceApproval;
  if (patch.parentToTeacher != null) next.parentToTeacher = !!patch.parentToTeacher;
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (patch.quietStart && hhmm.test(patch.quietStart)) next.quietStart = patch.quietStart;
  if (patch.quietEnd && hhmm.test(patch.quietEnd)) next.quietEnd = patch.quietEnd;
  if (patch.maxLen != null) next.maxLen = Math.min(5000, Math.max(200, parseInt(patch.maxLen, 10) || DEFAULT_POLICY.maxLen));
  setSetting(POLICY_KEY, JSON.stringify(next));
  return next;
}

function cleanPriority(p) { return PRIORITIES.indexOf(p) > -1 ? p : 'Normal'; }
function isLiveStatus(s) { return !s || s === 'Published'; }

/** وضعیتِ گفتگو (پین/آرشیو/پیش‌نویس) برایِ یک کاربر و یک مخاطب */
function getConvState(userId, otherId) {
  return db.find('ConvState', (r) => String(r.UserID) === String(userId) && String(r.OtherUserID) === String(otherId));
}
function setConvState(userId, otherId, patch) {
  const now = new Date().toISOString();
  const cur = getConvState(userId, otherId);
  if (cur) { db.update('ConvState', (r) => r.StateID === cur.StateID, Object.assign({}, patch, { UpdatedAt: now })); return; }
  db.insert('ConvState', Object.assign({ StateID: 'CS-' + userId + '-' + otherId, UserID: userId, OtherUserID: otherId, Pinned: false, Archived: false, Draft: '', DraftAt: '', MarkedUnread: false, UpdatedAt: now }, patch));
}

/** شناسه‌یِ کاربریِ اولیایی که یک اطلاعیه برایشان است → [{userId, name}] */
function announcementAudience(a) {
  const scope = a.Scope || a.scope, scopeId = a.ScopeId != null ? a.ScopeId : a.scopeId;
  const students = db.filter('Students', (s) => s.Status === 'Active' && s.ParentUserID &&
    (scope === 'All' || (scope === 'Class' && String(s.ClassID) === String(scopeId)) || (scope === 'Student' && String(s.StudentID) === String(scopeId))));
  const seen = {}; const out = [];
  students.forEach((s) => { if (!seen[s.ParentUserID]) { seen[s.ParentUserID] = true; out.push({ userId: s.ParentUserID, name: s.ParentName || '', childName: s.FullName, classId: s.ClassID }); } });
  return out;
}

function pushSafe(userId, payload) {
  try { const r = sendPushToUser(userId, payload); if (r && r.catch) r.catch(() => {}); } catch (e) { /* ignore */ }
}

/** پیام‌هایِ زمان‌بندی‌شده‌یِ سررسیده را تحویل می‌دهد */
function releaseDueDirect() {
  const now = Date.now();
  const due = db.filter('DirectMessages', (m) => m.Status === 'Scheduled' && m.ScheduledAt && new Date(m.ScheduledAt).getTime() <= now && !m.Deleted);
  due.forEach((m) => {
    const at = new Date().toISOString();
    db.update('DirectMessages', (x) => x.MessageID === m.MessageID, { Status: 'Sent', CreatedAt: at });
    setConvState(m.ToUserId, m.FromUserId, { Archived: false });
    const msg = { id: m.MessageID, fromUserId: m.FromUserId, fromRole: m.FromRole, fromName: m.FromName, toUserId: m.ToUserId, toRole: m.ToRole, toName: m.ToName, body: m.Body, createdAt: new Date(at).getTime(), isRead: false, priority: m.Priority || 'Normal', mine: false };
    try { notifyNewMessage(m.ToUserId, m.FromUserId, msg); } catch (e) { /* ignore */ }
    pushSafe(m.ToUserId, { title: m.FromName || 'پیام جدید', body: String(m.Body || '').slice(0, 80), tag: 'dm-' + m.FromUserId, url: '/panel.html#messages' });
  });
  return due.length;
}
/** اطلاعیه‌هایِ زمان‌بندی‌شده‌یِ سررسیده را منتشر می‌کند */
function releaseDueAnnouncements() {
  const now = Date.now();
  const due = db.filter('Announcements', (a) => a.Status === 'Scheduled' && a.ScheduledAt && new Date(a.ScheduledAt).getTime() <= now);
  due.forEach((a) => {
    db.update('Announcements', (x) => x.AnnouncementID === a.AnnouncementID, { Status: 'Published', CreatedAt: new Date().toISOString() });
    pushAnnouncement(a);
  });
  return due.length;
}
function pushAnnouncement(a) {
  announcementAudience(a).forEach((p) => pushSafe(p.userId, { title: (a.Priority === 'Urgent' ? '🔴 ' : '') + (a.Title || 'اطلاعیه‌یِ جدید'), body: String(a.Body || '').slice(0, 90), tag: 'ann-' + a.AnnouncementID, url: '/panel.html#messages', requireInteraction: a.Priority === 'Urgent' }));
}

module.exports = { getPolicy, savePolicy, DEFAULT_POLICY, PRIORITIES, REACTION_SET, cleanPriority, isLiveStatus, getConvState, setConvState, announcementAudience, releaseDueDirect, releaseDueAnnouncements, pushAnnouncement, pushSafe };
