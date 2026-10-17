/**
 * hana-theme.js — انتخابِ ظاهرِ روشن/تاریک (دستی از «تنظیمات»).
 * باید در <head> و به‌صورتِ synchronous بارگذاری شود تا پیش از اولین رنگ‌آمیزیِ صفحه، تم اعمال شود
 * (جلوگیری از «فلشِ» سفید هنگامِ باز شدنِ صفحه در حالتِ تاریک).
 * پیش‌فرض: روشن. ذخیره: localStorage (اگر در دسترس نبود، فقط برای همین نشست).
 */
(function () {
  'use strict';
  var KEY = 'hana-theme';
  var META_COLOR = { light: '#12201A', dark: '#0F1512' };
  var current = 'light';

  function read() {
    try { var v = window.localStorage.getItem(KEY); return v === 'dark' ? 'dark' : 'light'; } catch (e) { return 'light'; }
  }
  function apply(mode) {
    current = mode === 'dark' ? 'dark' : 'light';
    var root = document.documentElement;
    if (current === 'dark') root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', META_COLOR[current]);
    try { document.dispatchEvent(new CustomEvent('hana-themechange', { detail: { theme: current } })); } catch (e) { /* مرورگرِ قدیمی */ }
  }
  function set(mode) {
    apply(mode);
    try { window.localStorage.setItem(KEY, current); } catch (e) { /* حالتِ خصوصی — بی‌اهمیت */ }
    return current;
  }

  apply(read());
  window.HanaTheme = { get: function () { return current; }, set: set };
})();
