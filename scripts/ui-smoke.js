/**
 * تستِ دودِ رابط (بدونِ مرورگر): سرور را با دیتابیسِ موقت بالا می‌آورد، با jsdom صفحه‌ی /panel را
 * با توکنِ واقعی لود می‌کند و بررسی می‌کند داشبورد رندر می‌شود، خطای JS نداریم، و کلیدِ تیره/روشن
 * در «تنظیمات» کار می‌کند. (چیدمان/رنگِ واقعی را نمی‌سنجد — برای آن مرورگرِ واقعی لازم است.)
 */
const { spawn } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const PORT = 3400 + Math.floor(Math.random() * 400);
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-ui-'));
const BASE = `http://127.0.0.1:${PORT}`;
let pass = 0, fail = 0;
const check = (name, ok, extra) => { ok ? pass++ : fail++; console.log(`  ${ok ? '✓' : '✗'} ${name}${ok ? '' : ' — ' + (extra || '')}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (url, body, token) => fetch(BASE + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) }).then((r) => r.json());

(async () => {
  const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DB_DRIVER: 'json', DATA_DIR: DATA }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 40; i++) { try { await fetch(BASE + '/panel'); break; } catch (e) { await sleep(250); } }
    const login = await post('/api/auth/login', { username: 'founder', password: 'Preschool@1404' });
    check('ورود مؤسس', login.success, JSON.stringify(login));
    await post('/api/auth/change-password', { oldPassword: 'Preschool@1404', newPassword: 'Str0ng!Pass1' }, login.token);

    const errors = [];
    const vc = new VirtualConsole();
    vc.on('jsdomError', (e) => errors.push(e.message)); vc.on('error', (e) => errors.push(String(e)));
    const dom = await JSDOM.fromURL(BASE + '/panel', {
      runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
      beforeParse(w) {
        w.localStorage.setItem('token', login.token);
        w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
        w.IntersectionObserver = w.IntersectionObserver || class { observe() {} disconnect() {} unobserve() {} };
        w.requestAnimationFrame = (cb) => setTimeout(cb, 0);
        w.scrollTo = () => {};
        w.fetch = (u, o) => fetch(new URL(u, BASE).href, o);   // jsdom بدونِ fetch است؛ به fetchِ Node وصل می‌کنیم
      }
    });
    const { document } = dom.window;
    for (let i = 0; i < 40 && !document.querySelector('.hx-kpis'); i++) await sleep(250);

    check('داشبورد مدیر رندر شد (.hx-kpis)', !!document.querySelector('.hx-kpis'));
    check('چهار کاشیِ KPI', document.querySelectorAll('.hx-kpi').length === 4, String(document.querySelectorAll('.hx-kpi').length));
    check('KPIِ شمارشی بدونِ حلقه‌ی ساختگی', document.querySelectorAll('.hx-kpi .hx-kpi-ring').length === 0);
    check('سربرگِ صفحه', !!document.querySelector('.hx-hero h2'));
    check('پنلِ مالی و اخبار', document.querySelectorAll('.hx-panel').length >= 3);
    check('تم پیش‌فرض روشن', !document.documentElement.hasAttribute('data-theme'));

    dom.window.location.hash = '#/settings';
    for (let i = 0; i < 40 && !document.getElementById('themeSeg'); i++) await sleep(250);
    const seg = document.getElementById('themeSeg');
    check('کارتِ «ظاهرِ برنامه» در تنظیمات', !!seg);
    if (seg) {
      seg.querySelector('[data-theme-set="dark"]').click();
      check('کلیکِ «تاریک» → data-theme=dark', document.documentElement.getAttribute('data-theme') === 'dark');
      check('ذخیره در localStorage', dom.window.localStorage.getItem('hana-theme') === 'dark');
      check('aria-pressed به‌روز شد', seg.querySelector('[data-theme-set="dark"]').getAttribute('aria-pressed') === 'true');
      seg.querySelector('[data-theme-set="light"]').click();
      check('بازگشت به روشن', !document.documentElement.hasAttribute('data-theme'));
    }

    /* ---------- بخشِ مالی ---------- */
    dom.window.location.hash = '#/finance';
    for (let i = 0; i < 40 && !document.querySelector('.fl-tabs .hs-stats, .hs-stats'); i++) await sleep(250);
    check('مالی: تب‌ها و کاشی‌های آماری رندر شد', !!document.querySelector('.fl-tabs') && document.querySelectorAll('.hs-stat').length >= 4, String(document.querySelectorAll('.hs-stat').length));
    const tabs = document.querySelectorAll('.fl-tabs .hs-tab');
    check('مالی: نُه تب', tabs.length === 9, String(tabs.length));
    check('مالی: aria-selected روی تبِ فعال', document.querySelectorAll('.fl-tabs [aria-selected="true"]').length === 1);
    check('مالی: جدولِ داده‌ی نمودار برای صفحه‌خوان', !!document.querySelector('table.sr-only caption'));
    const stats = Array.from(document.querySelectorAll('.hs-stat-tx b')).map((b) => b.textContent);
    check('مالی: بدونِ «م» مبهم در کاشی‌ها', !stats.some((t) => /\sم$/.test(t)), stats.join(' | '));

    const U = dom.window.HanaUI;
    check('amountWords: ۱٬۵۰۰٬۰۰۰ → «۱٫۵ میلیون»', U.amountWords(1500000) === '۱٫۵ میلیون تومان'.replace(' تومان', ''), U.amountWords(1500000));
    check('amountWords: مبلغِ کوچک → خالی', U.amountWords(500) === '');
    check('money(): جداکننده‌ی فارسی ٬', dom.window.HanaPanel.money(1234567) === '۱٬۲۳۴٬۵۶۷ تومان', dom.window.HanaPanel.money(1234567));

    const payBtn = document.getElementById('flNewPay');
    check('مالی: دکمه‌ی ثبتِ پرداخت', !!payBtn);
    if (payBtn) {
      payBtn.click();
      for (let i = 0; i < 20 && !document.getElementById('pm_amount'); i++) await sleep(100);
      const amt = document.getElementById('pm_amount');
      check('مودالِ پرداخت باز شد', !!amt);
      if (amt) {
        amt.value = '2500000'; amt.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
        const pv = document.querySelector('.amt-preview');
        check('پیش‌نمایشِ زنده‌ی مبلغ', !!pv && pv.classList.contains('on') && pv.textContent.includes('۲٬۵۰۰٬۰۰۰') && pv.textContent.includes('میلیون'), pv && pv.textContent);
      }
    }

    check('بدونِ خطای JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
    dom.window.close();
  } catch (e) { fail++; console.log('  ✗ استثنا:', e.stack || e); }
  finally { srv.kill(); await sleep(400); fs.rmSync(DATA, { recursive: true, force: true }); }
  console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق`);
  process.exit(fail ? 1 : 0);
})();
