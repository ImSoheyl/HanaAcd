/**
 * پورتِ Album.gs — آلبومِ عکسِ پیش‌دبستانی، با سه سطحِ نمایش:
 *   General (کلِ مجموعه) / Class (فقط اولیای یک کلاس) / Student (فقط ولیِ همان دانش‌آموز)
 * دسترسیِ انتشار: معلم در کلاسِ خودش یا General؛ مدیر/مؤسس هرجا.
 * دسترسیِ حذفِ پست: معلم فقط پست‌های خودش؛ مدیر/مؤسس هر پستی.
 * دسترسیِ مشاهده/لایک/کامنتِ ولی: General + کلاسِ فرزندانش + عکسِ ویژه‌ی فرزندانش.
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { saveBase64Image, deleteUploadedFile } = require('../utils/upload');
const { teacherOwnClassId, studentClassId, isTeacherLike } = require('../utils/classHelpers');
const { getParentChildrenList } = require('../utils/parent');
const { dateToClientStr } = require('../utils/jalali');
const { ALBUM_STATUSES, albumStatus, isAlbumLive, parseTags, cleanTags } = require('../utils/albumStatus');

/** واکنش‌هایِ مجاز (محدود، دوستانه و بدونِ «نپسندیدن») — ❤️ همان لایکِ قدیمی است */
const REACTIONS = ['❤️', '👏', '😍', '🌟', '😂'];
const ALBUM_ID_RE = /^[A-Za-z0-9_-]{4,40}$/;
function isManagerRole(r) { return r === 'Manager' || r === 'Founder'; }
function isStaffRole(r) { return r === 'Teacher' || r === 'Manager' || r === 'Founder'; }

function classNameMap() { return Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName])); }
function studentNameMap() { return Object.fromEntries(db.all('Students').map((s) => [s.StudentID, s.FullName])); }
function studentAvatarMap() { return Object.fromEntries(db.all('Students').map((s) => [s.StudentID, s.ImageUrl || ''])); }

function mapAlbumRow(row, classMap, studentMap, avatarMap) {
  const scope = row.Scope, scopeId = row.ScopeId;
  let scopeLabel = 'کلِ مجموعه';
  if (scope === 'Class') scopeLabel = 'کلاسِ ' + (classMap[scopeId] || '—');
  else if (scope === 'Student') scopeLabel = 'ویژه‌ی ' + (studentMap[scopeId] || '—');
  return {
    id: row.PostID, scope, scopeId, scopeLabel,
    scopeImageUrl: (scope === 'Student' && avatarMap) ? (avatarMap[scopeId] || '') : '',
    teacherName: row.TeacherName, imageUrl: row.ImageUrl, caption: row.Caption,
    createdAt: dateToClientStr(row.CreatedAt), createdAtRaw: row.CreatedAt ? new Date(row.CreatedAt).getTime() : 0,
    publicVisible: !!row.PublicVisible,
    status: albumStatus(row), tags: parseTags(row.Tags), albumId: row.AlbumID || '', albumTitle: row.AlbumTitle || '',
    reviewNote: row.ReviewNote || '', reviewedBy: row.ReviewedBy || ''
  };
}

/**
 * تعیینِ دامنه (General/Class/Student) با رعایتِ دسترسی: معلم فقط کلاسِ خودش و دانش‌آموزانِ کلاسِ خودش؛ مدیر/مؤسس هرجا.
 * هم برایِ انتشارِ تازه و هم برایِ «انتقال» استفاده می‌شود.
 */
function resolveScope(session, scopeIn, scopeIdIn) {
  const scope = ['General', 'Class', 'Student'].indexOf(scopeIn) !== -1 ? scopeIn : 'General';
  if (session.role === 'Teacher') {
    const myClassId = teacherOwnClassId(session.linkedId);
    if (!myClassId) return { ok: false, message: 'شما به هیچ کلاسی متصل نیستید.' };
    if (scope === 'Class') return { ok: true, scope, scopeId: myClassId };
    if (scope === 'Student') {
      if (!scopeIdIn) return { ok: false, message: 'لطفاً دانش‌آموزِ موردنظر را انتخاب کنید.' };
      if (String(studentClassId(scopeIdIn)) !== String(myClassId)) return { ok: false, message: 'فقط می‌توانید برای دانش‌آموزانِ کلاسِ خودتان عکسِ ویژه منتشر کنید.' };
      return { ok: true, scope, scopeId: scopeIdIn };
    }
    return { ok: true, scope: 'General', scopeId: '' };
  }
  if (scope === 'Class' || scope === 'Student') {
    if (!scopeIdIn) return { ok: false, message: scope === 'Class' ? 'لطفاً کلاسِ مقصد را انتخاب کنید.' : 'لطفاً دانش‌آموزِ موردنظر را انتخاب کنید.' };
    // شناسه‌ی ناموجود = پستِ یتیم که هیچ ولیِ کلاس/دانش‌آموزی هرگز نمی‌بیند
    const exists = scope === 'Class' ? db.find('Classes', (c) => String(c.ClassID) === String(scopeIdIn)) : db.find('Students', (s) => String(s.StudentID) === String(scopeIdIn));
    if (!exists) return { ok: false, message: scope === 'Class' ? 'کلاس یافت نشد.' : 'دانش‌آموز یافت نشد.' };
    return { ok: true, scope, scopeId: scopeIdIn };
  }
  return { ok: true, scope: 'General', scopeId: '' };
}

/** وضعیتِ اولیه‌یِ عکسِ تازه: معلم می‌تواند پیش‌نویس/ارسال برایِ تأیید/انتشار؛ مدیر/مؤسس پیش‌نویس یا انتشار */
function resolveNewStatus(role, wanted) {
  const allowed = role === 'Teacher' ? ['Published', 'Draft', 'Pending'] : ['Published', 'Draft'];
  return allowed.indexOf(wanted) !== -1 ? wanted : 'Published';
}

/** POST /api/album/publishClassAlbumPhoto — آپلود + ثبتِ پست، هر دو یک‌جا (Teacher/Manager/Founder) */
async function publishClassAlbumPhoto(req, res) {
  const { base64Data, mimeType, form } = req.body || {};
  // پیش از آپلود اعتبارسنجی می‌کنیم تا در صورتِ دسترسیِ نامعتبر فایلِ یتیم روی دیسک نماند
  if (!isStaffRole(req.session.role)) return res.json({ success: false, message: 'فقط معلم/مدیر/مؤسس می‌توانند عکس منتشر کنند.' });
  const pre = resolveScope(req.session, (form || {}).scope, (form || {}).scopeId);
  if (!pre.ok) return res.json({ success: false, message: pre.message });
  const uploadResult = await saveBase64Image({ base64Data, mimeType, subfolder: 'album' });
  if (!uploadResult.success) return res.json(uploadResult);
  const mergedForm = Object.assign({}, form || {}, { imageUrl: uploadResult.url });
  addClassAlbumPostInternal(req, res, mergedForm);
}

/** POST /api/album/addClassAlbumPost  { form:{imageUrl, caption, scope, scopeId, status?, tags?, albumId?, albumTitle?} } */
function addClassAlbumPost(req, res) { addClassAlbumPostInternal(req, res, (req.body && req.body.form) || {}); }

function addClassAlbumPostInternal(req, res, form) {
  if (!isStaffRole(req.session.role)) {
    return res.json({ success: false, message: 'فقط معلم/مدیر/مؤسس می‌توانند عکس منتشر کنند.' });
  }
  if (!form.imageUrl) return res.json({ success: false, message: 'ابتدا عکس را انتخاب و آپلود کنید.' });
  const caption = String(form.caption || '').trim().slice(0, 500);
  try {
    const sc = resolveScope(req.session, form.scope, form.scopeId);
    if (!sc.ok) return res.json({ success: false, message: sc.message });
    const status = resolveNewStatus(req.session.role, form.status);
    const albumId = ALBUM_ID_RE.test(String(form.albumId || '')) ? String(form.albumId) : '';
    const albumTitle = albumId ? String(form.albumTitle || '').trim().slice(0, 60) : '';
    const postId = newId('AL-');
    const row = db.insert('ClassAlbum', {
      PostID: postId, Scope: sc.scope, ScopeId: sc.scopeId, TeacherUserID: req.session.userId,
      TeacherName: req.session.fullName || '', ImageUrl: form.imageUrl, Caption: caption, CreatedAt: new Date().toISOString(),
      PublicVisible: false, // انتشار در سایتِ عمومی نیازمندِ تأییدِ جداگانه‌ی مدیر/مؤسس است (رعایتِ حریمِ خصوصیِ کودکان)
      Status: status, Tags: cleanTags(form.tags).join(','), AlbumID: albumId, AlbumTitle: albumTitle, ReviewNote: '', ReviewedBy: '', ReviewedAt: ''
    });
    logAction(req.session.userId, req.session.fullName, 'ALBUM_POST_ADDED', `${sc.scope}:${sc.scopeId}:${status}`);
    const msg = status === 'Published' ? 'عکس با موفقیت منتشر شد.' : status === 'Draft' ? 'به‌عنوانِ پیش‌نویس ذخیره شد.' : 'برایِ تأییدِ مدیریت ارسال شد.';
    res.json({ success: true, message: msg, id: postId, post: mapAlbumRow(row, classNameMap(), studentNameMap(), studentAvatarMap()) });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** حذفِ یک پست با رعایتِ دسترسی؛ معلم فقط پست‌هایِ خودش، مدیر/مؤسس هر پستی */
function deletePostInternal(session, postId) {
  const post = db.find('ClassAlbum', (p) => p.PostID === postId);
  if (!post) return { ok: false, message: 'پست موردنظر یافت نشد.' };
  if (session.role === 'Teacher' && post.TeacherUserID !== session.userId) {
    return { ok: false, message: 'شما فقط می‌توانید عکس‌های منتشرشده توسطِ خودتان را حذف کنید.' };
  }
  db.remove('ClassAlbum', (p) => p.PostID === postId);
  db.remove('AlbumLikes', (l) => l.PostID === postId);
  db.remove('AlbumComments', (c) => c.PostID === postId);
  deleteUploadedFile(post.ImageUrl); // فایلِ فیزیکیِ عکس هم پاک شود تا روی دیسک باقی نماند
  logAction(session.userId, session.fullName, 'ALBUM_POST_DELETED', postId);
  return { ok: true };
}

/** POST /api/album/deleteClassAlbumPost  { postId } */
function deleteClassAlbumPost(req, res) {
  if (!isStaffRole(req.session.role)) {
    return res.json({ success: false, message: 'فقط معلم/مدیر/مؤسس می‌توانند پست حذف کنند.' });
  }
  const { postId } = req.body || {};
  try {
    const r = deletePostInternal(req.session, postId);
    res.json(r.ok ? { success: true, message: 'پست حذف شد.' } : { success: false, message: r.message });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/album/deleteAlbumPosts  { postIds:[] } — حذفِ گروهی (دائمی؛ مسیرِ بازگشت‌پذیر «بایگانی» است) */
function deleteAlbumPosts(req, res) {
  if (!isStaffRole(req.session.role)) return res.json({ success: false, message: 'دسترسیِ حذف ندارید.' });
  const ids = Array.isArray((req.body || {}).postIds) ? req.body.postIds.slice(0, 200) : [];
  if (!ids.length) return res.json({ success: false, message: 'عکسی انتخاب نشده است.' });
  const deleted = []; const failed = [];
  try {
    ids.forEach((id) => { const r = deletePostInternal(req.session, id); if (r.ok) deleted.push(id); else failed.push({ postId: id, reason: r.message }); });
    res.json({ success: deleted.length > 0, deleted, failed, message: deleted.length ? `${deleted.length} عکس حذف شد.` : ((failed[0] && failed[0].reason) || 'حذف انجام نشد.') });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** آیا کاربرِ جاری اجازه‌ی دیدن/لایک/کامنتِ این پست را دارد؟ کادرِ آموزشی همیشه مجاز؛ ولی فقط برای موارد مرتبط با فرزندانش. */
function canAccessAlbumPost(session, post) {
  if (session.role !== 'Parent') return true;
  if (!isAlbumLive(post)) return false; // پیش‌نویس/در انتظار/بایگانی برایِ اولیا نامرئی است
  if (post.Scope === 'General') return true;
  const myChildren = getParentChildrenList(session.userId);
  if (post.Scope === 'Class') return myChildren.some((c) => String(c.classId) === String(post.ScopeId));
  if (post.Scope === 'Student') return myChildren.some((c) => String(c.id) === String(post.ScopeId));
  return false;
}

/**
 * POST /api/album/toggleAlbumPostLike  { postId, reaction? }
 * بدونِ reaction همان لایکِ قدیمی (❤️) است. هر کاربر فقط یک واکنش دارد: همان را دوباره بزند برداشته می‌شود،
 * واکنشِ دیگری بزند جایگزین می‌شود.
 */
function toggleAlbumPostLike(req, res) {
  const { postId } = req.body || {};
  const reaction = REACTIONS.indexOf((req.body || {}).reaction) !== -1 ? req.body.reaction : REACTIONS[0];
  try {
    const post = db.find('ClassAlbum', (p) => p.PostID === postId);
    if (!post) return res.json({ success: false, message: 'پست موردنظر یافت نشد.' });
    if (!canAccessAlbumPost(req.session, post)) return res.json({ success: false, message: 'دسترسی به این پست را ندارید.' });

    const existing = db.find('AlbumLikes', (l) => l.PostID === postId && String(l.UserID) === String(req.session.userId));
    if (existing) {
      const prev = existing.Reaction || REACTIONS[0];
      if (prev === reaction) {
        db.remove('AlbumLikes', (l) => l.LikeID === existing.LikeID);
        return res.json({ success: true, liked: false, reaction: '', message: 'واکنش برداشته شد.' });
      }
      db.update('AlbumLikes', (l) => l.LikeID === existing.LikeID, { Reaction: reaction });
      return res.json({ success: true, liked: true, reaction, message: 'واکنش تغییر کرد.' });
    }
    db.insert('AlbumLikes', { LikeID: newId('LK-'), PostID: postId, UserID: req.session.userId, UserRole: req.session.role, UserName: req.session.fullName || '', CreatedAt: new Date().toISOString(), Reaction: reaction });
    res.json({ success: true, liked: true, reaction, message: 'ثبت شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/album/addAlbumComment  { postId, body } */
function addAlbumComment(req, res) {
  const { postId } = req.body || {};
  const body = String((req.body && req.body.body) || '').trim();
  if (!body) return res.json({ success: false, message: 'متنِ کامنت نمی‌تواند خالی باشد.' });
  if (body.length > 500) return res.json({ success: false, message: 'متنِ کامنت بیش از حد طولانی است.' });
  try {
    const post = db.find('ClassAlbum', (p) => p.PostID === postId);
    if (!post) return res.json({ success: false, message: 'پست موردنظر یافت نشد.' });
    if (!canAccessAlbumPost(req.session, post)) return res.json({ success: false, message: 'دسترسی به این پست را ندارید.' });

    const now = new Date().toISOString();
    const id = newId('CM-');
    db.insert('AlbumComments', { CommentID: id, PostID: postId, UserID: req.session.userId, UserRole: req.session.role, UserName: req.session.fullName || '', Body: body, CreatedAt: now });
    res.json({ success: true, comment: { id, postId, userId: req.session.userId, userRole: req.session.role, userName: req.session.fullName || '', body, createdAt: new Date(now).getTime(), mine: true } });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/album/deleteAlbumComment  { commentId } — نویسنده‌ی خودش، یا کادرِ آموزشی */
function deleteAlbumComment(req, res) {
  const { commentId } = req.body || {};
  try {
    const c = db.find('AlbumComments', (x) => x.CommentID === commentId);
    if (!c) return res.json({ success: false, message: 'کامنت یافت نشد.' });
    const isOwner = String(c.UserID) === String(req.session.userId);
    const isStaff = ['Teacher', 'Manager', 'Founder'].indexOf(req.session.role) !== -1;
    if (!isOwner && !isStaff) return res.json({ success: false, message: 'اجازه‌ی حذفِ این کامنت را ندارید.' });
    db.remove('AlbumComments', (x) => x.CommentID === commentId);
    res.json({ success: true, message: 'کامنت حذف شد.' });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/album/getAlbumComments  { postId } */
function getAlbumComments(req, res) {
  const { postId } = req.body || {};
  try {
    const post = db.find('ClassAlbum', (p) => p.PostID === postId);
    if (!post) return res.json({ success: false, message: 'پست موردنظر یافت نشد.', comments: [] });
    if (!canAccessAlbumPost(req.session, post)) return res.json({ success: false, message: 'دسترسی به این پست را ندارید.', comments: [] });

    const avatarByUserId = Object.fromEntries(db.all('Users').map((u) => [u.UserID, u.ProfileImageUrl || '']));
    const out = db.filter('AlbumComments', (c) => c.PostID === postId).map((c) => ({
      id: c.CommentID, postId: c.PostID, userId: c.UserID, userRole: c.UserRole, userName: c.UserName,
      body: c.Body, createdAt: c.CreatedAt ? new Date(c.CreatedAt).getTime() : 0,
      mine: String(c.UserID) === String(req.session.userId), avatarUrl: avatarByUserId[c.UserID] || ''
    })).sort((a, b) => a.createdAt - b.createdAt);
    res.json({ success: true, comments: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, comments: [] });
  }
}

/** شمارشِ واکنش‌ها و کامنت‌ها برایِ مجموعه‌ای از پست‌ها (یک بار پیمایش) */
function buildEngagement(postIds, userId) {
  const wanted = new Set(postIds);
  const summary = {};
  postIds.forEach((id) => { summary[id] = { likeCount: 0, likedByMe: false, myReaction: '', reactions: {}, commentCount: 0 }; });
  db.all('AlbumLikes').forEach((l) => {
    if (!wanted.has(l.PostID)) return;
    const e = summary[l.PostID]; const r = l.Reaction || REACTIONS[0];
    e.likeCount += 1; e.reactions[r] = (e.reactions[r] || 0) + 1;
    if (String(l.UserID) === String(userId)) { e.likedByMe = true; e.myReaction = r; }
  });
  db.all('AlbumComments').forEach((c) => { if (wanted.has(c.PostID)) summary[c.PostID].commentCount += 1; });
  return summary;
}

/** POST /api/album/getAlbumEngagementSummary  { postIds:[] } */
function getAlbumEngagementSummary(req, res) {
  const raw = Array.isArray(req.body && req.body.postIds) ? req.body.postIds.slice(0, 600) : [];
  try {
    // شمارشِ لایک/واکنش فقط برای پست‌هایی که این کاربر اصلاً حق دیدنشان را دارد (قبلاً والد با حدسِ PostID آمارِ پست‌های پیش‌نویس/کلاس‌های دیگر را می‌گرفت)
    const posts = new Map(db.all('ClassAlbum').map((p) => [String(p.PostID), p]));
    const postIds = raw.map(String).filter((id) => posts.has(id) && canAccessAlbumPost(req.session, posts.get(id)));
    res.json({ success: true, summary: buildEngagement(postIds, req.session.userId) });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, summary: {} });
  }
}

/** POST /api/album/getStudentsForAlbumPicker — Teacher فقط کلاسِ خودش، Manager/Founder همه‌ی فعال‌ها */
function getStudentsForAlbumPicker(req, res) {
  if (['Teacher', 'Manager', 'Founder'].indexOf(req.session.role) === -1) {
    return res.json({ success: false, message: 'این بخش فقط برای کادرِ آموزشی در دسترس است.', students: [] });
  }
  try {
    const cMap = classNameMap();
    const myClassId = req.session.role === 'Teacher' ? teacherOwnClassId(req.session.linkedId) : null;
    const out = db.filter('Students', (s) => s.Status === 'Active' && (!myClassId || String(s.ClassID) === String(myClassId)))
      .map((s) => ({ id: s.StudentID, fullName: s.FullName, className: cMap[s.ClassID] || '—' }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'));
    res.json({ success: true, students: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, students: [] });
  }
}

/** POST /api/album/getClassAlbumForTeacher — فقط پست‌های خودِ معلم */
function getClassAlbumForTeacher(req, res) {
  if (!isTeacherLike(req.session)) return res.json({ success: false, message: 'این بخش فقط برای معلم در دسترس است.', posts: [] });
  try {
    const cMap = classNameMap(), sMap = studentNameMap();
    const out = db.filter('ClassAlbum', (p) => p.TeacherUserID === req.session.userId)
      .map((p) => mapAlbumRow(p, cMap, sMap)).sort((a, b) => b.createdAtRaw - a.createdAtRaw);
    res.json({ success: true, posts: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, posts: [] });
  }
}

/**
 * POST /api/album/toggleAlbumPublicVisible  { postId } — فقط Manager/Founder.
 * سوییچِ «نمایش در سایتِ عمومی»؛ فقط پست‌های روشن وارد چرخه‌ی رندومِ صفحه‌ی اول می‌شوند.
 */
function toggleAlbumPublicVisible(req, res) {
  if (req.session.role !== 'Manager' && req.session.role !== 'Founder') {
    return res.json({ success: false, message: 'این عملیات فقط برای مدیر/مؤسس مجاز است.' });
  }
  const { postId } = req.body || {};
  try {
    const post = db.find('ClassAlbum', (p) => p.PostID === postId);
    if (!post) return res.json({ success: false, message: 'پست موردنظر یافت نشد.' });
    const next = !post.PublicVisible;
    db.update('ClassAlbum', (p) => p.PostID === postId, { PublicVisible: next });
    logAction(req.session.userId, req.session.fullName, 'ALBUM_PUBLIC_VISIBLE_TOGGLED', `${postId}:${next}`);
    res.json({ success: true, publicVisible: next });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/album/getClassAlbumForManager  { filterScope? } */
function getClassAlbumForManager(req, res) {
  if (req.session.role !== 'Manager' && req.session.role !== 'Founder') return res.json({ success: false, message: 'این بخش فقط برای مدیر/مؤسس در دسترس است.', posts: [], classes: [] });
  const { filterScope } = req.body || {};
  try {
    const cMap = classNameMap(), sMap = studentNameMap();
    const classes = db.all('Classes').map((c) => ({ id: c.ClassID, name: c.ClassName }));
    const out = db.filter('ClassAlbum', (p) => !filterScope || p.Scope === filterScope)
      .map((p) => mapAlbumRow(p, cMap, sMap)).sort((a, b) => b.createdAtRaw - a.createdAtRaw);
    res.json({ success: true, posts: out.slice(0, 150), classes });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, posts: [], classes: [] });
  }
}

/** POST /api/album/getClassAlbumForParent  { requestedStudentId? } — همه‌ی فرزندانِ ولی یک‌جا (کلی/به‌تفکیکِ کلاس/به‌تفکیکِ فرزند) */
function getClassAlbumForParent(req, res) {
  const EMPTY = { general: [], all: [], byClass: [], byChild: [], children: [] };
  if (req.session.role !== 'Parent') return res.json(Object.assign({ success: false, message: 'این بخش فقط برای ولی در دسترس است.' }, EMPTY));
  try {
    const children = getParentChildrenList(req.session.userId);
    if (!children.length) return res.json(Object.assign({ success: false, message: 'هیچ فرزندی به حساب شما متصل نیست.' }, EMPTY));

    const cMap = classNameMap(), sMap = studentNameMap(), avatarMap = studentAvatarMap();
    const myClassIds = {}, myStudentIds = {};
    children.forEach((ch) => { if (ch.classId) myClassIds[ch.classId] = true; myStudentIds[ch.id] = true; });

    const general = [];
    const classPostsByClass = {};
    const studentPostsByChild = {};
    children.forEach((ch) => { studentPostsByChild[ch.id] = []; });

    db.all('ClassAlbum').forEach((row) => {
      if (!isAlbumLive(row)) return; // اولیا فقط عکس‌هایِ منتشرشده را می‌بینند
      const mapped = mapAlbumRow(row, cMap, sMap, avatarMap);
      if (row.Scope === 'General') general.push(mapped);
      else if (row.Scope === 'Class' && myClassIds[row.ScopeId]) (classPostsByClass[row.ScopeId] || (classPostsByClass[row.ScopeId] = [])).push(mapped);
      else if (row.Scope === 'Student' && myStudentIds[row.ScopeId]) studentPostsByChild[row.ScopeId].push(mapped);
    });

    const byDateDesc = (a, b) => b.createdAtRaw - a.createdAtRaw;
    general.sort(byDateDesc);

    const classSeen = {}, byClass = [];
    children.forEach((ch) => {
      if (!ch.classId || classSeen[ch.classId]) return;
      classSeen[ch.classId] = true;
      const classPhotos = (classPostsByClass[ch.classId] || []).slice().sort(byDateDesc);
      const kidsInClass = children.filter((k) => String(k.classId) === String(ch.classId)).map((k) => ({
        id: k.id, fullName: k.fullName, imageUrl: k.imageUrl,
        photos: (studentPostsByChild[k.id] || []).slice().sort(byDateDesc).slice(0, 40)
      }));
      byClass.push({ classId: ch.classId, className: ch.className, photos: classPhotos.slice(0, 60), children: kidsInClass });
    });

    const byChild = children.map((ch) => ({
      id: ch.id, fullName: ch.fullName, imageUrl: ch.imageUrl, className: ch.className,
      photos: (studentPostsByChild[ch.id] || []).slice().sort(byDateDesc).slice(0, 60)
    }));

    let all = general.slice();
    Object.keys(classPostsByClass).forEach((cid) => { all = all.concat(classPostsByClass[cid]); });
    Object.keys(studentPostsByChild).forEach((sid) => { all = all.concat(studentPostsByChild[sid]); });
    all.sort(byDateDesc);

    res.json({ success: true, general: general.slice(0, 60), all: all.slice(0, 200), byClass, byChild, children });
  } catch (err) {
    res.json(Object.assign({ success: false, message: `خطای سیستمی: ${err.message}` }, EMPTY));
  }
}

/**
 * POST /api/album/getAlbumFeed  { limit? } — Teacher/Manager/Founder
 * یک فراخوانیِ واحد برایِ کلِ رابطِ کادرِ آموزشی: عکس‌ها + وضعیت + برچسب + آلبوم + واکنش/کامنت + فهرستِ کلاس‌ها و دانش‌آموزان.
 *   معلم : عکس‌هایِ خودش (هر وضعیتی) + عکس‌هایِ منتشرشده‌یِ عمومی/کلاسِ خودش/دانش‌آموزانِ کلاسِ خودش
 *   مدیر/مؤسس : همه‌چیز (به‌همراهِ صفِ تأیید)
 */
function getAlbumFeed(req, res) {
  if (!isStaffRole(req.session.role)) return res.json({ success: false, message: 'این بخش فقط برای کادرِ آموزشی در دسترس است.', posts: [] });
  const limit = Math.min(Math.max(parseInt((req.body || {}).limit, 10) || 500, 1), 800);
  try {
    const mgr = isManagerRole(req.session.role);
    const cMap = classNameMap(), sMap = studentNameMap(), avatarMap = studentAvatarMap();
    const myClassId = mgr ? '' : (teacherOwnClassId(req.session.linkedId) || '');
    const students = db.filter('Students', (s) => s.Status === 'Active' && (mgr || (myClassId && String(s.ClassID) === String(myClassId))))
      .map((s) => ({ id: s.StudentID, fullName: s.FullName, classId: s.ClassID, className: cMap[s.ClassID] || '—', imageUrl: s.ImageUrl || '' }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'));
    const myStudentIds = new Set(students.map((s) => String(s.id)));

    const visible = db.all('ClassAlbum').filter((row) => {
      if (mgr) return true;
      if (row.TeacherUserID === req.session.userId) return true;
      if (!isAlbumLive(row)) return false;
      if (row.Scope === 'General') return true;
      if (row.Scope === 'Class') return !!myClassId && String(row.ScopeId) === String(myClassId);
      if (row.Scope === 'Student') return myStudentIds.has(String(row.ScopeId));
      return false;
    });
    const total = visible.length;
    const newestFirst = visible.map((row) => ({ row, raw: row.CreatedAt ? new Date(row.CreatedAt).getTime() : 0 })).sort((a, b) => b.raw - a.raw).slice(0, limit);
    const eng = buildEngagement(newestFirst.map((x) => x.row.PostID), req.session.userId);
    const posts = newestFirst.map(({ row }) => Object.assign(mapAlbumRow(row, cMap, sMap, avatarMap), {
      engagement: eng[row.PostID], own: row.TeacherUserID === req.session.userId, canEdit: mgr || row.TeacherUserID === req.session.userId
    }));
    const classes = db.all('Classes').filter((c) => mgr || String(c.ClassID) === String(myClassId)).map((c) => ({ id: c.ClassID, name: c.ClassName }));
    res.json({
      success: true, posts, total, classes, students, reactions: REACTIONS,
      me: { role: req.session.role, userId: req.session.userId, name: req.session.fullName || '', classId: myClassId, className: cMap[myClassId] || '' }
    });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, posts: [] });
  }
}

/** اعمالِ یک patch روی یک پست با رعایتِ دسترسی؛ خروجی: { ok, update } یا { ok:false, message } */
function buildAlbumUpdate(session, post, patch) {
  const mgr = isManagerRole(session.role);
  if (!mgr && !(session.role === 'Teacher' && post.TeacherUserID === session.userId)) return { ok: false, message: 'اجازه‌یِ تغییرِ این عکس را ندارید.' };
  const p = patch || {}; const upd = {}; const now = new Date().toISOString(); const cur = albumStatus(post);

  if (p.status !== undefined) {
    const next = p.status;
    if (ALBUM_STATUSES.indexOf(next) === -1) return { ok: false, message: 'وضعیتِ نامعتبر.' };
    if (!mgr && cur === 'Pending' && next === 'Published') return { ok: false, message: 'تأییدِ نهایی با مدیر/مؤسس است؛ می‌توانید ارسال را لغو کنید.' };
    if (next !== cur) {
      upd.Status = next;
      if (mgr && cur === 'Pending') {
        upd.ReviewedBy = session.fullName || ''; upd.ReviewedAt = now;
        upd.ReviewNote = next === 'Draft' ? String(p.reviewNote || '').trim().slice(0, 300) : '';
      }
      if (next === 'Pending') { upd.ReviewNote = ''; upd.ReviewedBy = ''; upd.ReviewedAt = ''; }
    }
  }
  if (p.caption !== undefined) upd.Caption = String(p.caption || '').trim().slice(0, 500);
  if (p.tags !== undefined) upd.Tags = cleanTags(p.tags).join(',');
  if (p.scope !== undefined) {
    const sc = resolveScope(session, p.scope, p.scopeId);
    if (!sc.ok) return { ok: false, message: sc.message };
    upd.Scope = sc.scope; upd.ScopeId = sc.scopeId;
  }
  if (p.albumId !== undefined) {
    if (p.albumId === '') { upd.AlbumID = ''; upd.AlbumTitle = ''; }
    else if (ALBUM_ID_RE.test(String(p.albumId))) { upd.AlbumID = String(p.albumId); upd.AlbumTitle = String(p.albumTitle !== undefined ? p.albumTitle : (post.AlbumTitle || '')).trim().slice(0, 60); }
    else return { ok: false, message: 'شناسه‌یِ آلبوم نامعتبر است.' };
  } else if (p.albumTitle !== undefined && post.AlbumID) {
    upd.AlbumTitle = String(p.albumTitle || '').trim().slice(0, 60);
  }
  if (p.publicVisible !== undefined) {
    if (!mgr) return { ok: false, message: 'نمایشِ عمومی فقط با مدیر/مؤسس است.' };
    upd.PublicVisible = !!p.publicVisible;
  }
  return { ok: true, update: upd };
}

/**
 * POST /api/album/updateAlbumPosts  { changes:[{ postId, patch:{ status?, caption?, tags?, scope?, scopeId?, albumId?, albumTitle?, publicVisible?, reviewNote? } }] }
 * تغییرِ گروهی و بازگشت‌پذیر: بازگردانی = ارسالِ همین فراخوان با مقدارهایِ قبلی. موردهایِ ناموفق در failed برمی‌گردند.
 */
function updateAlbumPosts(req, res) {
  if (!isStaffRole(req.session.role)) return res.json({ success: false, message: 'دسترسی ندارید.' });
  const changes = Array.isArray((req.body || {}).changes) ? req.body.changes.slice(0, 200) : [];
  if (!changes.length) return res.json({ success: false, message: 'تغییری ارسال نشده است.' });
  const updated = []; const failed = [];
  try {
    const cMap = classNameMap(), sMap = studentNameMap(), avatarMap = studentAvatarMap();
    const outPosts = [];
    changes.forEach((c) => {
      const postId = c && c.postId;
      const post = db.find('ClassAlbum', (x) => x.PostID === postId);
      if (!post) { failed.push({ postId, reason: 'عکس پیدا نشد.' }); return; }
      const b = buildAlbumUpdate(req.session, post, c.patch);
      if (!b.ok) { failed.push({ postId, reason: b.message }); return; }
      if (Object.keys(b.update).length) db.update('ClassAlbum', (x) => x.PostID === postId, b.update);
      updated.push(postId);
      outPosts.push(mapAlbumRow(db.find('ClassAlbum', (x) => x.PostID === postId), cMap, sMap, avatarMap));
    });
    if (updated.length) logAction(req.session.userId, req.session.fullName, 'ALBUM_POSTS_UPDATED', `${updated.length} مورد`);
    res.json({ success: updated.length > 0, updated, failed, posts: outPosts, message: updated.length ? 'ذخیره شد.' : ((failed[0] && failed[0].reason) || 'تغییری ثبت نشد.') });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/album/getAlbumPendingCount — فقط مدیر/مؤسس؛ برایِ نشانِ منو */
function getAlbumPendingCount(req, res) {
  if (!isManagerRole(req.session.role)) return res.json({ success: true, count: 0 });
  try {
    res.json({ success: true, count: db.filter('ClassAlbum', (p) => albumStatus(p) === 'Pending').length });
  } catch (err) {
    res.json({ success: false, count: 0, message: err.message });
  }
}

module.exports = {
  publishClassAlbumPhoto, addClassAlbumPost, deleteClassAlbumPost, deleteAlbumPosts, toggleAlbumPostLike,
  addAlbumComment, deleteAlbumComment, getAlbumComments, getAlbumEngagementSummary,
  getStudentsForAlbumPicker, getClassAlbumForTeacher, getClassAlbumForManager, getClassAlbumForParent,
  toggleAlbumPublicVisible, getAlbumFeed, updateAlbumPosts, getAlbumPendingCount
};
