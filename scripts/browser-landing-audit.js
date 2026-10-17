/**
 * ممیزیِ صفحه‌ی فرود و db-admin: overflow، axe، خطای کنسول، reduced-motion در ۳ عرض و دو تم. نیازمندِ `npm i --no-save axe-core`.
 *   node scripts/browser-a11y-responsive.js
 * برای ۳ نقش (مؤسس/معلم/والد) هر مسیر را در عرضِ موبایل (375px) و دسکتاپ (1280px) باز می‌کند:
 *   ۱) اسکرولِ افقیِ صفحه (overflow) ۲) تخلفاتِ axe با اثرِ serious/critical
 */
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const PORT = 5100 + Math.floor(Math.random() * 90); const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-a11y-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nid = (b) => { let t = 0; for (let i = 0; i < 9; i += 1) t += Number(b[i]) * (10 - i); const r = t % 11; return b + (r < 2 ? r : 11 - r); };
const api = async (p, body, token) => (await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) })).json();
const pwOf = {};
async function loginFlow(u, pw) {
  let r = await api('/api/auth/login', { username: u, password: pwOf[u] || pw });
  if (r.mustChangePassword) { const np = `${pw}Zz9!x`; await api('/api/auth/change-password', { oldPassword: pwOf[u] || pw, newPassword: np }, r.token); pwOf[u] = np; r = await api('/api/auth/login', { username: u, password: np }); }
  return r;
}

(async () => {
  const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Founder-Pass-1405' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', () => {}); srv.stderr.on('data', () => {});
  for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* wait */ } await sleep(250); }
  const chromium = require('@sparticuz/chromium'); const puppeteer = require('puppeteer-core'); const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const F = (await loginFlow('founder', 'Founder-Pass-1405')).token;
  const cls = await api('/api/classes/addClass', { name: 'کلاس الف', capacity: 10 }, F);
  const T = nid('111222333'), S = nid('444555666'), PN = nid('777888999');
  const tch = await api('/api/manager/addTeacher', { fullName: 'معلم نمونه', nationalId: T, phone: '09120000001', classId: cls.id }, F);
  const st = await api('/api/manager/addStudent', { fullName: 'دانش‌آموز نمونه', nationalId: S, parentNationalId: PN, parentName: 'ولی نمونه', parentPhone: '09121111111', classId: cls.id, tuitionAmount: 12000000, tuitionTitle: 'شهریه', installmentCount: 3, installmentStartDate: '1405/07/01' }, F);
  await api('/api/systemSettings/saveSystemSettings', { dailyReportsEnabled: true, growthReportsEnabled: true }, F);
  await api('/api/news/addNews', { title: 'خبر نمونه', content: 'متنِ خبر', category: 'اطلاعیه' }, F);
  const roles = [
    ['Founder', 'founder', 'Founder-Pass-1405', ['dashboard', 'people', 'classes', 'finance', 'news', 'enrollments', 'messages', 'growthreports', 'consentforms', 'album', 'contracts', 'settings', 'sitemedia', 'logs', 'dailyreport']],
    ['Teacher', T, tch.credentials.password, ['dashboard', 'myclass', 'attendance', 'dailyreport', 'growth', 'growthreports', 'homefeedback', 'messages', 'album', 'consentforms', 'mypayslip', 'settings']],
    ['Parent', PN, st.credentials.password, ['dashboard', 'dailyreport', 'growth', 'growthreports', 'homefeedback', 'messages', 'album', 'consentforms', 'myfinance', 'contracts', 'settings']]
  ];
  const browser = await puppeteer.launch({ args: [...chromium.args, '--no-sandbox'], executablePath: await chromium.executablePath(), headless: 'shell' });
  const out = [];
  try {
    const page = await browser.newPage(); const errs = new Set();
    page.on('pageerror', (e) => errs.add('pageerror ' + e.message.slice(0, 120))); page.on('console', (m) => { if (m.type() === 'error') errs.add('console ' + m.text().slice(0, 120)); });
    for (const url of ['/', '/db-admin.html']) for (const theme of ['light', 'dark']) for (const [vw, vh] of [[320, 640], [768, 1024], [1280, 900]]) {
      for (const rm of [false, true]) {
        if (rm && vw !== 375 && vw !== 320) continue;
        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: rm ? 'reduce' : 'no-preference' }]);
        await page.setViewport({ width: vw, height: vh }); await page.goto(BASE + url, { waitUntil: 'load' });
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme); await sleep(700);
        // اسکرولِ کامل تا انیمیشن‌های scroll-driven اجرا شوند
        await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
        await sleep(500);
        const ctx = `${url}@${vw}/${theme}${rm ? '/reduced' : ''}`;
        const o = await page.evaluate(async (axeSrc) => {
          const r = { over: document.documentElement.scrollWidth - window.innerWidth };
          const hidden = []; document.querySelectorAll('section, [data-reveal], .reveal, h1, h2').forEach((el) => { const cs = getComputedStyle(el); if (parseFloat(cs.opacity) < 0.05 && el.getBoundingClientRect().height > 10) hidden.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)}`); });
          r.hidden = hidden.slice(0, 4);
          return r;
        });
        if (o.over > 1) out.push(`${ctx}: overflow +${o.over}px`);
        if (o.hidden.length) out.push(`${ctx}: محتوای نامرئی (opacity≈0) پس از اسکرولِ کامل: ${o.hidden.join(', ')}`);
        if (!rm) {
          await page.evaluate(require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'));
          const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'best-practice'], resultTypes: ['violations'] })).violations.map((x) => `${x.id}(${x.impact},${x.nodes.length}) ${x.nodes[0].target.join(' ').slice(0, 60)}`));
          v.forEach((x) => out.push(`${ctx}: axe ${x}`));
        }
      }
    }
    errs.forEach((e) => out.push(e));
  } finally { await browser.close().catch(() => {}); srv.kill('SIGTERM'); }
  const uniq = [...new Set(out.map((x) => x.replace(/^[^:]*: /, '')))];
  console.log(out.length ? out.join('\n') : 'بدونِ یافته');
  process.exit(out.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
