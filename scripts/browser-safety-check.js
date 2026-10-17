/** تستِ مرورگریِ «تحویل امن» و «حادثه/بهداشت» برایِ همه‌یِ نقش‌ها (موبایل و دسکتاپ) + صفحه‌یِ عمومیِ کارت */
const { spawn } = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
const PORT = 5400 + Math.floor(Math.random() * 90); const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-sf-')); const SHOTS = process.env.SHOTS_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'hana-sf-shots-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nid = (b) => { let t = 0; for (let i = 0; i < 9; i += 1) t += Number(b[i]) * (10 - i); const r = t % 11; return b + (r < 2 ? r : 11 - r); };
const api = async (p, body, token) => (await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hana-CSRF': '1', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) })).json();
const pw = {};
async function login(u, p) { let r = await api('/api/auth/login', { username: u, password: pw[u] || p }); if (r.mustChangePassword) { const np = `${p}Zz9!x`; await api('/api/auth/change-password', { oldPassword: pw[u] || p, newPassword: np }, r.token); pw[u] = np; r = await api('/api/auth/login', { username: u, password: np }); } return r; }
const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass += 1; else fail += 1; console.log(`  ${c ? '✓' : '✗'} ${m}${!c && x ? '  ' + JSON.stringify(x).slice(0, 220) : ''}`); };

(async () => {
  const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Founder-Pass-1405' }, stdio: 'ignore' });
  for (let i = 0; i < 80; i += 1) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* wait */ } await sleep(250); }
  const puppeteer = require('puppeteer-core'); let exe = process.env.CHROME_PATH; let args = ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
  if (!exe) { const chromium = require('@sparticuz/chromium'); exe = await chromium.executablePath(); args = [...chromium.args, ...args]; }
  const F = await login('founder', 'Founder-Pass-1405');
  const cls = await api('/api/classes/addClass', { name: 'الف', capacity: 10 }, F.token); const tn = nid('111222333'), sn = nid('444555666'), pn = nid('777888999');
  const tch = await api('/api/manager/addTeacher', { fullName: 'معلم نمونه', nationalId: tn, phone: '09120000001', classId: cls.id }, F.token);
  const stu = await api('/api/manager/addStudent', { fullName: 'سارا احمدی', nationalId: sn, parentNationalId: pn, parentName: 'ولی احمدی', parentPhone: '09121111111', classId: cls.id, tuitionAmount: 1000000 }, F.token);
  const T = await login(tn, tch.credentials.password), P = await login(pn, stu.credentials.password);
  const per = await api('/api/pickup/savePerson', { fullName: 'پدربزرگ احمدی', relation: 'پدربزرگ', idLast4: '4321', imageUrl: PIC }, P.token);
  let pk = (await api('/api/pickup/createPickup', { studentIds: [stu.studentId], personId: per.id }, P.token)).pickup;
  const tk = await api('/api/pickup/getTicket', { pickupId: pk.id }, P.token);
  await api('/api/incidents/create', { studentId: stu.studentId, type: 'Fall', severity: 'Attention', location: 'Hand', description: 'در حیاط زمین خورد و دستش خراش برداشت', action: 'شست‌وشو' }, T.token);
  await api('/api/incidents/create', { studentId: stu.studentId, type: 'Fever', severity: 'Urgent', description: 'تب ۳۸٫۵ داشت', parentCalled: true }, T.token);

  const browser = await puppeteer.launch({ args, executablePath: exe, headless: 'shell' });
  const open = async (token, w, h) => {
    const page = await browser.newPage(); const errs = []; page.__errs = errs;
    page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|sw\.js/.test(m.text())) errs.push(m.text()); });
    await page.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
    await page.goto(BASE + '/sw.js', { waitUntil: 'load' }); await page.evaluate(() => { localStorage.clear(); localStorage.setItem('hana_push_dismissed_at', String(Date.now())); localStorage.setItem('hana_in', '1'); });
    await page.setCookie({ name: 'hana_sid', value: token, url: BASE, httpOnly: true, sameSite: 'Strict' });
    return page;
  };
  const go = async (page, route) => { await page.goto(`${BASE}/panel.html#/${route}`, { waitUntil: 'load' }); await sleep(1500); await page.waitForSelector('.sf', { timeout: 12000 }); await sleep(400); };
  const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  const shot = (page, n) => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  try {
    for (const [w, h] of [[375, 780], [1280, 860]]) {
      if (w === 1280) pk = (await api('/api/pickup/createPickup', { studentIds: [stu.studentId], personId: per.id }, P.token)).pickup;
      console.log(`— ولی @${w}`);
      let page = await open(P.token, w, h); await go(page, 'pickup');
      ok(!!(await page.$('#sfNew')) && (await page.$$('[data-tk]')).length >= 1, 'صفحه‌یِ تحویل: دکمه‌یِ ثبت + بلیتِ فعال'); ok(await noHScroll(page), 'بدونِ اسکرولِ افقی'); await shot(page, `parent-pickup-${w}`);
      await page.click('[data-tk]'); await page.waitForSelector('.sf-qrcard svg', { timeout: 8000 }); await sleep(400);
      ok(await page.evaluate(() => !!document.querySelector('.sf-code') && document.querySelector('.sf-qrcard svg').getBoundingClientRect().width > 150), 'بلیت: QR و کدِ ۶ رقمی نمایش داده شد'); await shot(page, `parent-ticket-${w}`);
      await page.click('.sf-x'); await sleep(300);
      await page.click('#sfNew'); await page.waitForSelector('.sf-sheet', { timeout: 5000 }); await sleep(300); await shot(page, `parent-new-${w}`);
      ok(await page.evaluate(() => document.querySelectorAll('.sf-opt').length >= 2), 'فرمِ ثبت: گزینه‌هایِ تحویل‌گیرنده');
      await page.click('#sfGo'); await page.waitForSelector('.sf-qrcard svg', { timeout: 8000 }); ok(true, 'صدورِ بلیتِ جدید از UI'); await page.keyboard.press('Escape'); await sleep(300);
      ok(errs0(page), 'بدونِ خطایِ کنسول (تحویل)', page.__errs);
      await go(page, 'incidents'); ok((await page.$$('[data-inc]')).length >= 2 && !!(await page.$('[data-h]')), 'ولی: دو گزارش + پروفایلِ بهداشتی'); ok(await noHScroll(page), 'بدونِ اسکرولِ افقی (حادثه)'); await shot(page, `parent-inc-${w}`);
      await page.click('[data-inc]'); await page.waitForSelector('#sfAck', { timeout: 5000 }); await shot(page, `parent-inc-detail-${w}`); await page.click('#sfAck'); await sleep(900);
      ok(await page.evaluate(() => document.querySelectorAll('.sf-chip.ok').length >= 1), 'ولی «دیدم» زد'); ok(errs0(page), 'بدونِ خطایِ کنسول (حادثه)', page.__errs);
      await page.click('[data-h]'); await page.waitForSelector('#hAl', { timeout: 5000 }); await shot(page, `parent-health-${w}`); await page.close();

      console.log(`— معلم @${w}`);
      page = await open(T.token, w, h); await go(page, 'pickup');
      ok(!!(await page.$('#sfScan')) && !!(await page.$('#sfCode')), 'معلم: دکمه‌هایِ اسکن و ورودِ کد'); ok(await noHScroll(page), 'بدونِ اسکرولِ افقی'); await shot(page, `teacher-pickup-${w}`);
      await page.click('#sfScan'); await page.waitForSelector('.sf-scan video', { timeout: 5000 }); await sleep(900); ok(await page.evaluate(() => !!document.querySelector('.sf-frame')), 'اسکنر باز شد (دوربینِ مجازی)'); await shot(page, `teacher-scan-${w}`);
      await page.click('#sfScCode'); await page.waitForSelector('#sfMc', { timeout: 4000 }); await page.type('#sfMc', pk.code); await page.click('#sfMcGo'); await page.waitForSelector('.sf-verdict', { timeout: 8000 }); await sleep(500);
      ok(await page.evaluate(() => /معتبر|انتظار/.test(document.querySelector('.sf-verdict').textContent)), 'نتیجه‌یِ اسکن با کد: بلیتِ معتبر/منتظرِ تأیید'); await shot(page, `teacher-verdict-${w}`);
      ok(await page.evaluate(() => document.querySelector('#sfOk').disabled === true), 'دکمه‌یِ «تحویل شد» تا تأییدِ ولی غیرفعال است');
      await api('/api/pickup/respondApproval', { pickupId: pk.id, approve: true }, P.token); await page.waitForFunction(() => document.querySelector('.sf-verdict.ok'), { timeout: 9000 }); await sleep(300);
      await page.click('#sfIdc'); ok(await page.evaluate(() => document.querySelector('#sfOk').disabled === false), 'پس از تأییدِ ولی و تطبیقِ هویت فعال می‌شود'); await shot(page, `teacher-ready-${w}`);
      await page.click('#sfOk'); await page.waitForSelector('.sf-done', { timeout: 6000 }); ok(true, 'تحویل ثبت شد'); await page.keyboard.press('Escape'); await sleep(600);
      await go(page, 'incidents'); await page.click('#sfNewInc'); await page.waitForSelector('.sf-kids', { timeout: 6000 }); await page.click('.sf-kid'); await page.waitForSelector('.sf-types', { timeout: 4000 }); await page.click('.sf-type[data-t="Fall"]'); await sleep(200); await page.click('.sf-sev [data-s="Attention"]');
      await page.click('.sf-body [data-z="Hand"]'); await shot(page, `teacher-inc-step2-${w}`); await page.click('#sfNx'); await page.waitForSelector('#sfDs', { timeout: 4000 }); await page.click('[data-ph]'); await page.click('[data-a]'); await shot(page, `teacher-inc-step3-${w}`);
      await page.click('#sfSend'); await page.waitForSelector('.sf-done', { timeout: 6000 }); ok(true, 'گزارشِ حادثه از UI ثبت شد'); await page.keyboard.press('Escape'); await sleep(500); ok(errs0(page), 'بدونِ خطایِ کنسول (معلم)', page.__errs); await page.close();

      console.log(`— مؤسس @${w}`);
      page = await open(F.token, w, h); await go(page, 'pickup'); await page.click('#sfTabs [data-t="history"]'); await sleep(900); ok((await page.$$('[data-pk]')).length >= 1, 'تاریخچه نمایش داده شد'); await shot(page, `founder-pickup-${w}`);
      await page.click('#sfTabs [data-t="settings"]'); await sleep(700); ok((await page.$$('[data-set]')).length === 2, 'تنظیماتِ امنیتی'); ok(await noHScroll(page), 'بدونِ اسکرولِ افقی');
      await go(page, 'incidents'); ok(await page.evaluate(() => document.querySelectorAll('.sf-stat').length === 4), 'آمارِ حادثه'); await shot(page, `founder-inc-${w}`); ok(errs0(page), 'بدونِ خطایِ کنسول (مؤسس)', page.__errs); await page.close();
    }
    console.log('— صفحه‌یِ عمومیِ کارت');
    const pg = await browser.newPage(); await pg.setViewport({ width: 390, height: 800, isMobile: true, hasTouch: true });
    await pg.goto(tk.url.replace(/^https?:\/\/[^/]+/, BASE), { waitUntil: 'load' }); await sleep(500);
    ok(await pg.evaluate(() => !!document.querySelector('.qr svg') || /استفاده شده|غیرفعال/.test(document.body.textContent)), 'کارتِ عمومی رندر شد'); ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'کارتِ عمومی: بدونِ اسکرولِ افقی');
    await shot(pg, 'public-card'); await pg.close();
  } catch (e) { fail += 1; console.log('  ✗ استثنا:', e.stack.split('\n').slice(0, 3).join(' | ')); } finally { await browser.close(); srv.kill(); }
  console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق — تصاویر: ${SHOTS}`); process.exit(fail ? 1 : 0);
  function errs0(p) { return p.__errs.length === 0; }
})();
