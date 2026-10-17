/**
 * پورتِ Founder.gs — ثبت/مدیریتِ حساب‌های مدیر + لاگ‌های سیستم.
 * فقط Founder به این توابع دسترسی دارد (چک‌شده در founder.routes.js).
 */
const db = require('../db');
const { newId, generateSalt, hashPassword } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { isValidNationalId, generateDefaultPassword, normalizeNationalId } = require('../utils/validation');
const { CATEGORY_MAP, ACTION_LABELS, SEVERITY_MAP, CATEGORY_LABELS, ROLE_LABELS, humanizeDetails, actionLabelFor, categoryFor } = require('../utils/logMeta');

const FOUNDER_LOGS_MAX_ROWS = 400; // فقط N رکورد آخر برای سرعت خوانده می‌شود

/** POST /api/founder/getManagersList */
function getManagersList(req, res) {
  try {
    const out = db.filter('Users', (u) => u.Role === 'Manager').map((u) => ({
      id: u.UserID, username: u.Username, fullName: u.FullName, status: u.Status,
      createdAt: u.CreatedAt ? new Date(u.CreatedAt).toLocaleDateString('en-CA') : ''
    }));
    res.json({ success: true, managers: out });
  } catch (err) {
    res.json({ success: false, message: err.message, managers: [] });
  }
}

/** POST /api/founder/addManager  { fullName, nationalId } */
async function addManager(req, res) {
  const form = req.body || {};
  form.nationalId = normalizeNationalId(form.nationalId);
  if (!form.fullName || !form.nationalId) return res.json({ success: false, message: 'نام و کد ملی مدیر الزامی است.' });
  if (!isValidNationalId(form.nationalId)) return res.json({ success: false, message: 'کد ملی وارد شده معتبر نیست.' });

  const username = String(form.nationalId).trim();
  if (db.find('Users', (u) => String(u.Username).toLowerCase() === username.toLowerCase())) {
    return res.json({ success: false, message: 'حسابی با این کد ملی قبلاً ثبت شده است.' });
  }

  const rawPassword = generateDefaultPassword(username);
  const salt = generateSalt();
  const managerUserId = newId('U-');
  db.insert('Users', {
    UserID: managerUserId, Username: username, PasswordHash: await hashPassword(rawPassword), Salt: salt,
    Role: 'Manager', FullName: form.fullName.trim(), LinkedID: '', Status: 'Active',
    CreatedAt: new Date().toISOString(), LastLogin: '', ProfileImageUrl: '',
    MustChangePassword: true
  });
  if (form.profile && typeof form.profile === 'object') require('./people.controller').upsertStaffProfile('Manager', managerUserId, form.profile);
  logAction(req.session.userId, '', 'MANAGER_ADDED', form.fullName);
  res.json({ success: true, managerId: managerUserId, message: 'حساب مدیر با موفقیت ایجاد شد.', credentials: { username, password: rawPassword, forWhom: form.fullName } });
}

/** POST /api/founder/resetManagerPassword  { userId } */
async function resetManagerPassword(req, res) {
  const body = req.body || {};
  const userId = body.userId || body.managerId; // پنلِ قدیمی managerId می‌فرستاد → «مدیر یافت نشد»
  const manager = db.find('Users', (u) => u.UserID === userId && u.Role === 'Manager');
  if (!manager) return res.json({ success: false, message: 'مدیر مورد نظر یافت نشد.' });

  const newSalt = generateSalt();
  const tempPassword = generateDefaultPassword(manager.Username);
  const newHash = await hashPassword(tempPassword);
  db.update('Users', (u) => u.UserID === userId, { PasswordHash: newHash, Salt: newSalt, MustChangePassword: true, FailedLoginCount: 0, LockedUntil: '' });
  db.remove('Sessions', (s) => s.UserID === userId);
  logAction(req.session.userId, '', 'PASSWORD_RESET', manager.FullName);
  res.json({ success: true, message: `رمز عبور «${manager.FullName}» بازنشانی شد؛ رمز اولیه (کد ملی) را به او بدهید؛ در اولین ورود باید آن را تغییر دهد.`,
    credentials: { username: manager.Username, password: tempPassword, forWhom: manager.FullName } });
}

/** POST /api/founder/updateManager  { userId, fullName } */
function updateManager(req, res) {
  const { fullName } = req.body || {};
  const userId = (req.body || {}).userId || (req.body || {}).managerId;
  if (typeof fullName !== 'string' || !fullName.trim()) return res.json({ success: false, message: 'نام مدیر الزامی است.' });

  const manager = db.find('Users', (u) => u.UserID === userId && u.Role === 'Manager');
  if (!manager) return res.json({ success: false, message: 'مدیر مورد نظر یافت نشد.' });

  db.update('Users', (u) => u.UserID === userId, { FullName: fullName.trim() });
  logAction(req.session.userId, '', 'MANAGER_UPDATED', fullName);
  res.json({ success: true, message: 'اطلاعات مدیر به‌روزرسانی شد.' });
}

/** POST /api/founder/toggleManagerStatus  { userId } */
function toggleManagerStatus(req, res) {
  const userId = (req.body || {}).userId || (req.body || {}).managerId;
  const manager = db.find('Users', (u) => u.UserID === userId && u.Role === 'Manager');
  if (!manager) return res.json({ success: false, message: 'مدیر مورد نظر یافت نشد.' });

  const newStatus = manager.Status === 'Active' ? 'Inactive' : 'Active';
  db.update('Users', (u) => u.UserID === userId, { Status: newStatus });
  logAction(req.session.userId, '', 'MANAGER_STATUS_TOGGLED', `${manager.FullName} -> ${newStatus}`);
  res.json({
    success: true, status: newStatus,
    message: newStatus === 'Active' ? 'حساب مدیر فعال شد.' : 'حساب مدیر غیرفعال شد و دیگر نمی‌تواند وارد شود.'
  });
}

/**
 * POST /api/founder/getFounderLogs  { category, search, limit, offset }
 * تمامِ اکشن‌های حساس (ورود، ثبت/ویرایش/حذف در همه‌ی بخش‌ها) از قبل توسطِ
 * logAction (src/utils/log.js) در جدولِ Logs ثبت می‌شوند؛ این تابع فقط
 * همان رکوردها را برای نمایش در پنلِ مؤسس دسته‌بندی و صفحه‌بندی می‌کند.
 */
function getFounderLogs(req, res) {
  const opts = req.body || {};
  try {
    const userById = Object.fromEntries(db.all('Users').map((u) => [u.UserID, { fullName: u.FullName, role: u.Role }]));
    const rows = db.all('Logs')
      .slice(-FOUNDER_LOGS_MAX_ROWS)
      .reverse()
      .map((r) => {
        const info = userById[r.UserID];
        const ts = r.Timestamp ? new Date(r.Timestamp) : null;
        return {
          id: r.LogID,
          action: r.Action,
          actionLabel: actionLabelFor(r.Action),
          category: categoryFor(r.Action),
          severity: SEVERITY_MAP[r.Action] || (/DELETED|REJECTED|LOCKED|DENIED/.test(String(r.Action)) ? 'danger' : 'info'),
          actorName: (info && info.fullName) || r.Username || 'سیستم',
          actorRole: (info && info.role) || '',
          actorRoleLabel: ROLE_LABELS[(info && info.role) || ''] || '',
          details: humanizeDetails(r.Action, r.Details),
          at: r.Timestamp || '',
          date: ts ? ts.toLocaleDateString('en-CA') : '',
          time: ts ? ts.toLocaleTimeString('en-GB') : ''
        };
      });

    const category = opts.category || 'all';
    const search = String(opts.search || '').trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (category !== 'all' && row.category !== category) return false;
      if (search) {
        const hay = `${row.actionLabel} ${row.actorName} ${row.details}`.toLowerCase();
        if (hay.indexOf(search) === -1) return false;
      }
      return true;
    });

    const counts = { all: rows.length };
    rows.forEach((row) => { counts[row.category] = (counts[row.category] || 0) + 1; });

    const limit = Math.min(Math.max(Number(opts.limit) || 40, 10), FOUNDER_LOGS_MAX_ROWS);
    const offset = Math.max(Number(opts.offset) || 0, 0);
    const page = filtered.slice(offset, offset + limit);

    res.json({ success: true, logs: page, total: filtered.length, hasMore: offset + limit < filtered.length, counts, categoryLabels: CATEGORY_LABELS });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, logs: [] });
  }
}

/* ================= ابزارهای عیب‌یابی (پورتِ Debug.gs + Maintenance.gs) — فقط مؤسس، فقط‌خواندنی ================= */

/** POST /api/founder/diagnoseParentAccount  { username } — بررسیِ اتصالِ حسابِ ولی به پرونده‌ی دانش‌آموز */
function diagnoseParentAccount(req, res) {
  const { username } = req.body || {};
  const lines = [];
  const log = (m) => lines.push(m);
  if (!username) return res.json({ success: false, message: 'نام‌کاربری (کد ملیِ ولی) را وارد کنید.' });
  log(`================ عیب‌یابی حساب ولی: ${username} ================`);
  ['Users', 'Students', 'Classes', 'Teachers', 'Attendance', 'Announcements', 'DirectMessages'].forEach((t) => log(`✅ جدول «${t}» موجود است (${db.all(t).length} ردیف)`));
  const user = db.find('Users', (u) => String(u.Username).toLowerCase() === String(username).trim().toLowerCase());
  if (!user) { log('❌ کاربری با این نام‌کاربری پیدا نشد.'); return res.json({ success: true, lines }); }
  log(`✅ کاربر پیدا شد: ${user.FullName} — نقش: ${user.Role} — وضعیت: ${user.Status}`);
  if (user.Role !== 'Parent') log('⚠️ نقشِ این حساب «ولی» نیست.');
  const kids = db.filter('Students', (s) => String(s.ParentUserID) === String(user.UserID));
  if (!kids.length) log('❌ هیچ دانش‌آموزی با شناسه‌ی ولیِ این کاربر پیدا نشد — پنلِ ولی خالی نمایش داده می‌شود.');
  kids.forEach((k) => {
    const cls = db.find('Classes', (c) => c.ClassID === k.ClassID);
    log(`👶 ${k.FullName} — وضعیت: ${k.Status} — کلاس: ${cls ? cls.ClassName : '❌ کلاسِ نامعتبر'}`);
  });
  if (user.LinkedID && !db.find('Students', (s) => String(s.StudentID) === String(user.LinkedID))) log(`⚠️ شناسه‌ی پیوند (${user.LinkedID}) به دانش‌آموزِ موجود اشاره نمی‌کند.`);
  res.json({ success: true, lines });
}

/** POST /api/founder/findBrokenParentLinks — همه‌ی دانش‌آموزان/ولی‌هایی که اتصالشان خراب است */
function findBrokenParentLinks(req, res) {
  const problems = [];
  db.all('Students').forEach((s) => {
    const p = db.find('Users', (u) => u.UserID === s.ParentUserID);
    if (!p) problems.push({ kind: 'student-no-parent', studentId: s.StudentID, name: s.FullName, message: 'حسابِ ولیِ این دانش‌آموز وجود ندارد.' });
    else if (p.Role !== 'Parent') problems.push({ kind: 'student-parent-role', studentId: s.StudentID, name: s.FullName, message: `کاربرِ متصل نقشِ «${p.Role}» دارد.` });
    if (!db.find('Classes', (c) => c.ClassID === s.ClassID)) problems.push({ kind: 'student-no-class', studentId: s.StudentID, name: s.FullName, message: 'کلاسِ این دانش‌آموز وجود ندارد.' });
  });
  db.filter('Users', (u) => u.Role === 'Parent').forEach((u) => {
    if (!db.find('Students', (s) => String(s.ParentUserID) === String(u.UserID))) problems.push({ kind: 'parent-no-student', userId: u.UserID, name: u.FullName, message: 'این حسابِ ولی به هیچ دانش‌آموزی متصل نیست.' });
  });
  res.json({ success: true, count: problems.length, problems });
}

/** POST /api/founder/runMaintenance — پاک‌سازیِ نشست‌های منقضی و لاگ‌های قدیمی (اجرای دستیِ همان کارِ شبانه) */
function runMaintenance(req, res) {
  const report = require('../utils/maintenance').runDailyMaintenance();
  logAction(req.session.userId, '', 'MAINTENANCE_RUN', '');
  res.json({ success: true, report });
}

module.exports = { getManagersList, addManager, resetManagerPassword, updateManager, toggleManagerStatus, getFounderLogs, diagnoseParentAccount, findBrokenParentLinks, runMaintenance };
