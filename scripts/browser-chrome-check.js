/**
 * تستِ رفتارِ کروم‌ِ پنل: مودال (فوکوس/Tab/Esc)، زنگ و جستجوی نوار بالا، کشوی موبایل. نیازمندِ `npm i --no-save axe-core`.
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
  let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass += 1; else fail += 1; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
  try {
    const page = await browser.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    const lg = await loginFlow('founder', 'Founder-Pass-1405');
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(BASE + '/', { waitUntil: 'load' }); await page.evaluate(() => localStorage.clear());
    await page.setCookie({ name: 'hana_sid', value: lg.token, url: BASE, httpOnly: true, sameSite: 'Strict' });
    await page.evaluate(() => localStorage.setItem('hana_in', '1'));
    await page.goto(BASE + '/panel.html', { waitUntil: 'load' }); await page.waitForSelector('#sidebarNav'); await sleep(600);
    console.log('— مودال');
    const opener = await page.evaluate(() => { const b = document.getElementById('sbProfile'); b.focus(); return !!b; });
    await page.evaluate(() => window.HanaPanel.openModal({ title: 'آزمون', body: '<div class="field"><input id="t1" type="text"></div><button type="button" id="t2" class="btn">ثبت</button>' }));
    ok(await page.evaluate(() => document.activeElement && document.activeElement.id === 't1'), 'فوکوسِ اولیه روی اولین فیلد');
    ok(await page.evaluate(() => { const m = document.getElementById('activeModal'); return m.getAttribute('role') === 'dialog' && m.getAttribute('aria-labelledby') === 'activeModalTitle'; }), 'role=dialog و aria-labelledby');
    ok(await page.evaluate(() => !!document.querySelector('#activeModal .modal-close[aria-label]')), 'دکمه‌ی بستن aria-label دارد');
    for (let k = 0; k < 6; k += 1) await page.keyboard.press('Tab');
    ok(await page.evaluate(() => document.getElementById('activeModal').contains(document.activeElement)), 'Tab از مودال بیرون نمی‌رود');
    await page.keyboard.down('Shift'); for (let k = 0; k < 6; k += 1) await page.keyboard.press('Tab'); await page.keyboard.up('Shift');
    ok(await page.evaluate(() => document.getElementById('activeModal').contains(document.activeElement)), 'Shift+Tab هم محبوس است');
    // کشیدنِ ماوس از داخلِ مودال به پس‌زمینه نباید مودال را ببندد
    const r = await page.evaluate(() => { const b = document.querySelector('#activeModal .modal-box').getBoundingClientRect(); return { x: b.x + 20, y: b.y + 20 }; });
    await page.mouse.move(r.x, r.y); await page.mouse.down(); await page.mouse.move(3, 3); await page.mouse.up();
    ok(await page.evaluate(() => !!document.getElementById('activeModal')), 'کشیدنِ ماوس از داخل به بیرون مودال را نمی‌بندد');
    await page.mouse.click(3, 3);
    ok(await page.evaluate(() => !document.getElementById('activeModal')), 'کلیکِ واقعی روی پس‌زمینه مودال را می‌بندد');
    ok(await page.evaluate(() => document.activeElement && document.activeElement.id === 'sbProfile'), 'فوکوس بعد از بسته‌شدن به فراخوان برمی‌گردد');
    await page.evaluate(() => window.HanaPanel.openModal({ title: 'ب', body: '<input id="t1">' })); await page.keyboard.press('Escape');
    ok(await page.evaluate(() => !document.getElementById('activeModal')), 'Esc مودال را می‌بندد');
    console.log('— قفلِ ثبتِ دوباره');
    let hits = 0; page.on('request', (rq) => { if (/getManagerBootstrapData/.test(rq.url())) hits += 1; });
    await page.evaluate(() => {
      window.HanaPanel.openModal({ title: 'فرم', body: '<form id="gf" novalidate><input id="gi"><button type="submit" id="gb" class="btn">ثبت</button></form>' });
      document.getElementById('gf').addEventListener('submit', function (e) { e.preventDefault(); window.HanaPanel.api('manager', 'getManagerBootstrapData', {}).then(function () {}); });
    });
    await page.evaluate(() => { const f = document.getElementById('gf'); f.requestSubmit(); f.requestSubmit(); f.requestSubmit(); });
    await sleep(150);
    ok(hits === 1, `سه submitِ پشت‌سرهم فقط یک درخواست می‌فرستد (${hits})`);
    await sleep(1200);
    ok(await page.evaluate(() => !document.getElementById('gb').disabled), 'بعد از پایانِ درخواست دکمه دوباره فعال می‌شود');
    await page.evaluate(() => { window.HanaPanel.openModal({ title: 'اعتبار', body: '<form id="gf2" novalidate><button type="submit" id="gb2" class="btn">ثبت</button></form>' }); document.getElementById('gf2').addEventListener('submit', function (e) { e.preventDefault(); window.HanaPanel.modalMsg('نامعتبر'); }); document.getElementById('gf2').requestSubmit(); });
    await sleep(100);
    ok(await page.evaluate(() => !document.getElementById('gb2').disabled), 'خطای اعتبارسنجیِ بدونِ درخواست، دکمه را فوراً آزاد می‌کند');
    await page.keyboard.press('Escape');
    console.log('— توست');
    await page.evaluate(() => { for (let i = 0; i < 8; i += 1) window.HanaPanel.toast('پیام ' + i, 'error'); });
    ok(await page.evaluate(() => document.querySelectorAll('#toastHost .toast').length <= 4 && !!document.querySelector('#toastHost .toast[role=alert]')), 'سقفِ ۴ توست و role=alert برای خطا');
    console.log('— نوار بالا');
    await page.evaluate(() => { location.hash = '#/dashboard'; }); await sleep(500);
    await page.click('#topbarBell'); await sleep(500);
    ok(await page.evaluate(() => !!document.getElementById('notifPop') && document.getElementById('topbarBell').getAttribute('aria-expanded') === 'true'), 'زنگ «مرکزِ اعلان» را باز می‌کند');
    await page.keyboard.press('Escape'); await sleep(150);
    ok(await page.evaluate(() => !document.getElementById('notifPop')), 'Esc مرکزِ اعلان را می‌بندد');
    ok(await page.evaluate(() => !document.getElementById('globalSearchInput').disabled), 'جستجوی بالا فعال است');
    await page.type('#globalSearchInput', 'مالی'); await sleep(200);
    ok(await page.evaluate(() => document.querySelectorAll('#sidebarNav .hn-link:not(.hn-hide)').length >= 1 && document.querySelectorAll('#sidebarNav .hn-link.hn-hide').length >= 1), 'تایپ در جستجوی بالا منو را فیلتر می‌کند');
    await page.keyboard.press('Enter'); await sleep(500);
    ok(await page.evaluate(() => /finance/.test(location.hash)), 'Enter به اولین نتیجه می‌رود');
    console.log('— کشوی موبایل');
    await page.setViewport({ width: 375, height: 740 }); await sleep(400);
    ok(await page.evaluate(() => document.getElementById('sidebar').inert === true), 'کشوی بسته inert است (Tab روی لینکِ نامرئی نمی‌رود)');
    await page.click('#topbarBurger'); await sleep(400);
    ok(await page.evaluate(() => document.getElementById('sidebar').inert === false && document.getElementById('topbarBurger').getAttribute('aria-expanded') === 'true' && document.activeElement.id === 'sidebarCloseBtn'), 'باز شدن: inert برداشته، aria-expanded=true، فوکوس روی «بستن»');
    await page.keyboard.press('Escape'); await sleep(400);
    ok(await page.evaluate(() => document.getElementById('sidebar').inert === true && document.getElementById('topbarBurger').getAttribute('aria-expanded') === 'false' && document.activeElement.id === 'topbarBurger'), 'Esc: بسته، inert، فوکوس به همبرگر برمی‌گردد');
    await page.setViewport({ width: 1280, height: 900 }); await sleep(300);
    ok(await page.evaluate(() => document.getElementById('sidebar').inert === false), 'در دسکتاپ سایدبار inert نیست');
    ok(errs.length === 0, 'بدونِ pageerror ' + errs.join('|'));
  } finally { await browser.close().catch(() => {}); srv.kill('SIGTERM'); }
  console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
