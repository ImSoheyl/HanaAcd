/**
 * مهاجرتِ یک‌بارِ تصاویرِ base64ِ قدیمی (که مستقیم داخلِ ردیف‌های دیتابیس ذخیره شده
 * بودند) به فایلِ فیزیکی روی دیسک — نگاه کنید به src/utils/upload.js برای توضیحِ کاملِ
 * دلیلِ این تغییرِ معماری.
 *
 * ایمن برای اجرایِ چندباره (idempotent): فقط مقادیری را که هنوز با «data:» شروع
 * می‌شوند تبدیل می‌کند؛ رکوردهایی که قبلاً مهاجرت کرده‌اند (URL کوتاه دارند) را
 * دست‌نخورده رد می‌کند. قبل از هر نوشتنی، یک نسخه‌ی پشتیبان از db.json (در حالتِ
 * JSON) می‌گیرد.
 *
 * اجرا:  node scripts/migrate-images-to-files.js
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const db = require('../src/db');
const SCHEMA = require('../src/db/schema');
const { saveBase64Image } = require('../src/utils/upload');

// چند ستونِ شناخته‌شده که ممکن است data-URI نگه دارند؛ هر ستونِ دیگری هم که
// مقدارش با «data:image/» شروع شود، به‌صورتِ عمومی پوشش داده می‌شود (نگاه کنید
// به حلقه‌ی پایین)، پس این لیست فقط برای مستندسازی/خوانایی است.
const KNOWN_IMAGE_COLUMNS = [
  'ImageUrl', 'ImageUrls', 'ProfileImageUrl', 'ReceiptImageUrl', 'SignatureUrl'
];

async function main() {
  await db.ready();

  const status = db.getStatus();
  if (status.driver === 'json' || status.fellBackToJson) {
    const dataFile = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'db.json');
    if (fs.existsSync(dataFile)) {
      const backupFile = `${dataFile}.before-image-migration.${Date.now()}.bak`;
      fs.copyFileSync(dataFile, backupFile);
      console.log(`🗄️  نسخه‌ی پشتیبان گرفته شد: ${backupFile}`);
    }
  }

  let migratedCount = 0;
  let bytesBefore = 0;
  let bytesAfter = 0;

  await db.withBatch(async () => {
    for (const table of Object.keys(SCHEMA)) {
      const rows = db.all(table);
      for (const row of rows) {
        let changed = false;
        for (const col of Object.keys(row)) {
          const val = row[col];
          if (typeof val !== 'string' || val.indexOf('data:image/') !== 0) continue;
          bytesBefore += val.length;
          // eslint-disable-next-line no-await-in-loop
          const result = await saveBase64Image({ base64Data: val, subfolder: table.toLowerCase() });
          if (result.success) {
            row[col] = result.url;
            bytesAfter += result.url.length;
            changed = true;
            migratedCount += 1;
          } else {
            console.warn(`⚠️  ستونِ ${table}.${col} مهاجرت نشد: ${result.message}`);
          }
        }
        if (changed) {
          const pk = SCHEMA[table][0];
          // eslint-disable-next-line no-await-in-loop
          db.update(table, (r) => r[pk] === row[pk], row);
        }
      }
    }
  });

  console.log(`✅ ${migratedCount} تصویر از داخلِ ردیف‌های دیتابیس به فایل مهاجرت کرد.`);
  if (migratedCount) {
    const savedKb = ((bytesBefore - bytesAfter) / 1024).toFixed(0);
    console.log(`   حجمِ آزادشده از دیتابیس: تقریباً ${savedKb} کیلوبایت.`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ مهاجرتِ تصاویر با خطا مواجه شد:', err.stack || err.message);
  process.exit(1);
});
