/* ==========================================================================
 *  panel-ui.js — کمک‌کننده‌های مشترکِ رابطِ کاربری برای بخش‌های تازه
 *  (تاریخِ شمسی، دانلودِ PDF، انتخابِ تصویر، تأییدیه، تب‌ها، جدولِ واکنش‌گرا …)
 *  window.HanaUI را می‌سازد؛ باید بعد از panel.js لود شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel; if (!H) return;
  var esc = H.escapeHtml, fa = H.fa, icon = H.icon;

  /* ---------------- تاریخِ شمسی ---------------- */
  function g2j(gy, gm, gd) {
    var gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    var gy2 = gm > 2 ? gy + 1 : gy;
    var days = 355666 + 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) + gd + gdm[gm - 1];
    var jy = -1595 + 33 * Math.floor(days / 12053); days %= 12053;
    jy += 4 * Math.floor(days / 1461); days %= 1461;
    if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
    var jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
    var jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
    return [jy, jm, jd];
  }
  function j2g(jy, jm, jd) {
    jy += 1595; var days = -355668 + 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
    var gy = 400 * Math.floor(days / 146097); days %= 146097;
    if (days > 36524) { gy += 100 * Math.floor(--days / 36524); days %= 36524; if (days >= 365) days++; }
    gy += 4 * Math.floor(days / 1461); days %= 1461;
    if (days > 365) { gy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
    var gd = days + 1; var sal = [0, 31, ((gy % 4 === 0 && gy % 100 !== 0) || (gy % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    var gm; for (gm = 0; gm < 13 && gd > sal[gm]; gm++) gd -= sal[gm];
    return [gy, gm, gd];
  }
  var MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  /** «yyyy/M/d» میلادی (خروجیِ سرور) → «۱۴۰۵/۰۷/۱۵» */
  function jdate(clientStr) {
    if (!clientStr) return '—';
    var m = String(clientStr).match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/); if (!m) return String(clientStr);
    var j = g2j(+m[1], +m[2], +m[3]);
    return fa(j[0] + '/' + ('0' + j[1]).slice(-2) + '/' + ('0' + j[2]).slice(-2));
  }
  function jdateLong(clientStr) {
    var m = String(clientStr || '').match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/); if (!m) return clientStr || '—';
    var j = g2j(+m[1], +m[2], +m[3]); return fa(j[2]) + ' ' + MONTHS[j[1] - 1] + ' ' + fa(j[0]);
  }
  function todayJ() { var d = new Date(); var j = g2j(d.getFullYear(), d.getMonth() + 1, d.getDate()); return j[0] + '/' + ('0' + j[1]).slice(-2) + '/' + ('0' + j[2]).slice(-2); }
  /** «yyyy/M/d» میلادی → «yyyy/MM/dd» شمسی با ارقام لاتین (برای مقدارِ اینپوت‌های تاریخ) */
  function jinput(clientStr) {
    var m = String(clientStr || '').match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/); if (!m) return '';
    var j = g2j(+m[1], +m[2], +m[3]); return j[0] + '/' + ('0' + j[1]).slice(-2) + '/' + ('0' + j[2]).slice(-2);
  }
  /** اعتبارسنجیِ ساده‌ی «۱۴۰۵/۰۷/۱۵» (ارقام فارسی هم پذیرفته می‌شود) → رشته‌ی لاتین یا '' */
  function normJ(str) {
    var s = String(str || '').trim().replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); }).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); });
    return /^\d{4}\/\d{1,2}\/\d{1,2}$/.test(s) ? s : '';
  }
  function jdateInput(id, value, ph) {
    return '<input type="text" inputmode="numeric" class="num-ltr hs-date" id="' + id + '" value="' + esc(value || '') + '" placeholder="' + esc(ph || 'مثلاً ' + todayJ()) + '" autocomplete="off">';
  }

  /* ---------------- دانلودِ سندِ PDF ---------------- */
  function b64ToBlob(b64, mime) {
    var bin = atob(b64); var len = bin.length; var arr = new Uint8Array(len);
    for (var i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime || 'application/pdf' });
  }
  function saveBlob(blob, filename) {
    var url = URL.createObjectURL(blob); var a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }
  /**
   * خروجیِ سرور: {filename, base64?, html?} — اگر PDFِ واقعی آماده باشد دانلود می‌شود،
   * وگرنه HTMLِ آماده‌ی چاپ در تبِ جدید باز می‌شود («ذخیره به‌عنوان PDF» مرورگر).
   */
  function deliverDoc(doc) {
    // تحویلِ واقعیِ سند (دانلودِ تضمین‌شده‌ی PDF، بدونِ پاپ‌آپ) یک‌جا در panel-pdf.js انجام می‌شود
    return window.HanaPDF.deliver(doc, { toast: H.toast });
  }
  /** دکمه‌ی «ساخت PDF» با حالتِ در-حال-انجام: btn.disabled + متن */
  function runDocAction(btn, apiCall) {
    var old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="hs-spin"></span> در حال ساخت…';
    return apiCall().then(function (res) {
      if (!res || !res.success) { H.toast((res && res.message) || 'خطا در ساخت سند', 'error'); return res; }
      deliverDoc(res.contract || res.pdf || res); return res;
    }).catch(function (e) { H.toast(e.message, 'error'); }).then(function (r) { btn.disabled = false; btn.innerHTML = old; return r; });
  }

  /* ---------------- انتخاب و آپلودِ تصویر (base64) ---------------- */
  function readFileB64(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('فایلی انتخاب نشد.'));
      if (!/^image\//.test(file.type)) return reject(new Error('فقط فایل تصویری مجاز است.'));
      if (file.size > 4 * 1024 * 1024) return reject(new Error('حجم تصویر باید کمتر از ۴ مگابایت باشد.'));
      var r = new FileReader();
      r.onload = function () { resolve({ base64Data: String(r.result).split(',')[1], mimeType: file.type, dataUrl: r.result }); };
      r.onerror = function () { reject(new Error('خواندن فایل ناموفق بود.')); };
      r.readAsDataURL(file);
    });
  }
  function pickImage() {
    return new Promise(function (resolve, reject) {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
      document.body.appendChild(inp);
      inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; inp.remove(); if (!f) return reject(new Error('cancel')); readFileB64(f).then(resolve, reject); });
      inp.click();
    });
  }

  /* ---------------- تأییدیه (به‌جای confirm خامِ مرورگر) ---------------- */
  function confirmBox(opts) {
    return new Promise(function (resolve) {
      H.openModal({
        title: esc(opts.title || 'مطمئن هستید؟'), subtitle: opts.html ? (opts.text || '') : esc(opts.text || ''),
        body: '<div class="modal-actions"><button type="button" class="btn btn-outline" id="cfNo">' + esc(opts.no || 'انصراف') + '</button>' +
          '<button type="button" class="btn ' + (opts.danger ? 'btn-danger-solid' : 'btn-primary') + '" id="cfYes">' + esc(opts.yes || 'تأیید') + '</button></div>',
        onMount: function () {
          H.qs('cfNo').addEventListener('click', function () { H.closeModal(); resolve(false); });
          H.qs('cfYes').addEventListener('click', function () { H.closeModal(); resolve(true); });
          H.qs('activeModal').addEventListener('mousedown', function (e) { if (e.target === this) resolve(false); });
        }
      });
    });
  }

  /* ---------------- تب‌ها، کاشی‌های آماری، جدولِ واکنش‌گرا ---------------- */
  function tabs(id, list, current) {
    return '<div class="hs-tabs" id="' + id + '" role="tablist">' + list.map(function (t) {
      return '<button type="button" role="tab" class="hs-tab' + (t.key === current ? ' on' : '') + '" data-tab="' + t.key + '">' + (t.icon ? icon(t.icon) : '') + '<span>' + esc(t.label) + '</span>' +
        (t.count ? '<i class="hs-tab-n">' + fa(t.count) + '</i>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function onTabs(id, cb) {
    var el = H.qs(id); if (!el) return;
    el.addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) cb(b.getAttribute('data-tab')); });
    var on = el.querySelector('.on'); if (on && on.scrollIntoView) { try { on.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { /* */ } }
  }
  /** کاشی‌ی آماری: tone ∈ sage|honey|coral|sky|lilac */
  function stat(iconName, tone, value, label, sub) {
    return '<div class="hs-stat" data-tone="' + tone + '"><span class="hs-stat-ic">' + icon(iconName) + '</span>' +
      '<div class="hs-stat-tx"><b>' + value + '</b><span>' + esc(label) + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div></div>';
  }
  /**
   * جدول واکنش‌گرا: در دسکتاپ جدول، در موبایل کارت.
   * cols: [{key,label,render?(row),cls?,primary?}]  — primary=ستونی که عنوانِ کارت می‌شود
   */
  function table(cols, rows, opts) {
    opts = opts || {};
    if (!rows.length) return H.emptyState(opts.icon || 'box', opts.emptyTitle || 'موردی یافت نشد', opts.emptySub || '');
    var head = '<tr>' + cols.map(function (c) { return '<th class="' + (c.cls || '') + '">' + esc(c.label) + '</th>'; }).join('') + '</tr>';
    var body = rows.map(function (r, i) {
      return '<tr' + (opts.rowAttr ? ' ' + opts.rowAttr(r, i) : '') + '>' + cols.map(function (c) {
        var v = c.render ? c.render(r, i) : esc(r[c.key] === undefined || r[c.key] === null ? '' : r[c.key]);
        return '<td class="' + (c.cls || '') + (c.primary ? ' hs-primary' : '') + '" data-label="' + esc(c.label) + '">' + v + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<div class="hs-table-wrap"><table class="hs-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
  }
  function progress(pct, tone) {
    pct = Math.max(0, Math.min(100, Math.round(pct || 0)));
    return '<div class="hs-progress" data-tone="' + (tone || 'sage') + '"><i style="width:' + pct + '%"></i></div>';
  }
  function chip(text, tone) { return '<span class="hs-chip" data-tone="' + (tone || 'gray') + '">' + esc(text) + '</span>'; }
  function toneOfStatus(st) { return { paid: 'sage', partial: 'honey', debt: 'coral', unpaid: 'coral', overdue: 'coral', 'no-charge': 'gray' }[st] || 'gray'; }

  /** برچسب‌ها/توضیحاتِ وضعیتِ قسط */
  var INST_STATUS = { paid: ['تسویه', 'sage'], partial: ['پرداخت جزئی', 'honey'], unpaid: ['پرداخت‌نشده', 'coral'] };

  /** فرمِ مودال با validation ساده: fields → html */
  function field(label, inner, cls) { return '<div class="field' + (cls ? ' ' + cls : '') + '"><label>' + label + '</label>' + inner + '</div>'; }

  /**
   * پیش‌نمایشِ زنده‌ی مبلغ زیرِ یک <input type="number"> — با جداکننده‌ی هزارگان و «چند میلیون».
   * چرا؟ در ورودِ مبلغ، یک صفرِ کم/زیاد پرهزینه‌ترین خطای مالی است؛ کاربر باید همان لحظه عددِ خوانا را ببیند.
   * کاری به مقدارِ input ندارد (فقط می‌خواند)، پس هیچ منطقِ ثبتی تغییر نمی‌کند.
   */
  function amountWords(n) {
    if (n >= 1e9) return fa((n / 1e9).toFixed(2).replace(/\.?0+$/, '').replace('.', '٫')) + ' میلیارد';
    if (n >= 1e6) return fa((n / 1e6).toFixed(2).replace(/\.?0+$/, '').replace('.', '٫')) + ' میلیون';
    if (n >= 1e3) return fa((n / 1e3).toFixed(1).replace(/\.0$/, '').replace('.', '٫')) + ' هزار';
    return '';
  }
  function amountPreview(input) {
    if (!input || input.__amtPrev) return;
    var out = document.createElement('div');
    out.className = 'amt-preview'; out.setAttribute('aria-live', 'polite');
    input.parentNode.insertBefore(out, input.nextSibling);
    input.__amtPrev = out;
    function draw() {
      var n = Math.round(Number(input.value) || 0);
      if (!n || n < 0) { out.textContent = ''; out.classList.remove('on'); return; }
      var w = amountWords(n);
      out.innerHTML = '<b>' + H.moneyNum(n) + '</b> تومان' + (w ? ' <span>(' + w + ' تومان)</span>' : '');
      out.classList.add('on');
    }
    input.addEventListener('input', draw); input.addEventListener('change', draw);
    draw();
    return draw;
  }

  window.HanaUI = {
    amountPreview: amountPreview, amountWords: amountWords,
    g2j: g2j, j2g: j2g, jdate: jdate, jdateLong: jdateLong, todayJ: todayJ, jinput: jinput, normJ: normJ, jdateInput: jdateInput, MONTHS: MONTHS,
    deliverDoc: deliverDoc, runDocAction: runDocAction, saveBlob: saveBlob, b64ToBlob: b64ToBlob,
    readFileB64: readFileB64, pickImage: pickImage, confirmBox: confirmBox,
    tabs: tabs, onTabs: onTabs, stat: stat, table: table, progress: progress, chip: chip, toneOfStatus: toneOfStatus, INST_STATUS: INST_STATUS, field: field
  };
})();
