/* ==========================================================================
 *  hana-money.js — جداکننده‌ی سه‌رقمیِ زنده برای فیلدهای مبلغ
 *  هر input[type=number] با id/کلاسِ مبلغ (amount، salary، tuition، …) یا دارای data-money خودکار
 *  به متنِ عددی با «1,250,000» تبدیل می‌شود؛ input.value همچنان فقط ارقامِ انگلیسی («1250000») برمی‌گرداند
 *  تا کدِ قبلی و APIها بدونِ تغییر کار کنند. ارقامِ فارسی/عربی هم پذیرفته می‌شود.
 * ========================================================================== */
(function () {
  'use strict';
  var PAT = /(amount|salary|tuition|price|fee|cost|discount|fine|cash)|(_(total|sal|base|bonus|ded)$)|(^mfCustom$)/i;
  var protoValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  function digits(s) {
    return String(s == null ? '' : s)
      .replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); })
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
      .replace(/\D/g, '');
  }
  function group(d) { return d.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function wanted(el) {
    if (el._hm || el.hasAttribute('data-nomoney')) return false;
    if (el.hasAttribute('data-money')) return true;
    if (el.type !== 'number') return false;
    return PAT.test(el.id || '') || el.classList.contains('amt');
  }
  function enhance(el) {
    if (!wanted(el)) return; el._hm = true;
    var initial = el.getAttribute('value') || protoValue.get.call(el) || '';
    el.type = 'text'; el.setAttribute('inputmode', 'numeric'); el.setAttribute('autocomplete', 'off');
    el.classList.add('hm-input');
    Object.defineProperty(el, 'value', {
      configurable: true,
      get: function () { return digits(protoValue.get.call(el)); },
      set: function (v) { protoValue.set.call(el, group(digits(v))); }
    });
    protoValue.set.call(el, group(digits(initial)));
    el.addEventListener('input', function () {
      var raw = protoValue.get.call(el), pos = el.selectionStart == null ? raw.length : el.selectionStart;
      var before = digits(raw.slice(0, pos)).length, out = group(digits(raw));
      if (out === raw) return;
      protoValue.set.call(el, out);
      // مکان‌نما را بعد از همان تعداد رقم برگردان
      var n = 0, i = 0; while (i < out.length && n < before) { if (out.charAt(i) !== ',') n++; i++; }
      try { el.setSelectionRange(i, i); } catch (e) {}
    });
  }
  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.tagName === 'INPUT') enhance(root);
    var list = root.querySelectorAll('input[type="number"], input[data-money]');
    for (var i = 0; i < list.length; i++) enhance(list[i]);
  }
  function start() {
    scan(document.body);
    new MutationObserver(function (muts) {
      muts.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) scan(n); }); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  window.HanaMoney = { enhance: enhance, scan: scan, group: group };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
