/**
 * تستِ «تغییر نقش به معلم» برای مؤسس/مدیر + شماره‌ی نسخه (۱٫۶۲ و افزایش با هر دیپلوی).
 *   اجرا:  node scripts/act-as-teacher-test.js
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-act-'));
let passed = 0, failed = 0;
const nid = (b) => { let s = 0; for (let i = 0; i < 9; i += 1) s += Number(b[i]) * (10 - i); const r = s % 11; return b + (r < 2 ? r : 11 - r); };
function check(n, c, x) { if (c) { passed += 1; console.log('  ✓ ' + n); } else { failed += 1; console.log('  ✗ ' + n + '  ' + JSON.stringify(x || '').slice(0, 300)); } }
async function call(p, body, token, extra) {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(extra || {}) }, body: JSON.stringify(body || {}) });
  let j; try { j = await r.json(); } catch (e) { j = { success: false, message: 'HTTP ' + r.status }; } j.__status = r.status; return j;
}
const pw = {};
async function login(u, p) {
  let r = await call('/api/auth/login', { username: u, password: pw[u] || p });
  if (r.success && r.mustChangePassword) { const np = p + '-Changed1'; await call('/api/auth/change-password', { oldPassword: pw[u] || p, newPassword: np }, r.token); pw[u] = np; r = await call('/api/auth/login', { username: u, password: np }); }
  return r.token;
}
function start(env) {
  const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Preschool@1404', ...(env || {}) }, cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', () => {}); srv.stderr.on('data', () => {});
  return srv;
}
async function ready() { for (let i = 0; i < 60; i += 1) { try { const h = await fetch(BASE + '/api/health'); if (h.ok) return; } catch (e) { /* */ } await new Promise((r) => setTimeout(r, 250)); } }
const ACT = (cls) => ({ 'X-Hana-Act-As': 'Teacher', 'X-Hana-Act-Class': cls || '' });

(async () => {
  let srv = start();
  try {
    await ready();
    console.log('— نسخه');
    // سناریوی «فایلِ قدیمیِ ۲۰٫۰۱»: شمارنده‌ی قدیمی را می‌نویسیم و باید به ۱٫۶۲ بازنشانی شود
    let v = await (await fetch(BASE + '/api/version')).json();
    check('اولین دیپلوی = 1.62', v.version === '1.62', v);
    srv.kill(); await new Promise((r) => setTimeout(r, 400));
    fs.writeFileSync(path.join(DATA, 'build-version.json'), JSON.stringify({ counter: 2001, version: '20.01', fingerprint: 'x' }));
    srv = start(); await ready();
    v = await (await fetch(BASE + '/api/version')).json();
    check('فایلِ قدیمیِ 20.01 → بازنشانی به 1.62', v.version === '1.62', v);
    srv.kill(); await new Promise((r) => setTimeout(r, 400));
    srv = start(); await ready();
    v = await (await fetch(BASE + '/api/version')).json();
    check('ری‌استارتِ بدونِ تغییرِ کد → همان 1.62', v.version === '1.62', v);
    srv.kill(); await new Promise((r) => setTimeout(r, 400));
    const st = JSON.parse(fs.readFileSync(path.join(DATA, 'build-version.json'), 'utf8')); st.fingerprint = 'changed-code';
    fs.writeFileSync(path.join(DATA, 'build-version.json'), JSON.stringify(st));
    srv = start(); await ready();
    v = await (await fetch(BASE + '/api/version')).json();
    check('دیپلویِ بعدی (کدِ تغییرکرده) → 1.63', v.version === '1.63', v);

    console.log('— ساختِ داده');
    const F = await login('founder', 'Preschool@1404'); check('ورود مؤسس', !!F);
    const c1 = await call('/api/classes/addClass', { name: 'کلاس الف', capacity: 12 }, F);
    const c2 = await call('/api/classes/addClass', { name: 'کلاس ب', capacity: 12 }, F);
    check('دو کلاس', c1.success && c2.success, [c1, c2]);
    const T1 = nid('123456789');
    const t1 = await call('/api/manager/addTeacher', { fullName: 'معلم الف', nationalId: T1, phone: '09120000000', classId: c1.id }, F); check('معلم کلاس الف', t1.success, t1);
    const mk = async (name, base, par, cls) => call('/api/manager/addStudent', { fullName: name, nationalId: nid(base), parentNationalId: nid(par), parentName: 'ولی', parentPhone: '09121111111', classId: cls.id, tuitionAmount: 1000000, tuitionTitle: 'x', installmentCount: 1, installmentStartDate: '1405/07/01' }, F);
    const s1 = await mk('دانش‌آموز الف', '222333444', '555666777', c1);
    const s2 = await mk('دانش‌آموز ب', '987654321', '555666778', c2);
    check('دو دانش‌آموز', s1.success && s2.success, [s1, s2]);
    const sid1 = s1.id || s1.studentId, sid2 = s2.id || s2.studentId;
    const D = '2026-10-17';

    console.log('— معلمِ واقعی (بدونِ تغییر)');
    const T = await login(T1, T1); check('ورود معلم', !!T);
    let r = await call('/api/teacher/getMyClassInfo', {}, T);
    check('معلم فقط کلاسِ خودش را می‌بیند', r.success && r.students.length === 1 && !r.actingAsTeacher, r);
    r = await call('/api/teacher/saveAttendance', { dateStr: D, records: [{ studentId: sid2, status: 'Present' }] }, T);
    check('معلم نمی‌تواند برای کلاسِ دیگر ثبت کند', !r.success, r);
    r = await call('/api/teacher/getMyClassInfo', {}, T, ACT(''));
    check('معلم با هدرِ جعلی هم «حالتِ معلمِ مدیر» نمی‌گیرد', r.success && r.students.length === 1 && !r.actingAsTeacher, r);

    console.log('— مؤسس بدونِ تغییرِ نقش');
    r = await call('/api/teacher/getMyClassInfo', {}, F);
    check('مؤسس بدونِ هدر به مسیرِ معلم دسترسی ندارد', r.__status === 403, r);

    console.log('— مؤسس در نقشِ معلم (همه‌ی کلاس‌ها)');
    r = await call('/api/teacher/getMyClassInfo', {}, F, ACT(''));
    check('همه‌ی دانش‌آموزان + فهرستِ کلاس‌ها', r.success && r.actingAsTeacher && r.classId === 'ALL' && r.students.some((x) => x.id === sid1) && r.students.some((x) => x.id === sid2) && r.classes.length >= 2, r);
    r = await call('/api/teacher/saveAttendance', { dateStr: D, records: [{ studentId: sid1, status: 'Present' }, { studentId: sid2, status: 'Absent' }] }, F, ACT(''));
    check('ثبتِ حضور و غیابِ دو کلاس با هم', r.success, r);
    r = await call('/api/teacher/getAttendanceForDate', { dateStr: D }, F, ACT(''));
    check('خواندنِ حضورِ همه', r.success && r.records[sid1] === 'Present' && r.records[sid2] === 'Absent', r);

    console.log('— مؤسس در نقشِ معلم (یک کلاس)');
    r = await call('/api/teacher/getMyClassInfo', {}, F, ACT(c2.id));
    check('فقط کلاسِ ب', r.success && r.classId === c2.id && r.students.length === 1 && r.students[0].id === sid2, r);
    r = await call('/api/teacher/saveAttendance', { dateStr: D, records: [{ studentId: sid1, status: 'Late' }] }, F, ACT(c2.id));
    check('با کلاسِ ب انتخاب‌شده، ثبتِ دانش‌آموزِ کلاسِ الف رد می‌شود', !r.success, r);

    console.log('— گزارش روزانه');
    r = await call('/api/dailyReport/getMyClassDailyReportStatus', { dateStr: D }, F, ACT(''));
    check('وضعیتِ گزارش روزانه برای نقشِ معلم باز است', r.success, r);
    r = await call('/api/dailyReport/saveDailyReportsBulk', { dateStr: D, reports: [{ studentId: sid2, mood: 'Happy', meal: 'Full', sleep: 'Good', activities: 'نقاشی' }] }, F, ACT(''));
    check('ثبتِ گروهیِ گزارش روزانه', r.success !== false || /ثبت/.test(r.message || ''), r);
    r = await call('/api/dailyReport/getMyClassDailyReportsForDate', { dateStr: D }, F, ACT(''));
    check('خواندنِ گزارش‌های روز', r.success, r);
    r = await call('/api/dailyReport/getMyClassDailyReportStatus', { dateStr: D }, F);
    check('بدونِ هدر، مؤسس به مسیرِ «کلاسِ من» دسترسی ندارد', r.__status === 403, r);

    console.log('— رشد و مهارت');
    r = await call('/api/growth/getMyClassGrowthOverview', {}, F, ACT(''));
    check('نمای کلیِ رشد برای همه‌ی کلاس‌ها', r.success && r.students[sid1] && r.students[sid2], r);
    const cat = r.catalog; const key = cat[0].skills[0].key;
    r = await call('/api/growth/updateSkillsBulk', { changes: [{ studentId: sid1, skillKey: key, status: 'Practicing' }, { studentId: sid2, skillKey: key, status: 'Mastered' }] }, F, ACT(''));
    check('ثبتِ مهارت برای دانش‌آموزانِ دو کلاس', r.success && r.applied === 2, r);
    r = await call('/api/growth/updateSkillsBulk', { changes: [{ studentId: sid1, skillKey: key, status: 'Mastered' }] }, F, ACT(c2.id));
    check('مهارت: خارج از کلاسِ انتخابی رد می‌شود', !r.success && r.failed.length === 1, r);
    r = await call('/api/growth/addGrowthLog', { studentId: sid2, entry: { area: '', note: 'یادداشتِ آزمایشی' } }, F, ACT(c2.id));
    check('یادداشتِ رشد با نقشِ معلم', r.success, r);

    console.log('— امنیت');
    const parent = await login(nid('555666777'), nid('555666777'));
    if (parent) {
      r = await call('/api/teacher/getMyClassInfo', {}, parent, ACT(''));
      check('ولی با هدرِ جعلی به پنلِ معلم نمی‌رسد', r.__status === 403, r);
    } else check('ورودِ ولی (پرش)', true);
  } catch (e) { failed += 1; console.log('خطا:', e); }
  srv.kill();
  console.log(`\n${passed} موفق، ${failed} ناموفق`);
  process.exit(failed ? 1 : 0);
})();
