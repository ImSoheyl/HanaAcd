/**
 * ممیزیِ XSS در سطحِ DOM (ابزارِ توسعه؛ نیازمندِ `npm i --no-save jsdom`).
 * سرور را با دیتابیسِ موقت بالا می‌آورد، در فیلدهای متنیِ همه‌ی نقش‌ها یک «تگِ شاهد» (<xssmark data-k="…">) می‌گذارد، پنل را
 * در jsdom برای هر نقش بارگذاری و همه‌ی مسیرها را رندر می‌کند. اگر برنامه درست escape کند، هیچ «المانی» به نامِ xssmark ساخته نمی‌شود
 * (فقط متنِ خام دیده می‌شود)؛ هر المانِ شاهد = یک sink ناایمن، همراه با نامِ فیلدی که آلوده بود.
 *   node scripts/xss-dom-audit.js
 */
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const PORT = 4500 + Math.floor(Math.random() * 300); const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-xss-'));
const P = (k) => `<xssmark data-k="${k}"></xssmark>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function nid(b) { let s = 0; for (let i = 0; i < 9; i += 1) s += Number(b[i]) * (10 - i); const r = s % 11; return b + (r < 2 ? r : 11 - r); }
const seedLog = [];
async function call(p, body, token) {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) });
  let j; try { j = await r.json(); } catch (e) { j = { success: false }; } j.__status = r.status; if (j.success === false || r.status >= 400) seedLog.push(`${p} → ${r.status} ${String(j.message || '').slice(0, 90)}`); return j;
}
async function loginFlow(u, pw) {
  let r = await call('/api/auth/login', { username: u, password: pw });
  if (r.success && r.mustChangePassword) { const np = `${pw}Zz9!`; await call('/api/auth/change-password', { oldPassword: pw, newPassword: np }, r.token); r = await call('/api/auth/login', { username: u, password: np }); }
  return r;
}

(async () => {
  const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Founder-Pass-1405' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stderr.on('data', () => {}); srv.stdout.on('data', () => {});
  for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* wait */ } await sleep(250); }
  let clicked = 0; let selfTested = false; const findings = new Map(); let rendered = 0; const seen = new Map(); // کلیدهایی که به‌صورتِ «متنِ escapeشده» در DOM دیده شدند (کنترلِ مثبت: ثابت می‌کند داده واقعاً رندر شده)
  try {
    const F = (await loginFlow('founder', 'Founder-Pass-1405')).token;
    const cls = await call('/api/classes/addClass', { name: P('className'), capacity: 10 }, F);
    const T = nid('111222333'); const S = nid('444555666'); const PN = nid('777888999'); const M = nid('123456789');
    const mgr = await call('/api/founder/addManager', { fullName: P('managerName'), nationalId: M, phone: '09120000009' }, F);
    const tch = await call('/api/manager/addTeacher', { fullName: P('teacherName'), nationalId: T, phone: '09120000001', specialty: P('specialty'), classId: cls.id }, F);
    const st = await call('/api/manager/addStudent', { fullName: P('studentName'), nationalId: S, parentNationalId: PN, parentName: P('parentName'), parentPhone: '09121111111', classId: cls.id, allergies: P('allergies'), notes: P('studentNotes'), previousSchool: P('prevSchool'), medicalNotes: P('medicalNotes'), extraNotes: P('extraNotes'), address: P('address'), tuitionAmount: 12000000, tuitionTitle: P('tuitionTitle'), installmentCount: 3, installmentStartDate: '1405/07/01' }, F);
    const sl = await call('/api/manager/getStudentsList', {}, F);
    const sid = st.studentId || st.id || ((sl.students || sl.list || []).find((x) => String(x.fullName).includes('studentName')) || {}).id || ((sl.students || sl.list || [])[0] || {}).id;
    await call('/api/systemSettings/saveSystemSettings', { dailyReportsEnabled: true, growthReportsEnabled: true }, F);
    const MT = mgr.credentials ? (await loginFlow(mgr.credentials.username, mgr.credentials.password)).token : null;
    const TT = (await loginFlow(T, tch.credentials.password)).token;
    const PT = (await loginFlow(PN, st.credentials.password)).token;
    const today = new Date().toISOString().slice(0, 10);

    await call('/api/news/addNews', { title: P('newsTitle'), content: P('newsContent'), category: P('newsCategory') }, F);
    await call('/api/public/submitEnrollment', { name: P('enrollName'), phone: '09123334444', course: P('enrollCourse'), note: P('enrollNote') });
    await call('/api/finance/addExpense', { title: P('expTitle'), amount: 500000, date: '1405/07/03', category: P('expCategory'), payee: P('expPayee'), note: P('expNote') }, F);
    await call('/api/finance/addTuitionCharge', { studentId: sid, title: P('chargeTitle'), amount: 100000, note: P('chargeNote'), category: P('chargeCat') }, F);
    await call('/api/messages/sendAnnouncement', { form: { scope: 'All', title: P('annTitle'), body: P('annBody') } }, F);
    await call('/api/messages/saveMessageTemplate', { form: { title: P('tplTitle'), body: P('tplBody') } }, F);
    await call('/api/dailyReport/saveDailyReport', { studentId: sid, dateStr: today, form: { mood: 'happy', meal: 'good', sleep: 'good', activities: P('drActivities'), skillsNotes: P('drNotes') } }, TT);
    await call('/api/growth/addGrowthLog', { studentId: sid, entry: { area: 'Language', note: P('growthNote'), durationMinutes: 5 } }, TT);
    await call('/api/growthReport/saveGrowthReport', { studentId: sid, form: { periodLabel: P('grPeriod'), reportText: `<p>${P('grText')}متن</p>` } }, TT);
    await call('/api/homeFeedback/saveHomeFeedback', { studentId: sid, dateStr: today, form: { note: P('hfNote'), mood: 'happy' } }, PT);
    const contacts = await call('/api/messages/getMessageableContacts', {}, F);
    const parentUser = ((contacts.contacts || contacts.users || []).find((c) => /Parent/i.test(c.role || '')) || {});
    if (parentUser.userId || parentUser.id) await call('/api/messages/sendDirectMessage', { toUserId: parentUser.userId || parentUser.id, body: P('dmBody') }, F);
    

    const roles = [
      ['Founder', F, ['dashboard', 'people', 'classes', 'finance', 'news', 'enrollments', 'messages', 'growthreports', 'consentforms', 'album', 'contracts', 'settings', 'sitemedia', 'logs', 'managers', 'students', 'teachers', 'dailyreport']],
      ['Manager', MT, ['dashboard', 'people', 'classes', 'finance', 'news', 'enrollments', 'messages', 'growthreports', 'consentforms', 'album', 'contracts', 'settings', 'sitemedia', 'students', 'teachers', 'dailyreport']],
      ['Teacher', TT, ['dashboard', 'myclass', 'attendance', 'dailyreport', 'growth', 'growthreports', 'homefeedback', 'messages', 'album', 'consentforms', 'mypayslip', 'settings']],
      ['Parent', PT, ['dashboard', 'dailyreport', 'growth', 'growthreports', 'homefeedback', 'messages', 'album', 'consentforms', 'myfinance', 'contracts', 'settings']]
    ];
    for (const [role, token, routes] of roles) {
      if (!token) { console.log(`(نقش ${role} رد شد: توکن ساخته نشد)`); continue; }
      const vc = new VirtualConsole(); // خطاهای کنسولِ jsdom (نبودِ API های مرورگر) بی‌اهمیت‌اند
      const dom = await JSDOM.fromURL(`${BASE}/panel.html`, {
        runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
        beforeParse(w) {
          w.localStorage.setItem('token', token);
          w.fetch = (u, o = {}) => fetch(new URL(u, BASE), { ...o, headers: { ...(o.headers || {}), Cookie: `hana_sid=${token}`, Origin: BASE } }); // jsdom کوکی‌جارِ fetch ندارد؛ رفتارِ مرورگر را شبیه‌سازی می‌کنیم
          w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
          w.IntersectionObserver = w.IntersectionObserver || class { observe() {} unobserve() {} disconnect() {} };
          w.ResizeObserver = w.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };
          w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.HTMLElement.prototype.scrollTo = () => {};
          w.requestAnimationFrame = w.requestAnimationFrame || ((f) => setTimeout(f, 16));
        }
      });
      await sleep(2500);
      const doc = dom.window.document;
      if (!selfTested) { // کنترلِ منفی: اگر المانِ شاهد واقعاً ساخته شود، ابزار باید آن را ببیند
        const v = doc.getElementById('view'); const keep = v.innerHTML; v.innerHTML = P('selftest');
        console.log(doc.querySelectorAll('xssmark[data-k="selftest"]').length === 1 ? '✓ self-test: آشکارساز کار می‌کند' : '✗ self-test شکست خورد: نتیجه‌ی ممیزی معتبر نیست');
        v.innerHTML = keep; selfTested = true;
      }
      for (const r of routes) {
        dom.window.location.hash = `#/${r}`; await sleep(900); rendered += 1;
        (doc.body.textContent.match(/<xssmark data-k="(\w+)"/g) || []).forEach((m) => { const k = m.match(/"(\w+)"/)[1]; seen.set(k, (seen.get(k) || new Set()).add(role)); });
        doc.querySelectorAll('xssmark').forEach((el) => { const k = `${el.getAttribute('data-k')}`; const key = `${k} @ ${role}/${r}`; findings.set(key, (findings.get(key) || 0) + 1); });
        // ── تعامل: روی دکمه‌های صفحه کلیک می‌کنیم تا مودال/تأیید/پنل‌های کشویی باز شوند و آن‌ها هم اسکن شوند ──
        const SKIP = /logout|خروج|signout/i;
        const list = () => Array.from(doc.querySelectorAll('#view button, #view [role="button"], #view .btn, #view [data-open], #view [data-edit], #view [data-view], #view [data-act]')).filter((b) => !SKIP.test((b.id || '') + (b.textContent || '') + (b.getAttribute('data-act') || '')));
        const n = Math.min(list().length, 40);
        for (let i = 0; i < n; i += 1) {
          const btn = list()[i]; if (!btn) break;
          try { btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true })); } catch (e) { /* ignore */ }
          await sleep(140); clicked += 1;
          doc.querySelectorAll('xssmark').forEach((el) => { const k = `${el.getAttribute('data-k')}`; const key = `${k} @ ${role}/${r} (پس از کلیک)`; findings.set(key, (findings.get(key) || 0) + 1); });
          (doc.body.textContent.match(/<xssmark data-k="(\w+)"/g) || []).forEach((m) => { const k = m.match(/"(\w+)"/)[1]; seen.set(k, (seen.get(k) || new Set()).add(role)); });
          try { if (dom.window.HanaPanel && dom.window.HanaPanel.closeModal) dom.window.HanaPanel.closeModal(); } catch (e) { /* ignore */ }
          doc.querySelectorAll('.modal-overlay, .sheet, .al-sheet').forEach((m) => m.remove());
          if (dom.window.location.hash !== `#/${r}`) { dom.window.location.hash = `#/${r}`; await sleep(500); }
        }
      }
      dom.window.close();
    }
  } finally { srv.kill('SIGTERM'); }
  console.log(`\nصفحه‌های رندرشده: ${rendered} — کلیک‌های تعاملی: ${clicked}`);
  if (seedLog.length) { console.log('هشدارِ seed (فراخوانی‌های ناموفق):'); [...new Set(seedLog)].forEach((l) => console.log('  !', l)); }
  console.log(`کنترلِ مثبت — فیلدهای آلوده‌ای که به‌صورتِ متنِ escapeشده در پنل دیده شدند (${seen.size}):`);
  [...seen.entries()].sort().forEach(([k, roles2]) => console.log(`  · ${k}: ${[...roles2].join(', ')}`));
  if (!findings.size) console.log('✓ هیچ sinkِ ناایمنی پیدا نشد.');
  else { console.log(`✗ ${findings.size} sinkِ ناایمن:`); [...findings.keys()].sort().forEach((k) => console.log('  -', k)); }
  process.exit(findings.size ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
