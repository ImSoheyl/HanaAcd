/**
 * تستِ رگرسیونِ امنیتی — اصلاحاتِ ممیزیِ ۱۴۰۵/۰۷. اجرا:  node scripts/security-regression.js
 * (سرور را روی دیتابیسِ موقت بالا می‌آورد؛ پرداختِ هم‌زمان را درون‌پردازه‌ای با fetchِ ساختگی می‌آزماید.)
 */
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');

let pass = 0; let fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass += 1; console.log(`  ✓ ${name}`); } else { fail += 1; console.log(`  ✗ ${name} ${extra ? JSON.stringify(extra).slice(0, 200) : ''}`); } };

async function serverTests() {
  const PORT = 4100 + Math.floor(Math.random() * 300); const BASE = `http://127.0.0.1:${PORT}`;
  const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-sec-'));
  const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  const post = async (p, body, token, raw) => {
    const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: raw || JSON.stringify(body || {}) });
    let j; try { j = await r.json(); } catch (e) { j = {}; } j.__status = r.status; return j;
  };
  for (let i = 0; i < 40; i += 1) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* wait */ } await new Promise((r) => setTimeout(r, 250)); }
  try {
    console.log('— رمز پیش‌فرض و اجبارِ تغییرِ رمز');
    const m = log.match(/رمزِ موقتِ تصادفی[^:]*:\s*(\S+)/);
    ok('رمزِ مؤسس تصادفی تولید و در لاگ چاپ شد', !!m);
    const bad = await post('/api/auth/login', { username: 'founder', password: 'Preschool@1404' });
    ok('رمزِ مستندشده‌ی قدیمی دیگر کار نمی‌کند', bad.success === false);
    const good = await post('/api/auth/login', { username: 'founder', password: m && m[1] });
    ok('ورود با رمزِ تصادفی', good.success && good.mustChangePassword === true, good);
    const blocked = await post('/api/manager/getStudentsList', {}, good.token);
    ok('تا تغییرِ رمز، API بسته است (403 MUST_CHANGE_PASSWORD)', blocked.__status === 403 && blocked.code === 'MUST_CHANGE_PASSWORD', blocked);
    const weak = await post('/api/auth/change-password', { oldPassword: m[1], newPassword: '123' }, good.token);
    ok('رمز ضعیف رد می‌شود', weak.success === false);
    const chg = await post('/api/auth/change-password', { oldPassword: m[1], newPassword: 'Str0ng-Pass-1405' }, good.token);
    ok('تغییرِ رمز موفق', chg.success === true, chg);
    const after = await post('/api/manager/getStudentsList', {}, good.token);
    ok('بعد از تغییرِ رمز API باز می‌شود', after.__status === 200 && after.success !== false, after);

    console.log('— enumeration و محدودیتِ بدنه');
    const unk = await post('/api/auth/login', { username: 'nobody-here', password: 'x' });
    const wrong = await post('/api/auth/login', { username: 'founder', password: 'wrong-pass' });
    ok('پیامِ کاربرِ ناموجود = پیامِ رمزِ غلط', unk.message === wrong.message, { a: unk.message, b: wrong.message });
    ok('attemptsLeft لو نمی‌رود', wrong.attemptsLeft === undefined);
    const big = await post('/api/auth/login', null, null, JSON.stringify({ username: 'a', password: 'x'.repeat(100000) }));
    ok('بدنه‌ی بزرگ روی مسیرِ عمومی 413 می‌شود', big.__status === 413, big);

    console.log('— دسترسی به /uploads');
    for (const [sub, name] of [['receipts', 'r.png'], ['site', 'h.png'], ['profiles', 'p.png'], ['album', 'a.png']]) {
      fs.mkdirSync(path.join(DATA, 'uploads', sub), { recursive: true });
      fs.writeFileSync(path.join(DATA, 'uploads', sub, name), Buffer.from('89504e470d0a1a0a', 'hex'));
    }
    const get = (p, cookie) => fetch(BASE + p, { headers: cookie ? { Cookie: cookie } : {} });
    ok('رسید بدونِ ورود → 401', (await get('/uploads/receipts/r.png')).status === 401);
    ok('عکسِ پروفایلِ کودک/ناشناس بدونِ ورود → 401', (await get('/uploads/profiles/p.png')).status === 401);
    ok('آلبومِ غیرعمومی بدونِ ورود → 401', (await get('/uploads/album/a.png')).status === 401);
    ok('تصویرِ هیروِ سایت بدونِ ورود باز است', (await get('/uploads/site/h.png')).status === 200);
    const lg = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '192.0.2.99' }, body: JSON.stringify({ username: 'founder', password: 'Str0ng-Pass-1405' }) });
    const setCookie = lg.headers.get('set-cookie') || ''; const jar = (setCookie.match(/hana_sid=[^;]+/) || [''])[0];
    ok('ورود کوکیِ HttpOnly + SameSite=Strict می‌دهد', /HttpOnly/i.test(setCookie) && /SameSite=Strict/i.test(setCookie) && /Path=\//.test(setCookie), setCookie);
    const withCookie = await get('/uploads/receipts/r.png', jar);
    ok('با کوکیِ نشست رسید باز می‌شود و کشِ مشترک ندارد', withCookie.status === 200 && /private/.test(withCookie.headers.get('cache-control') || ''), withCookie.status);
    ok('کوکیِ جعلی رد می‌شود', (await get('/uploads/receipts/r.png', 'hana_sid=T-fake')).status === 401);

    console.log('— نشستِ کوکیایی و CSRF');
    const viaCookie = (p, body, extra) => fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: jar, 'X-Forwarded-For': '192.0.2.99', ...(extra || {}) }, body: JSON.stringify(body || {}) });
    const noCsrf = await viaCookie('/api/manager/getStudentsList', {});
    ok('درخواستِ POST با کوکی ولی بدونِ هدرِ ضد-CSRF → 401', noCsrf.status === 401, noCsrf.status);
    const evilOrigin = await viaCookie('/api/manager/getStudentsList', {}, { 'X-Hana-CSRF': '1', Origin: 'https://evil.example' });
    ok('Originِ بیگانه (حتی با هدر) → 401', evilOrigin.status === 401, evilOrigin.status);
    const goodReq = await viaCookie('/api/manager/getStudentsList', {}, { 'X-Hana-CSRF': '1', Origin: BASE });
    ok('کوکی + هدرِ ضد-CSRF + Originِ هم‌میزبان → 200', goodReq.status === 200, goodReq.status);
    const getSess = await fetch(`${BASE}/api/auth/session`, { headers: { Cookie: jar } });
    ok('GET /auth/session فقط با کوکی کار می‌کند', (await getSess.json()).valid === true);
    const bearerLogin = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '192.0.2.98' }, body: JSON.stringify({ username: 'founder', password: 'Str0ng-Pass-1405' }) });
    const bj = await bearerLogin.json();
    const viaBearer = await fetch(`${BASE}/api/manager/getStudentsList`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bj.token}` }, body: '{}' });
    ok('کلاینتِ غیرمرورگری با Bearer بدونِ هدرِ CSRF همچنان کار می‌کند', viaBearer.status === 200, viaBearer.status);
    const lo = await fetch(`${BASE}/api/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: jar, 'X-Hana-CSRF': '1' }, body: '{}' });
    ok('logout کوکی را پاک می‌کند', /hana_sid=;/.test(lo.headers.get('set-cookie') || '') || /Max-Age=0/.test(lo.headers.get('set-cookie') || ''));
    const afterLogout = await fetch(`${BASE}/api/auth/session`, { headers: { Cookie: jar } });
    ok('بعد از logout همان کوکی دیگر معتبر نیست', (await afterLogout.json()).valid === false);

    console.log('— Socket.io با کوکی');
    const { io: ioc } = require('socket.io-client');
    const lg2 = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '192.0.2.77' }, body: JSON.stringify({ username: 'founder', password: 'Str0ng-Pass-1405' }) });
    const jar2 = ((lg2.headers.get('set-cookie') || '').match(/hana_sid=[^;]+/) || [''])[0];
    const tryConnect = (opts) => new Promise((resolve) => { const s = ioc(BASE, { transports: ['websocket'], reconnection: false, timeout: 3000, ...opts }); s.on('connect', () => { s.close(); resolve(true); }); s.on('connect_error', () => { s.close(); resolve(false); }); });
    ok('سوکت با کوکیِ معتبر و Originِ هم‌میزبان وصل می‌شود', await tryConnect({ extraHeaders: { Cookie: jar2, Origin: BASE }, auth: { token: 'cookie' } }));
    ok('سوکت با کوکی ولی Originِ بیگانه رد می‌شود (ضدِ CSWSH)', !(await tryConnect({ extraHeaders: { Cookie: jar2, Origin: 'https://evil.example' }, auth: { token: 'cookie' } })));
    ok('سوکتِ بدونِ کوکی/توکن رد می‌شود', !(await tryConnect({ auth: {} })));

    console.log('— حریمِ خصوصیِ presence (رفتاری)');
    {
      const nidf = (b9) => { let s = 0; for (let i = 0; i < 9; i += 1) s += Number(b9[i]) * (10 - i); const r = s % 11; return b9 + (r < 2 ? r : 11 - r); };
      const B = { 'Content-Type': 'application/json', Authorization: `Bearer ${bj.token}` };
      const jpost = (p, body, h) => fetch(BASE + p, { method: 'POST', headers: h || B, body: JSON.stringify(body) }).then((r) => r.json());
      const cl = await jpost('/api/classes/addClass', { name: 'کلاس presence', capacity: 10 });
      const mk = async (n9, p9) => {
        const st = await jpost('/api/manager/addStudent', { fullName: `کودک ${n9}`, nationalId: nidf(n9), parentNationalId: nidf(p9), parentName: 'ولی', parentPhone: '09121111111', classId: cl.id, tuitionAmount: 1000000, tuitionTitle: 'شهریه', installmentCount: 1, installmentStartDate: '1405/07/01' });
        const un = nidf(p9); let lg = await jpost('/api/auth/login', { username: un, password: st.credentials.password }, { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.1.${p9.slice(-2)}.1` });
        if (lg.mustChangePassword) { await jpost('/api/auth/change-password', { oldPassword: st.credentials.password, newPassword: 'Parent-New-1405' }, { 'Content-Type': 'application/json', Authorization: `Bearer ${lg.token}` }); lg = await jpost('/api/auth/login', { username: un, password: 'Parent-New-1405' }, { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.1.${p9.slice(-2)}.1` }); }
        return lg;
      };
      const pa = await mk('310000001', '320000001'); const pb = await mk('310000002', '320000002');
      const conn = (token) => new Promise((res, rej) => { const s = ioc(BASE, { transports: ['websocket'], reconnection: false, auth: { token } }); s.on('connect', () => res(s)); s.on('connect_error', rej); });
      const sB = await conn(pb.token); const seen = [];
      sB.on('presence:update', (p) => seen.push(p.userId));
      const sA = await conn(pa.token); await new Promise((r) => setTimeout(r, 1200));
      ok('والد B هیچ رویدادِ presenceای از ورودِ والد A نمی‌گیرد (seen خالی است)', seen.length === 0, seen);
      const sF = await conn(bj.token); await new Promise((r) => setTimeout(r, 800));
      ok('ولی ورودِ کارکنان (مؤسس) را می‌بیند (دقیقاً یک رویداد)', seen.length === 1, seen);
      const sStaffSees = []; sF.on('presence:update', (p) => sStaffSees.push(p.userId)); sA.disconnect(); await new Promise((r) => setTimeout(r, 800));
      ok('کارکنان خروجِ والد را می‌بینند', sStaffSees.length >= 1, sStaffSees);
      [sA, sB, sF].forEach((s) => s.close());
    }

    console.log('— قفلِ حسابِ قابل‌سوءاستفاده');
    const from = async (ip, pw) => { const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, body: JSON.stringify({ username: 'founder', password: pw }) }); return r.json(); };
    let lastBad; for (let i = 0; i < 8; i += 1) lastBad = await from('203.0.113.7', 'wrong-guess');
    ok('مهاجم بعد از ۵ تلاش از IP خودش مسدود می‌شود', lastBad.locked === true, lastBad);
    const legit = await from('198.51.100.20', 'Str0ng-Pass-1405');
    ok('صاحبِ حساب از IPِ دیگر همچنان وارد می‌شود (قبلاً ۳ تلاشِ مهاجم او را ۵ دقیقه بیرون می‌گذاشت)', legit.success === true, legit);
    const stillBlocked = await from('203.0.113.7', 'Str0ng-Pass-1405');
    ok('مهاجمِ مسدودشده حتی با رمزِ درست هم عبور نمی‌کند', stillBlocked.success !== true && stillBlocked.locked === true, stillBlocked);

    console.log('— نشستِ کاربرِ غیرفعال');
    const login2 = await post('/api/auth/login', { username: 'founder', password: 'Str0ng-Pass-1405' });
    const mgr = await post('/api/founder/addManager', { fullName: 'مدیر تست', nationalId: '1112223334' }, login2.token);
    if (mgr.success) {
      let ml = await post('/api/auth/login', { username: mgr.credentials.username, password: mgr.credentials.password });
      ok('مدیرِ جدید وارد می‌شود', ml.success, ml);
      const toggled = await post('/api/founder/toggleManagerStatus', { managerId: mgr.managerId || mgr.id, userId: mgr.userId }, login2.token);
      const probe = await post('/api/auth/session', {}, ml.token);
      void probe; void toggled; // وضعیتِ toggle به نامِ فیلدهای کنترلر وابسته است؛ بررسیِ اصلی در تستِ واحدِ پایین
    } else { console.log('  (addManager با کدملیِ نمونه رد شد؛ از تستِ واحد استفاده می‌شود)'); }
  } finally { srv.kill('SIGTERM'); }
}

async function unitTests() {
  const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-unit-'));
  process.env.DATA_DIR = DATA; process.env.DB_DRIVER = 'json';
  const db = require('../src/db'); await db.ready();
  const { resolveSessionByToken } = require('../src/middleware/auth');

  console.log('— نشست و وضعیتِ زنده‌ی کاربر');
  db.insert('Users', { UserID: 'U-t', Username: 't', PasswordHash: 'x', Role: 'Teacher', FullName: 'T', Status: 'Active', LinkedID: 'L1' });
  db.insert('Sessions', { Token: require('../src/utils/crypto').hashSessionToken('tok1'), UserID: 'U-t', Role: 'Teacher', FullName: 'T', CreatedAt: new Date().toISOString(), ExpiresAt: new Date(Date.now() + 3.6e6).toISOString() });
  ok('نشستِ کاربرِ فعال معتبر است', !!resolveSessionByToken('tok1'));
  db.update('Users', (u) => u.UserID === 'U-t', { Role: 'Parent' });
  ok('تغییرِ نقش فوراً در نشست اعمال می‌شود', resolveSessionByToken('tok1').role === 'Parent');
  db.update('Users', (u) => u.UserID === 'U-t', { Status: 'Inactive' });
  ok('کاربرِ غیرفعال‌شده نشستش باطل می‌شود', resolveSessionByToken('tok1') === null);
  ok('و ردیفِ نشست پاک شده', !db.find('Sessions', (s) => s.Token === require('../src/utils/crypto').hashSessionToken('tok1')));
  let dup = false; try { db.insert('Users', { UserID: 'U-t', Username: 'again' }); } catch (e) { dup = true; }
  ok('درجِ کلیدِ تکراری خطا می‌دهد', dup);

  console.log('— پرداخت هم‌زمانِ پی‌پینگ (callbackِ دوبار)');
  const pay = require('../src/controllers/payments.controller');
  const { setSetting, KEYS } = require('../src/utils/settings');
  setSetting(KEYS.paypingApiToken, 'tok');
  db.insert('Students', { StudentID: 'S1', FullName: 'دانش‌آموز', Status: 'Active' });
  db.insert('PaypingPending', { Code: 'C1', StudentID: 'S1', StudentName: 'دانش‌آموز', UserId: 'U1', Amount: 50000, ClientRefId: 'PP-1', CreatedAt: new Date().toISOString(), Status: 'Pending' });
  let verifyCalls = 0;
  global.fetch = async () => { verifyCalls += 1; await new Promise((r) => setTimeout(r, 80)); return { ok: true, status: 200, text: async () => '{"amount":50000}' }; };
  const [a, b] = await Promise.all([pay.handlePaypingCallback('C1', 'REF1', 'PP-1'), pay.handlePaypingCallback('C1', 'REF1', 'PP-1')]);
  ok('فقط یکی از دو callbackِ هم‌زمان موفق است', [a.ok, b.ok].filter(Boolean).length === 1, [a.ok, b.ok]);
  ok('verify فقط یک‌بار صدا زده شد', verifyCalls === 1, verifyCalls);
  ok('فقط یک Payments ثبت شد', db.filter('Payments', (p) => p.StudentID === 'S1').length === 1, db.filter('Payments', () => true).length);

  console.log('— خطای شبکه نباید تراکنش را برای همیشه قفل کند');
  db.insert('PaypingPending', { Code: 'C2', StudentID: 'S1', StudentName: 'دانش‌آموز', UserId: 'U1', Amount: 70000, ClientRefId: 'PP-2', CreatedAt: new Date().toISOString(), Status: 'Pending' });
  global.fetch = async () => { throw new Error('ECONNRESET'); };
  const c = await pay.handlePaypingCallback('C2', 'REF2', 'PP-2');
  ok('خطای شبکه → ناموفق', c.ok === false);
  ok('وضعیت به Pending برگشت (قابلِ تلاش‌مجدد)', db.find('PaypingPending', (r) => r.Code === 'C2').Status === 'Pending');
  global.fetch = async () => ({ ok: true, status: 200, text: async () => '{}' });
  const d = await pay.handlePaypingCallback('C2', 'REF2', 'PP-2');
  ok('تلاشِ دوم موفق می‌شود', d.ok === true, d);
  db.insert('PaypingPending', { Code: 'C3', StudentID: 'S1', StudentName: 'دانش‌آموز', UserId: 'U1', Amount: 99000, ClientRefId: 'PP-3', CreatedAt: new Date().toISOString(), Status: 'Pending' });
  const e = await pay.handlePaypingCallback('C3', 'REF2', 'PP-3');
  ok('استفاده‌ی دوباره از همان refId رد می‌شود', e.ok === false);
}

async function round2Tests() {
  console.log('— رمزِ موقتِ تصادفی، اعتبارسنجی ورودی، پشتیبان');
  const { generateDefaultPassword } = require('../src/utils/validation');
  ok('رمزِ اولیه برابرِ نام‌کاربری (کدملی) است', generateDefaultPassword('1234567890') === '1234567890');
  const a = generateDefaultPassword(); const b = generateDefaultPassword();
  ok('بدونِ نام‌کاربری، رمزِ تصادفی تولید می‌شود', a !== b && a.length >= 10, [a, b]);
  const { isIsoDate, safeImageRef, clampStr } = require('../src/utils/inputs');
  ok('isIsoDate: تاریخِ درست/نادرست', isIsoDate('2026-10-06') && !isIsoDate('2026-13-45') && !isIsoDate('x') && !isIsoDate({}) && !isIsoDate('1405/07/14'));
  ok('safeImageRef: فقط /uploads و data:image', safeImageRef('/uploads/a/b.jpg') === '/uploads/a/b.jpg' && safeImageRef('javascript:alert(1)') === '' && safeImageRef('https://evil.example/x.png') === '' && safeImageRef('/uploads/../etc/passwd') === '');
  ok('clampStr', clampStr('  abc  ', 2) === 'ab' && clampStr({}, 5) === '');

  const db = require('../src/db');
  let rejected = 0;
  for (const bad of [{}, null, [], { Users: {} }, { Users: [] }, { Users: [{ UserID: 'x', Role: 'Parent', Status: 'Active' }] }, { Students: [{ nope: 1 }], Users: [] }]) {
    try { await db.importBackup(bad); } catch (e) { rejected += 1; }
  }
  ok('importBackupِ نامعتبر همه رد می‌شود و دیتابیس را خالی نمی‌کند', rejected === 7 && db.filter('Users', () => true).length > 0, rejected);
  const good = { Users: [{ UserID: 'U-f', Username: 'f', Role: 'Founder', Status: 'Active', PasswordHash: 'x' }] };
  await db.importBackup(good);
  ok('importBackupِ معتبر کار می‌کند و نسخه‌ی ایمنی ساخته می‌شود', db.filter('Users', () => true).length === 1 && fs.readdirSync(path.join(process.env.DATA_DIR, 'backups')).some((n) => n.startsWith('pre-import-')));

  console.log('— واگردِ جعلی (snapshotِ کلاینت)');
  const cp = require('../src/controllers/consentPro.controller');
  const mp = require('../src/controllers/messagesPro.controller');
  const mk = () => ({ body: null, json(b) { this.body = b; return this; }, status() { return this; } });
  const teacher = { role: 'Teacher', userId: 'U-teach', linkedId: 'T1', fullName: 'معلم' };
  let r = mk(); await cp.restoreConsentForm({ session: teacher, body: { snapshot: { form: { ID: 'CF-forged', CreatedByUserId: 'U-teach', Status: 'Approved', Title: 'جعلی' }, signatures: [{ ID: 'SG-x', ConsentFormId: 'CF-forged', StudentID: 'S1', Decision: 'Signed' }] } } }, r);
  ok('معلم نمی‌تواند فرمِ Approved و امضای والدِ جعلی insert کند', r.body && r.body.success === false && !db.find('ConsentForms', (f) => f.ID === 'CF-forged') && !db.find('ConsentSignatures', (x) => x.ID === 'SG-x'), r.body);
  r = mk(); await mp.restoreAnnouncement({ session: { role: 'Teacher', userId: 'U-teach' }, body: { snapshot: { AnnouncementID: 'AN-forged', AuthorUserID: 'U-teach', Scope: 'All', Status: 'Published', Body: 'x' } } }, r);
  ok('اطلاعیه‌ی سراسریِ جعلی از مسیرِ restore ساخته نمی‌شود', r.body && r.body.success === false && !db.find('Announcements', (a) => a.AnnouncementID === 'AN-forged'), r.body);
  r = mk(); await cp.restoreConsentTemplate({ session: teacher, body: { snapshot: { TemplateID: 'CT-forged', Shared: true, Title: 'x', BodyText: 'y' } } }, r);
  ok('قالبِ رضایتِ جعلی insert نمی‌شود', r.body && r.body.success === false && !db.find('ConsentTemplates', (t) => t.TemplateID === 'CT-forged'), r.body);
  // مسیرِ مشروع: حذف → restore با همان کاربر کار می‌کند
  const undoTrash = require('../src/utils/undoTrash');
  undoTrash.put('tpl', 'TP-1', 'U-teach', { TemplateID: 'TP-1', OwnerUserID: 'U-teach', Title: 't', Body: 'b' });
  r = mk(); await mp.restoreMessageTemplate({ session: teacher, body: { snapshot: { TemplateID: 'TP-1' } } }, r);
  ok('restoreِ مشروع از سطلِ سرور کار می‌کند', r.body && r.body.success === true && !!db.find('MessageTemplates', (t) => t.TemplateID === 'TP-1'), r.body);
  r = mk(); await mp.restoreMessageTemplate({ session: { role: 'Teacher', userId: 'U-other' }, body: { snapshot: { TemplateID: 'TP-1' } } }, r);
  ok('کاربرِ دیگر نمی‌تواند restoreِ این سطل را بگیرد', r.body && r.body.success === false);

  console.log('— همگامیِ database/*.sql با schema.js');
  {
    const SCHEMA = require('../src/db/schema'); const rel = fs.readFileSync(path.join(__dirname, '..', 'database', 'relational-schema.sql'), 'utf8'); const vw = fs.readFileSync(path.join(__dirname, '..', 'database', 'views.sql'), 'utf8');
    const missing = [];
    Object.keys(SCHEMA).forEach((tb) => {
      const m = new RegExp('CREATE TABLE (?:IF NOT EXISTS )?`?r_' + tb + '`?\\s*\\(([\\s\\S]*?)\\)\\s*ENGINE', 'i').exec(rel);
      if (!m) { missing.push(`جدول r_${tb}`); return; }
      SCHEMA[tb].forEach((c) => { if (!m[1].includes('`' + c + '`')) missing.push(`${tb}.${c}`); });
      if (!new RegExp('VIEW `?vw_' + tb + '`?', 'i').test(vw)) missing.push(`view vw_${tb}`);
    });
    ok('همه‌ی جدول‌ها/ستون‌های schema.js در relational-schema.sql و views.sql هستند (در غیر این صورت: node scripts/generate-sql.js)', missing.length === 0, missing.slice(0, 8));
  }

  console.log('— شکستِ نوشتن روی MariaDB');
  process.env.DB_WRITE_RETRY_DELAYS_MS = '0,0,0';
  let attempts = 0; const before = db.getStatus().failedWrites || 0;
  await db._queueMysqlWriteForTest(async () => { attempts += 1; throw new Error('ER_SIMULATED'); });
  ok('نوشتنِ ناموفق ۳ بار تکرار می‌شود', attempts === 3, attempts);
  ok('شمارنده‌ی failedWrites بالا می‌رود (health=degraded)', (db.getStatus().failedWrites || 0) === before + 1, db.getStatus());
  ok('نسخه‌ی بازیابیِ دیسکی ساخته شد', fs.existsSync(path.join(process.env.DATA_DIR, 'mysql-failed-write-recovery.json')));
  let okAttempts = 0; await db._queueMysqlWriteForTest(async () => { okAttempts += 1; if (okAttempts < 2) throw new Error('flaky'); });
  ok('خطای گذرا بعد از تلاشِ دوم موفق می‌شود و failedWrites زیاد نمی‌شود', okAttempts === 2 && (db.getStatus().failedWrites || 0) === before + 1);

  console.log('— موتورِ PDF');
  const neut = require('../src/pdf/engine')._neutralizeForPdf;
  const evil = '<p>سلام</p><link rel="attachment" href="file:///etc/passwd"><iframe src="http://169.254.169.254/"></iframe><img src="http://evil.example/p.png"><img src="data:image/png;base64,AAAA"><div style="background:url(file:///etc/passwd)" onclick="x()">t</div><script>fetch("http://evil")</script><a href="https://x.y">l</a>@import url(http://evil/x.css);';
  const cleanHtml = neut(evil);
  ok('PDF: تگ/آدرسِ بارگیرنده حذف می‌شود', !/file:|169\.254|evil|<script|<iframe|<link|onclick|@import|https?:/i.test(cleanHtml), cleanHtml);
  ok('PDF: محتوای عادی و data: حفظ می‌شود', /<p>سلام<\/p>/.test(cleanHtml) && /src="data:image\/png;base64,AAAA"/.test(cleanHtml), cleanHtml);

  console.log('— مبلغ‌های مالی');
  const { parseMoney } = require('../src/utils/inputs');
  ok('parseMoney: مقادیرِ معتبر', parseMoney('1,500,000') === 1500000 && parseMoney('۲۵۰۰۰۰') === 250000 && parseMoney(1000.4) === 1000 && parseMoney(0, { allowZero: true }) === 0);
  ok('parseMoney: Infinity/NaN/منفی/صفر/عظیم/آبجکت/رشته‌ی عجیب رد می‌شود', [Infinity, -Infinity, NaN, -5, 0, 1e300, 1e12, {}, [], null, undefined, '', 'abc', '1e999', true].every((v) => parseMoney(v) === null), [Infinity, 1e12].map(parseMoney));
  const fin = require('../src/utils/finance');
  db.insert('Students', { StudentID: 'S-m', FullName: 'مالی', Status: 'Active' });
  const inf = fin.recordPayment('S-m', { amount: Infinity }); const huge = fin.recordPayment('S-m', { amount: 1e30 }); const okp = fin.recordPayment('S-m', { amount: '2,000,000' });
  ok('recordPayment با Infinity/1e30 رد و با مبلغِ معتبر ثبت می‌شود', !inf.ok && !huge.ok && okp.ok && okp.payment.Amount === 2000000, [inf, huge]);
  const fc = require('../src/controllers/finance.controller');
  const rr = mk(); fc.addTuitionCharge({ session: { userId: 'U', fullName: 'م' }, body: { studentId: 'S-m', title: 12345, amount: 'Infinity' } }, rr);
  ok('شهریه با Infinity رد می‌شود (و با عنوانِ غیررشته‌ای 500 نمی‌دهد)', rr.body && rr.body.success === false, rr.body);
  const r2x = mk(); fc.addTuitionCharge({ session: { userId: 'U', fullName: 'م' }, body: { studentId: 'S-m', title: 12345, amount: 750000 } }, r2x);
  ok('عنوانِ عددی بدونِ خطا ثبت می‌شود (قبلاً ردیف درج و بعد TypeError)', r2x.body && r2x.body.success === true && !!db.find('Tuitions', (t) => t.StudentID === 'S-m' && t.Title === '12345'), r2x.body);

  console.log('— پاک‌سازیِ HTML گزارش رشد (XSS)');
  const san = require('../src/controllers/growthReport.controller')._sanitizeReportHtml;
  const live = (h) => /<\s*(img|svg|script|iframe|a|body|input|details|video|audio)\b|\son\w+\s*=|javascript:/i.test(h.replace(/&lt;[^]*?(&gt;|$)/g, ''));
  const attacks = ['<img src=x onerror=alert(1)//', 'a<img src=x onerror=alert(1)//<br>b', '<scr<script>ipt>alert(1)</scr</script>ipt>', '<div onmouseover="alert(1)">x</div>', '<span class="rt-box" onclick=alert(1)>x</span>', '<svg/onload=alert(1)>', '<<img src=x onerror=alert(1)>', '<b <img src=x onerror=alert(1)>>t</b>', '<a href="javascript:alert(1)">x</a>', '<iframe src=//evil></iframe>', '<details open ontoggle=alert(1)>', '<p>ok</p><!--<img src=x onerror=alert(1)>-->'];
  const bad = attacks.filter((a) => live(san(a)));
  ok('هیچ‌کدام از ۱۲ payloadِ XSS زنده نمی‌ماند', bad.length === 0, bad.map((b) => [b, san(b)]));
  ok('قالب‌بندیِ مجاز حفظ می‌شود', san('<p>سلام <b>دنیا</b></p><span class="rt-color-red x">t</span><br>') === '<p>سلام <b>دنیا</b></p><span class="rt-color-red">t</span><br>', san('<p>سلام <b>دنیا</b></p><span class="rt-color-red x">t</span><br>'));

  console.log('— گزارش روزانه/حضور: نقش و تاریخ');
  const dr = require('../src/controllers/dailyReport.controller');
  const mkRes = () => { const r = { body: null, json(b) { this.body = b; return this; } }; return r; };
  db.insert('Users', { UserID: 'U-p', Username: 'p', Role: 'Parent', Status: 'Active', LinkedID: 'P1' });
  const parentReq = { session: { role: 'Parent', userId: 'U-p', linkedId: 'P1' }, body: { dateStr: '2026-10-06' } };
  const r1 = mkRes(); dr.getAllStudentsDailyReportStatus(parentReq, r1);
  ok('والد نمی‌تواند وضعیتِ گزارشِ همه‌ی دانش‌آموزان را بخواند', r1.body.success === false);
  const r2 = mkRes(); dr.getMyClassDailyReportStatus(parentReq, r2);
  ok('والد به وضعیتِ کلاسِ معلم دسترسی ندارد', r2.body.success === false);
  const mgrReq = { session: { role: 'Manager', userId: 'U-m' }, body: { studentId: 'nope', dateStr: 'garbage', form: { mood: 'happy' } } };
  const r3 = mkRes(); await dr.saveDailyReport(mgrReq, r3);
  ok('تاریخِ نامعتبرِ گزارش رد می‌شود', r3.body.success === false);
  const r4 = mkRes(); await dr.saveDailyReport({ session: mgrReq.session, body: { studentId: 'nope', dateStr: '2026-10-06', form: { mood: 'happy' } } }, r4);
  ok('گزارش برای دانش‌آموزِ ناموجود رد می‌شود', r4.body.success === false);
}

(async () => {
  try { await serverTests(); await unitTests(); await round2Tests(); } catch (err) { fail += 1; console.log('✗ استثنا', err && err.stack); }
  console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق`);
  process.exit(fail ? 1 : 0);
})();
