/**
 * ممیزیِ responsive + a11y در مرورگرِ واقعی (Chromium + axe-core). نیازمندِ `npm i --no-save axe-core`.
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
  const overflow = []; const axeAgg = new Map(); let pages = 0;
  try {
    const page = await browser.newPage();
    for (const [role, user, pw, routes] of roles) {
      await page.deleteCookie(...(await page.cookies()));
      const lg = await loginFlow(user, pw);
      await page.setViewport({ width: 1280, height: 900 });
      await page.goto(BASE + '/', { waitUntil: 'load' });
      await page.evaluate(() => localStorage.clear());
      await page.setCookie({ name: 'hana_sid', value: lg.token, url: BASE, httpOnly: true, sameSite: 'Strict' });
      await page.evaluate(() => localStorage.setItem('hana_in', '1'));
      for (const [vw, vh] of [[375, 740], [1280, 900]]) {
        await page.setViewport({ width: vw, height: vh });
        await page.goto(BASE + '/panel.html', { waitUntil: 'load' });
        try { await page.waitForSelector('#sidebarNav', { timeout: 15000 }); } catch (e) { throw new Error(`پنل برای ${role}@${vw}px بالا نیامد: ` + (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 200)); }
        for (const r of routes) {
          await page.evaluate((x) => { location.hash = `#/${x}`; }, r); await sleep(900); pages += 1;
          if (process.env.DARK) { await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); const st = document.createElement('style'); st.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}'; document.head.appendChild(st); }); await sleep(500); } // بدونِ transition تا رنگِ «میانه‌ی انیمیشن» اندازه‌گیری نشود
          const ov = await page.evaluate(() => { const de = document.documentElement; const out = []; if (de.scrollWidth > window.innerWidth + 1) { document.querySelectorAll('#view *').forEach((el) => { const b = el.getBoundingClientRect(); if (b.width && b.right > window.innerWidth + 1 && out.length < 3) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`); }); } return { over: de.scrollWidth - window.innerWidth, els: out }; });
          if (ov.over > 1) overflow.push(`${role}/${r} @${vw}px: +${ov.over}px ${ov.els.join(', ')}`);
          await page.evaluate(axeSrc);
          const res = await page.evaluate(async () => { const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'], resultTypes: ['violations'] }); return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, sample: (v.nodes[0] && v.nodes[0].target.join(' ')).slice(0, 80), details: v.nodes.slice(0, 6).map((n) => ({ html: n.html.slice(0, 120) + ' ⟶ ' + n.target.join(' ').slice(-90), why: (n.any[0] && n.any[0].message || n.failureSummary || '').replace(/\s+/g, ' ').slice(0, 170) })) })); });
          res.forEach((v) => { const k = `${v.id} (${v.impact})`; const e = axeAgg.get(k) || { n: 0, where: new Set(), sample: v.sample, details: new Map() }; e.n += v.n; v.details.forEach((d) => { if (e.details.size < 8) e.details.set(d.html, d.why); }); e.where.add(`${role}/${r}`); axeAgg.set(k, e); });
        }
      }
    }
  } finally { await browser.close().catch(() => {}); srv.kill('SIGTERM'); }
  console.log(`صفحه-نماهای بررسی‌شده: ${pages}`);
  console.log(`\n── اسکرولِ افقی (${overflow.length}) ──`); overflow.slice(0, 40).forEach((o) => console.log('  -', o));
  console.log(`\n── axe: تخلفاتِ serious/critical (${axeAgg.size} قاعده) ──`);
  [...axeAgg.entries()].sort((a, b) => b[1].n - a[1].n).forEach(([k, e]) => console.log(`  - ${k}: ${e.n} گره در ${e.where.size} صفحه، نمونه: ${e.sample} | ${[...e.where].slice(0, 4).join(', ')}`));
  if (process.env.A11Y_DETAIL) { console.log('\n══ جزئیات ══'); [...axeAgg.entries()].forEach(([k, e]) => { console.log('\n#', k); [...e.details.entries()].forEach(([h, w]) => console.log('   ', h, '\n       ↳', w)); }); }
  process.exit(overflow.length || axeAgg.size ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
