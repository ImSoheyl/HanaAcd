/* ==========================================================================
 *  panel-growth.js — رشد و مهارتِ معلم (طراحیِ مجدد: «نقشه‌ی رشد»)
 *
 *  - باید بعد از panel.js لود شود. فقط برایِ نقشِ Teacher ROUTES.growth را جایگزین می‌کند؛
 *    نقشِ Parent و نمایِ فقط‌خواندنیِ مدیر (loadGrowthProfile در panel.js) دست‌نخورده می‌مانند.
 *  - دو نما: «نقشه‌ی کلاس» (ماتریسِ دانش‌آموز × حوزه، ارزیابیِ سریعِ یک مهارت برایِ کلِ کلاس) و
 *    «پرونده‌ی فردی» (رادارِ ۵ حوزه، مهارت‌ها با مقیاسِ سه‌سطحیِ تک‌لمسی، خطِ زمانیِ افقی، ثبتِ سریعِ مشاهده).
 *  - ذخیره‌ی خودکار با بروزرسانیِ خوش‌بینانه؛ هر تغییر با «بازگردانی» برمی‌گردد. پیش‌نویسِ یادداشت در localStorage می‌ماند.
 *  - فلسفه‌ی مونته‌سوری حفظ شده: بدونِ نمره، درصد یا رتبه‌بندیِ دانش‌آموزان.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel;
  if (!H || !H.ROUTES) return;

  var api = H.api, STATE = H.STATE, toast = H.toast, esc = H.escapeHtml, fa = H.fa, qs = H.qs, jd = H.jd,
      avatarHtml = H.avatarHtml, emptyState = H.emptyState;
  var previous = H.ROUTES.growth;

  /* ---------------- ثابت‌ها ---------------- */
  var AREA_EMOJI = { PracticalLife: '🧺', Sensorial: '✋', Math: '🔢', Language: '🗣️', Culture: '🌍' };
  function svg(inner) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>'; }
  var LEVELS = [
    { key: 'NotStarted', short: 'شروع‌نشده', label: 'هنوز شروع نشده', cls: 'l0', glyph: svg('<circle cx="12" cy="12" r="7" stroke-dasharray="2 3.2"/>') },
    { key: 'Practicing', short: 'تمرین',     label: 'در حال تمرین',   cls: 'l1', glyph: svg('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>') },
    { key: 'Mastered',   short: 'تسلط',      label: 'تسلط یافته',     cls: 'l2', glyph: svg('<circle cx="12" cy="12" r="8.5" fill="currentColor"/><path d="M8 12.3l2.8 2.8L16.2 9.6" stroke="var(--gr-on, #fff)"/>') }
  ];
  var LV = {}; LEVELS.forEach(function (l) { LV[l.key] = l; });
  var IC = {
    right: svg('<path d="M9 6l6 6-6 6"/>'), left: svg('<path d="M15 6l-6 6 6 6"/>'), search: svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.6-4.6"/>'),
    check: svg('<path d="M20 6L9 17l-5-5"/>'), star: svg('<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'), leaf: svg('<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14z"/><path d="M5 19c3-4 6-6 9-8"/>')
  };
  var DURS = [5, 10, 20, 30, 45];
  var NOTE_TPL = ['با تمرکز و علاقه کار کرد', 'کار را بدونِ کمک تمام کرد', 'به راهنماییِ کوچکی نیاز داشت', 'کار را به دوستش آموزش داد', 'مدتِ طولانی روی یک کار ماند', 'کارِ تازه‌ای انتخاب کرد', 'تکرارِ کار را دوست داشت'];
  var CF = [{ k: 'all', l: 'همه' }, { k: 'norec', l: 'بدونِ یادداشتِ ۱۴ روزِ اخیر' }, { k: 'talent', l: '⭐ دارایِ مشاهده‌ی استعداد' }];

  /* ---------------- ابزارها ---------------- */
  function norm(s) { return String(s || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').toLowerCase().trim(); }
  function todayIso() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function daysSince(iso) { if (!iso) return 99999; var p = iso.split('-'); return Math.floor((Date.now() - new Date(+p[0], +p[1] - 1, +p[2]).getTime()) / 86400000); }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function cssId(id) { return window.CSS && CSS.escape ? CSS.escape(id) : id; }

  /* ---------------- state ---------------- */
  var S = {
    root: null, cls: null, catalog: [], skills: {}, data: {}, prof: {}, sid: '', tab: 'class', area: 'all', mode: 'area', skillKey: '', q: '', cf: 'all',
    sel: {}, talentOnly: false, notes: {}, undo: null, undoTimer: null, pending: 0, chain: Promise.resolve(), saveT: null, seq: 0, keyBound: false
  };

  function students() { return (S.cls && S.cls.students) || []; }
  function stuById(id) { return students().filter(function (s) { return s.id === id; })[0]; }
  function ensure(id) { if (!S.data[id]) S.data[id] = { skills: {}, logCount: 0, talentCount: 0, lastLog: '' }; return S.data[id]; }
  function statusOf(sid, key) { return (ensure(sid).skills[key]) || 'NotStarted'; }
  function groupStat(sid, g) {
    var m = 0, p = 0; g.skills.forEach(function (sk) { var s = statusOf(sid, sk.key); if (s === 'Mastered') m += 1; else if (s === 'Practicing') p += 1; });
    return { m: m, p: p, n: g.skills.length - m - p, t: g.skills.length };
  }
  function overall(sid) {
    var o = { m: 0, p: 0, n: 0, t: 0 };
    S.catalog.forEach(function (g) { var a = groupStat(sid, g); o.m += a.m; o.p += a.p; o.n += a.n; o.t += a.t; });
    return o;
  }
  function ringPct(sid) { var o = overall(sid); return o.t ? Math.round((o.m + o.p * 0.5) / o.t * 100) : 0; } // فقط برایِ رسمِ حلقه؛ هرگز به‌صورتِ عدد نمایش داده نمی‌شود
  function areaOf(key) { return S.skills[key] ? S.skills[key].area : ''; }
  function visibleGroups() { return S.catalog.filter(function (g) { return S.area === 'all' || g.area === S.area; }); }
  function currentGroup() { return S.catalog.filter(function (g) { return g.area === S.area; })[0]; }

  /* ---------------- route ---------------- */
  H.ROUTES.growth = function (view) {
    if (!STATE.session || STATE.session.role !== 'Teacher') { return previous ? previous(view) : undefined; }
    var c = STATE.myClass;
    if (!c || !(c.students || []).length) { view.innerHTML = emptyState('sprout', 'دانش‌آموزی ثبت نشده', 'حسابِ شما هنوز به هیچ دانش‌آموزی متصل نیست.'); return; }
    S.root = view; S.cls = c; load();
  };

  function load() {
    var view = S.root, seq = ++S.seq;
    view.innerHTML = skeleton();
    api('teacher', 'getMyClassInfo', {}).then(function (fresh) {
      if (fresh && fresh.success) { STATE.myClass = fresh; S.cls = fresh; }
      return api('growth', 'getMyClassGrowthOverview', {});
    }).then(function (res) {
      if (seq !== S.seq) return;
      if (!res || !res.success) { view.innerHTML = emptyState('sprout', 'خطا در بارگذاری', (res && res.message) || ''); return; }
      S.catalog = res.catalog || []; S.data = res.students || {}; S.skills = {}; S.prof = {}; S.sel = {}; S.undo = null;
      S.catalog.forEach(function (g) { g.skills.forEach(function (sk) { S.skills[sk.key] = { area: g.area, label: sk.label, areaLabel: g.areaLabel }; }); });
      if (!S.skills[S.skillKey] && S.catalog[0]) S.skillKey = S.catalog[0].skills[0].key;
      if (!stuById(S.sid)) S.sid = students()[0].id;
      if (S.area !== 'all' && !S.catalog.some(function (g) { return g.area === S.area; })) S.area = 'all';
      mount();
    }).catch(function (err) { if (seq === S.seq) view.innerHTML = emptyState('sprout', 'خطا در ارتباط با سرور', (err && err.message) || ''); });
  }
  function skeleton() {
    var t = ''; for (var i = 0; i < 5; i++) t += '<div class="gr3-sk"><i></i><i></i></div>';
    return '<div class="gr3"><div class="gr3-hero gr3-sk"><i></i></div><div class="gr3-skgrid">' + t + '</div></div>';
  }

  /* ---------------- قابِ اصلی ---------------- */
  function mount() {
    var view = S.root; if (!view || !view.isConnected) return;
    var chips = '<button type="button" class="gr3-ac a-all' + (S.area === 'all' ? ' on' : '') + '" data-area="all" aria-pressed="' + (S.area === 'all') + '"><span class="e">🌱</span><span>همه‌ی حوزه‌ها</span></button>' +
      S.catalog.map(function (g) {
        return '<button type="button" class="gr3-ac a-' + g.area + (S.area === g.area ? ' on' : '') + '" data-area="' + g.area + '" aria-pressed="' + (S.area === g.area) + '"><span class="e">' + (AREA_EMOJI[g.area] || '🌱') + '</span><span>' + esc(g.areaLabel) + '</span><i class="bar"><b data-acbar="' + g.area + '"></b></i></button>';
      }).join('');
    view.innerHTML =
      '<div class="gr3" id="gr3Root">' +
        '<header class="gr3-hero">' +
          '<span class="gr3-leaf" aria-hidden="true">' + IC.leaf + '</span>' +
          '<div class="gr3-heroin"><span class="gr3-eyebrow">پورتفولیوی مونته‌سوری</span><h2>رشد و مهارت <small>کلاسِ ' + esc(S.cls.className) + '</small></h2>' +
            '<p>بدونِ نمره و رتبه — فقط پیشرفتِ خودِ هر کودک. هر لمس خودکار ذخیره می‌شود و با «بازگردانی» برمی‌گردد.</p></div>' +
          '<div class="gr3-heroside"><span class="gr3-save" id="gr3Save" data-s="idle"><i></i><b>ذخیره‌ی خودکار</b></span>' +
            '<div class="gr3-tabs" role="tablist" aria-label="نما">' +
              '<button type="button" role="tab" class="gr3-tab" data-tab="class" id="gr3TabC">نقشه‌ی کلاس</button>' +
              '<button type="button" role="tab" class="gr3-tab" data-tab="student" id="gr3TabS">پرونده‌ی فردی</button></div></div>' +
        '</header>' +
        '<div class="gr3-areas" role="group" aria-label="فیلترِ حوزه">' + chips + '</div>' +
        '<div id="gr3Body"></div>' +
        '<div class="gr3-dock"><div id="gr3UndoSlot"></div></div>' +
        '<div class="gr3-sr" id="gr3Live" aria-live="polite"></div>' +
      '</div>';
    wire(); renderBody();
  }

  function renderBody() {
    var body = qs('gr3Body'); if (!body) return;
    ['gr3TabC', 'gr3TabS'].forEach(function (id) { var t = qs(id), on = (id === 'gr3TabC') === (S.tab === 'class'); t.classList.toggle('on', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); });
    Array.prototype.forEach.call(document.querySelectorAll('.gr3-ac'), function (b) { var on = b.getAttribute('data-area') === S.area; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    if (S.tab === 'class') { body.innerHTML = classHtml(); }
    else { body.innerHTML = studentHtml(); loadProfile(S.sid); var a = body.querySelector('.gr3-sv.on'); if (a && a.scrollIntoView) { try { a.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { /* ignore */ } } }
    updateDerived();
  }

  /* ================== نقشه‌ی کلاس ================== */
  function classVisible(s) {
    var d = ensure(s.id), q = norm(S.q);
    if (q && norm(s.fullName).indexOf(q) < 0) return false;
    if (S.cf === 'norec' && daysSince(d.lastLog) <= 14) return false;
    if (S.cf === 'talent' && !d.talentCount) return false;
    return true;
  }
  function classHtml() {
    var cf = CF.map(function (f) { return '<button type="button" class="gr3-fc' + (S.cf === f.k ? ' on' : '') + '" data-cf="' + f.k + '" aria-pressed="' + (S.cf === f.k) + '">' + f.l + '</button>'; }).join('');
    return '<section class="gr3-sum" aria-label="خلاصه‌ی کلاس">' +
        '<div class="gr3-sumbar" aria-hidden="true"><i class="m" id="grSumM"></i><i class="p" id="grSumP"></i></div>' +
        '<ul class="gr3-sumleg"><li class="l2"><i></i>تسلط یافته<b id="grSumMn">۰</b></li><li class="l1"><i></i>در حال تمرین<b id="grSumPn">۰</b></li><li class="l0"><i></i>هنوز شروع نشده<b id="grSumNn">۰</b></li></ul>' +
        '<p class="gr3-sumnote">مجموعِ مهارت‌هایِ ' + fa(students().length) + ' دانش‌آموز — فقط برایِ دیدنِ تصویرِ کلی، نه مقایسه‌ی بچه‌ها</p></section>' +
      '<div class="gr3-ctools">' +
        '<label class="gr3-search">' + IC.search + '<input type="search" id="grQ" placeholder="جست‌وجوی نام…" value="' + esc(S.q) + '" autocomplete="off" aria-label="جست‌وجوی دانش‌آموز"></label>' +
        '<div class="gr3-fcs" role="group" aria-label="فیلترِ دانش‌آموزان">' + cf + '</div>' +
        '<div class="gr3-modes" role="group" aria-label="روشِ نمایش">' +
          '<button type="button" class="gr3-mode' + (S.mode === 'area' ? ' on' : '') + '" data-mode="area" aria-pressed="' + (S.mode === 'area') + '">نقشه‌ی حوزه‌ها</button>' +
          '<button type="button" class="gr3-mode' + (S.mode === 'skill' ? ' on' : '') + '" data-mode="skill" aria-pressed="' + (S.mode === 'skill') + '">ارزیابیِ سریعِ یک مهارت</button></div>' +
      '</div>' +
      (S.mode === 'skill' ? skillModeHtml() : matrixHtml());
  }

  function nameCell(s) {
    var d = ensure(s.id);
    return '<button type="button" class="gr3-rname" data-open="' + esc(s.id) + '"><span class="gr3-ring" style="--p:' + ringPct(s.id) + '" data-ringof="' + esc(s.id) + '">' + avatarHtml(s.fullName, s.imageUrl, 'sm') + '</span>' +
      '<span class="gr3-rn"><b>' + esc(s.fullName) + '</b><small>' + (d.lastLog ? 'آخرین یادداشت: ' + esc(jd(d.lastLog)) : 'یادداشتی ثبت نشده') + '</small></span></button>';
  }
  function metaCell(s) {
    var d = ensure(s.id);
    return '<span class="gr3-rmeta" data-metaof="' + esc(s.id) + '"><span title="تعدادِ یادداشت‌ها">📝 ' + fa(d.logCount) + '</span>' + (d.talentCount ? '<span class="st" title="مشاهده‌های استعداد">⭐ ' + fa(d.talentCount) + '</span>' : '') + '</span>';
  }
  function matrixHtml() {
    var focus = S.area !== 'all' ? currentGroup() : null, list = students().filter(classVisible);
    var head, cols;
    if (focus) {
      cols = focus.skills.length;
      head = '<div class="gr3-mxh a-' + focus.area + '"><span></span>' + focus.skills.map(function (sk) { return '<span title="' + esc(sk.label) + '">' + esc(sk.label) + '</span>'; }).join('') + '<span></span></div>';
    } else {
      cols = S.catalog.length;
      head = '<div class="gr3-mxh"><span></span>' + S.catalog.map(function (g) { return '<span class="a-' + g.area + '"><em>' + (AREA_EMOJI[g.area] || '') + '</em>' + esc(g.areaLabel) + '</span>'; }).join('') + '<span></span></div>';
    }
    if (!list.length) return '<div class="gr3-empty">موردی پیدا نشد</div>';
    var rows = list.map(function (s) {
      var cells = focus ? focus.skills.map(function (sk) { return pipHtml(s.id, sk, focus.area); }).join('') : S.catalog.map(function (g) { return overviewCell(s.id, g); }).join('');
      return '<div class="gr3-row" data-row="' + esc(s.id) + '">' + nameCell(s) + '<div class="gr3-cells">' + cells + '</div>' + metaCell(s) + '</div>';
    }).join('');
    return '<div class="gr3-mx' + (focus ? ' focus' : '') + '" style="--cols:' + cols + '">' + head + rows + '</div>' +
      (focus ? '<p class="gr3-tip">با هر لمس روی یک دایره، وضعیتِ مهارت یک پله جلو می‌رود: شروع‌نشده ← تمرین ← تسلط ← شروع‌نشده.</p>' : '<p class="gr3-tip">روی هر حوزه بزنید تا پرونده‌ی همان کودک در همان حوزه باز شود؛ یا از نوارِ بالا یک حوزه را انتخاب کنید تا مهارت‌ها یک‌به‌یک دیده و ثبت شوند.</p>');
  }
  function overviewCell(sid, g) {
    var a = groupStat(sid, g);
    return '<button type="button" class="gr3-cell a-' + g.area + '" data-open="' + esc(sid) + '" data-oa="' + g.area + '" data-cell="' + g.area + '" aria-label="' + esc(g.areaLabel) + ': ' + fa(a.m) + ' از ' + fa(a.t) + ' تسلط">' +
      '<span class="gr3-ce">' + (AREA_EMOJI[g.area] || '') + '</span><span class="gr3-cb"><i class="m" style="width:' + (a.t ? a.m / a.t * 100 : 0) + '%"></i><i class="p" style="width:' + (a.t ? a.p / a.t * 100 : 0) + '%"></i></span><span class="gr3-cf">' + fa(a.m) + '/' + fa(a.t) + '</span></button>';
  }
  function pipHtml(sid, sk, area) {
    var cur = statusOf(sid, sk.key), l = LV[cur];
    return '<span class="gr3-pipw a-' + area + '"><button type="button" class="gr3-pip ' + l.cls + '" data-pip data-sid="' + esc(sid) + '" data-key="' + sk.key + '" aria-label="' + esc(sk.label) + ' — ' + l.label + '" title="' + esc(sk.label) + ' — ' + l.label + '">' + l.glyph + '</button><span class="gr3-pl">' + esc(sk.label) + '</span></span>';
  }

  function skillModeHtml() {
    var sk = S.skills[S.skillKey] || {};
    var picker = visibleGroups().map(function (g) {
      return '<div class="gr3-pg a-' + g.area + '"><span class="gr3-pgl">' + (AREA_EMOJI[g.area] || '') + ' ' + esc(g.areaLabel) + '</span><div class="gr3-pgc">' +
        g.skills.map(function (s) { return '<button type="button" class="gr3-pk' + (s.key === S.skillKey ? ' on' : '') + '" data-pick="' + s.key + '" aria-pressed="' + (s.key === S.skillKey) + '">' + esc(s.label) + '</button>'; }).join('') + '</div></div>';
    }).join('');
    if (!S.skills[S.skillKey] || (S.area !== 'all' && areaOf(S.skillKey) !== S.area)) { var gg = currentGroup(); if (gg) { S.skillKey = gg.skills[0].key; sk = S.skills[S.skillKey]; picker = picker.replace(/ on"/g, '"'); } }
    var list = students().filter(classVisible);
    var rows = list.map(function (s) {
      return '<div class="gr3-row sm a-' + areaOf(S.skillKey) + '" data-row="' + esc(s.id) + '"><label class="gr3-sel"><input type="checkbox" data-sel="' + esc(s.id) + '"' + (S.sel[s.id] ? ' checked' : '') + ' aria-label="انتخابِ ' + esc(s.fullName) + '"></label>' + nameCell(s) +
        '<div class="gr3-cells">' + segHtml(s.id, S.skillKey) + '</div></div>';
    }).join('');
    return '<div class="gr3-pick">' + picker + '</div>' +
      '<div class="gr3-bulk a-' + areaOf(S.skillKey) + '"><div class="gr3-bulkt"><b>' + esc((S.skills[S.skillKey] || {}).label || '') + '</b><span id="grBulkT"></span></div>' +
        '<div class="gr3-bulkb"><button type="button" class="gr3-mini" data-selall>انتخابِ همه</button>' +
          LEVELS.map(function (l) { return '<button type="button" class="gr3-bb ' + l.cls + '" data-bulk="' + l.key + '">' + l.glyph + '<span>همه ← ' + l.short + '</span></button>'; }).join('') + '</div></div>' +
      (list.length ? '<div class="gr3-mx skillmode">' + rows + '</div>' : '<div class="gr3-empty">موردی پیدا نشد</div>');
  }
  function segHtml(sid, key) {
    var cur = statusOf(sid, key), name = (S.skills[key] || {}).label || '';
    return '<div class="gr3-seg" role="radiogroup" aria-label="' + esc(name) + '" data-sid="' + esc(sid) + '" data-key="' + key + '">' + LEVELS.map(function (l) {
      return '<button type="button" role="radio" aria-checked="' + (cur === l.key) + '" class="gr3-lv ' + l.cls + (cur === l.key ? ' on' : '') + '" data-lv="' + l.key + '" title="' + l.label + '">' + l.glyph + '<em>' + l.short + '</em></button>';
    }).join('') + '</div>';
  }

  /* ================== پرونده‌ی فردی ================== */
  function studentHtml() {
    var sid = S.sid, st = stuById(sid), idx = students().indexOf(st);
    var strip = students().map(function (s) {
      return '<button type="button" class="gr3-sv' + (s.id === sid ? ' on' : '') + '" data-strip="' + esc(s.id) + '" aria-pressed="' + (s.id === sid) + '" title="' + esc(s.fullName) + '"><span class="gr3-ring" style="--p:' + ringPct(s.id) + '" data-ringof="' + esc(s.id) + '">' + avatarHtml(s.fullName, s.imageUrl, 'sm') + '</span><span class="n">' + esc(s.fullName.split(' ')[0]) + '</span></button>';
    }).join('');
    var cards = visibleGroups().map(areaCard).join('');
    return '<div class="gr3-strip" role="group" aria-label="انتخابِ دانش‌آموز">' + strip + '</div>' +
      '<div class="gr3-layout" data-sid="' + esc(sid) + '">' +
        '<div class="gr3-main">' +
          '<div class="gr3-cards">' + cards + '</div>' +
          '<section class="gr3-block gr3-composer" aria-label="ثبتِ مشاهده"><div class="gr3-bh"><b>ثبتِ سریعِ مشاهده و چرخه‌ی کار</b><span>پیش‌نویس خودکار نگه داشته می‌شود</span></div>' + composerHtml() + '</section>' +
          '<section class="gr3-block" aria-label="خطِ زمانیِ رشد"><div class="gr3-bh"><b>خطِ زمانیِ رشد</b>' +
            '<button type="button" class="gr3-fc' + (S.talentOnly ? ' on' : '') + '" data-tlt aria-pressed="' + S.talentOnly + '">⭐ فقط استعدادها</button></div>' +
            '<div class="gr3-tl" id="gr3Tl">' + timelineHtml(sid) + '</div></section>' +
        '</div>' +
        '<aside class="gr3-side" aria-label="خلاصه‌ی دانش‌آموز">' +
          '<div class="gr3-who"><span class="gr3-bigav">' + avatarHtml(st.fullName, st.imageUrl, 'md') + '</span><div class="gr3-wn"><b>' + esc(st.fullName) + '</b><small id="grWho">—</small></div>' +
            '<div class="gr3-pn"><button type="button" class="gr3-nav" data-prev aria-label="دانش‌آموزِ قبلی"' + (idx <= 0 ? ' disabled' : '') + '>' + IC.right + '</button><button type="button" class="gr3-nav" data-next aria-label="دانش‌آموزِ بعدی"' + (idx >= students().length - 1 ? ' disabled' : '') + '>' + IC.left + '</button></div></div>' +
          '<div class="gr3-radar" id="gr3Radar"></div>' +
          '<ul class="gr3-lcount">' + LEVELS.slice().reverse().map(function (l) { return '<li class="' + l.cls + '"><i>' + l.glyph + '</i><b data-lc="' + l.key + '">۰</b><span>' + l.label + '</span></li>'; }).join('') + '</ul>' +
          '<p class="gr3-sidehint">← و → در صفحه‌کلید: دانش‌آموزِ بعدی/قبلی</p>' +
        '</aside>' +
      '</div>';
  }
  function areaCard(g) {
    var sid = S.sid, a = groupStat(sid, g);
    return '<section class="gr3-area a-' + g.area + '" data-agroup="' + g.area + '">' +
      '<header class="gr3-ah"><span class="gr3-ae">' + (AREA_EMOJI[g.area] || '🌱') + '</span><div class="gr3-at"><b>' + esc(g.areaLabel) + '</b><small data-acount="' + g.area + '">' + fa(a.m) + ' از ' + fa(a.t) + ' تسلط</small></div>' +
        '<button type="button" class="gr3-mini" data-abulk="' + g.area + '" title="همه‌ی مهارت‌هایِ این حوزه ← تسلط">همه تسلط</button></header>' +
      '<div class="gr3-abar" aria-hidden="true"><i class="m" data-abm="' + g.area + '"></i><i class="p" data-abp="' + g.area + '"></i></div>' +
      '<div class="gr3-sk-list">' + g.skills.map(function (sk) {
        var cur = statusOf(sid, sk.key);
        return '<div class="gr3-skill ' + LV[cur].cls + '" data-skill="' + sk.key + '"><span class="gr3-sl">' + esc(sk.label) + '<i class="gr3-ok" aria-hidden="true">' + IC.check + '</i></span>' + segHtml(sid, sk.key) + '</div>';
      }).join('') + '</div></section>';
  }

  function radarSvg(sid) {
    var cx = 120, cy = 120, R = 74, n = S.catalog.length || 5;
    function pt(i, f) { var a = (-90 + i * 360 / n) * Math.PI / 180; return (cx + Math.cos(a) * R * f).toFixed(1) + ',' + (cy + Math.sin(a) * R * f).toFixed(1); }
    function poly(fn, cls) { return '<polygon class="' + cls + '" points="' + S.catalog.map(function (g, i) { return pt(i, fn(groupStat(sid, g))); }).join(' ') + '"/>'; }
    var rings = [0.25, 0.5, 0.75, 1].map(function (f) { return '<polygon class="rg" points="' + S.catalog.map(function (g, i) { return pt(i, f); }).join(' ') + '"/>'; }).join('');
    var axes = S.catalog.map(function (g, i) { var p = pt(i, 1).split(','); return '<line class="ax" x1="' + cx + '" y1="' + cy + '" x2="' + p[0] + '" y2="' + p[1] + '"/>'; }).join('');
    var labels = S.catalog.map(function (g, i) {
      var p = pt(i, 1.3).split(',');
      return '<text class="lb a-' + g.area + '" x="' + p[0] + '" y="' + p[1] + '" text-anchor="middle" dominant-baseline="middle">' + (AREA_EMOJI[g.area] || '') + '<title>' + esc(g.areaLabel) + '</title></text>';
    }).join('');
    var dots = S.catalog.map(function (g, i) { var a = groupStat(sid, g), p = pt(i, a.t ? Math.max(a.m / a.t, 0.03) : 0.03).split(','); return '<circle class="dt a-' + g.area + '" cx="' + p[0] + '" cy="' + p[1] + '" r="4"/>'; }).join('');
    return '<svg viewBox="0 0 240 240" role="img" aria-label="رادارِ حوزه‌هایِ رشد">' + rings + axes +
      poly(function (a) { return a.t ? Math.max((a.m + a.p) / a.t, 0.03) : 0.03; }, 'pl') + poly(function (a) { return a.t ? Math.max(a.m / a.t, 0.03) : 0.03; }, 'mt') + dots + labels + '</svg>';
  }

  /* ---- خطِ زمانی و ثبت ---- */
  function loadProfile(sid) {
    var P = S.prof[sid]; if (P && P.loaded) { renderTimeline(); return; }
    S.prof[sid] = P || { logs: [], loaded: false };
    api('growth', 'getStudentGrowthProfile', { studentId: sid }).then(function (res) {
      if (!res || !res.success) { S.prof[sid].loaded = true; S.prof[sid].err = true; } else { S.prof[sid].logs = res.logs || []; S.prof[sid].loaded = true; S.prof[sid].err = false; }
      if (S.sid === sid && S.tab === 'student') renderTimeline();
    }).catch(function () { S.prof[sid].loaded = true; S.prof[sid].err = true; if (S.sid === sid && S.tab === 'student') renderTimeline(); });
  }
  function nodeHtml(l) {
    return '<article class="gr3-node a-' + (l.area || 'none') + (l.isTalentNote ? ' talent' : '') + '" data-log="' + esc(l.id) + '"><span class="gr3-pin">' + (AREA_EMOJI[l.area] || '📝') + (l.isTalentNote ? '<i>' + IC.star + '</i>' : '') + '</span>' +
      '<time>' + esc(jd(l.date)) + '</time><div class="gr3-nc"><b>' + esc(l.areaLabel || 'یادداشت') + (l.durationMinutes ? ' · ' + fa(l.durationMinutes) + ' دقیقه' : '') + '</b>' + (l.note ? '<p>' + esc(l.note) + '</p>' : '') + '</div></article>';
  }
  function timelineHtml(sid) {
    var P = S.prof[sid];
    if (!P || !P.loaded) { var t = ''; for (var i = 0; i < 4; i++) t += '<div class="gr3-node gr3-sk"><i></i><i></i></div>'; return t; }
    if (P.err) return '<div class="gr3-tlempty">بارگذاریِ یادداشت‌ها انجام نشد.</div>';
    var logs = P.logs.filter(function (l) { return (S.area === 'all' || l.area === S.area) && (!S.talentOnly || l.isTalentNote); });
    if (!logs.length) return '<div class="gr3-tlempty">' + (P.logs.length ? 'یادداشتی با این فیلتر نیست.' : 'هنوز یادداشتی ثبت نشده — اولین مشاهده را از کادرِ بالا بنویسید 🌱') + '</div>';
    return logs.map(nodeHtml).join('');
  }
  function renderTimeline() { var tl = qs('gr3Tl'); if (tl) tl.innerHTML = timelineHtml(S.sid); }

  function noteOf(sid) {
    if (!S.notes[sid]) { var o = null; try { o = JSON.parse(lsGet('hana_gr_note_' + sid) || 'null'); } catch (e) { o = null; } S.notes[sid] = { area: (o && o.area) || '', dur: (o && o.dur) || 0, note: (o && o.note) || '', talent: !!(o && o.talent) }; }
    return S.notes[sid];
  }
  var noteT = null;
  function persistNote(sid) {
    clearTimeout(noteT);
    noteT = setTimeout(function () { var n = S.notes[sid]; if (!n) return; lsSet('hana_gr_note_' + sid, (n.area || n.dur || n.note || n.talent) ? JSON.stringify(n) : null); }, 300);
  }
  function composerHtml() {
    var n = noteOf(S.sid);
    return '<div class="gr3-ca" role="group" aria-label="حوزه">' + S.catalog.map(function (g) { return '<button type="button" class="gr3-cab a-' + g.area + (n.area === g.area ? ' on' : '') + '" data-ca="' + g.area + '" aria-pressed="' + (n.area === g.area) + '"><span>' + (AREA_EMOJI[g.area] || '') + '</span>' + esc(g.areaLabel) + '</button>'; }).join('') + '</div>' +
      '<div class="gr3-cd"><span class="l">مدت</span>' + DURS.map(function (d) { return '<button type="button" class="gr3-dc' + (n.dur === d ? ' on' : '') + '" data-cd="' + d + '" aria-pressed="' + (n.dur === d) + '">' + fa(d) + '′</button>'; }).join('') +
        '<input type="number" id="grDur" class="num-ltr" min="0" max="300" inputmode="numeric" placeholder="دقیقه" value="' + (n.dur && DURS.indexOf(n.dur) < 0 ? n.dur : '') + '" aria-label="مدتِ کار به دقیقه"></div>' +
      '<div class="gr3-ct" role="group" aria-label="جمله‌هایِ آماده">' + NOTE_TPL.map(function (t, i) { return '<button type="button" class="gr3-t" data-ct="' + i + '">' + esc(t) + '</button>'; }).join('') + '</div>' +
      '<textarea id="grNote" rows="2" placeholder="مشاهده‌ی شما از این جلسه…">' + esc(n.note) + '</textarea>' +
      '<div class="gr3-cs"><button type="button" class="gr3-talent' + (n.talent ? ' on' : '') + '" data-ctal aria-pressed="' + n.talent + '">' + IC.star + '<span>نشانه‌ی استعداد/علاقه‌ی خاص</span></button>' +
        '<button type="button" class="btn btn-primary gr3-submit" id="grSubmit" data-submit>' + IC.plus + '<span>ثبتِ مشاهده</span></button></div>';
  }
  function updateComposerBtn() { var b = qs('grSubmit'), n = noteOf(S.sid); if (b) b.disabled = !(n.area || String(n.note).trim()); }

  /* ================== به‌روزرسانیِ درجا ================== */
  function paintSeg(seg, cur) {
    Array.prototype.forEach.call(seg.querySelectorAll('.gr3-lv'), function (b) { var on = b.getAttribute('data-lv') === cur; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
  }
  function setBar(sel, w) { var el = document.querySelector(sel); if (el) el.style.width = w + '%'; }
  function updateDerived() {
    var root = qs('gr3Root'); if (!root) return;
    // نوارِ حوزه‌ها: میانگینِ پیشرفتِ کلاس (فقط رسم)
    S.catalog.forEach(function (g) {
      var m = 0, p = 0, t = 0; students().forEach(function (s) { var a = groupStat(s.id, g); m += a.m; p += a.p; t += a.t; });
      setBar('[data-acbar="' + g.area + '"]', t ? (m + p * 0.5) / t * 100 : 0);
    });
    // حلقه‌هایِ دور آواتار
    students().forEach(function (s) { Array.prototype.forEach.call(document.querySelectorAll('[data-ringof="' + cssId(s.id) + '"]'), function (r) { r.style.setProperty('--p', ringPct(s.id)); }); });
    if (S.tab === 'class') updateClass(); else updateStudent();
  }
  function updateClass() {
    var M = 0, P = 0, N = 0; students().forEach(function (s) { var o = overall(s.id); M += o.m; P += o.p; N += o.n; });
    var T = M + P + N || 1; setBar('#grSumM', M / T * 100); setBar('#grSumP', P / T * 100);
    var a = qs('grSumMn'); if (a) { a.textContent = fa(M); qs('grSumPn').textContent = fa(P); qs('grSumNn').textContent = fa(N); }
    Array.prototype.forEach.call(document.querySelectorAll('.gr3-row'), function (row) {
      var sid = row.getAttribute('data-row');
      Array.prototype.forEach.call(row.querySelectorAll('[data-cell]'), function (c) {
        var g = S.catalog.filter(function (x) { return x.area === c.getAttribute('data-cell'); })[0], st = groupStat(sid, g);
        c.querySelector('.m').style.width = (st.t ? st.m / st.t * 100 : 0) + '%'; c.querySelector('.p').style.width = (st.t ? st.p / st.t * 100 : 0) + '%';
        c.querySelector('.gr3-cf').textContent = fa(st.m) + '/' + fa(st.t);
        c.setAttribute('aria-label', g.areaLabel + ': ' + fa(st.m) + ' از ' + fa(st.t) + ' تسلط');
      });
      Array.prototype.forEach.call(row.querySelectorAll('[data-pip]'), function (b) {
        var cur = statusOf(sid, b.getAttribute('data-key')), l = LV[cur], name = (S.skills[b.getAttribute('data-key')] || {}).label || '';
        b.className = 'gr3-pip ' + l.cls; b.innerHTML = l.glyph; b.setAttribute('aria-label', name + ' — ' + l.label); b.title = name + ' — ' + l.label;
      });
      var seg = row.querySelector('.gr3-seg'); if (seg) paintSeg(seg, statusOf(sid, seg.getAttribute('data-key')));
    });
    if (S.mode === 'skill') {
      var ids = Object.keys(S.sel).filter(function (k) { return S.sel[k]; }), t = qs('grBulkT');
      if (t) t.textContent = ids.length ? 'هدف: ' + fa(ids.length) + ' دانش‌آموزِ انتخاب‌شده' : 'هدف: همه‌ی دانش‌آموزانِ نمایش‌داده‌شده';
    }
  }
  function updateStudent() {
    var sid = S.sid, lay = document.querySelector('.gr3-layout'); if (!lay || lay.getAttribute('data-sid') !== sid) return;
    var o = overall(sid);
    LEVELS.forEach(function (l) { var el = document.querySelector('[data-lc="' + l.key + '"]'); if (el) el.textContent = fa(l.key === 'Mastered' ? o.m : l.key === 'Practicing' ? o.p : o.n); });
    var who = qs('grWho'); if (who) who.textContent = fa(o.m) + ' از ' + fa(o.t) + ' مهارت تسلط یافته';
    var rd = qs('gr3Radar'); if (rd) rd.innerHTML = radarSvg(sid);
    S.catalog.forEach(function (g) {
      var a = groupStat(sid, g), c = document.querySelector('[data-acount="' + g.area + '"]'); if (c) c.textContent = fa(a.m) + ' از ' + fa(a.t) + ' تسلط';
      setBar('[data-abm="' + g.area + '"]', a.t ? a.m / a.t * 100 : 0); setBar('[data-abp="' + g.area + '"]', a.t ? a.p / a.t * 100 : 0);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.gr3-skill'), function (el) {
      var key = el.getAttribute('data-skill'), cur = statusOf(sid, key);
      el.className = 'gr3-skill ' + LV[cur].cls; paintSeg(el.querySelector('.gr3-seg'), cur);
    });
  }

  /* ================== تغییر و ذخیره ================== */
  var liveT = null;
  function announce(t) { clearTimeout(liveT); liveT = setTimeout(function () { var el = qs('gr3Live'); if (el) el.textContent = t; }, 300); }
  function setSaveState(st) {
    var el = qs('gr3Save'); if (!el) return; el.setAttribute('data-s', st);
    el.querySelector('b').textContent = st === 'saving' ? 'در حال ذخیره…' : st === 'saved' ? 'ذخیره شد' : st === 'error' ? 'خطا در ذخیره' : 'ذخیره‌ی خودکار';
  }
  function afterSave(ok) {
    S.pending = Math.max(0, S.pending - 1);
    if (S.pending > 0) return;
    setSaveState(ok ? 'saved' : 'error'); clearTimeout(S.saveT); S.saveT = setTimeout(function () { setSaveState('idle'); }, 2200);
  }
  function flash(sid, key) {
    var el = document.querySelector('.gr3-layout[data-sid="' + cssId(sid) + '"] [data-skill="' + key + '"]'); if (!el) return;
    el.classList.remove('saved'); void el.offsetWidth; el.classList.add('saved');
  }

  function setLevels(changes, label, noUndo) {
    var applied = [];
    changes.forEach(function (c) {
      var prev = statusOf(c.sid, c.key); if (prev === c.next) return;
      applied.push({ sid: c.sid, key: c.key, prev: prev, next: c.next }); ensure(c.sid).skills[c.key] = c.next;
    });
    if (!applied.length) return;
    updateDerived();
    applied.forEach(function (it) { if (S.tab === 'student') flash(it.sid, it.key); });
    announce(label || (fa(applied.length) + ' تغییر ثبت شد'));
    if (!noUndo) pushUndo(label || (fa(applied.length) + ' مهارت به‌روز شد'), function () {
      setLevels(applied.map(function (it) { return { sid: it.sid, key: it.key, next: it.prev }; }), 'تغییر بازگردانده شد', true);
    });
    persist(applied);
  }
  function persist(items) {
    S.pending += 1; setSaveState('saving'); clearTimeout(S.saveT);
    S.chain = S.chain.then(function () {
      return api('growth', 'updateSkillsBulk', { changes: items.map(function (i) { return { studentId: i.sid, skillKey: i.key, status: i.next }; }) });
    }).then(function (res) {
      if (!res || (!res.success && !(res.failed && res.failed.length))) throw new Error((res && res.message) || 'خطا در ذخیره');
      var bad = {}; (res.failed || []).forEach(function (f) { bad[f.studentId + '|' + f.skillKey] = 1; });
      var rev = items.filter(function (it) { return bad[it.sid + '|' + it.key] && statusOf(it.sid, it.key) === it.next; });
      rev.forEach(function (it) { ensure(it.sid).skills[it.key] = it.prev; });
      if (rev.length) { updateDerived(); toast('ذخیره‌ی ' + fa(rev.length) + ' مورد انجام نشد و به حالتِ قبل برگشت.', 'error'); }
      afterSave(!rev.length);
    }).catch(function (err) {
      items.forEach(function (it) { if (statusOf(it.sid, it.key) === it.next) ensure(it.sid).skills[it.key] = it.prev; });
      updateDerived(); afterSave(false); toast((err && err.message) || 'خطا در ارتباط با سرور — تغییر برگردانده شد.', 'error');
    });
  }
  function pushUndo(label, fn) {
    S.undo = { label: label, fn: fn };
    var slot = qs('gr3UndoSlot'); if (!slot) return;
    slot.innerHTML = '<div class="gr3-undo" role="status"><span>' + esc(label) + '</span><button type="button" id="grUndoBtn">بازگردانی</button></div>';
    qs('grUndoBtn').addEventListener('click', function () { var u = S.undo; hideUndo(); if (u) u.fn(); });
    clearTimeout(S.undoTimer); S.undoTimer = setTimeout(hideUndo, 7000);
  }
  function hideUndo() { S.undo = null; clearTimeout(S.undoTimer); var slot = qs('gr3UndoSlot'); if (slot) slot.innerHTML = ''; }
  function nextLevel(cur) { return cur === 'NotStarted' ? 'Practicing' : cur === 'Practicing' ? 'Mastered' : 'NotStarted'; }

  function bulkTargets() {
    var ids = Object.keys(S.sel).filter(function (k) { return S.sel[k]; });
    return ids.length ? ids : students().filter(classVisible).map(function (s) { return s.id; });
  }

  /* ---- ثبتِ مشاهده ---- */
  function submitNote() {
    var sid = S.sid, n = noteOf(sid);
    if (!n.area && !String(n.note).trim()) return;
    var entry = { area: n.area, durationMinutes: Number(n.dur) || 0, note: String(n.note).trim(), isTalentNote: !!n.talent };
    var btn = qs('grSubmit'); if (btn) { btn.disabled = true; btn.classList.add('busy'); }
    api('growth', 'addGrowthLog', { studentId: sid, entry: entry }).then(function (res) {
      if (btn) btn.classList.remove('busy');
      if (!res || !res.success) { updateComposerBtn(); return toast((res && res.message) || 'خطا در ثبت', 'error'); }
      var log = res.log || { id: 'tmp' + Date.now(), date: todayIso(), area: entry.area, areaLabel: (S.catalog.filter(function (g) { return g.area === entry.area; })[0] || {}).areaLabel || '', durationMinutes: entry.durationMinutes, note: entry.note, isTalentNote: entry.isTalentNote };
      var P = S.prof[sid] || (S.prof[sid] = { logs: [], loaded: true }); P.logs.unshift(log);
      var d = ensure(sid); d.logCount += 1; if (log.isTalentNote) d.talentCount += 1; d.lastLog = log.date;
      S.notes[sid] = { area: '', dur: 0, note: '', talent: false }; lsSet('hana_gr_note_' + sid, null);
      if (S.sid === sid && S.tab === 'student') {
        var box = document.querySelector('.gr3-composer'); if (box) { box.innerHTML = '<div class="gr3-bh"><b>ثبتِ سریعِ مشاهده و چرخه‌ی کار</b><span>پیش‌نویس خودکار نگه داشته می‌شود</span></div>' + composerHtml(); updateComposerBtn(); }
        renderTimeline(); var first = document.querySelector('#gr3Tl .gr3-node'); if (first) first.classList.add('fresh');
      }
      toast('مشاهده ثبت شد', 'success');
      pushUndo('مشاهده ثبت شد', function () {
        api('growth', 'deleteGrowthLog', { logId: log.id }).then(function (r) {
          if (!r || !r.success) return toast((r && r.message) || 'حذف انجام نشد', 'error');
          P.logs = P.logs.filter(function (l) { return l.id !== log.id; }); d.logCount = Math.max(0, d.logCount - 1); if (log.isTalentNote) d.talentCount = Math.max(0, d.talentCount - 1);
          if (S.sid === sid && S.tab === 'student') renderTimeline();
        }).catch(function (e) { toast((e && e.message) || 'خطا', 'error'); });
      });
    }).catch(function (err) { if (btn) btn.classList.remove('busy'); updateComposerBtn(); toast((err && err.message) || 'خطا در ارتباط با سرور', 'error'); });
  }

  /* ================== رویدادها ================== */
  function openStudent(sid, area) {
    S.sid = sid; S.tab = 'student'; if (area) S.area = area; hideUndo(); renderBody(); window.scrollTo && window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function stepStudent(dir) {
    var list = students(), i = list.indexOf(stuById(S.sid)) + dir; if (i < 0 || i >= list.length) return;
    S.sid = list[i].id; renderBody();
  }
  function wire() {
    var root = qs('gr3Root');
    root.addEventListener('click', function (e) {
      var t = e.target, q = function (s) { return t.closest ? t.closest(s) : null; }, b;
      if ((b = q('[data-tab]'))) { S.tab = b.getAttribute('data-tab'); renderBody(); return; }
      if ((b = q('[data-area]'))) { S.area = b.getAttribute('data-area'); renderBody(); return; }
      if ((b = q('[data-mode]'))) { S.mode = b.getAttribute('data-mode'); renderBody(); return; }
      if ((b = q('[data-cf]'))) { S.cf = b.getAttribute('data-cf'); renderBody(); return; }
      if ((b = q('[data-pick]'))) { S.skillKey = b.getAttribute('data-pick'); renderBody(); return; }
      if (q('[data-selall]')) { var vis = students().filter(classVisible), all = vis.some(function (s) { return !S.sel[s.id]; }); vis.forEach(function (s) { S.sel[s.id] = all; }); Array.prototype.forEach.call(document.querySelectorAll('[data-sel]'), function (c) { c.checked = !!S.sel[c.getAttribute('data-sel')]; }); updateDerived(); return; }
      if ((b = q('[data-bulk]'))) {
        var lvl = b.getAttribute('data-bulk'), ids = bulkTargets();
        setLevels(ids.map(function (id) { return { sid: id, key: S.skillKey, next: lvl }; }), (S.skills[S.skillKey] || {}).label + ' ← ' + LV[lvl].short + ' (' + fa(ids.length) + ' نفر)'); return;
      }
      if ((b = q('[data-pip]'))) { var sid0 = b.getAttribute('data-sid'), k0 = b.getAttribute('data-key'); setLevels([{ sid: sid0, key: k0, next: nextLevel(statusOf(sid0, k0)) }], (S.skills[k0] || {}).label + ' ← ' + LV[nextLevel(statusOf(sid0, k0))].short); return; }
      if ((b = q('[data-lv]'))) {
        var seg = b.closest('.gr3-seg'), lv = b.getAttribute('data-lv'), sid1 = seg.getAttribute('data-sid'), k1 = seg.getAttribute('data-key');
        setLevels([{ sid: sid1, key: k1, next: lv }], (S.skills[k1] || {}).label + ' ← ' + LV[lv].short); return;
      }
      if ((b = q('[data-open]'))) { openStudent(b.getAttribute('data-open'), b.getAttribute('data-oa') || null); return; }
      if ((b = q('[data-strip]'))) { S.sid = b.getAttribute('data-strip'); renderBody(); return; }
      if (q('[data-prev]')) { stepStudent(-1); return; }
      if (q('[data-next]')) { stepStudent(1); return; }
      if ((b = q('[data-abulk]'))) {
        var g = S.catalog.filter(function (x) { return x.area === b.getAttribute('data-abulk'); })[0];
        setLevels(g.skills.map(function (sk) { return { sid: S.sid, key: sk.key, next: 'Mastered' }; }), 'همه‌ی مهارت‌هایِ «' + g.areaLabel + '» ← تسلط'); return;
      }
      if (q('[data-tlt]')) { S.talentOnly = !S.talentOnly; var tb = q('[data-tlt]'); tb.classList.toggle('on', S.talentOnly); tb.setAttribute('aria-pressed', S.talentOnly ? 'true' : 'false'); renderTimeline(); return; }
      var n;
      if ((b = q('[data-ca]'))) { n = noteOf(S.sid); n.area = n.area === b.getAttribute('data-ca') ? '' : b.getAttribute('data-ca'); Array.prototype.forEach.call(root.querySelectorAll('[data-ca]'), function (x) { var on = x.getAttribute('data-ca') === n.area; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); }); persistNote(S.sid); updateComposerBtn(); return; }
      if ((b = q('[data-cd]'))) { n = noteOf(S.sid); var d = +b.getAttribute('data-cd'); n.dur = n.dur === d ? 0 : d; Array.prototype.forEach.call(root.querySelectorAll('[data-cd]'), function (x) { var on = +x.getAttribute('data-cd') === n.dur; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); }); var di = qs('grDur'); if (di) di.value = ''; persistNote(S.sid); return; }
      if ((b = q('[data-ct]'))) { n = noteOf(S.sid); var tpl = NOTE_TPL[+b.getAttribute('data-ct')]; n.note = (String(n.note).trim() ? String(n.note).trim().replace(/[.،]$/, '') + '. ' : '') + tpl; var ta = qs('grNote'); if (ta) { ta.value = n.note; ta.focus(); } persistNote(S.sid); updateComposerBtn(); return; }
      if (q('[data-ctal]')) { n = noteOf(S.sid); n.talent = !n.talent; var tg = q('[data-ctal]'); tg.classList.toggle('on', n.talent); tg.setAttribute('aria-pressed', n.talent ? 'true' : 'false'); persistNote(S.sid); return; }
      if (q('[data-submit]')) { submitNote(); }
    });
    root.addEventListener('change', function (e) {
      var cb = e.target.closest && e.target.closest('[data-sel]'); if (cb) { S.sel[cb.getAttribute('data-sel')] = cb.checked; updateDerived(); }
    });
    var qt = null;
    root.addEventListener('input', function (e) {
      var t = e.target;
      if (t.id === 'grQ') { clearTimeout(qt); qt = setTimeout(function () { S.q = t.value; var pos = t.selectionStart; renderBody(); var again = qs('grQ'); if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (x) { /* ignore */ } } }, 160); return; }
      if (t.id === 'grNote') { noteOf(S.sid).note = t.value; persistNote(S.sid); updateComposerBtn(); return; }
      if (t.id === 'grDur') { var n = noteOf(S.sid); n.dur = Math.max(0, Math.min(300, Number(t.value) || 0)); Array.prototype.forEach.call(root.querySelectorAll('[data-cd]'), function (x) { var on = +x.getAttribute('data-cd') === n.dur; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); }); persistNote(S.sid); }
    });
    if (!S.keyBound) {
      S.keyBound = true;
      document.addEventListener('keydown', function (e) {
        var r = qs('gr3Root'); if (!r || !r.isConnected || S.tab !== 'student') return;
        var tag = (e.target && e.target.tagName) || ''; if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'ArrowLeft') { stepStudent(1); e.preventDefault(); } else if (e.key === 'ArrowRight') { stepStudent(-1); e.preventDefault(); }
      });
    }
  }
})();
