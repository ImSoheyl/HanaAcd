/**
 * ==================================================
 *  لایه‌ی دیتابیس — حالتِ دوگانه: فایل JSON  یا  MariaDB/MySQL واقعی
 * ==================================================
 *
 * چرا این‌طور طراحی شده؟
 * تمام کنترلرهای پروژه (بیش از ۳۰ فایل، صدها فراخوانی) با همین ۶ تابع کار
 * می‌کنند: all / find / filter / insert / update / remove — و همه‌جا هم
 * به‌صورت SYNCHRONOUS صدا زده می‌شوند (بدون await). برای این‌که اتصال به
 * MariaDB واقعی را بدون دست‌زدن به هیچ‌کدام از آن کنترلرها اضافه کنیم،
 * این‌جا یک «آینه‌ی حافظه‌ای» (in-memory mirror) نگه می‌داریم:
 *
 *   - خواندن‌ها (all/find/filter) همیشه از حافظه و همزمان (sync) هستند
 *     → هیچ تأخیری در پاسخ‌دهی API ایجاد نمی‌شود.
 *   - نوشتن‌ها (insert/update/remove) اول حافظه را فوراً به‌روز می‌کنند
 *     (نتیجه هم‌زمان صحیح برمی‌گردد) و در پس‌زمینه persist می‌شوند:
 *       • روی MariaDB: صف‌شده و ترتیبی (queueMysqlWrite).
 *       • روی فایلِ JSON: «debounced» — چند نوشتنِ پشتِ‌سرهم (مثلاً چند
 *         ثبتِ حضور و غیاب در یک درخواستِ گروهی) در یک بازه‌ی کوتاه
 *         (۲۵۰ میلی‌ثانیه) با هم در یک نوشتنِ دیسکی ادغام می‌شوند، نه
 *         این‌که هرکدام جداگانه کلِ فایل را دوباره بنویسند. نوشتن هم به
 *         روشِ atomic انجام می‌شود (اول در یک فایلِ tmp، بعد rename) تا
 *         اگر پردازه دقیقاً وسطِ نوشتن kill شود، db.json هرگز نیمه‌نوشته/
 *         خراب نماند (rename در سیستم‌فایلِ POSIX اتمیک است).
 *
 * محدودیتِ ذاتیِ این طراحی (که در پنلِ دیتابیس هم گزارش می‌شود): بینِ لحظه‌ی
 * برگرداندنِ پاسخِ موفق به کاربر و لحظه‌ی واقعاً روی دیسک/MariaDB نشستنِ آن
 * نوشتن، یک بازه‌ی کوتاه فاصله هست. یک خاموشیِ *آرام* (SIGTERM/SIGINT —
 * چیزی که تقریباً هر PaaS پیش از توقفِ کانتینر می‌فرستد) این فاصله را با
 * flushSync() می‌بندد؛ فقط یک کرشِ خام و ناگهانی (قطعِ برق، kill -9) در
 * همان بازه‌ی چندصدمیلی‌ثانیه‌ای می‌تواند آخرین نوشتن را از دست بدهد.
 *
 * ذخیره‌سازیِ هر جدول در MariaDB به‌صورت «سند-به‌ازای-هر-سطر» است
 * (ستون RowKey + یک ستون JSON به‌نام Data) نه کاملاً رابطه‌ای؛ این انتخاب
 * عمدی است: چون داده‌ی این پروژه اصلش از Google Sheets آمده و ستون‌ها/
 * انواعِ داده در طول زمان تغییر کرده‌اند، ذخیره‌ی سند-محور یعنی هیچ‌وقت با
 * خطای «ستون وجود ندارد» روبه‌رو نمی‌شوید و مهاجرت/افزودنِ فیلدِ جدید به
 * هیچ Migration ای نیاز ندارد. مدیریت/مرور/حذفِ داده هم از همین پنل انجام
 * می‌شود، نه با اجرای مستقیمِ SQL دلخواه (برای امنیتِ بیشتر).
 */
const fs = require('fs');
const path = require('path');
const SCHEMA = require('./schema');
const JALALI_COLUMNS = require('./jalaliColumns');
const { jstr } = require('../utils/jalali');

const DRIVER = (process.env.DB_DRIVER || 'json').toLowerCase(); // 'json' | 'mysql'

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');
const TMP_FILE = `${DATA_FILE}.tmp`;
const FLUSH_DEBOUNCE_MS = 250;

let mirror = null;        // { TableName: [row, row, ...] }  — حافظه‌ی زنده، همیشه sync خوانده می‌شود
let mysqlPool = null;
let mysqlReady = false;
let mysqlLastError = null;
let mysqlPendingWrites = 0; // تعدادِ نوشتنِ صف‌شده روی MariaDB که هنوز واقعاً روی دیسکِ آن سرور ننشسته
let writeQueue = Promise.resolve(); // زنجیره‌ی نوشتن‌های async روی MariaDB (ترتیبی و بدون تداخل)
let bootPromise = null;

// --- وضعیتِ نوشتنِ فایلِ JSON (debounced + atomic) ---
let jsonDirty = false;      // چیزی در حافظه تغییر کرده که هنوز روی دیسک نیست؟
let jsonFlushTimer = null;  // تایمرِ فعلیِ debounce (اگر در حالِ انتظار باشیم)
let jsonBatchDepth = 0;     // >۰ یعنی داخلِ withBatch هستیم؛ در این حالت flush خودکار انجام نمی‌شود

function assertTable(table) {
  if (!SCHEMA[table]) throw new Error(`جدول ناشناخته: ${table}`);
}
function primaryKeyColumn(table) {
  return SCHEMA[table][0];
}

/** ستون‌های «…J» (تاریخِ شمسی) را از رویِ ستونِ میلادیِ متناظر پر می‌کند؛ row را درجا تغییر می‌دهد. */
function applyJalaliColumns(table, row) {
  const map = JALALI_COLUMNS[table];
  if (!map || !row) return row;
  Object.keys(map).forEach((src) => {
    const dst = map[src];
    const v = row[src];
    row[dst] = (v === undefined || v === null || v === '') ? '' : jstr(v);
  });
  return row;
}
/** یک‌بار پس از بارگذاری: ستون‌های شمسیِ ردیف‌های قدیمی را می‌سازد (idempotent). تعدادِ ردیفِ تغییرکرده را برمی‌گرداند. */
function backfillJalaliColumns() {
  let changed = 0;
  Object.keys(JALALI_COLUMNS).forEach((table) => {
    (mirror[table] || []).forEach((row) => {
      const before = JSON.stringify(row);
      applyJalaliColumns(table, row);
      if (JSON.stringify(row) !== before) {
        changed += 1;
        if (DRIVER === 'mysql' && mysqlReady) mysqlUpsertRow(table, row);
      }
    });
  });
  if (changed && !(DRIVER === 'mysql' && mysqlReady)) flushSync();
  return changed;
}

/* ============================================================
 *  حالتِ فایلِ JSON (پیش‌فرض/توسعه) — نوشتنِ debounced + atomic
 * ============================================================ */
function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const initial = {};
    Object.keys(SCHEMA).forEach((table) => { initial[table] = []; });
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), 'utf8');
  }
}
function loadMirrorFromJsonFile() {
  ensureDataFile();
  try {
    mirror = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    // db.json خراب/نیمه‌نوشته است (مثلاً کرشِ خیلی بد وسطِ نوشتنِ قدیمی، پیش از این‌که atomic-write اضافه شود).
    // به‌جایِ از دست‌رفتنِ کاملِ سرور، از آخرین نسخه‌ی معتبر (اگر از یک flush قبلی، فایلِ .tmp باقی مانده) تلاش می‌کنیم.
    console.error('⚠️ db.json خراب/غیرقابل‌خواندن است:', e.message);
    try {
      mirror = JSON.parse(fs.readFileSync(TMP_FILE, 'utf8'));
      console.error('   → بازیابی از نسخه‌ی .tmp موفق بود.');
    } catch (e2) {
      throw new Error(`db.json و نسخه‌ی پشتیبانِ آن (.tmp) هر دو غیرقابلِ‌خواندن‌اند — بازیابیِ خودکار ممکن نیست: ${e.message}`);
    }
  }
  Object.keys(SCHEMA).forEach((t) => { if (!Array.isArray(mirror[t])) mirror[t] = []; });
}

/** نوشتنِ اتمیکِ synchronous (اول tmp، بعد rename) — برای shutdown، عملیاتِ ادمین، و مسیرهایی که نیاز به تأییدِ فوری دارند. هرگز throw نمی‌کند (مثلاً اگر DATA_DIR درست همان لحظه از بین رفته باشد)؛ فقط لاگ می‌کند، چون این معمولاً در مسیرِ خاموشی صدا زده می‌شود و نباید خروجِ تمیزِ پردازه را خراب کند. */
function flushSync() {
  if (DRIVER === 'mysql') return; // در حالتِ mysql چیزی برای نوشتن رویِ فایل نیست (مگر در fallback، که DRIVER هم‌چنان 'mysql' می‌ماند ولی این تابع را صدا می‌زنیم چون mysqlReady=false)
  if (!mirror) return;
  if (jsonFlushTimer) { clearTimeout(jsonFlushTimer); jsonFlushTimer = null; }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const json = JSON.stringify(mirror, null, 2);
    // فایلِ tmpِ جدا از flushAsync: وگرنه writeFileِ async (روی threadpool) همزمان با این نوشتنِ sync روی همان مسیر می‌نوشت
    const syncTmp = `${DATA_FILE}.sync.tmp`;
    fs.writeFileSync(syncTmp, json, 'utf8');
    fs.renameSync(syncTmp, DATA_FILE);
    jsonDirty = false;
  } catch (e) {
    console.error('⚠️ flushSync ناموفق بود (نوشتنِ db.json انجام نشد):', e.message);
  }
}

/** نوشتنِ اتمیکِ async (fs.writeFile + fs.rename) — مسیرِ داغِ عادی، بدون قفل‌کردنِ event loop. */
let jsonFlushing = false;   // یک نوشتنِ async در جریان است؛ نوشتنِ هم‌زمانِ دوم روی همان فایلِ .tmp تداخل می‌سازد
function flushAsync() {
  if (!jsonDirty) return;
  if (jsonFlushing) { scheduleFlush(); return; }   // بعد از پایانِ نوشتنِ فعلی دوباره تلاش می‌شود
  jsonFlushing = true;
  jsonDirty = false;
  let json;
  try { json = JSON.stringify(mirror); } catch (e) { jsonFlushing = false; jsonDirty = true; console.error('⚠️ سریالایزِ db.json ناموفق بود:', e.message); return; }
  const done = () => { jsonFlushing = false; if (jsonDirty) scheduleFlush(); };
  fs.writeFile(TMP_FILE, json, 'utf8', (err) => {
    if (err) { console.error('⚠️ خطا در نوشتنِ db.json:', err.message); jsonDirty = true; return done(); }
    fs.rename(TMP_FILE, DATA_FILE, (err2) => {
      if (err2) { console.error('⚠️ خطا در جایگزینیِ db.json:', err2.message); jsonDirty = true; }
      done();
    });
  });
}

/** بعد از هر insert/update/remove در حالتِ JSON صدا زده می‌شود. داخلِ withBatch چیزی زمان‌بندی نمی‌کند (خودِ withBatch در پایان یک‌جا flush می‌کند). */
function scheduleFlush() {
  jsonDirty = true;
  if (jsonBatchDepth > 0) return;
  if (jsonFlushTimer) return;
  jsonFlushTimer = setTimeout(() => {
    jsonFlushTimer = null;
    flushAsync();
  }, FLUSH_DEBOUNCE_MS);
  if (typeof jsonFlushTimer.unref === 'function') jsonFlushTimer.unref(); // نگذار این تایمر جلوی خروجِ طبیعیِ پردازه را بگیرد
}

/**
 * چند نوشتنِ پی‌درپی (مثلاً importBackup یا یک عملیاتِ گروهی روی صدها ردیف) را در یک
 * flushِ نهاییِ synchronous ادغام می‌کند، به‌جایِ صف‌کردنِ ده‌ها debounce/rename جداگانه.
 * fn می‌تواند async باشد؛ در هر دو حالت Promise برمی‌گرداند.
 */
async function withBatch(fn) {
  jsonBatchDepth += 1;
  try {
    return await fn();
  } finally {
    jsonBatchDepth -= 1;
    if (jsonBatchDepth === 0 && jsonDirty && DRIVER !== 'mysql') flushSync();
  }
}

/* ============================================================
 *  حالتِ MariaDB/MySQL واقعی
 * ============================================================ */
async function initMysql() {
  const mysql = require('mysql2/promise');
  mysqlPool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 8,
    charset: 'utf8mb4_general_ci'
  });
  const conn = await mysqlPool.getConnection();
  conn.release();

  await ensureMysqlSchema();
  await loadMirrorFromMysql();
  mysqlReady = true;
  mysqlLastError = null;
  console.log(`✅ به MariaDB متصل شد → ${process.env.DB_HOST}:${process.env.DB_PORT || 3306}/${process.env.DB_NAME}  (${Object.keys(SCHEMA).length} جدول)`);
}

async function ensureMysqlSchema() {
  for (const table of Object.keys(SCHEMA)) {
    // eslint-disable-next-line no-await-in-loop
    await mysqlPool.query(
      `CREATE TABLE IF NOT EXISTS \`${table}\` (
        \`RowKey\` VARCHAR(191) NOT NULL PRIMARY KEY,
        \`Data\` LONGTEXT NOT NULL,
        \`UpdatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`
    );
  }
  // نسخه‌ی پشتیبانِ فایل‌های آپلودی (عکس‌ها) داخلِ خودِ MariaDB — تا اگر دیسکِ کانتینر با هر دیپلوی پاک شد، عکس‌ها گم نشوند.
  // عمداً در SCHEMA نیست: به آینه‌ی حافظه بارگذاری نمی‌شود و در پنلِ دیتابیس هم دیده نمی‌شود.
  await mysqlPool.query(
    `CREATE TABLE IF NOT EXISTS \`UploadBlobs\` (
      \`RowKey\` VARCHAR(191) NOT NULL PRIMARY KEY,
      \`Mime\` VARCHAR(60) NOT NULL,
      \`Size\` INT NOT NULL,
      \`Data\` LONGBLOB NOT NULL,
      \`CreatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`
  );
}

/* ---- پشتیبانِ فایل‌های آپلودی در MariaDB (فقط در حالتِ mysql؛ در حالتِ JSON همه‌ی توابع بی‌اثرند) ---- */
const blobsOn = () => DRIVER === 'mysql' && mysqlReady && !!mysqlPool;
async function blobPut(rel, mime, buffer) {
  if (!blobsOn()) return false;
  await mysqlPool.query(
    'INSERT INTO `UploadBlobs` (`RowKey`,`Mime`,`Size`,`Data`) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE `Mime`=VALUES(`Mime`), `Size`=VALUES(`Size`), `Data`=VALUES(`Data`)',
    [String(rel), String(mime || 'application/octet-stream'), buffer.length, buffer]
  );
  return true;
}
async function blobGet(rel) {
  if (!blobsOn()) return null;
  const [rows] = await mysqlPool.query('SELECT `Mime`,`Data` FROM `UploadBlobs` WHERE `RowKey`=? LIMIT 1', [String(rel)]);
  return rows && rows[0] ? { mime: rows[0].Mime, data: rows[0].Data } : null;
}
async function blobKeys() {
  if (!blobsOn()) return null;
  const [rows] = await mysqlPool.query('SELECT `RowKey` FROM `UploadBlobs`');
  return rows.map((r) => r.RowKey);
}
async function blobDelete(rel) {
  if (!blobsOn()) return false;
  await mysqlPool.query('DELETE FROM `UploadBlobs` WHERE `RowKey`=?', [String(rel)]);
  return true;
}

async function loadMirrorFromMysql() {
  const next = {};
  for (const table of Object.keys(SCHEMA)) {
    // eslint-disable-next-line no-await-in-loop
    const [rows] = await mysqlPool.query(`SELECT \`Data\` FROM \`${table}\``);
    next[table] = rows.map((r) => {
      try { return JSON.parse(r.Data); } catch (e) { return null; }
    }).filter(Boolean);
  }
  mirror = next;
}

let lastRecoveryAt = 0;
/** آینه‌ی کاملِ حافظه را (حداکثر هر ۳۰ثانیه) روی دیسک می‌ریزد؛ مرجعِ بازیابیِ دستی وقتی نوشتن روی MariaDB شکست خورده است. */
function writeRecoverySnapshot() {
  const now = Date.now(); if (now - lastRecoveryAt < 30000) return;
  lastRecoveryAt = now;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const f = path.join(DATA_DIR, 'mysql-failed-write-recovery.json'); const tmp = `${f}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(mirror), 'utf8'); fs.renameSync(tmp, f);
    console.error(`💾 نسخه‌ی بازیابی ساخته شد: ${f} (با «پشتیبان‌گیری/بازگردانی» در db-admin وارد کنید)`);
  } catch (e) { console.error('نسخه‌ی بازیابی هم ساخته نشد:', e.message); }
}
let mysqlFailedWrites = 0; // نوشتن‌هایی که بعد از همه‌ی تلاش‌ها هم روی MariaDB ننشستند (حافظه ≠ دیتابیس)
async function runWithRetry(taskFn) {
  const delays = (process.env.DB_WRITE_RETRY_DELAYS_MS ? process.env.DB_WRITE_RETRY_DELAYS_MS.split(',').map(Number) : [0, 500, 2000, 5000]);
  let lastErr;
  for (let i = 0; i < delays.length; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    if (delays[i]) await new Promise((r) => setTimeout(r, delays[i]));
    try { return await taskFn(); } catch (err) { lastErr = err; }
  }
  throw lastErr;
}
function queueMysqlWrite(taskFn) {
  mysqlPendingWrites += 1;
  writeQueue = writeQueue.then(() => runWithRetry(taskFn)).catch((err) => {
    mysqlFailedWrites += 1;
    mysqlLastError = err.message;
    console.error('❌ نوشتن روی MariaDB پس از چند تلاش هم ناموفق بود (داده فقط در حافظه است!):', err.message);
    writeRecoverySnapshot(); // تا ری‌استارت/خرابیِ پروسه هم تغییراتِ نرسیده به MariaDB از دست نروند
  }).finally(() => { mysqlPendingWrites = Math.max(0, mysqlPendingWrites - 1); });
  return writeQueue;
}
function mysqlUpsertRow(table, row) {
  const pk = primaryKeyColumn(table);
  const key = String(row[pk]);
  return queueMysqlWrite(() => mysqlPool.query(
    `INSERT INTO \`${table}\` (\`RowKey\`, \`Data\`) VALUES (?, ?) ON DUPLICATE KEY UPDATE \`Data\` = VALUES(\`Data\`)`,
    [key, JSON.stringify(row)]
  ));
}
function mysqlDeleteRow(table, rowKey) {
  return queueMysqlWrite(() => mysqlPool.query(`DELETE FROM \`${table}\` WHERE \`RowKey\` = ?`, [String(rowKey)]));
}
function mysqlTruncate(table) {
  return queueMysqlWrite(() => mysqlPool.query(`TRUNCATE TABLE \`${table}\``));
}

/** منتظرِ تخلیه‌ی کاملِ صفِ نوشتن‌هایِ MariaDB می‌ماند — برایِ خاموشیِ آرام، تا هیچ نوشتنِ در حالِ پرواز گم نشود. */
function waitForMysqlWrites() {
  return writeQueue.catch(() => {});
}

/* ============================================================
 *  راه‌اندازیِ اولیه — سرور قبل از پذیرفتنِ درخواست باید await db.ready() کند
 * ============================================================ */
let fellBackToJson = false;
function ready() {
  if (bootPromise) return bootPromise;
  bootPromise = (async () => {
    if (DRIVER === 'mysql') {
      try {
        await initMysql();
        return;
      } catch (err) {
        mysqlLastError = err.message;
        if (process.env.ALLOW_JSON_FALLBACK !== '1') {
          // بدونِ این گارد، قطعیِ لحظه‌ایِ MariaDB سرور را روی یک db.json خالی بالا می‌آورد: کاربران «دادهشان پاک شده» می‌بینند،
          // مؤسسِ پیش‌فرض دوباره ساخته می‌شود و هر نوشتنِ جدید هرگز به MariaDB نمی‌رسد.
          throw new Error(`اتصال به MariaDB ناموفق بود (${err.message}). برای اجازه‌ی کار روی فایلِ JSON، عمداً ALLOW_JSON_FALLBACK=1 بگذارید.`);
        }
        fellBackToJson = true;
        console.error('❌ اتصال به MariaDB ناموفق بود:', err.message);
        console.error('   موقتاً روی حالتِ فایلِ JSON کار می‌کنیم تا مشکلِ اتصال برطرف شود (DB_HOST/DB_USER/DB_PASSWORD/DB_NAME را بررسی کنید).');
      }
    }
    loadMirrorFromJsonFile();
  })();
  return bootPromise;
}

/* ============================================================
 *  API عمومی — دقیقاً همان امضای قبلی (sync) برای سازگاریِ کامل با کنترلرها
 * ============================================================ */
function all(table) {
  assertTable(table);
  if (!mirror) throw new Error('دیتابیس هنوز آماده نیست (db.ready() صدا زده نشده).');
  return mirror[table] || [];
}
function find(table, predicate) {
  return all(table).find(predicate) || null;
}
function filter(table, predicate) {
  return all(table).filter(predicate);
}
function persistAfterWrite() {
  if (DRIVER !== 'mysql' || !mysqlReady) scheduleFlush();
}
function insert(table, row) {
  assertTable(table);
  const pkCol = primaryKeyColumn(table);
  if (row[pkCol] !== undefined && row[pkCol] !== '' && mirror[table].some((r) => String(r[pkCol]) === String(row[pkCol]))) {
    throw new Error(`کلید تکراری در ${table}: ${row[pkCol]}`);
  }
  applyJalaliColumns(table, row);
  mirror[table].push(row);
  if (DRIVER === 'mysql' && mysqlReady) mysqlUpsertRow(table, row);
  persistAfterWrite();
  return row;
}
function update(table, predicate, patch) {
  assertTable(table);
  let count = 0;
  const touched = [];
  mirror[table] = mirror[table].map((row) => {
    if (predicate(row)) {
      count += 1;
      const merged = applyJalaliColumns(table, { ...row, ...patch });
      touched.push(merged);
      return merged;
    }
    return row;
  });
  if (DRIVER === 'mysql' && mysqlReady) touched.forEach((r) => mysqlUpsertRow(table, r));
  persistAfterWrite();
  return count;
}
function remove(table, predicate) {
  assertTable(table);
  const pk = primaryKeyColumn(table);
  const removedKeys = [];
  mirror[table] = mirror[table].filter((row) => {
    if (predicate(row)) { removedKeys.push(row[pk]); return false; }
    return true;
  });
  if (DRIVER === 'mysql' && mysqlReady) removedKeys.forEach((k) => mysqlDeleteRow(table, k));
  persistAfterWrite();
  return removedKeys.length;
}

/* ============================================================
 *  ابزارهای مدیریتیِ دیتابیس — فقط برای پنلِ «دیتابیس» (مؤسس)
 * ============================================================ */
function listTables() {
  return Object.keys(SCHEMA).map((t) => ({ name: t, columns: SCHEMA[t], rowCount: (mirror[t] || []).length }));
}
function getTableRows(table, opts) {
  assertTable(table);
  const { limit = 50, offset = 0, search = '' } = opts || {};
  let rows = mirror[table] || [];
  if (search) {
    const q = String(search).toLowerCase();
    rows = rows.filter((r) => JSON.stringify(r).toLowerCase().indexOf(q) !== -1);
  }
  return { total: rows.length, rows: rows.slice(offset, offset + Number(limit)) };
}
function deleteRowByKey(table, keyValue) {
  return remove(table, (r) => String(r[primaryKeyColumn(table)]) === String(keyValue));
}
function truncateTableAdmin(table) {
  assertTable(table);
  const removed = (mirror[table] || []).length;
  mirror[table] = [];
  if (DRIVER === 'mysql' && mysqlReady) mysqlTruncate(table);
  else flushSync(); // عملیاتِ ادمین، نادر و حساس — نیازِ به تأییدِ فوریِ رویِ دیسک دارد، نه debounce
  return removed;
}
function exportBackup() {
  return JSON.parse(JSON.stringify(mirror));
}
async function importBackup(data) {
  // ۱) اعتبارسنجی قبل از هر تغییر: قبلاً فایلِ `{}` یا هر JSONِ دلخواه «همه‌ی جدول‌ها» را خالی می‌کرد (و مؤسس هم قفل می‌شد)
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('ساختارِ فایلِ پشتیبان معتبر نیست.');
  const known = Object.keys(SCHEMA);
  const present = known.filter((t) => data[t] !== undefined);
  if (!present.length) throw new Error('هیچ جدولِ شناخته‌شده‌ای در فایلِ پشتیبان نیست.');
  present.forEach((t) => {
    if (!Array.isArray(data[t])) throw new Error(`جدولِ «${t}» در فایلِ پشتیبان باید آرایه باشد.`);
    const pk = primaryKeyColumn(t);
    data[t].forEach((row, i) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`ردیفِ ${i + 1} از جدولِ «${t}» معتبر نیست.`);
      if (row[pk] === undefined || row[pk] === null || row[pk] === '') throw new Error(`ردیفِ ${i + 1} از جدولِ «${t}» فیلدِ کلیدی (${pk}) ندارد.`);
    });
  });
  if (!Array.isArray(data.Users) || !data.Users.some((u) => u && u.Role === 'Founder' && u.Status === 'Active')) {
    throw new Error('فایلِ پشتیبان باید دست‌کم یک مؤسسِ فعال در جدولِ Users داشته باشد؛ وگرنه بعد از بازگردانی هیچ‌کس نمی‌تواند وارد شود.');
  }
  // ۲) نسخه‌ی امنِ وضعیتِ فعلی روی دیسک، پیش از بازنویسی (قابلِ بازگردانی در صورتِ خرابیِ وسطِ کار)
  try {
    const dir = path.join(DATA_DIR, 'backups'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `pre-import-${new Date().toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify(mirror), 'utf8');
  } catch (e) { throw new Error(`ساختنِ نسخه‌ی ایمنی ممکن نشد؛ بازگردانی انجام نشد (${e.message}).`); }
  return withBatch(async () => {
    Object.keys(SCHEMA).forEach((t) => { mirror[t] = Array.isArray(data && data[t]) ? data[t] : []; });
    if (DRIVER === 'mysql' && mysqlReady) {
      for (const table of Object.keys(SCHEMA)) {
        // eslint-disable-next-line no-await-in-loop
        await queueMysqlWrite(() => mysqlPool.query(`TRUNCATE TABLE \`${table}\``));
        const rows = mirror[table];
        // eslint-disable-next-line no-restricted-syntax
        for (const row of rows) {
          // eslint-disable-next-line no-await-in-loop
          await mysqlUpsertRow(table, row);
        }
      }
    } else {
      jsonDirty = true;
    }
  });
}
function getStatus() {
  const totalRows = mirror ? Object.values(mirror).reduce((s, a) => s + a.length, 0) : 0;
  const usingJsonFile = DRIVER !== 'mysql' || !mysqlReady;
  return {
    driver: DRIVER,
    connected: DRIVER === 'json' ? true : mysqlReady,
    fellBackToJson, // true فقط اگر DB_DRIVER=mysql بود ولی اتصال شکست خورد و روی JSON افتاد
    host: DRIVER === 'mysql' ? (process.env.DB_HOST || '') : null,
    port: DRIVER === 'mysql' ? Number(process.env.DB_PORT || 3306) : null,
    database: DRIVER === 'mysql' ? (process.env.DB_NAME || '') : path.relative(process.cwd(), DATA_FILE),
    // وقتی فعلاً واقعاً از فایلِ JSON استفاده می‌شود (چه به‌عمد، چه در حالتِ fallback)، مسیرِ دقیقش را هم بده
    // تا پنلِ دیتابیس بتواند حتی در fallback بگوید داده‌ها این لحظه کجا واقعاً می‌نشینند.
    effectiveJsonFile: usingJsonFile ? path.relative(process.cwd(), DATA_FILE) : null,
    lastError: mysqlLastError,
    failedWrites: mysqlFailedWrites,
    pendingWrites: DRIVER === 'mysql' ? mysqlPendingWrites : (jsonDirty ? 1 : 0),
    tableCount: Object.keys(SCHEMA).length,
    totalRows
  };
}


/**
 * ظرفیتِ واقعیِ دیسکِ سرور (کل/استفاده‌شده/آزاد) — مستقل از حجمِ خودِ دیتابیس.
 * روی هر سرورِ لینوکسی (که ۹۹٪ محیط‌های واقعیِ استقرار همین‌طورند) با دستورِ
 * سیستمیِ `df` خوانده می‌شود؛ اگر پلتفرم پشتیبانی نکند (مثلاً ویندوزِ توسعه)
 * یا دستور در دسترس نباشد، به‌جای کرش، فقط null برمی‌گردد و رابطِ کاربری
 * آن بخش را نشان نمی‌دهد.
 */
function dirBytes(dir) {
  let total = 0;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return 0; }
  entries.forEach((d) => {
    const p = path.join(dir, d.name);
    try {
      if (d.isDirectory()) total += dirBytes(p);
      else if (d.isFile()) total += fs.statSync(p).size;
    } catch (e) { /* */ }
  });
  return total;
}
/* دیسکِ سرویسِ Node.js در PaaS (مثلاً چابکان) یک سهمیه‌ی ثابت دارد (الان ۱ گیگ) و `df` عددِ دیسکِ میزبان را می‌دهد، نه سهمِ شما.
 * پس «مصرف» را از رویِ حجمِ واقعیِ پوشه‌ی برنامه (کد + node_modules + داده + آپلود) می‌شماریم و «سقف» را از محیط می‌خوانیم:
 *   DISK_QUOTA_GB — سقفِ دیسکِ سرویس (پیش‌فرض ۱)؛ بعد از ارتقایِ پلن فقط همین عدد را عوض کنید.
 *   DB_QUOTA_MB   — سقفِ دیتابیس (اختیاری). */
let diskCache = { at: 0, val: null };
function getDiskStats() {
  return new Promise((resolve) => {
    try {
      if (diskCache.val && Date.now() - diskCache.at < 60000) return resolve(diskCache.val);
      const root = process.cwd();
      const appBytes = dirBytes(root);
      const inRoot = path.resolve(DATA_DIR).startsWith(path.resolve(root));
      const dataBytes = dirBytes(DATA_DIR);
      const uploadBytes = dirBytes(path.join(DATA_DIR, 'uploads'));
      const usedBytes = inRoot ? appBytes : appBytes + dataBytes;
      const gb = Number(process.env.DISK_QUOTA_GB);
      const quotaBytes = Math.round((gb > 0 ? gb : 1) * 1073741824);
      const mb = Number(process.env.DB_QUOTA_MB);
      const dbQuotaBytes = mb > 0 ? Math.round(mb * 1048576) : 0;
      diskCache = { at: Date.now(), val: { usedBytes, codeBytes: Math.max(0, usedBytes - dataBytes), dataBytes, uploadBytes, quotaBytes, dbQuotaBytes } };
      resolve(diskCache.val);
    } catch (e) { resolve(null); }
  });
}

/**
 * آمارِ فضای دیتابیس، جدول‌به‌جدول — برای بخشِ «فضای ذخیره‌سازی» در پنلِ دیتابیس.
 * روی MariaDB از information_schema (Data_length/Index_length/Data_free از OPTIMIZE هم قابلِ آزادسازی است)
 * می‌خواند؛ روی حالتِ JSON، حجمِ تقریبیِ هر جدول را از رویِ بایت‌هایِ خودِ JSON در حافظه تخمین می‌زند.
 */
async function getStorageStats() {
  if (DRIVER === 'mysql' && mysqlReady) {
    const [rows] = await mysqlPool.query(
      `SELECT TABLE_NAME AS name, TABLE_ROWS AS rowsApprox, DATA_LENGTH AS dataBytes,
              INDEX_LENGTH AS indexBytes, DATA_FREE AS freeBytes, AUTO_INCREMENT AS autoInc,
              CREATE_TIME AS createdAt, UPDATE_TIME AS updatedAt, ENGINE AS engine
       FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY (DATA_LENGTH + INDEX_LENGTH) DESC`,
      [process.env.DB_NAME]
    );
    let blobCount = 0;
    try { const [[bc]] = await mysqlPool.query('SELECT COUNT(*) AS n FROM `UploadBlobs`'); blobCount = Number(bc.n) || 0; } catch (e) { /* */ }
    const tables = rows.map((r) => ({
      name: r.name,
      rowCount: r.name === 'UploadBlobs' ? blobCount : (mirror[r.name] || []).length, // شمارشِ دقیق (TABLE_ROWS در InnoDB فقط تخمینی است)
      dataBytes: Number(r.dataBytes) || 0,
      indexBytes: Number(r.indexBytes) || 0,
      freeBytes: Number(r.freeBytes) || 0,
      totalBytes: (Number(r.dataBytes) || 0) + (Number(r.indexBytes) || 0),
      engine: r.engine,
      optimizable: (Number(r.freeBytes) || 0) > 0,
      updatedAt: r.updatedAt
    }));
    const [[dbSize]] = await mysqlPool.query(
      `SELECT COALESCE(SUM(DATA_LENGTH + INDEX_LENGTH), 0) AS total, COALESCE(SUM(DATA_FREE), 0) AS free
       FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?`,
      [process.env.DB_NAME]
    );
    let quotaBytes = null;
    try {
      const [[q]] = await mysqlPool.query('SELECT @@max_heap_table_size AS x'); // بی‌ربط؛ فقط برای عدم‌ِ خطا در نبودِ سهمیه
    } catch (e) { /* برخی هاست‌ها این متغیر را ندارند — بی‌اهمیت */ }
    const disk = await getDiskStats();
    return {
      driver: 'mysql', totalBytes: Number(dbSize.total) || 0, freeBytes: Number(dbSize.free) || 0, quotaBytes, tables, disk
    };
  }
  // حالتِ JSON: یک فایل مشترک است؛ سهمِ هر جدول از رویِ اندازه‌ی سریالایز‌شده‌ی خودش تخمین زده می‌شود
  let fileBytes = 0;
  try { fileBytes = fs.statSync(DATA_FILE).size; } catch (e) { fileBytes = 0; }
  const tables = Object.keys(SCHEMA).map((name) => {
    const arr = mirror[name] || [];
    const bytes = Buffer.byteLength(JSON.stringify(arr), 'utf8');
    return { name, rowCount: arr.length, dataBytes: bytes, indexBytes: 0, freeBytes: 0, totalBytes: bytes, engine: 'JSON', optimizable: false, updatedAt: null };
  }).sort((a, b) => b.totalBytes - a.totalBytes);
  const disk = await getDiskStats();
  return { driver: 'json', totalBytes: fileBytes, freeBytes: 0, quotaBytes: null, tables, filePath: path.relative(process.cwd(), DATA_FILE), disk };
}

/**
 * فشرده‌سازیِ فضا:
 *  - MariaDB: OPTIMIZE TABLE واقعی (فضایِ آزادشده‌ی ناشی از حذف/آپدیت‌های قبلی را به سیستم‌عامل برمی‌گرداند).
 *  - JSON: بازنویسیِ خودِ فایل (indent حذف می‌شود، به‌صورتِ atomic) — تنها راهِ «فشرده‌سازی» در این حالت.
 * خروجی: { ok, beforeBytes, afterBytes, message }
 */
const SYSTEM_TABLES = ['UploadBlobs']; // جدول‌هایِ بیرون از SCHEMA که در MariaDB ساخته می‌شوند
async function optimizeTable(table) {
  if (table && !SCHEMA[table] && !(SYSTEM_TABLES.includes(table) && DRIVER === 'mysql' && mysqlReady)) throw new Error('جدول نامعتبر است.');
  if (DRIVER === 'mysql' && mysqlReady) {
    const targets = table ? [table] : Object.keys(SCHEMA).concat(SYSTEM_TABLES);
    const before = await getStorageStats();
    const beforeMap = Object.fromEntries(before.tables.map((t) => [t.name, t.totalBytes]));
    for (const t of targets) {
      // eslint-disable-next-line no-await-in-loop
      await mysqlPool.query(`OPTIMIZE TABLE \`${t}\``);
    }
    const after = await getStorageStats();
    const afterMap = Object.fromEntries(after.tables.map((t) => [t.name, t.totalBytes]));
    const freed = targets.reduce((s, t) => s + Math.max(0, (beforeMap[t] || 0) - (afterMap[t] || 0)), 0);
    return { ok: true, freedBytes: freed, beforeBytes: targets.reduce((s, t) => s + (beforeMap[t] || 0), 0), afterBytes: targets.reduce((s, t) => s + (afterMap[t] || 0), 0) };
  }
  const before = (() => { try { return fs.statSync(DATA_FILE).size; } catch (e) { return 0; } })();
  fs.writeFileSync(TMP_FILE, JSON.stringify(mirror), 'utf8'); // بدونِ indent → فشرده‌ترین حالتِ ممکن، و atomic
  fs.renameSync(TMP_FILE, DATA_FILE);
  jsonDirty = false;
  const after = fs.statSync(DATA_FILE).size;
  return { ok: true, freedBytes: Math.max(0, before - after), beforeBytes: before, afterBytes: after };
}

module.exports = {
  _queueMysqlWriteForTest: (fn) => queueMysqlWrite(fn),
  ready, all, find, filter, insert, update, remove, backfillJalaliColumns, withBatch,
  listTables, getTableRows, deleteRowByKey, truncateTableAdmin, exportBackup, importBackup, getStatus,
  getStorageStats, optimizeTable, flushSync, waitForMysqlWrites,
  blobPut, blobGet, blobKeys, blobDelete, blobsEnabled: blobsOn
};
