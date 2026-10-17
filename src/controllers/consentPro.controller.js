/**
 * فرم‌هایِ رضایت — لایه‌یِ «حرفه‌ای»: مرکزِ فرم‌ها، ماتریسِ پیشرفت، استودیو (پیش‌نویس/انتشار/چندکلاسه)،
 * قالب‌ها، یادآوری، بایگانی، امضایِ گروهی/تک‌ضربه، پس‌گرفتنِ پاسخ، داشبوردِ انطباق و دفترِ ممیزی.
 * منطقِ قدیمی (consentForms.controller) دست‌نخورده کار می‌کند؛ این فایل روی همان جدول‌ها می‌نشیند.
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { teacherOwnClassId } = require('../utils/classHelpers');
const { getParentChildrenList } = require('../utils/parent');
const { dateToClientStr, formatJalaliLongDate } = require('../utils/jalali');
const { getInstitutionStampUrl, freezeStaff } = require('../utils/signatures');
const { saveBase64Image } = require('../utils/upload');
const { buildConsentPdf_ } = require('../pdf/consentDoc');
const { deliverDocument } = require('../pdf/deliver');
const { safeFileName } = require('../pdf/helpers');
const { pushSafe } = require('../utils/messageHelpers');
const H = require('../utils/consentHelpers');

const isAdmin = (s) => s.role === 'Manager' || s.role === 'Founder';
const fail = (res, msg, extra) => res.json(Object.assign({ success: false, message: msg }, extra || {}));
const err = (res, e) => res.json({ success: false, message: `خطای سیستمی: ${e.message}` });
const iso = () => new Date().toISOString();
const classNames = () => Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
const sigUrlOf = (uid) => { const r = db.find('Signatures', (s) => String(s.UserID) === String(uid)); return r ? r.SignatureUrl : ''; };

/* ------------------------------ ساختارِ داده ------------------------------ */
function sigIndex() {
  const m = new Map();
  db.all('ConsentSignatures').forEach((sg) => {
    if (!m.has(sg.ConsentFormId)) m.set(sg.ConsentFormId, new Map());
    m.get(sg.ConsentFormId).set(String(sg.StudentId), sg);
  });
  return m;
}
function progressOf(targets, sigs) {
  const p = { total: targets.length, signed: 0, declined: 0, viewed: 0, pending: 0 };
  targets.forEach((s) => {
    const sg = sigs && sigs.get(String(s.StudentID));
    if (sg && sg.Decision === 'Signed') p.signed++;
    else if (sg && sg.Decision === 'Declined') p.declined++;
    else { p.pending++; if (sg && sg.ViewedAt) p.viewed++; }
  });
  p.pct = p.total ? Math.round(((p.signed + p.declined) / p.total) * 100) : 0;
  return p;
}
function mapForm(f, extra) {
  const dl = H.daysLeft(f);
  return Object.assign({
    id: f.ID, title: f.Title, bodyText: f.BodyText, category: H.cleanCategory(f.Category), categoryLabel: H.CATEGORIES[H.cleanCategory(f.Category)],
    scopeType: f.ScopeType, scopeId: f.ScopeId || '', scopeIds: H.parseJson(f.ScopeIds, []), scopeLabel: f.ScopeLabel,
    clauses: H.parseJson(f.Clauses, []), allowDecline: H.allowDecline(f), deadline: f.Deadline || '', daysLeft: dl, expired: H.isExpired(f),
    status: f.Status, statusLabel: H.STATUS_LABELS[f.Status] || f.Status, archived: H.isArchived(f),
    createdByName: f.CreatedByName, createdByRole: f.CreatedByRole, createdByUserId: f.CreatedByUserId, createdAt: f.CreatedAt || '', createdAtLabel: f.CreatedAt ? dateToClientStr(f.CreatedAt) : '',
    approvedByName: f.ApprovedByName || '', approvedAt: f.ApprovedAt || '', publishedAt: f.PublishedAt || f.ApprovedAt || '', rejectionNote: f.RejectionNote || '',
    templateId: f.TemplateId || '', lastRemindAt: f.LastRemindAt || ''
  }, extra || {});
}
function scopeLabelFor(type, ids, cn) {
  if (type === 'All') return 'همه‌یِ دانش‌آموزان';
  if (type === 'Class') return cn[ids[0]] || '—';
  if (type === 'Classes') return ids.map((i) => cn[i]).filter(Boolean).join('، ') || '—';
  if (type === 'Student') { const s = db.find('Students', (x) => String(x.StudentID) === String(ids[0])); return s ? s.FullName : '—'; }
  const names = ids.map((i) => { const s = db.find('Students', (x) => String(x.StudentID) === String(i)); return s && s.FullName; }).filter(Boolean);
  return names.length > 3 ? names.slice(0, 3).join('، ') + ` و ${names.length - 3} نفرِ دیگر` : names.join('، ') || '—';
}
function teacherCtx(session) {
  if (session.role !== 'Teacher') return null;
  const classId = teacherOwnClassId(session.linkedId);
  return { classId, students: classId ? db.filter('Students', (s) => s.Status === 'Active' && String(s.ClassID) === String(classId)) : [] };
}
/** فرم‌هایی که این کاربر می‌بیند + اینکه آیا فقط‌خواندنی است */
function visibleForms(session) {
  const all = db.all('ConsentForms');
  if (isAdmin(session)) return all.map((f) => ({ f, own: true, scoped: false }));
  const tc = teacherCtx(session); const myIds = new Set((tc ? tc.students : []).map((s) => String(s.StudentID)));
  const act = db.filter('Students', (x) => x.Status === 'Active');
  const out = [];
  all.forEach((f) => {
    if (String(f.CreatedByUserId) === String(session.userId)) out.push({ f, own: true, scoped: false });
    else if (f.Status === 'Approved' && !H.isArchived(f) && H.targetsOf(f, act).some((s) => myIds.has(String(s.StudentID)))) out.push({ f, own: false, scoped: true });
  });
  return out;
}
function canManage(session, f) { return isAdmin(session) || String(f.CreatedByUserId) === String(session.userId); }
function ensureSig(formId, studentId) {
  let sg = db.find('ConsentSignatures', (x) => x.ConsentFormId === formId && String(x.StudentId) === String(studentId));
  if (!sg) { sg = db.insert('ConsentSignatures', { ID: newId('CS-'), ConsentFormId: formId, StudentId: studentId, SignedByUserId: '', SignedByName: '', SignatureUrlSnapshot: '', ParentNote: '', SignedAt: '', Decision: 'Pending', ViewedAt: '', ClauseAcks: '', RemindedAt: '', RemindCount: 0 }); }
  return sg;
}
function pushPublish(f) {
  H.targetsOf(f).forEach((s) => {
    if (s.ParentUserID) pushSafe(s.ParentUserID, { title: 'فرمِ رضایتِ جدید', body: f.Title, tag: 'consent-' + f.ID, url: '/panel.html#consentforms' });
  });
}

/* ------------------------------ مرکزِ فرم‌ها (کارکنان) ------------------------------ */
function getConsentHub(req, res) {
  try {
    const s = req.session; const act = db.filter('Students', (x) => x.Status === 'Active'); const idx = sigIndex();
    const tc = teacherCtx(s); const myIds = tc ? new Set(tc.students.map((x) => String(x.StudentID))) : null;
    const cn = classNames();
    const forms = visibleForms(s).map(({ f, own, scoped }) => {
      let targets = H.targetsOf(f, act);
      if (scoped && myIds) targets = targets.filter((t) => myIds.has(String(t.StudentID)));
      const p = progressOf(targets, idx.get(f.ID));
      const state = H.deriveState(f, p);
      const classes = {}; targets.forEach((t) => { classes[t.ClassID] = cn[t.ClassID] || '—'; });
      return mapForm(f, { progress: p, state, own, readOnly: !own, scoped, classNames: Object.values(classes).slice(0, 6), classIds: Object.keys(classes), urgent: state === 'active' && f.Deadline && H.daysLeft(f) <= 2 });
    });
    forms.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const k = { total: forms.length, draft: 0, pending: 0, active: 0, completed: 0, expired: 0, archived: 0, rejected: 0, urgent: 0, awaitingReview: 0 };
    let sumPct = 0, nAct = 0;
    forms.forEach((f) => { k[f.state] = (k[f.state] || 0) + 1; if (f.urgent) k.urgent++; if (f.state === 'active') { sumPct += f.progress.pct; nAct++; } });
    k.avgPct = nAct ? Math.round(sumPct / nAct) : 0; k.awaitingReview = k.pending;
    res.json({ success: true, forms, kpis: k, meta: { role: s.role, isAdmin: isAdmin(s), myClassId: tc ? tc.classId : null, categories: H.CATEGORIES, classes: Object.keys(cn).map((id) => ({ id, name: cn[id] })) } });
  } catch (e) { err(res, e); }
}

function getConsentMatrix(req, res) {
  try {
    const s = req.session; const { classId } = req.body || {};
    const act = db.filter('Students', (x) => x.Status === 'Active'); const idx = sigIndex(); const cn = classNames();
    let students = act;
    const tc = teacherCtx(s);
    if (tc) students = tc.students; else if (classId) students = act.filter((x) => String(x.ClassID) === String(classId));
    const forms = visibleForms(s).map((v) => v.f).filter((f) => f.Status === 'Approved' && !H.isArchived(f))
      .sort((a, b) => ((a.Deadline || '9999') < (b.Deadline || '9999') ? -1 : 1)).slice(0, 14);
    const tgt = forms.map((f) => new Set(H.targetsOf(f, act).map((t) => String(t.StudentID))));
    students = students.slice().sort((a, b) => String(a.ClassID).localeCompare(String(b.ClassID)) || a.FullName.localeCompare(b.FullName, 'fa')).slice(0, 500);
    const rows = students.map((st) => ({
      id: st.StudentID, name: st.FullName, classId: st.ClassID, className: cn[st.ClassID] || '—', parent: st.ParentName || '',
      cells: forms.map((f, i) => {
        if (!tgt[i].has(String(st.StudentID))) return 'X';
        const sg = idx.get(f.ID) && idx.get(f.ID).get(String(st.StudentID));
        return sg && sg.Decision === 'Signed' ? 'S' : sg && sg.Decision === 'Declined' ? 'D' : sg && sg.ViewedAt ? 'V' : 'P';
      })
    }));
    res.json({ success: true, forms: forms.map((f) => ({ id: f.ID, title: f.Title, category: H.cleanCategory(f.Category), deadline: f.Deadline || '', daysLeft: H.daysLeft(f), expired: H.isExpired(f) })), rows });
  } catch (e) { err(res, e); }
}

/** فهرستِ پاسخ‌ها + جزئیاتِ فرم + دفترِ رویدادهایِ همان فرم */
function getConsentRoster(req, res) {
  try {
    const { formId } = req.body || {}; const s = req.session;
    const f = db.find('ConsentForms', (x) => x.ID === formId); if (!f) return fail(res, 'فرم یافت نشد.');
    const vis = visibleForms(s).find((v) => v.f.ID === formId); if (!vis) return fail(res, 'به این فرم دسترسی ندارید.');
    const cn = classNames(); const tc = teacherCtx(s);
    let targets = H.targetsOf(f);
    if (vis.scoped && tc) targets = targets.filter((t) => String(t.ClassID) === String(tc.classId));
    const sigs = new Map(); db.filter('ConsentSignatures', (x) => x.ConsentFormId === formId).forEach((x) => sigs.set(String(x.StudentId), x));
    const rows = targets.map((t) => {
      const sg = sigs.get(String(t.StudentID)) || {};
      const decision = sg.Decision || 'Pending';
      return {
        studentId: t.StudentID, studentName: t.FullName, classId: t.ClassID, className: cn[t.ClassID] || '—', parentName: t.ParentName || '', hasParent: !!t.ParentUserID,
        decision, viewedAt: sg.ViewedAt || '', signedAt: sg.SignedAt || '', signedAtLabel: sg.SignedAt ? dateToClientStr(sg.SignedAt) : '', parentNote: sg.ParentNote || '',
        signedByName: sg.SignedByName || '', remindedAt: sg.RemindedAt || '', remindCount: Number(sg.RemindCount || 0), acks: H.parseJson(sg.ClauseAcks, []).length
      };
    }).sort((a, b) => a.studentName.localeCompare(b.studentName, 'fa'));
    const p = progressOf(targets, sigs);
    const ids = new Set(rows.map((r) => String(r.studentId)));
    const log = db.filter('ConsentAudit', (a) => a.FormID === formId && (isAdmin(s) || !a.StudentID || ids.has(String(a.StudentID)))).sort((a, b) => (a.At < b.At ? 1 : -1)).slice(0, 40)
      .map(mapAudit);
    res.json({ success: true, form: mapForm(f, { progress: p, state: H.deriveState(f, p), own: vis.own, readOnly: !vis.own, scoped: vis.scoped }), rows, log });
  } catch (e) { err(res, e); }
}
function mapAudit(a) {
  return { id: a.AuditID, formId: a.FormID, formTitle: a.FormTitle, studentId: a.StudentID, studentName: a.StudentName, action: a.Action, actorName: a.ActorName, actorRole: a.ActorRole, detail: a.Detail || '', at: a.At };
}

/* ------------------------------ استودیو: ساخت / ویرایش / انتشار ------------------------------ */
function validateScope(session, type, ids) {
  if (['All', 'Class', 'Student', 'Classes', 'Students'].indexOf(type) < 0) return 'دامنه‌یِ هدف نامعتبر است.';
  if (type !== 'All' && !ids.length) return 'حداقل یک مخاطب را انتخاب کنید.';
  if (session.role === 'Teacher') {
    const tc = teacherCtx(session);
    if (type === 'All') return 'معلم فقط می‌تواند برایِ کلاسِ خودش یا دانش‌آموزانِ آن فرم بسازد.';
    const mine = new Set((tc ? tc.students : []).map((x) => String(x.StudentID)));
    if (type === 'Class' || type === 'Classes') { if (ids.some((i) => String(i) !== String(tc && tc.classId))) return 'شما فقط می‌توانید برایِ کلاسِ خودتان فرم بسازید.'; }
    else if (ids.some((i) => !mine.has(String(i)))) return 'برخی دانش‌آموزان در کلاسِ شما نیستند.';
  }
  return '';
}
function saveConsentFormPro(req, res) {
  try {
    const s = req.session; const b = req.body || {};
    const title = String(b.title || '').trim(); const body = String(b.bodyText || '').trim();
    const publish = b.mode === 'publish';
    if (publish && !title) return fail(res, 'عنوانِ فرم الزامی است.');
    if (publish && !body) return fail(res, 'متنِ فرم الزامی است.');
    let type = b.scopeType; let ids = [].concat(b.scopeIds || (b.scopeId ? [b.scopeId] : [])).filter(Boolean).map(String);
    if (type === 'All') ids = [];
    else if (ids.length === 1 && type === 'Classes') type = 'Class';
    else if (ids.length === 1 && type === 'Students') type = 'Student';
    if (publish || ids.length || type === 'All') { const e = validateScope(s, type, ids); if (e && (publish || type !== 'All')) return fail(res, e); }
    if (!type) type = 'All';
    if (b.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(String(b.deadline))) return fail(res, 'قالبِ مهلت نامعتبر است.');
    const patch = {
      Title: title || 'فرمِ بدونِ عنوان', BodyText: body, Category: H.cleanCategory(b.category), Clauses: JSON.stringify(H.cleanClauses(b.clauses)),
      AllowDecline: b.allowDecline !== false, Deadline: b.deadline || '', ScopeType: type, ScopeId: (type === 'Class' || type === 'Student') ? ids[0] : '',
      ScopeIds: (type === 'Classes' || type === 'Students') ? JSON.stringify(ids) : '', ScopeLabel: scopeLabelFor(type, ids, classNames()), UpdatedAt: iso(), TemplateId: b.templateId || ''
    };
    let f = b.formId ? db.find('ConsentForms', (x) => x.ID === b.formId) : null;
    if (b.formId && !f) return fail(res, 'فرم یافت نشد.');
    if (f) {
      if (!canManage(s, f)) return fail(res, 'اجازه‌یِ ویرایشِ این فرم را ندارید.');
      if (f.Status === 'Approved') return fail(res, 'فرمِ منتشرشده قابل‌ویرایش نیست؛ از «نسخه‌یِ جدید» (کپی) استفاده کنید.');
    }
    let status = 'Draft'; let msg = 'پیش‌نویس ذخیره شد.';
    if (publish) { status = isAdmin(s) ? 'Approved' : 'Pending'; msg = isAdmin(s) ? 'فرم منتشر شد و برایِ والدین ارسال شد.' : 'فرم برایِ تأییدِ مدیریت ارسال شد.'; }
    const full = Object.assign(patch, { Status: status });
    if (publish && isAdmin(s)) Object.assign(full, { ApprovedByUserId: s.userId, ApprovedByName: s.fullName, ApprovedAt: iso(), PublishedAt: iso(), RejectionNote: '' });
    if (publish && !isAdmin(s)) Object.assign(full, { RejectionNote: '' });
    if (f) { db.update('ConsentForms', (x) => x.ID === f.ID, full); f = db.find('ConsentForms', (x) => x.ID === f.ID); audit(s, f, publish ? 'Published' : 'Edited'); }
    else {
      f = db.insert('ConsentForms', Object.assign({ ID: newId('CF-'), CreatedByUserId: s.userId, CreatedByName: s.fullName, CreatedByRole: s.role, CreatedAt: iso(), ApprovedByUserId: '', ApprovedByName: '', ApprovedAt: '', PublishedAt: '', RejectionNote: '', Archived: false, ArchivedAt: '', LastRemindAt: '' }, full));
      audit(s, f, publish ? 'Published' : 'Created');
    }
    if (b.templateId) { const t = db.find('ConsentTemplates', (x) => x.TemplateID === b.templateId); if (t) db.update('ConsentTemplates', (x) => x.TemplateID === t.TemplateID, { Uses: Number(t.Uses || 0) + 1 }); }
    if (publish && status === 'Approved') pushPublish(f);
    logAction(s.userId, s.fullName, publish ? 'CONSENT_FORM_PUBLISHED' : 'CONSENT_FORM_DRAFT_SAVED', f.Title);
    res.json({ success: true, message: msg, form: mapForm(f) });
  } catch (e) { err(res, e); }
}
function audit(session, f, action, detail, studentId) { H.audit(session, f, studentId || '', action, detail); }

function duplicateConsentForm(req, res) {
  try {
    const s = req.session; const f = db.find('ConsentForms', (x) => x.ID === (req.body || {}).formId); if (!f) return fail(res, 'فرم یافت نشد.');
    if (!visibleForms(s).some((v) => v.f.ID === f.ID)) return fail(res, 'دسترسی ندارید.');
    const copy = db.insert('ConsentForms', Object.assign({}, f, { ID: newId('CF-'), Title: f.Title + ' (نسخه‌یِ جدید)', Status: 'Draft', CreatedByUserId: s.userId, CreatedByName: s.fullName, CreatedByRole: s.role, CreatedAt: iso(), UpdatedAt: iso(), ApprovedByUserId: '', ApprovedByName: '', ApprovedAt: '', PublishedAt: '', RejectionNote: '', Archived: false, ArchivedAt: '', LastRemindAt: '', Deadline: '' }));
    audit(s, copy, 'Created', 'کپی از ' + f.ID);
    res.json({ success: true, message: 'نسخه‌یِ جدید به‌صورتِ پیش‌نویس ساخته شد.', form: mapForm(copy) });
  } catch (e) { err(res, e); }
}

/** بایگانی/بازگردانی و تمدیدِ مهلت — خروجی برایِ واگرد */
function patchConsentForm(req, res) {
  try {
    const s = req.session; const { formId, patch } = req.body || {}; const f = db.find('ConsentForms', (x) => x.ID === formId); if (!f) return fail(res, 'فرم یافت نشد.');
    if (!canManage(s, f)) return fail(res, 'اجازه‌یِ این کار را ندارید.');
    const prev = { Archived: H.isArchived(f), ArchivedAt: f.ArchivedAt || '', Deadline: f.Deadline || '' }; const up = {}; const p = patch || {};
    if (p.archived != null) { up.Archived = !!p.archived; up.ArchivedAt = p.archived ? iso() : ''; audit(s, f, p.archived ? 'Archived' : 'Unarchived'); }
    if (p.deadline != null) {
      if (!isAdmin(s) && f.Status === 'Approved') return fail(res, 'تمدیدِ مهلتِ فرمِ منتشرشده با مدیریت است.');
      if (p.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(String(p.deadline))) return fail(res, 'قالبِ مهلت نامعتبر است.');
      up.Deadline = p.deadline || ''; audit(s, f, 'Deadline', (prev.Deadline || '—') + ' → ' + (p.deadline || '—'));
    }
    if (!Object.keys(up).length) return fail(res, 'تغییری ارسال نشد.');
    up.UpdatedAt = iso(); db.update('ConsentForms', (x) => x.ID === formId, up);
    res.json({ success: true, previous: prev, form: mapForm(db.find('ConsentForms', (x) => x.ID === formId)) });
  } catch (e) { err(res, e); }
}
function restoreConsentFormFields(req, res) {
  try {
    const s = req.session; const { formId, previous } = req.body || {}; const f = db.find('ConsentForms', (x) => x.ID === formId); if (!f) return fail(res, 'فرم یافت نشد.');
    if (!canManage(s, f)) return fail(res, 'اجازه‌یِ این کار را ندارید.');
    const p = previous || {};
    const upd = { Archived: !!p.Archived, ArchivedAt: /^[\d\-T:.Z+]*$/.test(String(p.ArchivedAt || '')) ? (p.ArchivedAt || '') : '', UpdatedAt: iso() };
    // مهلت فقط با قالبِ معتبر؛ و معلم نمی‌تواند با «واگردِ جعلی» مهلتِ فرمِ منتشرشده را دستکاری کند (در patch هم ممنوع است)
    if (isAdmin(s) || f.Status !== 'Approved') upd.Deadline = (!p.Deadline || /^\d{4}-\d{2}-\d{2}$/.test(String(p.Deadline))) ? (p.Deadline || '') : (f.Deadline || '');
    db.update('ConsentForms', (x) => x.ID === formId, upd);
    audit(s, f, 'Restored'); res.json({ success: true });
  } catch (e) { err(res, e); }
}
function restoreConsentForm(req, res) {
  try {
    const s = req.session;
    // snapshotِ کلاینت فقط «شناسه» را مشخص می‌کند؛ محتوا از سطلِ سرور می‌آید. قبلاً معلم می‌توانست فرمِ Approved و امضای والدینِ جعلی insert کند.
    const sid = (req.body || {}).snapshot && (req.body.snapshot.form || {}).ID;
    const snap = sid ? require('../utils/undoTrash').take('consentForm', sid, s.userId) : null;
    if (!snap || !snap.form) return fail(res, 'بازگردانی ممکن نیست (مهلتِ واگرد تمام شده).');
    if (!isAdmin(s) && String(snap.form.CreatedByUserId) !== String(s.userId)) return fail(res, 'اجازه‌یِ این کار را ندارید.');
    if (db.find('ConsentForms', (x) => x.ID === snap.form.ID)) return res.json({ success: true });
    db.insert('ConsentForms', snap.form); (snap.signatures || []).forEach((sg) => db.insert('ConsentSignatures', sg));
    audit(s, snap.form, 'Restored', 'بازگردانیِ فرمِ حذف‌شده'); res.json({ success: true });
  } catch (e) { err(res, e); }
}
/** بازگرداندنِ تأیید/ردِ فرم به «در انتظار» (واگرد) — فقط اگر هنوز پاسخی ثبت نشده */
function undoConsentReview(req, res) {
  try {
    const s = req.session; const f = db.find('ConsentForms', (x) => x.ID === (req.body || {}).formId); if (!f) return fail(res, 'فرم یافت نشد.');
    if (!isAdmin(s)) return fail(res, 'دسترسی ندارید.');
    if (db.filter('ConsentSignatures', (x) => x.ConsentFormId === f.ID && x.Decision && x.Decision !== 'Pending').length) return fail(res, 'برایِ این فرم پاسخ ثبت شده است؛ بازگشت ممکن نیست.');
    db.update('ConsentForms', (x) => x.ID === f.ID, { Status: 'Pending', ApprovedByUserId: '', ApprovedByName: '', ApprovedAt: '', PublishedAt: '', RejectionNote: '' });
    audit(s, f, 'ReviewUndone'); res.json({ success: true });
  } catch (e) { err(res, e); }
}
/** تأییدِ یک‌ضربه با اطلاع‌رسانیِ والدین */
function approveAndNotify(req, res) {
  try {
    const s = req.session; const f = db.find('ConsentForms', (x) => x.ID === (req.body || {}).formId); if (!f) return fail(res, 'فرم یافت نشد.');
    if (!isAdmin(s)) return fail(res, 'دسترسی ندارید.'); if (f.Status === 'Approved') return fail(res, 'قبلاً تأیید شده است.');
    db.update('ConsentForms', (x) => x.ID === f.ID, { Status: 'Approved', ApprovedByUserId: s.userId, ApprovedByName: s.fullName, ApprovedAt: iso(), PublishedAt: iso(), RejectionNote: '' });
    const nf = db.find('ConsentForms', (x) => x.ID === f.ID); audit(s, nf, 'Approved'); pushPublish(nf);
    res.json({ success: true, message: 'فرم تأیید شد و برایِ والدین ارسال شد.' });
  } catch (e) { err(res, e); }
}

/* ------------------------------ یادآوری ------------------------------ */
function remindConsent(req, res) {
  try {
    const s = req.session; const { formId, studentIds } = req.body || {};
    const f = db.find('ConsentForms', (x) => x.ID === formId); if (!f) return fail(res, 'فرم یافت نشد.');
    const vis = visibleForms(s).find((v) => v.f.ID === formId); if (!vis) return fail(res, 'دسترسی ندارید.');
    if (f.Status !== 'Approved' || H.isArchived(f)) return fail(res, 'فقط برایِ فرمِ منتشرشده می‌توان یادآوری فرستاد.');
    if (H.isExpired(f)) return fail(res, 'مهلتِ این فرم تمام شده است؛ ابتدا مهلت را تمدید کنید.');
    const tc = teacherCtx(s);
    let targets = H.targetsOf(f); if (vis.scoped && tc) targets = targets.filter((t) => String(t.ClassID) === String(tc.classId));
    const want = Array.isArray(studentIds) && studentIds.length ? new Set(studentIds.map(String)) : null;
    const r = { sent: 0, skipped: 0, noParent: 0, done: 0, ids: [] };
    targets.forEach((t) => {
      if (want && !want.has(String(t.StudentID))) return;
      const sg = db.find('ConsentSignatures', (x) => x.ConsentFormId === formId && String(x.StudentId) === String(t.StudentID));
      if (sg && (sg.Decision === 'Signed' || sg.Decision === 'Declined')) { r.done++; return; }
      if (!t.ParentUserID) { r.noParent++; return; }
      if (sg && sg.RemindedAt && Date.now() - new Date(sg.RemindedAt).getTime() < H.REMIND_GAP_MS) { r.skipped++; return; }
      const row = ensureSig(formId, t.StudentID);
      db.update('ConsentSignatures', (x) => x.ID === row.ID, { RemindedAt: iso(), RemindCount: Number(row.RemindCount || 0) + 1 });
      pushSafe(t.ParentUserID, { title: 'یادآوریِ فرمِ رضایت', body: `${f.Title} — ${t.FullName}`, tag: 'consent-' + f.ID, url: '/panel.html#consentforms', requireInteraction: H.daysLeft(f) != null && H.daysLeft(f) <= 1 });
      H.audit(s, f, t.StudentID, 'Reminded', ''); r.sent++; r.ids.push(t.StudentID);
    });
    if (r.sent) db.update('ConsentForms', (x) => x.ID === formId, { LastRemindAt: iso() });
    res.json({ success: true, message: r.sent ? `یادآوری برایِ ${r.sent} ولی ارسال شد.` : 'کسی برایِ یادآوری باقی نمانده یا اخیراً یادآوری شده است.', result: r });
  } catch (e) { err(res, e); }
}

/* ------------------------------ قالب‌ها ------------------------------ */
function mapTpl(t, s) {
  return { id: t.TemplateID, title: t.Title, bodyText: t.BodyText, category: H.cleanCategory(t.Category), categoryLabel: H.CATEGORIES[H.cleanCategory(t.Category)], clauses: H.parseJson(t.Clauses, []), allowDecline: !(t.AllowDecline === false || t.AllowDecline === 'false'),
    shared: !!t.Shared, uses: Number(t.Uses || 0), ownerName: t.OwnerName, mine: s ? String(t.OwnerUserID) === String(s.userId) : false };
}
function getConsentTemplates(req, res) {
  try {
    const s = req.session;
    const mine = db.filter('ConsentTemplates', (t) => String(t.OwnerUserID) === String(s.userId) || t.Shared === true || t.Shared === 'true').map((t) => mapTpl(t, s)).sort((a, b) => b.uses - a.uses);
    const starters = H.STARTER_TEMPLATES.map((t) => ({ id: t.id, title: t.title, bodyText: t.body, category: t.category, categoryLabel: H.CATEGORIES[t.category], clauses: t.clauses, allowDecline: t.allowDecline, shared: true, uses: 0, ownerName: 'قالبِ آماده', mine: false, starter: true }));
    res.json({ success: true, templates: mine, starters });
  } catch (e) { err(res, e); }
}
function saveConsentTemplate(req, res) {
  try {
    const s = req.session; const b = req.body || {}; const title = String(b.title || '').trim(); const body = String(b.bodyText || '').trim();
    if (!title || !body) return fail(res, 'عنوان و متنِ قالب الزامی است.');
    const data = { Title: title, BodyText: body, Category: H.cleanCategory(b.category), Clauses: JSON.stringify(H.cleanClauses(b.clauses)), AllowDecline: b.allowDecline !== false, Shared: isAdmin(s) ? !!b.shared : false };
    if (b.templateId) {
      const t = db.find('ConsentTemplates', (x) => x.TemplateID === b.templateId); if (!t) return fail(res, 'قالب یافت نشد.');
      if (String(t.OwnerUserID) !== String(s.userId) && !isAdmin(s)) return fail(res, 'اجازه‌یِ ویرایش ندارید.');
      db.update('ConsentTemplates', (x) => x.TemplateID === t.TemplateID, data);
      return res.json({ success: true, template: mapTpl(db.find('ConsentTemplates', (x) => x.TemplateID === t.TemplateID), s) });
    }
    const row = db.insert('ConsentTemplates', Object.assign({ TemplateID: newId('CT-'), OwnerUserID: s.userId, OwnerName: s.fullName, Uses: 0, CreatedAt: iso() }, data));
    res.json({ success: true, message: 'قالب ذخیره شد.', template: mapTpl(row, s) });
  } catch (e) { err(res, e); }
}
function deleteConsentTemplate(req, res) {
  try {
    const s = req.session; const t = db.find('ConsentTemplates', (x) => x.TemplateID === (req.body || {}).templateId); if (!t) return fail(res, 'قالب یافت نشد.');
    if (String(t.OwnerUserID) !== String(s.userId) && !isAdmin(s)) return fail(res, 'اجازه‌یِ حذف ندارید.');
    require('../utils/undoTrash').put('consentTpl', t.TemplateID, s.userId, t);
    db.remove('ConsentTemplates', (x) => x.TemplateID === t.TemplateID); res.json({ success: true, snapshot: t });
  } catch (e) { err(res, e); }
}
function restoreConsentTemplate(req, res) {
  try { const sid = ((req.body || {}).snapshot || {}).TemplateID; const t = sid ? require('../utils/undoTrash').take('consentTpl', sid, req.session.userId) : null; if (!t) return fail(res, 'بازگردانی ممکن نیست (مهلتِ واگرد تمام شده).'); if (!db.find('ConsentTemplates', (x) => x.TemplateID === t.TemplateID)) db.insert('ConsentTemplates', t); res.json({ success: true }); } catch (e) { err(res, e); }
}

/* ------------------------------ انطباق و ممیزی (مدیریت) ------------------------------ */
function getConsentCompliance(req, res) {
  try {
    const s = req.session; if (!isAdmin(s)) return fail(res, 'دسترسی ندارید.');
    const act = db.filter('Students', (x) => x.Status === 'Active'); const idx = sigIndex(); const cn = classNames();
    const forms = db.all('ConsentForms').filter((f) => f.Status === 'Approved' && !H.isArchived(f));
    const byClass = {}; const byParent = {}; const overdue = []; const declines = []; const byCat = {};
    let tot = 0, signed = 0, declined = 0;
    forms.forEach((f) => {
      const targets = H.targetsOf(f, act); const m = idx.get(f.ID); const p = progressOf(targets, m);
      tot += p.total; signed += p.signed; declined += p.declined;
      const c = H.cleanCategory(f.Category); byCat[c] = byCat[c] || { total: 0, done: 0 }; byCat[c].total += p.total; byCat[c].done += p.signed + p.declined;
      targets.forEach((t) => {
        const sg = m && m.get(String(t.StudentID)); const d = sg && sg.Decision;
        const bc = byClass[t.ClassID] = byClass[t.ClassID] || { classId: t.ClassID, name: cn[t.ClassID] || '—', total: 0, done: 0 };
        bc.total++; if (d === 'Signed' || d === 'Declined') bc.done++;
        if (d === 'Declined') declines.push({ formId: f.ID, formTitle: f.Title, studentName: t.FullName, className: cn[t.ClassID] || '—', note: sg.ParentNote || '', at: sg.SignedAt });
        if (d !== 'Signed' && d !== 'Declined') {
          const key = t.ParentUserID || ('S' + t.StudentID); const bp = byParent[key] = byParent[key] || { parent: t.ParentName || '—', children: new Set(), pending: 0, hasParent: !!t.ParentUserID };
          bp.children.add(t.FullName); bp.pending++;
        }
      });
      if (H.isExpired(f) && p.pending > 0) overdue.push({ formId: f.ID, title: f.Title, deadline: f.Deadline, pending: p.pending, total: p.total });
    });
    const parents = db.filter('Users', (u) => u.Role === 'Parent' && u.Status !== 'Inactive');
    const noSig = parents.filter((u) => !sigUrlOf(u.UserID)).length;
    res.json({
      success: true,
      kpis: { forms: forms.length, responses: signed + declined, total: tot, completionPct: tot ? Math.round(((signed + declined) / tot) * 100) : 0, signed, declined, overdue: overdue.length, parentsNoSignature: noSig, parentsTotal: parents.length, draft: db.filter('ConsentForms', (f) => f.Status === 'Draft').length, pendingReview: db.filter('ConsentForms', (f) => f.Status === 'Pending').length },
      byClass: Object.values(byClass).map((c) => Object.assign(c, { pct: c.total ? Math.round((c.done / c.total) * 100) : 0 })).sort((a, b) => a.pct - b.pct),
      byCategory: Object.keys(byCat).map((k) => ({ category: k, label: H.CATEGORIES[k], total: byCat[k].total, done: byCat[k].done, pct: byCat[k].total ? Math.round((byCat[k].done / byCat[k].total) * 100) : 0 })),
      overdue: overdue.sort((a, b) => b.pending - a.pending).slice(0, 12), declines: declines.sort((a, b) => ((a.at || '') < (b.at || '') ? 1 : -1)).slice(0, 12),
      slow: Object.values(byParent).filter((x) => x.pending >= 2).map((x) => ({ parent: x.parent, children: Array.from(x.children).slice(0, 3), pending: x.pending, hasParent: x.hasParent })).sort((a, b) => b.pending - a.pending).slice(0, 10)
    });
  } catch (e) { err(res, e); }
}
function getConsentAudit(req, res) {
  try {
    const s = req.session; const { formId, action, limit } = req.body || {};
    let rows = db.all('ConsentAudit');
    if (!isAdmin(s)) { const mine = new Set(visibleForms(s).filter((v) => v.own).map((v) => v.f.ID)); rows = rows.filter((a) => mine.has(a.FormID)); }
    if (formId) rows = rows.filter((a) => a.FormID === formId);
    if (action) rows = rows.filter((a) => a.Action === action);
    rows = rows.sort((a, b) => (a.At < b.At ? 1 : -1)); const total = rows.length;
    res.json({ success: true, total, log: rows.slice(0, Math.min(300, Number(limit) || 100)).map(mapAudit) });
  } catch (e) { err(res, e); }
}

/* ------------------------------ نقشِ ولی ------------------------------ */
function childCtx(session) { return getParentChildrenList(session.userId).filter((c) => c.status === 'Active'); }
function mkCardState(f, decision) {
  if (decision === 'Signed') return 'signed'; if (decision === 'Declined') return 'declined';
  if (H.isExpired(f)) return 'expired'; const d = H.daysLeft(f); return d != null && d <= 2 ? 'urgent' : 'todo';
}
function getMyConsentFormsPro(req, res) {
  try {
    const s = req.session; const children = childCtx(s); const act = db.filter('Students', (x) => x.Status === 'Active'); const idx = sigIndex();
    const forms = db.filter('ConsentForms', (f) => f.Status === 'Approved'); const out = [];
    children.forEach((c) => forms.forEach((f) => {
      if (!H.targetsOf(f, act).some((t) => String(t.StudentID) === String(c.id))) return;
      const sg = idx.get(f.ID) && idx.get(f.ID).get(String(c.id)); const decision = (sg && sg.Decision) || 'Pending';
      if (H.isArchived(f) && decision === 'Pending') return;
      out.push(Object.assign(mapForm(f), { bodyText: undefined, studentId: c.id, studentName: c.fullName, className: c.className, decision, signedAt: sg && sg.SignedAt || '', signedAtLabel: sg && sg.SignedAt ? dateToClientStr(sg.SignedAt) : '', parentNote: sg ? sg.ParentNote || '' : '', cardState: mkCardState(f, decision), clauseCount: H.parseJson(f.Clauses, []).length, viewed: !!(sg && sg.ViewedAt), preview: H.personalize(f.BodyText, { child: c.fullName }).slice(0, 140) }));
    }));
    const rank = { urgent: 0, todo: 1, expired: 2, declined: 3, signed: 4 };
    out.sort((a, b) => (rank[a.cardState] - rank[b.cardState]) || ((a.deadline || '9999') < (b.deadline || '9999') ? -1 : 1) || (a.createdAt < b.createdAt ? 1 : -1));
    res.json({ success: true, forms: out, children: children.map((c) => ({ id: c.id, name: c.fullName, className: c.className })), hasSignature: !!sigUrlOf(s.userId), mySignatureUrl: sigUrlOf(s.userId) });
  } catch (e) { err(res, e); }
}
function getConsentDetailPro(req, res) {
  try {
    const s = req.session; const { formId, studentId } = req.body || {};
    const f = db.find('ConsentForms', (x) => x.ID === formId && x.Status === 'Approved'); if (!f) return fail(res, 'فرم یافت نشد یا هنوز منتشر نشده است.');
    const children = childCtx(s); const child = children.find((c) => String(c.id) === String(studentId)); if (!child) return fail(res, 'این فرزند به حساب شما متصل نیست.');
    const act = db.filter('Students', (x) => x.Status === 'Active'); const tset = new Set(H.targetsOf(f, act).map((t) => String(t.StudentID)));
    if (!tset.has(String(studentId))) return fail(res, 'این فرم شاملِ این فرزند نمی‌شود.');
    let sg = db.find('ConsentSignatures', (x) => x.ConsentFormId === formId && String(x.StudentId) === String(studentId));
    if (!sg || !sg.ViewedAt) { sg = ensureSig(formId, studentId); db.update('ConsentSignatures', (x) => x.ID === sg.ID, { ViewedAt: iso() }); H.audit(s, f, studentId, 'Viewed', ''); sg = db.find('ConsentSignatures', (x) => x.ID === sg.ID); }
    const decision = sg.Decision || 'Pending'; const expired = H.isExpired(f); const archived = H.isArchived(f);
    const parentName = (db.find('Students', (x) => String(x.StudentID) === String(studentId)) || {}).ParentName || s.fullName;
    const ctx = { child: child.fullName, parent: parentName, className: child.className };
    const siblings = children.filter((c) => String(c.id) !== String(studentId) && tset.has(String(c.id))).map((c) => {
      const g = db.find('ConsentSignatures', (x) => x.ConsentFormId === formId && String(x.StudentId) === String(c.id)); return { id: c.id, name: c.fullName, decision: (g && g.Decision) || 'Pending' };
    });
    const history = db.filter('ConsentAudit', (a) => a.FormID === formId && String(a.StudentID) === String(studentId) && ['Signed', 'Declined', 'Retracted', 'Viewed', 'Reminded'].indexOf(a.Action) > -1).sort((a, b) => (a.At < b.At ? 1 : -1)).slice(0, 12).map(mapAudit);
    const canRespond = !expired && !archived;
    res.json({
      success: true, form: Object.assign(mapForm(f), { bodyText: H.personalize(f.BodyText, ctx) }), child: { id: child.id, name: child.fullName, className: child.className }, decision, signedAt: sg.SignedAt || '', signedAtLabel: sg.SignedAt ? dateToClientStr(sg.SignedAt) : '',
      parentNote: sg.ParentNote || '', acks: H.parseJson(sg.ClauseAcks, []), signatureSnapshot: sg.SignatureUrlSnapshot || '', mySignatureUrl: sigUrlOf(s.userId), canRespond, canRetract: canRespond && decision !== 'Pending', siblings, history
    });
  } catch (e) { err(res, e); }
}
async function saveInlineSignature(session, b) {
  const r = await saveBase64Image({ base64Data: b.signatureBase64, mimeType: b.signatureMime || 'image/png', subfolder: 'signatures' });
  if (!r.success) return { error: r.message || 'ذخیره‌یِ امضا ممکن نشد.' };
  if (db.find('Signatures', (x) => String(x.UserID) === String(session.userId))) db.update('Signatures', (x) => String(x.UserID) === String(session.userId), { SignatureUrl: r.url, UpdatedAt: iso() });
  else db.insert('Signatures', { UserID: session.userId, SignatureUrl: r.url, UpdatedAt: iso() });
  return { url: r.url };
}
function respondChecks(s, formId, ids) {
  const f = db.find('ConsentForms', (x) => x.ID === formId && x.Status === 'Approved'); if (!f) return { error: 'فرم یافت نشد یا هنوز منتشر نشده است.' };
  if (H.isExpired(f) || H.isArchived(f)) return { error: 'مهلتِ این فرم به پایان رسیده است.' };
  const mine = new Set(childCtx(s).map((c) => String(c.id))); const act = db.filter('Students', (x) => x.Status === 'Active'); const tset = new Set(H.targetsOf(f, act).map((t) => String(t.StudentID)));
  const list = [].concat(ids || []).map(String).filter((v, i, a) => a.indexOf(v) === i);
  if (!list.length) return { error: 'فرزندی انتخاب نشده است.' };
  if (list.some((i) => !mine.has(i))) return { error: 'یکی از فرزندان به حساب شما متصل نیست.' };
  if (list.some((i) => !tset.has(i))) return { error: 'این فرم شاملِ یکی از فرزندان نمی‌شود.' };
  return { f, list };
}
async function signConsentFormPro(req, res) {
  try {
    const s = req.session; const b = req.body || {}; const chk = respondChecks(s, b.formId, b.studentIds || b.studentId); if (chk.error) return fail(res, chk.error);
    const f = chk.f; const clauses = H.parseJson(f.Clauses, []);
    const acks = [].concat(b.clauseAcks || []).map(Number);
    if (clauses.length && !clauses.every((_, i) => acks.indexOf(i) > -1)) return fail(res, 'لطفاً همه‌یِ بندها را تأیید کنید.', { needsAcks: true });
    let url = sigUrlOf(s.userId);
    if (b.signatureBase64) { const r = await saveInlineSignature(s, b); if (r.error) return fail(res, r.error); url = r.url; }
    if (!url) return fail(res, 'برایِ امضا ابتدا امضایِ خود را ثبت کنید.', { needsSignatureSetup: true });
    const note = String(b.parentNote || '').trim().slice(0, 500); const previous = []; const frozen = freezeStaff(f.CreatedByUserId);
    chk.list.forEach((sid) => {
      const row = ensureSig(f.ID, sid); previous.push({ studentId: sid, decision: row.Decision || 'Pending' });
      db.update('ConsentSignatures', (x) => x.ID === row.ID, { Decision: 'Signed', SignedByUserId: s.userId, SignedByName: s.fullName, SignatureUrlSnapshot: url, ParentNote: note, SignedAt: iso(), ClauseAcks: JSON.stringify(acks), StaffSignatureSnapshot: frozen.StaffSignatureSnapshot, StaffStampSnapshot: frozen.StaffStampSnapshot, StaffFrozen: '1' });
      H.audit(s, f, sid, 'Signed', previous[previous.length - 1].decision === 'Declined' ? 'تغییر از «عدمِ رضایت»' : (chk.list.length > 1 ? 'امضایِ گروهی' : ''));
    });
    logAction(s.userId, s.fullName, 'CONSENT_FORM_SIGNED', `${f.Title} — ${chk.list.join(',')}`);
    let pdf = null;
    try {
      const st = db.find('Students', (x) => String(x.StudentID) === String(chk.list[0])); const pu = st ? db.find('Users', (u) => u.UserID === st.ParentUserID) : null; const cn = classNames();
      const ctx = { child: st && st.FullName, parent: st && st.ParentName, className: st && cn[st.ClassID] };
      const body = H.personalize(f.BodyText, ctx) + (clauses.length ? '\n\nبندهایِ تأییدشده:\n' + clauses.map((c, i) => `${i + 1}. ${c}`).join('\n') : '');
      const html = buildConsentPdf_({ scopeLabel: f.ScopeLabel, createdAt: formatJalaliLongDate(new Date(f.CreatedAt)), createdByName: f.CreatedByName, studentName: st ? st.FullName : '—', className: st ? (cn[st.ClassID] || '—') : '—', parentName: st ? st.ParentName : '—', parentNationalId: pu ? pu.Username : '—', bodyText: body, note, signatureUrl: url, signedDateLabel: formatJalaliLongDate(new Date()), staffSignatureUrl: frozen.StaffSignatureSnapshot });
      pdf = await deliverDocument(html, `رضایت‌نامه-${safeFileName(f.Title)}-${safeFileName(st ? st.FullName : chk.list[0])}.pdf`);
    } catch (pe) { console.error('[Consent] PDF:', pe.message); }
    res.json({ success: true, message: chk.list.length > 1 ? `رضایت‌نامه برایِ ${chk.list.length} فرزند امضا شد.` : 'رضایت‌نامه امضا شد.', previous, pdf });
  } catch (e) { err(res, e); }
}
function declineConsentFormPro(req, res) {
  try {
    const s = req.session; const b = req.body || {}; const chk = respondChecks(s, b.formId, b.studentIds || b.studentId); if (chk.error) return fail(res, chk.error);
    if (!H.allowDecline(chk.f)) return fail(res, 'این فرم قابل‌رد نیست؛ لطفاً با مؤسسه تماس بگیرید.');
    const note = String(b.parentNote || '').trim().slice(0, 500); if (!note) return fail(res, 'برایِ عدمِ رضایت، ذکرِ دلیل الزامی است.');
    const previous = [];
    chk.list.forEach((sid) => {
      const row = ensureSig(chk.f.ID, sid); previous.push({ studentId: sid, decision: row.Decision || 'Pending' });
      db.update('ConsentSignatures', (x) => x.ID === row.ID, { Decision: 'Declined', SignedByUserId: s.userId, SignedByName: s.fullName, SignatureUrlSnapshot: '', ParentNote: note, SignedAt: iso(), ClauseAcks: '' });
      H.audit(s, chk.f, sid, 'Declined', note.slice(0, 120));
    });
    logAction(s.userId, s.fullName, 'CONSENT_FORM_DECLINED', chk.f.Title);
    res.json({ success: true, message: 'پاسخِ شما ثبت شد.', previous });
  } catch (e) { err(res, e); }
}
/** پس‌گرفتنِ پاسخ تا پیش از پایانِ مهلت (واگردِ امضا/رد) */
function retractConsentResponse(req, res) {
  try {
    const s = req.session; const b = req.body || {}; const chk = respondChecks(s, b.formId, b.studentIds || b.studentId); if (chk.error) return fail(res, chk.error);
    chk.list.forEach((sid) => {
      const row = db.find('ConsentSignatures', (x) => x.ConsentFormId === chk.f.ID && String(x.StudentId) === sid); if (!row || !row.Decision || row.Decision === 'Pending') return;
      db.update('ConsentSignatures', (x) => x.ID === row.ID, { Decision: 'Pending', SignedAt: '', SignatureUrlSnapshot: '', ClauseAcks: '' });
      H.audit(s, chk.f, sid, 'Retracted', row.Decision === 'Signed' ? 'امضا پس گرفته شد' : 'عدمِ رضایت پس گرفته شد');
    });
    res.json({ success: true, message: 'پاسخ پس گرفته شد.' });
  } catch (e) { err(res, e); }
}
function getConsentBadge(req, res) {
  try {
    const s = req.session; let n = 0;
    if (s.role === 'Parent') {
      const act = db.filter('Students', (x) => x.Status === 'Active'); const idx = sigIndex(); const kids = childCtx(s);
      db.filter('ConsentForms', (f) => f.Status === 'Approved' && !H.isArchived(f) && !H.isExpired(f)).forEach((f) => {
        const ts = H.targetsOf(f, act); kids.forEach((c) => { if (ts.some((t) => String(t.StudentID) === String(c.id))) { const sg = idx.get(f.ID) && idx.get(f.ID).get(String(c.id)); if (!sg || !sg.Decision || sg.Decision === 'Pending') n++; } });
      });
    } else if (isAdmin(s)) n = db.filter('ConsentForms', (f) => f.Status === 'Pending').length;
    else n = db.filter('ConsentForms', (f) => String(f.CreatedByUserId) === String(s.userId) && f.Status === 'Rejected' && !H.isArchived(f)).length;
    res.json({ success: true, count: n });
  } catch (e) { err(res, e); }
}

module.exports = {
  getConsentHub, getConsentMatrix, getConsentRoster, saveConsentFormPro, duplicateConsentForm, patchConsentForm, restoreConsentFormFields, restoreConsentForm,
  undoConsentReview, approveAndNotify, remindConsent, getConsentTemplates, saveConsentTemplate, deleteConsentTemplate, restoreConsentTemplate,
  getConsentCompliance, getConsentAudit, getMyConsentFormsPro, getConsentDetailPro, signConsentFormPro, declineConsentFormPro, retractConsentResponse, getConsentBadge
};
