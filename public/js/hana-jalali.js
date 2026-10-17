/* ==========================================================================
 *  hana-jalali.js — تقویمِ شمسیِ سراسریِ پنل
 *   ۱) HanaJ: تبدیل و قالب‌بندیِ تاریخ (همان الگوریتمِ دقیقِ سمتِ سرور، jalaali-js)
 *   ۲) انتخاب‌گرِ تاریخِ شمسی: هر <input type="date"> به‌صورتِ خودکار به تقویمِ شمسی تبدیل می‌شود،
 *      ولی input.value همچنان «yyyy-mm-dd» میلادی می‌ماند تا کدِ قبلی و APIها بدونِ تغییر کار کنند.
 *      اینپوتِ دارای data-jdate="j" مقدارش را به‌صورتِ شمسیِ «1405/07/15» برمی‌گرداند.
 * ========================================================================== */
(function () {
  'use strict';
  function div(a, b) { return Math.trunc(a / b); }
  function mod(a, b) { return a - Math.trunc(a / b) * b; }
  var BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  function jalCal(jy) {
    var bl = BREAKS.length, gy = jy + 621, leapJ = -14, jp = BREAKS[0], jm, jump, n, i;
    if (jy < jp || jy >= BREAKS[bl - 1]) throw new Error('range');
    for (i = 1; i < bl; i++) { jm = BREAKS[i]; jump = jm - jp; if (jy < jm) break; leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4); jp = jm; }
    n = jy - jp; leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    var leap = mod(mod(n + 1, 33) - 1, 4); if (leap === -1) leap = 4;
    var leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    return { leap: leap, gy: gy, march: 20 + leapJ - leapG };
  }
  function g2d(gy, gm, gd) { var d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408; return d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752; }
  function d2g(jdn) {
    var j = 4 * jdn + 139361631; j += div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    var i = div(mod(j, 1461), 4) * 5 + 308, gd = div(mod(i, 153), 5) + 1, gm = mod(div(i, 153), 12) + 1;
    return { gy: div(j, 1461) - 100100 + div(8 - gm, 6), gm: gm, gd: gd };
  }
  function j2d(jy, jm, jd) { var r = jalCal(jy); return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1; }
  function d2j(jdn) {
    var gy = d2g(jdn).gy, jy = gy - 621, r = jalCal(jy), jdn1f = g2d(gy, 3, r.march), k = jdn - jdn1f, jm, jd;
    if (k >= 0) { if (k <= 185) return { jy: jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 }; k -= 186; }
    else { jy -= 1; k += 179; if (r.leap === 1) k += 1; }
    jm = 7 + div(k, 30); jd = mod(k, 30) + 1; return { jy: jy, jm: jm, jd: jd };
  }
  function toJalaali(gy, gm, gd) { return d2j(g2d(gy, gm, gd)); }
  function toGregorian(jy, jm, jd) { return d2g(j2d(jy, jm, jd)); }
  function monthLen(jy, jm) { return (jm < 12 ? j2d(jy, jm + 1, 1) : j2d(jy + 1, 1, 1)) - j2d(jy, jm, 1); }

  var MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  var WEEK = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
  var FA = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  function fa(v) { return String(v == null ? '' : v).replace(/[0-9]/g, function (d) { return FA[+d]; }); }
  function en(v) { return String(v == null ? '' : v).replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }

  /** ورودیِ هر شکلی (Date، ISO، «2026/9/21»، «1405/07/15») → Date محلی یا null */
  function parse(val) {
    if (val === null || val === undefined || val === '') return null;
    if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
    if (typeof val === 'number') { var dn = new Date(val); return isNaN(dn.getTime()) ? null : dn; }
    var s = en(val).trim(), m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?:$|[T\s])/);
    if (m) {
      var y = +m[1], mo = +m[2], da = +m[3];
      if (mo < 1 || mo > 12 || da < 1 || da > 31) return null;
      if (y < 1700) { try { if (da > monthLen(y, mo)) return null; var g = toGregorian(y, mo, da); return new Date(g.gy, g.gm - 1, g.gd); } catch (e) { return null; } }
      if (/^\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}$/.test(s)) return new Date(y, mo - 1, da);
    }
    var d = new Date(s); return isNaN(d.getTime()) ? null : d;
  }
  function toJ(val) { var d = parse(val); if (!d) return null; try { return toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate()); } catch (e) { return null; } }
  /** «1405/07/15» لاتین */
  function jstr(val) { var j = toJ(val); return j ? j.jy + '/' + p2(j.jm) + '/' + p2(j.jd) : ''; }
  /** «۱۴۰۵/۰۷/۱۵» برای نمایش؛ ورودیِ نامعتبر → fallback (پیش‌فرض «—») */
  function show(val, fallback) { var s = jstr(val); return s ? fa(s) : (fallback === undefined ? '—' : fallback); }
  function long(val) { var j = toJ(val); return j ? fa(j.jd) + ' ' + MONTHS[j.jm - 1] + ' ' + fa(j.jy) : '—'; }
  /** «yyyy-mm-dd» میلادی (برای مقدارِ فرم/API) */
  function iso(val) { var d = parse(val); return d ? d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) : ''; }
  function today() { return jstr(new Date()); }
  function todayIso() { return iso(new Date()); }
  function monthKey(val) { var j = toJ(val); return j ? j.jy + '/' + p2(j.jm) : ''; }
  function monthLabel(key) { var m = String(key || '').match(/^(\d{4})\/(\d{1,2})$/); return m ? MONTHS[+m[2] - 1] + ' ' + fa(m[1]) : ''; }
  function currentMonthKey() { return monthKey(new Date()); }
  function shiftMonth(key, delta) { var m = String(key).match(/^(\d{4})\/(\d{1,2})$/); var t = (+m[1]) * 12 + (+m[2] - 1) + delta; return Math.floor(t / 12) + '/' + p2(t % 12 + 1); }
  function daysBetween(a, b) { var da = parse(a), db = parse(b); if (!da || !db) return 0; return Math.round((Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) - Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000); }

  window.HanaJ = { parse: parse, toJ: toJ, jstr: jstr, show: show, long: long, iso: iso, today: today, todayIso: todayIso, monthKey: monthKey, monthLabel: monthLabel,
    currentMonthKey: currentMonthKey, shiftMonth: shiftMonth, daysBetween: daysBetween, toGregorian: toGregorian, toJalaali: toJalaali, monthLen: monthLen, MONTHS: MONTHS, fa: fa, en: en };

  /* ======================= انتخاب‌گرِ تاریخ ======================= */
  var protoValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  var pop = null, popFor = null;

  function closePop() { if (pop) { pop.remove(); pop = null; popFor = null; document.removeEventListener('mousedown', onDocDown, true); } }
  function onDocDown(e) { if (pop && !pop.contains(e.target) && e.target !== popFor && !(popFor && popFor.parentNode && popFor.parentNode.contains(e.target))) closePop(); }

  function setValue(el, val, silent) {
    var d = parse(val);
    el._d = d;
    protoValue.set.call(el, d ? fa(jstr(d)) : (val && !d ? protoValue.get.call(el) : ''));
    if (!silent) { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  function rawOut(el) { if (!el._d) return ''; return el._mode === 'j' ? jstr(el._d) : iso(el._d); }

  function enhance(el) {
    if (el._hj) return; el._hj = true;
    var initial = el.getAttribute('value') || protoValue.get.call(el) || '';
    var mode = el.getAttribute('data-jdate') === 'j' ? 'j' : 'iso';
    el._mode = mode;
    if (el.type === 'date') el.type = 'text';
    el.setAttribute('inputmode', 'text'); el.setAttribute('autocomplete', 'off'); el.classList.add('hj-input');
    if (!el.getAttribute('placeholder')) el.setAttribute('placeholder', fa(today()));
    Object.defineProperty(el, 'value', { configurable: true, get: function () { return rawOut(el); }, set: function (v) { setValue(el, v, true); } });
    setValue(el, initial, true);
    el.addEventListener('focus', function () { openPop(el); });
    el.addEventListener('click', function () { openPop(el); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); if (e.key === 'Enter') { commitTyped(el); closePop(); } });
    el.addEventListener('blur', function () { setTimeout(function () { commitTyped(el); }, 120); });
  }
  function commitTyped(el) {
    var typed = protoValue.get.call(el);
    if (!typed) { if (el._d) { el._d = null; el.dispatchEvent(new Event('change', { bubbles: true })); } return; }
    var d = parse(typed);
    if (!d) { protoValue.set.call(el, el._d ? fa(jstr(el._d)) : ''); return; }
    if (!el._d || iso(el._d) !== iso(d)) setValue(el, d, false); else protoValue.set.call(el, fa(jstr(d)));
  }

  function openPop(el) {
    if (popFor === el && pop) return;
    closePop(); popFor = el;
    var base = el._d || new Date(); var j = toJ(base) || toJ(new Date());
    var view = { y: j.jy, m: j.jm };
    pop = document.createElement('div'); pop.className = 'hj-pop'; pop.setAttribute('dir', 'rtl');
    document.body.appendChild(pop);
    function render() {
      var first = toGregorian(view.y, view.m, 1), start = (new Date(first.gy, first.gm - 1, first.gd).getDay() + 1) % 7, len = monthLen(view.y, view.m);
      var tj = toJ(new Date()), sel = el._d ? toJ(el._d) : null, h = '';
      h += '<div class="hj-head"><button type="button" class="hj-nav" data-n="1" aria-label="ماه بعد">‹</button>' +
        '<div class="hj-title"><select class="hj-m">' + MONTHS.map(function (n, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === view.m ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select>' +
        '<select class="hj-y">' + (function () { var o = ''; for (var y = view.y - 12; y <= view.y + 8; y++) o += '<option value="' + y + '"' + (y === view.y ? ' selected' : '') + '>' + fa(y) + '</option>'; return o; })() + '</select></div>' +
        '<button type="button" class="hj-nav" data-n="-1" aria-label="ماه قبل">›</button></div>';
      h += '<div class="hj-week">' + WEEK.map(function (w, i) { return '<span' + (i === 6 ? ' class="fri"' : '') + '>' + w + '</span>'; }).join('') + '</div><div class="hj-grid">';
      for (var i = 0; i < start; i++) h += '<i></i>';
      for (var d = 1; d <= len; d++) {
        var col = (start + d - 1) % 7, isT = tj && tj.jy === view.y && tj.jm === view.m && tj.jd === d, isS = sel && sel.jy === view.y && sel.jm === view.m && sel.jd === d;
        h += '<button type="button" class="hj-d' + (col === 6 ? ' fri' : '') + (isT ? ' today' : '') + (isS ? ' sel' : '') + '" data-d="' + d + '">' + fa(d) + '</button>';
      }
      h += '</div><div class="hj-foot"><button type="button" class="hj-today">امروز</button><button type="button" class="hj-clear">پاک کردن</button></div>';
      pop.innerHTML = h;
    }
    function place() {
      var r = el.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
      if (vw < 560) { pop.classList.add('sheet'); pop.style.left = pop.style.top = ''; return; }
      var left = Math.min(Math.max(8, r.right - pw), vw - pw - 8), top = r.bottom + 6;
      if (top + ph > vh - 8) top = Math.max(8, r.top - ph - 6);
      pop.style.left = left + 'px'; pop.style.top = top + 'px';
    }
    render(); place();
    pop.addEventListener('mousedown', function (e) { e.preventDefault(); });
    pop.addEventListener('click', function (e) {
      var t = e.target;
      if (t.classList.contains('hj-nav')) { var n = +t.getAttribute('data-n'); view.m += n; if (view.m > 12) { view.m = 1; view.y++; } if (view.m < 1) { view.m = 12; view.y--; } render(); }
      else if (t.classList.contains('hj-d')) { var g = toGregorian(view.y, view.m, +t.getAttribute('data-d')); setValue(el, new Date(g.gy, g.gm - 1, g.gd), false); closePop(); }
      else if (t.classList.contains('hj-today')) { setValue(el, new Date(), false); closePop(); }
      else if (t.classList.contains('hj-clear')) { setValue(el, '', false); closePop(); }
    });
    pop.addEventListener('change', function (e) { if (e.target.classList.contains('hj-m')) view.m = +e.target.value; if (e.target.classList.contains('hj-y')) view.y = +e.target.value; render(); });
    setTimeout(function () { document.addEventListener('mousedown', onDocDown, true); }, 0);
    window.addEventListener('resize', closePop, { once: true });
  }


  /* انتخاب‌گرِ سه‌تایی (روز / ماه / سال) برای تاریخ تولد — روی موبایل بدونِ کیبورد؛ input[hidden][data-jsel] مقدارِ شمسیِ «1401/05/12» می‌گیرد */
  function enhanceSel(el) {
    if (el._hs) return; el._hs = true;
    var now = toJ(new Date()), d0 = parse(el.getAttribute('value') || ''), j0 = d0 ? toJ(d0) : null;
    var wrap = document.createElement('div'); wrap.className = 'hj-sel'; wrap.setAttribute('dir', 'rtl');
    function mk(label) { var s = document.createElement('select'); s.setAttribute('aria-label', label); s.innerHTML = '<option value="">' + label + '</option>'; return s; }
    var sd = mk('روز'), sm = mk('ماه'), sy = mk('سال');
    MONTHS.forEach(function (n, i) { sm.insertAdjacentHTML('beforeend', '<option value="' + (i + 1) + '">' + n + '</option>'); });
    var y0 = now.jy, y1 = now.jy - 12; if (j0 && j0.jy < y1) y1 = j0.jy; if (j0 && j0.jy > y0) y0 = j0.jy;
    for (var y = y0; y >= y1; y--) sy.insertAdjacentHTML('beforeend', '<option value="' + y + '">' + fa(y) + '</option>');
    function fillDays(keep) {
      var m = +sm.value || 1, y = +sy.value || now.jy, n = monthLen(y, m), cur = keep == null ? +sd.value : keep, h = '<option value="">روز</option>';
      for (var i = 1; i <= n; i++) h += '<option value="' + i + '">' + fa(i) + '</option>';
      sd.innerHTML = h; if (cur && cur <= n) sd.value = String(cur);
    }
    function sync() {
      var y = +sy.value, m = +sm.value, d = +sd.value;
      var out = (y && m && d) ? y + '/' + p2(m) + '/' + p2(d) : '';
      if (el.value !== out) { el.value = out; el.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    fillDays(j0 ? j0.jd : 0);
    if (j0) { sy.value = String(j0.jy); sm.value = String(j0.jm); fillDays(j0.jd); sd.value = String(j0.jd); sync(); }
    sm.addEventListener('change', function () { fillDays(); sync(); }); sy.addEventListener('change', function () { fillDays(); sync(); }); sd.addEventListener('change', sync);
    wrap.appendChild(sd); wrap.appendChild(sm); wrap.appendChild(sy);
    el.insertAdjacentElement('afterend', wrap);
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.matches && (root.matches('input[type="date"]') || root.matches('input[data-jdate]'))) enhance(root);
    var list = root.querySelectorAll('input[type="date"], input[data-jdate]');
    for (var i = 0; i < list.length; i++) enhance(list[i]);
    if (root.matches && root.matches('input[data-jsel]')) enhanceSel(root);
    var sels = root.querySelectorAll('input[data-jsel]');
    for (var k = 0; k < sels.length; k++) enhanceSel(sels[k]);
  }
  function start() {
    scan(document.body);
    new MutationObserver(function (muts) {
      muts.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) scan(n); }); });
    }).observe(document.body, { childList: true, subtree: true });
    window.HanaJ.enhance = enhance; window.HanaJ.scan = scan;
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

/** تاریخِ تقویمیِ «محلیِ» امروز به‌صورت YYYY-MM-DD. toISOString() به UTC برمی‌گردد و در ایران بین ۰۰:۰۰ تا ۰۳:۳۰ «دیروز» می‌داد. */
window.__localIsoDate = function () {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
