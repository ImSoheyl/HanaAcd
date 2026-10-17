/**
 * حساب‌هایی که هنوز رمزِ قدیمیِ قابل‌حدس (Hk@ + ۴ رقمِ آخرِ نام‌کاربری/کدملی) دارند را پیدا و با رمزِ تصادفی عوض می‌کند.
 * اجرا (با سرور خاموش یا روشن؛ ترجیحاً خاموش):
 *   node scripts/rotate-legacy-passwords.js           ← فقط گزارش (dry-run)
 *   node scripts/rotate-legacy-passwords.js --apply   ← اعمال + چاپ فهرستِ رمزهای جدید (فقط همین یک‌بار)
 * خروجیِ --apply را امن نگه دارید و به صاحبانِ حساب بدهید؛ آنها در اولین ورود مجبور به تغییرِ رمز می‌شوند.
 */
const db = require('../src/db');
const { verifyPassword, hashPassword, generateSalt } = require('../src/utils/crypto');
const { generateRandomPassword: generateDefaultPassword } = require('../src/utils/validation');

(async () => {
  await db.ready();
  const apply = process.argv.includes('--apply');
  const hits = [];
  for (const u of db.filter('Users', (x) => x.Role !== 'Founder' && x.Status === 'Active')) {
    const legacy = `Hk@${String(u.Username).slice(-4)}`;
    // eslint-disable-next-line no-await-in-loop
    const r = await verifyPassword(legacy, u);
    if (r.ok) hits.push(u);
  }
  console.log(`${hits.length} حساب هنوز رمزِ قدیمیِ قابل‌حدس دارند.`);
  for (const u of hits) {
    if (!apply) { console.log(`  - ${u.Role}\t${u.Username}\t${u.FullName}`); continue; }
    const pw = generateDefaultPassword();
    // eslint-disable-next-line no-await-in-loop
    db.update('Users', (x) => x.UserID === u.UserID, { PasswordHash: await hashPassword(pw), Salt: generateSalt(), MustChangePassword: true });
    db.remove('Sessions', (s) => s.UserID === u.UserID);
    console.log(`${u.Role}\t${u.Username}\t${u.FullName}\t${pw}`);
  }
  if (!apply && hits.length) console.log('\nبرای اعمال: node scripts/rotate-legacy-passwords.js --apply');
  db.flushSync();
  await db.waitForMysqlWrites();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
