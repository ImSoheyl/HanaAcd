/**
 * پورتِ Messages.gs — پیام مستقیم دوطرفه + اطلاعیه/کامنت.
 * دو مفهوم مجزا (دقیقاً مثل نسخه‌ی اپس‌اسکریپت):
 *  ۱) DirectMessages: گفتگوی یک‌به‌یک؛ فهرست مخاطبینِ مجاز سمت سرور enforce می‌شود
 *     (ولی↔معلمِ فرزندش+مدیران+مؤسس / معلم↔اولیای کلاسش+مدیران+مؤسس / مدیر و مؤسس↔همه)
 *  ۲) Announcements: پیامِ یک‌طرفه با دامنه‌ی All/Class/Student.
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { teacherOwnClassId, studentClassId } = require('../utils/classHelpers');
const { getParentChildrenList, isParentOfStudent } = require('../utils/parent');
const { findStudentName } = require('../utils/finance');
const { presenceMap, isOnline, lastActiveOf } = require('../utils/presence');
const { notifyNewMessage, notifyRead, notifyUpdate } = require('../realtime');
const H = require('../utils/messageHelpers');
const undoTrash = require('../utils/undoTrash');
const { clampStr } = require('../utils/inputs');

const ROLE_LABELS_FA = { Parent: 'ولی', Teacher: 'معلم', Manager: 'مدیر', Founder: 'مؤسس' };

/** آدرسِ عکسِ کاربر (برای چسباندن آواتار به فهرستِ مخاطبین/اطلاعیه‌ها) */
function userAvatarByUserId(userId) {
  const u = db.find('Users', (x) => String(x.UserID) === String(userId));
  return (u && u.ProfileImageUrl) || '';
}
function attachContactPhotos(list) {
  list.forEach((c) => { c.avatarUrl = userAvatarByUserId(c.id) || c.childAvatarUrl || ''; });
}

/** شناسه‌ی کلاس/معلمِ یک دانش‌آموز، برای ساختِ فهرستِ مخاطبینِ یک ولی */
function studentTeacherInfo(studentId) {
  const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
  if (!student) return null;
  const cls = db.find('Classes', (c) => c.ClassID === student.ClassID);
  if (!cls) return { classId: student.ClassID, className: '', teacherUserId: null, teacherName: '' };
  const teacher = db.find('Teachers', (t) => t.TeacherID === cls.TeacherID);
  const teacherUser = teacher ? db.find('Users', (u) => u.Role === 'Teacher' && String(u.LinkedID) === String(teacher.TeacherID) && u.Status === 'Active') : null;
  return {
    classId: cls.ClassID, className: cls.ClassName,
    teacherUserId: teacherUser ? teacherUser.UserID : null, teacherName: teacher ? teacher.FullName : ''
  };
}
/** گروه‌بندیِ دانش‌آموزان بر اساسِ حسابِ ولی — تا وقتی یک ولی چند فرزند دارد، فقط یک مخاطب برایش ساخته شود */
function groupByParent(students) {
  const byParent = {}; const order = [];
  students.forEach((s) => {
    if (!s.ParentUserID) return;
    if (!byParent[s.ParentUserID]) { byParent[s.ParentUserID] = { userId: s.ParentUserID, parentName: s.ParentName, children: [] }; order.push(s.ParentUserID); }
    byParent[s.ParentUserID].children.push({ id: s.StudentID, name: s.FullName, imageUrl: s.ImageUrl || '' });
    if (!byParent[s.ParentUserID].classId) byParent[s.ParentUserID].classId = s.ClassID;
  });
  return order.map((uid) => byParent[uid]);
}
/** فهرست اولیای فعالِ یک کلاس، یک ردیف به‌ازایِ هر ولی (نه هر فرزند): [{userId, parentName, children:[{id,name,imageUrl}]}] */
function classParents(classId) {
  return groupByParent(db.filter('Students', (s) => String(s.ClassID) === String(classId) && s.Status === 'Active'));
}
function pushActiveUsersByRole(out, role, subLabel) {
  db.filter('Users', (u) => u.Role === role && u.Status === 'Active').forEach((u) => out.push({ id: u.UserID, name: u.FullName, role, subLabel }));
}
function findContactById(contacts, otherId) {
  return contacts.find((c) => String(c.id) === String(otherId)) || null;
}

/** فهرست مخاطبینِ مجازِ کاربر جاری + آخرین‌پیام/تعداد نخوانده برای هرکدام */
function buildMessageableContacts(session) {
  const role = session.role;
  const out = [];

  if (role === 'Parent') {
    const seenTeacherIds = {};
    getParentChildrenList(session.userId).filter((c) => c.status === 'Active').forEach((child) => {
      const info = studentTeacherInfo(child.id);
      if (info && info.teacherUserId && !seenTeacherIds[info.teacherUserId]) {
        seenTeacherIds[info.teacherUserId] = true;
        out.push({ id: info.teacherUserId, name: info.teacherName, role: 'Teacher', subLabel: 'معلم ' + child.fullName, childId: child.id, childName: child.fullName, childAvatarUrl: child.imageUrl || '', classId: info.classId, className: info.className });
      }
    });
    pushActiveUsersByRole(out, 'Manager', 'مدیر مجموعه');
    pushActiveUsersByRole(out, 'Founder', 'مؤسس مجموعه');
  } else if (role === 'Teacher') {
    const classId = teacherOwnClassId(session.linkedId);
    const clsRow = classId ? db.find('Classes', (c) => c.ClassID === classId) : null;
    const className = clsRow ? clsRow.ClassName : '';
    if (classId) {
      classParents(classId).forEach((p) => {
        const names = p.children.map((c) => c.name).join('، ');
        out.push({ id: p.userId, name: p.parentName, role: 'Parent', subLabel: 'ولیِ ' + names, childId: p.children[0].id, childName: names, childAvatarUrl: p.children[0].imageUrl || '', classId: classId, className: className });
      });
    }
    pushActiveUsersByRole(out, 'Manager', 'مدیر مجموعه');
    pushActiveUsersByRole(out, 'Founder', 'مؤسس مجموعه');
  } else { // Manager یا Founder
    groupByParent(db.filter('Students', (s) => s.Status === 'Active')).forEach((p) => {
      const names = p.children.map((c) => c.name).join('، ');
      const cr = p.classId ? db.find('Classes', (c) => c.ClassID === p.classId) : null;
      out.push({ id: p.userId, name: p.parentName, role: 'Parent', subLabel: 'ولیِ ' + names, childId: p.children[0].id, childName: names, childAvatarUrl: p.children[0].imageUrl || '', classId: p.classId || '', className: cr ? cr.ClassName : '' });
    });
    db.filter('Teachers', (t) => t.Status === 'Active').forEach((t) => {
      const tu = db.find('Users', (u) => u.Role === 'Teacher' && String(u.LinkedID) === String(t.TeacherID));
      if (tu) { const cr = t.ClassID ? db.find('Classes', (c) => c.ClassID === t.ClassID) : null; out.push({ id: tu.UserID, name: t.FullName, role: 'Teacher', subLabel: cr ? 'معلمِ ' + cr.ClassName : 'معلم', classId: t.ClassID || '', className: cr ? cr.ClassName : '' }); }
    });
    if (role === 'Manager') pushActiveUsersByRole(out, 'Founder', 'مؤسس مجموعه');
    if (role === 'Founder') pushActiveUsersByRole(out, 'Manager', 'مدیر مجموعه');
  }

  H.releaseDueDirect();
  const me = String(session.userId);
  const infoByOther = {};
  db.all('DirectMessages').forEach((m) => {
    const mineSent = String(m.FromUserId) === me;
    const incoming = String(m.ToUserId) === me;
    if (!mineSent && !incoming) return;
    const otherId = mineSent ? m.ToUserId : m.FromUserId;
    const entry = infoByOther[otherId] || { lastAt: 0, lastBody: '', unread: 0, lastMine: false, lastRead: false, lastPriority: 'Normal', urgentUnread: 0, scheduled: 0, awaitingSince: 0 };
    infoByOther[otherId] = entry;
    if (m.Status === 'Scheduled') { if (mineSent && !m.Deleted) entry.scheduled += 1; return; }
    const ts = m.CreatedAt ? new Date(m.CreatedAt).getTime() : 0;
    if (ts >= entry.lastAt) {
      entry.lastAt = ts; entry.lastBody = m.Deleted ? 'پیام پس گرفته شد' : m.Body; entry.lastMine = mineSent; entry.lastRead = !!m.IsRead; entry.lastPriority = m.Priority || 'Normal';
      entry.awaitingSince = (!mineSent && !m.Deleted) ? ts : 0;
    }
    if (incoming && !m.IsRead && !m.Deleted) { entry.unread += 1; if (m.Priority === 'Urgent') entry.urgentUnread += 1; }
  });
  const states = {};
  db.filter('ConvState', (r) => String(r.UserID) === me).forEach((r) => { states[r.OtherUserID] = r; });
  out.forEach((c) => {
    const e = infoByOther[c.id]; const st = states[c.id];
    c.lastMessage = e ? e.lastBody : '';
    c.lastAt = e ? e.lastAt : 0;
    c.unreadCount = e ? e.unread : 0;
    c.urgentUnread = e ? e.urgentUnread : 0;
    c.lastMine = e ? e.lastMine : false;
    c.lastRead = e ? e.lastRead : false;
    c.lastPriority = e ? e.lastPriority : 'Normal';
    c.scheduledCount = e ? e.scheduled : 0;
    c.awaitingSince = e ? e.awaitingSince : 0;
    c.pinned = !!(st && st.Pinned);
    c.archived = !!(st && st.Archived);
    c.draft = (st && st.Draft) || '';
    c.markedUnread = !!(st && st.MarkedUnread);
  });
  attachContactPhotos(out);
  const pres = presenceMap(out.map((c) => c.id));
  out.forEach((c) => { const p = pres[c.id] || {}; c.online = !!p.online; c.lastActiveAt = p.lastActiveAt || null; });
  out.sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (b.lastAt || 0) - (a.lastAt || 0));
  return out;
}

function buildMeta(session) {
  const role = session.role; const policy = H.getPolicy();
  const meta = { policy, annUnread: 0, pendingApprovals: 0, openFlags: 0, scheduledMine: 0 };
  if (role === 'Parent') {
    const st = parentAnnouncementList(session.userId);
    meta.annUnread = st.filter((a) => !a.read).length;
  } else if (role === 'Manager' || role === 'Founder') {
    meta.pendingApprovals = db.filter('Announcements', (a) => a.Status === 'Pending').length;
    meta.openFlags = db.filter('MessageFlags', (f) => f.Status === 'Open').length;
  }
  meta.scheduledMine = db.filter('DirectMessages', (m) => m.Status === 'Scheduled' && !m.Deleted && String(m.FromUserId) === String(session.userId)).length +
    db.filter('Announcements', (a) => a.Status === 'Scheduled' && String(a.AuthorUserID) === String(session.userId)).length;
  return meta;
}
function getMessageableContacts(req, res) {
  try {
    H.releaseDueAnnouncements();
    res.json({ success: true, contacts: buildMessageableContacts(req.session), meta: buildMeta(req.session) });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, contacts: [] });
  }
}

function parseSchedule(raw) {
  if (!raw) return { ok: true, at: null };
  const t = new Date(raw).getTime();
  if (!isFinite(t)) return { ok: false, message: 'زمانِ ارسال نامعتبر است.' };
  if (t <= Date.now() + 15 * 1000) return { ok: true, at: null }; // گذشته/الان = فوری
  if (t > Date.now() + 60 * 86400000) return { ok: false, message: 'زمان‌بندی حداکثر تا ۶۰ روزِ آینده ممکن است.' };
  return { ok: true, at: new Date(t).toISOString() };
}
function personalize(text, target) {
  return String(text).replace(/\{نام_ولی\}/g, target.role === 'Parent' ? target.name : '').replace(/\{نام_فرزند\}/g, target.childName || '').replace(/\{نام\}/g, target.name || '');
}
function mapDm(row, me) {
  const mine = String(row.FromUserId) === String(me);
  let reactions = {};
  try { reactions = row.Reactions ? JSON.parse(row.Reactions) : {}; } catch (e) { reactions = {}; }
  return {
    id: row.MessageID, fromUserId: row.FromUserId, fromRole: row.FromRole, fromName: row.FromName,
    toUserId: row.ToUserId, toRole: row.ToRole, toName: row.ToName,
    body: row.Deleted ? '' : row.Body, deleted: !!row.Deleted, moderated: !!row.ModeratedBy,
    createdAt: row.CreatedAt ? new Date(row.CreatedAt).getTime() : 0,
    mine, isRead: mine ? !!row.IsRead : true, priority: row.Priority || 'Normal',
    status: row.Status || 'Sent', scheduledAt: row.ScheduledAt ? new Date(row.ScheduledAt).getTime() : 0,
    reactions, myReaction: reactions[me] || ''
  };
}
function createDm(session, target, body, priority, sched, notify) {
  const now = new Date().toISOString();
  const scheduled = !!sched;
  const row = {
    MessageID: newId('DM-'), FromUserId: session.userId, FromRole: session.role, FromName: session.fullName || '',
    ToUserId: target.id, ToRole: target.role, ToName: target.name, Body: body, CreatedAt: now, IsRead: false,
    Priority: priority, Status: scheduled ? 'Scheduled' : 'Sent', ScheduledAt: scheduled ? sched : '', Deleted: false, Reactions: '', ModeratedBy: ''
  };
  db.insert('DirectMessages', row);
  if (!scheduled) {
    H.setConvState(target.id, session.userId, { Archived: false });
    if (notify !== false) {
      notifyNewMessage(target.id, session.userId, Object.assign(mapDm(row, target.id), { mine: false }));
      H.pushSafe(target.id, { title: (priority === 'Urgent' ? '🔴 ' : '') + (session.fullName || 'پیام جدید'), body: body.slice(0, 80), tag: 'dm-' + session.userId, url: '/panel.html#messages', requireInteraction: priority === 'Urgent' });
    }
  }
  return row;
}
function checkSendRules(session, target, body) {
  const policy = H.getPolicy();
  if (!body) return 'متن پیام نمی‌تواند خالی باشد.';
  if (body.length > policy.maxLen) return 'متن پیام بیش از حد طولانی است.';
  if (session.role === 'Parent' && target.role === 'Teacher' && !policy.parentToTeacher) return 'در حال حاضر ارسالِ پیام به معلم از طرفِ مدیریت بسته است؛ با مدیر در تماس باشید.';
  return '';
}

function sendDirectMessage(req, res) {
  const { toUserId, body: rawBody, priority: rawPr, scheduledAt, templateId } = req.body || {};
  const body = String(rawBody || '').trim();
  try {
    const contacts = buildMessageableContacts(req.session);
    const target = findContactById(contacts, toUserId);
    if (!target) return res.json({ success: false, message: 'ارسال پیام به این کاربر مجاز نیست.' });
    const bad = checkSendRules(req.session, target, body);
    if (bad) return res.json({ success: false, message: bad });
    const sc = parseSchedule(scheduledAt);
    if (!sc.ok) return res.json({ success: false, message: sc.message });
    const row = createDm(req.session, target, personalize(body, target), H.cleanPriority(rawPr), sc.at);
    if (templateId) db.update('MessageTemplates', (t) => t.TemplateID === templateId, { Uses: (Number((db.find('MessageTemplates', (t) => t.TemplateID === templateId) || {}).Uses) || 0) + 1 });
    H.setConvState(req.session.userId, toUserId, { Draft: '', DraftAt: '', Archived: false });
    res.json({ success: true, message: mapDm(row, req.session.userId) });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** ارسالِ یک‌جا به چند نفر (هرکدام گفتگوی جداگانه)؛ {نام_ولی} و {نام_فرزند} برایِ هر نفر جایگزین می‌شود */
function sendBulkDirect(req, res) {
  const { toUserIds, body: rawBody, priority: rawPr, scheduledAt, templateId } = req.body || {};
  const body = String(rawBody || '').trim();
  const ids = Array.isArray(toUserIds) ? [...new Set(toUserIds.map(String))] : [];
  if (!ids.length) return res.json({ success: false, message: 'گیرنده‌ای انتخاب نشده است.' });
  if (ids.length > 200) return res.json({ success: false, message: 'در هر بار حداکثر ۲۰۰ گیرنده مجاز است.' });
  try {
    const sc = parseSchedule(scheduledAt);
    if (!sc.ok) return res.json({ success: false, message: sc.message });
    const contacts = buildMessageableContacts(req.session);
    const pr = H.cleanPriority(rawPr);
    let sent = 0; const failed = []; const messages = [];
    ids.forEach((id) => {
      const target = findContactById(contacts, id);
      if (!target) { failed.push({ id, reason: 'مجاز نیست' }); return; }
      const bad = checkSendRules(req.session, target, body);
      if (bad) { failed.push({ id, reason: bad }); return; }
      const row = createDm(req.session, target, personalize(body, target), pr, sc.at);
      messages.push({ toUserId: id, id: row.MessageID });
      sent += 1;
    });
    if (templateId && sent) db.update('MessageTemplates', (t) => t.TemplateID === templateId, { Uses: (Number((db.find('MessageTemplates', (t) => t.TemplateID === templateId) || {}).Uses) || 0) + sent });
    if (sent) logAction(req.session.userId, req.session.fullName, 'DM_BULK_SENT', sent + ' گیرنده');
    res.json({ success: sent > 0, sent, failed, messages, scheduled: !!sc.at, message: sent ? '' : 'هیچ پیامی ارسال نشد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

function getConversationThread(req, res) {
  const { otherUserId } = req.body || {};
  const limit = Math.min(500, Math.max(20, parseInt((req.body || {}).limit, 10) || 200));
  try {
    H.releaseDueDirect();
    const contacts = buildMessageableContacts(req.session);
    const contact = findContactById(contacts, otherUserId);
    if (!contact) return res.json({ success: false, message: 'دسترسی به این گفتگو مجاز نیست.', messages: [] });
    const me = req.session.userId;
    const unreadIncoming = [];
    let all = db.all('DirectMessages').filter((m) => {
      const mine = String(m.FromUserId) === String(me) && String(m.ToUserId) === String(otherUserId);
      const theirs = String(m.FromUserId) === String(otherUserId) && String(m.ToUserId) === String(me);
      if (theirs && m.Status === 'Scheduled') return false;
      if (theirs && !m.IsRead && !m.Deleted) unreadIncoming.push(m.MessageID);
      return mine || theirs;
    }).map((m) => mapDm(m, me));
    // پیام‌هایِ زمان‌بندی‌شده با زمانِ ارسال مرتب می‌شوند تا انتهایِ گفتگو بمانند
    all.sort((a, b) => ((a.status === 'Scheduled' ? a.scheduledAt : a.createdAt) - (b.status === 'Scheduled' ? b.scheduledAt : b.createdAt)));
    const hasMore = all.length > limit;
    if (hasMore) all = all.slice(all.length - limit);
    if (unreadIncoming.length) { db.update('DirectMessages', (m) => unreadIncoming.includes(m.MessageID), { IsRead: true }); notifyRead(otherUserId, me); }
    const st = H.getConvState(me, otherUserId);
    if (st && st.MarkedUnread) H.setConvState(me, otherUserId, { MarkedUnread: false });
    res.json({ success: true, messages: all, hasMore, other: { online: isOnline(otherUserId), lastActiveAt: lastActiveOf(otherUserId) }, state: { pinned: !!(st && st.Pinned), archived: !!(st && st.Archived), draft: (st && st.Draft) || '' } });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, messages: [] });
  }
}

/** پس‌گرفتنِ پیامِ خودم (نرم‌حذف)، یا لغوِ پیامِ زمان‌بندی‌شده (حذفِ کامل) */
function deleteDirectMessage(req, res) {
  const { messageId } = req.body || {};
  try {
    const m = db.find('DirectMessages', (x) => x.MessageID === messageId);
    if (!m) return res.json({ success: false, message: 'پیام یافت نشد.' });
    if (String(m.FromUserId) !== String(req.session.userId)) return res.json({ success: false, message: 'فقط پیام‌هایِ خودتان را می‌توانید پس بگیرید.' });
    if (m.Status === 'Scheduled') {
      db.remove('DirectMessages', (x) => x.MessageID === messageId);
      return res.json({ success: true, cancelled: true, message: 'ارسالِ زمان‌بندی‌شده لغو شد.' });
    }
    if (m.ModeratedBy) return res.json({ success: false, message: 'این پیام توسط مدیریت حذف شده است.' });
    db.update('DirectMessages', (x) => x.MessageID === messageId, { Deleted: true });
    notifyUpdate([m.ToUserId, m.FromUserId], { type: 'deleted', messageId, fromUserId: m.FromUserId, toUserId: m.ToUserId });
    res.json({ success: true, message: 'پیام پس گرفته شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}
/** بازگرداندنِ پیامِ پس‌گرفته‌شده (همان چند ثانیه‌یِ «واگرد»؛ فقط فرستنده، و نه اگر مدیر حذف کرده) */
function restoreDirectMessage(req, res) {
  const { messageId } = req.body || {};
  const m = db.find('DirectMessages', (x) => x.MessageID === messageId);
  if (!m || String(m.FromUserId) !== String(req.session.userId)) return res.json({ success: false, message: 'پیام یافت نشد.' });
  if (m.ModeratedBy) return res.json({ success: false, message: 'این پیام توسط مدیریت حذف شده است.' });
  db.update('DirectMessages', (x) => x.MessageID === messageId, { Deleted: false });
  notifyUpdate([m.ToUserId, m.FromUserId], { type: 'restored', messageId, fromUserId: m.FromUserId, toUserId: m.ToUserId });
  res.json({ success: true });
}
/** ارسالِ فوریِ پیامِ زمان‌بندی‌شده یا تغییرِ زمانش */
function updateScheduledMessage(req, res) {
  const { messageId, scheduledAt, now } = req.body || {};
  const m = db.find('DirectMessages', (x) => x.MessageID === messageId);
  if (!m || String(m.FromUserId) !== String(req.session.userId) || m.Status !== 'Scheduled') return res.json({ success: false, message: 'پیامِ زمان‌بندی‌شده یافت نشد.' });
  if (now) {
    db.update('DirectMessages', (x) => x.MessageID === messageId, { ScheduledAt: new Date(Date.now() - 1000).toISOString() });
    H.releaseDueDirect();
    return res.json({ success: true });
  }
  const sc = parseSchedule(scheduledAt);
  if (!sc.ok || !sc.at) return res.json({ success: false, message: sc.message || 'زمانِ آینده‌ای انتخاب کنید.' });
  db.update('DirectMessages', (x) => x.MessageID === messageId, { ScheduledAt: sc.at });
  res.json({ success: true, scheduledAt: new Date(sc.at).getTime() });
}
function reactToMessage(req, res) {
  const { messageId, emoji } = req.body || {};
  const me = String(req.session.userId);
  const m = db.find('DirectMessages', (x) => x.MessageID === messageId);
  if (!m || (String(m.FromUserId) !== me && String(m.ToUserId) !== me)) return res.json({ success: false, message: 'پیام یافت نشد.' });
  if (m.Deleted || m.Status === 'Scheduled') return res.json({ success: false, message: 'روی این پیام نمی‌توان واکنش گذاشت.' });
  if (emoji && H.REACTION_SET.indexOf(emoji) === -1) return res.json({ success: false, message: 'واکنش نامعتبر است.' });
  let r = {}; try { r = m.Reactions ? JSON.parse(m.Reactions) : {}; } catch (e) { r = {}; }
  if (!emoji || r[me] === emoji) delete r[me]; else r[me] = emoji;
  db.update('DirectMessages', (x) => x.MessageID === messageId, { Reactions: Object.keys(r).length ? JSON.stringify(r) : '' });
  notifyUpdate([m.ToUserId, m.FromUserId], { type: 'reaction', messageId, reactions: r, fromUserId: m.FromUserId, toUserId: m.ToUserId });
  res.json({ success: true, reactions: r, myReaction: r[me] || '' });
}

function getUnreadMessageCount(req, res) {
  try {
    H.releaseDueDirect(); H.releaseDueAnnouncements();
    const dm = db.filter('DirectMessages', (m) => String(m.ToUserId) === String(req.session.userId) && !m.IsRead && !m.Deleted && (!m.Status || m.Status === 'Sent')).length;
    let extra = 0;
    if (req.session.role === 'Parent') extra = parentAnnouncementList(req.session.userId).filter((a) => !a.read).length;
    else if (req.session.role !== 'Teacher') extra = db.filter('Announcements', (a) => a.Status === 'Pending').length + db.filter('MessageFlags', (f) => f.Status === 'Open').length;
    res.json({ success: true, count: dm + extra, dm, extra });
  } catch (err) {
    res.json({ success: false, count: 0 });
  }
}

/* ================= اطلاعیه ================= */

function annStatus(row) { return row.Status || 'Published'; }
function mapAnnouncementRow(row, avatarMap) {
  return {
    id: row.AnnouncementID, authorUserId: row.AuthorUserID, authorRole: row.AuthorRole,
    authorRoleLabel: ROLE_LABELS_FA[row.AuthorRole] || row.AuthorRole, authorName: row.AuthorName,
    scope: row.Scope, scopeId: row.ScopeId, scopeLabel: row.ScopeLabel,
    scopeImageUrl: (row.Scope === 'Student' && avatarMap) ? (avatarMap[row.ScopeId] || '') : '',
    title: row.Title, body: row.Body,
    createdAt: row.CreatedAt, createdAtRaw: row.CreatedAt ? new Date(row.CreatedAt).getTime() : 0,
    authorAvatarUrl: userAvatarByUserId(row.AuthorUserID),
    priority: row.Priority || 'Normal', pinned: !!row.Pinned, status: annStatus(row),
    scheduledAt: row.ScheduledAt ? new Date(row.ScheduledAt).getTime() : 0,
    reviewNote: row.ReviewNote || '', reviewedBy: row.ReviewedBy || ''
  };
}
function studentAvatarMap() {
  const map = {};
  db.all('Students').forEach((s) => { map[s.StudentID] = s.ImageUrl || ''; });
  return map;
}
function getAnnouncementsRaw() {
  const avatarMap = studentAvatarMap();
  return db.all('Announcements').map((r) => mapAnnouncementRow(r, avatarMap));
}
function sortAnn(list) {
  list.sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (b.createdAtRaw - a.createdAtRaw));
  return list;
}
/** اطلاعیه‌هایِ منتشرشده‌یِ یک ولی + وضعیتِ دیده/تأییدِ خودش */
function parentAnnouncementList(userId) {
  const myChildren = getParentChildrenList(userId).filter((c) => c.status === 'Active');
  const myClassIds = {}; const myStudentIds = {};
  myChildren.forEach((c) => { myClassIds[c.classId] = true; myStudentIds[c.id] = true; });
  const reads = {};
  db.filter('AnnouncementReads', (r) => String(r.UserID) === String(userId)).forEach((r) => { reads[r.AnnouncementID] = r; });
  const out = getAnnouncementsRaw().filter((a) => a.status === 'Published' && (a.scope === 'All' || (a.scope === 'Class' && myClassIds[a.scopeId]) || (a.scope === 'Student' && myStudentIds[a.scopeId])));
  out.forEach((a) => { const r = reads[a.id]; a.read = !!r; a.acked = !!(r && r.AckAt); });
  return sortAnn(out);
}

function sendAnnouncement(req, res) {
  const form = (req.body && req.body.form) || {};
  const body = String(form.body || '').trim();
  if (!body) return res.json({ success: false, message: 'متن اطلاعیه نمی‌تواند خالی باشد.' });
  const scope = form.scope, scopeId = String(form.scopeId || '').trim();
  if (['All', 'Class', 'Student'].indexOf(scope) === -1) return res.json({ success: false, message: 'دامنه‌ی اطلاعیه نامعتبر است.' });
  if (body.length > 4000) return res.json({ success: false, message: 'متن اطلاعیه بیش از حد طولانی است.' });

  try {
    const policy = H.getPolicy();
    let scopeLabel = 'همه‌ی اولیا';
    if (req.session.role === 'Teacher') {
      const myClassId = teacherOwnClassId(req.session.linkedId);
      if (!myClassId) return res.json({ success: false, message: 'حساب شما به هیچ کلاسی متصل نیست.' });
      if (scope === 'All') return res.json({ success: false, message: 'معلم فقط می‌تواند برای کلاس خودش یا یک ولی خاص اطلاعیه بفرستد.' });
      if (scope === 'Class' && scopeId !== myClassId) return res.json({ success: false, message: 'شما فقط می‌توانید برای کلاس خودتان اطلاعیه بفرستید.' });
      if (scope === 'Student' && studentClassId(scopeId) !== myClassId) return res.json({ success: false, message: 'این دانش‌آموز در کلاس شما نیست.' });
    }
    if (scope === 'Class') {
      const cls = db.find('Classes', (c) => c.ClassID === scopeId);
      if (!cls) return res.json({ success: false, message: 'کلاس یافت نشد.' });
      scopeLabel = 'اولیای ' + cls.ClassName;
    } else if (scope === 'Student') {
      const studentName = findStudentName(scopeId);
      if (!studentName) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
      scopeLabel = 'ولی ' + studentName;
    }

    // وضعیت: پیش‌نویس → زمان‌بندی → در انتظارِ تأیید (معلم، طبقِ سیاست) → منتشرشده
    const sc = parseSchedule(form.scheduledAt);
    if (!sc.ok) return res.json({ success: false, message: sc.message });
    let status = 'Published';
    if (form.draft) status = 'Draft';
    else if (req.session.role === 'Teacher' && policy.teacherAnnounceApproval) status = 'Pending';
    else if (sc.at) status = 'Scheduled';

    const id = newId('AN-');
    const row = {
      AnnouncementID: id, AuthorUserID: req.session.userId, AuthorRole: req.session.role, AuthorName: req.session.fullName || '',
      Scope: scope, ScopeId: scope === 'All' ? '' : scopeId, ScopeLabel: scopeLabel,
      Title: clampStr(form.title, 200), Body: body, CreatedAt: new Date().toISOString(),
      Priority: H.cleanPriority(form.priority), Pinned: !!form.pinned,
      Status: status, ScheduledAt: sc.at || '', ReviewNote: '', ReviewedBy: '', ReviewedAt: ''
    };
    db.insert('Announcements', row);
    if (status === 'Published') H.pushAnnouncement(row);
    logAction(req.session.userId, req.session.fullName, 'ANNOUNCEMENT_SENT', scopeLabel + ' [' + status + ']');
    const msg = { Published: 'اطلاعیه با موفقیت ارسال شد.', Draft: 'در پیش‌نویس‌ها ذخیره شد.', Scheduled: 'اطلاعیه زمان‌بندی شد.', Pending: 'برایِ تأییدِ مدیر ارسال شد؛ پس از تأیید منتشر می‌شود.' }[status];
    res.json({ success: true, message: msg, id, status });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

function getAnnouncementsForParent(req, res) {
  try {
    H.releaseDueAnnouncements();
    const myChildren = getParentChildrenList(req.session.userId).filter((c) => c.status === 'Active');
    if (!myChildren.length) return res.json({ success: false, message: 'حساب شما به هیچ پرونده‌ی دانش‌آموزی متصل نیست.', announcements: [] });
    res.json({ success: true, announcements: parentAnnouncementList(req.session.userId) });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, announcements: [] });
  }
}

function getAnnouncementsForManagement(req, res) {
  try {
    H.releaseDueAnnouncements();
    let out = getAnnouncementsRaw();
    if (req.session.role === 'Teacher') {
      const myClassId = teacherOwnClassId(req.session.linkedId);
      out = out.filter((a) => a.authorUserId === req.session.userId ||
        (a.status === 'Published' && ((a.scope === 'Class' && a.scopeId === myClassId) || (a.scope === 'Student' && studentClassId(a.scopeId) === myClassId))) ||
        (a.status === 'Published' && a.scope === 'All'));
    }
    // آمارِ دیده‌شدن برایِ اطلاعیه‌هایِ منتشرشده
    const reads = {};
    db.all('AnnouncementReads').forEach((r) => { (reads[r.AnnouncementID] = reads[r.AnnouncementID] || []).push(r); });
    const audCache = {};
    out.forEach((a) => {
      if (a.status !== 'Published' && a.status !== 'Archived') { a.audience = 0; a.readCount = 0; a.ackCount = 0; return; }
      const key = a.scope + ':' + a.scopeId;
      const aud = audCache[key] || (audCache[key] = announcementAudienceIds({ Scope: a.scope, ScopeId: a.scopeId }));
      const rs = (reads[a.id] || []).filter((r) => aud.indexOf(String(r.UserID)) > -1);
      a.audience = aud.length; a.readCount = rs.length; a.ackCount = rs.filter((r) => r.AckAt).length;
    });
    sortAnn(out);
    res.json({ success: true, announcements: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, announcements: [] });
  }
}
function announcementAudienceIds(a) { return H.announcementAudience(a).map((p) => String(p.userId)); }

function deleteAnnouncement(req, res) {
  const { announcementId } = req.body || {};
  try {
    const row = db.find('Announcements', (a) => a.AnnouncementID === announcementId);
    if (!row) return res.json({ success: false, message: 'اطلاعیه یافت نشد.' });
    const isOwner = row.AuthorUserID === req.session.userId;
    const isAdmin = req.session.role === 'Manager' || req.session.role === 'Founder';
    if (!isOwner && !isAdmin) return res.json({ success: false, message: 'اجازه‌ی حذف این اطلاعیه را ندارید.' });
    undoTrash.put('ann', announcementId, req.session.userId, row);
    db.remove('Announcements', (a) => a.AnnouncementID === announcementId);
    db.remove('AnnouncementReads', (r) => r.AnnouncementID === announcementId);
    logAction(req.session.userId, req.session.fullName, 'ANNOUNCEMENT_DELETED', announcementId);
    res.json({ success: true, message: 'اطلاعیه حذف شد.', snapshot: row });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

function getMyClassStudentsForAnnouncement(req, res) {
  try {
    const classId = teacherOwnClassId(req.session.linkedId);
    if (!classId) return res.json({ success: true, students: [] });
    const students = db.filter('Students', (s) => s.ClassID === classId && s.Status === 'Active').map((s) => ({ id: s.StudentID, fullName: s.FullName }));
    res.json({ success: true, students });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, students: [] });
  }
}

module.exports = {
  getMessageableContacts, sendDirectMessage, sendBulkDirect, getConversationThread, getUnreadMessageCount,
  deleteDirectMessage, restoreDirectMessage, updateScheduledMessage, reactToMessage,
  sendAnnouncement, getAnnouncementsForParent, getAnnouncementsForManagement, deleteAnnouncement, getMyClassStudentsForAnnouncement,
  // برایِ messagesPro.controller
  _internal: { buildMessageableContacts, getAnnouncementsRaw, mapAnnouncementRow, studentAvatarMap, ROLE_LABELS_FA, mapDm, announcementAudienceIds, parentAnnouncementList }
};
