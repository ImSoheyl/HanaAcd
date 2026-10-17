/* ==========================================================================
 *  panel-dailyreport.js — گزارشِ روزانه‌ی معلم (طراحیِ مجدد: «کارنامه‌ی روز»)
 *
 *  - باید بعد از panel.js لود شود. فقط برایِ نقشِ Teacher ROUTES.dailyreport را جایگزین می‌کند؛
 *    نقشِ Parent (و سایر نقش‌ها) همان رندرِ قبلیِ panel.js را می‌گیرند.
 *  - بک‌اند دست‌نخورده: همان فیلدهایِ mood / meal / sleep / activities / skillsNotes و
 *    همان endpointهایِ getMyClassDailyReportsForDate و saveDailyReportsBulk.
 *  - هر لمس فقط همان کارت و خلاصه را به‌روز می‌کند (بدونِ رندرِ دوباره‌ی کلِ صفحه → فوکوسِ متن نمی‌پرد).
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
  var SLEEPS = [
    { key: 'Good', short: 'خوب', label: 'خوب خوابید' }, { key: 'Partial', short: 'کم', label: 'کمی خوابید' }, { key: 'None', short: 'نخوابید', label: 'نخوابید' }
  ];
  var PRESETS = [
    { id: 'great', emoji: '🌟', label: 'روزِ عالی',  set: { mood: 'Happy', meal: 'Full',    sleep: 'Good' } },
    { id: 'calm',  emoji: '🌿', label: 'آرام و معمولی', set: { mood: 'Calm',  meal: 'Full',    sleep: 'Good' } },
    { id: 'tired', emoji: '🥱', label: 'خسته و کم‌اشتها', set: { mood: 'Tired', meal: 'Partial', sleep: 'Partial' } }
  ];
  var DEF_ACTS = ['نقاشی', 'کاردستی', 'بازیِ گروهی', 'قصه‌خوانی', 'بازیِ آزاد در حیاط', 'زندگیِ عملی', 'مواد حسی', 'حروف و اعداد', 'موسیقی و شعر'];
  var SKILL_CHIPS = ['تمرکزِ خوب', 'همکاری با دوستان', 'مشارکتِ فعال', 'استقلال در کارها', 'پیشرفتِ چشمگیر', 'نیاز به تمرین', 'نیاز به توجهِ بیشتر'];
  var MOOD_BY = {}, MEAL_BY = {}, SLEEP_BY = {};
  MOODS.forEach(function (x) { MOOD_BY[x.key] = x; }); MEALS.forEach(function (x) { MEAL_BY[x.key] = x; }); SLEEPS.forEach(function (x) { SLEEP_BY[x.key] = x; });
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
  function emptyEntry() { return { mood: '', meal: '', sleep: '', activities: '', skillsNotes: '', narrative: '', homeTip: '' }; }
  function cp(e) { e = e || {}; return { mood: e.mood || '', meal: e.meal || '', sleep: e.sleep || '', activities: e.activities || '', skillsNotes: e.skillsNotes || '', narrative: e.narrative || '', homeTip: e.homeTip || '' }; }
  function isEmpty(d) { return !d.mood && !d.meal && !d.sleep && !String(d.activities).trim() && !String(d.skillsNotes).trim() && !String(d.narrative || '').trim(); }
  function same(a, b) { return a.mood === b.mood && a.meal === b.meal && a.sleep === b.sleep && String(a.activities).trim() === String(b.activities).trim() && String(a.skillsNotes).trim() === String(b.skillsNotes).trim() && String(a.narrative || '').trim() === String(b.narrative || '').trim() && String(a.homeTip || '').trim() === String(b.homeTip || '').trim(); }
  function tokens(t) { return String(t || '').split(/\s*[،,]\s*/).filter(Boolean); }
  function toggleToken(text, tok) { var a = tokens(text), i = a.indexOf(tok); if (i > -1) a.splice(i, 1); else a.push(tok); return a.join(SEP); }
  function addToken(text, tok) { var a = tokens(text); if (a.indexOf(tok) < 0) a.push(tok); return a.join(SEP); }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) { /* ignore */ } }

  /* ---------------- state ---------------- */
  var S = { date: todayIso(), q: '', filter: 'all', draft: {}, orig: {}, sel: {}, exp: {}, acts: {}, custom: [], saving: false, undo: null, undoTimer: null, seq: 0, view: null, cls: null, lsT: null };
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
    try { S.custom = JSON.parse(lsGet('hana_dr_acts') || '[]') || []; } catch (e) { S.custom = []; }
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
      list().forEach(function (s) { var r = reps[s.id]; S.orig[s.id] = r ? cp(r) : null; S.draft[s.id] = r ? cp(r) : emptyEntry(); });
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
        S.draft[id] = d; n += 1;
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
            '</div>' +
            '<div class="drx-box"><div class="drx-boxhead"><b>فعالیت‌هایِ امروزِ کلاس</b></div>' +
              '<div class="drx-actchips" id="drxActs"></div>' +
              '<div class="drx-addact"><input type="text" id="drxNewAct" maxlength="30" placeholder="فعالیتِ جدید…" aria-label="افزودنِ فعالیتِ جدید"><button type="button" id="drxAddAct" aria-label="افزودن">' + IC.plus + '</button></div>' +
              '<button type="button" class="drx-act" id="drxApplyActs">' + IC.check + '<span>افزودن به گزارشِ هدف‌ها</span></button>' +
            '</div>' +
            '<div class="drx-box drx-smartbox"><div class="drx-boxhead"><b>✨ نویسنده‌ی هوشمند</b></div><p class="drx-sdesc">برای هر کودک از خلق، غذا، خواب و فعالیت‌هایی که زده‌اید یک پیامِ گرم برای ولی و یک «پیشنهادِ امشب در خانه» می‌نویسد.</p>' +
              '<label class="drx-ow"><input type="checkbox" id="drxSmartOw"> جایگزینِ پیام‌های قبلی</label>' +
              '<button type="button" class="drx-act" id="drxSmartAll"><span>✨ بنویس برای هدف‌ها</span></button></div>' +
            '<div class="drx-saveblock"><p class="drx-hint" id="drxHint"></p>' +
              '<button type="button" class="btn btn-primary drx-save" data-save>' + IC.check + '<span>ذخیره‌ی گزارش‌ها</span></button></div>' +
          '</aside>' +
        '</div>' +
        '<div class="drx-dock"><div id="drxUndoSlot"></div>' +
          '<div class="drx-savebar"><span id="drxBarTxt"></span><button type="button" class="btn btn-primary" data-save>' + IC.check + '<span>ذخیره</span></button></div></div>' +
        '<div class="drx-sr" id="drxLive" aria-live="polite"></div>' +
      '</div>';

    wire(); renderActChips(); renderGrid(); updateAll();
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
      '<div class="drx-crow"><span class="drx-cl" title="خواب">😴</span><div class="drx-seg3" role="group" aria-label="خواب">' + segBtns(SLEEPS, 'sleep', d.sleep) + '</div></div>' +
      '<div class="drx-foot">' +
        '<button type="button" class="drx-more' + (exp ? ' open' : '') + '" data-toggle aria-expanded="' + exp + '">' + IC.note + '<span>فعالیت و یادداشت</span><i class="dot' + (hasNote ? ' on' : '') + '"></i>' + IC.chev + '</button>' +
        '<button type="button" class="drx-revert" data-revert aria-label="بازگردانی" title="بازگردانی"' + (st === 'dirty' || st === 'cleared' ? '' : ' hidden') + '>' + IC.undo + '</button>' +
      '</div>' +
      '<div class="drx-notes"' + (exp ? '' : ' hidden') + '>' + (exp ? notesBody(id) : '') + '</div>' +
    '</article>';
  }
  function renderGrid() {
    var grid = qs('drxGrid'); if (!grid) return;
    var vis = list().filter(matches);
    if (!list().length) { grid.innerHTML = '<div class="drx-empty">هنوز دانش‌آموزی به این کلاس اضافه نشده است</div>'; return; }
    if (!vis.length) { grid.innerHTML = '<div class="drx-empty">' + (S.filter === 'none' && !S.q ? '🎉 برایِ همه‌ی دانش‌آموزان گزارش نوشته شده' : 'موردی پیدا نشد') + '</div>'; return; }
    grid.innerHTML = vis.map(cardHtml).join('');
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
    mark('.drx-m', 'data-mood', d.mood); mark('[data-meal]', 'data-meal', d.meal); mark('[data-sleep]', 'data-sleep', d.sleep);
    var tag = card.querySelector('[data-tag]'); if (tag) tag.textContent = STATUS_LABEL[st];
    var rv = card.querySelector('[data-revert]'); if (rv) rv.hidden = !(st === 'dirty' || st === 'cleared');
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
    var ap = qs('drxApplyActs'); if (ap) ap.disabled = !tg.ids.length || !Object.keys(S.acts).some(function (k) { return S.acts[k]; });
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
        if ((b = q('[data-sleep]'))) { var sl = b.getAttribute('data-sleep'); touch(id, function (d) { d.sleep = d.sleep === sl ? '' : sl; }); return; }
        if ((b = q('[data-tact]'))) { var ta = b.getAttribute('data-tact'); touch(id, function (d) { d.activities = toggleToken(d.activities, ta); }, { keepNotes: true }); var a1 = card.querySelector('[data-ta="activities"]'); if (a1) a1.value = S.draft[id].activities; return; }
        if ((b = q('[data-tskill]'))) { var tk = b.getAttribute('data-tskill'); touch(id, function (d) { d.skillsNotes = toggleToken(d.skillsNotes, tk); }, { keepNotes: true }); var a2 = card.querySelector('[data-ta="skillsNotes"]'); if (a2) a2.value = S.draft[id].skillsNotes; return; }
        if (q('[data-toggle]')) {
          S.exp[id] = !S.exp[id];
          var nb = card.querySelector('.drx-notes'), mb = card.querySelector('.drx-more');
          nb.hidden = !S.exp[id]; nb.innerHTML = S.exp[id] ? notesBody(id) : '';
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
        applyToTargets(p.label, function (d) { d.mood = p.set.mood; d.meal = p.set.meal; d.sleep = p.set.sleep; }); return;
      }
      if ((b = q('[data-bulk-mood]'))) { var bm = b.getAttribute('data-bulk-mood'); applyToTargets('خلق: ' + MOOD_BY[bm].label, function (d) { d.mood = bm; }); return; }
      if ((b = q('[data-aday]'))) { var at = b.getAttribute('data-aday'); S.acts[at] = !S.acts[at]; b.classList.toggle('on', !!S.acts[at]); b.setAttribute('aria-pressed', S.acts[at] ? 'true' : 'false'); updateAll(); return; }
      if (q('#drxApplyActs')) {
        var chosen = Object.keys(S.acts).filter(function (k) { return S.acts[k]; });
        applyToTargets('فعالیت‌ها افزوده شد', function (d) { chosen.forEach(function (c) { d.activities = addToken(d.activities, c); }); }); return;
      }
      if (q('#drxAddAct')) { addCustom(); return; }
      if (q('#drxSmartAll')) { smartFor(allWithData(), !!qs('drxSmartOw').checked, false); return; }
      if (q('#drxSelUndone')) { list().forEach(function (s) { var st = statusOf(s.id); S.sel[s.id] = (st === 'none'); }); syncSel(); return; }
      if (q('#drxSelAll')) { var all = selIds().length < list().length; list().forEach(function (s) { S.sel[s.id] = all; }); syncSel(); return; }
      if (q('#drxSelClear')) { S.sel = {}; syncSel(); return; }
      if (q('[data-save]')) { save(); }
    });
    root.addEventListener('change', function (e) {
      var cb = e.target.closest && e.target.closest('[data-sel]');
      if (cb) { var card = cb.closest('.drx-card'), id = card.getAttribute('data-sid'); S.sel[id] = cb.checked; if (cb.checked) card.setAttribute('data-sel', '1'); else card.removeAttribute('data-sel'); updateAll(); }
    });
    root.addEventListener('input', function (e) {
      var ta = e.target.closest && e.target.closest('[data-ta]'); if (!ta) return;
      var card = ta.closest('.drx-card'), id = card.getAttribute('data-sid');
      S.draft[id][ta.getAttribute('data-ta')] = ta.value;
      updateCard(id, { keepNotes: true }); updateAll(); persistLocal();
    });
    qs('drxToday').addEventListener('click', function () { changeDate(todayIso()); });
    qs('drxDate').addEventListener('change', function (e) { changeDate(e.target.value); });
    var qi = qs('drxQ'), t = null;
    qi.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { S.q = qi.value; renderGrid(); }, 120); });
    qs('drxNewAct').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } });
  }
  function syncSel() {
    list().forEach(function (s) { var card = cardEl(s.id); if (!card) return; var on = !!S.sel[s.id]; if (on) card.setAttribute('data-sel', '1'); else card.removeAttribute('data-sel'); var cb = card.querySelector('[data-sel]'); if (cb) cb.checked = on; });
    updateAll();
  }
  /* ---------- نویسنده‌ی هوشمند ---------- */
  /** هدف‌های نویسنده: انتخاب‌شده‌ها؛ وگرنه همه‌ی کودکانی که چیزی برایشان زده شده */
  function allWithData() { var sel = selIds(); if (sel.length) return sel; return list().map(function (x) { return x.id; }).filter(function (id) { var d = S.draft[id]; return d && !isEmpty(d); }); }
  var variantN = 0;
  function smartFor(ids, overwrite, again) {
    ids = (ids || []).filter(Boolean);
    var entries = ids.map(function (id) { var d = S.draft[id] || {}; return { studentId: id, mood: d.mood, meal: d.meal, sleep: d.sleep, activities: d.activities, skillsNotes: d.skillsNotes }; })
      .filter(function (e) { return e.mood || e.meal || e.sleep || String(e.activities || '').trim(); });
    if (!entries.length) return toast('اول برای کودک خلق، غذا، خواب یا یک فعالیت را انتخاب کنید؛ بعد متن ساخته می‌شود.', 'error');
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
      toast(n ? ('متنِ ' + fa(n) + ' کودک نوشته شد' + (res.ai ? ' (با هوش مصنوعی ✨)' : '') + '؛ بخوانید و «ذخیره» بزنید.') : (overwrite ? 'متنی برای این کودک(ها) ساخته نشد؛ دوباره امتحان کنید.' : 'همه‌ی پیام‌ها قبلاً نوشته شده؛ گزینه‌ی «جایگزینِ پیام‌های قبلی» را تیک بزنید.'), n ? 'success' : 'error');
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
  function addCustom() {
    var inp = qs('drxNewAct'), v = String(inp.value || '').trim(); if (!v) return;
    if (DEF_ACTS.indexOf(v) < 0 && S.custom.indexOf(v) < 0) { S.custom.push(v); lsSet('hana_dr_acts', JSON.stringify(S.custom.slice(-12))); }
    S.acts[v] = true; inp.value = ''; renderActChips(); updateAll();
  }
})();
