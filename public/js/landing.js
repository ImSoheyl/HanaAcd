/**
 * HANA · LANDING 2026 — منطق و موتورِ حرکتِ صفحه‌ی اول.
 * بدون هیچ وابستگیِ بیرونی؛ IntersectionObserver + rAF + Web Animations.
 * همه‌ی نام‌های عمومیِ قبلی (openLogin/handleLogin/filterNews_/…) حفظ شده‌اند.
 */
(function () {
  'use strict';

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ============================================================
   *  ۱. ابزارهای پایه
   * ============================================================ */
  var PERSIAN_DIGITS_ = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  function fa(input) { return String(input).replace(/[0-9]/g, function (d) { return PERSIAN_DIGITS_[+d]; }); }
  window.toPersianDigits_ = fa;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function escapeHtml(str) {
    if (str === undefined || str === null) return '';
    return String(str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  window.escapeHtml = escapeHtml;

  /* ============================================================
   *  ۲. تاریخ جلالی (فقط برای نمایش)
   * ============================================================ */
  function div_(a, b) { return Math.trunc(a / b); }
  function mod_(a, b) { return a - Math.trunc(a / b) * b; }
  var JALALI_BREAKS_ = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  function jalCal_(jy) {
    var bl = JALALI_BREAKS_.length, gy = jy + 621, leapJ = -14, jp = JALALI_BREAKS_[0], jm, jump, n, i;
    for (i = 1; i < bl; i += 1) { jm = JALALI_BREAKS_[i]; jump = jm - jp; if (jy < jm) break; leapJ += div_(jump, 33) * 8 + div_(mod_(jump, 33), 4); jp = jm; }
    n = jy - jp; leapJ += div_(n, 33) * 8 + div_(mod_(n, 33) + 3, 4);
    if (mod_(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    var leapG = div_(gy, 4) - div_((div_(gy, 100) + 1) * 3, 4) - 150;
    return { gy: gy, march: 20 + leapJ - leapG };
  }
  function g2d_(gy, gm, gd) {
    var d = div_((gy + div_(gm - 8, 6) + 100100) * 1461, 4) + div_(153 * mod_(gm + 9, 12) + 2, 5) + gd - 34840408;
    return d - div_(div_(gy + 100100 + div_(gm - 8, 6), 100) * 3, 4) + 752;
  }
  function d2g_(jdn) {
    var j = 4 * jdn + 139361631;
    j = j + div_(div_(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    var i = div_(mod_(j, 1461), 4) * 5 + 308;
    var gm = mod_(div_(i, 153), 12) + 1;
    var gy = div_(j, 1461) - 100100 + div_(8 - gm, 6);
    return { gy: gy, gm: gm, gd: div_(mod_(i, 153), 5) + 1 };
  }
  function d2j_(jdn) {
    var gy = d2g_(jdn).gy;
    var jy = gy - 621, r = jalCal_(jy), jdn1f = g2d_(gy, 3, r.march), k = jdn - jdn1f, jm, jd;
    if (k >= 0) { if (k <= 185) { jm = 1 + div_(k, 31); jd = mod_(k, 31) + 1; return { jy: jy, jm: jm, jd: jd }; } k -= 186; }
    else { jy -= 1; k += 179; }
    jm = 7 + div_(k, 30); jd = mod_(k, 30) + 1;
    return { jy: jy, jm: jm, jd: jd };
  }
  function toJalaliDisplay(dateStr) {
    if (!dateStr) return '';
    var d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    var j = d2j_(g2d_(d.getFullYear(), d.getMonth() + 1, d.getDate()));
    return fa(j.jy + '/' + String(j.jm).padStart(2, '0') + '/' + String(j.jd).padStart(2, '0'));
  }
  window.toJalaliDisplay = toJalaliDisplay;

  /* ============================================================
   *  ۳. موتورِ ظهور (reveal) — با stagger خودکار
   * ============================================================ */
  function initReveal() {
    var targets = $$('[data-x-reveal], .x-step');
    if (REDUCED || !('IntersectionObserver' in window)) {
      targets.forEach(function (el) { el.classList.add('is-in'); });
      $$('.x-sec, .x-hero').forEach(function (s) { s.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        var host = e.target.closest('.x-sec');
        if (host) host.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    targets.forEach(function (el) { io.observe(el); });
  }

  /* ============================================================
   *  ۴. شمارنده‌ی اعداد
   * ============================================================ */
  function countUp(el) {
    var target = parseFloat(el.getAttribute('data-count')) || 0;
    var suffix = el.getAttribute('data-suffix') || '';
    if (REDUCED) { el.textContent = fa(target) + suffix; return; }
    var dur = 1400, t0 = null;
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min((ts - t0) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 4);            // easeOutQuart
      el.textContent = fa(Math.round(target * eased)) + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function initCounters() {
    var nodes = $$('[data-count]');
    if (!nodes.length) return;
    if (!('IntersectionObserver' in window)) { nodes.forEach(countUp); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        countUp(e.target);
        io.unobserve(e.target);
      });
    }, { threshold: 0.6 });
    nodes.forEach(function (n) { io.observe(n); });
  }


  /* ============================================================
   *  ۵. Kinetic typography — شکستنِ عنوان به «کلمه» (نه حرف: حروفِ فارسی به‌هم می‌چسبند)
   * ============================================================ */
  function splitWords(root) {
    var n = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (ch) {
        if (ch.nodeType === 3) {
          var parts = ch.nodeValue.split(/(\s+)/), frag = document.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span'); w.className = 'x-w';
            var s = document.createElement('span'); s.textContent = p; s.style.setProperty('--i', n++);
            w.appendChild(s); frag.appendChild(w);
          });
          node.replaceChild(frag, ch);
        } else if (ch.nodeType === 1) { walk(ch); }
      });
    })(root);
  }
  function initKinetic() {
    // تیترهای بخش‌ها هم kinetic می‌شوند (به‌جای reveal ساده)
    $$('.x-head h2[data-x-reveal]').forEach(function (h) { h.removeAttribute('data-x-reveal'); h.setAttribute('data-kin', ''); h.style.removeProperty('--x-d'); });
    var els = $$('[data-kin]');
    if (REDUCED) { els.forEach(function (el) { el.classList.add('is-in'); }); return; }
    els.forEach(function (el) { el.classList.add('x-kin'); splitWords(el); });
    var hero = $('#heroTitle');
    if (hero) {   // تیترِ هیرو تا رسیدنِ متنِ ویرایش‌شده‌ی مدیر (حداکثر ۴۰۰ms) منتظر می‌ماند تا پرشِ متن دیده نشود
      hero.style.setProperty('--kd', '120ms');
      Promise.race([siteContent_(), new Promise(function (r) { setTimeout(r, 400); })]).then(function () { requestAnimationFrame(function () { requestAnimationFrame(function () { hero.classList.add('is-in'); }); }); });
    }
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.2 }) : null;
    els.forEach(function (el) { if (el === hero) return; if (io) io.observe(el); else el.classList.add('is-in'); });
  }

  /* حلقه‌ی حضور در کارت داشبورد — وقتی دیده شد پر می‌شود */
  function initRings() {
    var rings = $$('.x-ring');
    if (!('IntersectionObserver' in window) || REDUCED) { rings.forEach(function (r) { r.classList.add('is-in'); }); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { threshold: 0.5 });
    rings.forEach(function (r) { io.observe(r); });
  }

  /* ============================================================
   *  ۶. اسکرول: نوارِ پیشرفت (fallback)، هدر شیشه‌ای، بخشِ فعال، ساقه‌ی ثبت‌نام
   *     نوار پیشرفت و پارالاکسِ هیرو در مرورگرهای پشتیبان با CSS scroll-timeline انجام می‌شود.
   * ============================================================ */
  var NATIVE_SDT = !!(window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()'));

  function initScrollFx() {
    var bar = $('#xProgress'), nav = $('#xNav');
    var links = $$('#xNavLinks a');
    var secs = links.map(function (a) { return document.getElementById(a.getAttribute('data-sec')); });
    var vine = $('#xVine'), heroWrap = $('.x-hero-photo-wrap');
    var ticking = false;

    function frame() {
      ticking = false;
      var y = window.pageYOffset, vh = window.innerHeight;
      var max = document.documentElement.scrollHeight - vh;
      if (bar && !NATIVE_SDT) bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(y / max, 1) : 0) + ')';
      if (nav) nav.classList.toggle('is-stuck', y > 24);

      var mid = y + vh * 0.34, active = -1;
      secs.forEach(function (s, i) { if (s && s.offsetTop <= mid) active = i; });
      links.forEach(function (a, i) { var on = i === active; a.classList.toggle('is-active', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });

      if (vine) {
        var r = vine.getBoundingClientRect();
        vine.style.setProperty('--vine', Math.max(0, Math.min((vh * 0.7 - r.top) / r.height, 1)) * 100 + '%');
      }
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    frame();
  }

  /* ============================================================
   *  ۷. «یک روز در حاناکیدز» — صحنه‌ی فشرده: آسمان + خورشیدِ متحرک روی کمان + ۶ ساعت
   *     خودکار جلو می‌رود (فقط وقتی دیده می‌شود و تا وقتی کاربر دست نزده).
   * ============================================================ */
  function initDay() {
    var root = $('#xDayx'); if (!root) return;
    var tabs = $$('.x-dayx-tab', root), sun = $('#xSun'), bar = $('#xDayBar');
    var elTime = $('#xDayTime'), elTitle = $('#xDayTitle'), elDesc = $('#xDayDesc'), txt = $('#xDayTxt');
    var N = tabs.length, cur = 0, timer = null, userTouched = false, visible = false, raf = null, curT = 0;
    var STEP = 5200;
    function tOf(i) { return 0.06 + 0.88 * (i / (N - 1)); }                 // موقعیتِ ۰..۱ روی کمان (صبح = راست)
    function place(t) {
      var x = (10 + 580 * t) / 600, y = Math.pow(1 - t, 2) * 146 + 2 * (1 - t) * t * -70 + t * t * 146;
      sun.style.right = (x * 100).toFixed(2) + '%'; sun.style.top = (y / 150 * 100).toFixed(2) + '%';
    }
    function moveSun(to) {
      if (raf) cancelAnimationFrame(raf);
      if (REDUCED) { curT = to; place(to); return; }
      var from = curT, t0 = performance.now(), D = 900;
      (function step(now) {
        var k = Math.min((now - t0) / D, 1), e = 1 - Math.pow(1 - k, 3);
        curT = from + (to - from) * e; place(curT);
        if (k < 1) raf = requestAnimationFrame(step);
      })(t0);
    }
    function restartBar() {
      bar.classList.remove('run'); void bar.offsetWidth;
      if (!userTouched && visible && !REDUCED) { bar.style.setProperty('--dur', STEP + 'ms'); bar.classList.add('run'); }
      bar.classList.toggle('full', userTouched || REDUCED);
    }
    function show(i, byUser) {
      if (byUser) userTouched = true;
      cur = (i + N) % N;
      tabs.forEach(function (b, k) { var on = k === cur; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
      root.setAttribute('data-i', cur);
      var b = tabs[cur];
      function write() { elTime.textContent = b.getAttribute('data-time'); elTitle.textContent = b.getAttribute('data-title'); elDesc.textContent = b.getAttribute('data-desc'); txt.classList.remove('is-out'); elTime.classList.remove('is-out'); }
      if (REDUCED) write(); else { txt.classList.add('is-out'); elTime.classList.add('is-out'); setTimeout(write, 170); }
      moveSun(tOf(cur)); restartBar(); schedule();
    }
    function schedule() {
      clearTimeout(timer);
      if (userTouched || REDUCED || !visible) return;
      timer = setTimeout(function () { show(cur + 1, false); }, STEP);
    }
    tabs.forEach(function (b, k) {
      b.addEventListener('click', function () { show(k, true); });
      b.addEventListener('keydown', function (e) {
        var d = (e.key === 'ArrowLeft') ? 1 : (e.key === 'ArrowRight') ? -1 : 0;   // RTL
        if (!d) return; e.preventDefault(); show(cur + d, true); tabs[cur].focus();
      });
    });
    curT = tOf(0); place(curT); tabs.forEach(function (b, k) { b.tabIndex = k === 0 ? 0 : -1; });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; restartBar(); schedule(); }, { threshold: 0.45 }).observe(root);
    }
  }

  /* ============================================================
   *  ۸. تعامل اشاره‌گر: tilt، spotlight، دکمه‌ی مغناطیسی، ripple
   *     (فقط transform — بدون layout thrashing؛ خواندن‌ها قبل از نوشتن‌ها)
   * ============================================================ */
  function initPointerFx() {
    // ripple روی همه‌ی دکمه‌ها (لمسی هم)
    if (!REDUCED) document.addEventListener('pointerdown', function (e) {
      var b = e.target.closest && e.target.closest('.x-btn, .x-submit'); if (!b) return;
      var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2;
      var s = document.createElement('span'); s.className = 'x-ripple';
      s.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
      b.appendChild(s); setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 650);
    }, { passive: true });

    if (REDUCED || window.matchMedia('(hover: none)').matches) return;

    $$('[data-tilt]').forEach(function (card) {
      var max = parseFloat(card.getAttribute('data-tilt-max')) || 8, raf = null;
      card.addEventListener('pointermove', function (e) {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = null;
          var r = card.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
          card.style.transform = 'perspective(1200px) rotateY(' + (-px * max).toFixed(2) + 'deg) rotateX(' + (py * max).toFixed(2) + 'deg) translateZ(10px)';
        });
      });
      card.addEventListener('pointerleave', function () { card.style.transform = ''; });
    });

    $$('[data-spotlight]').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left) + 'px'); card.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });

    $$('[data-magnetic]').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        btn.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1) + 'px,' + ((e.clientY - r.top - r.height / 2) * 0.32).toFixed(1) + 'px)';
      });
      btn.addEventListener('pointerleave', function () { btn.style.transform = ''; });
    });
  }

  /* ============================================================
   *  ۹. نوارِ متحرکِ ارزش‌ها
   * ============================================================ */
  function initRibbon() {
    var host = $('#xRibbon'); if (!host) return;
    var items = ['شفافیتِ کامل برای والدین', 'گزارشِ روزانه', 'پرونده‌ی رشد', 'مونته‌سوری و استعدادمحور', 'کلاس‌های کم‌جمعیت', 'تغذیه‌ی سالم و تحت‌نظر', 'ارتباطِ مستقیم با مربی', 'محیطِ امن و شاد'];
    var html = items.map(function (t) { return '<span class="x-ribbon-item">' + escapeHtml(t) + '<i></i></span>'; }).join('');
    host.innerHTML = html + html;   // دو نسخه برای حلقه‌ی بی‌درز (حرکتِ −۵۰٪)
  }

  /* ============================================================
   *  ۱۰. منوی موبایل + اسکرولِ نرم + لینک‌های #
   * ============================================================ */
  window.toggleLandingMenu = function (open) {
    var m = $('#landingMobileMenu'); if (!m) return;
    m.classList.toggle('open', !!open);
    document.body.style.overflow = open ? 'hidden' : '';
    var b = $('.x-burger'); if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { var c = $('.x-mobile-close'); if (c) setTimeout(function () { c.focus(); }, 60); }
    else if (b) b.focus();
  };
  window.scrollToSection = function (id) {
    var el = document.getElementById(id); if (!el) return;
    var nav = $('#xNav'), offset = nav ? nav.offsetHeight + 14 : 20;
    window.scrollTo({ top: Math.max(el.getBoundingClientRect().top + window.pageYOffset - offset + (id === 'top' ? 0 : 0), 0), behavior: REDUCED ? 'auto' : 'smooth' });
  };
  function initLinks() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return;
      var id = a.getAttribute('href').slice(1); if (!id || !document.getElementById(id)) return;
      e.preventDefault();
      if ($('#landingMobileMenu.open')) toggleLandingMenu(false);
      scrollToSection(id);
    });
  }


  /* ============================================================
   *  ۱۰. پیام‌های فرم
   * ============================================================ */
  window.showMsg = function (id, text, type) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    el.className = 'x-msg show ' + type;
  };
  window.hideMsg = function (id) {
    var el = document.getElementById(id);
    if (el) el.className = 'x-msg';
  };

  /* ============================================================
   *  ۱۱. مربیان
   * ============================================================ */
  /* ============================================================
   *  ۱۱-ب. رسانه‌ی زنده‌ی صفحه‌ی اول — عکسِ هیرو، گالریِ رندوم، نمونه‌ی گزارشِ روزانه
   *  (همه از میانِ محتوایی که مؤسس از پنل تأیید کرده گرفته می‌شود)
   * ============================================================ */
  var CAMERA_SVG_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';
  var TICK_SVG_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

  /* ============================================================
   *  ۱۱-پ. آمارِ واقعی، قفسه‌ی کار، فرم ثبت‌نام، نقشه
   * ============================================================ */
  function loadStats_() {
    var box = $('#xStats'); if (!box) return;
    fetch('/api/public/stats').then(function (r) { return r.json(); }).then(function (d) {
      var any = false;
      $$('.x-stat', box).forEach(function (el) {
        var key = el.getAttribute('data-key'), v = d && d[key];
        if (typeof v !== 'number' || !(v > 0)) return;           // داده‌ی کافی نیست → اصلاً نمایش نده
        var b = $('b', el); b.setAttribute('data-count', v);
        if (key === 'attendance') b.setAttribute('data-suffix', '٪');
        el.hidden = false; any = true;
      });
      if (!any) return;
      box.hidden = false;
      var nodes = $$('.x-stat:not([hidden]) b', box);
      if (!('IntersectionObserver' in window)) { nodes.forEach(countUp); return; }
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { countUp(e.target); io.unobserve(e.target); } }); }, { threshold: 0.6 });
      nodes.forEach(function (n) { io.observe(n); });
    }).catch(function () { /* بدون داده → بدون آمار */ });
  }

  function initShelf_() {
    var tiles = $$('#xShelf .x-tile'), note = $('#xShelfNote'); if (!tiles.length || !note) return;
    tiles.forEach(function (t) {
      t.setAttribute('aria-pressed', 'false');
      t.addEventListener('click', function () {
        tiles.forEach(function (x) { x.setAttribute('aria-pressed', x === t ? 'true' : 'false'); });
        note.textContent = t.getAttribute('data-d') || '';
      });
    });
  }

  function initEnrollUi_() {
    var wrap = $('#enrollChips'), input = $('#enrollCourse'), form = $('#enrollForm'); if (!wrap || !input) return;
    var btns = $$('button', wrap);
    function pick(b, focus) {
      btns.forEach(function (x) { var on = x === b; x.setAttribute('aria-checked', on ? 'true' : 'false'); x.tabIndex = on ? 0 : -1; });
      input.value = b.getAttribute('data-v'); if (focus) b.focus();
    }
    btns.forEach(function (b) { b.addEventListener('click', function () { pick(b); }); });
    wrap.addEventListener('keydown', function (e) {
      var i = btns.indexOf(document.activeElement); if (i < 0) return;
      var d = (e.key === 'ArrowLeft' || e.key === 'ArrowDown') ? 1 : (e.key === 'ArrowRight' || e.key === 'ArrowUp') ? -1 : 0;   // RTL
      if (!d) return; e.preventDefault(); pick(btns[(i + d + btns.length) % btns.length], true);
    });
    if (form) form.addEventListener('reset', function () { setTimeout(function () { pick(btns[0]); }, 0); });
    pick(btns[0]);
  }
  function resetEnroll_() {
    var w = $('#enrollFormWrap'), d = $('#enrollDone'); if (w) w.hidden = false; if (d) d.hidden = true;
    var box = $('#enrollBox'); if (box) box.scrollTop = 0;
  }
  function showEnrollDone_(msg) {
    var w = $('#enrollFormWrap'), d = $('#enrollDone'), t = $('#enrollDoneTxt'); if (!w || !d) return;
    if (t && msg) t.textContent = msg;
    w.hidden = true; d.hidden = false;
    var box = $('#enrollBox'); if (box) box.scrollTop = 0;
    if (!REDUCED) {                                   // کانفتیِ برگ‌مانند
      $$('.x-conf', d).forEach(function (n) { n.remove(); });
      var cols = ['#26A66F', '#C7EA6A', '#139C9A', '#6FD6A3', '#0F7A4B'];
      for (var i = 0; i < 22; i++) {
        var c = document.createElement('i'), a = (Math.PI * 2 * i) / 22 + Math.random() * .4, r = 90 + Math.random() * 120;
        c.className = 'x-conf'; c.setAttribute('aria-hidden', 'true');
        c.style.cssText = '--c:' + cols[i % cols.length] + ';--dx:' + (Math.cos(a) * r).toFixed(0) + 'px;--dy:' + (Math.sin(a) * r - 30).toFixed(0) + 'px;--r:' + ((Math.random() * 540) | 0) + 'deg;--dl:' + (Math.random() * .15).toFixed(2) + 's';
        d.appendChild(c);
      }
    }
  }
  function initMap_() {
    var m = $('.x-map'), wake = $('#xMapWake'); if (!m || !wake) return;
    wake.addEventListener('click', function () { m.classList.add('is-live'); });
  }

  var heroTimer_ = null;

  function loadHero_() {
    var stage = $('.x-hero-photo');
    if (!stage) return;
    fetch('/api/public/hero').then(function (r) { return r.json(); }).then(function (res) {
      var images = (res && res.heroImages && res.heroImages.length) ? res.heroImages : (res && res.heroImageUrl ? [res.heroImageUrl] : []);
      if (heroTimer_) { clearInterval(heroTimer_); heroTimer_ = null; }

      // عکسی از پنل تأیید نشده → همان تصویرِ ثابتِ HTML (/images/hero-photo.jpg) می‌ماند
      if (!images.length) return;

      stage.classList.remove('x-photo-empty');

      if (images.length === 1) {
        stage.classList.remove('x-hero-slides');
        stage.innerHTML = '<img src="' + escapeHtml(images[0]) + '" alt="لحظه‌ای از حاناکیدز" loading="lazy">';
        return;
      }

      stage.classList.add('x-hero-slides');
      stage.innerHTML =
        images.map(function (url, i) {
          return '<div class="x-hero-slide' + (i === 0 ? ' is-active' : '') + '"><img src="' + escapeHtml(url) + '" alt="لحظه‌ای از حاناکیدز" loading="lazy"></div>';
        }).join('') +
        '<div class="x-hero-dots">' +
          images.map(function (u, i) { return '<span' + (i === 0 ? ' class="on"' : '') + '></span>'; }).join('') +
        '</div>';

      var cur = 0;
      var slides = stage.querySelectorAll('.x-hero-slide');
      var dots = stage.querySelectorAll('.x-hero-dots span');
      heroTimer_ = setInterval(function () {
        slides[cur].classList.remove('is-active');
        dots[cur].classList.remove('on');
        cur = (cur + 1) % slides.length;
        slides[cur].classList.add('is-active');
        dots[cur].classList.add('on');
      }, 4200);
    }).catch(function () {});
  }
  window.loadHero_ = loadHero_;

  /* محتوای قابل‌ویرایشِ صفحه‌ی اول (لوگو/برند، عکس‌های فضا، کارت‌های نمونه) — از «رسانه‌ی صفحه‌ی اول» در پنل */
  var siteP_ = null;
  function siteContent_() {
    if (!siteP_) siteP_ = fetch('/api/public/siteContent').then(function (r) { return r.json(); }).catch(function () { return null; });
    return siteP_;
  }
  function setText_(el, v) { if (el && v) el.textContent = v; }
  function applyHero_(h) {
    var t = $('#heroTitle'), lede = $('.x-lede'), eb = $('.x-eyebrow');
    if (h.title && t) {
      var i = h.highlight ? h.title.indexOf(h.highlight) : -1;
      t.innerHTML = i < 0 ? escapeHtml(h.title) : escapeHtml(h.title.slice(0, i)) + '<em>' + escapeHtml(h.highlight) + '</em>' + escapeHtml(h.title.slice(i + h.highlight.length));
      if (!REDUCED) splitWords(t);
    }
    if (h.lede && lede) lede.textContent = h.lede;
    if (h.eyebrow && eb) { var dot = document.createElement('i'); eb.textContent = ''; eb.appendChild(dot); eb.appendChild(document.createTextNode(h.eyebrow)); }
  }
  function loadSiteContent_() {
    siteContent_().then(function (c) {
      if (!c) return;
      var b = c.brand || {};
      $$('.x-mark').forEach(function (m) {
        if (b.logoUrl) { m.classList.add('has-img'); m.innerHTML = '<img src="' + escapeHtml(b.logoUrl) + '" alt="" decoding="async">'; }
      });
      $$('img.x-logo').forEach(function (i) { if (b.logoUrl) i.src = b.logoUrl; });  // لوگوی پیش‌فرض = لوگوی حاناکیدز؛ اگر مدیر در «رسانه‌ی صفحه‌ی اول» لوگوی دیگری گذاشته باشد همان
      $$('.x-brand-txt').forEach(function (t) { setText_($('b', t), b.name); setText_($('small', t), b.tag); });
      applyHero_(c.hero || {});
      var d = c.dash || {}, dash = $('.x-dash');
      if (dash) {
        setText_($('.x-dash-title span', dash), d.title);
        if (typeof d.percent === 'number') {
          var ring = $('.x-ring', dash); setText_($('.x-ring b', dash), fa(d.percent) + '٪');
          if (ring) ring.style.setProperty('--off', (163 * (1 - d.percent / 100)).toFixed(1));
        }
        setText_($('.x-dash-top strong', dash), d.presentText ? fa(d.presentText) : '');
        var lis = $$('.x-dash-list li b', dash);
        if (typeof d.activities === 'number' && lis[0]) lis[0].textContent = fa(d.activities);
        if (typeof d.messages === 'number' && lis[1]) lis[1].textContent = fa(d.messages);
      }
      var l = c.ledger || {}, card = $('.x-ledger');
      if (card && !card.hasAttribute('data-live')) {
        setText_($('.x-ledger-who b', card), l.title); setText_($('.x-ledger-who small', card), l.sub);
        setText_($('.av', card), l.avatar); setText_($('.x-stamp', card), l.stamp); setText_($('.x-note', card), l.note);
        $$('.x-row', card).forEach(function (row, i) { if (l.rows && l.rows[i] && row.lastChild) row.lastChild.textContent = l.rows[i]; });
      }
    });
  }

  function loadGallery_() {
    var grid = $('.x-gallery');
    if (!grid) return;
    var pub = fetch('/api/public/gallery?limit=6').then(function (r) { return r.json(); }).catch(function () { return []; });
    Promise.all([siteContent_(), pub]).then(function (res) {
      var items = ((res[0] && res[0].space) || []).map(function (x) { return { imageUrl: x.url, caption: x.caption }; });
      (res[1] || []).forEach(function (p) { if (items.length < 6) items.push(p); });
      // نه عکسِ منتخبِ مدیر، نه آلبومِ عمومی → تصاویرِ ثابتِ HTML (classroom-*.jpg) می‌مانند
      if (!items.length) return;
      grid.classList.remove('x-gallery-empty');
      grid.innerHTML = items.map(function (p, i) {
        return '<div class="x-gallery-item" role="button" tabindex="0" aria-label="بزرگ‌نمایی تصویر" data-x-reveal style="--x-d:' + (i % 6) * 60 + 'ms">' +
          '<img loading="lazy" src="' + escapeHtml(p.imageUrl) + '" alt="' + escapeHtml(p.caption || 'لحظه‌ای از حاناکیدز') + '">' +
          (p.caption ? '<span class="x-gallery-cap">' + escapeHtml(p.caption) + '</span>' : '') +
          '</div>';
      }).join('');
      initReveal();
    });
  }
  window.loadGallery_ = loadGallery_;

  var reportTimer_ = null;

  function firstNameOf_(fullName) {
    var s = String(fullName || '').trim();
    if (!s) return '';
    return s.split(/\s+/)[0];
  }

  function renderReportInto_(card, rep) {
    card.setAttribute('data-live', '1');
    var badge = card.querySelector('.x-stamp');
    if (badge) badge.textContent = rep.moodEmoji || '🙂';
    var av = card.querySelector('.x-ledger-head .av');
    if (av) av.textContent = firstNameOf_(rep.studentName).charAt(0) || 'ه';
    var nameEl = card.querySelector('.x-ledger-who b');
    if (nameEl) nameEl.textContent = rep.studentName ? ('گزارشِ روزانه‌ی ' + rep.studentName) : 'نمونه‌ی گزارشِ روزانه';
    var who = card.querySelector('.x-ledger-who small');
    if (who) who.textContent = 'امروز' + (rep.className ? ' · کلاس ' + rep.className : '');
    var body = card.querySelector('.x-ledger-body');
    if (!body) return;
    var rows = [];
    if (rep.meal) rows.push(rep.meal);
    if (rep.sleep) rows.push(rep.sleep);
    var html = rows.map(function (txt) {
      return '<div class="x-row"><span class="tick">' + TICK_SVG_ + '</span>' + escapeHtml(txt) + '</div>';
    }).join('');
    if (rep.note) html += '<p class="x-note">' + escapeHtml(rep.note) + '</p>';
    if (html) body.innerHTML = html;
  }

  function loadSampleReport_() {
    var card = $('.x-ledger');
    if (!card) return;
    fetch('/api/public/sampleReports?limit=6').then(function (r) { return r.json(); }).then(function (reports) {
      if (reportTimer_) { clearInterval(reportTimer_); reportTimer_ = null; }
      if (!reports || !reports.length) return; // نمونه‌ی پیش‌فرضِ استاتیکِ HTML همان می‌ماند

      renderReportInto_(card, reports[0]);

      var dots = card.querySelector('.x-ledger-dots');
      if (!dots) {
        dots = document.createElement('div');
        dots.className = 'x-ledger-dots';
        card.appendChild(dots);
      }
      dots.innerHTML = (reports.length > 1)
        ? reports.map(function (_, i) { return '<span' + (i === 0 ? ' class="on"' : '') + '></span>'; }).join('')
        : '';

      if (reports.length <= 1) return;

      var cur = 0;
      var dotEls = dots.querySelectorAll('span');
      reportTimer_ = setInterval(function () {
        card.classList.add('is-fading');
        setTimeout(function () {
          cur = (cur + 1) % reports.length;
          renderReportInto_(card, reports[cur]);
          Array.prototype.forEach.call(dotEls, function (d, i) { d.classList.toggle('on', i === cur); });
          card.classList.remove('is-fading');
        }, 380);
      }, 5200);
    }).catch(function () {});
  }
  window.loadSampleReport_ = loadSampleReport_;

  function loadTeachersShowcase_() {
    var grid = $('#teachersShowcaseGrid');
    if (!grid) return;
    fetch('/api/public/teachers')
      .then(function (r) { return r.json(); })
      .then(function (teachers) {
        if (!teachers || !teachers.length) {
          grid.innerHTML = '<div class="x-empty">به‌زودی معرفی می‌شوند.</div>';
          return;
        }
        grid.innerHTML = teachers.map(function (t, i) {
          var name = t.fullName || 'مربی';
          var avatar = t.imageUrl
            ? '<img loading="lazy" decoding="async" class="x-teacher-av" src="' + escapeHtml(t.imageUrl) + '" alt="تصویر ' + escapeHtml(name) + '">'
            : '<span class="x-teacher-av">' + escapeHtml(name.trim().charAt(0) || '؟') + '</span>';
          return '<article class="x-teacher" data-x-reveal style="--x-d:' + (i % 6) * 70 + 'ms">' +
            avatar +
            '<h3>' + escapeHtml(name) + '</h3>' +
            '<p>' + escapeHtml(t.specialty || 'مربیِ پیش‌دبستانی') + '</p>' +
            (t.className ? '<span class="x-teacher-class">کلاس ' + escapeHtml(t.className) + '</span>' : '') +
            '</article>';
        }).join('');
        initReveal();
      })
      .catch(function () { grid.innerHTML = '<div class="x-empty">در حال حاضر امکان بارگذاری وجود ندارد.</div>'; });
  }
  window.loadTeachersShowcase_ = loadTeachersShowcase_;

  /* ============================================================
   *  ۱۲. اخبار
   * ============================================================ */
  var NEWS_PUBLIC_CACHE = [];
  var NEWS_FILTER_CAT_ = 'all';

  window.filterNews_ = function (cat) {
    NEWS_FILTER_CAT_ = cat;
    $$('.x-tab').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-cat') === cat);
    });
    renderNews(NEWS_PUBLIC_CACHE);
  };

  function renderNews(items) {
    NEWS_PUBLIC_CACHE = items || [];
    var grid = $('#newsGrid');
    if (!grid) return;
    var filtered = NEWS_FILTER_CAT_ === 'all'
      ? NEWS_PUBLIC_CACHE
      : NEWS_PUBLIC_CACHE.filter(function (n) { return n.category === NEWS_FILTER_CAT_; });

    if (!filtered.length) {
      grid.innerHTML = '<div class="x-empty">' +
        (NEWS_PUBLIC_CACHE.length ? 'موردی در این دسته یافت نشد.' : 'فعلاً خبری منتشر نشده است.') + '</div>';
      return;
    }

    grid.innerHTML = filtered.map(function (n, i) {
      var idx = NEWS_PUBLIC_CACHE.indexOf(n);
      var body = String(n.content || '');
      var short = body.length > 118 ? body.slice(0, 118) + '…' : body;
      var thumb = (n.imageUrls && n.imageUrls[0])
        ? '<div class="x-news-thumb"><img loading="lazy" decoding="async" src="' + escapeHtml(n.imageUrls[0]) + '" alt="تصویر خبر"></div>'
        : '';
      return '<article class="x-news cat-' + escapeHtml(n.category) + '" data-x-reveal style="--x-d:' + (i % 6) * 70 + 'ms">' +
        thumb +
        '<div class="x-news-body">' +
          '<span class="x-chip">' + escapeHtml(n.category) + '</span>' +
          '<h3>' + escapeHtml(n.title) + '</h3>' +
          '<p>' + escapeHtml(short) + '</p>' +
          '<div class="x-news-meta"><span>' + escapeHtml(n.author || '') + '</span><span class="x-num">' + toJalaliDisplay(n.date) + '</span></div>' +
          '<button class="x-news-more" type="button" data-onclick="openNewsDetail(' + idx + ')">مطالعه‌ی کامل' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>' +
          '</button>' +
        '</div>' +
      '</article>';
    }).join('');
    initReveal();
  }
  window.renderNews = renderNews;

  function loadNews() {
    fetch('/api/public/news')
      .then(function (r) { return r.json(); })
      .then(function (items) { renderNews(items); })
      .catch(function () { renderNews([]); });
  }
  window.loadNews = loadNews;

  window.openNewsDetail = function (idx) {
    var n = NEWS_PUBLIC_CACHE[idx];
    if (!n) return;
    var win = window.open('', '_blank');
    if (!win) return;
    win.document.write(
      '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + escapeHtml(n.title) + '</title>' +
      '<link rel="stylesheet" href="/css/fonts.css">' +
      '<style>body{background:#FFFFFF;margin:0;padding:48px 20px;font-family:Vazirmatn,sans-serif}' +
      '.w{max-width:680px;margin:0 auto;background:#fff;border:1px solid #E5EAE6;border-radius:28px;padding:40px 34px;' +
      'box-shadow:0 24px 60px -26px rgba(27,36,32,.2)}h1{font-size:26px;color:#12201A;margin:0 0 10px;line-height:1.5}' +
      '.m{font-size:13px;color:#8B948E;margin:0 0 24px;padding-bottom:20px;border-bottom:1px dashed #E5EAE6}' +
      'p.c{font-size:15px;line-height:2.1;color:#4A5650;white-space:pre-wrap;margin:0}' +
      'img{max-width:100%;border-radius:18px;margin-bottom:22px;display:block}</style></head><body><div class="w">' +
      (n.imageUrls || []).slice(0, 4).map(function (u) { return '<img src="' + escapeHtml(u) + '" alt="">'; }).join('') +
      '<h1>' + escapeHtml(n.title) + '</h1>' +
      '<p class="m">' + escapeHtml(n.author || '') + ' — ' + toJalaliDisplay(n.date) + '</p>' +
      '<p class="c">' + escapeHtml(n.content) + '</p></div></body></html>'
    );
    win.document.close();
  };


  /* ============================================================
   *  ۱۳. مودال‌ها (با تله‌ی فوکوس) + لایت‌باکس
   * ============================================================ */
  var lastFocus = null;
  function focusables(root) {
    return $$('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])', root).filter(function (n) { return n.offsetParent !== null; });
  }
  function openOverlay(id, focusSel) {
    var el = document.getElementById(id); if (!el) return;
    lastFocus = document.activeElement;
    el.classList.add('open'); document.body.style.overflow = 'hidden';
    if (focusSel) setTimeout(function () { var f = $(focusSel); if (f) f.focus(); }, 280);
  }
  function closeOverlay(id) {
    var el = document.getElementById(id); if (!el) return;
    el.classList.remove('open'); document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  window.openLogin   = function () { openOverlay('loginModal', '#loginUsername'); };
  window.closeLogin  = function () { closeOverlay('loginModal'); hideMsg('loginMsg'); };
  window.openEnroll  = function () { resetEnroll_(); openOverlay('enrollModal', '#enrollName'); };
  window.closeEnroll = function () { closeOverlay('enrollModal'); hideMsg('enrollMsg'); };

  document.addEventListener('keydown', function (e) {
    var open = $('.x-overlay.open') || $('#landingMobileMenu.open');
    if (e.key === 'Escape') {
      if ($('#loginModal.open')) closeLogin();
      if ($('#enrollModal.open')) closeEnroll();
      if ($('#landingMobileMenu.open')) toggleLandingMenu(false);
      return;
    }
    if (e.key === 'Tab' && open) {               // فوکوس داخلِ مودال می‌ماند
      var f = focusables(open); if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  function wireOverlayBackdrop() {
    $$('.x-overlay').forEach(function (ov) {
      ov.addEventListener('mousedown', function (e) { if (e.target === ov) { ov.classList.remove('open'); document.body.style.overflow = ''; } });
    });
  }

  /* لایت‌باکس سبک — بر پایه‌ی <dialog>؛ با delegation برای تصاویرِ پویا */
  function initLightbox() {
    var dlg = $('#xLightbox'), grid = $('#xGallery'); if (!dlg || !grid || !dlg.showModal) return;
    var img = $('#xLbImg'), cap = $('#xLbCap'), idx = 0, items = [];
    function show(i) {
      idx = (i + items.length) % items.length;
      var it = items[idx], im = $('img', it), c = $('.x-gallery-cap', it);
      img.src = im.currentSrc || im.src; img.alt = im.alt || ''; cap.textContent = c ? c.textContent : '';
    }
    function open(el) {
      items = $$('.x-gallery-item', grid); show(items.indexOf(el));
      lastFocus = document.activeElement; dlg.showModal();
    }
    grid.addEventListener('click', function (e) { var it = e.target.closest('.x-gallery-item'); if (it) open(it); });
    grid.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('x-gallery-item')) { e.preventDefault(); open(e.target); } });
    $('.x-lb-close', dlg).addEventListener('click', function () { dlg.close(); });
    $('.x-lb-prev', dlg).addEventListener('click', function () { show(idx + 1); });   // RTL: «بعدی» سمتِ راست
    $('.x-lb-next', dlg).addEventListener('click', function () { show(idx - 1); });
    dlg.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') show(idx + 1); if (e.key === 'ArrowRight') show(idx - 1); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.classList.contains('x-lb-in')) dlg.close(); });
    dlg.addEventListener('close', function () { if (lastFocus && lastFocus.focus) lastFocus.focus(); });
  }

  /* ============================================================
   *  ۱۴. فرم‌ها — اعتبارسنجیِ نرم + ارسال
   * ============================================================ */
  function normDigits(s) {
    return String(s || '').replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 1776); })
                          .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); }).replace(/[\s\-]/g, '');
  }
  var RULES = {
    text:  function (v) { return v.trim().length >= 2; },
    phone: function (v) { return /^(\+98|0098|0)?9\d{9}$/.test(normDigits(v)); },
    req:   function (v) { return v.length > 0; }
  };
  function ruleOf(input) {
    if (input.type === 'tel') return 'phone';
    if (input.type === 'password' || input.id === 'loginUsername') return 'req';
    return 'text';
  }
  function checkField(input) {
    var wrap = input.closest('.x-field'); if (!wrap) return true;
    var ok = RULES[ruleOf(input)](input.value);
    wrap.classList.toggle('is-bad', !ok); wrap.classList.toggle('is-good', ok && input.value !== '');
    input.setAttribute('aria-invalid', ok ? 'false' : 'true');
    var err = $('[data-err]', wrap); if (err) { if (!err.id) err.id = input.id + 'Err'; input.setAttribute('aria-describedby', err.id); }
    return ok;
  }
  function validateForm(form) {
    var bad = null;
    $$('input[required],textarea[required]', form).forEach(function (i) { if (!checkField(i) && !bad) bad = i; });
    if (bad) { bad.focus(); var box = form.closest('.x-modal') || form; box.classList.remove('x-shake'); void box.offsetWidth; if (!REDUCED) box.classList.add('x-shake'); }
    return !bad;
  }
  function wireValidation() {
    $$('form .x-field input[required], form .x-field textarea[required]').forEach(function (i) {
      i.addEventListener('blur', function () { if (i.value !== '' || i.closest('.x-field').classList.contains('is-bad')) checkField(i); });
      i.addEventListener('input', function () { if (i.closest('.x-field').classList.contains('is-bad')) checkField(i); });
    });
  }
  function postJSON(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); });
  }

  /* جوانه‌ی ورود: هر فیلدِ پرشده یک برگ می‌دهد؛ ورودِ موفق برگِ سوم را باز می‌کند */
  function initLoginSprout() {
    var sp = $('#xSprout'), u = $('#loginUsername'), p = $('#loginPassword'), eye = $('#loginEye');
    function grow() {
      if (!sp) return;
      var n = (u && u.value.trim() ? 1 : 0) + (p && p.value ? 1 : 0);
      sp.classList.toggle('g1', n >= 1); sp.classList.toggle('g2', n >= 2); sp.classList.remove('g3');
    }
    if (u) u.addEventListener('input', grow);
    if (p) p.addEventListener('input', grow);
    if (eye && p) eye.addEventListener('click', function () {
      var show = p.type === 'password';
      p.type = show ? 'text' : 'password';
      eye.setAttribute('aria-pressed', show ? 'true' : 'false');
      eye.setAttribute('aria-label', show ? 'پنهان‌کردن رمز عبور' : 'نمایش رمز عبور');
      p.focus();
    });
  }

  window.handleLogin = function (evt) {
    evt.preventDefault();
    var form = evt.target; hideMsg('loginMsg');
    if (!validateForm(form)) return false;
    var btn = $('#loginBtn'); btn.disabled = true; btn.textContent = 'در حال ورود…';
    postJSON('/api/auth/login', { username: $('#loginUsername').value.trim(), password: $('#loginPassword').value })
      .then(function (res) {
        if (res.success) {
          btn.textContent = '✓ خوش آمدید';
          var sp = $('#xSprout'); if (sp) { sp.classList.add('g1', 'g2', 'g3'); }
          try { localStorage.removeItem('token'); localStorage.setItem('hana_in', '1'); } catch (e) {} // توکن در کوکیِ HttpOnly است؛ به JS داده نمی‌شود
          setTimeout(function () { window.location.href = '/panel.html'; }, 320);
          return;
        }
        btn.disabled = false; btn.textContent = 'ورود';
        showMsg('loginMsg', res.message || 'ورود ناموفق بود.', 'error');
      })
      .catch(function () { btn.disabled = false; btn.textContent = 'ورود'; showMsg('loginMsg', 'خطای ارتباط با سرور. دوباره تلاش کنید.', 'error'); });
    return false;
  };

  function submitLead(payload, btn, msgId, label, form) {
    btn.disabled = true; btn.textContent = 'در حال ارسال…'; hideMsg(msgId);
    postJSON('/api/public/submitEnrollment', payload)
      .then(function (res) {
        btn.disabled = false; btn.textContent = label;
        if (res.success && msgId === 'enrollMsg') { hideMsg(msgId); showEnrollDone_(res.message); }
        else showMsg(msgId, res.message, res.success ? 'success' : 'error');
        if (res.success) { form.reset(); $$('.x-field', form).forEach(function (f) { f.classList.remove('is-good', 'is-bad'); }); }
      })
      .catch(function () { btn.disabled = false; btn.textContent = label; showMsg(msgId, 'خطای ارتباط با سرور. دوباره تلاش کنید.', 'error'); });
  }
  window.handleEnroll = function (evt) {
    evt.preventDefault();
    var form = evt.target; hideMsg('enrollMsg');
    if (!validateForm(form)) return false;
    submitLead({ name: $('#enrollName').value.trim(), phone: normDigits($('#enrollPhone').value), course: $('#enrollCourse').value, note: $('#enrollNote').value.trim() },
      $('#enrollBtn'), 'enrollMsg', 'ارسال درخواست ثبت‌نام', form);
    return false;
  };
  window.handleContact = function (evt) {
    evt.preventDefault();
    var form = evt.target; hideMsg('contactMsg');
    if (!validateForm(form)) return false;
    submitLead({ name: $('#contactName').value.trim(), phone: normDigits($('#contactPhone').value), course: 'پیام از فرم تماس', note: $('#contactText').value.trim() },
      $('#contactBtn'), 'contactMsg', 'ارسال پیام', form);
    return false;
  };


  /* ============================================================
   *  CSP: هیچ handlerِ inline (onclick/onsubmit) وجود ندارد. data-onclick/data-onsubmit با یک dispatcherِ امن (بدونِ eval) اجرا می‌شوند:
   *  فقط «نامِ تابعِ سراسری(آرگومانِ ساده)» یا «return false»/«return تابع(event)».
   * ============================================================ */
  (function wireDataHandlers() {
    function parseArg(a, evt) {
      a = a.trim();
      if (a === 'event') return evt;
      if (a === 'true') return true;
      if (a === 'false') return false;
      if (/^-?\d+(\.\d+)?$/.test(a)) return Number(a);
      var m = /^'(.*)'$/.exec(a) || /^"(.*)"$/.exec(a);
      return m ? m[1] : undefined;
    }
    function run(code, evt, el) {
      var prevent = false;
      String(code || '').split(';').forEach(function (stmt) {
        stmt = stmt.trim(); if (!stmt) return;
        if (stmt === 'return false') { prevent = true; return; }
        var m = /^(?:return\s+)?([A-Za-z_]\w*)\((.*)\)$/.exec(stmt);
        if (!m || typeof window[m[1]] !== 'function') return;
        var args = m[2].trim() ? m[2].split(',').map(function (a) { return parseArg(a, evt); }) : [];
        var r = window[m[1]].apply(el, args);
        if (/^return\s/.test(stmt) && r === false) prevent = true;
      });
      if (prevent && evt) evt.preventDefault();
    }
    document.addEventListener('click', function (e) {
      var el = e.target.closest && e.target.closest('[data-onclick]');
      if (el) run(el.getAttribute('data-onclick'), e, el);
    });
    document.addEventListener('submit', function (e) {
      var el = e.target.closest && e.target.closest('[data-onsubmit]');
      if (el) run(el.getAttribute('data-onsubmit'), e, el);
    });
  })();

  /* ============================================================
   *  ۱۵. اگر از قبل وارد شده، مستقیم به پنل
   * ============================================================ */
  (function restoreSessionIfAny() {
    var token = localStorage.getItem('token');
    if (!token && localStorage.getItem('hana_in') !== '1') return;
    fetch('/api/auth/session', { headers: token ? { Authorization: 'Bearer ' + token } : {}, credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (session) { if (session && session.valid) window.location.href = '/panel.html'; })
      .catch(function () { /* آفلاین: همین‌جا بمان */ });
  })();


  /* ============================================================
   *  ۱۶. راه‌اندازی
   * ============================================================ */
  function boot() {
    initKinetic();
    initRibbon();
    initReveal();
    initCounters();
    initRings();
    initDay();
    initScrollFx();
    initPointerFx();
    initLinks();
    initLightbox();
    wireValidation(); initLoginSprout(); initShelf_(); initEnrollUi_(); initMap_(); loadStats_();
    wireOverlayBackdrop();
    loadNews();
    loadTeachersShowcase_();
    loadSiteContent_();
    loadHero_();
    loadGallery_();
    loadSampleReport_();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
