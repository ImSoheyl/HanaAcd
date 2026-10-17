/**
 * تستِ دودِ ویژگی‌های جدیدِ «رسانه‌ی صفحه‌ی اول»: پوش‌نوتیفیکیشنِ گزارشِ روزانه،
 * فلگِ رضایتِ انتشارِ عمومی روی آلبوم/گزارش، و اندپوینت‌های عمومیِ رندوم (هیرو/گالری/نمونه‌گزارش).
 *   اجرا:  node scripts/sitemedia-smoke.js
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3600 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-check-'));
let passed = 0, failed = 0;
function nid(base9) { let sum = 0; for (let i = 0; i < 9; i += 1) sum += Number(base9[i]) * (10 - i); const r = sum % 11; return base9 + (r < 2 ? r : 11 - r); }
async function call(p, body, token) {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) });
  let j; try { j = await r.json(); } catch (e) { j = { success: false, message: `HTTP ${r.status} non-JSON` }; }
  j.__status = r.status; return j;
}
async function getRaw(p) { const r = await fetch(BASE + p); return r.json(); }
function check(name, cond, extra) { if (cond) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + '  ' + (extra ? JSON.stringify(extra).slice(0, 300) : '')); } }
async function login(u, p) { return (await require('./_loginFlow').loginFlow(call, u, p)).token; }

(async () => {
  const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Preschool@1404' }, cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 40; i++) { try { const h = await fetch(`${BASE}/api/health`); if (h.ok) break; } catch (e) {} await new Promise((r) => setTimeout(r, 250)); }

  try {
    const F = await login('founder', 'Preschool@1404'); check('login founder', !!F);
    const cls = await call('/api/classes/addClass', { name: 'شکوفه', capacity: 12 }, F); check('addClass', cls.success, cls);
    const T = nid('123456789'), S = nid('222333444'), P = nid('555666777');
    const tch = await call('/api/manager/addTeacher', { fullName: 'معلم تست', nationalId: T, phone: '09120000000', classId: cls.id }, F);
    check('addTeacher', tch.success, tch);
    const st = await call('/api/manager/addStudent', { fullName: 'آرمان تست', nationalId: S, parentNationalId: P, parentName: 'ولی تست', parentPhone: '09121111111', classId: cls.id, tuitionAmount: 12000000, installmentCount: 1 }, F);
    check('addStudent', st.success, st);
    const sl = await call('/api/manager/getStudentsList', {}, F);
    const sid = (sl.students.find(x => x.fullName === 'آرمان تست') || {}).id;
    check('studentId found', !!sid);

    const TT = await login(T, tch.credentials.password); check('login teacher', !!TT);
    await call('/api/systemSettings/saveSystemSettings', { dailyReportsEnabled: true, growthReportsEnabled: true }, F);
    const todayStr = new Date().toISOString().slice(0, 10);
    const dr = await call('/api/dailyReport/saveDailyReport', { studentId: sid, dateStr: todayStr, form: { mood: 'Happy', meal: 'Full', sleep: 'Good', activities: 'نقاشی با آبرنگ', skillsNotes: 'خیلی مشتاق بود' } }, TT);
    check('saveDailyReport (push wiring did not crash)', dr.success, dr);

    // parent dashboard attendance.days shape
    const PT = await login(P, st.credentials.password); check('login parent', !!PT);
    const pcd = await call('/api/parent/getParentChildDashboard', { studentId: sid }, PT);
    check('parent dashboard success', pcd.success, pcd);
    check('attendance.days is array', Array.isArray(pcd.attendance && pcd.attendance.days), pcd.attendance);
    check('latestReport present', !!pcd.latestReport, pcd.latestReport);

    // siteMedia overview shows the report
    const sm1 = await call('/api/siteMedia/getSiteMediaOverview', {}, F);
    check('siteMedia overview success', sm1.success, sm1);
    const repRow = (sm1.reports || []).find(r => r.studentName === 'آرمان تست');
    check('report visible in siteMedia list', !!repRow, sm1.reports);
    check('report publicVisible defaults false', repRow && repRow.publicVisible === false, repRow);
    if (!repRow) throw new Error('توقف: گزارش در siteMedia دیده نشد، ادامه‌ی تست بی‌معناست');

    // before toggle: public sampleReport should be null
    const pre = await getRaw('/api/public/sampleReport');
    check('public sampleReport null before consent', pre === null, pre);

    // toggle on
    const tg = await call('/api/dailyReport/toggleReportPublicVisible', { reportId: repRow.id }, F);
    check('toggleReportPublicVisible success', tg.success && tg.publicVisible === true, tg);

    const post = await getRaw('/api/public/sampleReport');
    check('public sampleReport now returns data', post && post.moodEmoji === '😊', post);
    check('public sampleReport shows student name', post && post.studentName === 'آرمان تست', post);

    const postList = await getRaw('/api/public/sampleReports?limit=6');
    check('public sampleReports returns an array with the visible report', Array.isArray(postList) && postList.length === 1 && postList[0].studentName === 'آرمان تست', postList);

    // album flow
    const tinyPngB64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const pub = await call('/api/album/publishClassAlbumPhoto', { base64Data: tinyPngB64, mimeType: 'image/png', form: { scope: 'Class', caption: 'کلاس نقاشی' } }, TT);
    check('publishClassAlbumPhoto', pub.success, pub);
    const postId = pub.postId || (pub.post && pub.post.id) || (pub.data && pub.data.postId);
    // (پاسخِ publishClassAlbumPhoto شناسه برنمی‌گرداند؛ ردیف از فهرستِ siteMedia گرفته می‌شود)

    const sm2 = await call('/api/siteMedia/getSiteMediaOverview', {}, F);
    const albumRow = (sm2.albums || []).find(a => a.caption === 'کلاس نقاشی');
    check('album visible in siteMedia list', !!albumRow, sm2.albums);

    const preGal = await getRaw('/api/public/gallery');
    check('public gallery empty before consent', Array.isArray(preGal) && preGal.length === 0, preGal);

    const tgA = await call('/api/album/toggleAlbumPublicVisible', { postId: albumRow.id }, F);
    check('toggleAlbumPublicVisible success', tgA.success && tgA.publicVisible === true, tgA);

    const postGal = await getRaw('/api/public/gallery');
    check('public gallery now has 1 photo', Array.isArray(postGal) && postGal.length === 1 && postGal[0].caption === 'کلاس نقاشی', postGal);

    // hero image slideshow upload (۵ جایگاه)
    const hero = await call('/api/siteMedia/setHeroImage', { index: 0, base64Data: tinyPngB64, mimeType: 'image/png' }, F);
    check('setHeroImage success', hero.success && hero.index === 0, hero);
    const hero2 = await call('/api/siteMedia/setHeroImage', { index: 1, base64Data: tinyPngB64, mimeType: 'image/png' }, F);
    check('setHeroImage second slot success', hero2.success && hero2.index === 1, hero2);
    const heroPub = await getRaw('/api/public/hero');
    check('public hero returns both uploaded slots in order', Array.isArray(heroPub.heroImages) && heroPub.heroImages.length === 2 && heroPub.heroImages[0] === hero.url && heroPub.heroImages[1] === hero2.url, heroPub);
    const heroDel = await call('/api/siteMedia/removeHeroImage', { index: 0 }, F);
    check('removeHeroImage success', heroDel.success, heroDel);
    const heroPub2 = await getRaw('/api/public/hero');
    check('public hero now returns only remaining slot', Array.isArray(heroPub2.heroImages) && heroPub2.heroImages.length === 1 && heroPub2.heroImages[0] === hero2.url, heroPub2);

    // access control: manager/founder-only toggle should reject teacher/parent
    const tgReject = await call('/api/dailyReport/toggleReportPublicVisible', { reportId: repRow.id }, TT);
    check('teacher cannot toggle report visibility', tgReject.success === false, tgReject);

    // weekly PDF report for parent
    const wr = await call('/api/parent/generateWeeklyReportPdf', { studentId: sid }, PT);
    check('generateWeeklyReportPdf success', wr.success, wr);
    check('weekly PDF doc has html or base64', !!(wr.html || wr.base64), wr && { hasHtml: !!wr.html, hasBase64: !!wr.base64 });
    const teacherWr = await call('/api/parent/generateWeeklyReportPdf', { studentId: sid }, TT);
    check('teacher cannot request parent weekly PDF', teacherWr.success === false || teacherWr.__status === 401, teacherWr);

  } catch (e) {
    console.log('FATAL', e);
  } finally {
    srv.kill();
    console.log(`\nنتیجه: ${passed} موفق، ${failed} ناموفق`);
    if (failed || (!passed && !failed)) { console.log('--- server log tail ---'); console.log(log.slice(-3000)); }
  }
})();
