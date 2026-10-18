/**
 * «تحویلِ امنِ کودک» — بلیتِ QRِ امضاشده برایِ تحویلِ کودک.
 *
 * مدلِ امنیتی (ثابت‌ماندنِ QR، چون ولی باید بتواند آن را برایِ پدربزرگ/راننده بفرستد):
 *  ۱) QR فقط یک نشانیِ کوتاه با «توکنِ امضاشده» است: <شناسه>.<HMAC-SHA256>. بدونِ کلیدِ سرور جعل نمی‌شود، و چون امضا
 *     رویِ نامِ کودک/فرد/اعتبار هم هست، دستکاریِ ردیفِ دیتابیس هم بلیت را باطل می‌کند.
 *  ۲) هر بلیت فقط برایِ همان کودک(ها)، همان فردِ مشخص (نام/نسبت/عکس) و همان بازه‌یِ زمانی صادر می‌شود.
 *  ۳) یک‌بارمصرف: بعد از «تحویل شد» باطل می‌شود؛ اسکنِ دوم قرمز است و برایِ مدیر ثبت می‌شود.
 *  ۴) برایِ فردِ غیرِ والد، با اسکن اعلانِ «تأییدِ لحظه‌ایِ ولی» می‌رود؛ بدونِ تأیید تحویل ممکن نیست.
 *  ۵) معلم باید عکسِ فرد و ۴ رقمِ آخرِ کدملی را با کارتِ شناسایی تطبیق دهد (قابلِ تنظیم).
 *  ۶) محدودیتِ تلاشِ ناموفق + ثبتِ کاملِ رویدادها (PickupEvents).
 */
const crypto = require('crypto');
const QRCode = require('qrcode');
const db = require('../db');
const { effectiveParentImage } = require('../utils/profilePhotos');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { getSetting, setSetting } = require('../utils/settings');
const { originOf } = require('../utils/systemUrl');
const { teacherOwnClassId, studentClassId } = require('../utils/classHelpers');
const { getParentChildrenList, isParentOfStudent } = require('../utils/parent');
const { clampStr, safeImageRef } = require('../utils/inputs');
const { sendPushToUser } = require('../utils/push');

const SECRET_KEY = 'PICKUP_SECRET';
const SETTINGS_KEY = 'PICKUP_SETTINGS_JSON';
const STAFF = ['Teacher', 'Manager', 'Founder'];
const ADMINS = ['Manager', 'Founder'];
const DEFAULTS = { requireIdCheck: true, requireApprovalForOthers: true, maxActivePerParent: 10 };
const TEHRAN_OFFSET = '+03:30';

/* ---------------- کمکی‌ها ---------------- */
function secret() {
  let s = getSetting(SECRET_KEY);
  if (!s) { s = crypto.randomBytes(32).toString('hex'); setSetting(SECRET_KEY, s); }
  return s;
}
function settings() {
  let o = {}; try { o = JSON.parse(getSetting(SETTINGS_KEY) || '{}') || {}; } catch (e) { o = {}; }
  return Object.assign({}, DEFAULTS, o);
}
function b64url(buf) { return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function signRow(row) {
  const msg = [row.PickupID, row.StudentIDs, row.PersonName, row.PersonRelation, row.ValidTo, row.Code].join('|');
  return b64url(crypto.createHmac('sha256', secret()).update(msg).digest()).slice(0, 24);
}
function tokenOf(row) { return `${row.PickupID}.${signRow(row)}`; }
function rowFromToken(token) {
  if (typeof token !== 'string' || !/^[\w-]{4,40}\.[\w-]{24}$/.test(token)) return { row: null, why: 'format' };
  const [id, sig] = token.split('.');
  const row = db.find('Pickups', (r) => r.PickupID === id);
  if (!row) return { row: null, why: 'unknown' };
  const a = Buffer.from(sig); const b = Buffer.from(signRow(row));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { row, why: 'signature' };
  return { row, why: '' };
}
function nowIso() { return new Date().toISOString(); }
function tehranDay(d) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' });
  return f.format(d || new Date());
}
function endOfTehranDay(plusDays) {
  const d = new Date(Date.now() + (plusDays || 0) * 86400000);
  return new Date(`${tehranDay(d)}T23:59:59${TEHRAN_OFFSET}`);
}
function effectiveStatus(row) {
  if (row.Status === 'Active' && new Date(row.ValidTo).getTime() < Date.now()) return 'Expired';
  return row.Status;
}
function parseJson(s, fb) { try { return JSON.parse(s || ''); } catch (e) { return fb; } }
function userRow(id) { return db.find('Users', (u) => String(u.UserID) === String(id)); }
function userName(id) { const u = userRow(id); return u ? u.FullName : ''; }
function studentOf(id) { return db.find('Students', (s) => String(s.StudentID) === String(id)); }
function classNameOf(classId) { const c = db.find('Classes', (x) => String(x.ClassID) === String(classId)); return c ? c.ClassName : '—'; }
function idsOf(row) { return String(row.StudentIDs || '').split(',').map((s) => s.trim()).filter(Boolean); }
function logEvent(pickupId, type, req, details) {
  db.insert('PickupEvents', { EventID: newId('PE-'), PickupID: pickupId, Type: type, UserID: req && req.session ? req.session.userId : '', Role: req && req.session ? req.session.role : '', Details: details || '', At: nowIso() });
}
function managerIds() { return db.filter('Users', (u) => (u.Role === 'Manager' || u.Role === 'Founder') && u.Status === 'Active').map((u) => u.UserID); }
function notifyManagers(payload) { managerIds().forEach((id) => { sendPushToUser(id, payload).catch(() => {}); }); }
function push(userId, payload) { if (userId) sendPushToUser(userId, payload).catch(() => {}); }
function firstName(full) { return String(full || '').trim().split(/\s+/)[0] || ''; }
function spacedCode(c) { return String(c || '').replace(/(\d{3})(\d{3})/, '$1 $2'); }

function studentsOf(row, { full }) {
  return idsOf(row).map((id) => {
    const s = studentOf(id); if (!s) return { id, name: '—', className: '', imageUrl: '' };
    return full
      ? { id, name: s.FullName, imageUrl: s.ImageUrl || '', classId: s.ClassID, className: classNameOf(s.ClassID), allergies: s.Allergies || '' }
      : { id, name: firstName(s.FullName), imageUrl: '', classId: s.ClassID, className: classNameOf(s.ClassID) };
  });
}
function mapPickup(row, { full = true, withCode = false, token = false } = {}) {
  const handed = parseJson(row.Handed, {});
  const out = {
    id: row.PickupID, status: effectiveStatus(row), validFrom: row.ValidFrom, validTo: row.ValidTo, createdAt: row.CreatedAt,
    students: studentsOf(row, { full }), handed, approval: row.Approval || '', needApproval: row.NeedApproval === 'true' || row.NeedApproval === true,
    person: { id: row.PersonID, name: row.PersonName, relation: row.PersonRelation, imageUrl: row.PersonPhoto || '', idLast4: row.PersonIdLast4 || '', isSelf: row.PersonID === 'self' },
    note: row.Note || ''
  };
  if (withCode) out.code = row.Code;
  if (token) out.token = tokenOf(row);
  return out;
}

/** ‏QR ‏SVG (برایِ نمایش در پنل و صفحه‌یِ کارت) */
async function qrSvg(url) {
  return QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0b3d3a', light: '#0000' } });
}
function cardUrl(req, row) { return `${originOf(req)}/p/${tokenOf(row)}`; }

/* ---------------- محدودیتِ تلاشِ ناموفق ---------------- */
const FAILS = new Map();
function lockedOut(userId) {
  const e = FAILS.get(userId); if (!e) return 0;
  if (e.until && e.until > Date.now()) return Math.ceil((e.until - Date.now()) / 60000);
  return 0;
}
function noteFail(userId) {
  const e = FAILS.get(userId) || { n: 0, first: Date.now() };
  if (Date.now() - e.first > 10 * 60000) { e.n = 0; e.first = Date.now(); }
  e.n += 1; if (e.n >= 8) e.until = Date.now() + 10 * 60000;
  FAILS.set(userId, e);
}
function clearFails(userId) { FAILS.delete(userId); }

/* ======================================================================
 *  والد: افرادِ مجاز
 * ====================================================================== */
function mapPerson(p) { return { id: p.PersonID, fullName: p.FullName, relation: p.Relation, phone: p.Phone, imageUrl: p.ImageUrl || '', idLast4: p.IdLast4 || '' }; }

function listPeople(req, res) {
  const rows = db.filter('PickupPeople', (p) => String(p.ParentUserID) === String(req.session.userId) && p.Status === 'Active');
  res.json({ success: true, people: rows.map(mapPerson) });
}
function savePerson(req, res) {
  try {
    const b = req.body || {};
    const fullName = clampStr(b.fullName, 60), relation = clampStr(b.relation, 30), phone = clampStr(b.phone, 20).replace(/[^\d+]/g, '');
    const idLast4 = String(b.idLast4 || '').replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g, '');
    const imageUrl = safeImageRef(b.imageUrl);
    if (fullName.length < 3) return res.json({ success: false, message: 'نام و نام‌خانوادگی را کامل وارد کنید.' });
    if (!relation) return res.json({ success: false, message: 'نسبت با کودک را مشخص کنید.' });
    if (idLast4.length !== 4) return res.json({ success: false, message: 'چهار رقمِ آخرِ کدملی را وارد کنید.' });
    const existing = b.personId ? db.find('PickupPeople', (p) => p.PersonID === b.personId && String(p.ParentUserID) === String(req.session.userId)) : null;
    const row = { ParentUserID: req.session.userId, FullName: fullName, Relation: relation, Phone: phone, ImageUrl: imageUrl, IdLast4: idLast4, Status: 'Active' };
    if (existing) { db.update('PickupPeople', (p) => p.PersonID === existing.PersonID, row); logAction(req.session.userId, '', 'PICKUP_PERSON_UPDATED', existing.PersonID); return res.json({ success: true, id: existing.PersonID }); }
    if (db.filter('PickupPeople', (p) => String(p.ParentUserID) === String(req.session.userId) && p.Status === 'Active').length >= 8) return res.json({ success: false, message: 'حداکثر ۸ فردِ مجاز می‌توانید ثبت کنید.' });
    const id = newId('PP-');
    db.insert('PickupPeople', Object.assign({ PersonID: id, CreatedAt: nowIso() }, row));
    logAction(req.session.userId, '', 'PICKUP_PERSON_ADDED', id);
    res.json({ success: true, id });
  } catch (err) { res.json({ success: false, message: `خطای سیستمی: ${err.message}` }); }
}
function removePerson(req, res) {
  const id = req.body && req.body.personId;
  const p = db.find('PickupPeople', (x) => x.PersonID === id && String(x.ParentUserID) === String(req.session.userId));
  if (!p) return res.json({ success: false, message: 'فرد پیدا نشد.' });
  db.update('PickupPeople', (x) => x.PersonID === id, { Status: 'Removed' });
  // بلیت‌هایِ فعالِ این فرد هم باطل می‌شوند
  db.filter('Pickups', (r) => r.PersonID === id && r.Status === 'Active').forEach((r) => { db.update('Pickups', (x) => x.PickupID === r.PickupID, { Status: 'Cancelled' }); logEvent(r.PickupID, 'Cancelled', req, 'حذفِ فردِ مجاز'); });
  logAction(req.session.userId, '', 'PICKUP_PERSON_REMOVED', id);
  res.json({ success: true });
}

/* ======================================================================
 *  والد: بلیت
 * ====================================================================== */
function genCode() {
  for (let i = 0; i < 30; i += 1) {
    const c = String(crypto.randomInt(100000, 1000000));
    if (!db.find('Pickups', (r) => r.Code === c && r.Status === 'Active')) return c;
  }
  return String(crypto.randomInt(100000, 1000000));
}

function createPickup(req, res) {
  try {
    const b = req.body || {};
    const kids = getParentChildrenList(req.session.userId).filter((c) => c.status === 'Active');
    const ids = [...new Set((Array.isArray(b.studentIds) ? b.studentIds : []).map(String))].filter((id) => kids.some((k) => String(k.id) === id));
    if (!ids.length) return res.json({ success: false, message: 'حداقل یک فرزند را انتخاب کنید.' });
    const cfg = settings();
    const active = db.filter('Pickups', (r) => String(r.ParentUserID) === String(req.session.userId) && effectiveStatus(r) === 'Active');
    if (active.length >= cfg.maxActivePerParent) return res.json({ success: false, message: 'تعدادِ بلیت‌هایِ فعالِ شما به سقف رسیده؛ چند بلیتِ قدیمی را لغو کنید.' });
    let person;
    if (!b.personId || b.personId === 'self') {
      const u = userRow(req.session.userId) || {};
      person = { id: 'self', name: u.FullName || 'ولی', relation: 'خودِ ولی', image: effectiveParentImage(u), last4: '' };
    } else {
      const p = db.find('PickupPeople', (x) => x.PersonID === b.personId && String(x.ParentUserID) === String(req.session.userId) && x.Status === 'Active');
      if (!p) return res.json({ success: false, message: 'فردِ مجاز پیدا نشد.' });
      person = { id: p.PersonID, name: p.FullName, relation: p.Relation, image: p.ImageUrl || '', last4: p.IdLast4 || '' };
    }
    const days = Math.min(3, Math.max(1, parseInt(b.days, 10) || 1));
    const need = person.id !== 'self' && (b.needApproval === undefined ? cfg.requireApprovalForOthers : !!b.needApproval);
    const row = {
      PickupID: newId('PK-'), StudentIDs: ids.join(','), ParentUserID: req.session.userId, PersonID: person.id, PersonName: person.name, PersonRelation: person.relation,
      PersonPhoto: person.image, PersonIdLast4: person.last4, Code: genCode(), ValidFrom: nowIso(), ValidTo: endOfTehranDay(days - 1).toISOString(),
      Status: 'Active', Approval: '', NeedApproval: need ? 'true' : 'false', Handed: '{}', Note: clampStr(b.note, 160), CreatedAt: nowIso()
    };
    db.insert('Pickups', row);
    logEvent(row.PickupID, 'Created', req, `${person.name} (${person.relation})`);
    logAction(req.session.userId, '', 'PICKUP_CREATED', row.PickupID);
    res.json({ success: true, pickup: mapPickup(row, { withCode: true }) });
  } catch (err) { res.json({ success: false, message: `خطای سیستمی: ${err.message}` }); }
}

function myPickups(req, res) {
  const rows = db.filter('Pickups', (r) => String(r.ParentUserID) === String(req.session.userId)).sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt))).slice(0, 40);
  const list = rows.map((r) => mapPickup(r, { withCode: true }));
  res.json({ success: true, pickups: list, pendingApprovals: list.filter((p) => p.status === 'Active' && p.approval === 'Pending').map((p) => p.id) });
}

async function getTicket(req, res) {
  try {
    const row = db.find('Pickups', (r) => r.PickupID === (req.body && req.body.pickupId) && String(r.ParentUserID) === String(req.session.userId));
    if (!row) return res.json({ success: false, message: 'بلیت پیدا نشد.' });
    const url = cardUrl(req, row);
    res.json({ success: true, pickup: mapPickup(row, { withCode: true }), url, svg: await qrSvg(url), codeSpaced: spacedCode(row.Code), events: eventsOf(row.PickupID) });
  } catch (err) { res.json({ success: false, message: `خطای سیستمی: ${err.message}` }); }
}
function eventsOf(pickupId) {
  return db.filter('PickupEvents', (e) => e.PickupID === pickupId).sort((a, b) => String(a.At).localeCompare(String(b.At))).map((e) => ({ type: e.Type, at: e.At, role: e.Role, by: userName(e.UserID), details: e.Details }));
}

function cancelPickup(req, res) {
  const row = db.find('Pickups', (r) => r.PickupID === (req.body && req.body.pickupId) && String(r.ParentUserID) === String(req.session.userId));
  if (!row) return res.json({ success: false, message: 'بلیت پیدا نشد.' });
  if (row.Status !== 'Active') return res.json({ success: false, message: 'این بلیت دیگر فعال نیست.' });
  db.update('Pickups', (r) => r.PickupID === row.PickupID, { Status: 'Cancelled' });
  logEvent(row.PickupID, 'Cancelled', req, 'لغو توسطِ ولی');
  res.json({ success: true });
}

function respondApproval(req, res) {
  const { pickupId, approve } = req.body || {};
  const row = db.find('Pickups', (r) => r.PickupID === pickupId && String(r.ParentUserID) === String(req.session.userId));
  if (!row) return res.json({ success: false, message: 'بلیت پیدا نشد.' });
  if (effectiveStatus(row) !== 'Active') return res.json({ success: false, message: 'این بلیت دیگر فعال نیست.' });
  if (approve) {
    db.update('Pickups', (r) => r.PickupID === row.PickupID, { Approval: 'Approved' });
    logEvent(row.PickupID, 'ParentApproved', req, '');
  } else {
    db.update('Pickups', (r) => r.PickupID === row.PickupID, { Approval: 'Declined', Status: 'Cancelled' });
    logEvent(row.PickupID, 'ParentDeclined', req, '');
    notifyManagers({ title: 'ولی تحویل را رد کرد', body: `ولیِ ${studentsOf(row, { full: false }).map((s) => s.name).join('، ')} تحویل به «${row.PersonName}» را رد کرد؛ کودک را تحویل ندهید.`, tag: 'pickup-declined-' + row.PickupID, url: '/panel.html#/pickup', requireInteraction: true });
  }
  res.json({ success: true });
}

/* ======================================================================
 *  کادر: بررسیِ QR/کد، تحویل، رد
 * ====================================================================== */
function relevantTo(session, row) {
  if (ADMINS.includes(session.role)) return true;
  const cls = teacherOwnClassId(session.linkedId);
  return !!cls && idsOf(row).some((id) => String(studentClassId(id)) === String(cls));
}

function verify(req, res) {
  try {
    const b = req.body || {};
    const left = lockedOut(req.session.userId);
    if (left) return res.json({ success: true, valid: false, reason: 'locked', message: `به‌دلیلِ تلاش‌هایِ ناموفقِ پیاپی، ${left} دقیقه قفل شد.` });
    let row = null; let why = '';
    if (b.token) { ({ row, why } = rowFromToken(String(b.token))); }
    else if (b.code) {
      const code = String(b.code).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g, '');
      const cands = db.filter('Pickups', (r) => r.Code === code && effectiveStatus(r) === 'Active');
      const mine = cands.filter((r) => relevantTo(req.session, r));
      row = mine[0] || null; why = row ? '' : 'unknown';
    } else return res.json({ success: false, message: 'کد یا QR ارسال نشده است.' });

    if (!row || why) {
      noteFail(req.session.userId);
      logAction(req.session.userId, '', 'PICKUP_VERIFY_FAILED', why || 'unknown');
      if (why === 'signature' && row) { logEvent(row.PickupID, 'Suspicious', req, 'امضایِ نامعتبر'); notifyManagers({ title: '⚠️ QRِ مشکوک اسکن شد', body: 'یک QRِ تحویل با امضایِ نامعتبر اسکن شد.', tag: 'pickup-susp', url: '/panel.html#/pickup' }); }
      return res.json({ success: true, valid: false, reason: why === 'signature' ? 'forged' : 'unknown', message: why === 'signature' ? 'این QR جعلی یا دستکاری‌شده است.' : 'بلیتی با این مشخصات پیدا نشد.' });
    }
    const st = effectiveStatus(row);
    const base = { success: true, pickup: mapPickup(row, { full: relevantTo(req.session, row), withCode: ADMINS.includes(req.session.role) }), serverTime: nowIso(), settings: { requireIdCheck: settings().requireIdCheck } };
    if (st !== 'Active') {
      noteFail(req.session.userId);
      if (st === 'Completed') { logEvent(row.PickupID, 'Suspicious', req, 'اسکنِ دوباره پس از تحویل'); notifyManagers({ title: '⚠️ QRِ مصرف‌شده دوباره اسکن شد', body: `بلیتِ «${row.PersonName}» قبلاً تحویل داده شده بود.`, tag: 'pickup-reuse-' + row.PickupID, url: '/panel.html#/pickup' }); }
      return res.json(Object.assign(base, { valid: false, reason: st.toLowerCase(), message: { Completed: 'این بلیت قبلاً استفاده شده است.', Expired: 'مهلتِ این بلیت تمام شده است.', Cancelled: 'این بلیت لغو شده است.', Blocked: 'این بلیت مسدود شده است.' }[st] || 'بلیت معتبر نیست.' }));
    }
    clearFails(req.session.userId);
    if (!relevantTo(req.session, row)) { logEvent(row.PickupID, 'Scanned', req, 'کلاسِ دیگر'); }
    else logEvent(row.PickupID, 'Scanned', req, '');
    let approval = row.Approval || '';
    if ((row.NeedApproval === 'true') && approval !== 'Approved' && approval !== 'Pending') {
      db.update('Pickups', (r) => r.PickupID === row.PickupID, { Approval: 'Pending' }); approval = 'Pending';
      push(row.ParentUserID, { title: 'تحویلِ کودک: نیازمندِ تأیید شما', body: `«${row.PersonName}» برای تحویلِ ${studentsOf(row, { full: false }).map((s) => s.name).join('، ')} آمده است. تأیید می‌کنید؟`, tag: 'pickup-approve-' + row.PickupID, url: '/panel.html#/pickup', requireInteraction: true });
    }
    base.pickup.approval = approval;
    const cls = ADMINS.includes(req.session.role) ? null : teacherOwnClassId(req.session.linkedId);
    const pend = idsOf(row).filter((id) => !base.pickup.handed[id] && (!cls || String(studentClassId(id)) === String(cls)));
    res.json(Object.assign(base, { valid: true, canConfirm: pend, signatureOk: true }));
  } catch (err) { res.json({ success: false, message: `خطای سیستمی: ${err.message}` }); }
}

function confirmHandover(req, res) {
  try {
    const { pickupId, studentIds, idChecked } = req.body || {};
    const row = db.find('Pickups', (r) => r.PickupID === pickupId);
    if (!row) return res.json({ success: false, message: 'بلیت پیدا نشد.' });
    if (effectiveStatus(row) !== 'Active') return res.json({ success: false, message: 'این بلیت دیگر فعال نیست.' });
    if (row.NeedApproval === 'true' && row.Approval !== 'Approved') return res.json({ success: false, message: row.Approval === 'Declined' ? 'ولی تحویل را رد کرده است.' : 'هنوز منتظرِ تأییدِ ولی هستیم.', waiting: true });
    if (settings().requireIdCheck && row.PersonID !== 'self' && !idChecked) return res.json({ success: false, message: 'ابتدا عکس و ۴ رقمِ آخرِ کدملی را با کارتِ شناسایی تطبیق دهید.' });
    const cls = ADMINS.includes(req.session.role) ? null : teacherOwnClassId(req.session.linkedId);
    const handed = parseJson(row.Handed, {});
    const want = (Array.isArray(studentIds) && studentIds.length ? studentIds.map(String) : idsOf(row)).filter((id) => idsOf(row).includes(id) && !handed[id]);
    const allowed = want.filter((id) => !cls || String(studentClassId(id)) === String(cls));
    if (!allowed.length) return res.json({ success: false, message: 'کودکی از این بلیت در کلاسِ شما برایِ تحویل نیست.' });
    const who = userName(req.session.userId);
    const at = nowIso();
    allowed.forEach((id) => { handed[id] = { at, by: req.session.userId, byName: who }; });
    const done = idsOf(row).every((id) => handed[id]);
    db.update('Pickups', (r) => r.PickupID === row.PickupID, { Handed: JSON.stringify(handed), Status: done ? 'Completed' : 'Active' });
    logEvent(row.PickupID, 'Handover', req, allowed.map((id) => (studentOf(id) || {}).FullName).join('، '));
    const names = allowed.map((id) => firstName((studentOf(id) || {}).FullName)).join('، ');
    const hhmm = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' }).format(new Date(at));
    push(row.ParentUserID, { title: 'کودک تحویل داده شد ✅', body: `${names} ساعت ${hhmm} توسطِ ${who} به «${row.PersonName}» تحویل داده شد.`, tag: 'pickup-done-' + row.PickupID, url: '/panel.html#/pickup' });
    res.json({ success: true, completed: done, handedIds: allowed });
  } catch (err) { res.json({ success: false, message: `خطای سیستمی: ${err.message}` }); }
}

function rejectPickup(req, res) {
  const { pickupId, reason } = req.body || {};
  const row = db.find('Pickups', (r) => r.PickupID === pickupId);
  if (!row) return res.json({ success: false, message: 'بلیت پیدا نشد.' });
  if (!relevantTo(req.session, row)) return res.json({ success: false, message: 'این بلیت مربوط به کلاسِ شما نیست.' });
  db.update('Pickups', (r) => r.PickupID === row.PickupID, { Status: 'Blocked' });
  logEvent(row.PickupID, 'Suspicious', req, clampStr(reason, 200) || 'ردِ تحویل توسطِ کادر');
  push(row.ParentUserID, { title: '⚠️ تحویلِ کودک انجام نشد', body: `تحویل به «${row.PersonName}» توسطِ کادر متوقف شد. لطفاً با مدرسه تماس بگیرید.`, tag: 'pickup-blocked-' + row.PickupID, url: '/panel.html#/pickup', requireInteraction: true });
  notifyManagers({ title: '⚠️ تحویلِ مشکوک متوقف شد', body: `${userName(req.session.userId)}: «${row.PersonName}» — ${clampStr(reason, 80) || 'بدونِ توضیح'}`, tag: 'pickup-block-' + row.PickupID, url: '/panel.html#/pickup', requireInteraction: true });
  res.json({ success: true });
}

/** وضعیتِ زنده‌یِ یک بلیت (برایِ polling در صفحه‌یِ نتیجه؛ رویداد ثبت نمی‌کند) */
function peek(req, res) {
  const row = db.find('Pickups', (r) => r.PickupID === (req.body && req.body.pickupId));
  if (!row || !relevantTo(req.session, row)) return res.json({ success: false, message: 'بلیت پیدا نشد.' });
  res.json({ success: true, status: effectiveStatus(row), approval: row.Approval || '', handed: parseJson(row.Handed, {}) });
}

function board(req, res) {
  const today = tehranDay();
  let rows = db.filter('Pickups', (r) => tehranDay(new Date(r.CreatedAt)) === today || effectiveStatus(r) === 'Active');
  if (req.session.role === 'Teacher') rows = rows.filter((r) => relevantTo(req.session, r));
  rows.sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt)));
  res.json({ success: true, pickups: rows.slice(0, 80).map((r) => mapPickup(r, { full: relevantTo(req.session, r), withCode: ADMINS.includes(req.session.role) })), cfg: settings() });
}

function history(req, res) {
  const status = req.body && req.body.status;
  let rows = db.all('Pickups');
  if (status) rows = rows.filter((r) => effectiveStatus(r) === status);
  rows.sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt)));
  const total = db.all('Pickups');
  const counts = {}; total.forEach((r) => { const s = effectiveStatus(r); counts[s] = (counts[s] || 0) + 1; });
  const susp = db.filter('PickupEvents', (e) => e.Type === 'Suspicious').sort((a, b) => String(b.At).localeCompare(String(a.At))).slice(0, 15).map((e) => ({ at: e.At, details: e.Details, by: userName(e.UserID), pickupId: e.PickupID }));
  res.json({ success: true, pickups: rows.slice(0, 80).map((r) => Object.assign(mapPickup(r, { withCode: false }), { parentName: userName(r.ParentUserID) })), counts, suspicious: susp });
}
function pickupDetail(req, res) {
  const row = db.find('Pickups', (r) => r.PickupID === (req.body && req.body.pickupId));
  if (!row) return res.json({ success: false, message: 'بلیت پیدا نشد.' });
  res.json({ success: true, pickup: mapPickup(row, {}), events: eventsOf(row.PickupID), parentName: userName(row.ParentUserID) });
}
function getSettings(req, res) { res.json({ success: true, settings: settings() }); }
function saveSettings(req, res) {
  const b = req.body || {};
  const cur = settings();
  const next = { requireIdCheck: b.requireIdCheck === undefined ? cur.requireIdCheck : !!b.requireIdCheck, requireApprovalForOthers: b.requireApprovalForOthers === undefined ? cur.requireApprovalForOthers : !!b.requireApprovalForOthers, maxActivePerParent: cur.maxActivePerParent };
  setSetting(SETTINGS_KEY, JSON.stringify(next));
  logAction(req.session.userId, '', 'PICKUP_SETTINGS_SAVED', JSON.stringify(next));
  res.json({ success: true, settings: next });
}

/* ======================================================================
 *  صفحه‌یِ عمومیِ کارتِ تحویل  GET /p/:token  (همان که QR به آن اشاره می‌کند)
 *  فقط اطلاعاتِ حداقلی: نامِ کوچکِ کودک، نامِ تحویل‌گیرنده، مهلت، وضعیتِ امضا. عکس/کدملی هرگز.
 * ====================================================================== */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function publicCard(req, res) {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  const { row, why } = rowFromToken(String(req.params.token || ''));
  let state = 'invalid'; let title = 'کارتِ نامعتبر'; let msg = 'این کارت جعلی، دستکاری‌شده یا ناشناخته است. لطفاً کودک را تحویل ندهید و با مدرسه تماس بگیرید.';
  let body = '';
  if (row && !why) {
    const st = effectiveStatus(row);
    const kids = studentsOf(row, { full: false }).map((s) => s.name).join('، ');
    const fmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' });
    if (st === 'Active') {
      state = 'ok'; title = 'کارتِ تحویلِ کودک'; msg = 'این کارت توسطِ آکادمی حانا صادر شده و امضایِ دیجیتالش معتبر است.';
      const url = cardUrl(req, row); const svg = await qrSvg(url);
      body = `<div class="qr">${svg}</div><div class="code">${esc(spacedCode(row.Code))}</div>
        <dl><div><dt>کودک</dt><dd>${esc(kids)}</dd></div><div><dt>تحویل‌گیرنده</dt><dd>${esc(row.PersonName)} <small>(${esc(row.PersonRelation)})</small></dd></div><div><dt>اعتبار تا</dt><dd>${esc(fmt.format(new Date(row.ValidTo)))}</dd></div><div><dt>شناسه</dt><dd dir="ltr">${esc(signRow(row).slice(0, 8))}</dd></div></dl>
        <p class="hint">هنگامِ تحویل، این صفحه را به معلم نشان دهید و کارتِ شناسایی همراه داشته باشید.</p>`;
    } else {
      state = 'off'; title = { Completed: 'این کارت استفاده شده', Expired: 'مهلتِ کارت تمام شده', Cancelled: 'این کارت لغو شده', Blocked: 'این کارت مسدود شده' }[st] || 'کارتِ غیرفعال';
      msg = 'این کارت دیگر معتبر نیست. برای تحویلِ جدید، ولی باید کارتِ تازه صادر کند.';
    }
  }
  res.type('html').send(`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#0b3d3a"><title>${esc(title)} — آکادمی حانا</title>
<link rel="icon" href="/images/favicon-32.png"><style>
@font-face{font-family:V;src:url(/fonts/Vazirmatn-Regular.woff2) format("woff2");font-weight:400;font-display:swap}@font-face{font-family:V;src:url(/fonts/Vazirmatn-Bold.woff2) format("woff2");font-weight:700;font-display:swap}
:root{--bg:#f1f7f5;--card:#fff;--ink:#0b2b2a;--mut:#5b716f;--ok:#12805c;--bad:#c0304a;--off:#6b7a80}
@media(prefers-color-scheme:dark){:root{--bg:#0a1716;--card:#12211f;--ink:#e9f4f1;--mut:#9db5b1}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));background:radial-gradient(900px 500px at 80% -10%,#bfe8dc55,transparent),var(--bg);color:var(--ink);font:400 15px/1.9 V,Tahoma,system-ui,sans-serif}
.card{width:min(100%,400px);background:var(--card);border-radius:28px;padding:22px 20px 20px;box-shadow:0 20px 60px -20px #0b3d3a55;text-align:center}
.brand{display:flex;align-items:center;justify-content:center;gap:8px;color:var(--mut);font-size:13px}.brand img{width:26px;height:26px}
.chip{display:inline-flex;align-items:center;gap:6px;margin:12px 0 4px;padding:5px 14px;border-radius:99px;font-weight:700;font-size:13px}
.ok .chip{background:#dcf4ea;color:var(--ok)}.invalid .chip{background:#fde4e8;color:var(--bad)}.off .chip{background:#e8edef;color:var(--off)}
h1{margin:6px 0 2px;font-size:21px}p.m{margin:0 0 10px;color:var(--mut);font-size:13.5px}
.qr{width:min(260px,72vw);margin:10px auto 2px;padding:10px;border-radius:22px;background:#fff;box-shadow:inset 0 0 0 2px #dff1ea}.qr svg{display:block;width:100%;height:auto}
.code{font:700 26px/1.3 V,monospace;letter-spacing:.18em;direction:ltr;margin:6px 0 10px}
dl{margin:0;text-align:right;display:grid;gap:8px}dl>div{display:flex;justify-content:space-between;gap:10px;padding:9px 12px;border-radius:14px;background:color-mix(in srgb,var(--ink) 5%,transparent)}dt{color:var(--mut);font-size:12.5px}dd{margin:0;font-weight:700}dd small{font-weight:400;color:var(--mut)}
.hint{margin:12px 0 0;color:var(--mut);font-size:12.5px}
</style></head><body><main class="card ${state}"><div class="brand"><img src="/images/favicon-96.png" alt="">آکادمی حانا</div>
<div class="chip">${state === 'ok' ? '✓ معتبر' : state === 'off' ? '• غیرفعال' : '✕ نامعتبر'}</div><h1>${esc(title)}</h1><p class="m">${esc(msg)}</p>${body}</main></body></html>`);
}

module.exports = { peek, listPeople, savePerson, removePerson, createPickup, myPickups, getTicket, cancelPickup, respondApproval, verify, confirmHandover, rejectPickup, board, history, pickupDetail, getSettings, saveSettings, publicCard, STAFF, ADMINS, isParentOfStudent };
