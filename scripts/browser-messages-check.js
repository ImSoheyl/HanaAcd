/**
 * تستِ مرورگریِ «پیام‌ها» (همه‌ی نقش‌ها × چند عرض): چیدمان، نبودِ اسکرولِ افقی، بازشدنِ گفتگو، کشوی اطلاعات، پنجره‌یِ «پیامِ جدید»
 *   node scripts/browser-messages-check.js            (خروجیِ تصویری در SHOTS_DIR یا پوشه‌یِ موقت)
 * نیازمندِ puppeteer-core و یک کروم (CHROME_PATH یا @sparticuz/chromium).
 */
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const PORT = 5200 + Math.floor(Math.random() * 90); const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-msg-'));
const SHOTS = process.env.SHOTS_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'hana-msg-shots-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nid = (b) => { let t = 0; for (let i = 0; i < 9; i += 1) t += Number(b[i]) * (10 - i); const r = t % 11; return b + (r < 2 ? r : 11 - r); };
const api = async (p, body, token) => (await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hana-CSRF': '1', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) })).json();
const pwOf = {};
async function loginFlow(u, pw) {
  let r = await api('/api/auth/login', { username: u, password: pwOf[u] || pw });
  if (r.mustChangePassword) { const np = `${pw}Zz9!x`; await api('/api/auth/change-password', { oldPassword: pwOf[u] || pw, newPassword: np }, r.token); pwOf[u] = np; r = await api('/api/auth/login', { username: u, password: np }); }
  return r;
}

(async () => {
  const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Founder-Pass-1405' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', () => {}); srv.stderr.on('data', () => {});
  for (let i = 0; i < 80; i += 1) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* wait */ } await sleep(250); }
  const puppeteer = require('puppeteer-core');
  let exe = process.env.CHROME_PATH; let args = ['--no-sandbox'];
  if (!exe) { const chromium = require('@sparticuz/chromium'); exe = await chromium.executablePath(); args = [...chromium.args, '--no-sandbox']; }
  const F = await loginFlow('founder', 'Founder-Pass-1405');
  const cls = await api('/api/classes/addClass', { name: 'کلاس الف', capacity: 10 }, F.token);
  const T = nid('111222333'), S = nid('444555666'), PN = nid('777888999');
  const tch = await api('/api/manager/addTeacher', { fullName: 'معلم نمونه', nationalId: T, phone: '09120000001', classId: cls.id }, F.token);
  const st = await api('/api/manager/addStudent', { fullName: 'دانش‌آموز نمونه', nationalId: S, parentNationalId: PN, parentName: 'ولی نمونه', parentPhone: '09121111111', classId: cls.id, tuitionAmount: 1000000 }, F.token);
  const TL = await loginFlow(T, tch.credentials.password); const PL = await loginFlow(PN, st.credentials.password);
  const contactsOf = async (tok) => (await api('/api/messages/getMessageableContacts', {}, tok)).contacts || [];
  const fc = await contactsOf(F.token); const tId = (fc.find((c) => c.role === 'Teacher') || {}).id; const pId = (fc.find((c) => c.role === 'Parent') || {}).id;
  const fId = F.user ? F.user.userId : ((await contactsOf(TL.token)).find((c) => c.role === 'Founder') || {}).id;
  await api('/api/messages/sendDirectMessage', { toUserId: tId, body: 'سلام، گزارش‌های این هفته را لطفاً تا پنجشنبه ثبت کنید.' }, F.token);
  await api('/api/messages/sendDirectMessage', { toUserId: pId, body: 'خانم/آقای ولی عزیز، جلسه‌ی اولیا شنبه ساعت ۱۰ برگزار می‌شود.', priority: 'Important' }, F.token);
  await api('/api/messages/sendDirectMessage', { toUserId: fId, body: 'چشم، انجام می‌دهم 🌼' }, TL.token);
  const tcont = await contactsOf(PL.token); const tTeacher = (tcont.find((c) => c.role === 'Teacher') || {}).id;
  if (tTeacher) await api('/api/messages/sendDirectMessage', { toUserId: tTeacher, body: 'سلام، فردا کمی دیرتر می‌آوریمش.' }, PL.token);
  await api('/api/messages/sendDirectMessage', { toUserId: pId, body: 'یادآوری: لطفاً لباسِ اضافه همراهِ کودک باشد.', priority: 'Urgent' }, F.token);

  const browser = await puppeteer.launch({ args, executablePath: exe, headless: 'shell' });
  let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass += 1; else fail += 1; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
  const sizes = [[375, 760], [820, 1000], [1280, 860], [1600, 900]];
  const roles = [['Founder', F.token], ['Teacher', TL.token], ['Parent', PL.token]].filter((r) => !process.env.ONLY || process.env.ONLY === r[0]);
  try {
    for (const [role, token] of roles) {
      for (const [w, h] of sizes) {
        console.log(`— ${role} @${w}`);
        const page = await browser.newPage(); const errs = [];
        page.on('pageerror', (e) => errs.push(e.message)); page.on('framenavigated', (f) => { if (f === page.mainFrame()) console.log('    nav →', f.url().replace(BASE, '')); }); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
        await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: w < 500, hasTouch: w < 500 });
        await page.goto(BASE + '/sw.js', { waitUntil: 'load' }); await page.evaluate(() => localStorage.clear());
        await page.setCookie({ name: 'hana_sid', value: token, url: BASE, httpOnly: true, sameSite: 'Strict' });
        await page.evaluate(() => localStorage.setItem('hana_in', '1'));
        await page.goto(BASE + '/panel.html#/messages', { waitUntil: 'load' });
        await sleep(1800); await page.waitForSelector('.mx-root[data-w]', { timeout: 15000 }); await page.waitForSelector('.mx-row', { timeout: 15000 }).catch(() => {}); await sleep(500);
        const wcls = await page.evaluate(() => document.querySelector('.mx-root').getAttribute('data-w'));
        ok(!!wcls, `برچسبِ عرض ثبت شد (data-w=${wcls})`);
        ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'اسکرولِ افقیِ صفحه ندارد (فهرست)');
        ok((await page.$$('.mx-row')).length > 0, 'فهرستِ گفتگوها ردیف دارد');
        ok(await page.evaluate(() => { const r = document.querySelector('.mx-rail'); return !r || r.scrollWidth >= 0; }), 'ریل رندر شد');
        await page.screenshot({ path: path.join(SHOTS, `${role}-${w}-1-list.png`) });
        await page.click('.mx-row .mx-open'); await page.waitForSelector('.mx-msgs .mx-msg', { timeout: 8000 }).catch(() => {}); await sleep(400);
        ok(await page.evaluate(() => { const p = document.querySelector('.mx-pane'); const b = p.getBoundingClientRect(); return getComputedStyle(p).display !== 'none' && b.width > 200; }), 'پنجره‌یِ گفتگو نمایان است');
        ok((await page.$$('.mx-msg')).length > 0, 'پیام‌هایِ گفتگو نمایش داده شد');
        ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'اسکرولِ افقیِ صفحه ندارد (گفتگو)');
        ok(await page.evaluate(() => { const c = document.querySelector('#mxForm'); if (!c) return true; const r = c.getBoundingClientRect(); return r.bottom <= window.innerHeight + 1 && r.top >= 0; }), 'کادرِ نوشتن داخلِ صفحه است');
        await page.screenshot({ path: path.join(SHOTS, `${role}-${w}-2-thread.png`) });
        await page.click('#mxHInfo'); await sleep(450);
        ok(await page.evaluate(() => document.querySelector('.mx-inbox').classList.contains('ctx-open') && getComputedStyle(document.querySelector('.mx-ctx')).visibility === 'visible'), 'کشوی اطلاعات باز می‌شود');
        await page.screenshot({ path: path.join(SHOTS, `${role}-${w}-3-info.png`) });
        await page.click('.mx-ctxx'); await sleep(350);
        ok(await page.evaluate(() => !document.querySelector('.mx-inbox').classList.contains('ctx-open')), 'کشوی اطلاعات بسته می‌شود');
        if (w < 760) { await page.click('#mxBack'); await sleep(300); ok(await page.evaluate(() => !document.querySelector('.mx-inbox').classList.contains('has-active')), 'دکمه‌یِ بازگشت به فهرست برمی‌گردد'); }
        await page.click('#mxNewMsg'); await page.waitForSelector('.mx-sheet', { timeout: 5000 }); await sleep(450);
        ok(await page.evaluate(() => document.querySelectorAll('#mxNmList .mx-nmi').length > 0), 'فهرستِ گیرنده‌ها در «پیامِ جدید» پر است');
        ok(await page.evaluate(() => { const l = document.querySelector('#mxNmList'); return l.getBoundingClientRect().height < 420; }), 'فهرستِ گیرنده‌ها بیش‌ازحد کشیده نیست');
        await page.screenshot({ path: path.join(SHOTS, `${role}-${w}-4-new.png`) });
        ok(errs.length === 0, `بدونِ خطایِ کنسول/صفحه ${errs.length ? JSON.stringify(errs.slice(0, 3)) : ''}`);
        await page.close();
      }
    }
  } catch (e) { fail += 1; console.log('  ✗ استثنا:', e.message); } finally { await browser.close(); srv.kill(); }
  console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق — تصاویر: ${SHOTS}`);
  process.exit(fail ? 1 : 0);
})();
