/* ==========================================================================
 *  panel-album.js — آلبوم (طراحیِ مجدد: «آلبومِ خاطرات») — هسته‌یِ مشترک + تجربه‌یِ کادرِ آموزشی
 *
 *  - باید بعد از panel.js و قبل از panel-album-parent.js لود شود. ROUTES.album را برایِ هر چهار نقش جایگزین می‌کند:
 *      مؤسس/مدیر : نمایِ کلی + صفِ تأیید + تحلیل + مدیریتِ گروهی
 *      معلم      : آپلودِ چندتایی، برچسب، آلبوم‌بندی، پیش‌نویس/ارسال برایِ تأیید/انتشار
 *      والد      : در panel-album-parent.js (استوری‌ها، خطِ زمانی، واکنش و کامنتِ محدود)
 *  - وضعیت‌هایِ عکس: Published / Draft / Pending / Archived (سمتِ سرور، بازگشت‌پذیر؛ فقط حذف دائمی است).
 *  - هر تغییر خوش‌بینانه اعمال و خودکار ذخیره می‌شود و با «بازگردانی» برمی‌گردد.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel;
  if (!H || !H.ROUTES) return;

  var api = H.api, STATE = H.STATE, toast = H.toast, esc = H.escapeHtml, fa = H.fa, qs = H.qs, emptyState = H.emptyState, avatarHtml = H.avatarHtml;
  var previous = H.ROUTES.album;

  /* ---------------- آیکون‌ها و ثابت‌ها ---------------- */
  function svg(inner, cls) { return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>'; }
  var IC = {
    plus: svg('<path d="M12 5v14M5 12h14"/>'), check: svg('<path d="M20 6L9 17l-5-5"/>'), x: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
    trash: svg('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>'), archive: svg('<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/>'),
    send: svg('<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>'), eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'),
    tag: svg('<path d="M20 12l-8 8-9-9V3h8z"/><circle cx="7.5" cy="7.5" r="1.3"/>'), folder: svg('<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    move: svg('<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>'), globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
    school: svg('<path d="M3 10l9-6 9 6M5 10v9h14v-9M9 19v-5h6v5"/>'), lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    star: svg('<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z"/>'), heart: svg('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'),
    chat: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'), download: svg('<path d="M12 3v12M7 11l5 5 5-5M5 21h14"/>'),
    left: svg('<path d="M15 6l-6 6 6 6"/>'), right: svg('<path d="M9 6l6 6-6 6"/>'), filter: svg('<path d="M3 5h18l-7 8v6l-4-2v-4z"/>'),
    undo: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'), expand: svg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
    spark: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'), image: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.7"/><path d="M21 16l-5-5-9 9"/>'),
    upload: svg('<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>'), clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'), edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    grid: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
    chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'), back: svg('<path d="M9 6l6 6-6 6"/>')
  };
  var REACTIONS = ['❤️', '👏', '😍', '🌟', '😂'];
  var STATUS = {
    Published: { l: 'منتشرشده', c: 'st-pub' }, Draft: { l: 'پیش‌نویس', c: 'st-draft' }, Pending: { l: 'در انتظارِ تأیید', c: 'st-pend' }, Archived: { l: 'بایگانی', c: 'st-arch' }
  };
  var SCOPE = { General: { l: 'عمومی', ico: IC.globe, tip: 'همه‌یِ اولیایِ مجموعه' }, Class: { l: 'کلاس', ico: IC.school, tip: 'اولیایِ یک کلاس' }, Student: { l: 'ویژه', ico: IC.lock, tip: 'فقط ولیِ یک دانش‌آموز' } };
  var DEF_TAGS = ['فعالیتِ هنری', 'بازی در حیاط', 'قصه‌گویی', 'جشن و مهمانی', 'آشپزی', 'طبیعت', 'زندگیِ عملی', 'ورزش و حرکت'];
  var REJECT_REASONS = ['کیفیتِ تصویر پایین است', 'حریمِ خصوصی (چهره‌یِ سایر کودکان)', 'نیاز به برش/اصلاح', 'تکراری است', 'توضیحِ بهتری بنویسید'];

  /* ---------------- ابزارها ---------------- */
  function norm(s) { return String(s || '').replace(/[۰-۹]/g, function (c) { return c.charCodeAt(0) - 1776; }).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').toLowerCase().trim(); }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function lsJson(k, def) { try { var v = JSON.parse(lsGet(k) || 'null'); return v === null ? def : v; } catch (e) { return def; } }
  function dayLabel(raw) { try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long' }).format(new Date(raw)); } catch (e) { return ''; } }
  function monthLabel(raw) { try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'long', year: 'numeric' }).format(new Date(raw)); } catch (e) { return ''; } }
  function dayStart(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); }
  function relDay(raw) {
    var diff = Math.round((dayStart(Date.now()) - dayStart(raw)) / 86400000);
    return diff === 0 ? 'امروز' : diff === 1 ? 'دیروز' : dayLabel(raw);
  }
  function fileName(p) {
    var u = String(p.imageUrl || ''), m = /\.(png|jpe?g|webp|gif)(?:\?|$)/i.exec(u);
    return 'hana-' + String(p.id).replace(/[^A-Za-z0-9_-]/g, '') + '.' + (m ? (m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase()) : 'jpg');
  }
  function uid(prefix) { return prefix + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isTouch() { return window.matchMedia && window.matchMedia('(pointer: coarse)').matches; }

  /* کوچک‌سازیِ سمتِ کلاینت پیش از آپلود (حجمِ ارسالی روی موبایل چندین برابر کمتر می‌شود) */
  function downscale(file, maxDim) {
    function raw() { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res({ dataUrl: r.result, mime: file.type }); }; r.onerror = rej; r.readAsDataURL(file); }); }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !window.createImageBitmap) return raw();
    return createImageBitmap(file).then(function (bmp) {
      var k = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
      if (k === 1 && file.size < 1.5 * 1024 * 1024) { if (bmp.close) bmp.close(); return raw(); }
      var cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); if (bmp.close) bmp.close();
      var mime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
      return { dataUrl: cv.toDataURL(mime, 0.86), mime: mime };
    }).catch(raw);
  }

  /* ---------------- ورقِ شناور (sheet) و تأیید ---------------- */
  var lockCount = 0;
  function lockBody(on) { lockCount = Math.max(0, lockCount + (on ? 1 : -1)); document.body.classList.toggle('al-lock', lockCount > 0); }
  function openSheet(o) {
    var prev = document.activeElement, el = document.createElement('div');
    el.className = 'al-sheetwrap';
    el.innerHTML = '<div class="al-scrim"></div><div class="al-sheet' + (o.wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(o.title) + '">' +
      '<header><b>' + esc(o.title) + '</b><button type="button" class="al-x" data-sx aria-label="بستن">' + IC.x + '</button></header>' +
      '<div class="al-sbody">' + (o.body || '') + '</div>' + (o.footer ? '<footer>' + o.footer + '</footer>' : '') + '</div>';
    document.body.appendChild(el); lockBody(true);
    var closed = false;
    function close() {
      if (closed) return; closed = true; document.removeEventListener('keydown', onKey);
      el.classList.add('out'); setTimeout(function () { el.remove(); }, 170); lockBody(false);
      if (prev && prev.focus) { try { prev.focus(); } catch (e) { /* ignore */ } }
      if (o.onClose) o.onClose();
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      var f = el.querySelectorAll('button:not([disabled]),input:not([disabled]),select,textarea,a[href]'); if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
    }
    document.addEventListener('keydown', onKey);
    el.addEventListener('click', function (e) { if (e.target.classList.contains('al-scrim') || (e.target.closest && e.target.closest('[data-sx]'))) close(); });
    var f0 = el.querySelector('[data-autofocus]') || el.querySelector('input,textarea,select,button.primary'); if (f0) setTimeout(function () { try { f0.focus(); } catch (e) { /* ignore */ } }, 30);
    if (o.onMount) o.onMount(el, close);
    return { el: el, close: close };
  }
  function confirmBox(o) {
    return new Promise(function (resolve) {
      var done = false;
      var s = openSheet({
        title: o.title, body: '<p class="al-ctext">' + (o.html ? o.text : esc(o.text)) + '</p>',
        footer: '<button type="button" class="al-btn" data-no>' + (o.cancel || 'انصراف') + '</button><button type="button" class="al-btn ' + (o.danger ? 'danger' : 'primary') + '" data-yes data-autofocus>' + o.ok + '</button>',
        onClose: function () { if (!done) { done = true; resolve(false); } },
        onMount: function (el, close) {
          el.querySelector('[data-no]').addEventListener('click', close);
          el.querySelector('[data-yes]').addEventListener('click', function () { done = true; resolve(true); close(); });
        }
      });
      return s;
    });
  }

  /* ---------------- کارتِ نمایِ اولیا (برایِ والد و «پیش‌نمایشِ نمایِ اولیا» در کادر) ---------------- */
  function reactBarHtml(p, inert) {
    var e = p.engagement || {}, rs = e.reactions || {};
    return '<div class="al-react" role="group" aria-label="واکنش‌ها">' + REACTIONS.map(function (r) {
      var n = rs[r] || 0, on = e.myReaction === r;
      return '<button type="button" class="al-rb' + (on ? ' on' : '') + '" data-react="' + r + '" data-id="' + esc(p.id) + '" aria-pressed="' + on + '" aria-label="واکنش ' + r + '"' + (inert ? ' tabindex="-1"' : '') + '><span>' + r + '</span><b>' + (n ? fa(n) : '') + '</b></button>';
    }).join('') + '</div>';
  }
  function tagChipsHtml(p, attr) {
    return (p.tags || []).map(function (t) { return '<button type="button" class="al-tg" ' + (attr || 'data-tagf') + '="' + esc(t) + '">#' + esc(t) + '</button>'; }).join('');
  }
  function parentCardHtml(p, o) {
    o = o || {}; var e = p.engagement || {}, sc = SCOPE[p.scope] || SCOPE.General;
    return '<article class="al-card pv" data-id="' + esc(p.id) + '">' +
      '<div class="al-ph" data-open="' + esc(p.id) + '" role="button" tabindex="0" aria-label="نمایِ بزرگ"><img src="' + esc(p.imageUrl) + '" loading="lazy" decoding="async" alt="' + esc(p.caption || p.scopeLabel || 'عکسِ آلبوم') + '"></div>' +
      '<div class="al-pvbody"><div class="al-pvrow"><span class="al-chip sc-' + p.scope + '" title="' + esc(sc.tip) + '">' + sc.ico + esc(p.scopeLabel) + '</span><time>' + esc(relDay(p.createdAtRaw)) + '</time></div>' +
        (p.caption ? '<p class="al-cap">' + esc(p.caption) + '</p>' : '') +
        ((p.tags || []).length ? '<div class="al-tgs">' + tagChipsHtml(p) + '</div>' : '') +
        reactBarHtml(p, o.inert) +
        '<div class="al-pvfoot"><button type="button" class="al-ghost" data-cm="' + esc(p.id) + '"' + (o.inert ? ' tabindex="-1"' : '') + '>' + IC.chat + '<span>' + (e.commentCount ? fa(e.commentCount) + ' کامنت' : 'کامنت') + '</span></button>' +
          '<a class="al-ghost" href="' + esc(p.imageUrl) + '" download="' + esc(fileName(p)) + '" aria-label="دانلودِ عکس"' + (o.inert ? ' tabindex="-1"' : '') + '>' + IC.download + '<span>دانلود</span></a></div></div></article>';
  }

  window.HanaAlbum = {
    IC: IC, svg: svg, esc: esc, fa: fa, api: api, toast: toast, norm: norm, lsGet: lsGet, lsSet: lsSet, lsJson: lsJson, dayLabel: dayLabel, monthLabel: monthLabel, relDay: relDay,
    fileName: fileName, openSheet: openSheet, confirmBox: confirmBox, lockBody: lockBody, reactBarHtml: reactBarHtml, tagChipsHtml: tagChipsHtml, parentCardHtml: parentCardHtml,
    REACTIONS: REACTIONS, STATUS: STATUS, SCOPE: SCOPE, avatarHtml: avatarHtml, emptyState: emptyState, previous: previous, isTouch: isTouch, clone: clone, dayStart: dayStart, renderParent: null
  };

  /* ================== مسیر ================== */
  H.ROUTES.album = function (view) {
    var role = STATE.session && STATE.session.role;
    if (role === 'Parent') { return window.HanaAlbum.renderParent ? window.HanaAlbum.renderParent(view) : (previous ? previous(view) : undefined); }
    if (role === 'Teacher' || role === 'Manager' || role === 'Founder') return renderStaff(view);
    return previous ? previous(view) : undefined;
  };

  /* ================== تجربه‌یِ کادرِ آموزشی ================== */
  var SA = {
    root: null, loaded: false, role: '', me: {}, posts: [], byId: {}, classes: [], students: [], tab: 'gallery',
    f: { status: 'all', scope: 'all', classId: '', studentId: '', albumId: '', tag: '', range: 'all', q: '', mine: false, site: false },
    sel: {}, selMode: false, pp: false, shown: 60, undo: null, undoTimer: null, pending: 0, chain: Promise.resolve(), saveT: null, seq: 0, io: null, view: null, expand: { classes: true, students: false }
  };
  function isMgr() { return SA.role === 'Manager' || SA.role === 'Founder'; }
  function post(id) { return SA.byId[id]; }
  function reindex() { SA.byId = {}; SA.posts.forEach(function (p) { SA.byId[p.id] = p; }); }
  function stuName(id) { var s = SA.students.filter(function (x) { return x.id === id; })[0]; return s ? s.fullName : '—'; }
  function clsName(id) { var c = SA.classes.filter(function (x) { return x.id === id; })[0]; return c ? c.name : '—'; }
  function scopeLabelFor(scope, scopeId) { return scope === 'Class' ? 'کلاسِ ' + clsName(scopeId) : scope === 'Student' ? 'ویژه‌یِ ' + stuName(scopeId) : 'کلِ مجموعه'; }

  function renderStaff(view) {
    SA.root = view; SA.role = STATE.session.role; var seq = ++SA.seq;
    view.innerHTML = '<div class="al"><div class="al-hero al-sk"><i></i></div><div class="al-skgrid">' + new Array(9).join('<div class="al-sk-ph"></div>') + '</div></div>';
    api('album', 'getAlbumFeed', {}).then(function (res) {
      if (seq !== SA.seq) return;
      if (!res || !res.success) { view.innerHTML = emptyState('image', 'خطا در بارگذاریِ آلبوم', (res && res.message) || ''); return; }
      SA.posts = res.posts || []; SA.classes = res.classes || []; SA.students = res.students || []; SA.me = res.me || {}; SA.total = res.total || SA.posts.length;
      SA.loaded = true; SA.sel = {}; SA.selMode = false; SA.undo = null; SA.shown = 60; if (!isMgr() && SA.tab === 'overview') SA.tab = 'gallery';
      reindex(); mountStaff();
    }).catch(function (err) { if (seq === SA.seq) view.innerHTML = emptyState('image', 'خطا در ارتباط با سرور', (err && err.message) || ''); });
  }

  /* ---------- فیلتر و ترتیب ---------- */
  function rangeOk(p) {
    var r = SA.f.range; if (r === 'all') return true;
    var days = r === 'today' ? 0 : r === '7' ? 6 : 29;
    return dayStart(Date.now()) - dayStart(p.createdAtRaw) <= days * 86400000;
  }
  function passes(p, skip) {
    var f = SA.f; skip = skip || {};
    if (SA.pp && p.status !== 'Published') return false;
    if (!skip.status && f.status !== 'all' && p.status !== f.status) return false;
    if (f.scope !== 'all' && p.scope !== f.scope) return false;
    if (f.classId && !(p.scope === 'Class' && p.scopeId === f.classId)) return false;
    if (f.studentId && !(p.scope === 'Student' && p.scopeId === f.studentId)) return false;
    if (f.albumId === '__none') { if (p.albumId) return false; } else if (f.albumId && p.albumId !== f.albumId) return false;
    if (f.tag && (p.tags || []).indexOf(f.tag) < 0) return false;
    if (f.mine && !p.own) return false;
    if (f.site && !p.publicVisible) return false;
    if (!rangeOk(p)) return false;
    var q = norm(f.q); if (q && norm((p.caption || '') + ' ' + (p.teacherName || '') + ' ' + (p.scopeLabel || '') + ' ' + (p.albumTitle || '') + ' ' + (p.tags || []).join(' ')).indexOf(q) < 0) return false;
    return true;
  }
  function visible() { return SA.posts.filter(function (p) { return passes(p); }); }
  function filtersActive() { var f = SA.f; return f.scope !== 'all' || f.classId || f.studentId || f.albumId || f.tag || f.range !== 'all' || f.q || f.mine || f.site; }
  function statusCounts() {
    var c = { all: 0, Published: 0, Draft: 0, Pending: 0, Archived: 0 };
    SA.posts.forEach(function (p) { if (passes(p, { status: true })) { c.all += 1; c[p.status] += 1; } });
    return c;
  }
  function albumsList() {
    var m = {}, out = [];
    SA.posts.forEach(function (p) {
      if (!p.albumId) return;
      var a = m[p.albumId] || (m[p.albumId] = { id: p.albumId, title: p.albumTitle || 'آلبومِ بی‌نام', count: 0, cover: p.imageUrl, newest: 0, pend: 0, draft: 0 });
      a.count += 1; if (p.createdAtRaw > a.newest) { a.newest = p.createdAtRaw; a.cover = p.imageUrl; if (p.albumTitle) a.title = p.albumTitle; }
      if (p.status === 'Pending') a.pend += 1; if (p.status === 'Draft') a.draft += 1;
    });
    Object.keys(m).forEach(function (k) { out.push(m[k]); });
    return out.sort(function (a, b) { return b.newest - a.newest; });
  }
  function tagCounts() {
    var m = {}; SA.posts.forEach(function (p) { (p.tags || []).forEach(function (t) { m[t] = (m[t] || 0) + 1; }); });
    return Object.keys(m).map(function (k) { return { t: k, n: m[k] }; }).sort(function (a, b) { return b.n - a.n; });
  }
  function selIds() { return Object.keys(SA.sel).filter(function (k) { return SA.sel[k] && SA.byId[k]; }); }

  /* ---------- قابِ اصلی ---------- */
  function heroPolas() {
    var latest = SA.posts.filter(function (p) { return p.status === 'Published'; }).slice(0, 3);
    return latest.map(function (p, i) { return '<span class="al-pol p' + i + '"><img src="' + esc(p.imageUrl) + '" alt="" loading="lazy" decoding="async"></span>'; }).join('');
  }
  var ROLE_COPY = {
    Teacher: ['آلبومِ کلاسِ من', 'لحظه‌هایِ کلاس را بگیرید، برچسب بزنید و با یک لمس برایِ اولیا منتشر کنید.'],
    Manager: ['آلبومِ مجموعه', 'نمایِ کلیِ همه‌یِ کلاس‌ها، تأییدِ عکس‌هایِ معلمان و مدیریتِ حریمِ خصوصی.'],
    Founder: ['آلبومِ مجموعه', 'نمایِ کلیِ همه‌یِ کلاس‌ها، تأییدِ عکس‌هایِ معلمان و مدیریتِ حریمِ خصوصی.']
  };
  function mountStaff() {
    var view = SA.root; if (!view || !view.isConnected) return;
    var rc = ROLE_COPY[SA.role] || ROLE_COPY.Teacher;
    view.innerHTML =
      '<div class="al" id="alRoot" data-role="' + SA.role + '">' +
        '<header class="al-hero"><div class="al-polas" aria-hidden="true">' + heroPolas() + '</div>' +
          '<div class="al-herotx"><span class="al-eyebrow">' + esc(isMgr() ? (SA.role === 'Founder' ? 'نمایِ مؤسس' : 'نمایِ مدیر') : 'نمایِ معلم') + '</span><h2>' + esc(rc[0]) + '</h2><p>' + esc(rc[1]) + '</p>' +
            '<div class="al-heroact"><button type="button" class="al-btn primary lg" data-up>' + IC.upload + '<span>افزودنِ عکس</span></button>' +
              '<span class="al-save" id="alSave" data-s="idle"><i></i><b>ذخیره‌یِ خودکار</b></span></div></div></header>' +
        (isMgr() ? '<nav class="al-tabs" role="tablist" aria-label="بخش‌ها"><button type="button" role="tab" class="al-tab" data-tab="gallery">' + IC.grid + '<span>گالری</span></button><button type="button" role="tab" class="al-tab" data-tab="overview">' + IC.chart + '<span>نمایِ کلی و آمار</span></button></nav>' : '') +
        '<div id="alBanner"></div><div id="alBody"></div>' +
        '<div class="al-dock"><div id="alBulk"></div><div id="alUndoSlot"></div></div>' +
        '<div class="al-dropov" id="alDrop" hidden><div>' + IC.upload + '<b>رها کنید تا آپلود شروع شود</b><span>می‌توانید چند عکس را یک‌جا بکشید</span></div></div>' +
        '<div class="al-sr" id="alLive" aria-live="polite"></div></div>';
    wireStaff(); renderStaffBody();
  }
  function renderStaffBody() {
    var body = qs('alBody'); if (!body) return;
    Array.prototype.forEach.call(document.querySelectorAll('.al-tab'), function (b) { var on = b.getAttribute('data-tab') === SA.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    if (SA.tab === 'overview' && isMgr()) { body.innerHTML = overviewHtml(); renderBanner(); updateBulk(); return; }
    body.innerHTML =
      '<section class="al-stories" id="alStories" aria-label="آلبوم‌ها">' + storiesHtml() + '</section>' +
      '<div class="al-layout"><aside class="al-side" id="alSide" aria-label="فیلترها">' + sideHtml() + '</aside>' +
        '<main class="al-main"><div class="al-toolbar" id="alTools">' + toolsHtml() + '</div><div class="al-grid" id="alGrid"></div><div class="al-more" id="alMore"></div></main></div>';
    renderGrid(); renderBanner(); updateBulk(); updatePP();
  }

  /* ---------- استوری‌ها (آلبوم‌ها) ---------- */
  function storiesHtml() {
    var list = albumsList().slice(0, 14);
    var add = '<button type="button" class="al-story add" data-up data-newalbum><span class="rg"><span class="im">' + IC.plus + '</span></span><b>آلبومِ تازه</b></button>';
    var items = list.map(function (a) {
      return '<button type="button" class="al-story' + (SA.f.albumId === a.id ? ' on' : '') + (a.pend ? ' pend' : a.draft ? ' draft' : '') + '" data-album="' + esc(a.id) + '" aria-pressed="' + (SA.f.albumId === a.id) + '">' +
        '<span class="rg"><span class="im"><img src="' + esc(a.cover) + '" alt="" loading="lazy" decoding="async"></span><i class="n">' + fa(a.count) + '</i></span><b>' + esc(a.title) + '</b></button>';
    }).join('');
    return '<div class="al-strip" role="group" aria-label="گروه‌های آلبوم">' + add + items + (list.length ? '' : '<p class="al-stip">عکس‌ها را در «آلبوم» گروه‌بندی کنید تا مثلِ استوری دمِ دست باشند.</p>') + '</div>';
  }

  /* ---------- ستونِ کناری: فیلتر و درختِ آلبوم ---------- */
  function sideHtml() {
    var f = SA.f, cnt = { General: 0, Class: {}, Student: {}, classAll: 0, studentAll: 0, noAlbum: 0, site: 0, mine: 0 };
    SA.posts.forEach(function (p) {
      if (SA.pp && p.status !== 'Published') return;
      if (p.scope === 'General') cnt.General += 1; else if (p.scope === 'Class') { cnt.classAll += 1; cnt.Class[p.scopeId] = (cnt.Class[p.scopeId] || 0) + 1; } else { cnt.studentAll += 1; cnt.Student[p.scopeId] = (cnt.Student[p.scopeId] || 0) + 1; }
      if (!p.albumId) cnt.noAlbum += 1; if (p.publicVisible) cnt.site += 1; if (p.own) cnt.mine += 1;
    });
    function item(label, n, attr, on, ico) { return '<button type="button" class="al-ti' + (on ? ' on' : '') + '" ' + attr + ' aria-pressed="' + !!on + '">' + (ico || '') + '<span>' + label + '</span><b>' + fa(n) + '</b></button>'; }
    var scopeAll = f.scope === 'all' && !f.classId && !f.studentId;
    var classes = SA.classes.map(function (c) { return item(esc(c.name), cnt.Class[c.id] || 0, 'data-fclass="' + esc(c.id) + '"', f.classId === c.id); }).join('');
    var studs = SA.students.filter(function (s) { return cnt.Student[s.id]; }).map(function (s) { return item(esc(s.fullName), cnt.Student[s.id], 'data-fstudent="' + esc(s.id) + '"', f.studentId === s.id); }).join('');
    var albums = albumsList().map(function (a) { return item(esc(a.title), a.count, 'data-album="' + esc(a.id) + '"', f.albumId === a.id, IC.folder); }).join('');
    var tags = tagCounts().slice(0, 18).map(function (t) { return '<button type="button" class="al-tg' + (f.tag === t.t ? ' on' : '') + '" data-tagf="' + esc(t.t) + '" aria-pressed="' + (f.tag === t.t) + '">#' + esc(t.t) + '<b>' + fa(t.n) + '</b></button>'; }).join('');
    var ranges = [['all', 'همه'], ['today', 'امروز'], ['7', '۷ روز'], ['30', '۳۰ روز']].map(function (r) { return '<button type="button" class="al-rg' + (f.range === r[0] ? ' on' : '') + '" data-range="' + r[0] + '" aria-pressed="' + (f.range === r[0]) + '">' + r[1] + '</button>'; }).join('');
    return '<div class="al-sidehead"><b>فیلترها</b>' + (filtersActive() ? '<button type="button" class="al-link" data-clear>پاک‌کردنِ همه</button>' : '') + '<button type="button" class="al-x only-m" data-sideclose aria-label="بستن">' + IC.x + '</button></div>' +
      '<div class="al-tree"><div class="al-th">مقصد و حریم</div>' +
        item('همه‌یِ عکس‌ها', SA.posts.filter(function (p) { return !SA.pp || p.status === 'Published'; }).length, 'data-fscope="all"', scopeAll, IC.grid) +
        item('عمومی', cnt.General, 'data-fscope="General"', f.scope === 'General', IC.globe) +
        '<button type="button" class="al-tgl" data-exp="classes" aria-expanded="' + SA.expand.classes + '">' + IC.school + '<span>کلاس‌ها</span><b>' + fa(cnt.classAll) + '</b><i class="chev"></i></button>' +
        (SA.expand.classes ? '<div class="al-sub">' + (classes || '<p class="al-stip">کلاسی نیست</p>') + '</div>' : '') +
        '<button type="button" class="al-tgl" data-exp="students" aria-expanded="' + SA.expand.students + '">' + IC.lock + '<span>ویژه‌یِ دانش‌آموز</span><b>' + fa(cnt.studentAll) + '</b><i class="chev"></i></button>' +
        (SA.expand.students ? '<div class="al-sub">' + (studs || '<p class="al-stip">هنوز عکسِ ویژه‌ای نیست</p>') + '</div>' : '') + '</div>' +
      '<div class="al-tree"><div class="al-th">آلبوم‌ها</div>' + (albums || '<p class="al-stip">هنوز آلبومی نساخته‌اید</p>') + item('بدونِ آلبوم', cnt.noAlbum, 'data-album="__none"', f.albumId === '__none') + '</div>' +
      (tags ? '<div class="al-tree"><div class="al-th">برچسب‌ها</div><div class="al-tgs">' + tags + '</div></div>' : '') +
      '<div class="al-tree"><div class="al-th">زمان</div><div class="al-rgs">' + ranges + '</div></div>' +
      '<div class="al-tree"><div class="al-th">میان‌بُر</div>' +
        (isMgr() ? '' : item('فقط عکس‌هایِ من', cnt.mine, 'data-fmine', f.mine, IC.edit)) + (isMgr() ? item('نمایش‌داده‌شده در سایتِ عمومی', cnt.site, 'data-fsite', f.site, IC.star) : '') + '</div>';
  }

  /* ---------- نوارِ ابزار ---------- */
  function toolsHtml() {
    var c = statusCounts(), chips = [['all', 'همه'], ['Published', 'منتشرشده'], ['Draft', 'پیش‌نویس'], ['Pending', isMgr() ? 'در انتظارِ تأیید' : 'ارسال‌شده'], ['Archived', 'بایگانی']].map(function (s) {
      var cls = s[0] === 'all' ? '' : ' ' + STATUS[s[0]].c;
      return '<button type="button" class="al-sc' + cls + (SA.f.status === s[0] ? ' on' : '') + '" data-fstatus="' + s[0] + '" aria-pressed="' + (SA.f.status === s[0]) + '"><span>' + s[1] + '</span><b>' + fa(c[s[0]]) + '</b></button>';
    }).join('');
    return '<div class="al-trow"><button type="button" class="al-btn onlym" data-sideopen>' + IC.filter + '<span>فیلتر</span>' + (filtersActive() ? '<i class="dot"></i>' : '') + '</button>' +
      '<label class="al-search">' + svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.6-4.6"/>') + '<input type="search" id="alQ" placeholder="جست‌وجو در توضیح، برچسب، آلبوم…" value="' + esc(SA.f.q) + '" autocomplete="off" aria-label="جست‌وجو"></label>' +
      '<button type="button" class="al-btn' + (SA.selMode ? ' on' : '') + '" data-selmode aria-pressed="' + SA.selMode + '">' + IC.check + '<span>' + (SA.selMode ? 'پایانِ انتخاب' : 'انتخابِ چندتایی') + '</span></button></div>' +
      '<div class="al-chips" role="group" aria-label="وضعیت">' + chips + '</div>' + '<div class="al-count" id="alCount"></div>';
  }
  function updateTools() {
    var t = qs('alTools'); if (!t) return;
    var q = qs('alQ'), had = q && document.activeElement === q, pos = q ? q.selectionStart : 0;
    t.innerHTML = toolsHtml();
    if (had) { var q2 = qs('alQ'); q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } }
    var sd = qs('alSide'); if (sd) sd.innerHTML = sideHtml();
    var st = qs('alStories'); if (st) st.innerHTML = storiesHtml();
  }

  /* ---------- کارت‌ها و شبکه (Masonry) ---------- */
  function statusBadge(p) { return p.status === 'Published' ? '' : '<span class="al-sb ' + STATUS[p.status].c + '">' + STATUS[p.status].l + '</span>'; }
  function cardHtml(p) {
    var sc = SCOPE[p.scope] || SCOPE.General, e = p.engagement || {}, picked = !!SA.sel[p.id], rx = 0;
    Object.keys(e.reactions || {}).forEach(function (k) { rx += e.reactions[k]; });
    var mgrPend = isMgr() && p.status === 'Pending';
    return '<article class="al-card ' + STATUS[p.status].c + (picked ? ' picked' : '') + '" data-id="' + esc(p.id) + '">' +
      '<div class="al-ph" data-open="' + esc(p.id) + '" role="button" tabindex="0" aria-label="نمایِ بزرگ — ' + esc(p.caption || p.scopeLabel) + '"><img src="' + esc(p.imageUrl) + '" loading="lazy" decoding="async" alt="' + esc(p.caption || p.scopeLabel || 'عکسِ آلبوم') + '">' +
        statusBadge(p) + (p.publicVisible ? '<span class="al-site" title="نمایش‌داده‌شده در سایتِ عمومی">' + IC.star + '</span>' : '') +
        '<label class="al-chk" title="انتخاب"><input type="checkbox" data-pick="' + esc(p.id) + '"' + (picked ? ' checked' : '') + ' aria-label="انتخابِ این عکس"><span>' + IC.check + '</span></label>' +
        '<div class="al-qa">' + (mgrPend ? '<button type="button" class="ok" data-qa="approve" aria-label="تأییدِ سریع" title="تأیید و انتشار">' + IC.check + '</button><button type="button" class="no" data-qa="reject" aria-label="بازگشت با دلیل" title="بازگشت با دلیل">' + IC.undo + '</button>' :
          (p.canEdit && p.status === 'Draft' ? '<button type="button" class="ok" data-qa="publish" aria-label="انتشارِ سریع" title="انتشار">' + IC.send + '</button>' : '') +
          (p.canEdit && p.status === 'Archived' ? '<button type="button" class="ok" data-qa="publish" aria-label="بازگردانی و انتشار" title="بازگردانی و انتشار">' + IC.undo + '</button>' : '')) +
          '<button type="button" data-qa="open" aria-label="نمایِ بزرگ" title="نمایِ بزرگ">' + IC.expand + '</button></div></div>' +
      '<div class="al-cb"><div class="al-crow"><span class="al-chip sc-' + p.scope + '" title="' + esc(sc.tip) + '">' + sc.ico + esc(p.scopeLabel) + '</span><time>' + esc(relDay(p.createdAtRaw)) + '</time></div>' +
        (p.caption ? '<p class="al-cap">' + esc(p.caption) + '</p>' : '') +
        ((p.tags || []).length ? '<div class="al-tgs sm">' + tagChipsHtml(p).replace(/data-tagf=/g, 'data-tagf=') + '</div>' : '') +
        (p.status === 'Draft' && p.reviewNote ? '<div class="al-rn">' + IC.undo + '<span>برگشت از مدیریت: ' + esc(p.reviewNote) + '</span></div>' : '') +
        '<div class="al-cfoot"><span class="al-by">' + (p.own ? 'من' : esc(p.teacherName || '')) + '</span><span class="al-st2">' + (rx ? '<i>' + IC.heart + fa(rx) + '</i>' : '') + (e.commentCount ? '<i>' + IC.chat + fa(e.commentCount) + '</i>' : '') + '</span></div></div></article>';
  }
  function renderGrid() {
    var grid = qs('alGrid'); if (!grid) return;
    var list = visible(), shown = list.slice(0, SA.shown);
    SA.view = list.map(function (p) { return p.id; });
    var cnt = qs('alCount'); if (cnt) cnt.textContent = fa(list.length) + ' عکس' + (filtersActive() ? ' با فیلترِ فعلی' : '');
    if (!list.length) {
      grid.innerHTML = '<div class="al-empty">' + IC.image + '<b>' + (SA.posts.length ? 'عکسی با این فیلتر پیدا نشد' : 'آلبوم هنوز خالی است') + '</b><span>' + (SA.posts.length ? 'فیلترها را کم کنید یا جست‌وجو را پاک کنید.' : 'اولین عکس را بکشید و اینجا رها کنید، یا دکمه‌یِ «افزودنِ عکس» را بزنید.') + '</span>' +
        '<button type="button" class="al-btn primary" data-' + (SA.posts.length ? 'clear' : 'up') + '>' + (SA.posts.length ? 'پاک‌کردنِ فیلترها' : 'افزودنِ عکس') + '</button></div>';
      qs('alMore').innerHTML = ''; return;
    }
    grid.innerHTML = SA.pp ? shown.map(function (p) { return parentCardHtml(p, { inert: true }); }).join('') : shown.map(cardHtml).join('');
    grid.classList.toggle('selmode', SA.selMode || selIds().length > 0);
    var more = qs('alMore');
    if (list.length > shown.length) {
      more.innerHTML = '<button type="button" class="al-btn" data-more>نمایشِ ' + fa(Math.min(60, list.length - shown.length)) + ' عکسِ بعدی</button>';
      if (SA.io) SA.io.disconnect();
      if ('IntersectionObserver' in window) { SA.io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { SA.io.disconnect(); showMore(); } }, { rootMargin: '600px' }); SA.io.observe(more); }
    } else { more.innerHTML = ''; if (SA.io) SA.io.disconnect(); }
  }
  function showMore() { SA.shown += 60; renderGrid(); }
  function cardEl(id) { return document.querySelector('.al-card[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); }
  function refreshCards(ids) {
    if (SA.tab !== 'gallery') return;
    var needFull = false;
    ids.forEach(function (id) {
      var p = post(id), el = cardEl(id); if (!p) return;
      var ok = passes(p);
      if (el && ok) { var tmp = document.createElement('div'); tmp.innerHTML = SA.pp ? parentCardHtml(p, { inert: true }) : cardHtml(p); el.replaceWith(tmp.firstChild); }
      else if (el && !ok) { el.classList.add('leave'); (function (e) { setTimeout(function () { e.remove(); }, 240); }(el)); }
      else if (!el && ok) needFull = true;
    });
    if (needFull) renderGrid();
    var cnt = qs('alCount'); if (cnt) { var n = visible().length; cnt.textContent = fa(n) + ' عکس' + (filtersActive() ? ' با فیلترِ فعلی' : ''); }
    SA.view = visible().map(function (p) { return p.id; });
  }
  function updateChrome() { updateTools(); renderBanner(); updateBulk(); var ph = document.querySelector('.al-polas'); if (ph) ph.innerHTML = heroPolas(); }

  /* ---------- بنر: صفِ تأیید (مدیر) / برگشتی‌ها (معلم) ---------- */
  function renderBanner() {
    var b = qs('alBanner'); if (!b) return; var html = '';
    if (false && SA.pp) { html = '<div class="al-ban pp"><span>' + IC.eye + '</span><div><b>پیش‌نمایشِ نمایِ اولیا</b><small>فقط عکس‌هایِ منتشرشده و همان‌طور که اولیا می‌بینند. واکنش‌ها غیرفعال است.</small></div><button type="button" class="al-btn" data-pp>خروج از پیش‌نمایش</button></div>'; }
    else if (isMgr()) {
      var pend = SA.posts.filter(function (p) { return p.status === 'Pending'; }).length;
      if (pend) html = '<div class="al-ban pend"><span>' + IC.clock + '</span><div><b>' + fa(pend) + ' عکس منتظرِ تأییدِ شماست</b><small>تأییدِ سریع با یک لمس؛ برایِ ردِ عکس می‌توانید دلیل بنویسید تا معلم ببیند.</small></div>' +
        (SA.f.status === 'Pending' ? '<button type="button" class="al-btn primary" data-approveall>' + IC.check + '<span>تأییدِ همه‌یِ نمایش‌داده‌شده‌ها</span></button>' : '<button type="button" class="al-btn primary" data-fstatus="Pending">بررسیِ صف</button>') + '</div>';
    } else {
      var back = SA.posts.filter(function (p) { return p.own && p.status === 'Draft' && p.reviewNote; }).length;
      if (back) html = '<div class="al-ban back"><span>' + IC.undo + '</span><div><b>' + fa(back) + ' عکس با توضیحِ مدیریت برگشته است</b><small>پس از اصلاح دوباره ارسال کنید.</small></div><button type="button" class="al-btn" data-showback>نمایش</button></div>';
    }
    b.innerHTML = html;
  }
  function updatePP() {
    var b = document.querySelector('[data-pp][aria-pressed]'); if (b) { b.setAttribute('aria-pressed', SA.pp ? 'true' : 'false'); b.classList.toggle('on', SA.pp); }
    var root = qs('alRoot'); if (root) root.classList.toggle('is-pp', SA.pp);
  }

  /* ---------- نوارِ عملیاتِ گروهی ---------- */
  function updateBulk() {
    var host = qs('alBulk'); if (!host) return;
    var ids = selIds();
    var grid = qs('alGrid'); if (grid) grid.classList.toggle('selmode', SA.selMode || ids.length > 0);
    if (!ids.length && SA.selMode) {
      host.innerHTML = '<div class="al-bulkbar slim" role="toolbar" aria-label="حالتِ انتخاب"><div class="al-bhead"><b>روی عکس‌ها بزنید تا انتخاب شوند</b><button type="button" class="al-link" data-selall>انتخابِ همه‌یِ نمایش‌داده‌شده‌ها</button><button type="button" class="al-link" data-selnone>پایان</button></div></div>';
      return;
    }
    if (!ids.length && SA.selMode) {
      host.innerHTML = '<div class="al-bulkbar slim" role="toolbar" aria-label="حالتِ انتخاب"><div class="al-bhead"><b>روی عکس‌ها بزنید تا انتخاب شوند</b><button type="button" class="al-link" data-selall>انتخابِ همه‌یِ نمایش‌داده‌شده‌ها</button><button type="button" class="al-link" data-selnone>پایان</button></div></div>';
      return;
    }
    if (!ids.length) { host.innerHTML = ''; return; }
    var ps = ids.map(post), editable = ps.filter(function (p) { return p.canEdit; }), n = ps.length;
    var hasPend = isMgr() && ps.some(function (p) { return p.status === 'Pending'; });
    var btn = function (act, ico, label, cls) { return '<button type="button" class="al-bb ' + (cls || '') + '" data-bulk="' + act + '">' + ico + '<span>' + label + '</span></button>'; };
    var acts = '';
    if (hasPend) acts += btn('approve', IC.check, 'تأیید و انتشار', 'ok') + btn('reject', IC.undo, 'بازگشت با دلیل');
    acts += btn('publish', IC.send, isMgr() ? 'انتشار' : 'انتشار'); 
    if (!isMgr()) acts += btn('submit', IC.clock, 'ارسال برایِ تأیید');
    acts += btn('draft', IC.edit, 'پیش‌نویس') + btn('tags', IC.tag, 'برچسب') + btn('move', IC.move, 'انتقال') + btn('album', IC.folder, 'آلبوم');
    if (isMgr()) acts += btn('site', IC.star, 'نمایش در سایت');
    acts += btn('archive', IC.archive, 'بایگانی') + btn('delete', IC.trash, 'حذف', 'danger');
    host.innerHTML = '<div class="al-bulkbar" role="toolbar" aria-label="عملیاتِ گروهی"><div class="al-bhead"><b>' + fa(n) + ' عکس انتخاب شد</b>' +
      (editable.length < n ? '<small>' + fa(n - editable.length) + ' مورد را نمی‌توانید ویرایش کنید</small>' : '') +
      '<button type="button" class="al-link" data-selall>همه‌یِ نمایش‌داده‌شده‌ها</button><button type="button" class="al-link" data-selnone>لغو</button></div><div class="al-bacts">' + acts + '</div></div>';
  }

  /* ---------- ذخیره و بازگردانی ---------- */
  function setSave(st) {
    var el = qs('alSave'); if (!el) return; el.setAttribute('data-s', st);
    el.querySelector('b').textContent = st === 'saving' ? 'در حالِ ذخیره…' : st === 'saved' ? 'ذخیره شد' : st === 'error' ? 'خطا در ذخیره' : 'ذخیره‌یِ خودکار';
  }
  function announce(t) { var el = qs('alLive'); if (el) { el.textContent = ''; setTimeout(function () { el.textContent = t; }, 60); } }
  function pushUndo(label, fn) {
    SA.undo = { label: label, fn: fn }; var slot = qs('alUndoSlot'); if (!slot) return;
    slot.innerHTML = '<div class="al-undo" role="status"><span>' + esc(label) + '</span><button type="button" id="alUndoBtn">بازگردانی</button></div>';
    qs('alUndoBtn').addEventListener('click', function () { var u = SA.undo; hideUndo(); if (u) u.fn(); });
    clearTimeout(SA.undoTimer); SA.undoTimer = setTimeout(hideUndo, 9000);
  }
  function hideUndo() { SA.undo = null; clearTimeout(SA.undoTimer); var s = qs('alUndoSlot'); if (s) s.innerHTML = ''; }
  function sameArr(a, b) { return a.length === b.length && a.every(function (x, i) { return x === b[i]; }); }
  function prevFor(p, patch) {
    var o = {};
    if (patch.status !== undefined) o.status = p.status;
    if (patch.caption !== undefined) o.caption = p.caption || '';
    if (patch.tags !== undefined) o.tags = (p.tags || []).slice();
    if (patch.scope !== undefined) { o.scope = p.scope; o.scopeId = p.scopeId || ''; }
    if (patch.albumId !== undefined) { o.albumId = p.albumId || ''; o.albumTitle = p.albumTitle || ''; }
    if (patch.publicVisible !== undefined) o.publicVisible = !!p.publicVisible;
    return o;
  }
  function isNoop(p, patch) {
    return (patch.status === undefined || patch.status === p.status) && (patch.caption === undefined || patch.caption === (p.caption || '')) &&
      (patch.tags === undefined || sameArr(patch.tags, p.tags || [])) && (patch.scope === undefined || (patch.scope === p.scope && (patch.scopeId || '') === (p.scopeId || ''))) &&
      (patch.albumId === undefined || (patch.albumId === (p.albumId || '') && (patch.albumTitle === undefined || patch.albumTitle === (p.albumTitle || '')))) &&
      (patch.publicVisible === undefined || !!patch.publicVisible === !!p.publicVisible);
  }
  function applyLocal(p, patch) {
    if (patch.status !== undefined) { p.status = patch.status; if (patch.status === 'Pending') p.reviewNote = ''; if (patch.status === 'Draft' && patch.reviewNote !== undefined) p.reviewNote = patch.reviewNote; if (patch.status === 'Published') p.reviewNote = ''; }
    if (patch.caption !== undefined) p.caption = patch.caption;
    if (patch.tags !== undefined) p.tags = patch.tags.slice();
    if (patch.scope !== undefined) { p.scope = patch.scope; p.scopeId = patch.scope === 'General' ? '' : (patch.scope === 'Class' && !isMgr() ? (SA.me.classId || patch.scopeId) : (patch.scopeId || '')); p.scopeLabel = scopeLabelFor(p.scope, p.scopeId); }
    if (patch.albumId !== undefined) { p.albumId = patch.albumId; p.albumTitle = patch.albumId ? (patch.albumTitle !== undefined ? patch.albumTitle : p.albumTitle) : ''; }
    else if (patch.albumTitle !== undefined && p.albumId) p.albumTitle = patch.albumTitle;
    if (patch.publicVisible !== undefined) p.publicVisible = !!patch.publicVisible;
  }
  /* changes: [{ id, patch }] — اعمالِ خوش‌بینانه + ذخیره‌یِ پیاپی + بازگردانی */
  function applyChanges(changes, label, opts) {
    opts = opts || {}; var items = [];
    changes.forEach(function (c) {
      var p = post(c.id); if (!p || !p.canEdit || isNoop(p, c.patch)) return;
      items.push({ id: c.id, patch: c.patch, prev: prevFor(p, c.patch) }); applyLocal(p, c.patch);
    });
    if (!items.length) { if (!opts.silent) toast('تغییری برایِ اعمال نبود یا اجازه‌یِ ویرایش ندارید.', 'error'); return 0; }
    var ids = items.map(function (i) { return i.id; });
    if (opts.quiet) { if (SA.tab === 'gallery') refreshCards(ids); } else { refreshCards(ids); updateChrome(); }
    if (SA.tab === 'overview') { var b = qs('alBody'); if (b) b.innerHTML = overviewHtml(); }
    announce(label || (fa(items.length) + ' عکس به‌روز شد'));
    if (!opts.noUndo) pushUndo(label || (fa(items.length) + ' عکس به‌روز شد'), function () {
      applyChanges(items.map(function (i) { return { id: i.id, patch: i.prev }; }), 'تغییر بازگردانده شد', { noUndo: true });
      if (SA.viewer) SA.viewer.refresh();
    });
    persist(items); return items.length;
  }
  function persist(items) {
    SA.pending += 1; setSave('saving'); clearTimeout(SA.saveT);
    SA.chain = SA.chain.then(function () {
      return api('album', 'updateAlbumPosts', { changes: items.map(function (i) { return { postId: i.id, patch: i.patch }; }) });
    }).then(function (res) {
      SA.pending = Math.max(0, SA.pending - 1);
      var bad = {}; ((res && res.failed) || []).forEach(function (f) { bad[f.postId] = f.reason; });
      var rev = items.filter(function (i) { return bad[i.id] !== undefined; });
      rev.forEach(function (i) { var p = post(i.id); if (p) applyLocal(p, i.prev); });
      ((res && res.posts) || []).forEach(function (np) { var p = post(np.id); if (p) { Object.keys(np).forEach(function (k) { if (k !== 'engagement' && k !== 'own' && k !== 'canEdit') p[k] = np[k]; }); } });
      if (!res || (!res.success && !rev.length)) throw new Error((res && res.message) || 'ذخیره انجام نشد');
      if (rev.length) { refreshCards(rev.map(function (i) { return i.id; })); updateChrome(); toast(fa(rev.length) + ' مورد ذخیره نشد: ' + bad[rev[0].id], 'error'); }
      if (!SA.pending) { setSave(rev.length ? 'error' : 'saved'); SA.saveT = setTimeout(function () { setSave('idle'); }, 2000); }
      if (SA.viewer) SA.viewer.refresh();
    }).catch(function (err) {
      SA.pending = Math.max(0, SA.pending - 1);
      items.forEach(function (i) { var p = post(i.id); if (p) applyLocal(p, i.prev); });
      refreshCards(items.map(function (i) { return i.id; })); updateChrome(); if (!SA.pending) setSave('error');
      toast((err && err.message) || 'خطا در ارتباط با سرور — تغییر برگردانده شد.', 'error');
      if (SA.viewer) SA.viewer.refresh();
    });
  }

  /* ---------- عملیاتِ گروهی ---------- */
  function targets(ids) { return (ids || selIds()).map(post).filter(function (p) { return p && p.canEdit; }); }
  function bulkStatus(next, label, extra, ids) {
    var ps = targets(ids); if (!ps.length) return toast('اجازه‌یِ ویرایشِ موردهایِ انتخابی را ندارید.', 'error');
    return applyChanges(ps.map(function (p) { var patch = { status: next }; if (extra) Object.keys(extra).forEach(function (k) { patch[k] = extra[k]; }); return { id: p.id, patch: patch }; }), label + ' — ' + fa(ps.length) + ' عکس');
  }
  function openTagSheet(ids) {
    var ps = targets(ids); if (!ps.length) return;
    var used = tagCounts().map(function (t) { return t.t; }), pool = DEF_TAGS.concat(used.filter(function (t) { return DEF_TAGS.indexOf(t) < 0; })).slice(0, 24), chosen = {};
    openSheet({
      title: 'برچسب‌زنی به ' + fa(ps.length) + ' عکس',
      body: '<p class="al-hint">برچسب‌ها به عکس‌هایِ انتخابی <b>افزوده</b> می‌شوند (چیزی پاک نمی‌شود).</p><div class="al-tgs big" id="alTagPool">' + pool.map(function (t) { return '<button type="button" class="al-tg" data-tpick="' + esc(t) + '" aria-pressed="false">#' + esc(t) + '</button>'; }).join('') + '</div>' +
        '<div class="al-addrow"><input type="text" id="alTagNew" maxlength="24" placeholder="برچسبِ تازه…" aria-label="برچسبِ تازه"><button type="button" class="al-btn" id="alTagAdd">افزودن</button></div>',
      footer: '<button type="button" class="al-btn" data-sx>انصراف</button><button type="button" class="al-btn primary" id="alTagOk" disabled>' + IC.check + '<span>اعمال</span></button>',
      onMount: function (el, close) {
        function sync() { el.querySelector('#alTagOk').disabled = !Object.keys(chosen).length; }
        el.addEventListener('click', function (e) {
          var b = e.target.closest && e.target.closest('[data-tpick]');
          if (b) { var t = b.getAttribute('data-tpick'); if (chosen[t]) delete chosen[t]; else chosen[t] = 1; b.setAttribute('aria-pressed', chosen[t] ? 'true' : 'false'); b.classList.toggle('on', !!chosen[t]); sync(); }
        });
        function addNew() {
          var inp = el.querySelector('#alTagNew'), v = inp.value.replace(/[,#]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24); if (!v) return;
          if (!el.querySelector('[data-tpick="' + v.replace(/"/g, '') + '"]')) { var bt = document.createElement('button'); bt.type = 'button'; bt.className = 'al-tg on'; bt.setAttribute('data-tpick', v); bt.setAttribute('aria-pressed', 'true'); bt.textContent = '#' + v; el.querySelector('#alTagPool').appendChild(bt); }
          chosen[v] = 1; inp.value = ''; sync();
        }
        el.querySelector('#alTagAdd').addEventListener('click', addNew);
        el.querySelector('#alTagNew').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addNew(); } });
        el.querySelector('#alTagOk').addEventListener('click', function () {
          var add = Object.keys(chosen); close();
          applyChanges(ps.map(function (p) { var t = (p.tags || []).slice(); add.forEach(function (x) { if (t.indexOf(x) < 0) t.push(x); }); return { id: p.id, patch: { tags: t.slice(0, 8) } }; }), 'برچسب به ' + fa(ps.length) + ' عکس افزوده شد');
        });
      }
    });
  }
  function destinationFieldsHtml(prefix) {
    var mgr = isMgr();
    return '<div class="al-seg" role="radiogroup" aria-label="مقصد">' +
      '<button type="button" role="radio" class="al-sg" data-' + prefix + 'scope="General" aria-checked="false">' + IC.globe + '<span>عمومی</span></button>' +
      '<button type="button" role="radio" class="al-sg" data-' + prefix + 'scope="Class" aria-checked="false">' + IC.school + '<span>' + (mgr ? 'یک کلاس' : 'کلاسِ من') + '</span></button>' +
      '<button type="button" role="radio" class="al-sg" data-' + prefix + 'scope="Student" aria-checked="false">' + IC.lock + '<span>ویژه‌یِ دانش‌آموز</span></button></div>' +
      '<div class="al-field" id="' + prefix + 'TargetWrap" hidden><label for="' + prefix + 'Target" id="' + prefix + 'TargetLbl"></label><select id="' + prefix + 'Target"></select></div>';
  }
  function wireDestination(el, prefix, init, onChange) {
    var cur = { scope: init.scope || 'General', scopeId: init.scopeId || '' };
    function targetOptions(scope) {
      if (scope === 'Class') return isMgr() ? SA.classes.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('') : '<option value="' + esc(SA.me.classId) + '">' + esc(SA.me.className || 'کلاسِ من') + '</option>';
      return SA.students.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.fullName) + (isMgr() ? ' — ' + esc(s.className) : '') + '</option>'; }).join('');
    }
    function paint() {
      Array.prototype.forEach.call(el.querySelectorAll('[data-' + prefix + 'scope]'), function (b) { var on = b.getAttribute('data-' + prefix + 'scope') === cur.scope; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
      var wrap = el.querySelector('#' + prefix + 'TargetWrap'), sel = el.querySelector('#' + prefix + 'Target');
      if (cur.scope === 'General') { wrap.hidden = true; cur.scopeId = ''; }
      else {
        wrap.hidden = false; el.querySelector('#' + prefix + 'TargetLbl').textContent = cur.scope === 'Class' ? 'کلاسِ مقصد' : 'دانش‌آموز';
        sel.innerHTML = targetOptions(cur.scope) || '<option value="">موردی نیست</option>';
        if (cur.scopeId && sel.querySelector('option[value="' + cur.scopeId.replace(/"/g, '') + '"]')) sel.value = cur.scopeId; else cur.scopeId = sel.value;
        if (cur.scope === 'Class' && !isMgr()) sel.disabled = true;
      }
      if (onChange) onChange(cur);
    }
    el.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-' + prefix + 'scope]'); if (b) { cur.scope = b.getAttribute('data-' + prefix + 'scope'); cur.scopeId = ''; paint(); } });
    el.querySelector('#' + prefix + 'Target').addEventListener('change', function (e) { cur.scopeId = e.target.value; if (onChange) onChange(cur); });
    paint(); return cur;
  }
  function openMoveSheet(ids) {
    var ps = targets(ids); if (!ps.length) return;
    openSheet({
      title: 'انتقالِ ' + fa(ps.length) + ' عکس', body: '<p class="al-hint">مقصد، تعیین‌کننده‌یِ این است که چه کسانی عکس را می‌بینند.</p>' + destinationFieldsHtml('mv'),
      footer: '<button type="button" class="al-btn" data-sx>انصراف</button><button type="button" class="al-btn primary" id="mvOk">' + IC.check + '<span>انتقال</span></button>',
      onMount: function (el, close) {
        var cur = wireDestination(el, 'mv', { scope: 'General' });
        el.querySelector('#mvOk').addEventListener('click', function () {
          if (cur.scope !== 'General' && !cur.scopeId) return toast('مقصد را انتخاب کنید.', 'error');
          var sc = cur.scope, sid = cur.scopeId; close();
          applyChanges(ps.map(function (p) { return { id: p.id, patch: { scope: sc, scopeId: sid } }; }), 'انتقال به «' + scopeLabelFor(sc, sid) + '» — ' + fa(ps.length) + ' عکس');
        });
      }
    });
  }
  function openAlbumSheet(ids) {
    var ps = targets(ids); if (!ps.length) return; var list = albumsList();
    openSheet({
      title: 'آلبوم‌بندیِ ' + fa(ps.length) + ' عکس',
      body: '<div class="al-albums">' + list.map(function (a) { return '<button type="button" class="al-ai" data-apick="' + esc(a.id) + '"><img src="' + esc(a.cover) + '" alt="" loading="lazy"><span><b>' + esc(a.title) + '</b><small>' + fa(a.count) + ' عکس</small></span></button>'; }).join('') +
        '<button type="button" class="al-ai none" data-apick="">' + IC.x + '<span><b>بیرون آوردن از آلبوم</b></span></button></div>' +
        '<div class="al-field"><label for="alNewAlbum">یا آلبومِ تازه بسازید</label><div class="al-addrow"><input type="text" id="alNewAlbum" maxlength="60" placeholder="مثلاً «جشنِ یلدا»"><button type="button" class="al-btn primary" id="alNewAlbumOk">' + IC.plus + '<span>ساخت و افزودن</span></button></div></div>',
      onMount: function (el, close) {
        function go(id, title, label) { close(); applyChanges(ps.map(function (p) { return { id: p.id, patch: { albumId: id, albumTitle: title } }; }), label + ' — ' + fa(ps.length) + ' عکس'); }
        el.addEventListener('click', function (e) {
          var b = e.target.closest && e.target.closest('[data-apick]'); if (!b) return;
          var id = b.getAttribute('data-apick'); var a = list.filter(function (x) { return x.id === id; })[0];
          go(id, a ? a.title : '', id ? 'افزودن به آلبومِ «' + (a ? a.title : '') + '»' : 'خروج از آلبوم');
        });
        function mk() { var t = el.querySelector('#alNewAlbum').value.trim(); if (!t) return toast('نامِ آلبوم را بنویسید.', 'error'); go(uid('AB-'), t, 'آلبومِ «' + t + '» ساخته شد'); }
        el.querySelector('#alNewAlbumOk').addEventListener('click', mk);
        el.querySelector('#alNewAlbum').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); mk(); } });
      }
    });
  }
  function openRejectSheet(ids) {
    var ps = targets(ids).filter(function (p) { return p.status === 'Pending'; }); if (!ps.length) return toast('موردِ در انتظارِ تأیید انتخاب نشده.', 'error');
    openSheet({
      title: 'بازگشت به معلم — ' + fa(ps.length) + ' عکس', body: '<p class="al-hint">عکس‌ها به «پیش‌نویس» برمی‌گردند و معلم دلیلِ شما را می‌بیند.</p><div class="al-tgs big">' + REJECT_REASONS.map(function (r) { return '<button type="button" class="al-tg" data-rr="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') + '</div>' +
        '<div class="al-field"><label for="alRejNote">توضیحِ شما (اختیاری)</label><textarea id="alRejNote" rows="3" maxlength="300" data-autofocus></textarea></div>',
      footer: '<button type="button" class="al-btn" data-sx>انصراف</button><button type="button" class="al-btn danger" id="alRejOk">' + IC.undo + '<span>بازگشت به معلم</span></button>',
      onMount: function (el, close) {
        var ta = el.querySelector('#alRejNote');
        el.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-rr]'); if (b) { ta.value = b.getAttribute('data-rr') + (ta.value && ta.value !== b.getAttribute('data-rr') ? '؛ ' + ta.value : ''); ta.focus(); } });
        el.querySelector('#alRejOk').addEventListener('click', function () {
          var note = ta.value.trim().slice(0, 300); close();
          applyChanges(ps.map(function (p) { return { id: p.id, patch: { status: 'Draft', reviewNote: note } }; }), fa(ps.length) + ' عکس به معلم برگشت');
        });
      }
    });
  }
  function deleteFlow(ids) {
    var ps = targets(ids); if (!ps.length) return toast('اجازه‌یِ حذفِ این موردها را ندارید.', 'error');
    confirmBox({ html: true, title: 'حذفِ دائمیِ ' + fa(ps.length) + ' عکس', text: 'این کار برگشت‌پذیر نیست و فایلِ عکس‌ها هم پاک می‌شود، همراه با واکنش‌ها و کامنت‌ها.<br><b>اگر فقط می‌خواهید از دیدِ اولیا خارج شود، «بایگانی» را بزنید.</b>', ok: 'حذفِ دائمی', danger: true }).then(function (yes) {
      if (!yes) return;
      api('album', 'deleteAlbumPosts', { postIds: ps.map(function (p) { return p.id; }) }).then(function (res) {
        if (!res || !res.success) return toast((res && res.message) || 'حذف انجام نشد', 'error');
        var gone = {}; (res.deleted || []).forEach(function (i) { gone[i] = 1; });
        SA.posts = SA.posts.filter(function (p) { return !gone[p.id]; }); reindex(); Object.keys(gone).forEach(function (i) { delete SA.sel[i]; });
        if (SA.viewer) SA.viewer.close();
        renderStaffBody(); toast(res.message, 'success');
        if (res.failed && res.failed.length) toast(fa(res.failed.length) + ' مورد حذف نشد.', 'error');
      }).catch(function (e) { toast((e && e.message) || 'خطا در ارتباط با سرور', 'error'); });
    });
  }
  function runBulk(act, ids) {
    ids = ids || selIds();
    switch (act) {
      case 'approve': return bulkStatus('Published', 'تأیید و انتشار', null, ids);
      case 'reject': return openRejectSheet(ids);
      case 'publish': return bulkStatus('Published', 'انتشار', null, ids);
      case 'submit': return bulkStatus('Pending', 'ارسال برایِ تأیید', null, ids);
      case 'draft': return bulkStatus('Draft', 'برگشت به پیش‌نویس', null, ids);
      case 'archive': return bulkStatus('Archived', 'بایگانی', null, ids);
      case 'tags': return openTagSheet(ids);
      case 'move': return openMoveSheet(ids);
      case 'album': return openAlbumSheet(ids);
      case 'site': {
        var ps = targets(ids), on = ps.some(function (p) { return !p.publicVisible; });
        return applyChanges(ps.map(function (p) { return { id: p.id, patch: { publicVisible: on } }; }), (on ? 'نمایش در سایتِ عمومی' : 'حذف از سایتِ عمومی') + ' — ' + fa(ps.length) + ' عکس');
      }
      case 'delete': return deleteFlow(ids);
      default: return null;
    }
  }
  function approvePending(ids, label) {
    var ps = ids.map(post).filter(function (p) { return p && p.status === 'Pending' && p.canEdit; });
    if (!ps.length) return;
    applyChanges(ps.map(function (p) { return { id: p.id, patch: { status: 'Published' } }; }), label || (fa(ps.length) + ' عکس تأیید و منتشر شد'));
  }

  /* ---------- آپلودِ چندتایی (ورقِ آپلود) ---------- */
  var UP_KEY = 'hana_alb_up', TPL_KEY = 'hana_alb_tpl';
  var UP = { files: [], busy: false };
  function upDefaults() {
    var d = lsJson(UP_KEY, {}) || {};
    var status = d.status || 'Published'; if (SA.role === 'Teacher' ? ['Published', 'Draft', 'Pending'].indexOf(status) < 0 : ['Published', 'Draft'].indexOf(status) < 0) status = 'Published';
    return { scope: d.scope || (SA.role === 'Teacher' ? 'Class' : 'General'), scopeId: d.scopeId || '', status: status, tags: Array.isArray(d.tags) ? d.tags.slice(0, 8) : [], caption: '' };
  }
  function openUpload(initFiles, o) {
    o = o || {}; if (UP.busy) return;
    var cfg = upDefaults(), album = { on: false, id: '', title: '' }; UP.files = [];
    var existing = albumsList(), tpls = lsJson(TPL_KEY, []) || [];
    var statusOpts = SA.role === 'Teacher' ? [['Published', 'انتشارِ فوری', IC.send], ['Pending', 'ارسال برایِ تأیید', IC.clock], ['Draft', 'ذخیره به‌عنوانِ پیش‌نویس', IC.edit]] : [['Published', 'انتشارِ فوری', IC.send], ['Draft', 'ذخیره به‌عنوانِ پیش‌نویس', IC.edit]];
    var tagPool = DEF_TAGS.concat(tagCounts().map(function (t) { return t.t; }).filter(function (t) { return DEF_TAGS.indexOf(t) < 0; })).slice(0, 20);
    var sheet = openSheet({
      title: 'افزودنِ عکس به آلبوم', wide: true,
      body: '<div class="al-up"><div class="al-up-l"><label class="al-dz" id="upDz" tabindex="0"><input type="file" id="upFile" accept="image/*" multiple hidden>' + IC.upload + '<b>عکس‌ها را اینجا بکشید یا برای انتخاب بزنید</b><span>تا ۲۰ عکس در هر بار؛ هر عکس حداکثر ۸ مگابایت</span></label>' +
          '<div class="al-thumbs" id="upThumbs"></div></div>' +
        '<div class="al-up-r">' +
          '<div class="al-grp"><div class="al-gt">قالب‌هایِ ذخیره‌شده</div><div class="al-tpls" id="upTpls"></div></div>' +
          '<div class="al-grp"><div class="al-gt">مقصد (چه کسانی می‌بینند)</div>' + destinationFieldsHtml('up') + '</div>' +
          '<div class="al-grp"><div class="al-gt">وضعیت</div><div class="al-seg col" role="radiogroup" aria-label="وضعیت">' + statusOpts.map(function (s) { return '<button type="button" role="radio" class="al-sg" data-upst="' + s[0] + '" aria-checked="false">' + s[2] + '<span>' + s[1] + '</span></button>'; }).join('') + '</div></div>' +
          '<div class="al-grp"><div class="al-gt">برچسب‌ها</div><div class="al-tgs" id="upTags">' + tagPool.map(function (t) { return '<button type="button" class="al-tg" data-uptag="' + esc(t) + '" aria-pressed="false">#' + esc(t) + '</button>'; }).join('') + '</div>' +
            '<div class="al-addrow"><input type="text" id="upTagNew" maxlength="24" placeholder="برچسبِ تازه…" aria-label="برچسبِ تازه"><button type="button" class="al-btn" id="upTagAdd">افزودن</button></div></div>' +
          '<div class="al-grp"><label class="al-sw"><input type="checkbox" id="upAlbumOn"><i></i><span>گروه‌بندی در یک آلبوم (مثلِ استوری)</span></label>' +
            '<div class="al-albumbox" id="upAlbumBox" hidden><input type="text" id="upAlbumTitle" maxlength="60" list="upAlbumList" placeholder="نامِ آلبوم؛ مثلاً «نقاشیِ آب‌رنگ»"><datalist id="upAlbumList">' + existing.map(function (a) { return '<option value="' + esc(a.title) + '"></option>'; }).join('') + '</datalist></div></div>' +
          '<div class="al-grp"><label class="al-gt" for="upCap">توضیحِ مشترک (اختیاری)</label><textarea id="upCap" rows="2" maxlength="500" placeholder="برایِ همه‌یِ عکس‌ها؛ هر عکس را هم می‌توانید جدا توضیح دهید"></textarea></div>' +
          '<div class="al-grp"><div class="al-addrow"><input type="text" id="upTplName" maxlength="30" placeholder="نامِ قالب…" aria-label="نامِ قالب"><button type="button" class="al-btn" id="upTplSave">ذخیره به‌عنوانِ قالب</button></div></div>' +
        '</div></div>',
      footer: '<div class="al-upprog" id="upProg" hidden><i><b id="upBar"></b></i><span id="upProgTx"></span></div><button type="button" class="al-btn" data-sx>بستن</button><button type="button" class="al-btn primary lg" id="upGo" disabled>' + IC.upload + '<span>آپلود</span></button>',
      onClose: function () { UP.files.forEach(function (f) { if (f.url) URL.revokeObjectURL(f.url); }); UP.files = []; }
    });
    var el = sheet.el;
    var dest = wireDestination(el, 'up', { scope: cfg.scope, scopeId: cfg.scopeId }, function (c) { cfg.scope = c.scope; cfg.scopeId = c.scopeId; saveCfg(); });
    function saveCfg() { lsSet(UP_KEY, JSON.stringify({ scope: cfg.scope, scopeId: cfg.scopeId, status: cfg.status, tags: cfg.tags })); }
    function paintStatus() { Array.prototype.forEach.call(el.querySelectorAll('[data-upst]'), function (b) { var on = b.getAttribute('data-upst') === cfg.status; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); updateGo(); }
    function paintTags() { Array.prototype.forEach.call(el.querySelectorAll('[data-uptag]'), function (b) { var on = cfg.tags.indexOf(b.getAttribute('data-uptag')) > -1; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
    function paintTpls() {
      var box = el.querySelector('#upTpls');
      box.innerHTML = tpls.length ? tpls.map(function (t, i) { return '<span class="al-tpl"><button type="button" data-tpl="' + i + '">' + IC.spark + esc(t.name) + '</button><button type="button" class="x" data-tpldel="' + i + '" aria-label="حذفِ قالب">' + IC.x + '</button></span>'; }).join('') : '<span class="al-stip">تنظیماتِ پرتکرارتان را به‌عنوانِ قالب ذخیره کنید.</span>';
    }
    function updateGo() {
      var go = el.querySelector('#upGo'), n = UP.files.filter(function (f) { return f.state !== 'done'; }).length;
      go.disabled = !n || UP.busy; go.querySelector('span').textContent = n ? 'آپلودِ ' + fa(n) + ' عکس' : 'آپلود';
    }
    function thumbs() {
      el.querySelector('#upThumbs').innerHTML = UP.files.map(function (f, i) {
        return '<div class="al-th2 ' + f.state + '" data-ti="' + i + '"><img src="' + f.url + '" alt=""><button type="button" class="x" data-trm="' + i + '" aria-label="حذف از فهرست"' + (UP.busy ? ' disabled' : '') + '>' + IC.x + '</button>' +
          '<span class="ss">' + (f.state === 'done' ? IC.check : f.state === 'error' ? '!' : f.state === 'up' ? '<i class="sp"></i>' : '') + '</span>' +
          '<input type="text" data-tcap="' + i + '" value="' + esc(f.caption) + '" maxlength="500" placeholder="توضیح…" aria-label="توضیحِ عکس ' + fa(i + 1) + '"' + (f.state === 'done' ? ' disabled' : '') + '></div>';
      }).join('');
      var auto = el.querySelector('#upAlbumOn'); if (UP.files.length >= 3 && !album.userSet) { auto.checked = true; album.on = true; el.querySelector('#upAlbumBox').hidden = false; }
      updateGo();
    }
    function addFiles(list) {
      var arr = Array.prototype.slice.call(list || []).filter(function (f) { return /^image\//.test(f.type); }), skipped = 0;
      arr.forEach(function (f) {
        if (UP.files.length >= 20) { skipped += 1; return; }
        if (f.size > 8 * 1024 * 1024) { toast('«' + f.name + '» بیش از ۸ مگابایت است.', 'error'); return; }
        UP.files.push({ file: f, url: URL.createObjectURL(f), caption: '', state: 'queued' });
      });
      if (skipped) toast('حداکثر ۲۰ عکس در هر بار.', 'error'); thumbs();
    }
    cfg.status = cfg.status || 'Published'; paintStatus(); paintTags(); paintTpls();
    el.addEventListener('click', function (e) {
      var q = function (s) { return e.target.closest ? e.target.closest(s) : null; }, b;
      if ((b = q('[data-upst]'))) { cfg.status = b.getAttribute('data-upst'); saveCfg(); paintStatus(); return; }
      if ((b = q('[data-uptag]'))) { var t = b.getAttribute('data-uptag'), i = cfg.tags.indexOf(t); if (i > -1) cfg.tags.splice(i, 1); else if (cfg.tags.length < 8) cfg.tags.push(t); paintTags(); saveCfg(); return; }
      if ((b = q('[data-trm]'))) { var k = +b.getAttribute('data-trm'); if (UP.files[k]) { URL.revokeObjectURL(UP.files[k].url); UP.files.splice(k, 1); thumbs(); } return; }
      if ((b = q('[data-tpl]'))) { var tp = tpls[+b.getAttribute('data-tpl')]; if (tp) { var keep = UP.files.map(function (f) { return f.file; }); cfg.status = tp.status; cfg.tags = (tp.tags || []).slice(); cfg.scope = tp.scope; cfg.scopeId = tp.scopeId || ''; saveCfg(); sheet.close(); setTimeout(function () { openUpload(keep, {}); toast('قالبِ «' + tp.name + '» اعمال شد.', 'success'); }, 230); } return; }
      if ((b = q('[data-tpldel]'))) { tpls.splice(+b.getAttribute('data-tpldel'), 1); lsSet(TPL_KEY, JSON.stringify(tpls)); paintTpls(); return; }
    });
    var fi = el.querySelector('#upFile'), dz = el.querySelector('#upDz');
    dz.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); } });
    fi.addEventListener('change', function () { addFiles(fi.files); fi.value = ''; });
    ['dragenter', 'dragover'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('over'); if (ev === 'drop') addFiles(e.dataTransfer.files); }); });
    el.querySelector('#upThumbs').addEventListener('input', function (e) { var inp = e.target.closest && e.target.closest('[data-tcap]'); if (inp) UP.files[+inp.getAttribute('data-tcap')].caption = inp.value; });
    function addTag() {
      var inp = el.querySelector('#upTagNew'), v = inp.value.replace(/[,#]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24); if (!v) return;
      if (!el.querySelector('[data-uptag="' + v.replace(/"/g, '') + '"]')) { var bt = document.createElement('button'); bt.type = 'button'; bt.className = 'al-tg'; bt.setAttribute('data-uptag', v); bt.textContent = '#' + v; el.querySelector('#upTags').appendChild(bt); }
      if (cfg.tags.indexOf(v) < 0 && cfg.tags.length < 8) cfg.tags.push(v); inp.value = ''; paintTags(); saveCfg();
    }
    el.querySelector('#upTagAdd').addEventListener('click', addTag); el.querySelector('#upTagNew').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addTag(); } });
    el.querySelector('#upAlbumOn').addEventListener('change', function (e) { album.on = e.target.checked; album.userSet = true; el.querySelector('#upAlbumBox').hidden = !album.on; if (album.on) el.querySelector('#upAlbumTitle').focus(); });
    el.querySelector('#upTplSave').addEventListener('click', function () {
      var nm = el.querySelector('#upTplName').value.trim(); if (!nm) return toast('برایِ قالب یک نام بنویسید.', 'error');
      tpls = tpls.filter(function (t) { return t.name !== nm; }); tpls.unshift({ name: nm, scope: cfg.scope, scopeId: cfg.scopeId, status: cfg.status, tags: cfg.tags.slice() }); tpls = tpls.slice(0, 8);
      lsSet(TPL_KEY, JSON.stringify(tpls)); el.querySelector('#upTplName').value = ''; paintTpls(); toast('قالب ذخیره شد.', 'success');
    });
    el.querySelector('#upGo').addEventListener('click', function () { start(); });
    function start() {
      if (UP.busy) return;
      if (cfg.scope !== 'General' && !cfg.scopeId) return toast('مقصد را انتخاب کنید.', 'error');
      var queue = UP.files.filter(function (f) { return f.state !== 'done'; }); if (!queue.length) return;
      var title = album.on ? el.querySelector('#upAlbumTitle').value.trim() : '', albumId = '';
      if (album.on) {
        if (!title) title = 'آلبومِ ' + dayLabel(Date.now());
        var ex = existing.filter(function (a) { return a.title === title; })[0]; albumId = ex ? ex.id : uid('AB-');
      }
      var common = el.querySelector('#upCap').value.trim(), total = queue.length, done = 0, failed = 0, idx = 0;
      UP.busy = true; el.querySelector('#upProg').hidden = false; el.querySelector('#upGo').disabled = true; thumbs();
      function tick() { el.querySelector('#upBar').style.width = Math.round((done + failed) / total * 100) + '%'; el.querySelector('#upProgTx').textContent = fa(done) + ' از ' + fa(total) + (failed ? ' · ' + fa(failed) + ' ناموفق' : ''); }
      tick();
      function one(f) {
        f.state = 'up'; thumbs();
        return downscale(f.file, 2000).then(function (out) {
          var form = { scope: cfg.scope, scopeId: cfg.scopeId, caption: (f.caption || common), status: cfg.status, tags: cfg.tags, albumId: albumId, albumTitle: title };
          return api('album', 'publishClassAlbumPhoto', { base64Data: out.dataUrl, mimeType: out.mime, form: form });
        }).then(function (res) {
          if (!res || !res.success) { f.state = 'error'; failed += 1; f.err = (res && res.message) || 'خطا'; return; }
          f.state = 'done'; done += 1;
          if (res.post) { var np = res.post; np.engagement = { likeCount: 0, likedByMe: false, myReaction: '', reactions: {}, commentCount: 0 }; np.own = true; np.canEdit = true; np.fresh = true; SA.posts.unshift(np); SA.byId[np.id] = np; }
        }).catch(function (err) { f.state = 'error'; failed += 1; f.err = (err && err.message) || 'خطا'; }).then(function () { tick(); thumbs(); });
      }
      function worker() { if (idx >= queue.length) return Promise.resolve(); var f = queue[idx++]; return one(f).then(worker); }
      Promise.all([worker(), worker()]).then(function () {
        UP.busy = false; saveCfg();
        if (done) { reindex(); SA.shown = Math.max(SA.shown, 60); renderStaffBody(); var verb = cfg.status === 'Published' ? 'منتشر شد' : cfg.status === 'Draft' ? 'به‌عنوانِ پیش‌نویس ذخیره شد' : 'برایِ تأیید ارسال شد'; toast(fa(done) + ' عکس ' + verb + '.', 'success'); announce(fa(done) + ' عکس اضافه شد'); }
        if (!failed) { setTimeout(function () { sheet.close(); }, 500); } else { toast(fa(failed) + ' عکس آپلود نشد؛ دوباره «آپلود» را بزنید تا فقط همان‌ها تکرار شود.', 'error'); el.querySelector('#upGo').disabled = false; UP.files.forEach(function (f) { if (f.state === 'error') f.state = 'queued'; }); thumbs(); }
      });
    }
    if (o.newAlbum) { el.querySelector('#upAlbumOn').checked = true; album.on = true; album.userSet = true; el.querySelector('#upAlbumBox').hidden = false; }
    if (initFiles && initFiles.length) addFiles(initFiles); else thumbs();
  }

  /* ---------- نمایِ کلی و آمار (مدیر/مؤسس) ---------- */
  function overviewHtml() {
    var P = SA.posts, now = Date.now(), c = { Published: 0, Draft: 0, Pending: 0, Archived: 0 }, site = 0, rx = 0, cm = 0, sc = { General: 0, Class: 0, Student: 0 };
    P.forEach(function (p) {
      c[p.status] += 1; if (p.publicVisible && p.status === 'Published') site += 1; sc[p.scope] += 1;
      var e = p.engagement || {}; Object.keys(e.reactions || {}).forEach(function (k) { rx += e.reactions[k]; }); cm += e.commentCount || 0;
    });
    var kpi = function (n, l, cls, attr) { return '<button type="button" class="al-kpi ' + (cls || '') + '" ' + (attr || '') + '><b>' + fa(n) + '</b><span>' + l + '</span></button>'; };
    // روندِ ۸ هفته‌یِ اخیر
    var weeks = []; for (var i = 7; i >= 0; i--) weeks.push({ i: i, n: 0 });
    P.forEach(function (p) { var w = Math.floor((now - p.createdAtRaw) / (7 * 86400000)); if (w >= 0 && w < 8) weeks[7 - w].n += 1; });
    var wmax = Math.max.apply(null, weeks.map(function (w) { return w.n; }).concat([1]));
    var bars = weeks.map(function (w) { return '<div class="al-bar"><i style="height:' + Math.max(4, Math.round(w.n / wmax * 100)) + '%" title="' + fa(w.n) + ' عکس"></i><b>' + fa(w.n) + '</b><span>' + (w.i === 0 ? 'این هفته' : fa(w.i) + ' هفته پیش') + '</span></div>'; }).join('');
    // هر کلاس
    var clsOfStudent = {}; SA.students.forEach(function (s) { clsOfStudent[s.id] = s.classId; });
    var perClass = SA.classes.map(function (cl) { return { id: cl.id, name: cl.name, n: 0, last: 0 }; }), pc = {}; perClass.forEach(function (x) { pc[x.id] = x; });
    P.forEach(function (p) { var cid = p.scope === 'Class' ? p.scopeId : p.scope === 'Student' ? clsOfStudent[p.scopeId] : ''; if (cid && pc[cid]) { pc[cid].n += 1; if (p.createdAtRaw > pc[cid].last) pc[cid].last = p.createdAtRaw; } });
    var cmax = Math.max.apply(null, perClass.map(function (x) { return x.n; }).concat([1]));
    var classRows = perClass.sort(function (a, b) { return b.n - a.n; }).map(function (x) {
      var quiet = !x.last || now - x.last > 14 * 86400000;
      return '<button type="button" class="al-hb" data-fclass="' + esc(x.id) + '" data-gal><span class="nm">' + esc(x.name) + '</span><i><b style="width:' + Math.round(x.n / cmax * 100) + '%"></b></i><em>' + fa(x.n) + '</em>' + (quiet ? '<small class="q" title="تا ۱۴ روزِ گذشته عکسی ثبت نشده">بی‌خبر</small>' : '') + '</button>';
    }).join('');
    // معلمان در ۳۰ روزِ اخیر
    var byT = {}; P.forEach(function (p) { if (now - p.createdAtRaw <= 30 * 86400000 && p.teacherName) byT[p.teacherName] = (byT[p.teacherName] || 0) + 1; });
    var tlist = Object.keys(byT).map(function (k) { return { n: k, c: byT[k] }; }).sort(function (a, b) { return b.c - a.c; }).slice(0, 6);
    var tmax = Math.max.apply(null, tlist.map(function (x) { return x.c; }).concat([1]));
    var teachRows = tlist.map(function (x) { return '<div class="al-hb static"><span class="nm">' + esc(x.n) + '</span><i><b style="width:' + Math.round(x.c / tmax * 100) + '%"></b></i><em>' + fa(x.c) + '</em></div>'; }).join('') || '<p class="al-stip">در ۳۰ روزِ اخیر عکسی ثبت نشده.</p>';
    // محبوب‌ترین‌ها
    var top = P.filter(function (p) { return p.status === 'Published'; }).map(function (p) { var e = p.engagement || {}, r = 0; Object.keys(e.reactions || {}).forEach(function (k) { r += e.reactions[k]; }); return { p: p, s: r + (e.commentCount || 0) * 2 }; }).filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 4);
    var topHtml = top.length ? top.map(function (x) { return '<button type="button" class="al-topi" data-open="' + esc(x.p.id) + '"><img src="' + esc(x.p.imageUrl) + '" alt="" loading="lazy"><span>' + IC.heart + fa(x.s) + '</span></button>'; }).join('') : '<p class="al-stip">هنوز واکنشی ثبت نشده.</p>';
    // دونات حریم
    var tot = Math.max(1, sc.General + sc.Class + sc.Student), a1 = sc.General / tot * 100, a2 = a1 + sc.Class / tot * 100;
    var pendList = P.filter(function (p) { return p.status === 'Pending'; }).slice(0, 6);
    return '<div class="al-ov">' +
      '<section class="al-kpis">' + kpi(P.length, 'کلِ عکس‌ها', '', 'data-gal') + kpi(c.Published, 'منتشرشده', 'k-pub', 'data-fstatus="Published" data-gal') + kpi(c.Pending, 'منتظرِ تأیید', 'k-pend', 'data-fstatus="Pending" data-gal') + kpi(c.Draft, 'پیش‌نویس', 'k-draft', 'data-fstatus="Draft" data-gal') +
        kpi(c.Archived, 'بایگانی', 'k-arch', 'data-fstatus="Archived" data-gal') + kpi(site, 'در سایتِ عمومی', 'k-site', 'data-fsite data-gal') + kpi(rx + cm, 'واکنش و کامنت', 'k-eng') + '</section>' +
      (pendList.length ? '<section class="al-card2 queue"><header><b>صفِ تأیید</b><button type="button" class="al-link" data-fstatus="Pending" data-gal>مشاهده‌یِ همه</button></header><div class="al-qrow">' + pendList.map(function (p) { return '<div class="al-qi" data-id="' + esc(p.id) + '"><button type="button" class="im" data-open="' + esc(p.id) + '"><img src="' + esc(p.imageUrl) + '" alt="" loading="lazy"></button><div><b>' + esc(p.teacherName || '') + '</b><small>' + esc(p.scopeLabel) + ' · ' + esc(relDay(p.createdAtRaw)) + '</small></div><div class="ac"><button type="button" class="ok" data-qa="approve" aria-label="تأیید">' + IC.check + '</button><button type="button" class="no" data-qa="reject" aria-label="بازگشت با دلیل">' + IC.undo + '</button></div></div>'; }).join('') + '</div></section>' : '') +
      '<div class="al-ovgrid">' +
        '<section class="al-card2"><header><b>عکس‌هایِ ثبت‌شده در ۸ هفته‌یِ اخیر</b></header><div class="al-bars">' + bars + '</div></section>' +
        '<section class="al-card2"><header><b>حریمِ عکس‌ها</b></header><div class="al-donut-w"><div class="al-donut" style="background:conic-gradient(var(--al-b) 0 ' + a1 + '%, var(--al-a) ' + a1 + '% ' + a2 + '%, var(--al-c) ' + a2 + '% 100%)"><span>' + fa(P.length) + '</span></div>' +
          '<ul class="al-dl"><li><i style="background:var(--al-b)"></i>عمومی<b>' + fa(sc.General) + '</b></li><li><i style="background:var(--al-a)"></i>کلاس<b>' + fa(sc.Class) + '</b></li><li><i style="background:var(--al-c)"></i>ویژه‌یِ دانش‌آموز<b>' + fa(sc.Student) + '</b></li></ul></div></section>' +
        '<section class="al-card2"><header><b>به‌تفکیکِ کلاس</b><small>«بی‌خبر» = ۱۴ روز بدونِ عکس؛ فقط یادآوری است</small></header><div class="al-hbs">' + (classRows || '<p class="al-stip">کلاسی نیست</p>') + '</div></section>' +
        '<section class="al-card2"><header><b>فعالیتِ معلمان — ۳۰ روزِ اخیر</b></header><div class="al-hbs">' + teachRows + '</div></section>' +
        '<section class="al-card2 wide"><header><b>محبوب‌ترین لحظه‌ها</b><small>بر اساسِ واکنش و کامنتِ اولیا</small></header><div class="al-tops">' + topHtml + '</div></section>' +
      '</div></div>';
  }

  /* ---------- نمایشگرِ بزرگ (کادرِ آموزشی): ویرایشِ درجا، وضعیت، واکنش و کامنت ---------- */
  function openViewer(startId) {
    var ids = (SA.view && SA.view.indexOf(startId) > -1 ? SA.view : [startId]).slice(), idx = Math.max(0, ids.indexOf(startId)), prevFocus = document.activeElement, panelOpen = !isTouch(), pv = false, capT = null, tagsBusy = false;
    var box = document.createElement('div'); box.className = 'al-vw'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'نمایِ بزرگِ عکس');
    document.body.appendChild(box); lockBody(true);
    var viewer = { refresh: draw, close: close }; SA.viewer = viewer;
    function cur() { return post(ids[idx]); }
    function actionsFor(p) {
      var a = [];
      if (isMgr() && p.status === 'Pending') a.push(['approve', IC.check, 'تأیید و انتشار', 'ok'], ['reject', IC.undo, 'بازگشت با دلیل', '']);
      if (p.canEdit) {
        if (p.status === 'Draft' || p.status === 'Archived') a.push(['publish', IC.send, p.status === 'Archived' ? 'بازگردانی و انتشار' : 'انتشار', isMgr() ? '' : 'ok']);
        if (!isMgr() && p.status === 'Draft') a.push(['submit', IC.clock, 'ارسال برایِ تأیید', '']);
        if (p.status === 'Pending' && !isMgr()) a.push(['draft', IC.undo, 'لغوِ ارسال', '']);
        if (p.status === 'Published' && isMgr()) a.push(['draft', IC.edit, 'برگشت به پیش‌نویس', '']);
        if (p.status !== 'Archived') a.push(['archive', IC.archive, 'بایگانی', '']);
        a.push(['delete', IC.trash, 'حذف', 'danger']);
      }
      return a;
    }
    function draw() {
      var p = cur(); if (!p) { close(); return; }
      var e = p.engagement || {}, acts = actionsFor(p), scopeBtns = ['General', 'Class', 'Student'];
      var tagsHtml = (p.tags || []).map(function (t) { return '<span class="al-tg on">#' + esc(t) + (p.canEdit ? '<button type="button" data-vtagdel="' + esc(t) + '" aria-label="حذفِ برچسب ' + esc(t) + '">×</button>' : '') + '</span>'; }).join('');
      var sugg = DEF_TAGS.filter(function (t) { return (p.tags || []).indexOf(t) < 0; }).slice(0, 5).map(function (t) { return '<button type="button" class="al-tg" data-vtagadd="' + esc(t) + '">+ ' + esc(t) + '</button>'; }).join('');
      var albs = albumsList();
      box.innerHTML =
        '<div class="al-vbar"><button type="button" class="al-vb" data-vclose aria-label="بستن">' + IC.x + '</button><b class="al-vcnt">' + fa(idx + 1) + ' از ' + fa(ids.length) + '</b><div class="sp"></div>' +
          '<a class="al-vb" href="' + esc(p.imageUrl) + '" download="' + esc(fileName(p)) + '" aria-label="دانلود">' + IC.download + '</a>' +
          '<button type="button" class="al-vb only-m" data-vpanel aria-label="جزئیات">' + IC.edit + '</button></div>' +
        '<div class="al-vstage' + (panelOpen ? ' withp' : '') + '"><button type="button" class="al-vnav prev" data-vnext aria-label="عکسِ بعدی"' + (idx >= ids.length - 1 ? ' disabled' : '') + '>' + IC.left + '</button>' +
          '<div class="al-vimg"><img src="' + esc(p.imageUrl) + '" alt="' + esc(p.caption || p.scopeLabel || 'عکس') + '">' + (p.status !== 'Published' ? '<span class="al-sb ' + STATUS[p.status].c + '">' + STATUS[p.status].l + '</span>' : '') + '</div>' +
          '<button type="button" class="al-vnav next" data-vprev aria-label="عکسِ قبلی"' + (idx <= 0 ? ' disabled' : '') + '>' + IC.right + '</button></div>' +
        '<aside class="al-vpanel' + (panelOpen ? ' open' : '') + '" aria-label="جزئیات">' +
          (pv ? '<div class="al-pvwrap"><div class="al-gt">اولیا این‌طور می‌بینند</div>' + parentCardHtml(p, { inert: true }) + '</div>' : '') +
          (!pv ? '<div class="al-vp-st ' + STATUS[p.status].c + '"><i></i><b>' + STATUS[p.status].l + '</b>' + (p.publicVisible ? '<span class="al-pubb">' + IC.star + 'در سایتِ عمومی</span>' : '') + '</div>' +
            (p.status === 'Draft' && p.reviewNote ? '<div class="al-rn big">' + IC.undo + '<span><b>برگشت از مدیریت:</b> ' + esc(p.reviewNote) + '</span></div>' : '') +
            (acts.length ? '<div class="al-vacts">' + acts.map(function (a) { return '<button type="button" class="al-bb ' + a[3] + '" data-vact="' + a[0] + '">' + a[1] + '<span>' + a[2] + '</span></button>'; }).join('') + '</div>' : '') +
            (isMgr() ? '<label class="al-sw"><input type="checkbox" data-vsite' + (p.publicVisible ? ' checked' : '') + '><i></i><span>نمایش در سایتِ عمومی</span></label>' : '') +
            '<div class="al-field"><label for="vCap">توضیح</label>' + (p.canEdit ? '<textarea id="vCap" rows="3" maxlength="500" placeholder="چند کلمه از این لحظه بنویسید…">' + esc(p.caption || '') + '</textarea><small class="al-auto" id="vCapSt"></small>' : '<p class="al-cap">' + esc(p.caption || '—') + '</p>') + '</div>' +
            '<div class="al-field"><label>برچسب‌ها</label><div class="al-tgs">' + (tagsHtml || '<span class="al-stip">بدونِ برچسب</span>') + '</div>' + (p.canEdit ? '<div class="al-tgs">' + sugg + '</div><div class="al-addrow"><input type="text" id="vTagNew" maxlength="24" placeholder="برچسبِ تازه…" aria-label="برچسبِ تازه"><button type="button" class="al-btn" data-vtagnew>افزودن</button></div>' : '') + '</div>' +
            (p.canEdit ? '<div class="al-field"><label>مقصد (چه کسانی می‌بینند)</label><div class="al-seg" role="radiogroup">' + scopeBtns.map(function (s) { return '<button type="button" role="radio" class="al-sg' + (p.scope === s ? ' on' : '') + '" data-vscope="' + s + '" aria-checked="' + (p.scope === s) + '">' + SCOPE[s].ico + '<span>' + SCOPE[s].l + '</span></button>'; }).join('') + '</div>' +
              (p.scope !== 'General' ? '<select id="vTarget" aria-label="مقصد">' + (p.scope === 'Class' ? (isMgr() ? SA.classes.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === p.scopeId ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') : '<option value="' + esc(SA.me.classId) + '" selected>' + esc(SA.me.className) + '</option>') : SA.students.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === p.scopeId ? ' selected' : '') + '>' + esc(s.fullName) + '</option>'; }).join('')) + '</select>' : '') + '</div>' +
              '<div class="al-field"><label for="vAlbum">آلبوم</label><select id="vAlbum"><option value="">بدونِ آلبوم</option>' + albs.map(function (a) { return '<option value="' + esc(a.id) + '"' + (a.id === p.albumId ? ' selected' : '') + '>' + esc(a.title) + '</option>'; }).join('') + '</select></div>' : '') +
            '<div class="al-meta"><span>' + esc(p.teacherName || '') + '</span><span>' + esc(p.scopeLabel) + '</span><span>' + esc(dayLabel(p.createdAtRaw)) + '</span></div>' +
            '<div class="al-field"><label>واکنش و کامنتِ اولیا</label><div class="al-rxsum">' + (Object.keys(e.reactions || {}).map(function (k) { return '<span>' + k + ' ' + fa(e.reactions[k]) + '</span>'; }).join('') || '<span class="al-stip">هنوز واکنشی نیست</span>') + '</div><div class="al-cms" id="vCms"></div></div>' : '') +
        '</aside>';
      if (!pv) loadComments(p.id);
      var f = box.querySelector('[data-vclose]'); if (f && !box.contains(document.activeElement)) f.focus();
    }
    function loadComments(pid) {
      var host = box.querySelector('#vCms'); if (!host) return; host.innerHTML = '<span class="al-stip">در حالِ بارگذاری…</span>';
      api('album', 'getAlbumComments', { postId: pid }).then(function (res) {
        var h2 = box.querySelector('#vCms'); if (!h2 || !cur() || cur().id !== pid) return;
        var list = (res && res.comments) || [];
        h2.innerHTML = (list.length ? list.map(function (c) { return '<div class="al-cm"><div><b>' + esc(c.userName || '') + '</b><small>' + (c.userRole === 'Parent' ? 'ولی' : 'کادر') + '</small></div><p>' + esc(c.body) + '</p><button type="button" class="al-link" data-vcmdel="' + esc(c.id) + '">حذف</button></div>'; }).join('') : '<span class="al-stip">کامنتی نیست</span>') +
          '<div class="al-addrow"><input type="text" id="vCmNew" maxlength="300" placeholder="پاسخ به اولیا…" aria-label="کامنت"><button type="button" class="al-btn" data-vcmadd>ارسال</button></div>';
      }).catch(function () { var h3 = box.querySelector('#vCms'); if (h3) h3.innerHTML = '<span class="al-stip">بارگذاریِ کامنت‌ها انجام نشد.</span>'; });
    }
    function go(d) { var n = idx + d; if (n < 0 || n >= ids.length) return; flushCap(); idx = n; draw(); }
    function flushCap() { clearTimeout(capT); var ta = box.querySelector('#vCap'), p = cur(); if (ta && p && p.canEdit && ta.value.trim() !== (p.caption || '')) { applyChanges([{ id: p.id, patch: { caption: ta.value.trim() } }], '', { noUndo: true, quiet: true, silent: true }); } }
    function close() { flushCap(); document.removeEventListener('keydown', onKey); box.remove(); lockBody(false); SA.viewer = null; if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* ignore */ } } updateChrome(); }
    function onKey(ev) {
      var tag = (ev.target && ev.target.tagName) || ''; if (/INPUT|TEXTAREA|SELECT/.test(tag)) { if (ev.key === 'Escape') ev.target.blur(); return; }
      if (document.querySelector('.al-sheetwrap')) return;
      if (ev.key === 'Escape') close(); else if (ev.key === 'ArrowLeft') { go(1); ev.preventDefault(); } else if (ev.key === 'ArrowRight') { go(-1); ev.preventDefault(); }
    }
    document.addEventListener('keydown', onKey);
    var sx = null; box.addEventListener('touchstart', function (e) { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    box.addEventListener('touchend', function (e) { if (sx === null || !e.changedTouches.length || e.target.closest('.al-vpanel')) { sx = null; return; } var dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1); });
    box.addEventListener('click', function (e) {
      var q = function (s) { return e.target.closest ? e.target.closest(s) : null; }, b, p = cur();
      if (q('[data-vclose]')) return close();
      if (q('[data-vnext]')) return go(1); if (q('[data-vprev]')) return go(-1);
      if (q('[data-vpv]')) { pv = !pv; return draw(); }
      if (q('[data-vpanel]')) { panelOpen = !panelOpen; return draw(); }
      if ((b = q('[data-vact]'))) {
        var act = b.getAttribute('data-vact'); flushCap();
        if (act === 'delete') return deleteFlow([p.id]);
        runBulk(act, [p.id]); return;
      }
      if ((b = q('[data-vtagdel]'))) { var t = b.getAttribute('data-vtagdel'); applyChanges([{ id: p.id, patch: { tags: (p.tags || []).filter(function (x) { return x !== t; }) } }], 'برچسب حذف شد', { silent: true }); return draw(); }
      if ((b = q('[data-vtagadd]'))) { applyChanges([{ id: p.id, patch: { tags: (p.tags || []).concat([b.getAttribute('data-vtagadd')]).slice(0, 8) } }], '', { noUndo: true, quiet: true }); return draw(); }
      if (q('[data-vtagnew]')) { var inp = box.querySelector('#vTagNew'), v = inp.value.replace(/[,#]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24); if (v && (p.tags || []).indexOf(v) < 0) { applyChanges([{ id: p.id, patch: { tags: (p.tags || []).concat([v]).slice(0, 8) } }], '', { noUndo: true, quiet: true }); draw(); } return; }
      if ((b = q('[data-vscope]'))) {
        var sc = b.getAttribute('data-vscope'); if (sc === p.scope) return;
        var sid = sc === 'General' ? '' : (sc === 'Class' ? (isMgr() ? (SA.classes[0] || {}).id : SA.me.classId) : (SA.students[0] || {}).id);
        if (sc !== 'General' && !sid) return toast('مقصدی برایِ انتخاب وجود ندارد.', 'error');
        applyChanges([{ id: p.id, patch: { scope: sc, scopeId: sid || '' } }], 'مقصد به «' + scopeLabelFor(sc, sid) + '» تغییر کرد'); return draw();
      }
      if (q('[data-vcmadd]')) { var ci = box.querySelector('#vCmNew'), body = ci.value.trim(); if (!body) return; ci.disabled = true; api('album', 'addAlbumComment', { postId: p.id, body: body }).then(function (res) { if (!res || !res.success) { ci.disabled = false; return toast((res && res.message) || 'خطا', 'error'); } p.engagement.commentCount = (p.engagement.commentCount || 0) + 1; loadComments(p.id); }).catch(function (er) { ci.disabled = false; toast((er && er.message) || 'خطا', 'error'); }); return; }
      if ((b = q('[data-vcmdel]'))) { api('album', 'deleteAlbumComment', { commentId: b.getAttribute('data-vcmdel') }).then(function (res) { if (!res || !res.success) return toast((res && res.message) || 'خطا', 'error'); p.engagement.commentCount = Math.max(0, (p.engagement.commentCount || 1) - 1); loadComments(p.id); }); return; }
    });
    box.addEventListener('change', function (e) {
      var p = cur(); if (!p) return;
      if (e.target.matches('[data-vsite]')) { applyChanges([{ id: p.id, patch: { publicVisible: e.target.checked } }], e.target.checked ? 'در سایتِ عمومی نمایش داده می‌شود' : 'از سایتِ عمومی برداشته شد'); draw(); return; }
      if (e.target.id === 'vTarget') { var sc = p.scope; applyChanges([{ id: p.id, patch: { scope: sc, scopeId: e.target.value } }], 'مقصد تغییر کرد'); draw(); return; }
      if (e.target.id === 'vAlbum') { var a = albumsList().filter(function (x) { return x.id === e.target.value; })[0]; applyChanges([{ id: p.id, patch: { albumId: e.target.value, albumTitle: a ? a.title : '' } }], e.target.value ? 'به آلبوم افزوده شد' : 'از آلبوم خارج شد'); draw(); }
    });
    box.addEventListener('input', function (e) {
      if (e.target.id !== 'vCap') return; var st = box.querySelector('#vCapSt'); if (st) st.textContent = 'ذخیره‌یِ خودکار…';
      clearTimeout(capT); capT = setTimeout(function () { var p = cur(); if (!p) return; applyChanges([{ id: p.id, patch: { caption: e.target.value.trim() } }], '', { noUndo: true, quiet: true, silent: true }); var s2 = box.querySelector('#vCapSt'); if (s2) { s2.textContent = 'ذخیره شد ✓'; } }, 800);
    });
    draw();
  }

  /* ---------- رویدادها ---------- */
  function setFilter(patch, resetShown) { Object.keys(patch).forEach(function (k) { SA.f[k] = patch[k]; }); if (resetShown !== false) SA.shown = 60; SA.tab = 'gallery'; if (qs('alGrid')) { updateTools(); renderGrid(); renderBanner(); } else renderStaffBody(); }
  function toggleSel(id, on) { if (on === undefined) on = !SA.sel[id]; if (on) SA.sel[id] = true; else delete SA.sel[id]; var el = cardEl(id); if (el) { el.classList.toggle('picked', on); var cb = el.querySelector('[data-pick]'); if (cb) cb.checked = on; } updateBulk(); }
  function wireStaff() {
    var root = qs('alRoot');
    root.addEventListener('click', function (e) {
      var q = function (s) { return e.target.closest ? e.target.closest(s) : null; }, b;
      if ((b = q('[data-qa]'))) {
        var host = b.closest('[data-id]'), id = host && host.getAttribute('data-id'), act = b.getAttribute('data-qa'); e.stopPropagation();
        if (act === 'open') return openViewer(id);
        if (act === 'approve') return approvePending([id], 'عکس تأیید و منتشر شد');
        if (act === 'reject') return openRejectSheet([id]);
        if (act === 'publish') { var p = post(id); return applyChanges([{ id: id, patch: { status: 'Published' } }], p && p.status === 'Archived' ? 'عکس بازگردانی و منتشر شد' : 'عکس منتشر شد'); }
        return;
      }
      if (q('.al-chk')) return;
      if ((b = q('[data-open]'))) { var oid = b.getAttribute('data-open'); if (SA.pp) return openViewer(oid); if (SA.selMode || selIds().length) { toggleSel(oid); return; } return openViewer(oid); }
      if ((b = q('[data-tab]'))) { SA.tab = b.getAttribute('data-tab'); renderStaffBody(); return; }
      if ((b = q('[data-gal]'))) { /* کاشی‌هایِ نمایِ کلی: اول فیلتر، بعد رفتن به گالری */
        var st = b.getAttribute('data-fstatus'), cl = b.getAttribute('data-fclass'); var patch = { status: 'all', scope: 'all', classId: '', studentId: '', albumId: '', tag: '', range: 'all', q: '', mine: false, site: false };
        if (st) patch.status = st; if (cl) { patch.scope = 'Class'; patch.classId = cl; } if (b.hasAttribute('data-fsite')) patch.site = true; return setFilter(patch);
      }
      if (q('[data-up]')) { return openUpload(null, { newAlbum: !!q('[data-newalbum]') }); }
      if (q('[data-pp]')) { SA.pp = !SA.pp; SA.sel = {}; SA.selMode = false; updatePP(); updateChrome(); renderGrid(); return; }
      if ((b = q('[data-fstatus]'))) { return setFilter({ status: b.getAttribute('data-fstatus') }); }
      if ((b = q('[data-fscope]'))) { var sc = b.getAttribute('data-fscope'); return setFilter({ scope: sc, classId: '', studentId: '' }); }
      if ((b = q('[data-fclass]'))) { var cid = b.getAttribute('data-fclass'); return setFilter(SA.f.classId === cid ? { scope: 'all', classId: '' } : { scope: 'Class', classId: cid, studentId: '' }); }
      if ((b = q('[data-fstudent]'))) { var sid = b.getAttribute('data-fstudent'); return setFilter(SA.f.studentId === sid ? { scope: 'all', studentId: '' } : { scope: 'Student', studentId: sid, classId: '' }); }
      if ((b = q('[data-album]'))) { var aid = b.getAttribute('data-album'); return setFilter({ albumId: SA.f.albumId === aid ? '' : aid }); }
      if ((b = q('[data-tagf]'))) { var tg = b.getAttribute('data-tagf'); return setFilter({ tag: SA.f.tag === tg ? '' : tg }); }
      if ((b = q('[data-range]'))) { return setFilter({ range: b.getAttribute('data-range') }); }
      if (q('[data-fmine]')) { return setFilter({ mine: !SA.f.mine }); }
      if (q('[data-fsite]')) { return setFilter({ site: !SA.f.site }); }
      if (q('[data-clear]')) { return setFilter({ scope: 'all', classId: '', studentId: '', albumId: '', tag: '', range: 'all', q: '', mine: false, site: false }); }
      if ((b = q('[data-exp]'))) { var k = b.getAttribute('data-exp'); SA.expand[k] = !SA.expand[k]; var sd = qs('alSide'); if (sd) sd.innerHTML = sideHtml(); return; }
      if (q('[data-showback]')) { return setFilter({ status: 'Draft', mine: true }); }
      if (q('[data-approveall]')) { var pend = visible().filter(function (p) { return p.status === 'Pending'; }).map(function (p) { return p.id; }); return approvePending(pend, fa(pend.length) + ' عکس تأیید و منتشر شد'); }
      if (q('[data-selmode]')) { SA.selMode = !SA.selMode; if (!SA.selMode) SA.sel = {}; updateTools(); renderGrid(); updateBulk(); return; }
      if (q('[data-selall]')) { visible().forEach(function (p) { SA.sel[p.id] = true; }); SA.selMode = true; renderGrid(); updateBulk(); return; }
      if (q('[data-selnone]')) { SA.sel = {}; SA.selMode = false; updateTools(); renderGrid(); updateBulk(); return; }
      if ((b = q('[data-bulk]'))) { return runBulk(b.getAttribute('data-bulk')); }
      if (q('[data-more]')) { return showMore(); }
      if (q('[data-sideopen]')) { var s1 = qs('alSide'); if (s1) { s1.classList.add('open'); lockBody(true); } return; }
      if (q('[data-sideclose]')) { var s2 = qs('alSide'); if (s2) { s2.classList.remove('open'); lockBody(false); } return; }
    });
    root.addEventListener('change', function (e) { var cb = e.target.closest && e.target.closest('[data-pick]'); if (cb) toggleSel(cb.getAttribute('data-pick'), cb.checked); });
    root.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.al-ph[data-open]')) { e.preventDefault(); e.target.click(); } });
    var qt = null; root.addEventListener('input', function (e) { if (e.target.id !== 'alQ') return; var v = e.target.value; clearTimeout(qt); qt = setTimeout(function () { SA.f.q = v; SA.shown = 60; renderGrid(); var cnt = qs('alCount'); var c = qs('alQ'); if (c) { /* بدونِ بازسازیِ نوارِ ابزار تا فوکوس نپرد */ } renderBanner(); }, 160); });
    // انتخابِ با نگه‌داشتنِ انگشت (لمسی)
    var lpT = null, lpMoved = false;
    root.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'touch') return; var ph = e.target.closest && e.target.closest('.al-ph[data-open]'); if (!ph || SA.pp) return; lpMoved = false; lpT = setTimeout(function () { var id = ph.getAttribute('data-open'); SA.selMode = true; toggleSel(id, true); if (navigator.vibrate) { try { navigator.vibrate(12); } catch (x) { /* ignore */ } } lpT = 'done'; }, 480); });
    root.addEventListener('pointermove', function () { lpMoved = true; if (lpT && lpT !== 'done') { clearTimeout(lpT); lpT = null; } });
    ['pointerup', 'pointercancel'].forEach(function (ev) { root.addEventListener(ev, function () { if (lpT && lpT !== 'done') clearTimeout(lpT); setTimeout(function () { lpT = null; }, 30); }); });
    root.addEventListener('click', function (e) { if (lpT === 'done') { e.stopPropagation(); e.preventDefault(); } }, true);
    // کشیدن‌ورها کردنِ فایل روی کلِ صفحه
    var depth = 0;
    function dropEl() { return qs('alDrop'); }
    function hasFiles(ev) { return ev.dataTransfer && Array.prototype.indexOf.call(ev.dataTransfer.types || [], 'Files') > -1; }
    function onEnter(ev) { if (!hasFiles(ev) || !qs('alRoot')) return; ev.preventDefault(); depth += 1; if (dropEl()) dropEl().hidden = false; }
    function onOver(ev) { if (hasFiles(ev) && qs('alRoot')) ev.preventDefault(); }
    function onLeave(ev) { if (!hasFiles(ev)) return; depth = Math.max(0, depth - 1); if (!depth && dropEl()) dropEl().hidden = true; }
    function onDrop(ev) { if (!hasFiles(ev) || !qs('alRoot')) return; ev.preventDefault(); depth = 0; if (dropEl()) dropEl().hidden = true; if (document.querySelector('.al-sheetwrap')) return; openUpload(ev.dataTransfer.files); }
    if (!SA.dndBound) { SA.dndBound = true; document.addEventListener('dragenter', onEnter); document.addEventListener('dragover', onOver); document.addEventListener('dragleave', onLeave); document.addEventListener('drop', onDrop); }
  }
}());
