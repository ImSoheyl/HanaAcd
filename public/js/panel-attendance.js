/* ==========================================================================
 *  panel-attendance.js — ثبتِ حضور و غیابِ معلم (طراحیِ مجدد: «تابلوی نام‌خوانی»)
 *
 *  - باید بعد از panel.js و panel-offline-attendance.js لود شود؛ ROUTES.attendance را
 *    جایگزین می‌کند (کدِ قدیمیِ panel.js دست‌نخورده می‌ماند و دیگر صدا زده نمی‌شود).
 *  - چهار وضعیت: حاضر / تأخیر / موجه / غایب — هر کدام با یک لمس. لمسِ دوباره = برداشتنِ علامت.
 *  - رندرِ افزایشی: با هر لمس فقط همان کارت و خلاصه به‌روز می‌شود (بدونِ پرشِ صفحه).
 *  - صفِ آفلاین (HanaOfflineAttendance) مثلِ قبل کار می‌کند.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel;
  if (!H || !H.ROUTES) return;

  var api = H.api, STATE = H.STATE, toast = H.toast, esc = H.escapeHtml, fa = H.fa, qs = H.qs,
      avatarHtml = H.avatarHtml, emptyState = H.emptyState;
  function OA() { return window.HanaOfflineAttendance; }

  /* ---------------- وضعیت‌ها ---------------- */
  function svg(inner) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  var ST = [
    { key: 'Present', cls: 'present', label: 'حاضر',  glyph: svg('<path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/>') },
    { key: 'Late',    cls: 'late',    label: 'تأخیر', glyph: svg('<circle pathLength="1" cx="12" cy="12" r="8.5"/><path pathLength="1" d="M12 7.5V12l3 2"/>') },
    { key: 'Excused', cls: 'excused', label: 'موجه',  glyph: svg('<path pathLength="1" d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path pathLength="1" d="M9 12l2 2 4-4"/>') },
    { key: 'Absent',  cls: 'absent',  label: 'غایب',  glyph: svg('<path pathLength="1" d="M6 6l12 12M18 6L6 18"/>') }
  ];
  var ST_BY_KEY = {};
  ST.forEach(function (s) { ST_BY_KEY[s.key] = s; });
  var FILTERS = [{ key: 'all', label: 'همه' }, { key: 'none', label: 'بدون علامت' }].concat(ST.map(function (s) { return { key: s.key, label: s.label, cls: s.cls }; }));

  /* ---------------- ابزارِ تاریخ (محلی، نه UTC — تا نزدیکِ نیمه‌شب روزِ اشتباه نشان ندهد) ---------------- */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function todayIso() { return isoOf(new Date()); }
  function shiftDay(iso, n) { var p = iso.split('-'); return isoOf(new Date(+p[0], +p[1] - 1, +p[2] + n)); }
  function weekday(iso) {
    try { var p = iso.split('-'); return new Intl.DateTimeFormat('fa-IR', { weekday: 'long' }).format(new Date(+p[0], +p[1] - 1, +p[2])); }
    catch (e) { return ''; }
  }
  function longDate(iso) { return window.HanaJ && window.HanaJ.long ? window.HanaJ.long(iso) : fa(iso); }
  function norm(s) { return String(s || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').toLowerCase().trim(); }
  function clone(o) { var r = {}; Object.keys(o || {}).forEach(function (k) { r[k] = o[k]; }); return r; }

  /* ---------------- state ---------------- */
  var S = { date: todayIso(), q: '', filter: 'all', records: {}, saved: {}, saving: false, undo: null, undoTimer: null, seq: 0, offlineNoCache: false, view: null, cls: null };
  var C = 2 * Math.PI * 50; // محیطِ حلقه‌ی خلاصه (r = 50)

  function students() { return (S.cls && S.cls.students) || []; }
  function statusOf(sid) { return S.records[sid] || ''; }
  function dirtyRecords() {
    var out = [], ids = {};
    Object.keys(S.records).forEach(function (k) { ids[k] = 1; });
    Object.keys(S.saved).forEach(function (k) { ids[k] = 1; });
    Object.keys(ids).forEach(function (sid) {
      if ((S.records[sid] || '') !== (S.saved[sid] || '')) out.push({ studentId: sid, status: S.records[sid] || '' });
    });
    return out;
  }
  function counts() {
    var c = { Present: 0, Late: 0, Excused: 0, Absent: 0, none: 0, all: 0 };
    students().forEach(function (s) {
      var st = statusOf(s.id); c.all += 1;
      if (st && c[st] !== undefined) c[st] += 1; else c.none += 1;
    });
    return c;
  }
  function matches(s) {
    var st = statusOf(s.id);
    if (S.filter === 'none' && st) return false;
    if (S.filter !== 'all' && S.filter !== 'none' && st !== S.filter) return false;
    var q = norm(S.q);
    return !q || norm(s.fullName).indexOf(q) > -1;
  }

  /* ---------------- route ---------------- */
  H.ROUTES.attendance = function (view) {
    var c = STATE.myClass;
    if (!c || !c.classId) { view.innerHTML = emptyState('calendar', 'به کلاسی متصل نیستید', ''); return; }
    S.view = view; S.cls = c;
    load();
  };

  function load() {
    var view = S.view, seq = ++S.seq, cacheKey = 'att_' + S.cls.classId + '_' + S.date;
    view.innerHTML = skeleton();
    // ابتدا فهرستِ تازه‌ی کلاس — اگر مدیر همین حالا کسی را اضافه/حذف کرده باشد، معلم فوراً ببیند.
    api('teacher', 'getMyClassInfo', {}).then(function (fresh) {
      if (fresh && fresh.success) { STATE.myClass = fresh; S.cls = fresh; }
      return api('teacher', 'getAttendanceForDate', { dateStr: S.date });
    }).then(function (res) {
      if (seq !== S.seq) return;
      S.records = clone(res && res.records); S.saved = clone(S.records); S.offlineNoCache = false;
      if (OA()) OA().cachePut(cacheKey, S.saved);
      mount();
    }).catch(function () {
      if (seq !== S.seq) return;
      var fin = function (cached) { S.records = clone(cached); S.saved = clone(cached); S.offlineNoCache = !cached; mount(); };
      if (OA()) OA().cacheGet(cacheKey).then(fin); else fin(null);
    });
  }

  function skeleton() {
    var t = ''; for (var i = 0; i < 8; i++) t += '<div class="att3-tile att3-sk"><i></i><i></i></div>';
    return '<div class="att3"><div class="att3-head att3-sk"><i></i></div><div class="att3-grid">' + t + '</div></div>';
  }

  /* ---------------- رندرِ کامل ---------------- */
  function mount() {
    var view = S.view; if (!view || !view.isConnected) return;
    var c = S.cls, d = S.date;

    var chips = FILTERS.map(function (f) {
      return '<button type="button" class="att3-chip' + (f.cls ? ' c-' + f.cls : '') + (S.filter === f.key ? ' on' : '') + '" data-f="' + f.key + '" aria-pressed="' + (S.filter === f.key) + '">' +
        (f.cls ? '<i class="dot"></i>' : '') + esc(f.label) + '<b data-fc="' + f.key + '">۰</b></button>';
    }).join('');

    var legend = ST.map(function (s) {
      return '<li class="c-' + s.cls + '"><i class="dot"></i><span>' + s.label + '</span><b data-lc="' + s.key + '">۰</b></li>';
    }).join('');

    var segs = ST.map(function (s) {
      return '<circle class="att3-seg c-' + s.cls + '" data-seg="' + s.key + '" cx="60" cy="60" r="50" pathLength="' + C.toFixed(2) + '" stroke-dasharray="0 ' + C.toFixed(2) + '" stroke-dashoffset="0"/>';
    }).join('');
    var bars = ST.map(function (s) { return '<i class="c-' + s.cls + '" data-bar="' + s.key + '" style="flex-grow:0"></i>'; }).join('');

    view.innerHTML =
      '<div class="att3" id="att3Root">' +
        '<div class="offline-bar hidden" id="attOfflineBar" role="status"></div>' +
        '<header class="att3-head">' +
          '<div class="att3-title"><span class="att3-eyebrow">حضور و غیاب</span><h2>کلاسِ ' + esc(c.className) + '</h2></div>' +
          '<div class="att3-datebar">' +
            '<button type="button" class="att3-nav" data-shift="-1" aria-label="روزِ قبل">' + svg('<path d="M9 6l6 6-6 6"/>') + '</button>' +
            '<div class="att3-date"><span class="att3-wd" id="attWd">' + esc(weekday(d)) + '</span><b id="attLong">' + esc(longDate(d)) + '</b>' +
              '<input type="date" id="attDate" value="' + d + '" class="att3-dateinp num-ltr" aria-label="تاریخِ حضور و غیاب"></div>' +
            '<button type="button" class="att3-nav" data-shift="1" aria-label="روزِ بعد">' + svg('<path d="M15 6l-6 6 6 6"/>') + '</button>' +
            '<button type="button" class="att3-today" id="attToday">امروز</button>' +
          '</div>' +
        '</header>' +
        '<div class="att3-layout">' +
          '<section class="att3-main" aria-label="فهرستِ دانش‌آموزان">' +
            '<div class="att3-tools">' +
              '<label class="att3-search">' + svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.6-4.6"/>') +
                '<input type="search" id="attQ" placeholder="جست‌وجوی نام…" value="' + esc(S.q) + '" autocomplete="off" aria-label="جست‌وجوی دانش‌آموز"></label>' +
              '<div class="att3-chips" role="group" aria-label="فیلترِ وضعیت">' + chips + '</div>' +
            '</div>' +
            '<div class="att3-grid" id="att3Grid"></div>' +
          '</section>' +
          '<aside class="att3-side" aria-label="خلاصه و اقدام‌ها">' +
            '<div class="att3-ringwrap"><svg viewBox="0 0 120 120" class="att3-ring" aria-hidden="true"><circle class="att3-track" cx="60" cy="60" r="50"/>' + segs + '</svg>' +
              '<div class="att3-ringtxt"><b id="attMarked">۰</b><span id="attOf">از ۰</span></div></div>' +
            '<div class="att3-bar" aria-hidden="true">' + bars + '</div>' +
            '<ul class="att3-legend">' + legend + '</ul>' +
            '<p class="att3-rate" id="attRate"></p>' +
            '<div class="att3-bulk">' +
              '<button type="button" class="att3-act" id="attRest">' + ST[0].glyph + '<span>بقیه را حاضر کن</span></button>' +
              '<button type="button" class="att3-act ghost" id="attClear">' + svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>') + '<span>پاک‌کردنِ همه</span></button>' +
            '</div>' +
            '<div class="att3-saveblock"><p class="att3-savehint" id="attHint"></p>' +
              '<button type="button" class="btn btn-primary att3-save" data-att-save>' + svg('<path d="M20 6L9 17l-5-5"/>') + '<span>ذخیره‌ی حضور و غیاب</span></button></div>' +
          '</aside>' +
        '</div>' +
        '<div class="att3-dock"><div id="attUndoSlot"></div>' +
          '<div class="att3-savebar"><span id="attBarTxt"></span>' +
            '<button type="button" class="btn btn-primary" data-att-save>' + svg('<path d="M20 6L9 17l-5-5"/>') + '<span>ذخیره</span></button></div></div>' +
        '<div class="att3-sr" id="attLive" aria-live="polite"></div>' +
      '</div>';

    wire(); renderGrid(); updateAll(); updateOfflineBar();
  }

  function tileHtml(s) {
    var cur = statusOf(s.id), name = esc(s.fullName);
    var btns = ST.map(function (t) {
      var on = cur === t.key;
      return '<button type="button" class="att3-b b-' + t.cls + (on ? ' on' : '') + '" data-att="' + t.key + '" aria-pressed="' + on + '" aria-label="' + t.label + ' — ' + name + '" title="' + t.label + '">' + t.glyph + '<em>' + t.label + '</em></button>';
    }).join('');
    return '<article class="att3-tile" data-sid="' + esc(s.id) + '" data-st="' + cur + '">' +
      '<div class="att3-who"><span class="att3-av">' + avatarHtml(s.fullName, s.imageUrl, 'sm') + '</span>' +
        '<span class="att3-name">' + name + '</span><span class="att3-state" data-state>' + (cur ? ST_BY_KEY[cur].label : '') + '</span></div>' +
      '<div class="att3-btns" role="group" aria-label="وضعیتِ ' + name + '">' + btns + '</div></article>';
  }

  function renderGrid() {
    var grid = qs('att3Grid'); if (!grid) return;
    var list = students().filter(matches);
    if (!students().length) {
      grid.innerHTML = '<div class="att3-empty">' + esc(S.offlineNoCache ? 'آفلاین هستید و نسخه‌ی ذخیره‌شده‌ای موجود نیست' : 'هنوز دانش‌آموزی به این کلاس اضافه نشده است') + '</div>'; return;
    }
    if (!list.length) {
      grid.innerHTML = '<div class="att3-empty">' + (S.filter === 'none' && !S.q ? '🎉 همه‌ی دانش‌آموزان مشخص شده‌اند' : 'موردی پیدا نشد') + '</div>'; return;
    }
    grid.innerHTML = list.map(tileHtml).join('');
  }

  /* ---------------- به‌روزرسانیِ افزایشی ---------------- */
  function updateTile(sid) {
    var tile = document.querySelector('.att3-tile[data-sid="' + (window.CSS && CSS.escape ? CSS.escape(sid) : sid) + '"]'); if (!tile) return;
    var cur = statusOf(sid);
    tile.setAttribute('data-st', cur);
    var lab = tile.querySelector('[data-state]'); if (lab) lab.textContent = cur ? ST_BY_KEY[cur].label : '';
    Array.prototype.forEach.call(tile.querySelectorAll('.att3-b'), function (b) {
      var on = b.getAttribute('data-att') === cur;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) { b.classList.remove('just'); void b.offsetWidth; b.classList.add('just'); }
    });
    tile.classList.remove('pop'); void tile.offsetWidth; tile.classList.add('pop');
    // در فیلترِ «بدون علامت»/وضعیتِ خاص، کارتی که دیگر جور نیست نرم حذف می‌شود
    if (!matches({ id: sid, fullName: (students().filter(function (s) { return s.id === sid; })[0] || {}).fullName })) {
      tile.classList.add('leave');
      setTimeout(function () {
        if (tile.parentNode && !matches(students().filter(function (s) { return s.id === sid; })[0] || {})) {
          tile.remove();
          var g = qs('att3Grid'); if (g && !g.children.length) renderGrid();
        } else tile.classList.remove('leave');
      }, 260);
    }
  }

  function updateAll() {
    var c = counts(), total = c.all, marked = total - c.none, dirty = dirtyRecords().length;
    FILTERS.forEach(function (f) { var el = document.querySelector('[data-fc="' + f.key + '"]'); if (el) el.textContent = fa(f.key === 'all' ? total : c[f.key]); });
    var off = 0;
    ST.forEach(function (s) {
      var n = c[s.key], len = total ? (n / total) * C : 0;
      var seg = document.querySelector('[data-seg="' + s.key + '"]');
      if (seg) { seg.setAttribute('stroke-dasharray', len.toFixed(2) + ' ' + (C - len).toFixed(2)); seg.setAttribute('stroke-dashoffset', (-off).toFixed(2)); }
      off += len;
      var bar = document.querySelector('[data-bar="' + s.key + '"]'); if (bar) bar.style.flexGrow = n;
      var lc = document.querySelector('[data-lc="' + s.key + '"]'); if (lc) lc.textContent = fa(n);
    });
    var bars = document.querySelector('.att3-bar'); if (bars) bars.classList.toggle('empty', !marked);
    setText('attMarked', fa(marked)); setText('attOf', 'از ' + fa(total));
    var attended = c.Present + c.Late;
    setText('attRate', marked ? 'نرخِ حضورِ امروز: ' + fa(Math.round(attended / marked * 100)) + '٪' : 'با یک لمس روی هر دانش‌آموز شروع کنید');

    var done = total > 0 && !c.none && !dirty;
    var hint = !total ? '' : done ? 'همه‌ی ' + fa(total) + ' نفر مشخص و ذخیره شده‌اند ✓'
      : dirty ? fa(dirty) + ' تغییرِ ذخیره‌نشده' + (c.none ? ' · ' + fa(c.none) + ' نفر بدونِ علامت' : '')
      : c.none ? fa(c.none) + ' نفر هنوز بدونِ علامت' : 'همه‌چیز ذخیره است';
    setText('attHint', hint); setText('attBarTxt', hint);
    var root = qs('att3Root'); if (root) { root.classList.toggle('is-done', done); root.classList.toggle('is-dirty', !!dirty); }
    Array.prototype.forEach.call(document.querySelectorAll('[data-att-save]'), function (b) { b.disabled = !dirty || S.saving; b.classList.toggle('busy', S.saving); });
    var rest = qs('attRest'); if (rest) rest.disabled = !c.none;
    var clr = qs('attClear'); if (clr) clr.disabled = !marked;
    announce(marked, total);
  }
  function setText(id, t) { var el = qs(id); if (el && el.textContent !== t) el.textContent = t; }
  var liveT = null;
  function announce(marked, total) {
    clearTimeout(liveT);
    liveT = setTimeout(function () { var el = qs('attLive'); if (el) el.textContent = fa(marked) + ' از ' + fa(total) + ' نفر مشخص شده'; }, 400);
  }

  /* ---------------- عملیات ---------------- */
  function setStatus(sid, st) {
    if (S.records[sid] === st) delete S.records[sid]; else S.records[sid] = st; // لمسِ دوباره = برداشتنِ علامت
    updateTile(sid); updateAll();
    if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) { /* ignore */ } }
  }
  function snapshot(label) { S.undo = { prev: clone(S.records), label: label }; showUndo(); }
  function showUndo() {
    var slot = qs('attUndoSlot'); if (!slot || !S.undo) return;
    slot.innerHTML = '<div class="att3-undo" role="status"><span>' + esc(S.undo.label) + '</span><button type="button" id="attUndoBtn">بازگردانی</button></div>';
    qs('attUndoBtn').addEventListener('click', function () { if (!S.undo) return; S.records = S.undo.prev; hideUndo(); renderGrid(); updateAll(); });
    clearTimeout(S.undoTimer); S.undoTimer = setTimeout(hideUndo, 7000);
  }
  function hideUndo() { S.undo = null; clearTimeout(S.undoTimer); var slot = qs('attUndoSlot'); if (slot) slot.innerHTML = ''; }

  function markRestPresent() {
    var ids = students().filter(function (s) { return !statusOf(s.id); });
    if (!ids.length) return;
    snapshot(fa(ids.length) + ' نفر «حاضر» شدند');
    ids.forEach(function (s) { S.records[s.id] = 'Present'; });
    renderGrid(); updateAll();
  }
  function clearAll() {
    if (!Object.keys(S.records).length) return;
    snapshot('همه‌ی علامت‌ها پاک شد');
    S.records = {}; renderGrid(); updateAll();
  }

  function changeDate(iso) {
    if (!iso || iso === S.date) return;
    if (dirtyRecords().length && !window.confirm('تغییراتِ ذخیره‌نشده‌ی این روز از بین می‌رود. ادامه می‌دهید؟')) {
      var inp = qs('attDate'); if (inp) inp.value = S.date; return;
    }
    hideUndo(); S.date = iso; S.filter = 'all'; load();
  }

  function save() {
    if (S.saving) return;
    var recs = dirtyRecords(); if (!recs.length) return;
    var dateStr = S.date, cacheKey = 'att_' + S.cls.classId + '_' + dateStr, snap = clone(S.records);
    S.saving = true; updateAll();
    var done = function () { S.saved = snap; if (OA()) OA().cachePut(cacheKey, snap); };
    api('teacher', 'saveAttendance', { dateStr: dateStr, records: recs }).then(function (res) {
      S.saving = false;
      if (res && res.success) { done(); hideUndo(); toast(res.message || 'ثبت شد', 'success'); } else toast((res && res.message) || 'خطا در ثبت', 'error');
      updateAll();
    }).catch(function (err) {
      S.saving = false;
      if (OA() && (!navigator.onLine || err instanceof TypeError)) {
        // خطای شبکه (نه خطای سرور) → به‌جای شکست، در صفِ آفلاین بگذار
        OA().queueAdd(dateStr, recs).then(function () {
          done(); toast('آفلاین هستید — ذخیره شد و با اتصالِ بعدی ارسال می‌شود.', 'success'); updateOfflineBar(); updateAll();
        });
      } else { toast(err.message || 'خطا', 'error'); updateAll(); }
    });
  }

  /* ---------------- رویدادها ---------------- */
  function wire() {
    var root = qs('att3Root');
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.att3-b');
      if (b) { var tile = b.closest('.att3-tile'); setStatus(tile.getAttribute('data-sid'), b.getAttribute('data-att')); return; }
      var chip = e.target.closest && e.target.closest('.att3-chip');
      if (chip) {
        S.filter = chip.getAttribute('data-f');
        Array.prototype.forEach.call(root.querySelectorAll('.att3-chip'), function (x) { var on = x === chip; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        renderGrid(); return;
      }
      var sh = e.target.closest && e.target.closest('[data-shift]');
      if (sh) { changeDate(shiftDay(S.date, +sh.getAttribute('data-shift'))); return; }
      if (e.target.closest && e.target.closest('[data-att-save]')) { save(); }
    });
    qs('attToday').addEventListener('click', function () { changeDate(todayIso()); });
    qs('attRest').addEventListener('click', markRestPresent);
    qs('attClear').addEventListener('click', clearAll);
    qs('attDate').addEventListener('change', function (e) { changeDate(e.target.value); });
    var qi = qs('attQ'), t = null;
    qi.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { S.q = qi.value; renderGrid(); }, 120); });
  }

  /* ---------------- نوارِ آفلاین ---------------- */
  var MSG_OFFLINE = 'آفلاین هستید — حضور و غیابی که ثبت کنید ذخیره می‌ماند و با اتصالِ بعدی خودکار ارسال می‌شود.';
  function updateOfflineBar() {
    var bar = qs('attOfflineBar'); if (!bar) return;
    if (!navigator.onLine) { bar.className = 'offline-bar'; bar.textContent = MSG_OFFLINE; return; }
    var oa = OA(); if (!oa) { bar.className = 'offline-bar hidden'; return; }
    oa.pendingCount().then(function (n) {
      if (n > 0) { bar.className = 'offline-bar offline-bar-pending'; bar.textContent = fa(n) + ' حضور و غیابِ ثبت‌شده منتظرِ ارسال است…'; }
      else bar.className = 'offline-bar hidden';
    });
  }
  document.addEventListener('hana:offline-queue', updateOfflineBar);
  window.addEventListener('online', updateOfflineBar);
  window.addEventListener('offline', updateOfflineBar);
})();
