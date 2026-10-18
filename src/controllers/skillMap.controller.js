/** نقشه‌ی پیش‌نیازِ مهارت. خواندن: معلم/مدیر/ولی؛ ویرایشِ یال‌ها: فقط مدیر/مؤسس (با لاگ). ثبتِ وضعیتِ کودک همچنان از /api/growth. */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { teacherOwnClassId, studentClassId, isActingTeacher } = require('../utils/classHelpers');
const { isParentOfStudent } = require('../utils/parent');
const { AREAS, DEFAULT_GRAPH, buildGraph, evaluate, STALL_DAYS } = require('../utils/skillMap');

let TIPS = {}; try { TIPS = require('../utils/smartReport').TIPS || {}; } catch (e) { /* اختیاری */ }
const LABELS = {};
try { require('./growth.controller').MONTESSORI_SKILL_CATALOG.forEach((g) => g.skills.forEach((s) => { LABELS[s.key] = s.label; })); } catch (e) { /* برچسب‌ها اختیاری‌اند */ }

const fail = (res, message) => res.json({ success: false, message });
const isAdmin = (s) => ['Manager', 'Founder'].includes(s.role);
function canRead(s, studentId) {
  if (!studentId) return false;
  if (s.role === 'Teacher') { const c = teacherOwnClassId(s.linkedId); return !!c && String(studentClassId(studentId)) === String(c); }
  if (s.role === 'Parent') return isParentOfStudent(s.userId, studentId);
  return isAdmin(s);
}
const mapFor = (rows) => { const m = {}; rows.forEach((p) => { m[p.SkillKey] = { status: p.Status, updatedAt: p.UpdatedAt }; }); return m; };
/** گرافِ فعال: اگر مدیر یال‌ها را سفارشی کرده همان، وگرنه پیش‌فرض (سفارشیِ خراب هم امن به پیش‌فرض برمی‌گردد). */
function graph() {
  const rows = db.all('SkillPrereq') || [];
  if (!rows.length) return { g: DEFAULT_GRAPH, custom: false };
  try {
    return { g: buildGraph(rows.map((r) => ({ key: r.SkillKey, req: r.ReqKey, kind: r.Kind }))), custom: true,
      updatedAt: rows.reduce((m, r) => (r.UpdatedAt > m ? r.UpdatedAt : m), ''), updatedBy: rows[0].UpdatedBy || '' };
  } catch (e) { return { g: DEFAULT_GRAPH, custom: false, broken: true }; }
}
function jdate(iso) { try { return require('../utils/jalali').jshow(iso) || String(iso).slice(0, 10); } catch (e) { return String(iso).slice(0, 10); } }

function getSkillGraph(req, res) {
  const { g, custom, updatedAt, updatedBy, broken } = graph();
  res.json({ success: true, nodes: g.nodes.map((n) => Object.assign({ label: LABELS[n.key] || n.key }, n)), areas: AREAS, maxLevel: g.maxLevel, stallDays: STALL_DAYS, custom, updatedAt: updatedAt || '', updatedBy: updatedBy || '', broken: !!broken });
}

function getStudentSkillMap(req, res) {
  const { studentId } = req.body || {};
  if (!canRead(req.session, studentId)) return fail(res, 'دسترسی به این پرونده مجاز نیست.');
  try {
    const stu = db.find('Students', (s) => String(s.StudentID) === String(studentId));
    const ev = evaluate(mapFor(db.filter('SkillPortfolio', (p) => String(p.StudentID) === String(studentId))), Date.now(), graph().g);
    res.json({ success: true, student: { id: studentId, name: stu ? stu.FullName : '' }, nodes: ev.nodes, areas: ev.areas,
      next: ev.next.map((x) => Object.assign({ homeTip: TIPS[x.key] || '' }, x)), summary: ev.summary, canEdit: req.session.role === 'Teacher' || isActingTeacher(req.session) });
  } catch (err) { fail(res, `خطای سیستمی: ${err.message}`); }
}

function getClassSkillMap(req, res) {
  const s = req.session;
  const bodyClass = (req.body || {}).classId;
  // مؤسس/مدیر در حالتِ معلم: کلاسِ انتخاب‌شده‌ی بالای صفحه (هدر)، وگرنه classId بدنه
  const classId = s.role === 'Teacher' ? teacherOwnClassId(s.linkedId)
    : ((isActingTeacher(s) && s.actClassId && !bodyClass) ? s.actClassId : bodyClass);
  if (!['Teacher', 'Manager', 'Founder'].includes(s.role)) return fail(res, 'این بخش برای شما در دسترس نیست.');
  if (!classId) return fail(res, 'کلاس مشخص نیست.');
  try {
    const g = graph().g;
    const kids = db.filter('Students', (x) => x.StudentID && x.Status === 'Active' && String(x.ClassID) === String(classId));
    const ids = new Set(kids.map((k) => String(k.StudentID))), per = {};
    db.filter('SkillPortfolio', (p) => ids.has(String(p.StudentID))).forEach((p) => { (per[p.StudentID] = per[p.StudentID] || []).push(p); });
    const dist = {}, grp = {}; g.nodes.forEach((n) => { dist[n.key] = { Mastered: 0, Practicing: 0, Ready: 0, Soon: 0, Locked: 0 }; });
    const students = kids.map((k) => {
      const ev = evaluate(mapFor(per[k.StudentID] || []), Date.now(), g);
      ev.nodes.forEach((n) => { dist[n.key][n.state]++; if (n.state === 'Ready') (grp[n.key] = grp[n.key] || []).push({ id: k.StudentID, name: k.FullName }); });
      return { id: k.StudentID, name: k.FullName, percent: ev.summary.percent, ready: ev.summary.ready, practicing: ev.summary.practicing, stalled: ev.nodes.filter((n) => n.stalled).length, next: ev.next[0] || null };
    }).sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    const n = students.length;
    const bottlenecks = g.nodes.filter((x) => x.unlocks.length).map((x) => ({ key: x.key, notMastered: n - dist[x.key].Mastered, blocks: x.unlocks.length }))
      .filter((b) => n && b.notMastered / n >= 0.5).sort((a, b) => b.notMastered * b.blocks - a.notMastered * a.blocks).slice(0, 4);
    const groups = Object.keys(grp).filter((k) => grp[k].length >= 2).map((k) => ({ key: k, students: grp[k], unlocks: g.byKey[k].unlocks.length }))
      .sort((a, b) => b.students.length - a.students.length || b.unlocks - a.unlocks).slice(0, 5);
    res.json({ success: true, classId, students, dist, bottlenecks, groups });
  } catch (err) { fail(res, `خطای سیستمی: ${err.message}`); }
}

/** تاریخچه‌ی تغییرِ وضعیتِ یک کودک + «روز از شروعِ تمرین تا تسلط» برای هر مهارت */
function getSkillHistory(req, res) {
  const { studentId } = req.body || {};
  if (!canRead(req.session, studentId)) return fail(res, 'دسترسی به این پرونده مجاز نیست.');
  try {
    const asc = db.filter('SkillHistory', (r) => String(r.StudentID) === String(studentId)).sort((a, b) => (a.At < b.At ? -1 : 1));
    const start = {}, daysToMaster = {};
    asc.forEach((r) => {
      if (r.ToStatus === 'Practicing' && !start[r.SkillKey]) start[r.SkillKey] = r.At;
      if (r.ToStatus === 'Mastered' && start[r.SkillKey] && daysToMaster[r.SkillKey] === undefined) daysToMaster[r.SkillKey] = Math.max(0, Math.round((new Date(r.At) - new Date(start[r.SkillKey])) / 864e5));
    });
    const events = asc.slice().reverse().slice(0, 80).map((r) => ({ key: r.SkillKey, label: LABELS[r.SkillKey] || r.SkillKey, from: r.FromStatus, to: r.ToStatus, at: r.At, dateJ: jdate(r.At), by: r.By || '' }));
    res.json({ success: true, events, daysToMaster });
  } catch (err) { fail(res, `خطای سیستمی: ${err.message}`); }
}

/** جایگزینیِ کاملِ یال‌ها (اعتبارسنجیِ چرخه/تکرار/سقفِ ۴ پیش‌نیاز در buildGraph) + ثبت در لاگ */
function savePrereqs(req, res) {
  const s = req.session; if (!isAdmin(s)) return fail(res, 'فقط مدیر یا مؤسس می‌تواند پیش‌نیازها را ویرایش کند.');
  const edges = (req.body || {}).edges;
  if (!Array.isArray(edges) || !edges.length || edges.length > 120) return fail(res, 'فهرستِ پیش‌نیازها نامعتبر است.');
  const clean = edges.map((e) => ({ key: String(e && e.key), req: String(e && e.req), kind: e && e.kind === 'soft' ? 'soft' : 'req' }));
  try { buildGraph(clean); } catch (e) { return fail(res, e.message); }
  try {
    const id = (e) => `${e.key}>${e.req}:${e.kind}`, before = new Set(graph().g.edges.map(id)), after = new Set(clean.map(id));
    const added = [...after].filter((x) => !before.has(x)), removed = [...before].filter((x) => !after.has(x));
    const now = new Date().toISOString();
    db.remove('SkillPrereq', () => true);
    clean.forEach((e) => db.insert('SkillPrereq', { RowID: newId('SPR-'), SkillKey: e.key, ReqKey: e.req, Kind: e.kind, UpdatedAt: now, UpdatedBy: s.fullName || '' }));
    const lab = (k) => LABELS[k] || k, hum = (x) => { const [e, kind] = x.split(':'), [a, b] = e.split('>'); return `${lab(a)} ← ${lab(b)} (${kind === 'soft' ? 'کمکی' : 'اصلی'})`; };
    logAction(s.userId, s.fullName, 'SKILLMAP_PREREQ_SAVE', `افزوده: ${added.map(hum).join('، ') || '—'} | حذف‌شده: ${removed.map(hum).join('، ') || '—'}`.slice(0, 600));
    res.json({ success: true, added: added.length, removed: removed.length });
  } catch (err) { fail(res, `خطای سیستمی: ${err.message}`); }
}
function resetPrereqs(req, res) {
  const s = req.session; if (!isAdmin(s)) return fail(res, 'فقط مدیر یا مؤسس می‌تواند پیش‌نیازها را بازنشانی کند.');
  try { db.remove('SkillPrereq', () => true); logAction(s.userId, s.fullName, 'SKILLMAP_PREREQ_RESET', 'بازگشت به پیش‌فرض'); res.json({ success: true }); }
  catch (err) { fail(res, `خطای سیستمی: ${err.message}`); }
}

module.exports = { getSkillGraph, getStudentSkillMap, getClassSkillMap, getSkillHistory, savePrereqs, resetPrereqs };
