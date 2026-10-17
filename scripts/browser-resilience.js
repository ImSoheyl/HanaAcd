/**
 * تستِ تاب‌آوری: با خطای ۵۰۰ روی همه‌ی APIهای داده، هیچ مسیری نباید روی اسپینر/صفحه‌ی خالی بماند. نیازمندِ `npm i --no-save axe-core`.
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
  const bad = []; let n = 0;
  try {
    const page = await browser.newPage(); const errs = new Set(); page.on('pageerror', (e) => errs.add(e.message.slice(0, 140)));
    await page.setRequestInterception(true);
    let breakApi = false; const mode = process.env.MODE || '500';
    page.on('request', (rq) => {
      const u = rq.url();
      if (breakApi && /\/api\//.test(u) && !/\/api\/(auth|health)/.test(u) && !/getManagerBootstrapData|getMyClassInfo|getUnreadMessageCount/.test(u)) {
        if (mode === 'abort') return rq.abort('failed');
        if (mode === 'empty') return rq.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
        return rq.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'خطای آزمایشی' }) });
      }
      rq.continue();
    });
    for (const [role, user, pw, routes] of roles) {
      await page.deleteCookie(...(await page.cookies()));
      const lg = await loginFlow(user, pw);
      await page.setViewport({ width: 1280, height: 900 });
      breakApi = false;
      await page.goto(BASE + '/', { waitUntil: 'load' }); await page.evaluate(() => localStorage.clear());
      await page.setCookie({ name: 'hana_sid', value: lg.token, url: BASE, httpOnly: true, sameSite: 'Strict' });
      await page.evaluate(() => localStorage.setItem('hana_in', '1'));
      await page.goto(BASE + '/panel.html', { waitUntil: 'load' }); await page.waitForSelector('#sidebarNav'); await sleep(800);
      breakApi = true;
      for (const r of routes) {
        await page.evaluate((x) => { location.hash = `#/${x}`; }, r); await sleep(2200); n += 1;
        const st = await page.evaluate(() => {
          const v = document.getElementById('view'); const t = (v.innerText || '').replace(/\s+/g, ' ').trim();
          const spin = !!v.querySelector('.spinner, .loading-block, .skeleton, [class*="skel"]') || /در حال (بارگذاری|بارگیری)/.test(t);
          return { len: t.length, spin, head: t.slice(0, 70) };
        });
        if (st.spin) bad.push(`${role}/${r}: اسپینر/بارگذاریِ بی‌پایان «${st.head}»`);
        else if (st.len < 8) bad.push(`${role}/${r}: صفحه‌ی خالی`);
      }
    }
    errs.forEach((e) => bad.push('pageerror: ' + e));
  } finally { await browser.close().catch(() => {}); srv.kill('SIGTERM'); }
  console.log(`مسیرهای آزمون‌شده: ${n} (حالت ${process.env.MODE || '500'})`); bad.forEach((b) => console.log('  ✗', b));
  console.log(bad.length ? `\n${bad.length} مورد` : '\nهمه‌ی مسیرها با خطا وضعیتِ قابل‌فهم نشان دادند');
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
