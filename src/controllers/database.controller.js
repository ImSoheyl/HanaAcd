/**
 * کنترل و مدیریتِ مستقیمِ دیتابیس — فقط برای مؤسس، و فقط بعد از عبور از
 * «ولتِ» امنیتیِ جداگانه (src/middleware/dbVault.js؛ چک‌شده در
 * database.routes.js). به‌جای اجرای SQL دلخواه (خطرناک)، فقط چند عملیاتِ
 * محدود و امن را روی db/index.js اجرا می‌کند: مشاهده‌ی جدول‌ها، مرور/ویرایش/
 * افزودنِ سطر، حذفِ آبشاریِ کنترل‌شده (با پیش‌نمایشِ داده‌های وابسته)،
 * خالی‌کردنِ کاملِ یک جدول، و پشتیبان‌گیری/بازگردانیِ کامل.
 */
const fs = require('fs');
const path = require('path');
const db = require('../db');
const SCHEMA = require('../db/schema');
const { REVERSE_REFS, primaryKeyColumn, describeRow } = require('../db/relations');
const { verifyPassword } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { issueVaultToken } = require('../middleware/dbVault');
const { UPLOADS_DIR } = require('../utils/upload');

const SENSITIVE_FIELDS = ['PasswordHash', 'Salt', 'Token'];

function maskRow(row) {
  const copy = { ...row };
  SENSITIVE_FIELDS.forEach((f) => { if (copy[f] !== undefined) copy[f] = '••••••••'; });
  return copy;
}

/** POST /api/database/verifyVaultAccess  { password } — گیتِ ورودیِ صفحه‌ی دیتابیس */
async function verifyVaultAccess(req, res) {
  const { password } = req.body || {};
  if (!password) return res.json({ success: false, message: 'رمز عبور را وارد کنید.' });
  try {
    const user = db.find('Users', (u) => String(u.UserID) === String(req.session.userId));
    if (!user) return res.json({ success: false, message: 'حساب کاربری یافت نشد.' });
    const attempt = await verifyPassword(password, user);
    if (!attempt.ok) {
      logAction(req.session.userId, req.session.fullName, 'DB_VAULT_DENIED', 'رمز عبور اشتباه');
      return res.json({ success: false, message: 'رمز عبور اشتباه است.' });
    }
    if (attempt.upgradedHash) db.update('Users', (u) => u.UserID === user.UserID, { PasswordHash: attempt.upgradedHash });
    const { token, expiresAt } = issueVaultToken(req.session.userId);
    logAction(req.session.userId, req.session.fullName, 'DB_VAULT_UNLOCKED', '');
    res.json({ success: true, vaultToken: token, expiresAt });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/getStatus */
function getStatus(req, res) {
  try {
    const status = db.getStatus();
    const tables = db.listTables()
      .map((t) => ({ name: t.name, columns: t.columns, rowCount: t.rowCount, primaryKey: primaryKeyColumn(t.name) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    res.json({ success: true, status, tables });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/getTableRows  { table, limit, offset, search, sortBy, sortDir } */
function getTableRows(req, res) {
  const {
    table, limit, offset, search, sortBy, sortDir
  } = req.body || {};
  if (!table || !SCHEMA[table]) return res.json({ success: false, message: 'جدول نامعتبر است.' });
  try {
    const { total, rows } = db.getTableRows(table, { limit: limit || 50, offset: offset || 0, search: search || '' });
    let out = rows.map(maskRow);
    if (sortBy && SCHEMA[table].includes(sortBy)) {
      const dir = sortDir === 'desc' ? -1 : 1;
      out = out.slice().sort((a, b) => {
        const av = a[sortBy], bv = b[sortBy];
        if (av === bv) return 0;
        return (av > bv ? 1 : -1) * dir;
      });
    }
    res.json({ success: true, table, total, columns: SCHEMA[table], primaryKey: primaryKeyColumn(table), rows: out });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/insertRow  { table, data } — افزودنِ یک سطرِ جدید */
function insertRow(req, res) {
  const { table, data } = req.body || {};
  if (!table || !SCHEMA[table]) return res.json({ success: false, message: 'جدول نامعتبر است.' });
  const pk = primaryKeyColumn(table);
  const form = data || {};
  try {
    const row = {};
    SCHEMA[table].forEach((col) => { row[col] = Object.prototype.hasOwnProperty.call(form, col) ? form[col] : ''; });
    if (!row[pk]) row[pk] = table.slice(0, 3).toUpperCase() + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    if (db.find(table, (r) => String(r[pk]) === String(row[pk]))) {
      return res.json({ success: false, message: 'سطری با همین شناسه از قبل وجود دارد.' });
    }
    db.insert(table, row);
    logAction(req.session.userId, req.session.fullName, 'DB_ROW_INSERTED', `جدول ${table} — شناسه ${row[pk]}`);
    res.json({ success: true, message: 'سطر جدید با موفقیت افزوده شد.', row: maskRow(row) });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/updateRow  { table, rowKey, data } — ویرایشِ کاملِ یک سطر (کلیدِ اصلی تغییر نمی‌کند) */
function updateRow(req, res) {
  const { table, rowKey, data } = req.body || {};
  if (!table || !SCHEMA[table]) return res.json({ success: false, message: 'جدول نامعتبر است.' });
  if (rowKey === undefined || rowKey === null || rowKey === '') return res.json({ success: false, message: 'شناسه‌ی سطر الزامی است.' });
  const pk = primaryKeyColumn(table);
  try {
    const existing = db.find(table, (r) => String(r[pk]) === String(rowKey));
    if (!existing) return res.json({ success: false, message: 'سطری با این شناسه پیدا نشد.' });
    const patch = { ...(data || {}) };
    delete patch[pk]; // کلیدِ اصلی هیچ‌وقت از این مسیر تغییر نمی‌کند (برای حفظِ یکپارچگیِ ارجاع‌های دیگر جدول‌ها)
    db.update(table, (r) => String(r[pk]) === String(rowKey), patch);
    logAction(req.session.userId, req.session.fullName, 'DB_ROW_UPDATED', `جدول ${table} — شناسه ${rowKey}`);
    const updated = db.find(table, (r) => String(r[pk]) === String(rowKey));
    res.json({ success: true, message: 'سطر با موفقیت ذخیره شد.', row: maskRow(updated) });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/getDeleteImpact  { table, rowKey } — پیش‌نمایشِ همه‌ی داده‌های وابسته قبل از حذف */
function getDeleteImpact(req, res) {
  const { table, rowKey } = req.body || {};
  if (!table || !SCHEMA[table]) return res.json({ success: false, message: 'جدول نامعتبر است.' });
  const pk = primaryKeyColumn(table);
  try {
    const target = db.find(table, (r) => String(r[pk]) === String(rowKey));
    if (!target) return res.json({ success: false, message: 'سطری با این شناسه پیدا نشد.' });

    const refs = REVERSE_REFS[table] || [];
    const impacts = [];
    refs.forEach((ref) => {
      if (!SCHEMA[ref.table]) return;
      const matches = db.filter(ref.table, (r) => String(r[ref.column]) === String(rowKey));
      if (!matches.length) return;
      impacts.push({
        table: ref.table,
        column: ref.column,
        label: ref.label,
        count: matches.length,
        samples: matches.slice(0, 4).map((r) => describeRow(ref.table, r))
      });
    });

    res.json({
      success: true,
      target: { table, rowKey, summary: describeRow(table, target) },
      impacts,
      totalRelatedRows: impacts.reduce((s, i) => s + i.count, 0)
    });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/deleteRowCascade  { table, rowKey, cascade: [{table,column}] } */
function deleteRowCascade(req, res) {
  const { table, rowKey, cascade } = req.body || {};
  if (!table || !SCHEMA[table]) return res.json({ success: false, message: 'جدول نامعتبر است.' });
  const pk = primaryKeyColumn(table);
  if (rowKey === undefined || rowKey === null || rowKey === '') return res.json({ success: false, message: 'شناسه‌ی سطر الزامی است.' });
  try {
    const target = db.find(table, (r) => String(r[pk]) === String(rowKey));
    if (!target) return res.json({ success: false, message: 'سطری با این شناسه پیدا نشد.' });
    if (wouldRemoveLastFounder(table, [rowKey])) {
      return res.json({ success: false, message: 'نمی‌توانید آخرین حسابِ مؤسس را حذف کنید؛ حداقل یک حسابِ مؤسس باید باقی بماند.' });
    }

    const validRefs = REVERSE_REFS[table] || [];
    const selections = Array.isArray(cascade) ? cascade : [];
    const report = [];
    selections.forEach((sel) => {
      const isValid = validRefs.some((r) => r.table === sel.table && r.column === sel.column);
      if (!isValid || !SCHEMA[sel.table]) return;
      const removed = db.remove(sel.table, (r) => String(r[sel.column]) === String(rowKey));
      if (removed) report.push(`${sel.table} (${removed} سطر)`);
    });

    db.remove(table, (r) => String(r[pk]) === String(rowKey));

    const summary = `${table} — شناسه ${rowKey}${report.length ? ' + وابسته‌ها: ' + report.join('، ') : ''}`;
    logAction(req.session.userId, req.session.fullName, 'DB_ROW_DELETED', summary);
    res.json({ success: true, message: 'حذف با موفقیت انجام شد.', cascadeReport: report });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/deleteRow  { table, rowKey } — حذفِ ساده (بدون آبشاری)، برای سازگاریِ عقب‌رو */
function deleteRow(req, res) {
  const { table, rowKey } = req.body || {};
  if (!table || rowKey === undefined || rowKey === null || rowKey === '') {
    return res.json({ success: false, message: 'جدول و شناسه‌ی سطر الزامی است.' });
  }
  if (wouldRemoveLastFounder(table, [rowKey])) {
    return res.json({ success: false, message: 'نمی‌توانید آخرین حسابِ مؤسس را حذف کنید؛ حداقل یک حسابِ مؤسس باید باقی بماند.' });
  }
  try {
    const count = db.deleteRowByKey(table, rowKey);
    if (!count) return res.json({ success: false, message: 'سطری با این شناسه پیدا نشد.' });
    logAction(req.session.userId, req.session.fullName, 'DB_ROW_DELETED', `جدول ${table} — شناسه ${rowKey}`);
    res.json({ success: true, message: 'سطر با موفقیت حذف شد.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** آیا حذفِ این شناسه‌ها از جدولِ Users، آخرین حساب مؤسس را هم پاک می‌کند؟ (برای جلوگیریِ قفل‌شدنِ کامل) */
function wouldRemoveLastFounder(table, keys) {
  if (table !== 'Users') return false;
  const founders = db.filter('Users', (u) => u.Role === 'Founder');
  if (!founders.length) return false;
  const keySet = new Set(keys.map(String));
  return founders.every((f) => keySet.has(String(f.UserID)));
}

/** POST /api/database/deleteRowsBulk  { table, rowKeys?: [...], allMatching?: bool, search?: string }
 *  حذفِ گروهیِ چند سطر با هم (یا همه‌ی سطرهای منطبق با جستجو، فارغ از صفحه‌بندی).
 *  هر سطر همراهِ داده‌های وابسته‌اش (بر اساسِ REVERSE_REFS) به‌صورتِ آبشاری حذف می‌شود. */
function deleteRowsBulk(req, res) {
  const {
    table, rowKeys, allMatching, search
  } = req.body || {};
  if (!table || !SCHEMA[table]) return res.json({ success: false, message: 'جدول نامعتبر است.' });
  const pk = primaryKeyColumn(table);
  let keys;
  try {
    if (allMatching) {
      let rows = db.all(table);
      if (search) {
        const q = String(search).toLowerCase();
        rows = rows.filter((r) => JSON.stringify(r).toLowerCase().indexOf(q) !== -1);
      }
      keys = rows.map((r) => String(r[pk]));
    } else {
      keys = Array.isArray(rowKeys) ? rowKeys.map(String) : [];
    }
  } catch (err) {
    return res.json({ success: false, message: err.message });
  }
  if (!keys.length) return res.json({ success: false, message: 'هیچ سطری برای حذف انتخاب نشده است.' });
  if (wouldRemoveLastFounder(table, keys)) {
    return res.json({ success: false, message: 'نمی‌توانید آخرین حسابِ مؤسس را حذف کنید؛ حداقل یک حسابِ مؤسس باید باقی بماند.' });
  }
  try {
    const refs = REVERSE_REFS[table] || [];
    let deletedCount = 0;
    const cascadeTotals = {};
    keys.forEach((keyValue) => {
      const target = db.find(table, (r) => String(r[pk]) === keyValue);
      if (!target) return;
      refs.forEach((ref) => {
        if (!SCHEMA[ref.table]) return;
        const removed = db.remove(ref.table, (r) => String(r[ref.column]) === keyValue);
        if (removed) cascadeTotals[ref.table] = (cascadeTotals[ref.table] || 0) + removed;
      });
      db.remove(table, (r) => String(r[pk]) === keyValue);
      deletedCount += 1;
    });
    const cascadeReport = Object.keys(cascadeTotals).map((t) => `${t} (${cascadeTotals[t]} سطر)`);
    logAction(
      req.session.userId,
      req.session.fullName,
      'DB_ROWS_BULK_DELETED',
      `جدول ${table} — ${deletedCount} سطر${cascadeReport.length ? ' + وابسته‌ها: ' + cascadeReport.join('، ') : ''}`
    );
    res.json({
      success: true,
      message: `${deletedCount} سطر با موفقیت حذف شد${cascadeReport.length ? ' (همراهِ داده‌های وابسته: ' + cascadeReport.join('، ') + ')' : ''}.`,
      deletedCount,
      cascadeReport
    });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/wipeAllKeepFounder  { confirmText }
 *  پاک‌سازیِ کاملِ همه‌ی جدول‌ها به‌جز حساب(های) مؤسس در جدولِ Users
 *  (نام‌کاربری، رمزِ عبورِ هش‌شده، Salt و ... حساب مؤسس دست‌نخورده می‌ماند).
 *  همه‌ی نشست‌های فعال هم پاک می‌شود (از جمله نشستِ جاری) — کاربر پس از این عملیات باید دوباره وارد شود. */
const FULL_WIPE_PHRASE = 'پاکسازی کامل داده‌ها';
async function wipeAllKeepFounder(req, res) {
  const { confirmText } = req.body || {};
  if (confirmText !== FULL_WIPE_PHRASE) {
    return res.json({ success: false, message: `برای تاییدِ نهایی، عبارتِ «${FULL_WIPE_PHRASE}» را دقیقاً و بدون تغییر تایپ کنید.` });
  }
  try {
    const founders = db.filter('Users', (u) => u.Role === 'Founder');
    if (!founders.length) {
      return res.json({ success: false, message: 'هیچ حساب مؤسسی در سامانه پیدا نشد؛ برای جلوگیری از قفل‌شدنِ کامل، عملیات لغو شد.' });
    }
    const before = db.getStatus().totalRows;
    await db.importBackup({ Users: founders });
    const sweep = (req.body && req.body.sweepFiles) ? sweepOrphanUploads() : null; // اختیاری؛ پیش‌فرض خاموش = رفتارِ قبلی
    logAction(
      req.session.userId,
      req.session.fullName,
      'DB_FULL_WIPE',
      `پاکسازیِ کاملِ داده‌ها — ${before} سطر حذف شد، فقط ${founders.length} حساب مؤسس باقی ماند`
    );
    res.json({
      success: true,
      message: `همه‌ی داده‌ها پاک شد؛ فقط ${founders.length} حساب مؤسس (نام‌کاربری و رمز عبور) دست‌نخورده باقی ماند. نشست‌ها هم پاک شد و باید دوباره وارد شوید.`,
      keptFounders: founders.length,
      sweep
    });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/* ============================================================
 *  پاک‌سازیِ چندحالته
 *    ۱) all           → «پاکسازی کامل» (رفتارِ قبلی — wipeAllKeepFounder، دست‌نخورده)
 *    ۲) keepImportant → همه‌چیز پاک می‌شود جز: حسابِ مؤسس + «تنظیمات» (توکن‌هایِ پرداخت، بله/ایتا/پیامک،
 *                       کلیدهایِ اعلان، رسانه و محتوایِ صفحه‌ی اول، مهر، …)
 *    ۳) custom        → فهرستِ جدول‌ها/گروه‌هایِ تنظیمات نشان داده می‌شود و فقط مواردِ انتخاب‌شده پاک می‌شود
 *  پیش از هر پاک‌سازی یک نسخه‌ی ایمنی در DATA_DIR/backups ذخیره می‌شود.
 * ============================================================ */
const KEEP_PHRASE = 'پاکسازی با حفظ تنظیمات';
const CUSTOM_PHRASE = 'پاکسازی انتخابی';

/** گروه‌بندیِ کلیدهایِ جدولِ Settings — اولین گروهِ منطبق برنده است؛ «other» همه‌ی بقیه را می‌گیرد */
const SETTINGS_GROUPS = [
  { id: 'payment', label: 'درگاه و حسابِ پرداخت', desc: 'توکنِ پی‌پینگ، مرچنتِ زرین‌پال، شماره‌کارت و نامِ بانک', sensitive: true, match: (k) => k.indexOf('PAYMENT_') === 0 },
  { id: 'notify', label: 'پیام‌رسان‌ها و پیامک', desc: 'توکنِ رباتِ بله، ایتا، کلیدِ پیامک و ماتریسِ رویدادها', sensitive: true, match: (k) => k === 'NOTIFY_CONFIG_JSON' },
  { id: 'push', label: 'کلیدهایِ اعلانِ مرورگر (Push)', desc: 'کلیدِ VAPID — با پاک‌شدن، کلیدِ تازه ساخته می‌شود و اشتراک‌هایِ فعلیِ کاربران از کار می‌افتد', sensitive: true, match: (k) => k.indexOf('PUSH_VAPID_') === 0 },
  { id: 'sitemedia', label: 'رسانه و محتوایِ صفحه‌ی اول', desc: 'عکس‌هایِ اسلایدِ هیرو، لوگو و برند، عکس‌هایِ فضا، آمار و متن‌هایِ صفحه‌ی اول', match: (k) => k === 'SITE_HERO_IMAGE_URL' || k === 'SITE_HERO_IMAGES_JSON' || k === 'SITE_CONTENT_JSON' },
  { id: 'stamp', label: 'مهرِ رسمیِ مؤسسه', desc: 'تصویرِ مهر که روی قراردادها درج می‌شود', match: (k) => k === 'INSTITUTION_STAMP_URL' },
  { id: 'general', label: 'تنظیماتِ عمومی', desc: 'آدرسِ عمومیِ سامانه و روشن/خاموش‌بودنِ گزارش‌هایِ معلم', match: (k) => k.indexOf('FEATURE_') === 0 || k === 'SYSTEM_PORTAL_URL' },
  { id: 'other', label: 'سایر تنظیمات', desc: 'سیاست‌هایِ پیام‌رسانی و کلیدهایِ دیگر', match: () => true }
];
function settingsGroupOf(key) { return SETTINGS_GROUPS.find((g) => g.match(String(key || ''))).id; }

const UPLOAD_REF_RE = /\/uploads\/([A-Za-z0-9_-]+)\/([\w.-]+)/g;
/** فایل‌هایِ داخلِ UPLOADS_DIR: [{ rel:'album/x.webp', abs, size }] */
function listUploadFiles() {
  const out = [];
  let subs = [];
  try { subs = fs.readdirSync(UPLOADS_DIR, { withFileTypes: true }); } catch (e) { return out; }
  subs.forEach((d) => {
    if (!d.isDirectory()) return;
    let files = [];
    try { files = fs.readdirSync(path.join(UPLOADS_DIR, d.name), { withFileTypes: true }); } catch (e) { return; }
    files.forEach((f) => {
      if (!f.isFile()) return;
      const abs = path.join(UPLOADS_DIR, d.name, f.name);
      let size = 0; try { size = fs.statSync(abs).size; } catch (e) { /* */ }
      out.push({ rel: `${d.name}/${f.name}`, abs, size });
    });
  });
  return out;
}
/** فایل‌هایِ آپلودیِ بی‌صاحب (هیچ ردیفی در هیچ جدولی به آن‌ها اشاره نمی‌کند) را پاک می‌کند */
function sweepOrphanUploads() {
  const files = listUploadFiles();
  if (!files.length) return { removed: 0, bytes: 0 };
  const json = JSON.stringify(db.exportBackup());
  const used = new Set();
  let m; UPLOAD_REF_RE.lastIndex = 0;
  while ((m = UPLOAD_REF_RE.exec(json)) !== null) used.add(`${m[1]}/${m[2]}`);
  let removed = 0, bytes = 0;
  files.forEach((f) => {
    if (used.has(f.rel)) return;
    try { fs.unlinkSync(f.abs); removed += 1; bytes += f.size; } catch (e) { /* بی‌سروصدا */ }
  });
  return { removed, bytes };
}
function safetyBackup(label) {
  const dir = path.join(process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data'), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `pre-${label}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify(db.exportBackup()), 'utf8');
  return path.basename(file);
}
function fmtBytes(n) { return n >= 1048576 ? `${(n / 1048576).toFixed(1)} مگابایت` : `${Math.max(1, Math.round(n / 1024))} کیلوبایت`; }

/** POST /api/database/getWipePlan — فهرستِ جدول‌ها/گروه‌هایِ تنظیمات برایِ حالتِ «انتخابی» + آمارِ فایل‌ها */
function getWipePlan(req, res) {
  try {
    const rowCounts = Object.fromEntries(db.listTables().map((t) => [t.name, t.rowCount]));
    const tables = Object.keys(SCHEMA).filter((t) => t !== 'Settings').map((name) => {
      let rowCount = rowCounts[name] || 0;
      if (name === 'Users') rowCount = db.filter('Users', (u) => u.Role !== 'Founder').length; // مؤسس همیشه می‌ماند
      const deps = Array.from(new Set((REVERSE_REFS[name] || []).map((r) => r.table))).filter((t) => SCHEMA[t] && t !== name && t !== 'Settings');
      return { name, rowCount, dependents: deps };
    });
    const counts = {};
    db.all('Settings').forEach((r) => { const g = settingsGroupOf(r.Key); counts[g] = (counts[g] || 0) + 1; });
    const settingsGroups = SETTINGS_GROUPS.map((g) => ({ id: g.id, label: g.label, desc: g.desc, sensitive: !!g.sensitive, keyCount: counts[g.id] || 0 }));
    const files = listUploadFiles();
    res.json({
      success: true, tables, settingsGroups,
      founders: db.filter('Users', (u) => u.Role === 'Founder').length,
      uploads: { count: files.length, bytes: files.reduce((s, f) => s + f.size, 0) },
      phrases: { keepImportant: KEEP_PHRASE, custom: CUSTOM_PHRASE }
    });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/wipeData
 *  { mode: 'keepImportant' | 'custom', confirmText, sweepFiles?,
 *    keep?: { news, classes },                       // فقط keepImportant
 *    tables?: [نامِ جدول], settingsGroups?: [id] }   // فقط custom */
async function wipeData(req, res) {
  const { mode, confirmText, sweepFiles } = req.body || {};
  try {
    const founders = db.filter('Users', (u) => u.Role === 'Founder');
    if (!founders.length) return res.json({ success: false, message: 'هیچ حساب مؤسسی در سامانه پیدا نشد؛ برای جلوگیری از قفل‌شدنِ کامل، عملیات لغو شد.' });
    const founderIds = new Set(founders.map((u) => String(u.UserID)));
    const before = db.getStatus().totalRows;
    let summary = '', logDetail = '';

    if (mode === 'keepImportant') {
      if (confirmText !== KEEP_PHRASE) return res.json({ success: false, message: `برای تاییدِ نهایی، عبارتِ «${KEEP_PHRASE}» را دقیقاً و بدون تغییر تایپ کنید.` });
      const keep = (req.body && req.body.keep) || {};
      const data = {
        Users: founders,
        Settings: db.all('Settings').map((r) => ({ ...r })),
        Signatures: db.filter('Signatures', (r) => founderIds.has(String(r.UserID)))
      };
      if (keep.news) data.News = db.all('News').map((r) => ({ ...r }));
      if (keep.classes) data.Classes = db.all('Classes').map((r) => ({ ...r, TeacherID: '' })); // معلم‌ها حذف می‌شوند
      const backupFile = safetyBackup('wipe-keep');
      await db.importBackup(data); // خودش هم یک نسخه‌ی ایمنی می‌گیرد؛ نشست‌ها پاک می‌شود
      const kept = [`${founders.length} حساب مؤسس`, `${data.Settings.length} تنظیم (توکن‌ها و رسانه‌ی صفحه‌ی اول)`];
      if (keep.news) kept.push('اخبار'); if (keep.classes) kept.push('کلاس‌ها');
      summary = `همه‌ی داده‌ها پاک شد؛ باقی ماند: ${kept.join('، ')}.`;
      logDetail = `پاکسازی با حفظ تنظیمات — ${before} سطر بررسی شد؛ باقی: ${kept.join('، ')}؛ نسخه‌ی ایمنی: ${backupFile}`;
    } else if (mode === 'custom') {
      if (confirmText !== CUSTOM_PHRASE) return res.json({ success: false, message: `برای تاییدِ نهایی، عبارتِ «${CUSTOM_PHRASE}» را دقیقاً و بدون تغییر تایپ کنید.` });
      const tables = Array.isArray(req.body.tables) ? Array.from(new Set(req.body.tables.map(String))) : [];
      const groups = Array.isArray(req.body.settingsGroups) ? Array.from(new Set(req.body.settingsGroups.map(String))) : [];
      if (!tables.length && !groups.length) return res.json({ success: false, message: 'هیچ موردی برای پاک‌کردن انتخاب نشده است.' });
      const badT = tables.find((t) => !SCHEMA[t] || t === 'Settings');
      if (badT) return res.json({ success: false, message: `جدولِ «${badT}» نامعتبر است.` });
      const badG = groups.find((g) => !SETTINGS_GROUPS.some((x) => x.id === g));
      if (badG) return res.json({ success: false, message: `گروهِ تنظیماتِ «${badG}» نامعتبر است.` });

      const backupFile = safetyBackup('wipe-custom');
      const done = [];
      tables.forEach((t) => {
        if (t === 'Users') {
          const n = db.remove('Users', (u) => u.Role !== 'Founder');
          db.remove('Sessions', (s) => !founderIds.has(String(s.UserID)));
          done.push(`کاربران (${n} حساب غیرمؤسس)`);
        } else {
          const n = db.truncateTableAdmin(t);
          done.push(`${t} (${n})`);
        }
      });
      groups.forEach((gid) => {
        const n = db.remove('Settings', (r) => settingsGroupOf(r.Key) === gid);
        done.push(`تنظیمات/${gid} (${n} کلید)`);
      });
      summary = `پاک شد: ${done.join('، ')}.`;
      logDetail = `پاکسازیِ انتخابی — ${done.join('، ')}؛ نسخه‌ی ایمنی: ${backupFile}`;
    } else {
      return res.json({ success: false, message: 'حالتِ پاک‌سازی نامعتبر است.' });
    }

    let sweep = null;
    if (sweepFiles) {
      sweep = sweepOrphanUploads();
      if (sweep.removed) summary += ` ${sweep.removed} فایلِ آپلودیِ بی‌صاحب (${fmtBytes(sweep.bytes)}) هم حذف شد.`;
      logDetail += `؛ فایل‌هایِ بی‌صاحب: ${sweep.removed}`;
    }
    logAction(req.session.userId, req.session.fullName, mode === 'custom' ? 'DB_WIPE_CUSTOM' : 'DB_WIPE_KEEP_SETTINGS', logDetail);
    // پاک‌شدنِ نشست‌ها (حالتِ keepImportant یا انتخابِ Users/Sessions) یعنی کاربرِ فعلی باید دوباره وارد شود
    const loggedOut = mode === 'keepImportant' || (mode === 'custom' && (req.body.tables || []).some((t) => t === 'Sessions'));
    res.json({ success: true, message: summary, sweep, loggedOut });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/truncateTable  { table, confirmTable } */
function truncateTable(req, res) {
  const { table, confirmTable } = req.body || {};
  if (!table) return res.json({ success: false, message: 'نام جدول الزامی است.' });
  if (confirmTable !== table) {
    return res.json({ success: false, message: 'برای اطمینان از حذفِ کامل، باید نامِ دقیقِ جدول را تایپ کنید.' });
  }
  try {
    const removed = db.truncateTableAdmin(table);
    logAction(req.session.userId, req.session.fullName, 'DB_TABLE_TRUNCATED', `جدول ${table} — ${removed} سطر حذف شد`);
    res.json({ success: true, message: `جدول «${table}» خالی شد (${removed} سطر حذف شد).` });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/exportBackup */
function exportBackup(req, res) {
  try {
    const data = db.exportBackup();
    logAction(req.session.userId, req.session.fullName, 'DB_BACKUP_EXPORTED', 'دریافت فایل پشتیبان کامل');
    res.json({ success: true, exportedAt: new Date().toISOString(), data });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/importBackup  { data, confirmText } */
async function importBackup(req, res) {
  const { data, confirmText } = req.body || {};
  if (confirmText !== 'بازنویسی دیتابیس') {
    return res.json({ success: false, message: 'برای تایید، عبارتِ «بازنویسی دیتابیس» را دقیقاً تایپ کنید.' });
  }
  if (!data || typeof data !== 'object') return res.json({ success: false, message: 'فایلِ پشتیبان معتبر نیست.' });
  try {
    await db.importBackup(data);
    logAction(req.session.userId, req.session.fullName, 'DB_BACKUP_IMPORTED', 'بازگردانیِ کاملِ دیتابیس از فایلِ پشتیبان');
    res.json({ success: true, message: 'دیتابیس با موفقیت از فایلِ پشتیبان بازگردانی شد.' });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}


/** POST /api/database/getStorageStats — آمارِ فضای هر جدول برای نمایشِ نمودار/جدول در پنل */
async function getStorageStats(req, res) {
  try {
    const stats = await db.getStorageStats();
    res.json({ success: true, ...stats });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

/** POST /api/database/optimizeTable  { table? } — بدونِ table یعنی «بهینه‌سازیِ همه» */
async function optimizeTable(req, res) {
  const { table } = req.body || {};
  if (table && !SCHEMA[table] && table !== 'UploadBlobs') return res.json({ success: false, message: 'جدول نامعتبر است.' });
  try {
    const r = await db.optimizeTable(table);
    logAction(req.session.userId, '', 'DB_OPTIMIZE', table || 'ALL_TABLES');
    res.json({ success: true, ...r });
  } catch (err) {
    res.json({ success: false, message: err.message });
  }
}

module.exports = {
  getStorageStats, optimizeTable,
  verifyVaultAccess, getStatus, getTableRows, insertRow, updateRow,
  getDeleteImpact, deleteRowCascade, deleteRow, deleteRowsBulk, wipeAllKeepFounder, getWipePlan, wipeData,
  truncateTable, exportBackup, importBackup
};
