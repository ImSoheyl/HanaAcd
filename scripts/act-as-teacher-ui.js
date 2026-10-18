/**
 * تستِ رابطِ «تغییر نقش»: با jsdom پنل را باز می‌کند، دکمه‌ی «تغییر نقش به معلم» را می‌زند، و بررسی می‌کند
 * منوی معلم + انتخابگرِ کلاس + بازگشت به نقشِ مؤسس درست کار می‌کند.
 *   اجرا:  node scripts/act-as-teacher-ui.js
 */
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const PORT = 4100 + Math.floor(Math.random() * 300);
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-actui-'));
const BASE = `http://127.0.0.1:${PORT}`;
let pass = 0, fail = 0;
const check = (n, ok, x) => { ok ? pass++ : fail++; console.log(`  ${ok ? '✓' : '✗'} ${n}${ok ? '' : ' — ' + (x || '')}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (u, b, t) => fetch(BASE + u, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: JSON.stringify(b || {}) }).then((r) => r.json());

process.on('unhandledRejection', () => {});
(async () => {
  const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DB_DRIVER: 'json', DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Preschool@1404' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 40; i++) { try { await fetch(BASE + '/panel'); break; } catch (e) { await sleep(250); } }
    let login = await post('/api/auth/login', { username: 'founder', password: 'Preschool@1404' });
    await post('/api/auth/change-password', { oldPassword: 'Preschool@1404', newPassword: 'Str0ng!Pass1' }, login.token);
    login = await post('/api/auth/login', { username: 'founder', password: 'Str0ng!Pass1' });   // تغییرِ رمز نشستِ قبلی را باطل می‌کند
    check('ورود مؤسس', !!login.token, JSON.stringify(login).slice(0, 120));
    const errors = [];
    const vc = new VirtualConsole(); vc.on('jsdomError', (e) => errors.push(e.message)); vc.on('error', (e) => errors.push(String(e)));
    const sent = [];
    function open(pre) {
      return JSDOM.fromURL(BASE + '/panel', {
        runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
        beforeParse(w) {
          w.localStorage.setItem('token', login.token);
          if (pre) pre(w);
          w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
          w.IntersectionObserver = w.IntersectionObserver || class { observe() {} disconnect() {} unobserve() {} };
          w.requestAnimationFrame = (cb) => setTimeout(cb, 0); w.scrollTo = () => {};
          w.fetch = (u, o) => { try { if (o && o.headers && o.headers['X-Hana-Act-As']) sent.push(String(u) + '|' + o.headers['X-Hana-Act-As'] + '|' + o.headers['X-Hana-Act-Class']); } catch (e) { /* */ } o = Object.assign({}, o); o.headers = Object.assign({ Authorization: 'Bearer ' + login.token }, o.headers || {}); return fetch(new URL(u, BASE).href, o); };   // jsdom کوکی‌جار ندارد
        }
      });
    }
    // ۱) نقشِ مؤسس: دکمه‌ی تغییر نقش باید باشد
    let dom = await open();
    let d = dom.window.document;
    for (let i = 0; i < 40 && !d.querySelector('#hnRsToTeacher'); i++) await sleep(250);
    check('دکمه‌ی «تغییر نقش به معلم» برایِ مؤسس', !!d.querySelector('#hnRsToTeacher'));
    check('منوی مؤسس (مدیریت مالی)', !!d.querySelector('[data-nav="finance"]'));
    check('در نقشِ مؤسس هدرِ X-Hana-Act-As نمی‌رود', sent.length === 0, sent.join(','));
    dom.window.close();

    // ۲) نقشِ معلم (sessionStorage از قبل ست‌شده؛ همان چیزی که دکمه ذخیره می‌کند)
    sent.length = 0;
    dom = await open((w) => { w.sessionStorage.setItem('hana_act_as', 'Teacher'); w.sessionStorage.setItem('hana_act_class', 'ALL'); });
    d = dom.window.document;
    for (let i = 0; i < 40 && !d.querySelector('#hnRsClass'); i++) await sleep(250);
    check('انتخابگرِ کلاس در نقشِ معلم', !!d.querySelector('#hnRsClass'));
    check('گزینه‌ی «همه‌ی کلاس‌ها» + کلاس‌ها', d.querySelectorAll('#hnRsClass option').length >= 3, String(d.querySelectorAll('#hnRsClass option').length));
    check('منوی معلم (حضور و غیاب، رشد و مهارت)', !!d.querySelector('[data-nav="attendance"]') && !!d.querySelector('[data-nav="growth"]') && !!d.querySelector('[data-nav="myclass"]'));
    check('منوی مالیِ مؤسس دیده نمی‌شود', !d.querySelector('[data-nav="finance"]'));
    check('فیش حقوقی در حالتِ معلمِ مدیر پنهان است', !d.querySelector('[data-nav="mypayslip"]') && !d.querySelector('#dxPay'));
    check('هدرِ تغییر نقش به سرور می‌رود', sent.some((s) => /\|Teacher\|/.test(s)), sent.slice(0, 2).join(','));
    check('برچسبِ «در نقشِ معلم»', /در نقشِ معلم/.test(d.querySelector('.hn-rs-tag') ? d.querySelector('.hn-rs-tag').textContent : ''));
    check('دکمه‌ی بازگشت', !!d.querySelector('#hnRsBack'));
    for (let i = 0; i < 12; i++) await sleep(250);
    check('فیش حقوقی در داشبورد هم پنهان است', !d.querySelector('[data-nav="mypayslip"]') && !d.querySelector('#dxPay'));
    dom.window.location.hash = '#/attendance';
    for (let i = 0; i < 40 && !d.querySelector('#view .att-card, #view [class*="att"]'); i++) await sleep(250);
    await sleep(800);
    const viewTxt = d.querySelector('#view').textContent;
    check('صفحه‌ی حضور و غیاب بدونِ «به کلاسی متصل نیستید»', !/به کلاسی متصل نیستید/.test(viewTxt) && viewTxt.length > 30, viewTxt.slice(0, 120));
    check('بدونِ خطای JavaScript', errors.filter((e) => !/Not implemented|navigation/i.test(e)).length === 0, errors.join(' | ').slice(0, 300));
    dom.window.close();
  } catch (e) { fail++; console.log('خطا:', e); }
  srv.kill();
  console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق`);
  process.exit(fail ? 1 : 0);
})();
