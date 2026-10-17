/**
 * پاک‌سازیِ کاملِ همه‌ی دیتا (همه‌ی جدول‌ها) به‌روشِ درست — روی همان دیتابیسی که سرور واقعاً استفاده می‌کند.
 *
 * چرا لازم است؟ برنامه همه‌ی داده را در حافظه نگه می‌دارد و فقط هنگامِ راه‌اندازی از دیتابیس می‌خواند.
 * اگر جدول‌ها را از بیرون (phpMyAdmin یا حذفِ db.json) پاک کنید و سرور را ری‌استارت نکنید، داده‌ی قدیمی در
 * حافظه می‌ماند و دوباره نوشته می‌شود («کدملی تکراری» و …).
 *
 * اجرا (سرور را اول خاموش کنید):
 *     node scripts/wipe-data.js --yes
 * بعد از پاک‌سازی، حسابِ مؤسس (founder / Preschool@1404) ساخته می‌شود.
 */
require('dotenv').config();
const db = require('../src/db');
const { generateSalt, hashPassword, newId } = require('../src/utils/crypto');

(async () => {
  await db.ready();
  const st = db.getStatus();
  console.log(`دیتابیسِ فعال: ${st.driver === 'mysql' ? 'MariaDB' : 'فایل JSON'} → ${st.database}  (${st.totalRows} ردیف در ${st.tableCount} جدول)`);
  if (st.driver !== 'mysql' && String(process.env.DB_DRIVER || '').toLowerCase() === 'mysql') {
    console.log('⚠️ DB_DRIVER=mysql تنظیم شده اما اتصال برقرار نشد؛ الان روی فایلِ JSON کار می‌کنیم. اطلاعاتِ اتصال (.env) را درست کنید و دوباره اجرا کنید.');
    if (!process.argv.includes('--force-json')) { console.log('برای پاک‌کردنِ فایلِ JSON به‌هرحال: --force-json'); process.exit(1); }
  }
  if (!process.argv.includes('--yes')) { console.log('\nاین کار همه‌چیز را پاک می‌کند. برای تایید: node scripts/wipe-data.js --yes'); process.exit(1); }

  await db.importBackup({}); // همه‌ی جدول‌ها خالی (در MariaDB: TRUNCATE)
  const salt = generateSalt();
  db.insert('Users', { UserID: newId('U-'), Username: 'founder', PasswordHash: await hashPassword('Preschool@1404'), Salt: salt, Role: 'Founder', FullName: 'مؤسس مجموعه', LinkedID: '', Status: 'Active', CreatedAt: new Date().toISOString(), LastLogin: '', ProfileImageUrl: '', MustChangePassword: true });
  console.log('✅ همه‌ی داده‌ها پاک شد. حسابِ مؤسس ساخته شد → founder / Preschool@1404');
  console.log('حالا سرور را روشن کنید.');
  setTimeout(() => process.exit(0), 2000);
})().catch((e) => { console.error('❌', e.message); process.exit(1); });
