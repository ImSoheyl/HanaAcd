/* ==========================================================================
 *  panel-dailyreport.js — گزارشِ روزانه‌ی معلم (طراحیِ مجدد: «کارنامه‌ی روز»)
 *
 *  - باید بعد از panel.js لود شود. فقط برایِ نقشِ Teacher ROUTES.dailyreport را جایگزین می‌کند؛
 *    نقشِ Parent (و سایر نقش‌ها) همان رندرِ قبلیِ panel.js را می‌گیرند.
 *  - بک‌اند دست‌نخورده: همان فیلدهایِ mood / meal / activities / skillsNotes و
 *    همان endpointهایِ getMyClassDailyReportsForDate و saveDailyReportsBulk.
 *  - هر لمس فقط همان کارت و خلاصه را به‌روز می‌کند (بدونِ رندرِ دوباره‌ی کلِ صفحه → فوکوسِ متن نمی‌پرد).
 *  - گروهی: تیکِ «انتخابِ همه»، فعالیت/یادداشتِ گروهی، خلق/غذا برایِ انتخاب‌شده‌ها و «نویسنده‌ی هوشمند»
 *    که برایِ هر کودک متنی متفاوت می‌نویسد.
 *  - رشدِ دانش‌آموز: پس از ذخیره، از روی گزارش یادداشتِ رشد و مهارتِ «در حالِ تمرین» پیشنهاد می‌شود؛
 *    معلم می‌خواند، ویرایش می‌کند و «تایید» می‌زند (مدیر/مؤسس در نقشِ معلم هم همین را دارد).
 *  - پیش‌نویسِ خودکار: تغییراتِ ذخیره‌نشده در localStorage نگه‌داشته می‌شود (پس از رفرش بازیابی می‌شود).
 *    ذخیره‌ی سرور عمداً دستی است، چون هر ذخیره برایِ ولی اعلانِ لحظه‌ای می‌فرستد.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel;
  if (!H || !H.ROUTES) return;

  var api = H.api, STATE = H.STATE, toast = H.toast, esc = H.escapeHtml, fa = H.fa, qs = H.qs,
      avatarHtml = H.avatarHtml, emptyState = H.emptyState;
  var previous = H.ROUTES.dailyreport;

  /* ---------------- داده‌هایِ ثابت (کلیدها = همان کلیدهایِ بک‌اند) ---------------- */
  var MOODS = [
    { key: 'Happy', short: 'شاد',    label: 'شاد و سرحال', emoji: '😊', cls: 'm-happy' },
    { key: 'Calm',  short: 'آرام',   label: 'آرام',        emoji: '🙂', cls: 'm-calm' },
    { key: 'Tired', short: 'خسته',   label: 'خسته',        emoji: '😴', cls: 'm-tired' },
    { key: 'Upset', short: 'ناراحت', label: 'ناراحت',      emoji: '😕', cls: 'm-upset' },
    { key: 'Sick',  short: 'بیمار',  label: 'بی‌حال/بیمار', emoji: '🤒', cls: 'm-sick' }
  ];
  var MEALS = [
    { key: 'Full', short: 'کامل', label: 'کامل خورد' }, { key: 'Partial', short: 'تا حدی', label: 'تا حدی خورد' },
    { key: 'Little', short: 'کم', label: 'کم خورد' }, { key: 'None', short: 'نخورد', label: 'میل نکرد' }
  ];
  var PRESETS = [
    { id: 'great', emoji: '🌟', label: 'روزِ عالی',  set: { mood: 'Happy', meal: 'Full' } },
    { id: 'calm',  emoji: '🌿', label: 'آرام و معمولی', set: { mood: 'Calm',  meal: 'Full' } },
    { id: 'tired', emoji: '🥱', label: 'خسته و کم‌اشتها', set: { mood: 'Tired', meal: 'Partial' } }
  ];
  var DEF_ACTS = ['نقاشی', 'کاردستی', 'بازیِ گروهی', 'قصه‌خوانی', 'بازیِ آزاد در حیاط', 'زندگیِ عملی', 'مواد حسی', 'حروف و اعداد', 'موسیقی و شعر'];
  var SKILL_CHIPS = ['تمرکزِ خوب', 'همکاری با دوستان', 'مشارکتِ فعال', 'استقلال در کارها', 'پیشرفتِ چشمگیر', 'نیاز به تمرین', 'نیاز به توجهِ بیشتر'];
  var MOOD_BY = {}, MEAL_BY = {};
  MOODS.forEach(function (x) { MOOD_BY[x.key] = x; }); MEALS.forEach(function (x) { MEAL_BY[x.key] = x; });
  var FILTERS = [{ k: 'all', l: 'همه' }, { k: 'none', l: 'ثبت‌نشده' }, { k: 'dirty', l: 'ذخیره‌نشده' }, { k: 'saved', l: 'ثبت‌شده' }];
  var SEP = '، ';

  /* ---------------- ابزارها ---------------- */
  function svg(inner) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>'; }
  var IC = {
    left: svg('<path d="M15 6l-6 6 6 6"/>'), right: svg('<path d="M9 6l6 6-6 6"/>'),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.6-4.6"/>'), check: svg('<path d="M20 6L9 17l-5-5"/>'),
    note: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'), undo: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'), chev: svg('<path d="M6 9l6 6 6-6"/>')
  };
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function todayIso() { return isoOf(new Date()); }
  function shiftDay(iso, n) { var p = iso.split('-'); return isoOf(new Date(+p[0], +p[1] - 1, +p[2] + n)); }
  function weekday(iso) { try { var p = iso.split('-'); return new Intl.DateTimeFormat('fa-IR', { weekday: 'long' }).format(new Date(+p[0], +p[1] - 1, +p[2])); } catch (e) { return ''; } }
  function longDate(iso) { return window.HanaJ && window.HanaJ.long ? window.HanaJ.long(iso) : fa(iso); }
  function norm(s) { return String(s || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').toLowerCase().trim(); }
  function emptyEntry() { return { mood: '', meal: '', activities: '', skillsNotes: '', narrative: '', homeTip: '' }; }
  function cp(e) { e = e || {}; return { mood: e.mood || '', meal: e.meal || '', activities: e.activities || '', skillsNotes: e.skillsNotes || '', narrative: e.narrative || '', homeTip: e.homeTip || '' }; }
  function isEmpty(d) { return !d.mood && !d.meal && !String(d.activities).trim() && !String(d.skillsNotes).trim() && !String(d.narrative || '').trim(); }
  function same(a, b) { return a.mood === b.mood && a.meal === b.meal && String(a.activities).trim() === String(b.activities).trim() && String(a.skillsNotes).trim() === String(b.skillsNotes).trim() && String(a.narrative || '').trim() === String(b.narrative || '').trim() && String(a.homeTip || '').trim() === String(b.homeTip || '').trim(); }
  /** متنِ هوشمند فقط از «فعالیت» و «یادداشتِ مهارتی» ساخته می‌شود؛ خلق و غذا تنهایی متنِ کلیشه‌ای می‌دهند */
  function hasContent(id) { var d = S.draft[id]; return !!(d && (String(d.activities || '').trim() || String(d.skillsNotes || '').trim())); }
  function peekHtml(d) {
    var a = String(d.activities || '').trim(), k = String(d.skillsNotes || '').trim();
    return (a ? '<span class="pk-a">🎨 ' + esc(a) + '</span>' : '') + (k ? '<span class="pk-s">⭐ ' + esc(k) + '</span>' : '');
  }
  function tokens(t) { var seen = {}; return String(t || '').split(/\s*[،,\n]\s*/).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; }); }
  function toggleToken(text, tok) { var a = tokens(text), i = a.indexOf(tok); if (i > -1) a.splice(i, 1); else a.push(tok); return a.join(SEP); }
  function addToken(text, tok) { var a = tokens(text); if (a.indexOf(tok) < 0) a.push(tok); return a.join(SEP); }
  /** گزارش‌هایِ قدیمی که مورد تکراری دارند (باگِ یادداشتِ گروهی) هنگامِ بارگذاری پاک‌سازی می‌شوند؛ بقیه دست‌نخورده می‌مانند */
  function dedupeDraft(d) {
    ['activities', 'skillsNotes'].forEach(function (k) {
      var raw = String(d[k] || '').split(/\s*[،,\n]\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
      var u = tokens(d[k]); if (u.length < raw.length) d[k] = u.join(SEP);
    });
    return d;
  }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) { /* ignore */ } }

  /* ---------------- state ---------------- */
  var S = { date: todayIso(), q: '', filter: 'all', draft: {}, orig: {}, sel: {}, exp: {}, acts: {}, gnotes: {}, custom: [], saving: false, undo: null, undoTimer: null, seq: 0, view: null, cls: null, lsT: null };
  var RING = 2 * Math.PI * 50;

  function list() { return (S.cls && S.cls.students) || []; }
  function statusOf(id) {
    var d = S.draft[id] || emptyEntry(), o = S.orig[id];
    if (o) { if (same(d, o)) return 'saved'; return isEmpty(d) ? 'cleared' : 'dirty'; }
    return isEmpty(d) ? 'none' : 'dirty';
  }
  var STATUS_LABEL = { saved: 'ثبت‌شده', dirty: 'ذخیره‌نشده', none: 'ثبت‌نشده', cleared: 'خالی‌شده' };
  function dirtyIds() { return list().map(function (s) { return s.id; }).filter(function (id) { return statusOf(id) === 'dirty'; }); }
  function counts() {
    var c = { all: 0, none: 0, dirty: 0, saved: 0, cleared: 0 };
    list().forEach(function (s) { c.all += 1; c[statusOf(s.id)] += 1; });
    c.none += c.cleared;
    return c;
  }
  function selIds() { return Object.keys(S.sel).filter(function (k) { return S.sel[k]; }); }
  function matches(s) {
    var st = statusOf(s.id);
    if (S.filter === 'none' && st !== 'none' && st !== 'cleared') return false;
    if (S.filter === 'dirty' && st !== 'dirty') return false;
    if (S.filter === 'saved' && st !== 'saved') return false;
    var q = norm(S.q); return !q || norm(s.fullName).indexOf(q) > -1;
  }
  function lsKey() { return 'hana_dr_' + (S.cls ? S.cls.classId : '') + '_' + S.date; }

  /* ---------------- route ---------------- */
  H.ROUTES.dailyreport = function (view) {
    if (!STATE.session || STATE.session.role !== 'Teacher') { return previous ? previous(view) : undefined; }
    var c = STATE.myClass;
    if (!c || !c.classId) { view.innerHTML = emptyState('calendar', 'به کلاسی متصل نیستید', 'حسابِ شما هنوز به هیچ کلاسی اختصاص داده نشده.'); return; }
    S.view = view; S.cls = c;
    load();
  };

  function load() {
    var view = S.view, seq = ++S.seq;
    view.innerHTML = skeleton();
    api('teacher', 'getMyClassInfo', {}).then(function (fresh) {
      if (fresh && fresh.success) { STATE.myClass = fresh; S.cls = fresh; }
      return api('dailyReport', 'getMyClassDailyReportsForDate', { dateStr: S.date });
    }).then(function (res) {
      if (seq !== S.seq) return;
      var reps = (res && res.success && res.reports) || {};
      S.draft = {}; S.orig = {}; S.sel = {}; S.exp = {};
      list().forEach(function (s) { var r = reps[s.id]; S.orig[s.id] = r ? cp(r) : null; S.draft[s.id] = r ? dedupeDraft(cp(r)) : emptyEntry(); });
      var restored = restoreLocal();
      mount();
      if (restored) toast('پیش‌نویسِ ذخیره‌نشده‌ی ' + fa(restored) + ' دانش‌آموز بازیابی شد.', 'success');
    }).catch(function (err) {
      if (seq !== S.seq) return;
      view.innerHTML = emptyState('calendar', 'خطا در بارگذاری', (err && err.message) || '');
    });
  }

  function skeleton() {
    var t = ''; for (var i = 0; i < 6; i++) t += '<div class="drx-card drx-sk"><i></i><i></i><i></i></div>';
    return '<div class="drx"><div class="drx-head drx-sk"><i></i></div><div class="drx-grid">' + t + '</div></div>';
  }

  /* ---------------- پیش‌نویسِ خودکار ---------------- */
  function persistLocal() {
    clearTimeout(S.lsT);
    S.lsT = setTimeout(function () {
      var out = {};
      list().forEach(function (s) { var st = statusOf(s.id); if (st === 'dirty') out[s.id] = S.draft[s.id]; });
      lsSet(lsKey(), Object.keys(out).length ? JSON.stringify(out) : null);
    }, 350);
  }
  function restoreLocal() {
    var raw = lsGet(lsKey()), n = 0; if (!raw) return 0;
    try {
      var o = JSON.parse(raw);
      Object.keys(o || {}).forEach(function (id) {
        if (!S.draft[id]) return; var d = cp(o[id]); if (isEmpty(d)) return;
        if (S.orig[id] && same(d, S.orig[id])) return;
        S.draft[id] = dedupeDraft(d); n += 1;
      });
    } catch (e) { return 0; }
    return n;
  }

  /* ---------------- رندرِ کامل ---------------- */
  function mount() {
    var view = S.view; if (!view || !view.isConnected) return;
    var c = S.cls, d = S.date;

    var chips = FILTERS.map(function (f) {
      return '<button type="button" class="drx-chip' + (S.filter === f.k ? ' on' : '') + '" data-f="' + f.k + '" aria-pressed="' + (S.filter === f.k) + '">' + f.l + '<b data-fc="' + f.k + '">۰</b></button>';
    }).join('');

    var presets = PRESETS.map(function (p) {
      return '<button type="button" class="drx-preset" data-preset="' + p.id + '"><span class="e">' + p.emoji + '</span><span>' + p.label + '</span></button>';
    }).join('');

    view.innerHTML =
      '<div class="drx" id="drxRoot">' +
        '<header class="drx-head">' +
          '<div class="drx-title"><span class="drx-eyebrow">گزارشِ روزانه</span><h2>کلاسِ ' + esc(c.className) + '</h2></div>' +
          '<div class="drx-datebar">' +
            '<button type="button" class="drx-nav" data-shift="-1" aria-label="روزِ قبل">' + IC.right + '</button>' +
            '<div class="drx-date"><span class="drx-wd">' + esc(weekday(d)) + '</span><b>' + esc(longDate(d)) + '</b>' +
              '<input type="date" id="drxDate" value="' + d + '" class="drx-dateinp num-ltr" aria-label="تاریخِ گزارش"></div>' +
            '<button type="button" class="drx-nav" data-shift="1" aria-label="روزِ بعد">' + IC.left + '</button>' +
            '<button type="button" class="drx-today" id="drxToday">امروز</button>' +
          '</div>' +
        '</header>' +
        '<div class="drx-layout">' +
          '<section class="drx-main" aria-label="گزارشِ دانش‌آموزان">' +
            '<div class="drx-tools">' +
              '<label class="drx-search">' + IC.search + '<input type="search" id="drxQ" placeholder="جست‌وجوی نام…" value="' + esc(S.q) + '" autocomplete="off" aria-label="جست‌وجوی دانش‌آموز"></label>' +
              '<label class="drx-selall" title="انتخابِ همه‌ی دانش‌آموزانِ نمایش‌داده‌شده"><input type="checkbox" id="drxSelAllCb" aria-label="انتخابِ همه‌ی دانش‌آموزان"><span>انتخابِ همه</span><b id="drxSelCnt"></b></label>' +
              '<div class="drx-chips" role="group" aria-label="فیلترِ وضعیت">' + chips + '</div>' +
            '</div>' +
            '<div class="drx-grid" id="drxGrid"></div>' +
          '</section>' +
          '<aside class="drx-side" aria-label="خلاصه و ابزارهایِ سریع">' +
            '<div class="drx-prog">' +
              '<div class="drx-ringwrap"><svg viewBox="0 0 120 120" class="drx-ring" aria-hidden="true"><circle class="drx-track" cx="60" cy="60" r="50"/>' +
                '<circle class="drx-seg dirty" id="drxSegD" cx="60" cy="60" r="50" stroke-dasharray="0 ' + RING.toFixed(2) + '"/>' +
                '<circle class="drx-seg saved" id="drxSegS" cx="60" cy="60" r="50" stroke-dasharray="0 ' + RING.toFixed(2) + '"/></svg>' +
                '<div class="drx-ringtxt"><b id="drxDone">۰</b><span id="drxOf">از ۰</span></div></div>' +
              '<ul class="drx-legend"><li class="saved"><i></i>ثبت‌شده<b id="drxLs">۰</b></li><li class="dirty"><i></i>ذخیره‌نشده<b id="drxLd">۰</b></li><li class="none"><i></i>ثبت‌نشده<b id="drxLn">۰</b></li></ul>' +
            '</div>' +
            '<div class="drx-box"><div class="drx-boxhead"><b>اعمالِ سریع</b><span id="drxTarget"></span></div>' +
              '<div class="drx-tgl"><button type="button" class="drx-mini" id="drxSelUndone">انتخابِ ثبت‌نشده‌ها</button><button type="button" class="drx-mini" id="drxSelAll">همه</button><button type="button" class="drx-mini ghost" id="drxSelClear">لغو</button></div>' +
              '<div class="drx-presets">' + presets + '</div>' +
              '<div class="drx-mrow" role="group" aria-label="خلقِ هدف‌ها">' + MOODS.map(function (m) { return '<button type="button" class="drx-m sm ' + m.cls + '" data-bulk-mood="' + m.key + '" title="' + esc(m.label) + '" aria-label="' + esc(m.label) + '"><span class="e">' + m.emoji + '</span></button>'; }).join('') + '</div>' +
              '<div class="drx-bulkrow"><span class="drx-cl" title="تغذیه">🍽️</span><div class="drx-seg3" role="group" aria-label="تغذیه‌ی هدف‌ها">' + MEALS.map(function (x) { return '<button type="button" class="drx-c" data-bulk-meal="' + x.key + '" title="' + esc(x.label) + '">' + x.short + '</button>'; }).join('') + '</div></div>' +
            '</div>' +
            '<div class="drx-box"><div class="drx-boxhead"><b>✍️ فعالیت و یادداشتِ مهارتیِ گروهی</b></div>' +
              '<label class="drx-gl">فعالیت‌هایِ امروزِ کلاس</label>' +
              '<div class="drx-actchips" id="drxActs"></div>' +
              '<label class="drx-gl" for="drxActNote">✏️ فعالیتِ دیگر <small>(بنویسید؛ مثل یادداشت در متن می‌آید)</small></label>' +
              '<textarea id="drxActNote" class="drx-gnote" rows="2" maxlength="300" placeholder="مثلاً: آشپزی با خمیر، بازی با آب، تماشای کرم ابریشم…"></textarea>' +
              '<label class="drx-gl" for="drxGNote">📝 یادداشتِ مهارتی برایِ همه‌ی هدف‌ها <small>(پیام و رشدِ دانش‌آموز از روی آن ساخته می‌شود)</small></label>' +
              '<div class="drx-actchips" id="drxGChips"></div>' +
              '<textarea id="drxGNote" class="drx-gnote" rows="2" maxlength="400" placeholder="مثلاً: در کاردستیِ پاییزی خوب همکاری کردند و نوبت را رعایت کردند…"></textarea>' +
              '<button type="button" class="drx-act" id="drxApplyActs">' + IC.check + '<span>افزودن به گزارشِ هدف‌ها</span></button>' +
            '</div>' +
            '<div class="drx-box drx-smartbox"><div class="drx-boxhead"><b>✨ نویسنده‌ی هوشمند</b></div><p class="drx-sdesc">از <b>فعالیت‌هایِ امروز و یادداشتِ مهارتی</b> (و خلق و غذا) برایِ <b>هر کودک یک پیامِ متفاوت</b> و یک «پیشنهادِ امشب در خانه» می‌نویسد؛ هر فعالیت جمله‌ی اختصاصیِ خودش را دارد. بعد می‌توانید هر متن را ویرایش کنید.</p>' +
              '<label class="drx-ow"><input type="checkbox" id="drxSmartOw"> جایگزینِ پیام‌هایِ قبلی</label>' +
              '<button type="button" class="drx-act" id="drxSmartAll"><span id="drxSmartTxt">✨ بنویس برایِ همه</span></button></div>' +
            '<div class="drx-box drx-growbox"><div class="drx-boxhead"><b>🌱 رشدِ دانش‌آموز</b></div><p class="drx-sdesc">از روی گزارشِ ذخیره‌شده، یادداشتِ رشد و مهارت‌هایِ «در حالِ تمرین» پیشنهاد می‌شود. شما می‌خوانید، ویرایش می‌کنید و تایید می‌زنید.</p>' +
              '<button type="button" class="drx-act" id="drxGrowth"><span id="drxGrowthTxt">📈 پیشنهادِ رشد از گزارش‌ها</span></button></div>' +
            '<div class="drx-saveblock"><p class="drx-hint" id="drxHint"></p>' +
              '<button type="button" class="btn btn-primary drx-save" data-save>' + IC.check + '<span>ذخیره‌ی گزارش‌ها</span></button></div>' +
          '</aside>' +
        '</div>' +
        '<div class="drx-dock"><div id="drxUndoSlot"></div>' +
          '<div class="drx-savebar"><span id="drxBarTxt"></span><button type="button" class="btn btn-primary" data-save>' + IC.check + '<span>ذخیره</span></button></div></div>' +
        '<div class="drx-sr" id="drxLive" aria-live="polite"></div>' +
      '</div>';

    wire(); renderActChips(); renderGChips(); renderGrid(); updateAll();
  }

  /* ---------------- کارت ---------------- */
  function moodBtns(id, cur) {
    return MOODS.map(function (m) {
      var on = cur === m.key;
      return '<button type="button" class="drx-m ' + m.cls + (on ? ' on' : '') + '" data-mood="' + m.key + '" aria-pressed="' + on + '" aria-label="' + esc(m.label) + '" title="' + esc(m.label) + '"><span class="e">' + m.emoji + '</span><em>' + m.short + '</em></button>';
    }).join('');
  }
  function segBtns(arr, attr, cur) {
    return arr.map(function (x) {
      var on = cur === x.key;
      return '<button type="button" class="drx-c' + (on ? ' on' : '') + '" data-' + attr + '="' + x.key + '" aria-pressed="' + on + '" title="' + esc(x.label) + '">' + x.short + '</button>';
    }).join('');
  }
  function notesBody(id) {
    var d = S.draft[id];
    var acts = tokens(d.activities), skills = tokens(d.skillsNotes);
    var allActs = DEF_ACTS.concat(S.custom.filter(function (x) { return DEF_ACTS.indexOf(x) < 0; }));
    function chipRow(arr, attr, cur) { return arr.map(function (t) { return '<button type="button" class="drx-t' + (cur.indexOf(t) > -1 ? ' on' : '') + '" data-' + attr + '="' + esc(t) + '" aria-pressed="' + (cur.indexOf(t) > -1) + '">' + esc(t) + '</button>'; }).join(''); }
    return '<div class="drx-note"><label>فعالیت‌هایِ امروز</label><div class="drx-tchips" data-chips="act">' + chipRow(allActs, 'tact', acts) + '</div>' +
        '<textarea data-ta="activities" rows="2" placeholder="یا خودتان بنویسید…">' + esc(d.activities) + '</textarea></div>' +
      '<div class="drx-note"><label>یادداشتِ مهارتی (اختیاری)</label><div class="drx-tchips" data-chips="skill">' + chipRow(SKILL_CHIPS, 'tskill', skills) + '</div>' +
        '<textarea data-ta="skillsNotes" rows="2" placeholder="مشاهده‌ها و پیشرفتِ امروز…">' + esc(d.skillsNotes) + '</textarea></div>' +
      '<div class="drx-note drx-smart"><label>✨ پیامِ گرم برای ولی <small>ولی همین متن را می‌بیند</small></label>' +
        '<textarea data-ta="narrative" rows="3" maxlength="1200" placeholder="روی «بنویس برایم» بزنید تا از همین انتخاب‌ها یک متنِ گرم ساخته شود؛ یا خودتان بنویسید…">' + esc(d.narrative || '') + '</textarea>' +
        '<input type="text" data-ta="homeTip" maxlength="300" class="drx-tipinp" placeholder="🏡 پیشنهادِ امشب در خانه (اختیاری)" value="' + esc(d.homeTip || '') + '">' +
        '<div class="drx-sacts"><button type="button" class="drx-sm primary" data-smart>✨ بنویس برایم</button><button type="button" class="drx-sm" data-smart-again' + (d.narrative ? '' : ' hidden') + '>🔄 نسخه‌ی دیگر</button>' +
        (window.SpeechRecognition || window.webkitSpeechRecognition ? '<button type="button" class="drx-sm" data-mic>🎤 بگویید</button>' : '') + '</div></div>';
  }
  function cardHtml(s) {
    var id = s.id, d = S.draft[id], st = statusOf(id), exp = !!S.exp[id], sel = !!S.sel[id], hasNote = !!(String(d.activities).trim() || String(d.skillsNotes).trim() || String(d.narrative || '').trim());
    return '<article class="drx-card" data-sid="' + esc(id) + '" data-s="' + st + '"' + (sel ? ' data-sel="1"' : '') + '>' +
      '<div class="drx-who">' +
        '<label class="drx-sel"><input type="checkbox" data-sel' + (sel ? ' checked' : '') + ' aria-label="انتخابِ ' + esc(s.fullName) + '"></label>' +
        '<span class="drx-av">' + avatarHtml(s.fullName, s.imageUrl, 'sm') + '</span>' +
        '<span class="drx-name">' + esc(s.fullName) + '</span>' +
        '<span class="drx-tag" data-tag>' + STATUS_LABEL[st] + '</span>' +
      '</div>' +
      '<div class="drx-mrow" role="group" aria-label="خلق و خو">' + moodBtns(id, d.mood) + '</div>' +
      '<div class="drx-crow"><span class="drx-cl" title="تغذیه">🍽️</span><div class="drx-seg3" role="group" aria-label="تغذیه">' + segBtns(MEALS, 'meal', d.meal) + '</div></div>' +
      '<div class="drx-foot">' +
        '<button type="button" class="drx-more' + (exp ? ' open' : '') + '" data-toggle aria-expanded="' + exp + '">' + IC.note + '<span>فعالیت و یادداشت</span><i class="dot' + (hasNote ? ' on' : '') + '"></i>' + IC.chev + '</button>' +
        '<button type="button" class="drx-revert" data-revert aria-label="بازگردانی" title="بازگردانی"' + (st === 'dirty' || st === 'cleared' ? '' : ' hidden') + '>' + IC.undo + '</button>' +
      '</div>' +
      '<div class="drx-peek" data-peek' + (peekHtml(d) && !exp ? '' : ' hidden') + '>' + peekHtml(d) + '</div>' +
      '<div class="drx-notes"' + (exp ? '' : ' hidden') + '>' + (exp ? notesBody(id) : '') + '</div>' +
    '</article>';
  }
  function renderGrid() {
    var grid = qs('drxGrid'); if (!grid) return;
    var vis = list().filter(matches);
    if (!list().length) { grid.innerHTML = '<div class="drx-empty">هنوز دانش‌آموزی به این کلاس اضافه نشده است</div>'; syncSelAll(); return; }
    if (!vis.length) { grid.innerHTML = '<div class="drx-empty">' + (S.filter === 'none' && !S.q ? '🎉 برایِ همه‌ی دانش‌آموزان گزارش نوشته شده' : 'موردی پیدا نشد') + '</div>'; syncSelAll(); return; }
    grid.innerHTML = vis.map(cardHtml).join('');
    syncSelAll();
  }
  /** تیکِ «انتخابِ همه»: وضعیتِ سه‌حالته نسبت به کارت‌هایِ نمایش‌داده‌شده (با فیلتر/جست‌وجو) */
  function syncSelAll() {
    var cb = qs('drxSelAllCb'); if (!cb) return;
    var vis = list().filter(matches), n = vis.filter(function (s) { return S.sel[s.id]; }).length;
    cb.checked = vis.length > 0 && n === vis.length; cb.indeterminate = n > 0 && n < vis.length; cb.disabled = !vis.length;
    var total = selIds().length; setText('drxSelCnt', total ? fa(total) + ' انتخاب' : '');
  }
  function cardEl(id) { return document.querySelector('.drx-card[data-sid="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); }

  function updateCard(id, opts) {
    var card = cardEl(id); if (!card) return;
    opts = opts || {};
    var d = S.draft[id], st = statusOf(id);
    card.setAttribute('data-s', st);
    if (S.sel[id]) card.setAttribute('data-sel', '1'); else card.removeAttribute('data-sel');
    var cb = card.querySelector('[data-sel]'); if (cb) cb.checked = !!S.sel[id];
    function mark(sel, attr, val) {
      Array.prototype.forEach.call(card.querySelectorAll(sel), function (b) { var on = b.getAttribute(attr) === val; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    }
    mark('.drx-m', 'data-mood', d.mood); mark('[data-meal]', 'data-meal', d.meal);
    var tag = card.querySelector('[data-tag]'); if (tag) tag.textContent = STATUS_LABEL[st];
    var rv = card.querySelector('[data-revert]'); if (rv) rv.hidden = !(st === 'dirty' || st === 'cleared');
    var pk = card.querySelector('[data-peek]'); if (pk) { var ph = peekHtml(d); pk.innerHTML = ph; pk.hidden = !ph || !!S.exp[id]; }
    var dot = card.querySelector('.drx-more .dot'); if (dot) dot.classList.toggle('on', !!(String(d.activities).trim() || String(d.skillsNotes).trim() || String(d.narrative || '').trim()));
    if (!opts.keepNotes && S.exp[id]) {
      var nb = card.querySelector('.drx-notes'); if (nb) { nb.hidden = false; nb.innerHTML = notesBody(id); }
    } else if (opts.keepNotes && S.exp[id]) {
      syncTokenChips(card, d);
    }
    if (opts.pop) { card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop'); }
    // کارتی که دیگر با فیلتر نمی‌خواند نرم محو می‌شود
    var stu = list().filter(function (s) { return s.id === id; })[0];
    if (stu && !matches(stu)) {
      card.classList.add('leave');
      setTimeout(function () {
        if (card.parentNode && !matches(stu)) { card.remove(); var g = qs('drxGrid'); if (g && !g.children.length) renderGrid(); } else card.classList.remove('leave');
      }, 260);
    }
  }
  function syncTokenChips(card, d) {
    var a = tokens(d.activities), k = tokens(d.skillsNotes);
    Array.prototype.forEach.call(card.querySelectorAll('[data-tact]'), function (b) { var on = a.indexOf(b.getAttribute('data-tact')) > -1; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    Array.prototype.forEach.call(card.querySelectorAll('[data-tskill]'), function (b) { var on = k.indexOf(b.getAttribute('data-tskill')) > -1; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  }

  /* ---------------- ستونِ کناری ---------------- */
  function renderActChips() {
    var box = qs('drxActs'); if (!box) return;
    var all = DEF_ACTS.concat(S.custom.filter(function (x) { return DEF_ACTS.indexOf(x) < 0; }));
    box.innerHTML = all.map(function (t) { return '<button type="button" class="drx-t' + (S.acts[t] ? ' on' : '') + '" data-aday="' + esc(t) + '" aria-pressed="' + !!S.acts[t] + '">' + esc(t) + '</button>'; }).join('');
  }
  function renderGChips() {
    var box = qs('drxGChips'); if (!box) return;
    box.innerHTML = SKILL_CHIPS.map(function (t) { return '<button type="button" class="drx-t' + (S.gnotes[t] ? ' on' : '') + '" data-gnote="' + esc(t) + '" aria-pressed="' + !!S.gnotes[t] + '">' + esc(t) + '</button>'; }).join('');
  }
  function actNoteText() { var el = qs('drxActNote'); return el ? String(el.value || '').replace(/\s+/g, ' ').trim() : ''; }
  function gNoteText() { var el = qs('drxGNote'); return el ? String(el.value || '').trim() : ''; }
  function groupPending() { return Object.keys(S.acts).some(function (k) { return S.acts[k]; }) || Object.keys(S.gnotes).some(function (k) { return S.gnotes[k]; }) || !!gNoteText() || !!actNoteText(); }
  /** افزودنِ فعالیت‌ها و یادداشتِ گروهی به گزارشِ دانش‌آموزانِ داده‌شده (idempotent: تکراری اضافه نمی‌شود) */
  function applyGroupTo(ids) {
    var acts = Object.keys(S.acts).filter(function (k) { return S.acts[k]; }), notes = Object.keys(S.gnotes).filter(function (k) { return S.gnotes[k]; }), free = gNoteText(), freeAct = actNoteText();
    ids.forEach(function (id) {
      var d = S.draft[id];
      acts.forEach(function (c) { d.activities = addToken(d.activities, c); });
      notes.forEach(function (c) { d.skillsNotes = addToken(d.skillsNotes, c); });
      if (freeAct) { tokens(freeAct).forEach(function (t) { d.activities = addToken(d.activities, t); }); }
      if (free) { tokens(free).forEach(function (t) { d.skillsNotes = addToken(d.skillsNotes, t); }); }
    });
  }
  function setText(id, t) { var el = qs(id); if (el && el.textContent !== t) el.textContent = t; }
  function targets() {
    var sel = selIds();
    if (sel.length) return { ids: sel, label: fa(sel.length) + ' انتخاب‌شده', kind: 'sel' };
    var none = list().filter(function (s) { return statusOf(s.id) === 'none'; }).map(function (s) { return s.id; });
    return { ids: none, label: none.length ? fa(none.length) + ' نفرِ ثبت‌نشده' : 'هدفی نیست', kind: 'none' };
  }
  function updateAll() {
    var c = counts(), total = c.all, dirty = c.dirty;
    FILTERS.forEach(function (f) { var el = document.querySelector('[data-fc="' + f.k + '"]'); if (el) el.textContent = fa(c[f.k]); });
    var sLen = total ? c.saved / total * RING : 0, dLen = total ? c.dirty / total * RING : 0;
    var sg = qs('drxSegS'), dg = qs('drxSegD');
    if (sg) { sg.setAttribute('stroke-dasharray', sLen.toFixed(2) + ' ' + (RING - sLen).toFixed(2)); sg.setAttribute('stroke-dashoffset', '0'); }
    if (dg) { dg.setAttribute('stroke-dasharray', dLen.toFixed(2) + ' ' + (RING - dLen).toFixed(2)); dg.setAttribute('stroke-dashoffset', (-sLen).toFixed(2)); }
    setText('drxDone', fa(c.saved)); setText('drxOf', 'از ' + fa(total));
    setText('drxLs', fa(c.saved)); setText('drxLd', fa(c.dirty)); setText('drxLn', fa(c.none));
    var tg = targets(); setText('drxTarget', 'هدف: ' + tg.label);
    Array.prototype.forEach.call(document.querySelectorAll('.drx-preset, [data-bulk-mood]'), function (b) { b.disabled = !tg.ids.length; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-bulk-meal]'), function (b) { b.disabled = !tg.ids.length; });
    var ap = qs('drxApplyActs'); if (ap) ap.disabled = !tg.ids.length || !groupPending();
    var sel = selIds(), withData = allWithData().length;
    setText('drxSmartTxt', sel.length ? '✨ بنویس برایِ ' + fa(sel.length) + ' انتخاب‌شده' : (groupPending() && tg.ids.length ? '✨ اعمال و بنویس برایِ ' + fa(tg.ids.length) + ' نفر' : '✨ بنویس برایِ ' + fa(withData) + ' نفر'));
    var sb = qs('drxSmartAll'); if (sb) sb.disabled = !sel.length && !withData && !(groupPending() && tg.ids.length);
    var gids = growthTargets(); setText('drxGrowthTxt', gids.length ? '📈 پیشنهادِ رشد برایِ ' + fa(gids.length) + ' نفر' : '📈 پیشنهادِ رشد از گزارش‌ها');
    var gb = qs('drxGrowth'); if (gb) gb.disabled = !gids.length;
    syncSelAll();
    var clr = qs('drxSelClear'); if (clr) clr.disabled = !selIds().length;
    var hint = !total ? '' : (dirty ? fa(dirty) + ' گزارشِ ذخیره‌نشده' + (c.none ? ' · ' + fa(c.none) + ' نفر بدونِ گزارش' : '')
      : c.none ? fa(c.none) + ' نفر هنوز گزارش ندارند' : 'گزارشِ همه‌ی ' + fa(total) + ' نفر ثبت شده ✓');
    setText('drxHint', hint); setText('drxBarTxt', hint);
    var root = qs('drxRoot'); if (root) { root.classList.toggle('is-dirty', !!dirty); root.classList.toggle('is-done', total > 0 && !dirty && !c.none); }
    Array.prototype.forEach.call(document.querySelectorAll('[data-save]'), function (b) { b.disabled = !dirty || S.saving; b.classList.toggle('busy', S.saving); });
    clearTimeout(updateAll._t); updateAll._t = setTimeout(function () { var el = qs('drxLive'); if (el) el.textContent = fa(c.saved) + ' از ' + fa(total) + ' گزارش ثبت شده'; }, 500);
  }

  /* ---------------- عملیات ---------------- */
  function touch(id, fn, opts) { fn(S.draft[id]); updateCard(id, opts || { pop: true }); updateAll(); persistLocal(); }
  function snapshot(label) {
    var snap = {}; Object.keys(S.draft).forEach(function (k) { snap[k] = cp(S.draft[k]); });
    S.undo = { prev: snap, label: label }; showUndo();
  }
  function showUndo() {
    var slot = qs('drxUndoSlot'); if (!slot || !S.undo) return;
    slot.innerHTML = '<div class="drx-undo" role="status"><span>' + esc(S.undo.label) + '</span><button type="button" id="drxUndoBtn">بازگردانی</button></div>';
    qs('drxUndoBtn').addEventListener('click', function () {
      if (!S.undo) return; Object.keys(S.undo.prev).forEach(function (k) { S.draft[k] = cp(S.undo.prev[k]); });
      hideUndo(); renderGrid(); updateAll(); persistLocal();
    });
    clearTimeout(S.undoTimer); S.undoTimer = setTimeout(hideUndo, 7000);
  }
  function hideUndo() { S.undo = null; clearTimeout(S.undoTimer); var slot = qs('drxUndoSlot'); if (slot) slot.innerHTML = ''; }

  function applyToTargets(label, fn) {
    var tg = targets(); if (!tg.ids.length) return;
    snapshot(label + ' — ' + fa(tg.ids.length) + ' نفر');
    tg.ids.forEach(function (id) { fn(S.draft[id]); });
    renderGrid(); updateAll(); persistLocal();
  }

  function changeDate(iso) {
    if (!iso || iso === S.date) return;
    if (dirtyIds().length && !window.confirm('گزارش‌هایِ ذخیره‌نشده‌ی این روز به‌صورتِ پیش‌نویس نگه داشته می‌شود. به روزِ دیگر بروید؟')) {
      var inp = qs('drxDate'); if (inp) inp.value = S.date; return;
    }
    clearTimeout(S.lsT);
    // پیش‌نویسِ همین روز را همین حالا بنویس تا هنگامِ برگشت بازیابی شود
    var out = {}; list().forEach(function (s) { if (statusOf(s.id) === 'dirty') out[s.id] = S.draft[s.id]; });
    lsSet(lsKey(), Object.keys(out).length ? JSON.stringify(out) : null);
    hideUndo(); S.date = iso; S.filter = 'all'; load();
  }

  function save() {
    if (S.saving) return;
    var ids = dirtyIds(); if (!ids.length) return;
    var dateStr = S.date, sent = {};
    var entries = ids.map(function (id) { sent[id] = cp(S.draft[id]); return { studentId: id, form: sent[id] }; });
    S.saving = true; updateAll();
    api('dailyReport', 'saveDailyReportsBulk', { dateStr: dateStr, entries: entries }).then(function (res) {
      S.saving = false;
      if (!(res && res.success)) { toast((res && res.message) || 'خطا در ذخیره', 'error'); updateAll(); return; }
      toast(res.message || 'ذخیره شد', 'success');
      hideUndo(); lsSet(lsKey(), null);
      // همگام‌سازی با سرور: ردیف‌هایِ واقعاً ذخیره‌شده، «ثبت‌شده» می‌شوند
      return api('dailyReport', 'getMyClassDailyReportsForDate', { dateStr: dateStr }).then(function (r2) {
        if (dateStr !== S.date) return;
        var reps = (r2 && r2.success && r2.reports) || {};
        list().forEach(function (s) {
          var r = reps[s.id]; S.orig[s.id] = r ? cp(r) : null;
          if (sent[s.id] && r) S.draft[s.id] = cp(r);
        });
        renderGrid(); updateAll(); persistLocal();
        showGrowthCta(ids.filter(function (id) { return !!S.orig[id]; }));
      });
    }).catch(function (err) { S.saving = false; toast((err && err.message) || 'خطا در ارتباط با سرور', 'error'); updateAll(); });
  }

  /* ---------------- رویدادها ---------------- */
  function wire() {
    var root = qs('drxRoot');
    root.addEventListener('click', function (e) {
      var t = e.target, q = function (s) { return t.closest ? t.closest(s) : null; };
      var card = q('.drx-card'), id = card ? card.getAttribute('data-sid') : null, b;

      if (card && id) {
        if ((b = q('[data-smart]')) || (b = q('[data-smart-again]'))) { smartFor([id], true, b.hasAttribute('data-smart-again')); return; }
        if ((b = q('[data-mic]'))) { dictate(id, b); return; }
        if ((b = q('.drx-m'))) { var mk = b.getAttribute('data-mood'); touch(id, function (d) { d.mood = d.mood === mk ? '' : mk; }); return; }
        if ((b = q('[data-meal]'))) { var ml = b.getAttribute('data-meal'); touch(id, function (d) { d.meal = d.meal === ml ? '' : ml; }); return; }
        if ((b = q('[data-tact]'))) { var ta = b.getAttribute('data-tact'); touch(id, function (d) { d.activities = toggleToken(d.activities, ta); }, { keepNotes: true }); var a1 = card.querySelector('[data-ta="activities"]'); if (a1) a1.value = S.draft[id].activities; return; }
        if ((b = q('[data-tskill]'))) { var tk = b.getAttribute('data-tskill'); touch(id, function (d) { d.skillsNotes = toggleToken(d.skillsNotes, tk); }, { keepNotes: true }); var a2 = card.querySelector('[data-ta="skillsNotes"]'); if (a2) a2.value = S.draft[id].skillsNotes; return; }
        if (q('[data-toggle]')) {
          S.exp[id] = !S.exp[id];
          var nb = card.querySelector('.drx-notes'), mb = card.querySelector('.drx-more');
          nb.hidden = !S.exp[id]; nb.innerHTML = S.exp[id] ? notesBody(id) : '';
          var pk2 = card.querySelector('[data-peek]'); if (pk2) pk2.hidden = !!S.exp[id] || !peekHtml(S.draft[id]);
          mb.classList.toggle('open', !!S.exp[id]); mb.setAttribute('aria-expanded', S.exp[id] ? 'true' : 'false');
          if (S.exp[id]) { var f = nb.querySelector('textarea'); if (f && !String(S.draft[id].activities).trim()) { /* فوکوسِ خودکار نمی‌دهیم: صفحه‌کلیدِ موبایل ناخواسته باز نشود */ } }
          return;
        }
        if (q('[data-revert]')) { S.draft[id] = S.orig[id] ? cp(S.orig[id]) : emptyEntry(); updateCard(id, { pop: true }); updateAll(); persistLocal(); return; }
        return;
      }
      if ((b = q('.drx-chip'))) {
        S.filter = b.getAttribute('data-f');
        Array.prototype.forEach.call(root.querySelectorAll('.drx-chip'), function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        renderGrid(); return;
      }
      if ((b = q('[data-shift]'))) { changeDate(shiftDay(S.date, +b.getAttribute('data-shift'))); return; }
      if ((b = q('[data-preset]'))) {
        var p = PRESETS.filter(function (x) { return x.id === b.getAttribute('data-preset'); })[0];
        applyToTargets(p.label, function (d) { d.mood = p.set.mood; d.meal = p.set.meal; }); return;
      }
      if ((b = q('[data-bulk-mood]'))) { var bm = b.getAttribute('data-bulk-mood'); applyToTargets('خلق: ' + MOOD_BY[bm].label, function (d) { d.mood = bm; }); return; }
      if ((b = q('[data-bulk-meal]'))) { var bml = b.getAttribute('data-bulk-meal'); applyToTargets('تغذیه: ' + MEAL_BY[bml].label, function (d) { d.meal = bml; }); return; }
      if ((b = q('[data-gnote]'))) { var gn = b.getAttribute('data-gnote'); S.gnotes[gn] = !S.gnotes[gn]; b.classList.toggle('on', !!S.gnotes[gn]); b.setAttribute('aria-pressed', S.gnotes[gn] ? 'true' : 'false'); updateAll(); return; }
      if ((b = q('[data-aday]'))) { var at = b.getAttribute('data-aday'); S.acts[at] = !S.acts[at]; b.classList.toggle('on', !!S.acts[at]); b.setAttribute('aria-pressed', S.acts[at] ? 'true' : 'false'); updateAll(); return; }
      if (q('#drxApplyActs')) { applyGroupBtn(); return; }
      if (q('#drxGrowth')) { openGrowth(growthTargets()); return; }
      if (q('#drxSmartAll')) { smartAllClick(); return; }
      if (q('#drxSelUndone')) { list().forEach(function (s) { var st = statusOf(s.id); S.sel[s.id] = (st === 'none'); }); syncSel(); return; }
      if (q('#drxSelAll')) { var vis0 = list().filter(matches), all = vis0.some(function (s) { return !S.sel[s.id]; }); vis0.forEach(function (s) { S.sel[s.id] = all; }); syncSel(); return; }
      if (q('#drxSelClear')) { S.sel = {}; syncSel(); return; }
      if (q('[data-save]')) { save(); }
    });
    root.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'drxSelAllCb') { var on = e.target.checked; list().filter(matches).forEach(function (s) { S.sel[s.id] = on; }); syncSel(); return; }
      var cb = e.target.closest && e.target.closest('[data-sel]');
      if (cb) { var card = cb.closest('.drx-card'), id = card.getAttribute('data-sid'); S.sel[id] = cb.checked; if (cb.checked) card.setAttribute('data-sel', '1'); else card.removeAttribute('data-sel'); updateAll(); }
    });
    root.addEventListener('input', function (e) {
      if (e.target && (e.target.id === 'drxGNote' || e.target.id === 'drxActNote')) { updateAll(); return; }
      var ta = e.target.closest && e.target.closest('[data-ta]'); if (!ta) return;
      var card = ta.closest('.drx-card'), id = card.getAttribute('data-sid');
      S.draft[id][ta.getAttribute('data-ta')] = ta.value;
      updateCard(id, { keepNotes: true }); updateAll(); persistLocal();
    });
    qs('drxToday').addEventListener('click', function () { changeDate(todayIso()); });
    qs('drxDate').addEventListener('change', function (e) { changeDate(e.target.value); });
    var qi = qs('drxQ'), t = null;
    qi.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { S.q = qi.value; renderGrid(); }, 120); });
  }
  function syncSel() {
    list().forEach(function (s) { var card = cardEl(s.id); if (!card) return; var on = !!S.sel[s.id]; if (on) card.setAttribute('data-sel', '1'); else card.removeAttribute('data-sel'); var cb = card.querySelector('[data-sel]'); if (cb) cb.checked = on; });
    updateAll();
  }
  /* ---------- نویسنده‌ی هوشمند ---------- */
  /** هدف‌های نویسنده: انتخاب‌شده‌ها؛ وگرنه همه‌ی کودکانی که چیزی برایشان زده شده */
  function allWithData() { var sel = selIds(); if (sel.length) return sel; return list().map(function (x) { return x.id; }).filter(hasContent); }
  function applyGroupBtn() {
    var tg = targets(); if (!tg.ids.length || !groupPending()) return;
    snapshot('فعالیت و یادداشتِ گروهی — ' + fa(tg.ids.length) + ' نفر');
    applyGroupTo(tg.ids);
    renderGrid(); updateAll(); persistLocal();
  }
  /** یک دکمه: اگر فعالیت/یادداشتِ گروهی زده شده اول به هدف‌ها اعمال می‌شود، بعد برایِ هر کودک متنِ جداگانه نوشته می‌شود */
  function smartAllClick() {
    var ow = !!qs('drxSmartOw').checked, sel = selIds(), ids;
    if (sel.length) { ids = sel; if (groupPending()) { snapshot('فعالیت و یادداشتِ گروهی — ' + fa(ids.length) + ' نفر'); applyGroupTo(ids); renderGrid(); persistLocal(); } }
    else if (groupPending() && targets().ids.length) { ids = targets().ids; snapshot('فعالیت و یادداشتِ گروهی — ' + fa(ids.length) + ' نفر'); applyGroupTo(ids); renderGrid(); persistLocal(); }
    else ids = allWithData();
    updateAll();
    smartFor(ids, ow, false);
  }
  var variantN = 0;
  function smartFor(ids, overwrite, again) {
    ids = (ids || []).filter(Boolean);
    var missing = ids.filter(function (id) { return !hasContent(id); }).length;
    var entries = ids.filter(hasContent).map(function (id) { var d = S.draft[id]; return { studentId: id, mood: d.mood, meal: d.meal, activities: d.activities, skillsNotes: d.skillsNotes }; });
    if (!entries.length) return toast('اول «فعالیت‌هایِ امروز» یا «یادداشتِ مهارتی» را انتخاب کنید (برایِ همه از ستونِ کناری، یا برایِ هر کودک از «فعالیت و یادداشت»)؛ متن از روی آن ساخته می‌شود.', 'error');
    if (again) variantN++;
    var btn = qs('drxSmartAll'); if (btn && ids.length > 1) btn.disabled = true;
    api('dailyReport', 'composeSmartReports', { dateStr: S.date, entries: entries, variant: variantN }).then(function (res) {
      if (btn) btn.disabled = false;
      if (!res.success) return toast(res.message || 'ساخته نشد', 'error');
      var n = 0;
      (res.results || []).forEach(function (r) {
        var d = S.draft[r.studentId]; if (!d) return;
        if (!overwrite && String(d.narrative || '').trim()) return;
        touch(r.studentId, function (x) { x.narrative = r.text; x.homeTip = r.tip; }, { pop: true }); n++;
      });
      toast(n ? ('متنِ ' + fa(n) + ' کودک نوشته شد' + (res.ai ? ' (با هوش مصنوعی ✨)' : '') + (missing ? ' — ' + fa(missing) + ' نفر بدونِ فعالیت/یادداشت رد شدند' : '') + '؛ بخوانید و «ذخیره» بزنید.') : (overwrite ? 'متنی برای این کودک(ها) ساخته نشد؛ دوباره امتحان کنید.' : 'همه‌ی پیام‌ها قبلاً نوشته شده؛ گزینه‌ی «جایگزینِ پیام‌های قبلی» را تیک بزنید.'), n ? 'success' : 'error');
    }).catch(function (e) { if (btn) btn.disabled = false; toast((e && e.message) || 'خطا', 'error'); });
  }
  var rec = null;
  function dictate(id, btn) {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
    if (rec) { try { rec.stop(); } catch (e) { /* */ } return; }
    rec = new SR(); rec.lang = 'fa-IR'; rec.interimResults = false;
    btn.classList.add('on'); btn.textContent = '⏺ در حال گوش دادن…';
    rec.onresult = function (ev) { var t = ev.results[0][0].transcript; touch(id, function (d) { d.narrative = (d.narrative ? d.narrative + ' ' : '') + t; }, {}); };
    rec.onerror = function () { toast('دیکته‌ی صوتی در دسترس نبود.', 'error'); };
    rec.onend = function () { rec = null; btn.classList.remove('on'); btn.textContent = '🎤 بگویید'; };
    try { rec.start(); } catch (e) { rec = null; }
  }

  /* ---------- رشدِ دانش‌آموز از روی گزارش (پیشنهاد ← تایید ← ثبت) ---------- */
  var AREA_EMOJI = { PracticalLife: '🧺', Sensorial: '✋', Math: '🔢', Language: '🗣️', Culture: '🌍' };
  var AREA_ORDER = ['PracticalLife', 'Sensorial', 'Math', 'Language', 'Culture'];
  var AREA_FA = { PracticalLife: 'زندگی عملی', Sensorial: 'حسی', Math: 'ریاضی', Language: 'زبان', Culture: 'فرهنگ و علوم' };
  var G = { date: '', data: [], busy: false };
  /** هدفِ رشد: انتخاب‌شده‌هایی که گزارشِ ذخیره‌شده دارند؛ وگرنه همه‌ی دانش‌آموزانِ دارایِ گزارشِ ذخیره‌شده */
  function growthTargets() {
    var sel = selIds();
    var pool = sel.length ? sel : list().map(function (x) { return x.id; });
    return pool.filter(function (id) { return !!S.orig[id]; });
  }
  function growthModalBody() {
    var cards = G.data.map(function (sg, si) {
      var ents = sg.entries.map(function (en, ei) {
        var opts = '<option value=""' + (!en.area ? ' selected' : '') + '>یادداشتِ کلی</option>' + AREA_ORDER.map(function (a) { return '<option value="' + a + '"' + (en.area === a ? ' selected' : '') + '>' + AREA_EMOJI[a] + ' ' + AREA_FA[a] + '</option>'; }).join('');
        return '<div class="drg-en" data-ei="' + ei + '"><div class="drg-enh"><select data-area aria-label="حوزه">' + opts + '</select>' +
          '<button type="button" class="drg-tal' + (en.isTalentNote ? ' on' : '') + '" data-tal aria-pressed="' + !!en.isTalentNote + '" title="نشانه‌ی استعداد/علاقه‌ی خاص">⭐ استعداد</button>' +
          (en.exists ? '<span class="drg-ex">قبلاً ثبت شده؛ با تایید به‌روز می‌شود</span>' : '') + '</div>' +
          '<textarea data-note rows="2" maxlength="2000" aria-label="متنِ یادداشتِ رشد">' + esc(en.note) + '</textarea></div>';
      }).join('');
      var sks = sg.skills.length ? '<div class="drg-sk"><span>ارتقای مهارت به «در حالِ تمرین»:</span>' + sg.skills.map(function (k) {
        return '<label class="drg-sch"><input type="checkbox" data-sk value="' + esc(k.skillKey) + '" checked><span>' + esc(k.label) + '<small>' + esc(k.areaLabel) + '</small></span></label>';
      }).join('') + '</div>' : '';
      return '<section class="drg-card" data-si="' + si + '"><header class="drg-ch"><label class="drg-inc"><input type="checkbox" data-inc checked aria-label="ثبتِ رشدِ ' + esc(sg.name) + '"><span class="drg-av">' + avatarHtml(sg.name, sg.imageUrl, 'sm') + '</span><b>' + esc(sg.name) + '</b></label></header>' + ents + sks + '</section>';
    }).join('');
    var skipped = G.skipped && G.skipped.length ? '<p class="drg-skip">بدونِ پیشنهاد: ' + G.skipped.map(function (x) { return esc(x.name); }).join('، ') + ' — فعالیت یا یادداشتِ مهارتی در گزارششان نیست.</p>' : '';
    return '<div class="drg"><div class="drg-top"><label class="drg-all"><input type="checkbox" id="drgAll" checked> همه</label><span id="drgCnt"></span></div>' +
      '<p class="drg-note">متن‌ها فقط پیشنهادند؛ هر کدام را بخوانید و در صورتِ نیاز ویرایش کنید. مهارت‌ها فقط تا «در حالِ تمرین» ارتقا می‌یابند و «تسلط» را خودتان ثبت می‌کنید.</p>' +
      '<div class="drg-list">' + cards + '</div>' + skipped +
      '<div class="drg-foot"><button type="button" class="btn btn-primary" id="drgApply">' + IC.check + '<span>تایید و ثبت در رشد</span></button><button type="button" class="btn btn-soft" data-close-modal>بعداً</button></div></div>';
  }
  function growthCount() {
    var n = document.querySelectorAll('#activeModal .drg-card [data-inc]:checked').length;
    var c = qs('drgCnt'); if (c) c.textContent = fa(n) + ' از ' + fa(G.data.length) + ' دانش‌آموز انتخاب شده';
    var ap = qs('drgApply'); if (ap) ap.disabled = !n || G.busy;
    var all = qs('drgAll'); if (all) { var t = document.querySelectorAll('#activeModal .drg-card [data-inc]').length; all.checked = n === t && t > 0; all.indeterminate = n > 0 && n < t; }
  }
  function openGrowth(ids) {
    ids = (ids || []).filter(Boolean);
    if (!ids.length) return toast('اول گزارش را ذخیره کنید؛ پیشنهادِ رشد از روی گزارشِ ذخیره‌شده ساخته می‌شود.', 'error');
    var unsaved = ids.filter(function (id) { return statusOf(id) === 'dirty'; });
    if (unsaved.length) toast('برایِ ' + fa(unsaved.length) + ' نفر تغییراتِ ذخیره‌نشده هست؛ پیشنهاد از آخرین گزارشِ ذخیره‌شده ساخته می‌شود.', 'error');
    G.date = S.date;
    H.openModal({ title: '🌱 پیشنهادِ رشد از گزارشِ روزانه', subtitle: longDate(S.date), wide: true, body: '<div class="loading-block"><div class="spinner"></div></div>' });
    api('dailyReport', 'suggestGrowthFromReports', { dateStr: S.date, studentIds: ids }).then(function (res) {
      var body = qs('modalBody'); if (!body) return;
      if (!res || !res.success) { body.innerHTML = '<p class="drg-skip">' + esc((res && res.message) || 'ساخته نشد') + '</p>'; return; }
      G.data = res.suggestions || []; G.skipped = res.skipped || [];
      G.data.forEach(function (sg) { sg.entries.forEach(function (en) { en.fromArea = en.area; }); });
      if (!G.data.length) { body.innerHTML = '<p class="drg-skip">برایِ این گزارش‌ها پیشنهادی ساخته نشد. اگر فعالیت یا «یادداشتِ مهارتی» را در گزارش پر کنید، پیشنهادِ رشد ساخته می‌شود.</p>'; return; }
      body.innerHTML = growthModalBody(); wireGrowth(); growthCount();
    }).catch(function (e) { var body = qs('modalBody'); if (body) body.innerHTML = '<p class="drg-skip">' + esc((e && e.message) || 'خطا در ارتباط با سرور') + '</p>'; });
  }
  function wireGrowth() {
    var body = qs('modalBody'); if (!body) return;
    body.addEventListener('change', function (e) {
      var t = e.target;
      if (t.id === 'drgAll') { Array.prototype.forEach.call(body.querySelectorAll('[data-inc]'), function (c) { c.checked = t.checked; c.closest('.drg-card').classList.toggle('off', !t.checked); }); growthCount(); return; }
      if (t.matches && t.matches('[data-inc]')) { t.closest('.drg-card').classList.toggle('off', !t.checked); growthCount(); return; }
      if (t.matches && t.matches('[data-area]')) { var en = G.data[+t.closest('.drg-card').getAttribute('data-si')].entries[+t.closest('.drg-en').getAttribute('data-ei')]; en.area = t.value; }
    });
    body.addEventListener('input', function (e) {
      var t = e.target; if (!(t.matches && t.matches('[data-note]'))) return;
      G.data[+t.closest('.drg-card').getAttribute('data-si')].entries[+t.closest('.drg-en').getAttribute('data-ei')].note = t.value;
    });
    body.addEventListener('click', function (e) {
      var tal = e.target.closest && e.target.closest('[data-tal]');
      if (tal) { var en = G.data[+tal.closest('.drg-card').getAttribute('data-si')].entries[+tal.closest('.drg-en').getAttribute('data-ei')]; en.isTalentNote = !en.isTalentNote; tal.classList.toggle('on', en.isTalentNote); tal.setAttribute('aria-pressed', en.isTalentNote ? 'true' : 'false'); return; }
      if (e.target.closest && e.target.closest('#drgApply')) applyGrowth();
    });
  }
  function applyGrowth() {
    if (G.busy) return;
    var items = [];
    Array.prototype.forEach.call(document.querySelectorAll('#activeModal .drg-card'), function (card) {
      var inc = card.querySelector('[data-inc]'); if (!inc || !inc.checked) return;
      var sg = G.data[+card.getAttribute('data-si')];
      var skills = Array.prototype.map.call(card.querySelectorAll('[data-sk]:checked'), function (c) { return c.value; });
      var entries = sg.entries.filter(function (en) { return String(en.note || '').trim(); })
        .map(function (en) { return { area: en.area, fromArea: en.fromArea, note: String(en.note).trim(), isTalentNote: !!en.isTalentNote, durationMinutes: en.durationMinutes || 0 }; });
      items.push({ studentId: sg.studentId, entries: entries, skills: skills });
    });
    if (!items.length) return;
    G.busy = true; growthCount();
    api('dailyReport', 'applyGrowthSuggestions', { dateStr: G.date, items: items }).then(function (res) {
      G.busy = false;
      if (!(res && res.success)) { growthCount(); return toast((res && res.message) || 'ثبت نشد', 'error'); }
      toast(res.message || 'رشد ثبت شد', 'success');
      if (res.errors && res.errors.length) toast(fa(res.errors.length) + ' مورد ثبت نشد.', 'error');
      H.closeModal();
    }).catch(function (e) { G.busy = false; growthCount(); toast((e && e.message) || 'خطا در ارتباط با سرور', 'error'); });
  }
  /** نوارِ پیشنهادِ پس از ذخیره‌ی موفقِ گزارش‌ها */
  function showGrowthCta(ids) {
    var slot = qs('drxUndoSlot'); if (!slot || !ids.length) return;
    slot.innerHTML = '<div class="drx-undo drx-cta" role="status"><span>🌱 رشدِ ' + fa(ids.length) + ' دانش‌آموز را هم از روی گزارش بنویسم؟</span><button type="button" id="drxCtaBtn">مرور و تایید</button><button type="button" class="x" id="drxCtaX" aria-label="بستن">✕</button></div>';
    qs('drxCtaBtn').addEventListener('click', function () { slot.innerHTML = ''; openGrowth(ids); });
    qs('drxCtaX').addEventListener('click', function () { slot.innerHTML = ''; });
    clearTimeout(S.undoTimer); S.undoTimer = setTimeout(function () { var sl = qs('drxUndoSlot'); if (sl) sl.innerHTML = ''; }, 25000);
  }
})();
