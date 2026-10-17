/**
 * بازیابیِ حسابِ مؤسس — اگر حسابِ founder پاک شد یا رمزش را فراموش کردید:
 *     node scripts/reset-founder.js                 ← رمزِ پیش‌فرض (Preschool@1404)
 *     node scripts/reset-founder.js MyNewPass@123   ← رمزِ دلخواه
 * (بهتر است سرور را قبلش خاموش کنید و بعد از اجرا دوباره روشن کنید.)
 */
require('dotenv').config();
const db = require('../src/db');
const { generateSalt, hashPassword, newId } = require('../src/utils/crypto');

(async () => {
  await db.ready();
  const password = process.argv[2] || 'Preschool@1404';
  const salt = generateSalt();
  const patch = { PasswordHash: await hashPassword(password), Salt: salt, Role: 'Founder', Status: 'Active', MustChangePassword: !process.argv[2] };
  const existing = db.find('Users', (u) => u.Username === 'founder');
  if (existing) db.update('Users', (u) => u.Username === 'founder', patch);
  else db.insert('Users', Object.assign({ UserID: newId('U-'), Username: 'founder', FullName: 'مؤسس مجموعه', LinkedID: '', CreatedAt: new Date().toISOString(), LastLogin: '', ProfileImageUrl: '' }, patch));
  console.log(`✅ حسابِ مؤسس ${existing ? 'بازنشانی' : 'ساخته'} شد → کاربری: founder / رمز: ${password}`);
  // کمی صبر تا نوشتنِ MariaDB/JSON کامل شود
  setTimeout(() => process.exit(0), 1500);
})().catch((e) => { console.error('❌', e.message); process.exit(1); });
