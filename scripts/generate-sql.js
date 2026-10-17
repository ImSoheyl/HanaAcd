#!/usr/bin/env node
/**
 * تولیدِ خودکارِ لایه‌ی رابطه‌ایِ حرفه‌ای (typed) از روی src/db/schema.js — منبعِ حقیقت همان schema.js است.
 *
 *   node scripts/generate-sql.js
 *     → database/views.sql              ویوهای زنده‌ی vw_* با ستون‌های تایپ‌دار (بدونِ کپی؛ همیشه به‌روز)
 *     → database/relational-schema.sql  جدول‌های واقعی r_* با کلیدِ اصلی، کلیدِ خارجی و ایندکس + بارگذاری از ویوها
 *
 * چرا؟ دیتابیسِ زنده سندمحور است (هر ردیف یک JSON در ستونِ Data). این فایل‌ها برای phpMyAdmin/گزارش‌گیری/BI،
 * نمای رابطه‌ایِ کامل می‌دهند بی‌آن‌که مسیرِ نوشتنِ برنامه تغییر کند. فقط رویِ MariaDB ≥ 10.5 (JSON_VALUE) کار می‌کند.
 */
const fs = require('fs');
const path = require('path');
const SCHEMA = require('../src/db/schema');

/* ---------- نوعِ ستون‌ها ---------- */
const MONEY = /^(Amount|TotalAmount|BaseAmount|Bonus|Deduction|MonthlySalary|Fee|Discount|InstallmentAmount)$/;
const INTS = /^(SiblingsCount|BirthOrder|PayDay|InstallmentNo|InstallmentCount|Count|Rating|Order|SortOrder|Likes|Score)$/;
const TEXTY = /(Note|Notes|Content|Body|Address|Description|Text|Message|Comment|Title|Summary|Reason|Landmark|Pickup|Allergies|Feedback|Caption|Skills|Goals)/i;
const BLOBBY = /(Json|Image|Signature|Receipt|Photo|Base64|Data)$/i;
const SHORT = /^(Status|Role|Method|Gender|Type|PayeeType|Category|Gateway|Scope|ScopeType|Level|Mood|BloodType|LivesWith|ContractType|Decision|Kind|Nationality)$/;
function classify(table, col, isPk) {
  if (isPk || /(ID|Id)$/.test(col)) return { sql: 'VARCHAR(64)', kind: 'id' };
  if (/J$/.test(col) && col.length > 2 && SCHEMA[table].includes(col.slice(0, -1))) return { sql: 'CHAR(10)', kind: 'text' };
  if (col === 'ForMonth') return { sql: 'VARCHAR(10)', kind: 'text' };
  if (MONEY.test(col)) return { sql: 'BIGINT', kind: 'bigint' };
  if (INTS.test(col)) return { sql: 'INT', kind: 'int' };
  if (/(Date|At|Time|Timestamp)$/.test(col)) return { sql: 'DATETIME', kind: 'datetime' };
  if (BLOBBY.test(col)) return { sql: 'LONGTEXT', kind: 'text' };
  if (SHORT.test(col)) return { sql: 'VARCHAR(40)', kind: 'text' };
  if (TEXTY.test(col)) return { sql: 'TEXT', kind: 'text' };
  return { sql: 'VARCHAR(255)', kind: 'text' };
}
const j = (c) => `JSON_VALUE(\`Data\`, '$.${c}')`;
function expr(kind, c, isPk) {
  if (kind === 'id') return isPk ? j(c) : `NULLIF(${j(c)}, '')`;
  if (kind === 'bigint') return `CASE WHEN ${j(c)} REGEXP '^-?[0-9]+(\\\\.[0-9]+)?$' THEN CAST(${j(c)} AS SIGNED) END`;
  if (kind === 'int') return `CASE WHEN ${j(c)} REGEXP '^-?[0-9]+$' THEN CAST(${j(c)} AS SIGNED) END`;
  if (kind === 'datetime') return `CASE WHEN ${j(c)} REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN CAST(REPLACE(SUBSTR(${j(c)}, 1, 19), 'T', ' ') AS DATETIME) END`;
  return j(c);
}

/* ---------- کلیدهای خارجی (فقط روابطِ اصلی؛ ستون‌های legacy بدونِ FK می‌مانند تا داده‌ی قدیمی مانعِ بارگذاری نشود) ---------- */
const FK = {
  Students: [['ClassID', 'Classes'], ['ParentUserID', 'Users']],
  Teachers: [['ClassID', 'Classes']],
  Tuitions: [['StudentID', 'Students']],
  Payments: [['StudentID', 'Students']],
  PaymentAllocations: [['PaymentID', 'Payments'], ['TuitionID', 'Tuitions'], ['StudentID', 'Students']],
  OnlinePayments: [['StudentID', 'Students']],
  PaymentRequests: [['StudentID', 'Students']],
  InstallmentPlans: [['StudentID', 'Students']],
  StudentProfiles: [['StudentID', 'Students']],
  Attendance: [['StudentID', 'Students']],
  Reports: [['StudentID', 'Students']],
  HomeFeedback: [['StudentID', 'Students']],
  GrowthLogs: [['StudentID', 'Students']]
};
const ORDER = ['Users', 'Classes', 'Teachers', 'Students', 'StudentProfiles', 'StaffProfiles', 'Tuitions', 'InstallmentPlans', 'Payments', 'PaymentAllocations', 'PaymentRequests', 'OnlinePayments'];
const tables = Object.keys(SCHEMA);
const ordered = ORDER.filter((t) => SCHEMA[t]).concat(tables.filter((t) => !ORDER.includes(t)));
// ایندکسِ کمکی برای ستون‌های پرکاربردِ گزارش‌گیری
const IDX = /^(StudentID|ClassID|TeacherID|UserID|PayeeID|PaymentID|TuitionID|Status|DueDateJ|DateJ|ForMonth|Category)$/;

let views = `-- ============================================================================\n-- ویوهای تایپ‌دارِ vw_* — خودکار از scripts/generate-sql.js ساخته شده؛ دستی ویرایش نکنید.\n-- هر ویو نمای رابطه‌ایِ زنده‌ی یک جدولِ سندمحور است (MariaDB >= 10.5).\n-- ============================================================================\nSET NAMES utf8mb4;\n\n`;
let rel = `-- ============================================================================\n-- شمای رابطه‌ایِ کامل (جدول‌های r_*) با PK/FK/Index — خودکار از scripts/generate-sql.js.\n-- ابتدا database/views.sql را اجرا کنید؛ سپس این فایل را (هر بار که خواستید کپی تازه بگیرید، امن و تکرارپذیر است).\n-- ============================================================================\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n\n`;
let load = `\n-- ------------------------------- بارگذاری از ویوها -------------------------------\n`;
const summary = [];
ordered.forEach((t) => {
  const cols = SCHEMA[t]; const pk = cols[0];
  const cl = cols.map((c, i) => ({ c, ...classify(t, c, i === 0) }));
  views += `CREATE OR REPLACE VIEW \`vw_${t}\` AS\nSELECT\n${cl.map((x) => `  ${expr(x.kind, x.c, x.c === pk)} AS \`${x.c}\``).join(',\n')}\nFROM \`${t}\`;\n\n`;
  summary.push(`${t}: ${cl.filter((x) => x.kind !== 'text').map((x) => `${x.c}:${x.sql}`).join(' ')}`);
});
// DROP باید برعکسِ ترتیبِ وابستگی باشد
rel += [...ordered].reverse().map((t) => `DROP TABLE IF EXISTS \`r_${t}\`;`).join('\n') + '\n\n';
ordered.forEach((t) => {
  const cols = SCHEMA[t]; const pk = cols[0];
  const cl = cols.map((c, i) => ({ c, ...classify(t, c, i === 0) }));
  const defs = cl.map((x) => `  \`${x.c}\` ${x.sql}${x.c === pk ? ' NOT NULL' : ' NULL'}`);
  const idxCols = cl.filter((x) => x.c !== pk && IDX.test(x.c) && x.sql !== 'TEXT' && x.sql !== 'LONGTEXT').map((x) => `  KEY \`ix_${t}_${x.c}\` (\`${x.c}\`)`);
  const fks = (FK[t] || []).map(([c, ref]) => `  CONSTRAINT \`fk_${t}_${c}\` FOREIGN KEY (\`${c}\`) REFERENCES \`r_${ref}\` (\`${SCHEMA[ref][0]}\`) ON DELETE ${t === 'PaymentAllocations' || t === 'StudentProfiles' ? 'CASCADE' : 'RESTRICT'} ON UPDATE CASCADE`);
  rel += `CREATE TABLE \`r_${t}\` (\n${defs.concat([`  PRIMARY KEY (\`${pk}\`)`], idxCols, fks).join(',\n')}\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;\n\n`;
  load += `INSERT INTO \`r_${t}\` SELECT * FROM \`vw_${t}\`;\n`;
});
rel += load + '\nSET FOREIGN_KEY_CHECKS = 1;\n';

fs.mkdirSync(path.join(__dirname, '..', 'database'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'database', 'views.sql'), views);
fs.writeFileSync(path.join(__dirname, '..', 'database', 'relational-schema.sql'), rel);
console.log(`✔ ${tables.length} جدول → database/views.sql و database/relational-schema.sql`);
if (process.argv.includes('--verbose')) console.log(summary.join('\n'));
