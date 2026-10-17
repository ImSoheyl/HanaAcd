/**
 * حانا — موتورِ حرکت
 * ----------------------------------------------------------------
 * سبک و بدون وابستگی. همه‌ی حرکت‌ها به prefers-reduced-motion احترام می‌گذارند.
 * در هر دو صفحه‌ی اول و پنل بارگذاری می‌شود.
 */
(function () {
  'use strict';

  var CALM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FA = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  function toFa(s) { return String(s).replace(/[0-9]/g, function (d) { return FA[+d]; }); }
  function toEn(s) {
    return String(s).replace(/[۰-۹]/g, function (d) { return String(FA.indexOf(d)); });
  }

  /* ============================================================
   *  ۱. ظاهر شدن هنگام اسکرول
   * ============================================================ */
  var io = null;
  function watch(root) {
    var nodes = (root || document).querySelectorAll('[data-rise]:not(.is-watched), .hl-arc:not(.is-watched)');
    if (!nodes.length) return;
    if (CALM) {
      Array.prototype.forEach.call(nodes, function (n) { n.classList.add('is-watched', 'is-in'); });
      return;
    }
    if (!io) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          e.target.classList.add('is-in');
          io.unobserve(e.target);
          countUp(e.target);
          fillBars(e.target);
        });
      }, { threshold: 0.18, rootMargin: '0px 0px -8% 0px' });
    }
    Array.prototype.forEach.call(nodes, function (n, i) {
      n.classList.add('is-watched');
      if (n.hasAttribute('data-rise') && !n.style.getPropertyValue('--d')) {
        n.style.setProperty('--d', (i % 8) * 65 + 'ms');
      }
      io.observe(n);
    });
  }

  /* ============================================================
   *  ۲. شمارشِ عددها (با رقم فارسی)
   * ============================================================ */
  function countUp(scope) {
    var els = scope.matches && scope.matches('[data-count]')
      ? [scope]
      : Array.prototype.slice.call(scope.querySelectorAll('[data-count]'));
    els.forEach(function (el) {
      if (el.dataset.counted) return;
      el.dataset.counted = '1';
      var target = parseFloat(el.getAttribute('data-count'));
      if (isNaN(target)) return;
      var suffix = el.getAttribute('data-suffix') || '';
      if (CALM) { el.textContent = toFa(target.toLocaleString('en-US')) + suffix; return; }
      var t0 = null, dur = 1100;
      function step(t) {
        if (t0 === null) t0 = t;
        var p = Math.min((t - t0) / dur, 1);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = toFa(Math.round(target * eased).toLocaleString('en-US')) + suffix;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  /* ============================================================
   *  ۳. پر شدنِ نوارها و حلقه‌ها
   * ============================================================ */
  function fillBars(scope) {
    var root = scope.querySelectorAll ? scope : document;
    Array.prototype.forEach.call(root.querySelectorAll('[data-fill]'), function (el) {
      if (el.dataset.filled) return;
      el.dataset.filled = '1';
      var pct = Math.max(0, Math.min(100, parseFloat(el.getAttribute('data-fill')) || 0));
      requestAnimationFrame(function () { el.style.width = pct + '%'; });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-ring]'), function (el) {
      if (el.dataset.filled) return;
      el.dataset.filled = '1';
      var pct = Math.max(0, Math.min(100, parseFloat(el.getAttribute('data-ring')) || 0));
      var len = 163; // 2πr با r=26
      requestAnimationFrame(function () {
        el.style.strokeDashoffset = String(len - (len * pct) / 100);
      });
    });
  }

  /* ============================================================
   *  ۴. قوسِ روز — طولِ مسیر را برای انیمیشنِ رسم تنظیم می‌کند
   * ============================================================ */
  function prepArc() {
    var p = document.querySelector('.hl-arc-path');
    if (!p) return;
    var len = Math.ceil(p.getTotalLength());
    p.parentElement.closest('.hl-arc').style.setProperty('--len', len);
    p.style.strokeDasharray = len;
    p.style.strokeDashoffset = len;
  }

  /* ============================================================
   *  ۵. نوارِ بالا: حالتِ چسبیده + بخشِ فعال
   * ============================================================ */
  function topbar() {
    var bar = document.querySelector('.hl-topbar');
    if (!bar) return;
    var links = Array.prototype.slice.call(document.querySelectorAll('.hl-nav a[data-to]'));
    var last = -1;
    function onScroll() {
      bar.classList.toggle('is-stuck', window.scrollY > 24);
      var y = window.scrollY + 140, best = -1;
      links.forEach(function (a, i) {
        var s = document.getElementById(a.getAttribute('data-to'));
        if (s && s.offsetTop <= y) best = i;
      });
      if (best !== last) {
        links.forEach(function (a, i) { a.classList.toggle('is-here', i === best); });
        last = best;
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ============================================================
   *  ۶. دسته‌ی برگه‌های گزارش — تعاملِ کاربر، نه حرکتِ خودکار
   * ============================================================ */
  function slips() {
    var stack = document.querySelector('.hl-slip-stack');
    if (!stack) return;
    var cards = Array.prototype.slice.call(stack.querySelectorAll('.hl-slip'));
    var dots = Array.prototype.slice.call(document.querySelectorAll('.hl-slip-dot'));
    var at = 0;
    function show(idx) {
      at = ((idx % cards.length) + cards.length) % cards.length;
      cards.forEach(function (c, i) {
        c.setAttribute('data-pos', String((i - at + cards.length) % cards.length));
      });
      dots.forEach(function (d, i) { d.classList.toggle('on', i === at); });
    }
    dots.forEach(function (d, i) { d.addEventListener('click', function () { show(i); }); });
    stack.addEventListener('click', function () { show(at + 1); });
    stack.style.cursor = 'pointer';
    show(0);
  }

  /* ============================================================
   *  ۷. باز و بستهٔ منوی موبایل
   * ============================================================ */
  function sheet() {
    var el = document.getElementById('hlSheet');
    if (!el) return;
    window.hlSheet = function (open) {
      el.classList.toggle('open', !!open);
      document.body.style.overflow = open ? 'hidden' : '';
    };
  }

  /* ============================================================
   *  API عمومی
   * ============================================================ */
  window.HanaMotion = {
    scan: function (root) { watch(root); fillBars(root || document); countUp(root || document); },
    countUp: countUp,
    fillBars: fillBars,
    toFa: toFa,
    toEn: toEn,
    calm: CALM
  };

  function boot() {
    prepArc();
    topbar();
    slips();
    sheet();
    watch(document);
    fillBars(document);
    // شمارنده‌های بالای صفحه که همان اول دیده می‌شوند
    var hero = document.querySelector('.hl-hero');
    if (hero) setTimeout(function () { countUp(hero); }, 400);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
