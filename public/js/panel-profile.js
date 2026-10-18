/* ==========================================================================
 *  panel-profile.js — عکسِ پروفایل (همه‌ی نقش‌ها، از «تنظیمات») + ابزارِ فشرده‌سازیِ تصویرِ سمتِ کلاینت
 *   window.HanaImg.downscale(file, {maxDim, quality}) → Promise<{dataUrl, mime, bytes}>
 *   کارتِ پروفایل: انتخاب/کشیدن‌ورها کردن، برش با زوم و جابه‌جایی، خروجیِ مربعِ ۵۱۲px (WebP، معمولاً ۲۰–۶۰ کیلوبایت)
 *  بعد از panel.js لود می‌شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel; if (!H) return;
  var STATE = H.STATE, api = H.api, toast = H.toast, icon = H.icon, esc = H.escapeHtml, qs = H.qs, fa = H.fa;
  var OUT = 512, VIEW = 264;

  /* ---------- ابزارِ تصویر ---------- */
  function loadBitmap(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return createImageBitmap(file); });
    }
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); res(im); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('تصویر خوانده نشد.')); };
      im.src = url;
    });
  }
  function encode(cv, quality) {
    var out = cv.toDataURL('image/webp', quality);
    if (out.indexOf('data:image/webp') !== 0) out = cv.toDataURL('image/jpeg', quality);
    return { dataUrl: out, mime: out.slice(5, out.indexOf(';')), bytes: Math.round((out.length - out.indexOf(',') - 1) * 0.75) };
  }
  function downscale(file, o) {
    o = o || {};
    var maxDim = o.maxDim || 1024, q = o.quality || 0.8;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res({ dataUrl: r.result, mime: file.type, bytes: file.size }); }; r.onerror = rej; r.readAsDataURL(file); });
    }
    return loadBitmap(file).then(function (bmp) {
      var w = bmp.width, h = bmp.height, k = Math.min(1, maxDim / Math.max(w, h));
      var cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); if (bmp.close) bmp.close();
      return encode(cv, q);
    });
  }
  function kb(n) { return n >= 1048576 ? fa((n / 1048576).toFixed(1).replace('.', '٫')) + ' مگابایت' : fa(Math.max(1, Math.round(n / 1024))) + ' کیلوبایت'; }
  window.HanaImg = { downscale: downscale, loadBitmap: loadBitmap, encode: encode, sizeLabel: kb };

  /* ---------- کارتِ پروفایل در تنظیمات ---------- */
  var ROLE = { Founder: 'مؤسس', Manager: 'مدیر', Teacher: 'معلم', Parent: 'ولی' };
  function initials(n) { var p = String(n || '').trim().split(/\s+/); return (p[0] ? p[0][0] : '') + (p[1] ? '\u200c' + p[1][0] : ''); }

  function avatarInner() {
    var s = STATE.session;
    return s.imageUrl ? '<img src="' + esc(s.imageUrl) + '" alt="">' : '<span>' + esc(initials(s.fullName)) + '</span>';
  }
  function syncChrome() {
    var av = qs('sbUserAvatar');
    if (av) av.innerHTML = STATE.session.imageUrl ? '<img src="' + esc(STATE.session.imageUrl) + '" alt="">' : esc(initials(STATE.session.fullName));
  }
  function cardHtml() {
    var s = STATE.session;
    return '<section class="card pf-card" id="pfCard">' +
      '<div class="pf-cover" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<div class="pf-body">' +
        '<div class="pf-avatar" id="pfAvatar"><div class="pf-ring"><div class="pf-photo" id="pfPhoto">' + avatarInner() + '</div></div>' +
          '<button type="button" class="pf-cam" id="pfCam" aria-label="تغییر عکس پروفایل">' + icon('camera') + '</button></div>' +
        '<div class="pf-who"><h2>' + esc(s.fullName || '') + '</h2><span class="pf-role">' + esc(ROLE[s.role] || s.role || '') + '</span></div>' +
        '<p class="pf-hint">' + (s.role === 'Parent' ? 'این عکسِ <b>خودِ شماست</b>؛ عکسِ فرزندان جدا و در بخشِ پایین است. ' : '') + 'عکس را انتخاب کنید یا همین‌جا رها کنید. قبل از ارسال، برش و فشرده می‌شود تا سبک و سریع بماند.</p>' +
        '<div class="pf-actions"><button type="button" class="btn btn-primary" id="pfChoose">' + icon('upload') + ' انتخاب عکس</button>' +
          '<button type="button" class="btn btn-soft" id="pfRemove"' + (s.imageUrl ? '' : ' hidden') + '>' + icon('trash') + ' حذف</button></div>' +
      '</div>' +
      (s.role === 'Parent' ? '<div class="pf-kids" id="pfKids"><div class="pf-kids-load">در حال بارگذاریِ فرزندان…</div></div>' : '') +
      '<div class="pf-editor" id="pfEditor" hidden>' +
        '<div class="pf-target" id="pfTarget"></div>' +
        '<div class="pf-stage"><canvas id="pfCanvas" width="' + VIEW + '" height="' + VIEW + '" aria-label="پیش‌نمایشِ برش"></canvas><div class="pf-mask" aria-hidden="true"></div></div>' +
        '<label class="pf-zoom"><span>کوچک</span><input type="range" id="pfZoom" min="100" max="300" value="100" aria-label="زوم"><span>بزرگ</span></label>' +
        '<div class="pf-meta" id="pfMeta"></div>' +
        '<div class="pf-actions"><button type="button" class="btn btn-primary" id="pfSave">ذخیره‌ی عکس</button><button type="button" class="btn btn-soft" id="pfCancel">انصراف</button></div>' +
      '</div>' +
      '<input type="file" id="pfFile" accept="image/png,image/jpeg,image/webp" hidden>' +
    '</section>';
  }

  function wireCard() {
    var card = qs('pfCard'); if (!card) return;
    var file = qs('pfFile'), editor = qs('pfEditor'), cv = qs('pfCanvas'), ctx = cv.getContext('2d'), zoom = qs('pfZoom');
    var st = null; // {bmp, ox, oy, z, srcSize}
    var target = { kind: 'own' }; // عکسِ خودِ کاربر یا عکسِ یکی از فرزندان (ولی)

    function clamp() {
      var base = Math.max(VIEW / st.bmp.width, VIEW / st.bmp.height), sc = base * st.z, dw = st.bmp.width * sc, dh = st.bmp.height * sc;
      st.ox = Math.min(0, Math.max(VIEW - dw, st.ox)); st.oy = Math.min(0, Math.max(VIEW - dh, st.oy)); return sc;
    }
    function draw(target, size) {
      var sc = clamp(), k = size / VIEW, c = target.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, size, size);
      c.drawImage(st.bmp, st.ox * k, st.oy * k, st.bmp.width * sc * k, st.bmp.height * sc * k);
    }
    function paint() { draw(cv, VIEW); }
    function open(f) {
      if (!f) return;
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return toast('فقط تصویرِ JPG، PNG یا WEBP مجاز است.', 'error');
      if (f.size > 15 * 1024 * 1024) return toast('حجمِ عکس بیش از ۱۵ مگابایت است.', 'error');
      window.HanaImg.loadBitmap(f).then(function (bmp) {
        st = { bmp: bmp, ox: 0, oy: 0, z: 1, srcSize: f.size };
        var base = Math.max(VIEW / bmp.width, VIEW / bmp.height);
        st.ox = (VIEW - bmp.width * base) / 2; st.oy = (VIEW - bmp.height * base) / 2;
        zoom.value = 100; editor.hidden = false; paint(); meta();
        editor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }).catch(function () { toast('تصویر خوانده نشد؛ فایلِ دیگری را امتحان کنید.', 'error'); });
    }
    function meta() {
      var tmp = document.createElement('canvas'); tmp.width = tmp.height = OUT; draw(tmp, OUT);
      var e = window.HanaImg.encode(tmp, 0.8); st.out = e;
      qs('pfMeta').innerHTML = 'حجمِ نهایی ≈ <b>' + kb(e.bytes) + '</b> <small>(از ' + kb(st.srcSize) + ')</small>';
    }
    function close() { target = { kind: 'own' }; qs('pfTarget').textContent = ''; editor.hidden = true; if (st && st.bmp.close) st.bmp.close(); st = null; file.value = ''; }

    function pickFor(t) { target = t; qs('pfTarget').textContent = t.kind === 'child' ? 'عکسِ فرزند: ' + (t.name || '') : 'عکسِ شما'; file.click(); }
    qs('pfChoose').addEventListener('click', function () { pickFor({ kind: 'own' }); });
    qs('pfCam').addEventListener('click', function () { pickFor({ kind: 'own' }); });
    file.addEventListener('change', function () { open(file.files && file.files[0]); });
    ['dragenter', 'dragover'].forEach(function (ev) { card.addEventListener(ev, function (e) { e.preventDefault(); card.classList.add('drag'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { card.addEventListener(ev, function (e) { e.preventDefault(); card.classList.remove('drag'); }); });
    card.addEventListener('drop', function (e) { target = { kind: 'own' }; open(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });

    // کشیدن برای جابه‌جایی + زوم
    var drag = null;
    cv.addEventListener('pointerdown', function (e) { if (!st) return; drag = { x: e.clientX, y: e.clientY, ox: st.ox, oy: st.oy }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', function (e) { if (!drag) return; st.ox = drag.ox + (e.clientX - drag.x); st.oy = drag.oy + (e.clientY - drag.y); paint(); });
    ['pointerup', 'pointercancel'].forEach(function (ev) { cv.addEventListener(ev, function () { if (drag) { drag = null; meta(); } }); });
    zoom.addEventListener('input', function () {
      if (!st) return; var old = st.z, nz = zoom.value / 100, f = nz / old, c = VIEW / 2;
      st.ox = c - (c - st.ox) * f; st.oy = c - (c - st.oy) * f; st.z = nz; paint();
    });
    zoom.addEventListener('change', function () { if (st) meta(); });
    qs('pfCancel').addEventListener('click', close);
    card.addEventListener('pf-pick-child', function (e) { pickFor({ kind: 'child', id: e.detail.id, name: e.detail.name }); });

    qs('pfSave').addEventListener('click', function () {
      if (!st) return; var btn = qs('pfSave'); btn.disabled = true; btn.textContent = 'در حال ذخیره…';
      var tmp = document.createElement('canvas'); tmp.width = tmp.height = OUT; draw(tmp, OUT);
      var e = window.HanaImg.encode(tmp, 0.8);
      var isChild = target.kind === 'child', childId = target.id;
      var req = isChild ? api('uploads', 'uploadChildProfilePhoto', { studentId: childId, base64Data: e.dataUrl, mimeType: e.mime })
                        : api('uploads', 'uploadOwnProfilePhoto', { base64Data: e.dataUrl, mimeType: e.mime });
      req.then(function (r) {
        btn.disabled = false; btn.textContent = 'ذخیره‌ی عکس';
        if (!r.success) return toast(r.message || 'ذخیره‌ی عکس انجام نشد.', 'error');
        if (!isChild) { STATE.session.imageUrl = r.shown != null ? r.shown : r.url; qs('pfPhoto').innerHTML = avatarInner(); qs('pfRemove').hidden = false; syncChrome(); }
        close();
        toast(isChild ? 'عکسِ فرزند به‌روز شد.' : 'عکس پروفایل به‌روز شد.', 'success');
        loadKids();
      }).catch(function (err) { btn.disabled = false; btn.textContent = 'ذخیره‌ی عکس'; toast(err.message || 'خطا در ارتباط با سرور', 'error'); });
    });
    qs('pfRemove').addEventListener('click', function () {
      api('uploads', 'removeOwnProfilePhoto', {}).then(function (r) {
        if (!r.success) return toast(r.message || 'حذفِ عکس انجام نشد.', 'error');
        STATE.session.imageUrl = r.shown || ''; qs('pfPhoto').innerHTML = avatarInner(); qs('pfRemove').hidden = !r.shown; syncChrome();
        toast('عکس پروفایل حذف شد.', 'success');
        loadKids();
      }).catch(function (err) { toast(err.message, 'error'); });
    });
  }

  /* ---------- ولی: عکسِ هر فرزند + ترجیحاتِ نمایش ---------- */
  function tileAv(url, name) { return url ? '<img src="' + esc(url) + '" alt="">' : '<span>' + esc(initials(name)) + '</span>'; }
  function renderKids(box, d) {
    var kids = d.children || [];
    if (!kids.length) { box.innerHTML = ''; return; }
    var opts = '<option value="own">عکسِ خودم</option>' + kids.map(function (k) { return '<option value="child:' + esc(k.id) + '"' + (d.parentSource === 'child:' + k.id ? ' selected' : '') + '>عکسِ ' + esc(k.fullName) + '</option>'; }).join('');
    box.innerHTML = '<h3 class="pf-sub">عکسِ فرزندان</h3><div class="pf-kid-list">' + kids.map(function (k) {
      return '<div class="pf-kid"><span class="pf-kid-av">' + tileAv(k.shown, k.fullName) + '</span><div class="pf-kid-who"><b>' + esc(k.fullName) + '</b><small>' + (k.own ? 'عکسِ جدا دارد' : (k.shown ? 'عکسِ شما نمایش داده می‌شود' : 'بدونِ عکس')) + '</small></div>' +
        '<button type="button" class="btn btn-soft btn-sm" data-kid-up="' + esc(k.id) + '" data-name="' + esc(k.fullName) + '">' + icon('camera') + ' تغییر عکس</button>' +
        (k.own ? '<button type="button" class="btn btn-soft btn-sm" data-kid-rm="' + esc(k.id) + '">' + icon('trash') + ' حذف</button>' : '') + '</div>';
    }).join('') + '</div>' +
    '<div class="pf-prefs"><label class="pf-pref"><span>عکسِ نمایشیِ من</span><select id="pfSrc">' + opts + '</select></label>' +
    (kids.length === 1 ? '<label class="pf-chk"><input type="checkbox" id="pfKidFromMe"' + (d.childFromParent ? ' checked' : '') + '> عکسِ من برایِ فرزندم هم نمایش داده شود</label>' : '') +
    '<p class="pf-hint">اگر فقط یکی از دو عکس را بگذارید (در حسابِ تک‌فرزند)، همان برایِ هر دو نمایش داده می‌شود. می‌توانید عکسِ جدا هم بگذارید.</p></div>';
  }
  function loadKids() {
    var box = qs('pfKids'); if (!box) return;
    api('uploads', 'getPhotoSettings', {}).then(function (d) {
      if (!d.success) { box.innerHTML = ''; return; }
      STATE.session.imageUrl = d.shown || ''; var ph = qs('pfPhoto'); if (ph) ph.innerHTML = avatarInner(); syncChrome();
      var rm = qs('pfRemove'); if (rm) rm.hidden = !d.own;
      renderKids(box, d);
    }).catch(function () { box.innerHTML = ''; });
  }
  function wireKids() {
    var box = qs('pfKids'); if (!box) return;
    loadKids();
    box.addEventListener('click', function (e) {
      var up = e.target.closest('[data-kid-up]'), rm = e.target.closest('[data-kid-rm]');
      if (up) { qs('pfCard').dispatchEvent(new CustomEvent('pf-pick-child', { detail: { id: up.getAttribute('data-kid-up'), name: up.getAttribute('data-name') } })); return; }
      if (rm && window.confirm('عکسِ این فرزند حذف شود؟')) api('uploads', 'removeChildProfilePhoto', { studentId: rm.getAttribute('data-kid-rm') }).then(function (r) {
        if (!r.success) return toast(r.message || 'حذف انجام نشد.', 'error');
        toast(r.message || 'حذف شد.', 'success'); loadKids();
      }).catch(function (err) { toast(err.message, 'error'); });
    });
    box.addEventListener('change', function (e) {
      var body = null;
      if (e.target.id === 'pfSrc') body = { parentSource: e.target.value };
      else if (e.target.id === 'pfKidFromMe') body = { childFromParent: e.target.checked };
      if (!body) return;
      api('uploads', 'setPhotoPrefs', body).then(function (r) {
        if (!r.success) return toast(r.message || 'ذخیره نشد.', 'error');
        toast('ذخیره شد.', 'success'); loadKids();
      }).catch(function (err) { toast(err.message, 'error'); });
    });
  }

  // کارتِ پروفایل در بخشِ «پروفایل» از هابِ تنظیمات
  H.registerSettingsPart({ id: 'profile-photo', section: 'account', order: 0, render: function () {
    return { html: '<div class="pf-wrap">' + cardHtml() + '</div>', wire: function () { wireCard(); wireKids(); } };
  } });
})();
