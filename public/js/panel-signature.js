/* ==========================================================================
 *  panel-signature.js — «امضای دیجیتالِ من» (تنظیمات، هر ۴ نقش)
 *   دو روش: ۱) کشیدنِ امضا با انگشت/ماوس   ۲) آپلودِ عکسِ امضا (با حذفِ پس‌زمینه‌ی سفید)
 *   خروجی همیشه PNG شفاف و برش‌خورده؛ بعد از ذخیره روی قراردادها/رضایت‌نامه‌ها درج می‌شود.
 *   تغییرِ امضا فقط اسنادِ بعدی را عوض می‌کند — اسنادِ امضاشده در لحظه‌ی امضا کپی می‌شوند (سمتِ سرور).
 *  بعد از panel.js و panel-profile.js لود می‌شود (HanaImg.loadBitmap).
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel; if (!H) return;
  var api = H.api, toast = H.toast, icon = H.icon, esc = H.escapeHtml, qs = H.qs, fa = H.fa;
  var COLORS = [['#17233C', 'نیلی'], ['#111111', 'مشکی'], ['#1F4FA8', 'آبی']];

  /* ---------- پدِ کشیدنِ امضا (مسیرها در px و با quadratic نرم می‌شوند) ---------- */
  function makePad(cv, onChange) {
    var strokes = [], cur = null, color = COLORS[0][0], width = 3.2;
    function ctx() { return cv.getContext('2d'); }
    function size() { var r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); redraw(); }
    function path(c, s) {
      c.strokeStyle = s.c; c.fillStyle = s.c; c.lineWidth = s.w; c.lineCap = 'round'; c.lineJoin = 'round';
      var p = s.p; if (p.length === 1) { c.beginPath(); c.arc(p[0][0], p[0][1], s.w / 2, 0, 7); c.fill(); return; }
      c.beginPath(); c.moveTo(p[0][0], p[0][1]);
      for (var i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      c.lineTo(p[p.length - 1][0], p[p.length - 1][1]); c.stroke();
    }
    function redraw() {
      var c = ctx(), d = cv.width / cv.getBoundingClientRect().width || 1; c.setTransform(d, 0, 0, d, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height); strokes.concat(cur ? [cur] : []).forEach(function (s) { path(c, s); });
    }
    function pt(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    cv.addEventListener('pointerdown', function (e) { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* */ } cur = { c: color, w: width, p: [pt(e)] }; redraw(); });
    cv.addEventListener('pointermove', function (e) { if (!cur) return; e.preventDefault(); cur.p.push(pt(e)); redraw(); });
    function end() { if (!cur) return; strokes.push(cur); cur = null; redraw(); onChange && onChange(); }
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { cv.addEventListener(ev, end); });
    window.addEventListener('resize', size);
    size();
    return {
      isEmpty: function () { return !strokes.length; },
      clear: function () { strokes = []; cur = null; redraw(); onChange && onChange(); },
      undo: function () { strokes.pop(); redraw(); onChange && onChange(); },
      setColor: function (c) { color = c; }, setWidth: function (w) { width = w; },
      toPng: function () {   // برش به کادرِ امضا + PNGِ شفاف
        var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        strokes.forEach(function (s) { s.p.forEach(function (q) { x0 = Math.min(x0, q[0] - s.w); y0 = Math.min(y0, q[1] - s.w); x1 = Math.max(x1, q[0] + s.w); y1 = Math.max(y1, q[1] + s.w); }); });
        var pad = 8, bw = x1 - x0 + pad * 2, bh = y1 - y0 + pad * 2, k = Math.min(3, 900 / bw);
        var t = document.createElement('canvas'); t.width = Math.ceil(bw * k); t.height = Math.ceil(bh * k);
        var c = t.getContext('2d'); c.setTransform(k, 0, 0, k, (pad - x0) * k, (pad - y0) * k); strokes.forEach(function (s) { path(c, s); });
        return t.toDataURL('image/png');
      }
    };
  }

  /* ---------- پردازشِ عکسِ امضا: حذفِ پس‌زمینه‌ی سفید + برش ---------- */
  function processPhoto(bmp, removeBg) {
    var k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var c = cv.getContext('2d'); c.drawImage(bmp, 0, 0, w, h);
    var img = c.getImageData(0, 0, w, h), d = img.data, x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4, a = d[i + 3];
      if (removeBg && a) { var lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; a = lum >= 238 ? 0 : lum > 165 ? Math.round(a * (238 - lum) / 73) : a; d[i + 3] = a; }
      if (a > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 <= x0 || y1 <= y0) return null;
    c.putImageData(img, 0, 0);
    var m = 6, sx = Math.max(0, x0 - m), sy = Math.max(0, y0 - m), sw = Math.min(w - sx, x1 - x0 + 2 * m), sh = Math.min(h - sy, y1 - y0 + 2 * m);
    var out = document.createElement('canvas'); out.width = sw; out.height = sh; out.getContext('2d').drawImage(cv, sx, sy, sw, sh, 0, 0, sw, sh);
    return out.toDataURL('image/png');
  }

  function cardHtml(b) {
    var has = !!b.mySignatureUrl, mode = b.mySignatureMode === 'upload' ? 'upload' : 'draw';
    var when = b.mySignatureUpdatedAt ? new Date(b.mySignatureUpdatedAt).toLocaleDateString('fa-IR') : '';
    return '<div class="card sg-card" id="mySignatureCard">' +
      '<div class="sg-head"><span class="sg-ico">' + icon('pencil') + '</span><div><h2>امضای دیجیتالِ من</h2><p>روی قراردادها و رضایت‌نامه‌هایی که امضا می‌کنید یا تنظیم می‌کنید درج می‌شود.</p></div></div>' +
      '<div class="sg-now"><div class="sg-paper" id="sgNow">' + (has ? '<img src="' + esc(b.mySignatureUrl) + '" alt="امضای فعلی">' : '<span class="sg-none">هنوز امضایی ثبت نشده</span>') + '</div>' +
        '<div class="sg-meta"><b id="sgState">' + (has ? 'امضای فعلی' + (b.mySignatureMode ? (b.mySignatureMode === 'draw' ? ' · کشیده‌شده' : ' · آپلودی') : '') : 'ثبت نشده') + '</b><small id="sgWhen">' + (when ? 'آخرین تغییر: ' + esc(when) : '') + '</small>' +
        '<button type="button" class="btn btn-soft btn-sm" id="sgDel"' + (has ? '' : ' hidden') + '>' + icon('trash') + ' حذفِ امضا</button></div></div>' +
      '<div class="sg-tabs" role="tablist"><button type="button" role="tab" data-m="draw" class="' + (mode === 'draw' ? 'on' : '') + '">' + icon('pencil') + ' کشیدنِ امضا</button><button type="button" role="tab" data-m="upload" class="' + (mode === 'upload' ? 'on' : '') + '">' + icon('upload') + ' آپلودِ عکس</button></div>' +
      '<div class="sg-pane" data-pane="draw"' + (mode === 'draw' ? '' : ' hidden') + '>' +
        '<div class="sg-pad"><canvas id="sgPad" aria-label="محلِ کشیدنِ امضا"></canvas><span class="sg-hint" id="sgHint">با انگشت یا ماوس این‌جا امضا کنید</span><i class="sg-base"></i></div>' +
        '<div class="sg-tools"><div class="sg-colors" id="sgColors">' + COLORS.map(function (c, i) { return '<button type="button" data-c="' + c[0] + '" class="' + (i ? '' : 'on') + '" style="--c:' + c[0] + '" aria-label="رنگ ' + c[1] + '"></button>'; }).join('') + '</div>' +
          '<label class="sg-w"><span>ضخامت</span><input type="range" id="sgW" min="1.5" max="6" step="0.5" value="3.2"></label>' +
          '<div class="sg-tb"><button type="button" class="btn btn-soft btn-sm" id="sgUndo">برگردان</button><button type="button" class="btn btn-soft btn-sm" id="sgClear">پاک‌کردن</button></div></div>' +
        '<div class="sg-acts"><button type="button" class="btn btn-primary" id="sgSaveDraw" disabled>ذخیره‌ی امضا</button></div></div>' +
      '<div class="sg-pane" data-pane="upload"' + (mode === 'upload' ? '' : ' hidden') + '>' +
        '<div class="sg-drop" id="sgDrop"><div class="sg-dropbox" id="sgPrev"><span>' + icon('upload') + 'عکسِ امضا را انتخاب کنید یا این‌جا رها کنید<small>امضا را روی کاغذِ سفید بنویسید و واضح عکس بگیرید</small></span></div></div>' +
        '<label class="sg-chk"><input type="checkbox" id="sgBg" checked><span>حذفِ پس‌زمینه‌ی سفید (امضا شفاف می‌شود)</span></label>' +
        '<div class="sg-acts"><button type="button" class="btn btn-soft" id="sgPick">' + icon('upload') + ' انتخابِ عکس</button><button type="button" class="btn btn-primary" id="sgSaveUp" disabled>ذخیره‌ی امضا</button></div>' +
        '<input type="file" id="sgFile" accept="image/png,image/jpeg,image/webp" hidden></div>' +
      '<p class="sg-note">' + icon('shield') + '<span>هر وقت امضایتان را عوض کنید فقط اسنادِ <b>بعدی</b> تغییر می‌کنند؛ قراردادها و رضایت‌نامه‌هایی که قبلاً امضا شده‌اند دست‌نخورده می‌مانند.</span></p>' +
    '</div>';
  }

  function wire(card, bundle) {
    var pad = null, photo = null, bmp = null;
    function applyState(url, mode) {
      qs('sgNow').innerHTML = url ? '<img src="' + esc(url) + '?v=' + Date.now() + '" alt="امضای فعلی">' : '<span class="sg-none">هنوز امضایی ثبت نشده</span>';
      qs('sgState').textContent = url ? 'امضای فعلی · ' + (mode === 'draw' ? 'کشیده‌شده' : 'آپلودی') : 'ثبت نشده';
      qs('sgWhen').textContent = url ? 'آخرین تغییر: همین حالا' : ''; qs('sgDel').hidden = !url;
    }
    function save(dataUrl, mode, btn) {
      btn.disabled = true; var t = btn.textContent; btn.textContent = 'در حال ذخیره…';
      api('signatures', 'saveMySignature', { base64Data: dataUrl, mimeType: 'image/png', mode: mode }).then(function (r) {
        btn.textContent = t; if (!r.success) { btn.disabled = false; return toast(r.message || 'ذخیره‌ی امضا انجام نشد.', 'error'); }
        applyState(r.url, mode); toast('امضا ذخیره شد؛ از این پس روی اسنادِ بعدی درج می‌شود.', 'success'); btn.disabled = false;
      }).catch(function (e) { btn.textContent = t; btn.disabled = false; toast(e.message || 'خطا', 'error'); });
    }
    function showPane(m) {
      card.querySelectorAll('.sg-tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-m') === m); });
      card.querySelectorAll('.sg-pane').forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== m; });
      if (m === 'draw' && !pad) {
        pad = makePad(qs('sgPad'), function () { var e = pad.isEmpty(); qs('sgSaveDraw').disabled = e; qs('sgHint').hidden = !e; });
      }
    }
    card.querySelector('.sg-tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (b) showPane(b.getAttribute('data-m')); });
    showPane(bundle.mySignatureMode === 'upload' ? 'upload' : 'draw');
    if (!pad) { /* حالتِ آپلود فعال است؛ پد هنگامِ رفتن به تبِ کشیدن ساخته می‌شود */ }

    qs('sgColors').addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (!b || !pad) return; pad.setColor(b.getAttribute('data-c')); qs('sgColors').querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); });
    qs('sgW').addEventListener('input', function (e) { if (pad) pad.setWidth(+e.target.value); });
    qs('sgUndo').addEventListener('click', function () { if (pad) pad.undo(); });
    qs('sgClear').addEventListener('click', function () { if (pad) pad.clear(); });
    qs('sgSaveDraw').addEventListener('click', function () { if (pad && !pad.isEmpty()) save(pad.toPng(), 'draw', qs('sgSaveDraw')); });

    function renderPhoto() {
      if (!bmp) return; photo = processPhoto(bmp, qs('sgBg').checked);
      if (!photo) { qs('sgSaveUp').disabled = true; return toast('امضایی در تصویر پیدا نشد؛ عکسِ واضح‌تری انتخاب کنید.', 'error'); }
      qs('sgPrev').innerHTML = '<img src="' + photo + '" alt="پیش‌نمایش">'; qs('sgPrev').classList.add('has'); qs('sgSaveUp').disabled = false;
    }
    function openFile(f) {
      if (!f) return; if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return toast('فقط PNG، JPG یا WEBP مجاز است.', 'error');
      if (f.size > 12 * 1024 * 1024) return toast('حجمِ عکس بیش از ۱۲ مگابایت است.', 'error');
      window.HanaImg.loadBitmap(f).then(function (b) { bmp = b; renderPhoto(); }).catch(function () { toast('تصویر خوانده نشد.', 'error'); });
    }
    qs('sgPick').addEventListener('click', function () { qs('sgFile').click(); });
    qs('sgPrev').addEventListener('click', function () { qs('sgFile').click(); });
    qs('sgFile').addEventListener('change', function (e) { openFile(e.target.files[0]); e.target.value = ''; });
    qs('sgBg').addEventListener('change', renderPhoto);
    var drop = qs('sgDrop');
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('drag'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('drag'); }); });
    drop.addEventListener('drop', function (e) { openFile(e.dataTransfer && e.dataTransfer.files[0]); });
    qs('sgSaveUp').addEventListener('click', function () { if (photo) save(photo, 'upload', qs('sgSaveUp')); });
    qs('sgDel').addEventListener('click', function () {
      if (!window.confirm('امضای فعلی حذف شود؟ اسنادِ قبلاً امضاشده تغییری نمی‌کنند.')) return;
      api('signatures', 'removeMySignature', {}).then(function (r) { if (!r.success) return toast(r.message || 'خطا', 'error'); applyState('', ''); toast(r.message, 'success'); });
    });
  }

  // جایگزینِ کارتِ ساده‌ی امضا در بخشِ «امضا و مهر»
  H.registerSettingsPart({ id: 'sig-me', section: 'signature', order: 0, render: function (ctx) {
    return ctx.signatureBundle().then(function (b) {
      b = b && b.success ? b : {};
      return { html: cardHtml(b), wire: function (root) { wire(root.querySelector('.sg-card'), b); } };
    });
  } });
})();
