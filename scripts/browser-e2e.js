/**
 * تستِ سرتاسریِ «مرورگرِ واقعی» (Chromium) — ورود از UI، تغییرِ رمزِ اجباری، کوکیِ HttpOnly، CSP، /uploads، خروج.
 *   node scripts/browser-e2e.js        (نیازمندِ @sparticuz/chromium و puppeteer-core که جزوِ dependencies هستند)
 */
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');

const PORT = 4900 + Math.floor(Math.random() * 90); const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-e2e-'));
let pass = 0; let fail = 0;
const ok = (n, c, x) => { if (c) { pass += 1; console.log(`  ✓ ${n}`); } else { fail += 1; console.log(`  ✗ ${n} ${x ? JSON.stringify(x).slice(0, 300) : ''}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Founder-Temp-1405' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', () => {}); srv.stderr.on('data', () => {});
  for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* wait */ } await sleep(250); }
  const chromium = require('@sparticuz/chromium'); const puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ args: [...chromium.args, '--no-sandbox'], executablePath: await chromium.executablePath(), headless: 'shell' });
  const problems = []; // CSP violations / page errors / console errors
  const watch = async (page, tag) => {
    await page.evaluateOnNewDocument(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ← ${e.blockedURI}`)); });
    page.on('pageerror', (e) => problems.push(`[${tag}] pageerror: ${String(e.message).slice(0, 160)}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`[${tag}] console.error: ${m.text().slice(0, 160)}`); });
  };
  const csp = (page) => page.evaluate(() => window.__csp || []);
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 900 }); await watch(page, 'app');
    console.log('— صفحه‌ی اصلی و CSP');
    const resp = await page.goto(BASE + '/', { waitUntil: 'networkidle2' });
    const cspHeader = resp.headers()['content-security-policy'] || '';
    ok('هدرِ CSP با script-src \'self\' ارسال می‌شود', /script-src 'self'/.test(cspHeader) && !/script-src[^;]*unsafe/.test(cspHeader), cspHeader);
    ok('ورودِ landing بدونِ نقضِ CSP بالا آمد', (await csp(page)).length === 0, await csp(page));

    console.log('— ورود از رابطِ کاربری (dispatcherِ data-onclick)');
    await page.evaluate(() => document.querySelector('[data-onclick="openLogin()"]').click());
    await page.waitForSelector('#loginUsername', { visible: true, timeout: 5000 });
    await page.type('#loginUsername', 'founder'); await page.type('#loginPassword', 'Founder-Temp-1405');
    await Promise.all([page.waitForNavigation({ waitUntil: 'load', timeout: 20000 }), page.evaluate(() => document.querySelector('#loginBtn').click())]);
    ok('بعد از ورود به /panel.html می‌رود', page.url().endsWith('/panel.html'), page.url());

    console.log('— تغییرِ رمزِ اجباری');
    await page.waitForSelector('#forcedPwForm', { visible: true, timeout: 8000 });
    ok('پنجره‌ی تغییرِ رمزِ اجباری نمایش داده شد', true);
    await page.keyboard.press('Escape'); await sleep(200);
    ok('با Escape بسته نمی‌شود (قفل)', !!(await page.$('#forcedPwForm')));
    await page.type('#fp_old', 'Founder-Temp-1405'); await page.type('#fp_new', 'Founder-New-1405'); await page.type('#fp_new2', 'Founder-New-1405');
    await Promise.all([page.waitForNavigation({ waitUntil: 'load', timeout: 20000 }), page.evaluate(() => document.querySelector('#forcedPwForm').requestSubmit())]);
    await page.waitForSelector('#sidebarNav a, #sidebarNav button', { timeout: 10000 });
    ok('بعد از تغییرِ رمز پنل کامل بارگذاری شد', !(await page.$('#forcedPwForm')) && !!(await page.$('#sidebarNav')));

    console.log('— ذخیره‌ی نشست');
    const st = await page.evaluate(() => ({ cookie: document.cookie, ls: { token: localStorage.getItem('token'), in: localStorage.getItem('hana_in') } }));
    ok('کوکیِ نشست برای JS نامرئی است (HttpOnly)', !/hana_sid/.test(st.cookie), st.cookie);
    ok('هیچ توکنی در localStorage نیست', !st.ls.token && st.ls.in === '1', st.ls);
    const cookies = await page.cookies(); const sid = cookies.find((c) => c.name === 'hana_sid');
    ok('کوکی HttpOnly + SameSite=Strict', !!sid && sid.httpOnly === true && sid.sameSite === 'Strict', sid);

    console.log('— مسیرهای پنل بدونِ نقضِ CSP');
    for (const r of ['dashboard', 'people', 'classes', 'finance', 'news', 'messages', 'settings', 'enrollments']) { await page.evaluate((x) => { location.hash = `#/${x}`; }, r); await sleep(900); }
    const v = await csp(page);
    ok('هیچ نقضِ CSP در ۸ مسیر', v.length === 0, v);
    const view = await page.evaluate(() => (document.getElementById('view') || {}).innerText || '');
    ok('محتوای صفحه رندر شده است', view.length > 20, view.slice(0, 80));

    console.log('— /uploads');
    fs.mkdirSync(path.join(DATA, 'uploads', 'receipts'), { recursive: true });
    fs.writeFileSync(path.join(DATA, 'uploads', 'receipts', 'e2e.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')); // PNGِ ۱×۱ معتبر
    const authed = await page.evaluate(async () => (await fetch('/uploads/receipts/e2e.png')).status);
    ok('با نشست رسید باز می‌شود', authed === 200, authed);
    const anonStatus = (await fetch(BASE + '/uploads/receipts/e2e.png')).status; // بدونِ کوکی = ناشناس
    ok('ناشناس رسید را نمی‌بیند (401)', anonStatus === 401, anonStatus);
    const imgOk = await page.evaluate(() => new Promise((res) => { const i = new Image(); i.onload = () => res('loaded'); i.onerror = () => res('error'); i.src = '/uploads/receipts/e2e.png?x=' + Date.now(); }));
    ok('<img src="/uploads/…"> در مرورگر با کوکیِ نشست واقعاً بارگذاری می‌شود', imgOk === 'loaded', imgOk);

    console.log('— خروج');
    await Promise.all([page.waitForNavigation({ waitUntil: 'load', timeout: 20000 }), page.evaluate(() => document.getElementById('logoutBtn').click())]);
    ok('بعد از خروج به صفحه‌ی اصلی برمی‌گردد', new URL(page.url()).pathname === '/', page.url());
    const left = (await page.cookies()).find((c) => c.name === 'hana_sid');
    ok('کوکیِ نشست پاک شد', !left, left);
    const after = await page.evaluate(async () => (await (await fetch('/api/auth/session')).json()).valid);
    ok('نشست دیگر معتبر نیست', after === false, after);
    // ───────── سناریوی معلم (نقشِ دوم) + سوکت ─────────
    console.log('— معلم: ورود، تغییرِ رمز، کارتِ دانش‌آموز، سوکتِ کوکیایی');
    const api = async (p, body, token) => (await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) })).json();
    const F = (await api('/api/auth/login', { username: 'founder', password: 'Founder-New-1405' })).token;
    const nid = (b) => { let t = 0; for (let i = 0; i < 9; i += 1) t += Number(b[i]) * (10 - i); const r = t % 11; return b + (r < 2 ? r : 11 - r); };
    const cls = await api('/api/classes/addClass', { name: 'کلاس e2e', capacity: 10 }, F);
    const tn = nid('111222333');
    const tch = await api('/api/manager/addTeacher', { fullName: 'معلم e2e', nationalId: tn, phone: '09120000001', classId: cls.id }, F);
    const stRes = await api('/api/manager/addStudent', { fullName: 'دانش‌آموز e2e', nationalId: nid('444555666'), parentNationalId: nid('777888999'), parentName: '<img src=x onerror=window.__pwn=1>ولی', parentPhone: '09121111111', allergies: '<b>حساسیت</b>', classId: cls.id, tuitionAmount: 12000000, tuitionTitle: 'شهریه', installmentCount: 3, installmentStartDate: '1405/07/01' }, F);
    ok('ثبتِ دانش‌آموزِ آزمایشی موفق بود', stRes.success === true, stRes.message);
    const wsFrames = []; const cdp = await page.createCDPSession(); await cdp.send('Network.enable');
    cdp.on('Network.webSocketFrameReceived', (e) => wsFrames.push(String(e.response.payloadData).slice(0, 40)));
    await page.goto(BASE + '/', { waitUntil: 'networkidle2' });
    await page.evaluate(() => document.querySelector('[data-onclick="openLogin()"]').click());
    await page.waitForSelector('#loginUsername', { visible: true }); await page.type('#loginUsername', tn); await page.type('#loginPassword', tch.credentials.password);
    try { await Promise.all([page.waitForNavigation({ waitUntil: 'load', timeout: 20000 }), page.evaluate(() => document.querySelector('#loginBtn').click())]); } catch (e) { console.log('   [debug] login nav failed; page text:', (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 300)); throw e; }
    await page.waitForSelector('#forcedPwForm', { visible: true, timeout: 8000 });
    await page.type('#fp_old', tch.credentials.password); await page.type('#fp_new', 'Teacher-New-1405'); await page.type('#fp_new2', 'Teacher-New-1405');
    await Promise.all([page.waitForNavigation({ waitUntil: 'load', timeout: 20000 }), page.evaluate(() => document.querySelector('#forcedPwForm').requestSubmit())]);
    await page.waitForSelector('#sidebarNav', { timeout: 10000 });
    await page.evaluate(() => { location.hash = '#/myclass'; }); await sleep(1500);
    const cards = await page.$$('[data-mc-open]'); ok('معلم دانش‌آموزِ کلاسش را می‌بیند', cards.length >= 1, cards.length);
    if (cards.length) { await page.evaluate(() => document.querySelector('[data-mc-open]').click()); await sleep(900); }
    const sheet = await page.evaluate(() => ({ marks: document.querySelectorAll('img[src="x"]').length, pwn: !!window.__pwn, text: document.body.innerText.includes('<img src=x onerror') }));
    ok('نامِ ولیِ مخرب در کارتِ دانش‌آموز به‌صورتِ متنِ امن نمایش داده می‌شود (نه عنصرِ img)', sheet.marks === 0 && sheet.pwn === false && sheet.text, sheet);
    await page.evaluate(() => { location.hash = '#/messages'; }); await sleep(2500);
    ok('سوکت با کوکیِ HttpOnly وصل شد (فریمِ ورودیِ socket.io رسید)', wsFrames.some((f) => /^0\{|^40|^42/.test(f)), wsFrames.slice(0, 4));
    ok('در سناریوی معلم هم نقضِ CSP نبود', (await csp(page)).length === 0, await csp(page));
    ok('در کلِ مسیر هیچ pageerror/console.error نبود', problems.length === 0, problems);
  } finally { await browser.close().catch(() => {}); srv.kill('SIGTERM'); }
  console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
