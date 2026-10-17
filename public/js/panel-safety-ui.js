/* ==========================================================================
 *  panel-safety-ui.js — ابزارهایِ مشترکِ «تحویل امن» و «حادثه/بهداشت»
 *  (آیکن‌ها، sheet/باتم‌شیت، قالب‌دهیِ زمان، آواتار). window.HanaSafety
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel; if (!H) return;
  var esc = H.escapeHtml;
  var P = {
    qr: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3m4 0v4h-4m-3-1v1m0-5v1m7-1v1"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
    check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    shield: '<path d="M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>', heart: '<path d="M12 20s-7-4.4-9-9.2C1.8 7.4 4 4 7.2 4 9.3 4 11 5.2 12 7c1-1.8 2.7-3 4.8-3C20 4 22.2 7.4 21 10.8 19 15.6 12 20 12 20z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>', keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', download: '<path d="M12 4v12m-5-5 5 5 5-5M5 20h14"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    clipboard: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>', camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>'
  };
  function ico(n, size) { return '<span class="sf-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' + (size ? ' style="width:' + size + 'px;height:' + size + 'px"' : '') + '>' + (P[n] || '') + '</svg></span>'; }

  var TF = null, DF = null;
  try { TF = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' }); DF = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' }); } catch (e) { /* قدیمی */ }
  function time(iso) { try { return TF.format(new Date(iso)); } catch (e) { return ''; } }
  function dateTime(iso) { try { return DF.format(new Date(iso)); } catch (e) { return ''; } }
  function until(iso) { // «امروز تا ۲۳:۵۹» یا تاریخ
    try {
      var d = new Date(iso), now = new Date(), same = d.toDateString() === now.toDateString();
      var tom = new Date(now.getTime() + 86400000).toDateString() === d.toDateString();
      return (same ? 'امروز' : tom ? 'فردا' : new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' }).format(d)) + ' تا ' + time(iso);
    } catch (e) { return ''; }
  }
  function av(name, url, cls) { return '<span class="sf-av' + (cls ? ' ' + cls : '') + '">' + (url ? '<img src="' + esc(url) + '" alt="" loading="lazy">' : esc(String(name || '؟').trim().charAt(0))) + '</span>'; }
  function empty(icon, text) { return '<div class="sf-empty">' + '<div class="sf-ic">' + ico(icon).replace(/^<span[^>]*>|<\/span>$/g, '') + '</div>' + esc(text) + '</div>'; }

  var openSheets = [];
  /** باتم‌شیت/مودال. opts: {title, body, foot, wide, onClose}. برمی‌گرداند {el, body(), foot(), close()} */
  function sheet(opts) {
    var wrap = document.createElement('div'); wrap.className = 'sf-sheetwrap'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML = '<div class="sf-sheet' + (opts.wide ? ' wide' : '') + '"><div class="sf-sh-head"><h3>' + (opts.title || '') + '</h3><button type="button" class="sf-x" aria-label="بستن">' + ico('x').replace('class="sf-ic"', '') + '</button></div>' +
      (opts.steps ? '<div class="sf-steps" id="sfSteps"></div>' : '') + '<div class="sf-sh-body"></div><div class="sf-sh-foot" style="display:none"></div></div>';
    document.body.appendChild(wrap);
    var prev = document.activeElement, bodyEl = wrap.querySelector('.sf-sh-body'), footEl = wrap.querySelector('.sf-sh-foot'), closed = false;
    function close() {
      if (closed) return; closed = true; document.removeEventListener('keydown', onKey, true); wrap.remove();
      openSheets = openSheets.filter(function (s) { return s !== api; }); if (opts.onClose) opts.onClose(); try { prev && prev.focus && prev.focus(); } catch (e) { /* */ }
    }
    function onKey(e) { if (e.key === 'Escape' && openSheets[openSheets.length - 1] === api) { e.stopPropagation(); close(); } }
    var api = {
      el: wrap, close: close, isOpen: function () { return !closed && wrap.isConnected; },
      title: function (t) { wrap.querySelector('h3').innerHTML = t; },
      body: function (html) { if (html !== undefined) bodyEl.innerHTML = html; return bodyEl; },
      foot: function (html) { if (html !== undefined) { footEl.innerHTML = html; footEl.style.display = html ? 'flex' : 'none'; } return footEl; },
      steps: function (n, total) { var s = wrap.querySelector('#sfSteps'); if (!s) return; var h = ''; for (var i = 1; i <= total; i++) h += '<i class="' + (i <= n ? 'on' : '') + '"></i>'; s.innerHTML = h; }
    };
    openSheets.push(api);
    wrap.querySelector('.sf-x').addEventListener('click', close);
    wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) close(); });
    document.addEventListener('keydown', onKey, true);
    if (opts.body !== undefined) api.body(opts.body);
    if (opts.foot) api.foot(opts.foot);
    return api;
  }
  function buzz(p) { try { navigator.vibrate && navigator.vibrate(p || 30); } catch (e) { /* */ } }
  window.HanaSafety = { ico: ico, time: time, dateTime: dateTime, until: until, av: av, empty: empty, sheet: sheet, buzz: buzz, STATUS: { Active: ['فعال', 'ok'], Completed: ['تحویل شد', 'ok'], Expired: ['منقضی', 'off'], Cancelled: ['لغو شد', 'off'], Blocked: ['مسدود', 'bad'] } };
})();
