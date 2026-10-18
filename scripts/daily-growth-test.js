/**
 * تستِ گزارشِ روزانه‌ی گروهی + پیشنهادِ رشد از گزارش (معلم و مؤسس/مدیر در حالتِ معلم).
 *   اجرا:  node scripts/daily-growth-test.js
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 4100 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-dg-'));
let passed = 0, failed = 0;
const nid = (b) => { let s = 0; for (let i = 0; i < 9; i += 1) s += Number(b[i]) * (10 - i); const r = s % 11; return b + (r < 2 ? r : 11 - r); };
function check(n, c, x) { if (c) { passed += 1; console.log('  ✓ ' + n); } else { failed += 1; console.log('  ✗ ' + n + '  ' + JSON.stringify(x || '').slice(0, 400)); } }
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
function start() {
  const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Preschool@1404', ANTHROPIC_API_KEY: '' }, cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', () => {}); srv.stderr.on('data', () => {});
  return srv;
}
async function ready() { for (let i = 0; i < 60; i += 1) { try { const h = await fetch(BASE + '/api/health'); if (h.ok) return; } catch (e) { /* */ } await new Promise((r) => setTimeout(r, 250)); } }
const ACT = (cls) => ({ 'X-Hana-Act-As': 'Teacher', 'X-Hana-Act-Class': cls || '' });

(async () => {
  const srv = start();
  try {
    await ready();
    const F = await login('founder', 'Preschool@1404'); check('ورود مؤسس', !!F);
    const c1 = await call('/api/classes/addClass', { name: 'کلاس الف', capacity: 12 }, F);
    const c2 = await call('/api/classes/addClass', { name: 'کلاس ب', capacity: 12 }, F);
    const TN = nid('123456789');
    const t1 = await call('/api/manager/addTeacher', { fullName: 'معلم الف', nationalId: TN, phone: '09120000000', classId: c1.id }, F);
    check('ساختِ کلاس و معلم', c1.success && c2.success && t1.success, [c1, t1]);
    const mk = (name, base, par, cls) => call('/api/manager/addStudent', { fullName: name, nationalId: nid(base), parentNationalId: nid(par), parentName: 'ولی', parentPhone: '09121111111', classId: cls.id, tuitionAmount: 1000000, tuitionTitle: 'x', installmentCount: 1, installmentStartDate: '1405/07/01' }, F);
    const names = ['سارا احمدی', 'علی رضایی', 'مهسا کریمی', 'آرین موسوی'];
    const ids = [];
    for (let i = 0; i < names.length; i += 1) { const r = await mk(names[i], '22233344' + i + '0'.slice(0, 0), '55566677' + i, c1); ids.push(r.id || r.studentId); }
    const other = await mk('دانش‌آموز کلاس ب', '987654321', '555666778', c2); const otherId = other.id || other.studentId;
    check('پنج دانش‌آموز', ids.every(Boolean) && !!otherId, ids);
    await call('/api/systemSettings/saveSystemSettings', { dailyReportsEnabled: true }, F);
    const T = await login(TN, TN); check('ورود معلم', !!T);

    const D = '2026-10-18';
    console.log('— ثبتِ گروهی + نویسنده‌ی هوشمند (معلم)');
    // همه فعالیت و یادداشتِ یکسان (همان کاری که فرمِ گروهی انجام می‌دهد)
    const entries = ids.map((id) => ({ studentId: id, mood: 'Happy', meal: 'Full', activities: 'نقاشی، حروف و اعداد', skillsNotes: 'تمرکزِ خوب، همکاری با دوستان' }));
    const sm = await call('/api/dailyReport/composeSmartReports', { dateStr: D, entries, variant: 0 }, T);
    check('نویسنده‌ی هوشمند برای ۴ نفر', sm.success && sm.results.length === 4, sm);
    const texts = new Set((sm.results || []).map((r) => r.text));
    check('متنِ هر کودک متفاوت است (ورودیِ یکسان)', texts.size === 4, [...texts]);
    check('متن از فعالیت‌ها ساخته شده (نقاشی/حروف و اعداد)', (sm.results || []).every((r) => /نقاشی|رنگ|تصویر/.test(r.text) && /حروف|اعداد|شمرد/.test(r.text)), sm.results);
    check('متن از یادداشتِ مهارتی ساخته شده (تمرکز/همکاری)', (sm.results || []).every((r) => /تمرکز|دقت/.test(r.text) && /همکاری|نوبت|گروه/.test(r.text)), sm.results);
    check('هیچ جمله‌ای درباره‌ی خواب نیست', (sm.results || []).every((r) => !/خواب|خوابید|استراحت/.test(r.text)), sm.results);
    const onlyMood = await call('/api/dailyReport/composeSmartReports', { dateStr: D, entries: [{ studentId: ids[0], mood: 'Happy', meal: 'Full' }] }, T);
    check('بدونِ فعالیت/یادداشت متنِ کلیشه‌ای ساخته نمی‌شود', !onlyMood.success && (onlyMood.noContent || []).length === 1, onlyMood);
    const mixed = await call('/api/dailyReport/composeSmartReports', { dateStr: D, entries: [{ studentId: ids[0], mood: 'Calm', activities: 'قصه‌خوانی' }, { studentId: ids[1], mood: 'Happy' }] }, T);
    check('فقط کودکِ دارای فعالیت متن می‌گیرد', mixed.success && mixed.results.length === 1 && mixed.noContent.length === 1, mixed);
    check('پیشنهادِ خانگی هست', (sm.results || []).every((r) => r.tip), sm.results);
    check('نامِ کوچکِ همان کودک در متن (نه نامِ دیگری)', (sm.results || []).every((r, i) => !names.filter((n, j) => j !== i).some((n) => r.text.includes(n.split(' ')[0]) && !r.text.includes(names[i].split(' ')[0]))), sm.results);
    const sm2 = await call('/api/dailyReport/composeSmartReports', { dateStr: D, entries, variant: 1 }, T);
    check('«نسخه‌ی دیگر» متنِ تازه می‌دهد', sm2.success && sm2.results[0].text !== sm.results[0].text, [sm.results[0].text, sm2.results[0].text]);
    const bulk = await call('/api/dailyReport/saveDailyReportsBulk', { dateStr: D, entries: ids.map((id, i) => ({ studentId: id, form: { ...entries[i], narrative: sm.results[i].text, homeTip: sm.results[i].tip } })) }, T);
    check('ثبتِ گروهیِ ۴ گزارش', bulk.success && bulk.saved === 4, bulk);
    const other1 = await call('/api/dailyReport/composeSmartReports', { dateStr: D, entries: [{ studentId: otherId, mood: 'Calm' }] }, T);
    check('معلم برای کودکِ کلاسِ دیگر متن نمی‌سازد', !other1.success, other1);

    console.log('— پیشنهادِ رشد از گزارش');
    const sg = await call('/api/dailyReport/suggestGrowthFromReports', { dateStr: D, studentIds: ids }, T);
    check('پیشنهاد برای ۴ نفر', sg.success && sg.suggestions.length === 4, sg);
    const first = (sg.suggestions || [])[0] || { entries: [], skills: [] };
    check('حوزه‌ها: فرهنگ/زبان/ریاضی', ['Culture', 'Language', 'Math'].every((a) => first.entries.some((e) => e.area === a)), first.entries);
    check('مهارتِ پیشنهادی فقط «در حال تمرین»', first.skills.length > 0 && first.skills.every((k) => k.to === 'Practicing'), first.skills);
    check('پیشنهاد چیزی ذخیره نکرده', (await call('/api/growth/getStudentGrowthProfile', { studentId: ids[0] }, T)).logs.length === 0);
    const sgOther = await call('/api/dailyReport/suggestGrowthFromReports', { dateStr: D, studentIds: [otherId] }, T);
    check('کودکِ کلاسِ دیگر در پیشنهادِ معلم نیست', sgOther.success && sgOther.suggestions.length === 0, sgOther);

    // معلم متنِ اولین پیشنهاد را ویرایش می‌کند و تایید می‌زند
    const edited = first.entries.map((e) => ({ area: e.area, fromArea: e.area, note: e.area === 'Culture' ? 'متنِ ویرایش‌شده توسطِ معلم' : e.note, isTalentNote: e.area === 'Culture', durationMinutes: 0 }));
    const ap = await call('/api/dailyReport/applyGrowthSuggestions', { dateStr: D, items: [{ studentId: first.studentId, entries: edited, skills: first.skills.map((k) => k.skillKey) }] }, T);
    check('تایید و ثبتِ رشد', ap.success && ap.logs === first.entries.length && ap.skills === first.skills.length, ap);
    let prof = await call('/api/growth/getStudentGrowthProfile', { studentId: first.studentId }, T);
    check('یادداشت‌هایِ رشد ثبت شد', prof.success && prof.logs.length === first.entries.length, prof.logs);
    check('متنِ ویرایش‌شده ذخیره شد + استعداد', prof.logs.some((l) => l.note === 'متنِ ویرایش‌شده توسطِ معلم' && l.isTalentNote), prof.logs);
    check('تاریخِ یادداشت = روزِ گزارش', prof.logs.every((l) => l.date === D), prof.logs);
    const practicing = prof.checklist.reduce((a, g) => a.concat(g.skills), []).filter((s) => s.status === 'Practicing').length;
    check('مهارت‌ها «در حال تمرین» شد', practicing === first.skills.length, practicing);
    // تایید دوباره = به‌روزرسانی، نه تکرار
    const ap2 = await call('/api/dailyReport/applyGrowthSuggestions', { dateStr: D, items: [{ studentId: first.studentId, entries: edited, skills: first.skills.map((k) => k.skillKey) }] }, T);
    prof = await call('/api/growth/getStudentGrowthProfile', { studentId: first.studentId }, T);
    check('تاییدِ دوباره یادداشتِ تکراری نساخت', ap2.success && prof.logs.length === first.entries.length && ap2.skills === 0, [ap2, prof.logs.length]);
    const sg2 = await call('/api/dailyReport/suggestGrowthFromReports', { dateStr: D, studentIds: [first.studentId] }, T);
    check('پیشنهادِ دوباره متنِ ثبت‌شده را برمی‌گرداند (exists)', sg2.suggestions[0].entries.some((e) => e.exists && e.note === 'متنِ ویرایش‌شده توسطِ معلم'), sg2.suggestions[0].entries);
    check('مهارتِ تمرین‌شده دوباره پیشنهاد نمی‌شود', sg2.suggestions[0].skills.length === 0, sg2.suggestions[0].skills);
    // تغییرِ حوزه: یادداشتِ قدیمیِ همان گزارش حذف می‌شود
    const moved = first.entries.map((e) => ({ area: e.area === 'Math' ? 'Sensorial' : e.area, fromArea: e.area, note: e.note, isTalentNote: false }));
    await call('/api/dailyReport/applyGrowthSuggestions', { dateStr: D, items: [{ studentId: first.studentId, entries: moved, skills: [] }] }, T);
    prof = await call('/api/growth/getStudentGrowthProfile', { studentId: first.studentId }, T);
    check('تغییرِ حوزه یادداشتِ تکراری نساخت', prof.logs.length === first.entries.length && prof.logs.some((l) => l.area === 'Sensorial') && !prof.logs.some((l) => l.area === 'Math'), prof.logs.map((l) => l.area));
    const bad = await call('/api/dailyReport/applyGrowthSuggestions', { dateStr: D, items: [{ studentId: otherId, entries: [{ area: 'Math', note: 'x' }], skills: [] }] }, T);
    check('معلم برای کودکِ کلاسِ دیگر رشد ثبت نمی‌کند', !bad.success, bad);
    const noRep = await call('/api/dailyReport/applyGrowthSuggestions', { dateStr: '2026-09-01', items: [{ studentId: ids[1], entries: [{ area: 'Math', note: 'x' }], skills: [] }] }, T);
    check('بدونِ گزارشِ ذخیره‌شده ثبتِ رشد رد می‌شود', !noRep.success, noRep);

    console.log('— مؤسس در حالتِ معلم');
    const A = await call('/api/dailyReport/suggestGrowthFromReports', { dateStr: D }, F, ACT(''));
    check('مؤسس (همه‌ی کلاس‌ها) پیشنهادِ همه را می‌بیند', A.success && A.suggestions.length === 4, A);
    const A2 = await call('/api/dailyReport/suggestGrowthFromReports', { dateStr: D }, F, ACT(c2.id));
    check('مؤسس با کلاسِ ب: کلاسِ الف دیده نمی‌شود', A2.success && A2.suggestions.length === 0, A2);
    const Ae = [{ studentId: ids[2], mood: 'Calm', activities: 'قصه‌خوانی' }];
    const Asm = await call('/api/dailyReport/composeSmartReports', { dateStr: D, entries: Ae }, F, ACT(c1.id));
    check('مؤسس در نقشِ معلم نویسنده‌ی هوشمند را می‌گیرد', Asm.success && Asm.results.length === 1, Asm);
    const Ab = await call('/api/dailyReport/saveDailyReportsBulk', { dateStr: D, entries: [{ studentId: ids[2], form: { mood: 'Calm', activities: 'قصه‌خوانی', narrative: Asm.results[0].text } }] }, F, ACT(c1.id));
    check('مؤسس ثبتِ گروهی می‌کند', Ab.success && Ab.saved === 1, Ab);
    const Aa = await call('/api/dailyReport/applyGrowthSuggestions', { dateStr: D, items: [{ studentId: ids[2], entries: [{ area: 'Language', fromArea: 'Language', note: 'قصه‌خوانی با علاقه', isTalentNote: false }], skills: ['la_listen'] }] }, F, ACT(c1.id));
    check('مؤسس رشد را تایید و ثبت می‌کند', Aa.success && Aa.logs === 1, Aa);
    const Anon = await call('/api/dailyReport/suggestGrowthFromReports', { dateStr: D }, F);
    check('مؤسس بدونِ «نقشِ معلم» دسترسی ندارد', !Anon.success, Anon);

    console.log('— امنیت');
    const PN = nid('555666770');
    const P = await login(PN, PN);
    const pr = await call('/api/dailyReport/suggestGrowthFromReports', { dateStr: D }, P);
    check('والد نمی‌تواند پیشنهادِ رشد بگیرد', !pr.success, pr);
    const bad2 = await call('/api/dailyReport/suggestGrowthFromReports', { dateStr: 'bad' }, T);
    check('تاریخِ نامعتبر رد می‌شود', !bad2.success, bad2);
  } catch (e) {
    failed += 1; console.log('  ✗ exception', e);
  } finally {
    srv.kill();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
  }
})();
