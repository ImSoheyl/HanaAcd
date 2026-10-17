/**
 * «گزارشِ حادثه و بهداشت» + پروفایلِ بهداشتیِ کودک.
 *  معلم (کلاسِ خودش) / مدیر / مؤسس ثبت می‌کنند؛ ولی فوراً اعلان می‌گیرد و «دیدم» می‌زند؛ مدیر پیگیری و می‌بندد.
 *  داده‌یِ سلامت حساس است: ولی فقط فرزندِ خودش، معلم فقط کلاسِ خودش، مدیر/مؤسس همه؛ مشاهده‌یِ پروفایل توسطِ کادر لاگ می‌شود.
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { teacherOwnClassId, studentClassId } = require('../utils/classHelpers');
const { getParentChildrenList, isParentOfStudent } = require('../utils/parent');
const { clampStr, safeImageRef } = require('../utils/inputs');
const { sendPushToUser } = require('../utils/push');

const TYPES = { Fall: 'افتادن / ضربه', Fever: 'تب / بیماری', Allergy: 'حساسیت', Medication: 'دارو', Conflict: 'درگیری', Other: 'سایر' };
const SEVERITY = { Info: 'اطلاعاتی', Attention: 'نیازمندِ توجه', Urgent: 'فوری' };
const LOCATIONS = { Head: 'سر', Face: 'صورت', Torso: 'تنه', Arm: 'بازو', Hand: 'دست', Leg: 'پا (ران/ساق)', Foot: 'کفِ پا', None: '—' };
const ADMINS = ['Manager', 'Founder'];

function studentOf(id) { return db.find('Students', (s) => String(s.StudentID) === String(id)); }
function userName(id) { const u = db.find('Users', (x) => String(x.UserID) === String(id)); return u ? u.FullName : ''; }
function className(id) { const c = db.find('Classes', (x) => String(x.ClassID) === String(id)); return c ? c.ClassName : '—'; }
function firstName(f) { return String(f || '').trim().split(/\s+/)[0] || ''; }
function push(uid, p) { if (uid) sendPushToUser(uid, p).catch(() => {}); }
function managerIds() { return db.filter('Users', (u) => ADMINS.includes(u.Role) && u.Status === 'Active').map((u) => u.UserID); }

function mapIncident(r) {
  const s = studentOf(r.StudentID) || {};
  return {
    id: r.IncidentID, studentId: r.StudentID, studentName: s.FullName || '—', imageUrl: s.ImageUrl || '', classId: r.ClassID, className: className(r.ClassID),
    type: r.Type, typeLabel: TYPES[r.Type] || r.Type, severity: r.Severity, severityLabel: SEVERITY[r.Severity] || r.Severity,
    location: r.Location, locationLabel: LOCATIONS[r.Location] || '', description: r.Description || '', action: r.Action || '', photo: r.Photo || '',
    reporterName: r.ReporterName || '', at: r.At, parentCalled: r.ParentCalled === 'true', ackAt: r.AckAt || '', ackNote: r.AckNote || '',
    status: r.Status, managerNote: r.ManagerNote || '', closedAt: r.ClosedAt || ''
  };
}

/** دسترسیِ خواندن به یک دانش‌آموز؛ برمی‌گرداند true/false */
function canSee(session, studentId) {
  if (ADMINS.includes(session.role)) return true;
  if (session.role === 'Parent') return isParentOfStudent(session.userId, studentId);
  if (session.role === 'Teacher') { const c = teacherOwnClassId(session.linkedId); return !!c && String(studentClassId(studentId)) === String(c); }
  return false;
}

function meta(req, res) { res.json({ success: true, types: TYPES, severity: SEVERITY, locations: LOCATIONS }); }

function create(req, res) {
  try {
    const b = req.body || {};
    const s = studentOf(b.studentId);
    if (!s) return res.json({ success: false, message: 'دانش‌آموز پیدا نشد.' });
    if (!canSee(req.session, s.StudentID)) return res.json({ success: false, message: 'شما فقط برای دانش‌آموزانِ کلاسِ خودتان می‌توانید گزارش ثبت کنید.' });
    if (!TYPES[b.type]) return res.json({ success: false, message: 'نوعِ گزارش را انتخاب کنید.' });
    const severity = SEVERITY[b.severity] ? b.severity : 'Info';
    const location = LOCATIONS[b.location] ? b.location : 'None';
    const description = clampStr(b.description, 600);
    if (!description && b.type !== 'Medication') return res.json({ success: false, message: 'یک توضیحِ کوتاه بنویسید.' });
    const id = newId('INC-'); const at = new Date().toISOString();
    const row = {
      IncidentID: id, StudentID: s.StudentID, ClassID: s.ClassID, Type: b.type, Severity: severity, Location: location, Description: description, Action: clampStr(b.action, 400),
      Photo: safeImageRef(b.photo), ReportedBy: req.session.userId, ReporterName: userName(req.session.userId), At: at, ParentCalled: b.parentCalled ? 'true' : 'false',
      ParentNotifiedAt: at, AckAt: '', AckNote: '', Status: 'Open', ManagerNote: '', ClosedAt: ''
    };
    db.insert('Incidents', row);
    logAction(req.session.userId, '', 'INCIDENT_CREATED', id);
    const kid = firstName(s.FullName); const urgent = severity === 'Urgent';
    push(s.ParentUserID, {
      title: urgent ? `🔴 گزارشِ فوری درباره‌یِ ${kid}` : (severity === 'Attention' ? `🟠 گزارشِ بهداشتی/حادثه‌یِ ${kid}` : `گزارشِ ${kid}`),
      body: `${TYPES[b.type]}${location !== 'None' ? ' — ' + LOCATIONS[location] : ''}: ${description || 'جزئیات در پنل'}`.slice(0, 160), tag: 'incident-' + id, url: '/panel.html#/incidents', requireInteraction: urgent
    });
    if (severity !== 'Info') managerIds().forEach((m) => { if (String(m) !== String(req.session.userId)) push(m, { title: `${urgent ? '🔴' : '🟠'} گزارشِ ${SEVERITY[severity]}: ${kid}`, body: `${className(s.ClassID)} — ${TYPES[b.type]}`, tag: 'incident-m-' + id, url: '/panel.html#/incidents', requireInteraction: urgent }); });
    res.json({ success: true, incident: mapIncident(row) });
  } catch (err) { res.json({ success: false, message: `خطای سیستمی: ${err.message}` }); }
}

function list(req, res) {
  try {
    const b = req.body || {};
    let rows = db.all('Incidents');
    if (req.session.role === 'Parent') { const ids = getParentChildrenList(req.session.userId).map((c) => String(c.id)); rows = rows.filter((r) => ids.includes(String(r.StudentID))); }
    else if (req.session.role === 'Teacher') { const c = teacherOwnClassId(req.session.linkedId); rows = rows.filter((r) => c && String(r.ClassID) === String(c)); }
    if (b.studentId) rows = rows.filter((r) => String(r.StudentID) === String(b.studentId));
    if (b.status) rows = rows.filter((r) => r.Status === b.status || (b.status === 'Unack' && !r.AckAt && r.Status === 'Open'));
    if (b.type) rows = rows.filter((r) => r.Type === b.type);
    rows.sort((a, c) => String(c.At).localeCompare(String(a.At)));
    const unack = rows.filter((r) => !r.AckAt && r.Status === 'Open').length;
    res.json({ success: true, incidents: rows.slice(0, 100).map(mapIncident), unack });
  } catch (err) { res.json({ success: false, message: `خطای سیستمی: ${err.message}` }); }
}

function acknowledge(req, res) {
  const { incidentId, note } = req.body || {};
  const r = db.find('Incidents', (x) => x.IncidentID === incidentId);
  if (!r || !isParentOfStudent(req.session.userId, r.StudentID)) return res.json({ success: false, message: 'گزارش پیدا نشد.' });
  const at = new Date().toISOString();
  db.update('Incidents', (x) => x.IncidentID === incidentId, { AckAt: at, AckNote: clampStr(note, 300), Status: r.Status === 'Closed' ? 'Closed' : 'Acknowledged' });
  push(r.ReportedBy, { title: 'ولی گزارش را دید ✓', body: `${firstName((studentOf(r.StudentID) || {}).FullName)}${note ? ': ' + clampStr(note, 100) : ''}`, tag: 'incident-ack-' + incidentId, url: '/panel.html#/incidents' });
  res.json({ success: true });
}

function update(req, res) {
  const { incidentId, status, managerNote } = req.body || {};
  const r = db.find('Incidents', (x) => x.IncidentID === incidentId);
  if (!r) return res.json({ success: false, message: 'گزارش پیدا نشد.' });
  const st = status === 'Closed' ? 'Closed' : (r.AckAt ? 'Acknowledged' : 'Open');
  db.update('Incidents', (x) => x.IncidentID === incidentId, { Status: st, ManagerNote: clampStr(managerNote, 400), ClosedAt: st === 'Closed' ? new Date().toISOString() : '' });
  logAction(req.session.userId, '', 'INCIDENT_UPDATED', `${incidentId}:${st}`);
  res.json({ success: true });
}

function stats(req, res) {
  const since = Date.now() - 30 * 86400000;
  const rows = db.all('Incidents').filter((r) => new Date(r.At).getTime() >= since);
  const by = (k) => rows.reduce((o, r) => { o[r[k]] = (o[r[k]] || 0) + 1; return o; }, {});
  const hours = { morning: 0, noon: 0, afternoon: 0 };
  rows.forEach((r) => { const h = (new Date(r.At).getUTCHours() + 3.5) % 24; if (h < 11) hours.morning += 1; else if (h < 14) hours.noon += 1; else hours.afternoon += 1; });
  const all = db.all('Incidents');
  res.json({ success: true, total30: rows.length, byType: by('Type'), bySeverity: by('Severity'), byLocation: by('Location'), hours, open: all.filter((r) => r.Status !== 'Closed').length, unack: all.filter((r) => !r.AckAt && r.Status === 'Open').length });
}

/* ---------------- پروفایلِ بهداشتی ---------------- */
function getHealth(req, res) {
  const sid = req.body && req.body.studentId;
  const s = studentOf(sid);
  if (!s || !canSee(req.session, s.StudentID)) return res.json({ success: false, message: 'دسترسی ندارید.' });
  const p = db.find('HealthProfiles', (x) => String(x.StudentID) === String(sid)) || {};
  if (req.session.role !== 'Parent') logAction(req.session.userId, '', 'HEALTH_VIEWED', String(sid));
  res.json({ success: true, profile: { studentId: sid, name: s.FullName, allergies: s.Allergies || '', conditions: p.Conditions || '', medications: p.Medications || '', bloodType: p.BloodType || '', doctorName: p.DoctorName || '', doctorPhone: p.DoctorPhone || '', emergencyName: p.EmergencyName || '', emergencyPhone: p.EmergencyPhone || '', notes: p.Notes || '', updatedAt: p.UpdatedAt || '' }, canEdit: req.session.role === 'Parent' || ADMINS.includes(req.session.role) });
}
function saveHealth(req, res) {
  const b = req.body || {}; const s = studentOf(b.studentId);
  if (!s || !(req.session.role === 'Parent' ? isParentOfStudent(req.session.userId, s.StudentID) : ADMINS.includes(req.session.role))) return res.json({ success: false, message: 'دسترسی ندارید.' });
  const row = { Conditions: clampStr(b.conditions, 300), Medications: clampStr(b.medications, 300), BloodType: clampStr(b.bloodType, 4), DoctorName: clampStr(b.doctorName, 60), DoctorPhone: clampStr(b.doctorPhone, 20), EmergencyName: clampStr(b.emergencyName, 60), EmergencyPhone: clampStr(b.emergencyPhone, 20), Notes: clampStr(b.notes, 400), UpdatedAt: new Date().toISOString(), UpdatedBy: req.session.userId };
  if (db.find('HealthProfiles', (x) => String(x.StudentID) === String(s.StudentID))) db.update('HealthProfiles', (x) => String(x.StudentID) === String(s.StudentID), row);
  else db.insert('HealthProfiles', Object.assign({ StudentID: s.StudentID }, row));
  if (b.allergies !== undefined) db.update('Students', (x) => String(x.StudentID) === String(s.StudentID), { Allergies: clampStr(b.allergies, 300) });
  logAction(req.session.userId, '', 'HEALTH_UPDATED', String(s.StudentID));
  res.json({ success: true });
}

/** دانش‌آموزانِ قابلِ انتخاب برایِ ثبتِ گزارش (معلم: کلاسِ خود؛ مدیر: همه‌یِ فعال‌ها) */
function students(req, res) {
  let rows = db.filter('Students', (s) => s.Status === 'Active');
  if (req.session.role === 'Teacher') { const c = teacherOwnClassId(req.session.linkedId); rows = rows.filter((s) => c && String(s.ClassID) === String(c)); }
  res.json({ success: true, students: rows.map((s) => ({ id: s.StudentID, name: s.FullName, imageUrl: s.ImageUrl || '', classId: s.ClassID, className: className(s.ClassID), allergies: s.Allergies || '' })) });
}

module.exports = { meta, create, list, acknowledge, update, stats, getHealth, saveHealth, students };
