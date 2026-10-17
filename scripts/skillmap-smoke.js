/**
 * تستِ دودِ «نقشه‌ی پیش‌نیازِ مهارت» — سرور را روی دیتابیسِ موقت بالا می‌آورد و مسیرِ کامل را با نقش‌های واقعی می‌زند.
 *   اجرا:  npm run test:skillmap:smoke   (یا node scripts/skillmap-smoke.js)
 */
const { spawn } = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
const PORT = 3900 + Math.floor(Math.random() * 90), BASE = `http://127.0.0.1:${PORT}`, DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-sm-'));
let passed = 0, failed = 0; const changed = {};
const nid = (b) => { let s = 0; for (let i = 0; i < 9; i += 1) s += Number(b[i]) * (10 - i); const r = s % 11; return b + (r < 2 ? r : 11 - r); };
async function call(p, body, token) {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) });
  let j; try { j = await r.json(); } catch (e) { j = { success: false, message: `HTTP ${r.status}` }; } j.__status = r.status; return j;
}
const check = (n, c, x) => { if (c) { passed += 1; console.log(`  ✓ ${n}`); } else { failed += 1; console.log(`  ✗ ${n} ${x ? JSON.stringify(x).slice(0, 300) : ''}`); } };
async function login(u, p) {
  const pw = changed[u] || p; let r = await call('/api/auth/login', { username: u, password: pw });
  if (r.success && r.mustChangePassword) { const np = `${p}-Changed1`; await call('/api/auth/change-password', { oldPassword: pw, newPassword: np }, r.token); changed[u] = np; r = await call('/api/auth/login', { username: u, password: np }); }
  return r.token;
}
(async () => {
  const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Preschool@1404' }, cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 40; i += 1) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* */ } await new Promise((r) => setTimeout(r, 250)); }
  try {
    console.log('— داده‌ی نمونه');
    const F = await login('founder', 'Preschool@1404'); check('ورود مؤسس', !!F);
    const cls = await call('/api/classes/addClass', { name: 'کلاس مونته‌سوری', capacity: 12 }, F);
    const T = nid('123456789'), S = nid('222333444'), P = nid('555666777');
    const tch = await call('/api/manager/addTeacher', { fullName: 'معلم تست', nationalId: T, phone: '09120000000', classId: cls.id }, F); check('ثبت معلم', tch.success, tch);
    const st = await call('/api/manager/addStudent', { fullName: 'سارا تست', nationalId: S, parentNationalId: P, parentName: 'ولی تست', parentPhone: '09121111111', classId: cls.id, tuitionAmount: 1000000 }, F); check('ثبت دانش‌آموز', st.success, st);
    const sid = ((await call('/api/manager/getStudentsList', {}, F)).students.find((x) => x.fullName === 'سارا تست') || {}).id;
    const TT = await login(T, tch.credentials && tch.credentials.password), PT = await login(P, st.credentials.password);
    check('ورود معلم و ولی', !!TT && !!PT);

    console.log('— گراف و نقشه');
    const g = await call('/api/skillmap/getSkillGraph', {}, TT); check('گراف ۱۶ مهارتی با برچسبِ فارسی', g.success && g.nodes.length === 16 && g.nodes.every((n) => n.label && n.label !== n.key), g.nodes && g.nodes[0]);
    let m = await call('/api/skillmap/getStudentSkillMap', { studentId: sid }, TT);
    check('کودکِ تازه: pl_pour آماده و la_letters قفل', m.success && m.nodes.find((n) => n.key === 'pl_pour').state === 'Ready' && m.nodes.find((n) => n.key === 'la_letters').state === 'Locked' && m.canEdit === true, m.summary);
    check('سه «ارائه‌ی بعدی»', m.next.length === 3);

    console.log('— ثبتِ وضعیت ← تاریخچه ← بازمحاسبه');
    check('Practicing ثبت شد', (await call('/api/growth/updateSkillStatus', { studentId: sid, skillKey: 'pl_pour', status: 'Practicing' }, TT)).success);
    check('Mastered ثبت شد', (await call('/api/growth/updateSkillStatus', { studentId: sid, skillKey: 'pl_pour', status: 'Mastered' }, TT)).success);
    check('ثبتِ بدونِ تغییر، رویداد نمی‌سازد', (await call('/api/growth/updateSkillStatus', { studentId: sid, skillKey: 'pl_pour', status: 'Mastered' }, TT)).success);
    m = await call('/api/skillmap/getStudentSkillMap', { studentId: sid }, TT);
    check('pl_button حالا آماده است', m.nodes.find((n) => n.key === 'pl_button').state === 'Ready' && m.summary.mastered === 1, m.summary);
    const h = await call('/api/skillmap/getSkillHistory', { studentId: sid }, TT);
    check('تاریخچه: ۲ رویداد با تاریخِ شمسی', h.success && h.events.length === 2 && !!h.events[0].dateJ && h.daysToMaster.pl_pour === 0, h);
    const cm = await call('/api/skillmap/getClassSkillMap', {}, TT); check('نقشه‌ی کلاسِ معلم', cm.success && cm.students.length === 1 && cm.students[0].id === sid, cm);
    const cmF = await call('/api/skillmap/getClassSkillMap', { classId: cls.id }, F); check('نقشه‌ی کلاس برای مؤسس (با classId)', cmF.success && cmF.students.length === 1, cmF);

    console.log('— دسترسی‌ها');
    const pm = await call('/api/skillmap/getStudentSkillMap', { studentId: sid }, PT); check('ولی فرزندش را می‌بیند (فقط‌خواندنی + نکته‌ی خانه)', pm.success && pm.canEdit === false && pm.next.every((x) => 'homeTip' in x), pm);
    check('ولی به نقشه‌ی کلاس دسترسی ندارد', (await call('/api/skillmap/getClassSkillMap', { classId: cls.id }, PT)).__status === 403);
    check('معلم نمی‌تواند پیش‌نیاز را ویرایش کند', (await call('/api/skillmap/savePrereqs', { edges: g.nodes.flatMap((n) => n.req.map((r) => ({ key: n.key, req: r, kind: 'req' }))) }, TT)).__status === 403);
    check('بدونِ توکن رد می‌شود', [401, 403].includes((await call('/api/skillmap/getSkillGraph', {})).__status));

    console.log('— ویرایشِ پیش‌نیاز (مؤسس)');
    const E = g.nodes.flatMap((n) => [...n.req.map((r) => ({ key: n.key, req: r, kind: 'req' })), ...n.soft.map((r) => ({ key: n.key, req: r, kind: 'soft' }))]);
    check('رد چرخه', /چرخه/.test((await call('/api/skillmap/savePrereqs', { edges: E.concat([{ key: 'pl_pour', req: 'pl_care', kind: 'req' }]) }, F)).message || ''));
    const E2 = E.filter((e) => !(e.key === 'ma_number' && e.req === 'ma_count')).concat([{ key: 'ma_number', req: 'pl_pour', kind: 'req' }]);
    check('ذخیره‌ی پیش‌نیازِ سفارشی', (await call('/api/skillmap/savePrereqs', { edges: E2 }, F)).success);
    m = await call('/api/skillmap/getStudentSkillMap', { studentId: sid }, TT);
    check('اثرِ فوری: ma_number چون pl_pour تسلط یافته، آماده شد', m.nodes.find((n) => n.key === 'ma_number').state === 'Ready');
    { const lg = await call('/api/founder/getFounderLogs', { category: 'growth', limit: 20, offset: 0 }, F); check('لاگِ سیستم: ویرایشِ پیش‌نیاز ثبت شد', lg.success && JSON.stringify(lg).includes('ویرایشِ پیش‌نیازهای نقشه‌ی مهارت'), lg); }
    check('بازنشانی به پیش‌فرض', (await call('/api/skillmap/resetPrereqs', {}, F)).success && (await call('/api/skillmap/getSkillGraph', {}, F)).custom === false);

    console.log('— اتصال به پنل');
    const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    check('panel.html اسکریپت را لود می‌کند', read('public/panel.html').includes('/js/panel-skillmap.js'));
    check('سرویس‌ورکر فایل را کش می‌کند', read('public/sw.js').includes('/js/panel-skillmap.js'));
    check('منوی معلم/مدیر/ولی', (read('public/js/panel.js').match(/key: 'skillmap'/g) || []).length === 3);
    const js = await fetch(`${BASE}/js/panel-skillmap.js`); check('فایل از سرور سرو می‌شود (UTF-8)', js.ok && /charset=utf-8/i.test(js.headers.get('content-type') || '') && (await js.text()).includes('ROUTES.skillmap'));
  } catch (e) { failed += 1; console.log('✗ خطای غیرمنتظره:', e.message); }
  srv.kill(); console.log(`\n${failed ? '❌' : '✅'} ${passed} موفق، ${failed} ناموفق`); if (failed) console.log(log.slice(-1500)); process.exit(failed ? 1 : 0);
})();
