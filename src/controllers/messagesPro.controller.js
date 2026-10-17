/**
 * بخشِ پیام‌ها — امکاناتِ تکمیلی: وضعیتِ گفتگو (پین/آرشیو/پیش‌نویس)، قالب‌ها، مدیریتِ اطلاعیه
 * (ویرایش/وضعیت/تأیید/دیده‌شدن)، گزارش‌دهی و صفِ نظارت، تحلیل و سیاست‌ها.
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { teacherOwnClassId } = require('../utils/classHelpers');
const H = require('../utils/messageHelpers');
const base = require('./messages.controller');
const I = base._internal;

const isAdmin = (s) => s.role === 'Manager' || s.role === 'Founder';
const undoTrash = require('../utils/undoTrash');
const fail = (res, message) => res.json({ success: false, message });
const safe = (fn) => (req, res) => { try { fn(req, res); } catch (err) { res.json({ success: false, message: `خطای سیستمی: ${err.message}` }); } };

/* ---------------- وضعیتِ گفتگو ---------------- */
const STATE_KEYS = { pinned: 'Pinned', archived: 'Archived', markedUnread: 'MarkedUnread' };
function applyState(session, contacts, otherId, patch) {
  if (!contacts.some((c) => String(c.id) === String(otherId))) return false;
  const p = {};
  Object.keys(STATE_KEYS).forEach((k) => { if (patch[k] != null) p[STATE_KEYS[k]] = !!patch[k]; });
  if (patch.draft != null) { p.Draft = String(patch.draft).slice(0, 4000); p.DraftAt = p.Draft ? new Date().toISOString() : ''; }
  if (p.Archived === true && patch.pinned == null) p.Pinned = false; // آرشیو، پین را برمی‌دارد
  H.setConvState(session.userId, otherId, p);
  return true;
}
const setConversationState = safe((req, res) => {
  const { otherUserId, patch } = req.body || {};
  const contacts = I.buildMessageableContacts(req.session);
  if (!applyState(req.session, contacts, otherUserId, patch || {})) return fail(res, 'گفتگو یافت نشد.');
  res.json({ success: true });
});
/** عملیاتِ گروهی روی چند گفتگو؛ پاسخ شاملِ «حالتِ قبلی» برایِ واگرد است */
const bulkConversationState = safe((req, res) => {
  const { ids, action } = req.body || {};
  const list = Array.isArray(ids) ? [...new Set(ids.map(String))].slice(0, 300) : [];
  if (!list.length) return fail(res, 'گفتگویی انتخاب نشده است.');
  const contacts = I.buildMessageableContacts(req.session);
  const map = { read: { markedUnread: false }, unread: { markedUnread: true }, archive: { archived: true }, unarchive: { archived: false }, pin: { pinned: true }, unpin: { pinned: false } };
  const patch = map[action];
  if (!patch) return fail(res, 'عملیات نامعتبر است.');
  const previous = [];
  list.forEach((id) => {
    const c = contacts.find((x) => String(x.id) === id); if (!c) return;
    previous.push({ id, pinned: c.pinned, archived: c.archived, markedUnread: c.markedUnread });
    if (action === 'read' && c.unreadCount) {
      db.update('DirectMessages', (m) => String(m.FromUserId) === id && String(m.ToUserId) === String(req.session.userId) && !m.IsRead, { IsRead: true });
    }
    applyState(req.session, contacts, id, patch);
  });
  res.json({ success: true, count: previous.length, previous });
});
/** بازگردانیِ یک دسته از حالت‌ها (واگرد) */
const restoreConversationStates = safe((req, res) => {
  const { previous } = req.body || {};
  const contacts = I.buildMessageableContacts(req.session);
  (Array.isArray(previous) ? previous : []).slice(0, 300).forEach((p) => applyState(req.session, contacts, p.id, { pinned: p.pinned, archived: p.archived, markedUnread: p.markedUnread }));
  res.json({ success: true });
});

/* ---------------- قالب‌ها ---------------- */
const getMessageTemplates = safe((req, res) => {
  const me = String(req.session.userId);
  const list = db.filter('MessageTemplates', (t) => String(t.OwnerUserID) === me || (t.Shared && req.session.role !== 'Parent'))
    .map((t) => ({ id: t.TemplateID, title: t.Title, body: t.Body, category: t.Category || 'عمومی', shared: !!t.Shared, mine: String(t.OwnerUserID) === me, owner: t.OwnerName, uses: Number(t.Uses) || 0 }));
  list.sort((a, b) => b.uses - a.uses);
  res.json({ success: true, templates: list });
});
const saveMessageTemplate = safe((req, res) => {
  const f = (req.body && req.body.form) || {};
  const title = String(f.title || '').trim().slice(0, 60), body = String(f.body || '').trim().slice(0, 1000);
  if (!title || !body) return fail(res, 'عنوان و متنِ قالب لازم است.');
  const shared = !!f.shared && isAdmin(req.session);
  if (f.id) {
    const t = db.find('MessageTemplates', (x) => x.TemplateID === f.id);
    if (!t || (String(t.OwnerUserID) !== String(req.session.userId) && !isAdmin(req.session))) return fail(res, 'قالب یافت نشد.');
    db.update('MessageTemplates', (x) => x.TemplateID === f.id, { Title: title, Body: body, Category: String(f.category || 'عمومی').slice(0, 24), Shared: shared || (t.Shared && isAdmin(req.session) ? !!f.shared : !!t.Shared) });
    return res.json({ success: true, id: f.id });
  }
  const id = newId('MT-');
  db.insert('MessageTemplates', { TemplateID: id, OwnerUserID: req.session.userId, OwnerName: req.session.fullName || '', Title: title, Body: body, Category: String(f.category || 'عمومی').slice(0, 24), Shared: shared, Uses: 0, CreatedAt: new Date().toISOString() });
  res.json({ success: true, id });
});
const deleteMessageTemplate = safe((req, res) => {
  const { id } = req.body || {};
  const t = db.find('MessageTemplates', (x) => x.TemplateID === id);
  if (!t || (String(t.OwnerUserID) !== String(req.session.userId) && !isAdmin(req.session))) return fail(res, 'قالب یافت نشد.');
  undoTrash.put('tpl', id, req.session.userId, t);
  db.remove('MessageTemplates', (x) => x.TemplateID === id);
  res.json({ success: true, snapshot: t });
});
const restoreMessageTemplate = safe((req, res) => {
  const sid = req.body && req.body.snapshot && req.body.snapshot.TemplateID;
  const t = sid ? undoTrash.take('tpl', sid, req.session.userId) : null; // فقط ردیفی که خودِ سرور حذف کرده؛ نه هر چیزی که کلاینت بفرستد
  if (!t) return fail(res, 'قابل بازگرداندن نیست (مهلتِ واگرد تمام شده).');
  if (!db.find('MessageTemplates', (x) => x.TemplateID === t.TemplateID)) db.insert('MessageTemplates', t);
  res.json({ success: true });
});

/* ---------------- مدیریتِ اطلاعیه ---------------- */
function annOwnerOrAdmin(session, a) { return a && (String(a.AuthorUserID) === String(session.userId) || isAdmin(session)); }
const updateAnnouncement = safe((req, res) => {
  const { id, patch } = req.body || {}; const p = patch || {};
  const a = db.find('Announcements', (x) => x.AnnouncementID === id);
  if (!annOwnerOrAdmin(req.session, a)) return fail(res, 'اطلاعیه یافت نشد یا اجازه ندارید.');
  const upd = {};
  if (p.title != null) upd.Title = String(p.title).trim().slice(0, 120);
  if (p.body != null) { const b = String(p.body).trim(); if (!b) return fail(res, 'متنِ اطلاعیه خالی است.'); upd.Body = b.slice(0, 4000); }
  if (p.priority != null) upd.Priority = H.cleanPriority(p.priority);
  if (p.pinned != null) upd.Pinned = !!p.pinned;
  db.update('Announcements', (x) => x.AnnouncementID === id, upd);
  res.json({ success: true, previous: { title: a.Title, body: a.Body, priority: a.Priority || 'Normal', pinned: !!a.Pinned } });
});
/** تغییرِ وضعیتِ گروهی: publish / draft / archive / unarchive — با رعایتِ سیاستِ تأییدِ اطلاعیه‌یِ معلم */
const setAnnouncementStatus = safe((req, res) => {
  const { ids, status } = req.body || {};
  const list = Array.isArray(ids) ? ids.slice(0, 200) : [];
  if (['Published', 'Draft', 'Archived'].indexOf(status) === -1) return fail(res, 'وضعیتِ نامعتبر.');
  const policy = H.getPolicy(); const previous = []; let changed = 0, queued = 0;
  list.forEach((id) => {
    const a = db.find('Announcements', (x) => x.AnnouncementID === id);
    if (!annOwnerOrAdmin(req.session, a)) return;
    const cur = a.Status || 'Published';
    if (cur === 'Pending' && !isAdmin(req.session) && status !== 'Draft') return;
    previous.push({ id, status: cur, scheduledAt: a.ScheduledAt || '' });
    let next = status;
    if (status === 'Published') {
      if (req.session.role === 'Teacher' && policy.teacherAnnounceApproval && cur !== 'Archived') { next = 'Pending'; queued += 1; }
      else if (a.ScheduledAt && new Date(a.ScheduledAt).getTime() > Date.now()) next = 'Scheduled';
    }
    const upd = { Status: next };
    if (next === 'Published' && cur !== 'Published' && cur !== 'Archived') upd.CreatedAt = new Date().toISOString();
    db.update('Announcements', (x) => x.AnnouncementID === id, upd);
    if (next === 'Published' && cur !== 'Published' && cur !== 'Archived') H.pushAnnouncement(Object.assign({}, a, upd));
    changed += 1;
  });
  res.json({ success: true, changed, queued, previous });
});
const restoreAnnouncementStatuses = safe((req, res) => {
  const policy = H.getPolicy();
  (Array.isArray((req.body || {}).previous) ? req.body.previous : []).slice(0, 200).forEach((p) => {
    const a = db.find('Announcements', (x) => x.AnnouncementID === p.id);
    if (!p || ['Published', 'Draft', 'Scheduled', 'Pending', 'Archived'].indexOf(p.status) === -1) return;
    // معلم با دستکاریِ «previous» نمی‌تواند اطلاعیه‌ی Draft/Pending خودش را بدونِ تأییدِ مدیر Published کند
    if (a && !isAdmin(req.session) && p.status === 'Published' && policy.teacherAnnounceApproval && (a.Status === 'Draft' || a.Status === 'Pending')) return;
    if (a && !isAdmin(req.session) && p.status === 'Pending' && a.Status !== 'Pending') return;
    if (annOwnerOrAdmin(req.session, a)) db.update('Announcements', (x) => x.AnnouncementID === p.id, { Status: p.status, ScheduledAt: p.scheduledAt || '' });
  });
  res.json({ success: true });
});
const restoreAnnouncement = safe((req, res) => {
  const sid = req.body && req.body.snapshot && req.body.snapshot.AnnouncementID;
  const a = sid ? undoTrash.take('ann', sid, req.session.userId) : null;
  if (!a) return fail(res, 'قابل بازگرداندن نیست (مهلتِ واگرد تمام شده).');
  if (!db.find('Announcements', (x) => x.AnnouncementID === a.AnnouncementID)) db.insert('Announcements', a);
  res.json({ success: true });
});
/** تأیید/ردِ اطلاعیه‌یِ معلم توسطِ مدیر یا مؤسس */
const reviewAnnouncement = safe((req, res) => {
  if (!isAdmin(req.session)) return fail(res, 'دسترسی غیرمجاز.');
  const { id, decision, note } = req.body || {};
  const a = db.find('Announcements', (x) => x.AnnouncementID === id);
  if (!a || a.Status !== 'Pending') return fail(res, 'اطلاعیه‌یِ در انتظارِ تأیید یافت نشد.');
  const now = new Date().toISOString();
  if (decision === 'approve') {
    const future = a.ScheduledAt && new Date(a.ScheduledAt).getTime() > Date.now();
    const upd = { Status: future ? 'Scheduled' : 'Published', ReviewedBy: req.session.fullName || '', ReviewedAt: now, ReviewNote: '' };
    if (!future) upd.CreatedAt = now;
    db.update('Announcements', (x) => x.AnnouncementID === id, upd);
    if (!future) H.pushAnnouncement(Object.assign({}, a, upd));
  } else if (decision === 'reject') {
    const n = String(note || '').trim().slice(0, 300);
    if (!n) return fail(res, 'برایِ بازگرداندن، دلیل را بنویسید.');
    db.update('Announcements', (x) => x.AnnouncementID === id, { Status: 'Draft', ReviewedBy: req.session.fullName || '', ReviewedAt: now, ReviewNote: n });
  } else return fail(res, 'تصمیم نامعتبر است.');
  logAction(req.session.userId, req.session.fullName, 'ANNOUNCEMENT_REVIEW', id + ':' + decision);
  res.json({ success: true });
});
const undoReviewAnnouncement = safe((req, res) => {
  if (!isAdmin(req.session)) return fail(res, 'دسترسی غیرمجاز.');
  const a = db.find('Announcements', (x) => x.AnnouncementID === (req.body || {}).id);
  if (!a) return fail(res, 'یافت نشد.');
  db.update('Announcements', (x) => x.AnnouncementID === a.AnnouncementID, { Status: 'Pending', ReviewNote: '', ReviewedBy: '', ReviewedAt: '' });
  res.json({ success: true });
});

/* ---------------- دیده‌شدن / تأیید ---------------- */
const markAnnouncementsRead = safe((req, res) => {
  const ids = Array.isArray((req.body || {}).ids) ? req.body.ids.slice(0, 100) : [];
  const me = req.session.userId; let n = 0;
  ids.forEach((id) => {
    if (!db.find('Announcements', (a) => a.AnnouncementID === id && (!a.Status || a.Status === 'Published'))) return;
    if (db.find('AnnouncementReads', (r) => r.AnnouncementID === id && String(r.UserID) === String(me))) return;
    db.insert('AnnouncementReads', { ReadID: newId('AR-'), AnnouncementID: id, UserID: me, ReadAt: new Date().toISOString(), AckAt: '' }); n += 1;
  });
  res.json({ success: true, marked: n });
});
const ackAnnouncement = safe((req, res) => {
  const { id, undo } = req.body || {}; const me = req.session.userId;
  if (!db.find('Announcements', (a) => a.AnnouncementID === id && (!a.Status || a.Status === 'Published'))) return fail(res, 'اطلاعیه یافت نشد.');
  let r = db.find('AnnouncementReads', (x) => x.AnnouncementID === id && String(x.UserID) === String(me));
  if (!r) { db.insert('AnnouncementReads', { ReadID: newId('AR-'), AnnouncementID: id, UserID: me, ReadAt: new Date().toISOString(), AckAt: '' }); }
  db.update('AnnouncementReads', (x) => x.AnnouncementID === id && String(x.UserID) === String(me), { AckAt: undo ? '' : new Date().toISOString() });
  res.json({ success: true, acked: !undo });
});
const getAnnouncementReach = safe((req, res) => {
  const a = db.find('Announcements', (x) => x.AnnouncementID === (req.body || {}).id);
  if (!annOwnerOrAdmin(req.session, a)) return fail(res, 'دسترسی غیرمجاز.');
  const reads = {}; db.filter('AnnouncementReads', (r) => r.AnnouncementID === a.AnnouncementID).forEach((r) => { reads[String(r.UserID)] = r; });
  const people = H.announcementAudience(a).map((p) => ({ userId: p.userId, name: p.name, childName: p.childName, read: !!reads[String(p.userId)], acked: !!(reads[String(p.userId)] && reads[String(p.userId)].AckAt), readAt: reads[String(p.userId)] ? reads[String(p.userId)].ReadAt : '' }));
  people.sort((x, y) => Number(x.read) - Number(y.read));
  res.json({ success: true, people, total: people.length, read: people.filter((p) => p.read).length, acked: people.filter((p) => p.acked).length });
});
/** یادآوریِ یک‌ضرب به اولیایی که هنوز اطلاعیه را ندیده‌اند (فقط پوش) */
const remindUnread = safe((req, res) => {
  const a = db.find('Announcements', (x) => x.AnnouncementID === (req.body || {}).id);
  if (!annOwnerOrAdmin(req.session, a) || (a.Status && a.Status !== 'Published')) return fail(res, 'دسترسی غیرمجاز.');
  const read = {}; db.filter('AnnouncementReads', (r) => r.AnnouncementID === a.AnnouncementID).forEach((r) => { read[String(r.UserID)] = true; });
  const targets = H.announcementAudience(a).filter((p) => !read[String(p.userId)]);
  targets.forEach((p) => H.pushSafe(p.userId, { title: 'یادآوری: ' + (a.Title || 'اطلاعیه'), body: String(a.Body || '').slice(0, 80), tag: 'ann-' + a.AnnouncementID, url: '/panel.html#messages' }));
  res.json({ success: true, count: targets.length });
});

/* ---------------- گزارش و صفِ نظارت ---------------- */
const flagMessage = safe((req, res) => {
  const { messageId, announcementId, reason } = req.body || {}; const me = String(req.session.userId);
  const why = String(reason || '').trim().slice(0, 300);
  if (!why) return fail(res, 'دلیلِ گزارش را بنویسید.');
  let userA = '', userB = '';
  if (messageId) {
    const m = db.find('DirectMessages', (x) => x.MessageID === messageId);
    if (!m || (String(m.FromUserId) !== me && String(m.ToUserId) !== me)) return fail(res, 'پیام یافت نشد.');
    userA = m.FromUserId; userB = m.ToUserId;
    if (db.find('MessageFlags', (f) => f.MessageID === messageId && String(f.ReporterUserID) === me && f.Status === 'Open')) return fail(res, 'این پیام را قبلاً گزارش کرده‌اید.');
  } else if (announcementId) {
    if (!db.find('Announcements', (a) => a.AnnouncementID === announcementId)) return fail(res, 'اطلاعیه یافت نشد.');
  } else return fail(res, 'مورد نامعتبر.');
  const id = newId('FL-');
  db.insert('MessageFlags', { FlagID: id, MessageID: messageId || '', AnnouncementID: announcementId || '', ReporterUserID: req.session.userId, ReporterName: req.session.fullName || '', ReporterRole: req.session.role, Reason: why, Status: 'Open', Resolution: '', ResolvedBy: '', ResolvedAt: '', CreatedAt: new Date().toISOString(), UserA: userA, UserB: userB });
  res.json({ success: true, id, message: 'گزارش برای مدیریت ارسال شد.' });
});
const unflagMessage = safe((req, res) => {
  const f = db.find('MessageFlags', (x) => x.FlagID === (req.body || {}).id);
  if (!f || String(f.ReporterUserID) !== String(req.session.userId) || f.Status !== 'Open') return fail(res, 'یافت نشد.');
  db.remove('MessageFlags', (x) => x.FlagID === f.FlagID);
  res.json({ success: true });
});
const getModerationQueue = safe((req, res) => {
  if (!isAdmin(req.session)) return fail(res, 'دسترسی غیرمجاز.');
  H.releaseDueAnnouncements();
  const avatars = I.studentAvatarMap();
  const flags = db.all('MessageFlags').slice().sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt))).slice(0, 150).map((f) => {
    let context = [];
    let target = null;
    if (f.MessageID) {
      const all = db.all('DirectMessages').filter((m) => m.Status !== 'Scheduled' && ((m.FromUserId === f.UserA && m.ToUserId === f.UserB) || (m.FromUserId === f.UserB && m.ToUserId === f.UserA)))
        .sort((a, b) => String(a.CreatedAt).localeCompare(String(b.CreatedAt)));
      const i = all.findIndex((m) => m.MessageID === f.MessageID);
      if (i > -1) {
        context = all.slice(Math.max(0, i - 2), i + 3).map((m) => ({ id: m.MessageID, from: m.FromName, fromRole: m.FromRole, body: m.Deleted && m.ModeratedBy ? '(حذف‌شده توسطِ مدیریت)' : (m.Deleted ? '(پس‌گرفته‌شده)' : m.Body), at: m.CreatedAt, flagged: m.MessageID === f.MessageID }));
        target = { from: all[i].FromName, fromRole: all[i].FromRole, to: all[i].ToName, toRole: all[i].ToRole };
      }
    } else if (f.AnnouncementID) {
      const a = db.find('Announcements', (x) => x.AnnouncementID === f.AnnouncementID);
      if (a) { context = [{ id: a.AnnouncementID, from: a.AuthorName, fromRole: a.AuthorRole, body: (a.Title ? a.Title + ' — ' : '') + a.Body, at: a.CreatedAt, flagged: true }]; target = { from: a.AuthorName, fromRole: a.AuthorRole, to: a.ScopeLabel, toRole: '' }; }
    }
    return { id: f.FlagID, messageId: f.MessageID, announcementId: f.AnnouncementID, reporter: f.ReporterName, reporterRole: f.ReporterRole, reason: f.Reason, status: f.Status, resolution: f.Resolution, resolvedBy: f.ResolvedBy, resolvedAt: f.ResolvedAt, createdAt: f.CreatedAt, context, target };
  });
  const pending = db.filter('Announcements', (a) => a.Status === 'Pending').map((a) => I.mapAnnouncementRow(a, avatars)).sort((x, y) => y.createdAtRaw - x.createdAtRaw);
  res.json({ success: true, flags, pending });
});
/** dismiss | remove (حذفِ پیام/اطلاعیه) | warn (یادآوریِ مدیریت به نویسنده) | reopen */
const resolveFlag = safe((req, res) => {
  if (!isAdmin(req.session)) return fail(res, 'دسترسی غیرمجاز.');
  const { id, action, note } = req.body || {};
  const f = db.find('MessageFlags', (x) => x.FlagID === id);
  if (!f) return fail(res, 'گزارش یافت نشد.');
  const now = new Date().toISOString(); const who = req.session.fullName || '';
  if (action === 'reopen') {
    db.update('MessageFlags', (x) => x.FlagID === id, { Status: 'Open', Resolution: '', ResolvedBy: '', ResolvedAt: '' });
    if (f.MessageID) db.update('DirectMessages', (m) => m.MessageID === f.MessageID && m.ModeratedBy, { Deleted: false, ModeratedBy: '' });
    return res.json({ success: true });
  }
  if (['dismiss', 'remove', 'warn'].indexOf(action) === -1) return fail(res, 'عملیات نامعتبر است.');
  if (action === 'remove') {
    if (f.MessageID) db.update('DirectMessages', (m) => m.MessageID === f.MessageID, { Deleted: true, ModeratedBy: who || 'مدیریت' });
    else if (f.AnnouncementID) db.update('Announcements', (a) => a.AnnouncementID === f.AnnouncementID, { Status: 'Archived' });
  }
  if (action === 'warn' && f.MessageID) {
    const m = db.find('DirectMessages', (x) => x.MessageID === f.MessageID);
    const author = m && db.find('Users', (u) => u.UserID === m.FromUserId);
    if (author) {
      db.insert('DirectMessages', { MessageID: newId('DM-'), FromUserId: req.session.userId, FromRole: req.session.role, FromName: who, ToUserId: author.UserID, ToRole: author.Role, ToName: author.FullName, Body: 'یادآوریِ مدیریت: ' + (String(note || '').trim() || 'لطفاً در پیام‌ها لحنِ محترمانه و حرفه‌ای را رعایت کنید.'), CreatedAt: now, IsRead: false, Priority: 'Important', Status: 'Sent', ScheduledAt: '', Deleted: false, Reactions: '', ModeratedBy: '' });
    }
  }
  db.update('MessageFlags', (x) => x.FlagID === id, { Status: action === 'dismiss' ? 'Dismissed' : 'Resolved', Resolution: action, ResolvedBy: who, ResolvedAt: now });
  logAction(req.session.userId, who, 'MESSAGE_FLAG_' + action.toUpperCase(), id);
  res.json({ success: true });
});

/* ---------------- سیاست‌ها ---------------- */
const getMessagePolicy = safe((req, res) => res.json({ success: true, policy: H.getPolicy() }));
const saveMessagePolicy = safe((req, res) => {
  if (!isAdmin(req.session)) return fail(res, 'دسترسی غیرمجاز.');
  const before = H.getPolicy();
  const policy = H.savePolicy((req.body && req.body.patch) || {});
  logAction(req.session.userId, req.session.fullName, 'MESSAGE_POLICY', JSON.stringify(policy));
  res.json({ success: true, policy, previous: before });
});

/* ---------------- تحلیل ---------------- */
function dayKey(ts) { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const getMessagingAnalytics = safe((req, res) => {
  if (!isAdmin(req.session)) return fail(res, 'دسترسی غیرمجاز.');
  H.releaseDueDirect(); H.releaseDueAnnouncements();
  const days = Math.min(60, Math.max(7, parseInt((req.body || {}).days, 10) || 14));
  const since = Date.now() - days * 86400000;
  const msgs = db.all('DirectMessages').filter((m) => (!m.Status || m.Status === 'Sent') && m.CreatedAt).map((m) => Object.assign({}, m, { ts: new Date(m.CreatedAt).getTime() }));
  const recent = msgs.filter((m) => m.ts >= since);
  const daily = []; for (let i = days - 1; i >= 0; i--) { const t = Date.now() - i * 86400000; daily.push({ key: dayKey(t), ts: t, dm: 0, ann: 0 }); }
  const idx = {}; daily.forEach((d, i) => { idx[d.key] = i; });
  recent.forEach((m) => { const k = dayKey(m.ts); if (idx[k] != null) daily[idx[k]].dm += 1; });
  const anns = db.all('Announcements').filter((a) => (!a.Status || a.Status === 'Published' || a.Status === 'Archived') && a.CreatedAt);
  anns.forEach((a) => { const k = dayKey(new Date(a.CreatedAt).getTime()); if (idx[k] != null) daily[idx[k]].ann += 1; });
  const hours = new Array(24).fill(0); recent.forEach((m) => { hours[new Date(m.ts).getHours()] += 1; });

  // پاسخ‌گویی: برایِ هر گفتگوی ولی↔معلم، فاصله‌یِ پیامِ ولی تا اولین پاسخِ معلم
  const pairs = {};
  msgs.forEach((m) => {
    const p = (m.FromRole === 'Parent' && m.ToRole === 'Teacher') ? { parent: m.FromUserId, teacher: m.ToUserId } : (m.FromRole === 'Teacher' && m.ToRole === 'Parent') ? { parent: m.ToUserId, teacher: m.FromUserId } : null;
    if (!p || m.Deleted) return;
    const k = p.parent + '|' + p.teacher; (pairs[k] = pairs[k] || { parent: p.parent, teacher: p.teacher, list: [] }).list.push(m);
  });
  const teacherStats = {}; const waiting = []; let respSum = 0, respN = 0;
  Object.keys(pairs).forEach((k) => {
    const pr = pairs[k]; pr.list.sort((a, b) => a.ts - b.ts);
    const tName = (pr.list.find((m) => m.FromRole === 'Teacher') || pr.list[0]);
    const tn = tName.FromRole === 'Teacher' ? tName.FromName : tName.ToName;
    const ts = teacherStats[pr.teacher] = teacherStats[pr.teacher] || { teacherId: pr.teacher, name: tn, sent: 0, received: 0, respSum: 0, respN: 0, waiting: 0 };
    let pendingFrom = 0;
    pr.list.forEach((m) => {
      if (m.FromRole === 'Parent') { ts.received += 1; if (!pendingFrom) pendingFrom = m.ts; }
      else { ts.sent += 1; if (pendingFrom) { const d = m.ts - pendingFrom; if (pendingFrom >= since) { ts.respSum += d; ts.respN += 1; respSum += d; respN += 1; } pendingFrom = 0; } }
    });
    if (pendingFrom && Date.now() - pendingFrom > 24 * 3600000) {
      ts.waiting += 1;
      const pm = pr.list.find((m) => m.FromRole === 'Parent'); waiting.push({ teacher: tn, parent: pm ? pm.FromName : '', hours: Math.round((Date.now() - pendingFrom) / 3600000), parentId: pr.parent, teacherId: pr.teacher });
    }
  });
  waiting.sort((a, b) => b.hours - a.hours);
  const teachers = Object.values(teacherStats).map((t) => ({ teacherId: t.teacherId, name: t.name, sent: t.sent, received: t.received, waiting: t.waiting, avgRespMin: t.respN ? Math.round(t.respSum / t.respN / 60000) : null })).sort((a, b) => b.waiting - a.waiting || b.received - a.received);

  // دیده‌شدنِ اطلاعیه‌ها
  const reads = {}; db.all('AnnouncementReads').forEach((r) => { (reads[r.AnnouncementID] = reads[r.AnnouncementID] || []).push(r); });
  const annStats = anns.filter((a) => (!a.Status || a.Status === 'Published') && new Date(a.CreatedAt).getTime() >= since).map((a) => {
    const aud = base._internal.announcementAudienceIds(a); const rs = (reads[a.AnnouncementID] || []).filter((r) => aud.indexOf(String(r.UserID)) > -1);
    return { id: a.AnnouncementID, title: a.Title || String(a.Body).slice(0, 40), scopeLabel: a.ScopeLabel, priority: a.Priority || 'Normal', audience: aud.length, read: rs.length, acked: rs.filter((r) => r.AckAt).length, at: a.CreatedAt };
  }).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 12);
  const totAud = annStats.reduce((s, a) => s + a.audience, 0), totRead = annStats.reduce((s, a) => s + a.read, 0);

  res.json({
    success: true, days,
    totals: {
      dm: recent.length, unreadBacklog: msgs.filter((m) => !m.IsRead && !m.Deleted).length,
      announcements: annStats.length, readRate: totAud ? Math.round(totRead / totAud * 100) : null,
      avgRespMin: respN ? Math.round(respSum / respN / 60000) : null, waiting24: waiting.length,
      pending: db.filter('Announcements', (a) => a.Status === 'Pending').length, openFlags: db.filter('MessageFlags', (f) => f.Status === 'Open').length
    },
    daily: daily.map((d) => ({ key: d.key, ts: d.ts, dm: d.dm, ann: d.ann })), hours, teachers, waiting: waiting.slice(0, 10), announcements: annStats
  });
});

module.exports = {
  setConversationState, bulkConversationState, restoreConversationStates,
  getMessageTemplates, saveMessageTemplate, deleteMessageTemplate, restoreMessageTemplate,
  updateAnnouncement, setAnnouncementStatus, restoreAnnouncementStatuses, restoreAnnouncement, reviewAnnouncement, undoReviewAnnouncement,
  markAnnouncementsRead, ackAnnouncement, getAnnouncementReach, remindUnread,
  flagMessage, unflagMessage, getModerationQueue, resolveFlag,
  getMessagePolicy, saveMessagePolicy, getMessagingAnalytics
};
