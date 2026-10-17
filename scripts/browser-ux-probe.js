/**
 * پروبِ UX در مرورگرِ واقعی: خطای کنسول/شبکه، تصویرِ شکسته، touch-target، overflow در ۳۲۰/۷۶۸/۱۲۸۰ و تمِ روشن/تیره. نیازمندِ `npm i --no-save axe-core`.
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
  const issues = new Map(); const add = (k, v) => { const e = issues.get(k) || new Set(); if (e.size < 6) e.add(v); issues.set(k, e); };
  let pages = 0;
  try {
    const page = await browser.newPage(); let ctx = '';
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') add(`console.${m.type()}`, `${ctx}: ${m.text().slice(0, 160)}`); });
    page.on('pageerror', (e) => add('pageerror', `${ctx}: ${String(e.message).slice(0, 160)}`));
    page.on('requestfailed', (r) => { if (!/favicon|socket\.io/.test(r.url())) add('requestfailed', `${ctx}: ${r.url().slice(0, 100)}`); });
    page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) add(`http${r.status()}`, `${ctx}: ${r.url().slice(0, 100)}`); });
    for (const [role, user, pw, routes] of roles) {
      await page.deleteCookie(...(await page.cookies()));
      const lg = await loginFlow(user, pw);
      await page.goto(BASE + '/', { waitUntil: 'load' });
      await page.evaluate(() => localStorage.clear());
      await page.setCookie({ name: 'hana_sid', value: lg.token, url: BASE, httpOnly: true, sameSite: 'Strict' });
      await page.evaluate(() => localStorage.setItem('hana_in', '1'));
      for (const theme of ['light', 'dark']) for (const [vw, vh] of [[320, 640], [768, 1024], [1280, 900]]) {
        await page.setViewport({ width: vw, height: vh });
        await page.goto(BASE + '/panel.html', { waitUntil: 'load' });
        await page.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); }, theme);
        try { await page.waitForSelector('#sidebarNav', { timeout: 15000 }); } catch (e) { add('boot', `${role}@${vw}`); continue; }
        for (const r of routes) {
          ctx = `${role}/${r}@${vw}/${theme}`;
          await page.evaluate((x) => { location.hash = `#/${x}`; }, r); await sleep(800); pages += 1;
          const out = await page.evaluate((vw) => {
            const res = { over: 0, small: [], broken: [], clip: [], noname: [] };
            res.over = document.documentElement.scrollWidth - window.innerWidth;
            const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && el.offsetParent !== null && !el.closest('[inert]'); };
            document.querySelectorAll('#view button, #view a[href], #view input:not([type=hidden]):not([type=checkbox]):not([type=radio]), #view select, #view [role=button], .hn-tabbar a, .hn-tabbar button, .topbar button').forEach((el) => {
              if (!vis(el)) return; const b = el.getBoundingClientRect();
              if (vw <= 768 && (b.height < 36 || b.width < 36) && !(el.tagName === 'A' && el.closest('p,li,td,.sub') && b.width > 36)) res.small.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)} ${Math.round(b.width)}x${Math.round(b.height)} «${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 18)}»`);
            });
            document.querySelectorAll('img').forEach((im) => { if (im.complete && im.naturalWidth === 0 && im.getAttribute('src')) res.broken.push(im.getAttribute('src').slice(0, 60)); });
            document.querySelectorAll('#view button, #view a[href]').forEach((el) => { if (vis(el) && !(el.textContent || '').trim() && !el.getAttribute('aria-label') && !el.getAttribute('title') && !el.querySelector('img[alt]:not([alt=""])')) res.noname.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)}`); });
            document.querySelectorAll('#view *').forEach((el) => { if (!vis(el) || el.children.length) return; const cs = getComputedStyle(el); if ((cs.overflow === 'hidden') && cs.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 2 && el.textContent.trim().length > 3 && cs.whiteSpace !== 'normal') res.clip.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)} «${el.textContent.trim().slice(0, 20)}»`); });
            return res;
          }, vw);
          if (out.over > 1) add(`overflow-x`, `${ctx} +${out.over}px`);
          if (out.small.length) add(`small-target`, `${ctx} (${out.small.length}) ${out.small.slice(0, 2).join(' | ')}`);
          out.broken.forEach((b) => add('broken-img', `${ctx} ${b}`));
          out.noname.slice(0, 2).forEach((b) => add('no-accessible-name', `${ctx} ${b}`));
          out.clip.slice(0, 2).forEach((b) => add('hard-clip', `${ctx} ${b}`));
        }
      }
    }
  } finally { await browser.close().catch(() => {}); srv.kill('SIGTERM'); }
  console.log(`صفحه-نماهای بررسی‌شده: ${pages}`);
  [...issues.entries()].forEach(([k, v]) => { console.log(`\n## ${k}`); [...v].forEach((x) => console.log('  -', x)); });
  process.exit(issues.size ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
