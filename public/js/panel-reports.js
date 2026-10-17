/* ==========================================================================
 *  panel-reports.js — کارنامه‌های رشد + بازخوردِ خانه‌ی معلم (طراحیِ مجدد: «میزِ ارتباط با خانه»)
 *
 *  - باید بعد از panel.js لود شود. فقط برایِ نقشِ Teacher ROUTES.growthreports و ROUTES.homefeedback را
 *    جایگزین می‌کند؛ مدیر/مؤسس و والد همان رندرِ قبلیِ panel.js را می‌گیرند.
 *  - کارنامه‌ها: تابلوی کلاس (نوارِ وضعیت + کارتِ هر کودک)، ساختِ پیش‌نویسِ هوشمند برایِ همه، ارسالِ گروهی برایِ تایید،
 *    و یک میزِ نگارش با جمله‌هایِ آماده، «پیش‌نمایشِ زنده‌ی کارنامه‌ی ولی»، داده‌هایِ رشد و خلاصه‌ی گزارش‌هایِ خانه.
 *  - بازخوردِ خانه: ماتریسِ ۱۴ روزه‌ی حالِ کلاس در خانه، فیلترِ لحنِ روز، الگوهایِ تکرارشونده و درجِ مستقیم در کارنامه.
 *  - ذخیره‌یِ خودکار: پیش‌نویس‌ها روی سرور (بدونِ هیچ اعلانی برایِ ولی/مدیر)، سایرِ وضعیت‌ها فقط روی این دستگاه؛
 *    هر عملِ گروهی و ارسال با «بازگردانی» برمی‌گردد.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel;
  if (!H || !H.ROUTES) return;

  var api = H.api, STATE = H.STATE, toast = H.toast, esc = H.escapeHtml, fa = H.fa, qs = H.qs, jd = H.jd,
      avatarHtml = H.avatarHtml, emptyState = H.emptyState;
  var prevReports = H.ROUTES.growthreports, prevHome = H.ROUTES.homefeedback;

  /* ---------------- ثابت‌ها ---------------- */
  function svg(inner) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>'; }
  var IC = {
    seal: svg('<circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5L7 21l5-2.6 5 2.6-1.5-7.5"/>'),
    pen: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'), eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'),
    right: svg('<path d="M9 6l6 6-6 6"/>'), left: svg('<path d="M15 6l-6 6 6 6"/>'), check: svg('<path d="M20 6L9 17l-5-5"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'),
    spark: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17v4M17 19h4"/>'), send: svg('<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>'),
    undo: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'), search: svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.6-4.6"/>'),
    doc: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'), home: svg('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>'),
    pdf: svg('<path d="M12 3v12M7 11l5 5 5-5"/><path d="M5 21h14"/>')
  };
  var AREA_EMOJI = { PracticalLife: '🧺', Sensorial: '✋', Math: '🔢', Language: '🗣️', Culture: '🌍' };
  /* وضعیت‌هایِ کارنامه — کلیدها همان کلیدهایِ بک‌اند */
  var RS = {
    none: { label: 'بدونِ کارنامه', cls: 's-none' }, Draft: { label: 'پیش‌نویس', cls: 's-draft' }, PendingApproval: { label: 'در انتظارِ تأیید', cls: 's-pend' },
    Approved: { label: 'نهایی · در دسترسِ خانه', cls: 's-ok' }, Rejected: { label: 'نیازمندِ بازبینی', cls: 's-attn' }, RevisionRequested: { label: 'ولی بازبینی خواست', cls: 's-attn' }
  };
  var PIPE = [{ k: 'none', l: 'بدونِ کارنامه' }, { k: 'Draft', l: 'پیش‌نویس' }, { k: 'PendingApproval', l: 'در انتظارِ تأیید' }, { k: 'Approved', l: 'نهایی' }, { k: 'attn', l: 'نیازمندِ بازبینی' }];
  var PIPE_CLS = { none: 's-none', Draft: 's-draft', PendingApproval: 's-pend', Approved: 's-ok', attn: 's-attn' };
  /* بازخوردِ خانه */
  var MOODS = { Happy: { e: '😊', l: 'شاد و سرحال', c: 'm-happy' }, Calm: { e: '🙂', l: 'آرام', c: 'm-calm' }, Tired: { e: '😴', l: 'خسته', c: 'm-tired' }, Cranky: { e: '😣', l: 'بی‌قرار', c: 'm-cranky' }, Crying: { e: '😢', l: 'گریان', c: 'm-crying' } };
  var MOOD_KEYS = ['Happy', 'Calm', 'Tired', 'Cranky', 'Crying'];
  var TRAIT = {
    Energetic: ['پرانرژی', 'g'], Quiet: ['ساکت‌تر از همیشه', 'n'], Talkative: ['پرحرف', 'g'], Affectionate: ['مهربان‌تر از همیشه', 'g'], Clingy: ['به مادر/پدر چسبیده', 'w'],
    BigAppetite: ['خیلی گرسنه بود', 'n'], LowAppetite: ['کم‌اشتها بود', 'w'], SleptWell: ['راحت خوابید', 'g'], SleepTrouble: ['مشکلِ خواب داشت', 'w']
  };
  /* جمله‌هایِ آماده (لحنِ مثبت، بدونِ مقایسه و نمره — {n} = نامِ کودک) */
  var SECTIONS = [
    { k: 'strong', t: 'نقاطِ قوت', e: '🌟', items: [
      '{n} با علاقه و تمرکز در چرخه‌ی کار شرکت می‌کند', 'در بازی‌هایِ گروهی همکاری و مهربانی نشان می‌دهد', 'کارهایش را با دقت و استقلال انجام می‌دهد',
      'دایره‌یِ واژگانش روزبه‌روز غنی‌تر می‌شود', 'به وسایل و محیطِ کلاس احترام می‌گذارد', 'کنجکاو است و پرسش‌هایِ جالب می‌پرسد'] },
    { k: 'grow', t: 'در حالِ رشد', e: '🌱', items: [
      'در حالِ تمرینِ نوبت‌گیری و صبر است و پیشرفتِ خوبی دارد', 'گاهی برایِ شروعِ کار به یک تشویقِ کوچک نیاز دارد', 'در حالِ تقویتِ تمرکز روی یک کار تا پایان است',
      'در بیانِ احساساتش با کلمات هر روز بهتر می‌شود', 'سازگاری با برنامه‌یِ روزانه‌ی کلاس رو‌به‌جلوست'] },
    { k: 'home', t: 'پیشنهاد برایِ خانه', e: '🏡', items: [
      'هر روز ۱۰ دقیقه با هم کتاب بخوانید و درباره‌ی داستان گفت‌وگو کنید', 'اجازه دهید کارهایِ ساده‌یِ خانه (چیدنِ میز، آب‌دادنِ گیاه) را خودش انجام دهد',
      'خوابِ منظم و زودهنگام به تمرکزِ او در کلاس کمک می‌کند', 'فرصت دهید لباس و کفشش را خودش بپوشد، حتی اگر کمی طول بکشد',
      'از کارهایِ روزِ مدرسه بپرسید و با علاقه گوش دهید'] },
    { k: 'close', t: 'جمله‌یِ پایانی', e: '💌', plain: true, items: ['از همراهی و اعتمادِ شما سپاسگزاریم', 'برایِ گفت‌وگو درباره‌یِ رشدِ {n} همیشه در دسترسیم'] }
  ];
  var SEC_BY = {}; SECTIONS.forEach(function (x) { SEC_BY[x.k] = x; });
  var ALLOWED = { B: 1, STRONG: 1, I: 1, EM: 1, U: 1, SPAN: 1, BR: 1, P: 1, DIV: 1, UL: 1, OL: 1, LI: 1, FONT: 1 };

  /* ---------------- ابزارها ---------------- */
  function digits(s) { return String(s || '').replace(/[۰-۹]/g, function (c) { return c.charCodeAt(0) - 1776; }).replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 1632; }); }
  function norm(s) { return digits(String(s || '')).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').toLowerCase().trim(); }
  function stripHtml(h) { var d = document.createElement('div'); d.innerHTML = String(h || '').replace(/<br\s*\/?>/gi, ' ').replace(/<\/(p|div|li)>/gi, ' '); return (d.textContent || '').replace(/\s+/g, ' ').trim(); }
  function cleanHtml(html) {
    var t = document.createElement('template'); t.innerHTML = String(html || '');
    function walk(node, out) {
      Array.prototype.forEach.call(node.childNodes, function (n) {
        if (n.nodeType === 3) { out.appendChild(document.createTextNode(n.nodeValue)); return; }
        if (n.nodeType !== 1) return;
        if (!ALLOWED[n.tagName]) { if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|NOSCRIPT)$/.test(n.tagName)) return; walk(n, out); return; }
        var tag = n.tagName === 'FONT' ? 'span' : n.tagName.toLowerCase(), el = document.createElement(tag);
        if (tag === 'span' || tag === 'div') {
          var kept = (n.getAttribute('class') || '').split(/\s+/).filter(function (c) { return /^rt-color-(blue|green|red|orange)$/.test(c) || c === 'rt-box'; });
          if (kept.length) el.className = kept.join(' ');
        }
        if (tag !== 'br') walk(n, el); out.appendChild(el);
      });
    }
    var d = document.createElement('div'); walk(t.content, d); return d.innerHTML;
  }
  function firstName(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function monthLabel(offsetMonths) {
    try { var d = new Date(); d.setDate(d.getDate() + offsetMonths * 30); return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'long', year: 'numeric' }).format(d); } catch (e) { return ''; }
  }
  function utcToday() { return (window.__localIsoDate ? window.__localIsoDate() : new Date().toISOString().slice(0, 10)); }
  function shiftIso(iso, n) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10); }
  function dayLabel(iso, opt) { try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', opt).format(new Date(iso + 'T12:00:00Z')); } catch (e) { return iso; } }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function cssId(id) { return window.CSS && CSS.escape ? CSS.escape(id) : id; }
  function isTeacher() { return STATE.session && STATE.session.role === 'Teacher'; }

  /* ---------------- state ---------------- */
  var S = {
    root: null, cls: null, tab: 'reports', view: 'board', seq: 0,
    period: '', extraPeriods: [], addingPeriod: false, reports: [], filter: 'all', q: '', sel: {}, busy: '', ed: null, pending: null,
    hf: { date: '', today: '', by: {}, mood: 'all', q: '' }, undo: null, undoTimer: null
  };
  function students() { return (S.cls && S.cls.students) || []; }
  function stuById(id) { return students().filter(function (s) { return s.id === id; })[0]; }

  /* ================== قابِ مشترک ================== */
  function mountShell(tab) {
    S.tab = tab;
    S.root.innerHTML =
      '<div class="rp" id="rpRoot">' +
        '<header class="rp-hero"><span class="rp-heroseal" aria-hidden="true">' + IC.seal + '</span>' +
          '<div class="rp-herotx"><span class="rp-eyebrow">پلِ ارتباطِ کلاس با خانه</span><h2>کارنامه و بازخوردِ خانه <small>کلاسِ ' + esc(S.cls.className) + '</small></h2></div>' +
          '<nav class="rp-tabs" aria-label="بخش‌ها">' +
            '<a class="rp-tab' + (tab === 'reports' ? ' on' : '') + '" href="#/growthreports"' + (tab === 'reports' ? ' aria-current="page"' : '') + '>' + IC.doc + '<span>کارنامه‌هایِ رشد</span></a>' +
            '<a class="rp-tab' + (tab === 'home' ? ' on' : '') + '" href="#/homefeedback"' + (tab === 'home' ? ' aria-current="page"' : '') + '>' + IC.home + '<span>بازخوردِ خانه</span></a>' +
          '</nav></header>' +
        '<div id="rpBody"></div>' +
        '<div class="rp-dock"><div id="rpUndoSlot"></div></div>' +
        '<div class="rp-sr" id="rpLive" aria-live="polite"></div>' +
      '</div>';
    wireRoot();
  }
  function announce(t) { var el = qs('rpLive'); if (el) { el.textContent = ''; setTimeout(function () { el.textContent = t; }, 60); } }
  function pushUndo(label, fn) {
    S.undo = { label: label, fn: fn };
    var slot = qs('rpUndoSlot'); if (!slot) return;
    slot.innerHTML = '<div class="rp-undo" role="status"><span>' + esc(label) + '</span><button type="button" id="rpUndoBtn">بازگردانی</button></div>';
    qs('rpUndoBtn').addEventListener('click', function () { var u = S.undo; hideUndo(); if (u) u.fn(); });
    clearTimeout(S.undoTimer); S.undoTimer = setTimeout(hideUndo, 9000);
  }
  function hideUndo() { S.undo = null; clearTimeout(S.undoTimer); var slot = qs('rpUndoSlot'); if (slot) slot.innerHTML = ''; }
  function setBody(html) { var b = qs('rpBody'); if (b) b.innerHTML = html; }
  function rowsSkeleton() { var t = ''; for (var i = 0; i < 6; i++) t += '<div class="rp-sk"><i></i><i></i><i></i></div>'; return '<div class="rp-skgrid">' + t + '</div>'; }

  /* ================== کارنامه‌ها: مسیر و بارگذاری ================== */
  H.ROUTES.growthreports = function (view) {
    if (!isTeacher()) { return prevReports ? prevReports(view) : undefined; }
    var c = STATE.myClass;
    if (!c || !(c.students || []).length) { view.innerHTML = emptyState('scroll', 'دانش‌آموزی ثبت نشده', 'حسابِ شما هنوز به هیچ دانش‌آموزی متصل نیست.'); return; }
    S.root = view; S.cls = c; S.view = 'board'; S.ed = null; S.sel = {};
    mountShell('reports'); loadBoard();
  };

  function pkey(s) { return norm(s); }
  function reportById(id) { return S.reports.filter(function (r) { return r.id === id; })[0]; }
  function reportOf(sid, period) { return S.reports.filter(function (r) { return r.studentId === sid && pkey(r.periodLabel) === pkey(period); })[0]; }
  function statusKey(r) { return !r ? 'none' : (r.status === 'Rejected' || r.status === 'RevisionRequested') ? 'attn' : r.status; }
  function periods() {
    var seen = {}, out = [];
    function add(l) { var k = pkey(l); if (l && !seen[k]) { seen[k] = 1; out.push(l); } }
    S.reports.forEach(function (r) { add(r.periodLabel); });
    S.extraPeriods.forEach(add); add(S.period);
    return out;
  }

  function loadBoard(silent) {
    var seq = ++S.seq;
    if (!silent) setBody(rowsSkeleton());
    api('teacher', 'getMyClassInfo', {}).then(function (fresh) {
      if (fresh && fresh.success) { STATE.myClass = fresh; S.cls = fresh; }
      return api('growthReport', 'getMyGrowthReports', {});
    }).then(function (res) {
      if (seq !== S.seq) return;
      if (!res || !res.success) { setBody(emptyState('scroll', 'خطا در بارگذاری', (res && res.message) || '')); return; }
      S.reports = res.reports || [];
      if (!S.period || !periods().some(function (p) { return pkey(p) === pkey(S.period); })) S.period = (S.reports[0] && S.reports[0].periodLabel) || monthLabel(0);
      S.view = 'board'; renderBoard();
      if (S.pending && !silent) { var p = S.pending; S.pending = null; var r = reportOf(p.sid, S.period); openEditor(p.sid, r ? r.id : '', { afterLoad: p.mode === 'homeSummary' ? insertHomeSummary : null }); }
    }).catch(function (err) { if (seq === S.seq) setBody(emptyState('scroll', 'خطا در ارتباط با سرور', (err && err.message) || '')); });
  }

  /* ================== تابلوی کلاس ================== */
  function boardCounts() {
    var c = { none: 0, Draft: 0, PendingApproval: 0, Approved: 0, attn: 0 };
    students().forEach(function (s) { c[statusKey(reportOf(s.id, S.period))] += 1; });
    return c;
  }
  function visibleStudents() {
    var q = norm(S.q);
    return students().filter(function (s) {
      if (q && norm(s.fullName).indexOf(q) < 0) return false;
      return S.filter === 'all' || statusKey(reportOf(s.id, S.period)) === S.filter;
    });
  }
  function validDrafts() {
    return students().map(function (s) { return reportOf(s.id, S.period); }).filter(function (r) { return r && r.status === 'Draft' && stripHtml(r.reportText).length >= 20; });
  }
  function renderBoard() {
    var c = boardCounts(), total = students().length || 1;
    var pipe = PIPE.map(function (p) {
      return '<button type="button" class="rp-seg ' + PIPE_CLS[p.k] + (S.filter === p.k ? ' on' : '') + '" data-sf="' + p.k + '" aria-pressed="' + (S.filter === p.k) + '"><b>' + fa(c[p.k]) + '</b><span>' + p.l + '</span><i style="--w:' + (c[p.k] / total * 100) + '%"></i></button>';
    }).join('');
    setBody(
      '<div class="rp-pipe" role="group" aria-label="وضعیتِ کارنامه‌ها در این دوره">' + pipe + '</div>' +
      '<div class="rp-layout"><section class="rp-main" aria-label="کارنامه‌یِ دانش‌آموزان"><div class="rp-grid" id="rpGrid">' + gridHtml() + '</div></section>' +
      '<aside class="rp-side" id="rpSide" aria-label="دوره و اقدام‌هایِ گروهی">' + sideHtml(c) + '</aside></div>');
  }
  function gridHtml() {
    var list = visibleStudents();
    if (!list.length) return '<div class="rp-empty">' + (S.filter === 'none' && !S.q ? '🎉 برایِ همه‌یِ دانش‌آموزان در این دوره کارنامه نوشته شده' : 'موردی پیدا نشد') + '</div>';
    return list.map(tileHtml).join('');
  }
  function tileHtml(s) {
    var r = reportOf(s.id, S.period), key = statusKey(r), meta = RS[r ? r.status : 'none'];
    var others = S.reports.filter(function (x) { return x.studentId === s.id && pkey(x.periodLabel) !== pkey(S.period); }).slice(0, 4);
    var cta = !r ? ['نوشتنِ کارنامه', IC.pen] : r.status === 'Draft' ? ['ادامه‌یِ نوشتن', IC.pen] : r.status === 'PendingApproval' ? ['مشاهده', IC.eye] : r.status === 'Approved' ? ['مشاهده و PDF', IC.eye] : ['بازبینی و اصلاح', IC.pen];
    var attn = r && (r.status === 'Rejected' || r.status === 'RevisionRequested');
    return '<article class="rp-tile ' + meta.cls + (S.sel[s.id] ? ' picked' : '') + '" data-tile="' + esc(s.id) + '">' +
      '<div class="rp-who">' +
        (r && r.status === 'Draft' ? '<label class="rp-sel" title="انتخاب برایِ ارسالِ گروهی"><input type="checkbox" data-pick="' + esc(s.id) + '"' + (S.sel[s.id] ? ' checked' : '') + ' aria-label="انتخابِ ' + esc(s.fullName) + '"></label>' : '') +
        '<span class="rp-av">' + avatarHtml(s.fullName, s.imageUrl, 'sm') + '</span>' +
        '<span class="rp-nm"><b>' + esc(s.fullName) + '</b><small>' + (r ? (r.submittedAt ? 'ارسال: ' + esc(jd(r.submittedAt)) : 'ساخت: ' + esc(jd(r.createdAt))) : 'هنوز شروع نشده') + '</small></span>' +
        '<span class="rp-stamp ' + meta.cls + '">' + meta.label + '</span></div>' +
      (r && stripHtml(r.reportText) ? '<p class="rp-ex">' + esc(stripHtml(r.reportText).slice(0, 140)) + '</p>' : '<p class="rp-ex dim">' + (r ? 'متنی نوشته نشده' : 'با یک لمس پیش‌نویسِ هوشمند بسازید یا از جمله‌هایِ آماده شروع کنید.') + '</p>') +
      (attn && r.reviewNote ? '<div class="rp-note"><b>' + (r.status === 'RevisionRequested' ? 'درخواستِ ولی' : 'نظرِ مدیریت') + '</b>' + esc(r.reviewNote) + '</div>' : '') +
      '<div class="rp-tfoot"><div class="rp-hist" role="group" aria-label="دوره‌هایِ دیگر">' + others.map(function (o) { return '<button type="button" class="rp-hp ' + (RS[o.status] || RS.Draft).cls + '" data-open="' + esc(s.id) + '" data-rid="' + esc(o.id) + '" title="' + esc(o.periodLabel) + ' — ' + (RS[o.status] || {}).label + '">' + esc(o.periodLabel.slice(0, 9)) + '</button>'; }).join('') + '</div>' +
        (r ? '<button type="button" class="rp-pdfb" data-tilepdf="' + esc(r.id) + '" title="' + (r.status === 'Approved' ? 'دانلودِ PDF کارنامه' : 'PDFِ پیش‌نمایش (با نشانِ «غیررسمی»)') + '" aria-label="' + (r.status === 'Approved' ? 'دانلودِ PDF' : 'پیش‌نمایشِ PDF') + ' — ' + esc(s.fullName) + '">' + IC.pdf + '<em>PDF</em></button>' : '') +
        '<button type="button" class="rp-cta' + (key === 'none' ? ' primary' : '') + '" data-open="' + esc(s.id) + '" data-rid="' + (r ? esc(r.id) : '') + '">' + cta[1] + '<span>' + cta[0] + '</span></button></div>' +
    '</article>';
  }
  function sideHtml(c) {
    var total = students().length || 1, pct = Math.round(c.Approved / total * 100);
    var chips = periods().map(function (p) { return '<button type="button" class="rp-pc' + (pkey(p) === pkey(S.period) ? ' on' : '') + '" data-period="' + esc(p) + '" aria-pressed="' + (pkey(p) === pkey(S.period)) + '">' + esc(p) + '</button>'; }).join('');
    var add = S.addingPeriod
      ? '<div class="rp-addp"><input type="text" id="rpNewPeriod" maxlength="40" placeholder="مثلاً ' + esc(monthLabel(0)) + '" aria-label="نامِ دوره‌یِ جدید"><button type="button" class="rp-ok" data-periodok aria-label="تأیید">' + IC.check + '</button></div>' +
        '<div class="rp-sugg">' + [monthLabel(0), monthLabel(-1)].filter(Boolean).map(function (m) { return '<button type="button" class="rp-pc" data-period="' + esc(m) + '" data-newp="1">' + esc(m) + '</button>'; }).join('') + '</div>'
      : '<button type="button" class="rp-pc add" data-addperiod>' + IC.plus + '<span>دوره‌یِ جدید</span></button>';
    var none = c.none, drafts = validDrafts(), pickedIds = Object.keys(S.sel).filter(function (k) { return S.sel[k]; });
    var sendN = pickedIds.length ? pickedIds.filter(function (id) { var r = reportOf(id, S.period); return r && validDrafts().indexOf(r) > -1; }).length : drafts.length;
    return '<div class="rp-ringbox"><span class="rp-ring" style="--p:' + pct + '"><b>' + fa(c.Approved) + '</b><small>از ' + fa(students().length) + '</small></span>' +
        '<div class="rp-ringtx"><b>کارنامه‌یِ نهایی</b><span>' + esc(S.period) + '</span></div></div>' +
      '<div class="rp-box"><div class="rp-bh"><b>دوره</b></div><div class="rp-pcs">' + chips + add + '</div></div>' +
      '<div class="rp-box"><div class="rp-bh"><b>اقدام‌هایِ سریع</b><span id="rpBusyTx">' + esc(S.busy) + '</span></div>' +
        '<button type="button" class="rp-act primary" data-smart' + (none && !S.busy ? '' : ' disabled') + '>' + IC.spark + '<span>پیش‌نویسِ هوشمند برایِ ' + fa(none) + ' کودکِ بدونِ کارنامه</span></button>' +
        '<button type="button" class="rp-act" data-bulksend' + (sendN && !S.busy ? '' : ' disabled') + '>' + IC.send + '<span>ارسالِ ' + fa(sendN) + ' پیش‌نویس برایِ تأیید</span></button>' +
        '<div class="rp-minirow"><button type="button" class="rp-mini" data-pickall' + (drafts.length ? '' : ' disabled') + '>انتخابِ همه‌یِ پیش‌نویس‌ها</button><button type="button" class="rp-mini ghost" data-pickclear' + (pickedIds.length ? '' : ' disabled') + '>لغوِ انتخاب</button></div>' +
        '<p class="rp-fine">پیش‌نویس‌ها فقط برایِ شما دیده می‌شوند؛ تا «ارسال» نزنید چیزی به مدیریت یا ولی نمی‌رسد.</p></div>' +
      '<label class="rp-search">' + IC.search + '<input type="search" id="rpQ" placeholder="جست‌وجویِ نام…" value="' + esc(S.q) + '" autocomplete="off" aria-label="جست‌وجویِ دانش‌آموز"></label>';
  }
  function refreshBoardParts() {
    var c = boardCounts(), total = students().length || 1;
    Array.prototype.forEach.call(document.querySelectorAll('.rp-seg'), function (b) {
      var k = b.getAttribute('data-sf'); b.querySelector('b').textContent = fa(c[k]); b.querySelector('i').style.setProperty('--w', (c[k] / total * 100) + '%');
      var on = S.filter === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var g = qs('rpGrid'); if (g) g.innerHTML = gridHtml();
    var sd = qs('rpSide'); if (sd) { var q = qs('rpQ'), had = q && document.activeElement === q, pos = q ? q.selectionStart : 0; sd.innerHTML = sideHtml(c); if (had) { var q2 = qs('rpQ'); q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } } }
  }

  /* ---- عملیاتِ گروهی ---- */
  function setBusy(t) { S.busy = t; var el = qs('rpBusyTx'); if (el) el.textContent = t; Array.prototype.forEach.call(document.querySelectorAll('[data-smart],[data-bulksend]'), function (b) { b.disabled = !!t; }); }
  function autoParts(name, an) {
    var n = firstName(name), parts = { strong: [], grow: [], home: [], close: [] };
    var areas = (an && an.areaStats) || [];
    areas.filter(function (a) { return a.mastered > 0; }).sort(function (a, b) { return b.mastered - a.mastered; }).slice(0, 2).forEach(function (a) {
      parts.strong.push('در حوزه‌یِ «' + a.areaLabel + '» ' + fa(a.mastered) + ' از ' + fa(a.total) + ' مهارت را با موفقیت به تسلط رسانده است');
    });
    if (an && an.attendance && an.attendance.total >= 5 && an.attendance.percentage >= 90) parts.strong.push(n + ' حضورِ منظمی در کلاس داشته است');
    if (an && an.totalWorkMinutes >= 60) parts.strong.push('در چرخه‌یِ کار حدودِ ' + fa(an.totalWorkMinutes) + ' دقیقه با تمرکز مشغول بوده است');
    if (!parts.strong.length) parts.strong.push(SEC_BY.strong.items[0].replace('{n}', n));
    areas.filter(function (a) { return a.practicing > 0; }).sort(function (a, b) { return b.practicing - a.practicing; }).slice(0, 2).forEach(function (a) {
      parts.grow.push('در حوزه‌یِ «' + a.areaLabel + '» در حالِ تمرینِ ' + fa(a.practicing) + ' مهارت است و روندِ رشدش رو‌به‌جلوست');
    });
    if (!parts.grow.length) parts.grow.push(SEC_BY.grow.items[1]);
    parts.home = [SEC_BY.home.items[0], SEC_BY.home.items[1]];
    parts.close = [SEC_BY.close.items[0]];
    return parts;
  }
  function partsToHtml(parts) {
    var h = '';
    ['strong', 'grow', 'home'].forEach(function (k) { if (parts[k].length) h += '<p><b>' + SEC_BY[k].t + '</b></p><ul>' + parts[k].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; });
    (parts.close || []).forEach(function (x) { h += '<p>' + esc(x) + '</p>'; });
    return h;
  }
  function smartDrafts() {
    var targets = students().filter(function (s) { return !reportOf(s.id, S.period); });
    if (!targets.length || S.busy) return;
    var created = [], i = 0, failedMsg = '';
    setBusy('۰ از ' + fa(targets.length));
    function next() {
      if (i >= targets.length || failedMsg) return Promise.resolve();
      var s = targets[i++];
      return api('growthReport', 'getGrowthReportAnalytics', { studentId: s.id }).then(function (ar) {
        if (!ar || !ar.success) { failedMsg = (ar && ar.message) || 'خطا'; return; }
        return api('growthReport', 'saveGrowthReport', { studentId: s.id, form: { periodLabel: S.period, reportText: partsToHtml(autoParts(s.fullName, ar.analytics)), photoUrls: [], submit: false } }).then(function (sr) {
          if (!sr || !sr.success) { failedMsg = (sr && sr.message) || 'خطا در ذخیره'; return; }
          created.push(sr.reportId); setBusy(fa(created.length) + ' از ' + fa(targets.length));
        });
      }).then(next);
    }
    next().catch(function (e) { failedMsg = (e && e.message) || 'خطا در ارتباط با سرور'; }).then(function () {
      setBusy('');
      if (failedMsg) toast(failedMsg, 'error');
      if (created.length) {
        toast(fa(created.length) + ' پیش‌نویسِ هوشمند ساخته شد — بازبینی و ارسال با شماست.', 'success');
        pushUndo(fa(created.length) + ' پیش‌نویس ساخته شد', function () {
          api('growthReport', 'deleteGrowthReportDrafts', { reportIds: created }).then(function (r) { toast((r && r.message) || 'انجام نشد', r && r.success ? 'success' : 'error'); loadBoard(true); }).catch(function (e) { toast((e && e.message) || 'خطا', 'error'); });
        });
      }
      loadBoard(true);
    });
  }
  function bulkSend() {
    if (S.busy) return;
    var picked = Object.keys(S.sel).filter(function (k) { return S.sel[k]; });
    var rows = validDrafts().filter(function (r) { return !picked.length || picked.indexOf(r.studentId) > -1; });
    if (!rows.length) return;
    var ids = rows.map(function (r) { return r.id; }); setBusy('در حالِ ارسال…');
    api('growthReport', 'submitGrowthReportsBulk', { reportIds: ids }).then(function (res) {
      setBusy('');
      if (!res || !res.success) { toast((res && res.message) || ((res && res.failed && res.failed[0] && res.failed[0].reason) || 'ارسال انجام نشد'), 'error'); return; }
      if (res.failed && res.failed.length) toast(fa(res.failed.length) + ' مورد ارسال نشد: ' + res.failed[0].reason, 'error'); else toast(res.message, 'success');
      S.sel = {};
      var done = res.submitted.slice();
      pushUndo(fa(done.length) + ' کارنامه برایِ تأیید ارسال شد', function () {
        api('growthReport', 'withdrawGrowthReports', { reportIds: done }).then(function (r) { toast((r && r.message) || 'انجام نشد', r && r.success ? 'success' : 'error'); loadBoard(true); }).catch(function (e) { toast((e && e.message) || 'خطا', 'error'); });
      });
      loadBoard(true);
    }).catch(function (err) { setBusy(''); toast((err && err.message) || 'خطا در ارتباط با سرور', 'error'); });
  }

  /* ================== میزِ نگارش ================== */
  function edSkeleton() { return '<div class="rp-edskel"><div class="rp-sk"><i></i><i></i><i></i></div><div class="rp-sk"><i></i><i></i><i></i></div></div>'; }
  function lsKey(ed) { return 'hana_rpt_' + ed.sid + '_' + (ed.rid || pkey(ed.period)); }

  function openEditor(sid, rid, opts) {
    opts = opts || {};
    var st = stuById(sid); if (!st) return;
    var seq = ++S.seq; S.view = 'edit'; hideUndo(); setBody(edSkeleton());
    var rp = rid ? api('growthReport', 'getGrowthReportPrintData', { reportId: rid }) : Promise.resolve(null);
    var hf = api('homeFeedback', 'getHomeFeedbackForChild', { studentId: sid, limit: 14 }).catch(function () { return null; });
    Promise.all([rp, hf]).then(function (rs) {
      if (seq !== S.seq) return;
      var pr = rs[0], hfr = rs[1];
      if (rid && (!pr || !pr.success)) { toast((pr && pr.message) || 'کارنامه باز نشد.', 'error'); return backToBoard(true); }
      var report = pr && pr.report, status = report ? report.status : 'new', readonly = status === 'PendingApproval' || status === 'Approved';
      var an = pr && pr.analytics, needAn = !readonly || !an;
      return (needAn ? api('growthReport', 'getGrowthReportAnalytics', { studentId: sid }) : Promise.resolve({ success: true, analytics: an, pickablePhotos: [] })).then(function (ar) {
        if (seq !== S.seq) return;
        if ((!ar || !ar.success) && !an) { toast((ar && ar.message) || 'خطا در دریافتِ داده‌هایِ رشد.', 'error'); return backToBoard(true); }
        S.ed = {
          sid: sid, rid: report ? report.id : '', status: status, readonly: readonly, period: report ? report.periodLabel : S.period, name: st.fullName, imageUrl: (pr && pr.studentImageUrl) || st.imageUrl || '',
          html: report ? cleanHtml(report.reportText) : '', photos: report ? (report.photoUrls || []).slice() : [], pickable: (ar && ar.pickablePhotos) || [], an: (ar && ar.success ? ar.analytics : an),
          hf: (hfr && hfr.success) ? (hfr.entries || []) : [], reviewNote: report ? report.reviewNote : '', pane: 'write', sec: 'strong', history: [], dirty: false, savedSig: '', saving: false, chain: Promise.resolve(), autoT: null
        };
        renderEditor(opts);
      });
    }).catch(function (err) { if (seq === S.seq) { toast((err && err.message) || 'خطا در ارتباط با سرور', 'error'); backToBoard(true); } });
  }

  function pill(status) { var m = RS[status === 'new' ? 'none' : status] || RS.Draft; return '<span class="rp-stamp ' + m.cls + '">' + (status === 'new' ? 'کارنامه‌یِ جدید' : m.label) + '</span>'; }
  function renderEditor(opts) {
    var e = S.ed, st = stuById(e.sid), idx = students().indexOf(st), ro = e.readonly;
    var secTabs = SECTIONS.map(function (x) { return '<button type="button" role="tab" class="rp-st' + (e.sec === x.k ? ' on' : '') + '" data-sec="' + x.k + '" aria-selected="' + (e.sec === x.k) + '"><span>' + x.e + '</span>' + x.t + '<b data-seccount="' + x.k + '"></b></button>'; }).join('');
    var periodChips = periods().map(function (p) { return '<button type="button" class="rp-pc' + (pkey(p) === pkey(e.period) ? ' on' : '') + '" data-eperiod="' + esc(p) + '">' + esc(p) + '</button>'; }).join('');
    var photos = e.pickable.map(function (p) { return '<button type="button" class="rp-ph' + (e.photos.indexOf(p.imageUrl) > -1 ? ' on' : '') + '" data-photo="' + esc(p.imageUrl) + '" aria-pressed="' + (e.photos.indexOf(p.imageUrl) > -1) + '" aria-label="انتخابِ عکس"><img src="' + esc(p.imageUrl) + '" alt="" loading="lazy"><i>' + IC.check + '</i></button>'; }).join('');
    setBody(
      '<div class="rp-ed" id="rpEd" data-pane="' + e.pane + '" data-ro="' + (ro ? '1' : '0') + '">' +
        '<div class="rp-edbar">' +
          '<button type="button" class="rp-back" data-back aria-label="بازگشت به تابلو">' + IC.right + '<span>تابلو</span></button>' +
          '<div class="rp-stu"><button type="button" class="rp-nv" data-estep="-1" aria-label="دانش‌آموزِ قبلی"' + (idx <= 0 ? ' disabled' : '') + '>' + IC.right + '</button>' +
            '<span class="rp-av">' + avatarHtml(e.name, e.imageUrl, 'sm') + '</span><span class="rp-nm"><b>' + esc(e.name) + '</b><small>' + fa(idx + 1) + ' از ' + fa(students().length) + '</small></span>' +
            '<button type="button" class="rp-nv" data-estep="1" aria-label="دانش‌آموزِ بعدی"' + (idx >= students().length - 1 ? ' disabled' : '') + '>' + IC.left + '</button></div>' +
          '<div class="rp-edstate"><span id="rpPill">' + pill(e.status) + '</span><span class="rp-save" id="rpSave" data-s="clean"><i></i><b>—</b></span></div>' +
          '<div class="rp-edact" id="rpEdAct"></div>' +
        '</div>' +
        '<div class="rp-mtabs" role="tablist" aria-label="بخش‌هایِ میزِ نگارش">' +
          (ro ? '' : '<button type="button" role="tab" class="rp-mt" data-pane="write">✍️ نوشتن</button>') +
          '<button type="button" role="tab" class="rp-mt" data-pane="preview">📄 پیش‌نمایش</button><button type="button" role="tab" class="rp-mt" data-pane="insights">📊 داده و خانه</button></div>' +
        '<div class="rp-edgrid">' +
          (ro ? '' :
          '<section class="rp-compose" aria-label="نگارش">' +
            '<div class="rp-field"><label for="rpPeriod">دوره</label><div class="rp-pr"><input type="text" id="rpPeriod" maxlength="40" value="' + esc(e.period) + '" placeholder="مثلاً ' + esc(monthLabel(0)) + '"><div class="rp-pcs mini">' + periodChips + '</div></div></div>' +
            (e.reviewNote && (e.status === 'Rejected' || e.status === 'RevisionRequested') ? '<div class="rp-note big"><b>' + (e.status === 'RevisionRequested' ? 'درخواستِ ولی' : 'نظرِ مدیریت') + '</b>' + esc(e.reviewNote) + '</div>' : '') +
            '<div class="rp-genbar"><button type="button" class="rp-gen" data-gen>' + IC.spark + '<span>ساختِ خودکار از داده‌هایِ رشد</span></button>' +
              '<button type="button" class="rp-gen ghost" data-homesum>' + IC.home + '<span>درجِ خلاصه‌یِ گزارش‌هایِ خانه</span></button>' +
              '<button type="button" class="rp-gen ghost" data-eundo id="rpEUndo" disabled>' + IC.undo + '<span>بازگردانی</span></button></div>' +
            '<div class="rp-lib"><div class="rp-sts" role="tablist" aria-label="جمله‌هایِ آماده">' + secTabs + '</div><div class="rp-chips" id="rpChips">' + chipsHtml(e.sec) + '</div></div>' +
            '<div class="rp-tb" role="toolbar" aria-label="قالب‌بندی"><button type="button" data-cmd="bold" aria-label="پررنگ"><b>B</b></button><button type="button" data-cmd="italic" aria-label="کج"><i>I</i></button><button type="button" data-cmd="underline" aria-label="زیرخط"><u>U</u></button><span class="sep"></span>' +
              ['blue:آبی', 'green:سبز', 'orange:نارنجی', 'red:قرمز'].map(function (x) { var p = x.split(':'); return '<button type="button" class="col c-' + p[0] + '" data-color="' + p[0] + '">' + p[1] + '</button>'; }).join('') +
              '<span class="sep"></span><button type="button" data-cmd="removeFormat">پاک‌کردنِ قالب</button></div>' +
            '<div class="rp-edit" id="rpText" contenteditable="true" role="textbox" aria-multiline="true" aria-label="متنِ کارنامه" data-placeholder="از جمله‌هایِ آماده شروع کنید یا خودتان بنویسید…"></div>' +
            '<div class="rp-field"><label>عکس‌هایِ همراهِ کارنامه <span class="dim" id="rpPhN"></span></label>' +
              (photos ? '<div class="rp-phs">' + photos + '</div>' : '<p class="rp-fine">هنوز عکسی در آلبومِ این کلاس/دانش‌آموز نیست.</p>') + '</div>' +
          '</section>') +
          '<aside class="rp-aside" aria-label="پیش‌نمایش و داده‌ها">' +
            '<div class="rp-atabs" role="tablist"><button type="button" role="tab" class="rp-at" data-pane="preview">📄 پیش‌نمایشِ کارنامه</button><button type="button" role="tab" class="rp-at" data-pane="insights">📊 داده و خانه</button></div>' +
            '<div class="rp-pvwrap" id="rpPrev"></div><div class="rp-ins" id="rpIns"></div>' +
          '</aside>' +
        '</div>' +
        '<div class="rp-edfoot" id="rpEdFoot"></div>' +
      '</div>');
    var ta = qs('rpText');
    if (ta) {
      ta.innerHTML = e.html; e.savedSig = sig();
      var local = null; try { local = JSON.parse(lsGet(lsKey(e)) || 'null'); } catch (x) { local = null; }
      if (local && !ro && (local.html !== undefined) && (cleanHtml(local.html) !== cleanHtml(ta.innerHTML) || local.period !== e.period)) {
        ta.innerHTML = cleanHtml(local.html); e.period = local.period || e.period; e.photos = Array.isArray(local.photos) ? local.photos : e.photos;
        var pin = qs('rpPeriod'); if (pin) pin.value = e.period; syncPhotos(); e.dirty = sig() !== e.savedSig;
        if (e.dirty) toast('تغییراتِ ذخیره‌نشده‌یِ قبلی بازیابی شد.', 'success');
      }
    }
    updateAll(); if (opts && opts.afterLoad) opts.afterLoad();
    if (e.dirty) scheduleAuto();
  }
  function chipsHtml(secKey) {
    var e = S.ed, sec = SEC_BY[secKey], n = firstName(e.name);
    return sec.items.map(function (t, i) {
      var txt = t.replace('{n}', n);
      return '<button type="button" class="rp-chip' + (hasPhrase(secKey, txt) ? ' on' : '') + '" data-phrase="' + secKey + ':' + i + '" aria-pressed="' + hasPhrase(secKey, txt) + '">' + esc(txt) + '</button>';
    }).join('');
  }

  /* ---- ویرایشگر: درج/برداشتنِ جمله‌ها ---- */
  function sig() { var e = S.ed, ta = qs('rpText'); return e.period + '|' + (ta ? ta.innerHTML : '') + '|' + e.photos.join(','); }
  function findSection(title) {
    var ta = qs('rpText'); if (!ta) return null;
    var ps = ta.querySelectorAll('p');
    for (var i = 0; i < ps.length; i++) { if (ps[i].querySelector('b') && ps[i].textContent.trim() === title) { var ul = ps[i].nextElementSibling; return { head: ps[i], ul: ul && ul.tagName === 'UL' ? ul : null }; } }
    return null;
  }
  function hasPhrase(secKey, txt) {
    var ta = qs('rpText'), sec = SEC_BY[secKey]; if (!ta) return false;
    if (sec.plain) { return Array.prototype.some.call(ta.querySelectorAll('p'), function (p) { return p.textContent.trim() === txt && !p.querySelector('b'); }); }
    var f = findSection(sec.t); if (!f || !f.ul) return false;
    return Array.prototype.some.call(f.ul.children, function (li) { return li.textContent.trim() === txt; });
  }
  function snapshot() { var e = S.ed, ta = qs('rpText'); e.history.push({ html: ta.innerHTML, photos: e.photos.slice() }); if (e.history.length > 30) e.history.shift(); var b = qs('rpEUndo'); if (b) b.disabled = false; }
  function addPhrase(secKey, txt, toggle) {
    var ta = qs('rpText'), sec = SEC_BY[secKey]; if (!ta) return;
    var has = hasPhrase(secKey, txt);
    if (has && !toggle) return;
    if (sec.plain) {
      if (has) { Array.prototype.forEach.call(ta.querySelectorAll('p'), function (p) { if (p.textContent.trim() === txt && !p.querySelector('b')) p.remove(); }); return; }
      var p = document.createElement('p'); p.textContent = txt; ta.appendChild(p); return;
    }
    var f = findSection(sec.t);
    if (has) {
      Array.prototype.forEach.call(f.ul.children, function (li) { if (li.textContent.trim() === txt) li.remove(); });
      if (!f.ul.children.length) { f.ul.remove(); f.head.remove(); } return;
    }
    if (!f) {
      var hp = document.createElement('p'), b = document.createElement('b'); b.textContent = sec.t; hp.appendChild(b);
      var ul = document.createElement('ul'), li0 = document.createElement('li'); li0.textContent = txt; ul.appendChild(li0);
      var firstPlain = Array.prototype.filter.call(ta.children, function (c) { return c.tagName === 'P' && !c.querySelector('b'); })[0];
      // بخش‌هایِ عنواندار قبل از جمله‌یِ پایانی قرار می‌گیرند
      if (firstPlain && SECTIONS.some(function (x) { return x.plain && hasPhrase(x.k, firstPlain.textContent.trim()); })) { ta.insertBefore(hp, firstPlain); ta.insertBefore(ul, firstPlain); } else { ta.appendChild(hp); ta.appendChild(ul); }
      return;
    }
    if (!f.ul) { f.ul = document.createElement('ul'); f.head.parentNode.insertBefore(f.ul, f.head.nextSibling); }
    var li = document.createElement('li'); li.textContent = txt; f.ul.appendChild(li);
  }
  function insertParts(parts) { SECTIONS.forEach(function (sec) { (parts[sec.k] || []).forEach(function (t) { addPhrase(sec.k, t, false); }); }); }
  function homeSummaryText() {
    var e = S.ed, hf = e.hf || [], n = firstName(e.name); if (!hf.length) return '';
    var cnt = {}, sleep = 0, appetite = 0;
    hf.forEach(function (x) { if (x.mood) cnt[x.mood] = (cnt[x.mood] || 0) + 1; (x.traits || []).forEach(function (t) { if (t === 'SleepTrouble') sleep += 1; if (t === 'LowAppetite') appetite += 1; }); });
    var top = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0];
    var s = 'طبقِ گزارش‌هایی که از خانه دریافت کرده‌ایم، ' + n + (top ? ' در روزهایِ اخیر بیشتر «' + MOODS[top].l + '» بوده است.' : ' در روزهایِ اخیر مورد توجه بوده است.');
    if (sleep >= 2) s += ' چند بار مشکلِ خواب گزارش شده؛ هماهنگیِ برنامه‌یِ خواب میانِ خانه و کلاس کمک‌کننده است.';
    if (appetite >= 2) s += ' کم‌اشتهایی هم چند بار دیده شده است.';
    return s;
  }
  function insertHomeSummary() {
    var e = S.ed; if (!e || e.readonly) return;
    var t = homeSummaryText(); if (!t) { toast('هنوز گزارشی از خانه‌یِ این کودک ثبت نشده است.', 'error'); return; }
    snapshot(); var ta = qs('rpText'), p = document.createElement('p'); p.textContent = t;
    var firstPlain = Array.prototype.filter.call(ta.children, function (c) { return c.tagName === 'P' && !c.querySelector('b'); })[0];
    if (firstPlain && SECTIONS.some(function (x) { return x.plain && hasPhrase(x.k, firstPlain.textContent.trim()); })) ta.insertBefore(p, firstPlain); else ta.appendChild(p);
    onEdit(); toast('خلاصه‌یِ گزارش‌هایِ خانه درج شد.', 'success');
  }
  function syncPhotos() {
    var e = S.ed;
    Array.prototype.forEach.call(document.querySelectorAll('.rp-ph'), function (b) { var on = e.photos.indexOf(b.getAttribute('data-photo')) > -1; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    var n = qs('rpPhN'); if (n) n.textContent = e.photos.length ? '(' + fa(e.photos.length) + ' از ۱۲)' : '(اختیاری)';
  }

  /* ---- به‌روزرسانیِ رابط ---- */
  function textLen() { var ta = qs('rpText'); return ta ? stripHtml(ta.innerHTML).length : stripHtml(S.ed.html).length; }
  function canAuto() { var e = S.ed; return e && !e.readonly && (e.status === 'new' || e.status === 'Draft') && e.period.trim() && textLen() > 0; }
  function updateSaveUI() {
    var e = S.ed, el = qs('rpSave'); if (!el || !e) return;
    var st = e.saving ? 'saving' : !e.dirty ? (e.lastSaved ? 'saved' : 'clean') : canAuto() ? 'auto' : 'local';
    el.setAttribute('data-s', st);
    el.querySelector('b').textContent = { saving: 'در حالِ ذخیره…', saved: 'ذخیره شد', clean: e.readonly ? 'فقط‌خواندنی' : 'بدونِ تغییر', auto: 'ذخیره‌یِ خودکار…', local: 'روی این دستگاه نگه داشته می‌شود' }[st];
  }
  function updateActions() {
    var e = S.ed, act = qs('rpEdAct'), foot = qs('rpEdFoot'); if (!act) return;
    var can = !e.readonly && e.period.trim() && textLen() >= 20, html;
    var official = e.status === 'Approved';
    var pdfBtn = '<button type="button" class="rp-b pdfb' + (official ? ' primary' : '') + '" data-pdf title="' + (official ? 'دانلودِ PDF نهایی' : 'PDFِ پیش‌نمایش با نشانِ «غیررسمی»') + '">' + IC.pdf + '<span>' + (official ? 'دانلودِ PDF' : 'PDF پیش‌نمایش') + '</span></button>';
    if (e.status === 'PendingApproval') html = pdfBtn + '<button type="button" class="rp-b" data-withdraw>' + IC.undo + '<span>بازگرداندن به پیش‌نویس</span></button>';
    else if (e.status === 'Approved') html = pdfBtn;
    else html = pdfBtn + '<button type="button" class="rp-b" data-savedraft' + (e.saving ? ' disabled' : '') + '>' + IC.check + '<span>ذخیره‌یِ پیش‌نویس</span></button>' +
      '<button type="button" class="rp-b primary" data-submit' + (can && !e.saving ? '' : ' disabled') + ' title="' + (can ? '' : 'برایِ ارسال، دوره و حداقل ۲۰ کاراکتر متن لازم است') + '">' + IC.send + '<span>ارسال برایِ تأیید</span></button>';
    act.innerHTML = html; if (foot) foot.innerHTML = html;
  }
  function updateCounts() {
    var n = firstName(S.ed.name);
    SECTIONS.forEach(function (sec) { var c = sec.items.filter(function (t) { return hasPhrase(sec.k, t.replace('{n}', n)); }).length, b = document.querySelector('[data-seccount="' + sec.k + '"]'); if (b) b.textContent = c ? fa(c) : ''; });
    var ch = qs('rpChips'); if (ch) ch.innerHTML = chipsHtml(S.ed.sec);
  }
  function paperHtml() {
    var e = S.ed, an = e.an || {}, ta = qs('rpText'), body = cleanHtml(ta ? ta.innerHTML : e.html), st = stuById(e.sid);
    var areas = (an.areaStats || []).map(function (a) {
      var t = a.total || 1;
      return '<div class="rp-ab"><span>' + (AREA_EMOJI[a.area] || '🌱') + ' ' + esc(a.areaLabel) + '</span><i><b class="m" style="width:' + (a.mastered / t * 100) + '%"></b><b class="p" style="width:' + (a.practicing / t * 100) + '%"></b></i><em>' + fa(a.mastered) + '/' + fa(a.total) + '</em></div>';
    }).join('');
    var att = an.attendance ? an.attendance.percentage : null;
    return '<article class="rp-paper ' + (RS[e.status === 'new' ? 'none' : e.status] || RS.Draft).cls + '">' +
      '<div class="rp-ptop"><span class="rp-pseal">' + IC.seal + '</span><div><b>کارنامه‌یِ رشد</b><small>' + esc(e.period || 'دوره مشخص نشده') + '</small></div>' + pill(e.status) + '</div>' +
      '<div class="rp-pwho"><span class="rp-av">' + avatarHtml(e.name, e.imageUrl, 'sm') + '</span><div><b>' + esc(e.name) + '</b><small>کلاسِ ' + esc((S.cls && S.cls.className) || '') + '</small></div></div>' +
      (areas ? '<div class="rp-pareas" aria-label="تصویرِ رشد در حوزه‌ها">' + areas + '</div>' : '') +
      '<div class="rp-pstats">' + (att !== null ? '<span><b>' + fa(att) + '٪</b>حضور</span>' : '') + (an.totalWorkMinutes ? '<span><b>' + fa(an.totalWorkMinutes) + '</b>دقیقه چرخه‌یِ کار</span>' : '') + '</div>' +
      '<div class="rp-ptext">' + (stripHtml(body) ? body : '<p class="dim">متنِ کارنامه اینجا نمایش داده می‌شود…</p>') + '</div>' +
      (e.photos.length ? '<div class="rp-pphotos">' + e.photos.slice(0, 6).map(function (u) { return '<img src="' + esc(u) + '" alt="" loading="lazy">'; }).join('') + '</div>' : '') +
      '<footer>' + esc((STATE.session && STATE.session.fullName) || '') + ' · معلمِ ' + esc((st && S.cls && S.cls.className) || '') + '</footer></article>' +
      '<p class="rp-fine center">پیش‌نمایشِ تقریبی؛ PDFِ نهایی پس از تأییدِ مدیریت ساخته می‌شود.</p>';
  }
  function insightsHtml() {
    var e = S.ed, an = e.an || {}, hf = (e.hf || []).slice().reverse();
    var areas = (an.areaStats || []).map(function (a) { var t = a.total || 1; return '<div class="rp-ab"><span>' + (AREA_EMOJI[a.area] || '🌱') + ' ' + esc(a.areaLabel) + '</span><i><b class="m" style="width:' + (a.mastered / t * 100) + '%"></b><b class="p" style="width:' + (a.practicing / t * 100) + '%"></b></i><em>' + fa(a.mastered) + '/' + fa(a.total) + '</em></div>'; }).join('');
    var strip = hf.length ? '<div class="rp-mstrip">' + hf.map(function (x) { var m = MOODS[x.mood]; return '<span class="rp-md ' + (m ? m.c : 'm-none') + '" title="' + esc(jd(x.date)) + (m ? ' — ' + m.l : '') + '">' + (m ? m.e : '·') + '</span>'; }).join('') + '</div>' : '';
    var tally = {}; hf.forEach(function (x) { (x.traits || []).forEach(function (t) { tally[t] = (tally[t] || 0) + 1; }); });
    var tchips = Object.keys(tally).sort(function (a, b) { return tally[b] - tally[a]; }).slice(0, 6).map(function (t) { return '<span class="rp-tr ' + ((TRAIT[t] || ['', 'n'])[1]) + '">' + esc((TRAIT[t] || [t])[0]) + ' <b>' + fa(tally[t]) + '</b></span>'; }).join('');
    var sum = homeSummaryText();
    return '<div class="rp-insbox"><div class="rp-bh"><b>داده‌هایِ رشد</b><span>بدونِ نمره یا رتبه</span></div>' + (areas || '<p class="rp-fine">داده‌ای نیست.</p>') +
        '<div class="rp-pstats">' + (an.attendance ? '<span><b>' + fa(an.attendance.percentage) + '٪</b>حضور</span>' : '') + (an.totalWorkMinutes ? '<span><b>' + fa(an.totalWorkMinutes) + '</b>دقیقه چرخه‌یِ کار</span>' : '') + '</div></div>' +
      '<div class="rp-insbox"><div class="rp-bh"><b>گزارش‌هایِ خانه · ۱۴ روزِ اخیر</b><span>' + fa(hf.length) + ' ثبت</span></div>' +
        (hf.length ? strip + '<div class="rp-trs">' + tchips + '</div>' + (sum ? '<p class="rp-sum">' + esc(sum) + '</p>' : '') + (e.readonly ? '' : '<button type="button" class="rp-gen" data-homesum>' + IC.home + '<span>درجِ این خلاصه در کارنامه</span></button>') : '<p class="rp-fine">اولیا هنوز بازخوردی ثبت نکرده‌اند.</p>') + '</div>';
  }
  var pvT = null;
  function updatePreview(now) {
    clearTimeout(pvT);
    var run = function () { var pv = qs('rpPrev'); if (pv && S.ed) pv.innerHTML = paperHtml(); };
    if (now) run(); else pvT = setTimeout(run, 160);
  }
  function updateAll() {
    var e = S.ed; if (!e) return;
    var ed = qs('rpEd'); if (ed) ed.setAttribute('data-pane', e.pane);
    Array.prototype.forEach.call(document.querySelectorAll('[data-pane].rp-mt,[data-pane].rp-at'), function (b) { var on = b.getAttribute('data-pane') === e.pane || (b.classList.contains('rp-at') && e.pane === 'write' && b.getAttribute('data-pane') === 'preview'); b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    var pillEl = qs('rpPill'); if (pillEl) pillEl.innerHTML = pill(e.status);
    var ins = qs('rpIns'); if (ins) ins.innerHTML = insightsHtml();
    updatePreview(true); updateActions(); updateSaveUI(); if (!e.readonly) { updateCounts(); syncPhotos(); }
  }

  /* ---- تغییر و ذخیره‌یِ خودکار ---- */
  function localSave() {
    var e = S.ed; if (!e || e.readonly) return;
    if (!e.dirty) { lsSet(lsKey(e), null); return; }
    lsSet(lsKey(e), JSON.stringify({ html: qs('rpText').innerHTML, period: e.period, photos: e.photos }));
  }
  function onEdit() {
    var e = S.ed; if (!e) return;
    e.dirty = sig() !== e.savedSig; localSave(); updatePreview(); updateActions(); updateSaveUI(); updateCounts();
    scheduleAuto();
  }
  function scheduleAuto() { var e = S.ed; if (!e) return; clearTimeout(e.autoT); if (e.dirty && canAuto()) e.autoT = setTimeout(function () { saveDraft(true); }, 2500); }
  function upsertReport(rec) {
    var i = -1; S.reports.forEach(function (r, k) { if (r.id === rec.id) i = k; });
    if (i > -1) S.reports[i] = Object.assign({}, S.reports[i], rec); else S.reports.unshift(rec);
  }
  function saveDraft(silent) {
    var e = S.ed; if (!e || e.readonly) return Promise.resolve();
    if (!e.period.trim()) { if (!silent) toast('دوره را وارد کنید (مثلاً «' + monthLabel(0) + '»).', 'error'); return Promise.resolve(); }
    var sid = e.sid, sigNow = sig(), html = qs('rpText').innerHTML, payload = { studentId: sid, form: { periodLabel: e.period.trim(), reportText: html, photoUrls: e.photos.slice(), submit: false } };
    e.saving = true; updateSaveUI(); updateActions();
    e.chain = e.chain.then(function () {
      if (e.rid) payload.existingReportId = e.rid;
      return api('growthReport', 'saveGrowthReport', payload);
    }).then(function (res) {
      e.saving = false;
      if (!res || !res.success) { if (!silent) toast((res && res.message) || 'خطا در ذخیره', 'error'); updateSaveUI(); updateActions(); return; }
      e.rid = res.reportId || e.rid; e.status = 'Draft'; e.savedSig = sigNow; e.dirty = sig() !== sigNow; e.lastSaved = true;
      upsertReport({ id: e.rid, studentId: sid, studentName: e.name, periodLabel: payload.form.periodLabel, status: 'Draft', statusLabel: RS.Draft.label, reportText: html, photoUrls: payload.form.photoUrls, createdAt: (window.__localIsoDate ? window.__localIsoDate() : new Date().toISOString().slice(0, 10)), submittedAt: '', reviewNote: '', createdAtRaw: Date.now() });
      if (!e.dirty) lsSet('hana_rpt_' + sid + '_' + pkey(e.period), null);
      lsSet('hana_rpt_' + sid + '_' + e.rid, e.dirty ? JSON.stringify({ html: qs('rpText').innerHTML, period: e.period, photos: e.photos }) : null);
      var p = qs('rpPill'); if (p) p.innerHTML = pill('Draft');
      if (!silent) toast(res.message || 'پیش‌نویس ذخیره شد.', 'success');
      updateSaveUI(); updateActions(); if (e.dirty) scheduleAuto();
    }).catch(function (err) { e.saving = false; if (!silent) toast((err && err.message) || 'خطا در ارتباط با سرور', 'error'); updateSaveUI(); updateActions(); });
    return e.chain;
  }
  function submitReport() {
    var e = S.ed; if (!e || e.readonly) return;
    if (!e.period.trim()) return toast('دوره را وارد کنید.', 'error');
    if (textLen() < 20) return toast('برایِ ارسال، متنِ کارنامه باید حداقل ۲۰ کاراکتر باشد.', 'error');
    clearTimeout(e.autoT); e.saving = true; updateSaveUI(); updateActions();
    var html = qs('rpText').innerHTML, payload = { studentId: e.sid, form: { periodLabel: e.period.trim(), reportText: html, photoUrls: e.photos.slice(), submit: true } };
    e.chain = e.chain.then(function () {
      if (e.rid) payload.existingReportId = e.rid;
      return api('growthReport', 'saveGrowthReport', payload);
    }).then(function (res) {
      e.saving = false;
      if (!res || !res.success) { toast((res && res.message) || 'ارسال انجام نشد', 'error'); updateSaveUI(); updateActions(); return; }
      var rid = res.reportId || e.rid; lsSet(lsKey(e), null); lsSet('hana_rpt_' + e.sid + '_' + pkey(e.period), null);
      toast(res.message || 'برایِ تأیید ارسال شد.', 'success');
      backToBoard(true, function () {
        pushUndo('کارنامه‌یِ ' + firstName(e.name) + ' برایِ تأیید ارسال شد', function () {
          api('growthReport', 'withdrawGrowthReports', { reportIds: [rid] }).then(function (r) { toast((r && r.message) || 'انجام نشد', r && r.success ? 'success' : 'error'); loadBoard(true); }).catch(function (x) { toast((x && x.message) || 'خطا', 'error'); });
        });
      });
    }).catch(function (err) { e.saving = false; toast((err && err.message) || 'خطا در ارتباط با سرور', 'error'); updateSaveUI(); updateActions(); });
  }
  function withdrawCurrent() {
    var e = S.ed; if (!e || !e.rid) return;
    api('growthReport', 'withdrawGrowthReports', { reportIds: [e.rid] }).then(function (r) {
      if (!r || !r.success) return toast((r && r.message) || 'انجام نشد', 'error');
      toast('به پیش‌نویس برگشت — اکنون می‌توانید ویرایش کنید.', 'success'); openEditor(e.sid, e.rid);
    }).catch(function (x) { toast((x && x.message) || 'خطا', 'error'); });
  }
  /* PDF: برایِ هر وضعیتی ساخته می‌شود؛ جز «تأییدشده» با نشانِ «غیررسمی» (سمتِ سرور) تا به‌اشتباه به‌عنوانِ نسخه‌یِ نهایی منتشر نشود */
  function fetchPdf(rid, btn, unofficial) {
    if (!rid || S.pdfBusy) return;
    S.pdfBusy = true; var prev = btn ? btn.innerHTML : '', tile = btn && btn.classList.contains('rp-pdfb');
    if (btn) { btn.disabled = true; btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true'); if (!tile) btn.innerHTML = '<span>در حالِ آماده‌سازی…</span>'; }
    var done = function () { S.pdfBusy = false; if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('busy'); btn.removeAttribute('aria-busy'); btn.innerHTML = prev; } };
    api('growthReport', 'generateGrowthReportPdfDirect', { reportId: rid }).then(function (res) {
      done();
      if (!res || !res.success) return toast((res && res.message) || 'ساختِ PDF انجام نشد', 'error');
      if (window.HanaPDF && window.HanaPDF.deliver) window.HanaPDF.deliver(res, { toast: toast });
      toast(unofficial ? 'PDFِ پیش‌نمایش آماده شد — نشانِ «غیررسمی» دارد.' : 'PDF آماده شد.', 'success');
    }).catch(function (err) { done(); toast((err && err.message) || 'خطا در ارتباط با سرور', 'error'); });
  }
  function pdfCurrent(btn) {
    var e = S.ed; if (!e || S.pdfBusy) return;
    if (e.readonly || (e.rid && !e.dirty)) { fetchPdf(e.rid, btn, e.status !== 'Approved'); return; }
    if (!e.period.trim()) return toast('برایِ ساختِ PDF ابتدا دوره را وارد کنید.', 'error');
    if (textLen() === 0) return toast('برایِ ساختِ PDF کمی متن بنویسید.', 'error');
    if (btn) btn.disabled = true;
    saveDraft(true).then(function () {
      if (btn && btn.isConnected) btn.disabled = false;
      var cur = S.ed; if (!cur || !cur.rid) return toast('ذخیره‌یِ خودکار انجام نشد؛ اتصال را بررسی و دوباره تلاش کنید.', 'error');
      fetchPdf(cur.rid, document.querySelector('.rp-edact [data-pdf]') || btn, true);
    });
  }
  /* خروج از میز: پیش‌نویسِ در حالِ ذخیره را تمام می‌کند و به تابلو برمی‌گردد */
  function flush() {
    var e = S.ed; if (!e) return Promise.resolve();
    clearTimeout(e.autoT);
    if (e.dirty && canAuto()) return saveDraft(true);
    if (e.dirty && !e.readonly) toast('تغییراتِ این کارنامه روی این دستگاه نگه داشته شد.', 'success');
    return e.chain || Promise.resolve();
  }
  function backToBoard(skipFlush, after) {
    var go = function () { S.ed = null; S.view = 'board'; loadBoard(true); if (after) setTimeout(after, 50); };
    if (skipFlush === true) { go(); return; }
    flush().then(go);
  }
  function stepStudent(dir) {
    var e = S.ed; if (!e) return; var list = students(), i = list.indexOf(stuById(e.sid)) + dir; if (i < 0 || i >= list.length) return;
    var sid = list[i].id; flush().then(function () { var r = reportOf(sid, S.period); openEditor(sid, r ? r.id : ''); });
  }
  function ensureInEditor(range) { var ta = qs('rpText'); return ta && range && ta.contains(range.commonAncestorContainer); }

  /* ================== بازخوردِ خانه ================== */
  H.ROUTES.homefeedback = function (view) {
    if (!isTeacher()) { return prevHome ? prevHome(view) : undefined; }
    var c = STATE.myClass;
    if (!c || !c.classId) { view.innerHTML = emptyState('heart', 'به کلاسی متصل نیستید', ''); return; }
    S.root = view; S.cls = c; S.view = 'home'; mountShell('home'); loadHome();
  };
  function loadHome() {
    var seq = ++S.seq, today = utcToday(); S.hf.today = today; if (!S.hf.date || S.hf.date > today) S.hf.date = today;
    setBody(rowsSkeleton());
    api('teacher', 'getMyClassInfo', {}).then(function (fresh) {
      if (fresh && fresh.success) { STATE.myClass = fresh; S.cls = fresh; }
      return api('homeFeedback', 'getMyClassHomeFeedbackRange', { fromDate: shiftIso(today, -13), toDate: today });
    }).then(function (res) {
      if (seq !== S.seq) return;
      if (!res || !res.success) { setBody(emptyState('heart', 'خطا', (res && res.message) || '')); return; }
      S.hf.by = {}; (res.entries || []).forEach(function (x) { (S.hf.by[x.studentId] = S.hf.by[x.studentId] || {})[x.date] = x; });
      renderHome();
    }).catch(function (err) { if (seq === S.seq) setBody(emptyState('heart', 'خطا در ارتباط با سرور', (err && err.message) || '')); });
  }
  function hfEntry(sid, date) { return (S.hf.by[sid] || {})[date]; }
  function hfFlags(sid) {
    var by = S.hf.by[sid] || {}, d = S.hf.date, flags = [], days = [];
    for (var i = 0; i < 7; i++) days.push(shiftIso(d, -i));
    var rec = days.map(function (x) { return by[x]; }).filter(Boolean), sleep = 0, app = 0;
    rec.forEach(function (x) { (x.traits || []).forEach(function (t) { if (t === 'SleepTrouble') sleep += 1; if (t === 'LowAppetite') app += 1; }); });
    if (rec.length >= 2 && ['Cranky', 'Crying'].indexOf(rec[0].mood) > -1 && ['Cranky', 'Crying'].indexOf(rec[1].mood) > -1) flags.push('بی‌قراری/گریه در دو ثبتِ پیاپی');
    if (sleep >= 2) flags.push('مشکلِ خواب ' + fa(sleep) + ' بار در ۷ روز');
    if (app >= 2) flags.push('کم‌اشتهایی ' + fa(app) + ' بار در ۷ روز');
    return flags;
  }
  function hfVisible() {
    var q = norm(S.hf.q), d = S.hf.date;
    return students().filter(function (s) {
      if (q && norm(s.fullName).indexOf(q) < 0) return false;
      var en = hfEntry(s.id, d);
      if (S.hf.mood === 'all') return true;
      if (S.hf.mood === 'none') return !en;
      return en && en.mood === S.hf.mood;
    });
  }
  function renderHome() {
    var d = S.hf.date, today = S.hf.today, total = students().length || 1, days = [];
    for (var i = 0; i < 14; i++) days.push(shiftIso(today, -i));
    var strip = days.map(function (x) {
      var n = students().filter(function (s) { return hfEntry(s.id, x); }).length;
      return '<button type="button" class="rp-day' + (x === d ? ' on' : '') + '" data-day="' + x + '" aria-pressed="' + (x === d) + '" title="' + esc(dayLabel(x, { weekday: 'long', day: 'numeric', month: 'long' })) + '"><small>' + esc(dayLabel(x, { weekday: 'short' })) + '</small><b>' + esc(dayLabel(x, { day: 'numeric' })) + '</b><i><u style="width:' + (n / total * 100) + '%"></u></i><em>' + fa(n) + '</em></button>';
    }).join('');
    setBody('<div class="rp-days" role="group" aria-label="روزها">' + strip + '</div>' +
      '<div class="rp-layout"><section class="rp-main"><div class="rp-hftools" id="rpHfTools"></div><div class="rp-grid hf" id="rpHfGrid"></div></section><aside class="rp-side" id="rpHfSide"></aside></div>');
    renderHomeParts();
  }
  function renderHomeParts() {
    var d = S.hf.date, ents = students().map(function (s) { return hfEntry(s.id, d); }), got = ents.filter(Boolean), total = students().length || 1;
    var mc = {}; MOOD_KEYS.forEach(function (k) { mc[k] = got.filter(function (x) { return x.mood === k; }).length; }); mc.none = total - got.length;
    var chips = '<button type="button" class="rp-mf' + (S.hf.mood === 'all' ? ' on' : '') + '" data-mf="all" aria-pressed="' + (S.hf.mood === 'all') + '">همه<b>' + fa(total) + '</b></button>' +
      MOOD_KEYS.map(function (k) { return '<button type="button" class="rp-mf ' + MOODS[k].c + (S.hf.mood === k ? ' on' : '') + '" data-mf="' + k + '" aria-pressed="' + (S.hf.mood === k) + '"><span>' + MOODS[k].e + '</span>' + MOODS[k].l + '<b>' + fa(mc[k]) + '</b></button>'; }).join('') +
      '<button type="button" class="rp-mf m-none' + (S.hf.mood === 'none' ? ' on' : '') + '" data-mf="none" aria-pressed="' + (S.hf.mood === 'none') + '">ثبت‌نشده<b>' + fa(mc.none) + '</b></button>';
    var tools = qs('rpHfTools');
    if (tools) tools.innerHTML = '<label class="rp-search">' + IC.search + '<input type="search" id="rpHfQ" placeholder="جست‌وجویِ نام…" value="' + esc(S.hf.q) + '" autocomplete="off" aria-label="جست‌وجویِ دانش‌آموز"></label><div class="rp-mfs" role="group" aria-label="فیلترِ حال">' + chips + '</div>';
    var list = hfVisible(), g = qs('rpHfGrid');
    if (g) g.innerHTML = list.length ? list.map(hfCard).join('') : '<div class="rp-empty">موردی پیدا نشد</div>';
    var bar = MOOD_KEYS.map(function (k) { return '<i class="' + MOODS[k].c + '" style="flex-grow:' + mc[k] + '" title="' + MOODS[k].l + ': ' + fa(mc[k]) + '"></i>'; }).join('');
    var flagged = students().map(function (s) { return { s: s, f: hfFlags(s.id) }; }).filter(function (x) { return x.f.length; });
    var side = qs('rpHfSide');
    if (side) side.innerHTML =
      '<div class="rp-ringbox"><span class="rp-ring" style="--p:' + Math.round(got.length / total * 100) + '"><b>' + fa(got.length) + '</b><small>از ' + fa(total) + '</small></span><div class="rp-ringtx"><b>اولیایِ ثبت‌کرده</b><span>' + esc(dayLabel(d, { weekday: 'long', day: 'numeric', month: 'long' })) + '</span></div></div>' +
      '<div class="rp-box"><div class="rp-bh"><b>لحنِ روزِ کلاس در خانه</b></div><div class="rp-moodbar' + (got.length ? '' : ' empty') + '" aria-hidden="true">' + bar + '</div>' +
        '<ul class="rp-legend">' + MOOD_KEYS.filter(function (k) { return mc[k]; }).map(function (k) { return '<li class="' + MOODS[k].c + '"><span>' + MOODS[k].e + '</span>' + MOODS[k].l + '<b>' + fa(mc[k]) + '</b></li>'; }).join('') + '</ul></div>' +
      '<div class="rp-box"><div class="rp-bh"><b>شایانِ توجه</b><span>الگوهایِ ۷ روزِ اخیر</span></div>' +
        (flagged.length ? flagged.map(function (x) { return '<button type="button" class="rp-flag" data-hfq="' + esc(x.s.fullName) + '"><b>' + esc(x.s.fullName) + '</b><span>' + esc(x.f.join(' · ')) + '</span></button>'; }).join('') : '<p class="rp-fine">الگویِ نگران‌کننده‌ای دیده نمی‌شود 🌿</p>') +
        '<p class="rp-fine">این‌ها فقط یادآوری‌اند تا با خانه هماهنگ شوید؛ نه ارزیابیِ کودک.</p></div>';
    announce(fa(got.length) + ' از ' + fa(total) + ' خانواده بازخورد ثبت کرده‌اند');
  }
  function hfCard(s) {
    var d = S.hf.date, en = hfEntry(s.id, d), m = en && MOODS[en.mood], flags = hfFlags(s.id), mini = '';
    for (var i = 6; i >= 0; i--) { var x = hfEntry(s.id, shiftIso(d, -i)), mm = x && MOODS[x.mood]; mini += '<span class="rp-md sm ' + (mm ? mm.c : 'm-none') + '" title="' + esc(dayLabel(shiftIso(d, -i), { day: 'numeric', month: 'long' })) + (mm ? ' — ' + mm.l : '') + '">' + (mm ? mm.e : '') + '</span>'; }
    return '<article class="rp-hc ' + (m ? m.c : 'm-none') + (en ? '' : ' empty') + '">' +
      '<div class="rp-who"><span class="rp-av">' + avatarHtml(s.fullName, s.imageUrl, 'sm') + '</span><span class="rp-nm"><b>' + esc(s.fullName) + '</b><small>' + (en ? 'ثبت‌شده در ' + esc(jd(d)) : 'امروز ثبت نشده') + '</small></span>' +
        '<span class="rp-bigmood" title="' + (m ? m.l : 'ثبت‌نشده') + '">' + (m ? m.e : '·') + '</span></div>' +
      (en && (en.traits || []).length ? '<div class="rp-trs">' + en.traits.map(function (t) { return '<span class="rp-tr ' + ((TRAIT[t] || ['', 'n'])[1]) + '">' + esc((TRAIT[t] || [t])[0]) + '</span>'; }).join('') + '</div>' : '') +
      (en && en.note ? '<button type="button" class="rp-hn" data-xn aria-expanded="false">' + esc(en.note) + '</button>' : (en ? '' : '<p class="rp-ex dim">خانواده هنوز بازخوردی برایِ این روز نفرستاده است.</p>')) +
      (flags.length ? '<div class="rp-hflags">' + flags.map(function (f) { return '<span>🌤 ' + esc(f) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="rp-tfoot"><div class="rp-mini7" aria-label="هفت روزِ منتهی به این روز">' + mini + '</div><button type="button" class="rp-cta" data-towrite="' + esc(s.id) + '">' + IC.pen + '<span>درج در کارنامه</span></button></div></article>';
  }

  /* ================== رویدادها ================== */
  var wired = false;
  function wireRoot() {
    var root = qs('rpRoot');
    root.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('[data-cmd],[data-color]')) e.preventDefault(); });
    root.addEventListener('click', function (ev) {
      var t = ev.target, q = function (s) { return t.closest ? t.closest(s) : null; }, b;
      /* ---- تابلو ---- */
      if ((b = q('[data-sf]'))) { var k = b.getAttribute('data-sf'); S.filter = S.filter === k ? 'all' : k; refreshBoardParts(); return; }
      if ((b = q('[data-period]'))) { S.period = b.getAttribute('data-period'); if (b.hasAttribute('data-newp')) { S.extraPeriods.push(S.period); S.addingPeriod = false; } S.sel = {}; refreshBoardParts(); return; }
      if (q('[data-addperiod]')) { S.addingPeriod = true; refreshBoardParts(); var ip = qs('rpNewPeriod'); if (ip) ip.focus(); return; }
      if (q('[data-periodok]')) { var v = (qs('rpNewPeriod').value || '').trim(); if (v) { S.period = v; S.extraPeriods.push(v); } S.addingPeriod = false; S.sel = {}; refreshBoardParts(); return; }
      if (q('[data-smart]')) { smartDrafts(); return; }
      if (q('[data-bulksend]')) { bulkSend(); return; }
      if (q('[data-pickall]')) { S.sel = {}; validDrafts().forEach(function (r) { S.sel[r.studentId] = true; }); refreshBoardParts(); return; }
      if (q('[data-pickclear]')) { S.sel = {}; refreshBoardParts(); return; }
      if ((b = q('[data-tilepdf]'))) { var rr = reportById(b.getAttribute('data-tilepdf')); fetchPdf(b.getAttribute('data-tilepdf'), b, !rr || rr.status !== 'Approved'); return; }
      if ((b = q('[data-open]'))) { openEditor(b.getAttribute('data-open'), b.getAttribute('data-rid') || ''); return; }
      /* ---- میزِ نگارش ---- */
      if (q('[data-back]')) { backToBoard(); return; }
      if ((b = q('[data-estep]'))) { stepStudent(+b.getAttribute('data-estep')); return; }
      if ((b = q('.rp-mt[data-pane],.rp-at[data-pane]'))) { S.ed.pane = b.getAttribute('data-pane'); updateAll(); return; }
      if ((b = q('[data-sec]'))) { S.ed.sec = b.getAttribute('data-sec'); Array.prototype.forEach.call(root.querySelectorAll('.rp-st'), function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on ? 'true' : 'false'); }); qs('rpChips').innerHTML = chipsHtml(S.ed.sec); return; }
      if ((b = q('[data-phrase]'))) { var pr = b.getAttribute('data-phrase').split(':'), sec = SEC_BY[pr[0]], txt = sec.items[+pr[1]].replace('{n}', firstName(S.ed.name)); snapshot(); addPhrase(pr[0], txt, true); onEdit(); return; }
      if ((b = q('[data-eperiod]'))) { S.ed.period = b.getAttribute('data-eperiod'); qs('rpPeriod').value = S.ed.period; Array.prototype.forEach.call(root.querySelectorAll('[data-eperiod]'), function (x) { x.classList.toggle('on', x === b); }); onEdit(); return; }
      if ((b = q('[data-cmd]'))) { var ta = qs('rpText'); ta.focus(); snapshot(); document.execCommand(b.getAttribute('data-cmd'), false, null); onEdit(); return; }
      if ((b = q('[data-color]'))) {
        var sel = window.getSelection(); if (!sel || !sel.rangeCount || sel.getRangeAt(0).collapsed || !ensureInEditor(sel.getRangeAt(0))) { toast('ابتدا بخشی از متن را انتخاب کنید.', 'error'); return; }
        snapshot(); var rg = sel.getRangeAt(0), sp = document.createElement('span'); sp.className = 'rt-color-' + b.getAttribute('data-color');
        try { rg.surroundContents(sp); } catch (x) { sp.appendChild(rg.extractContents()); rg.insertNode(sp); } sel.removeAllRanges(); onEdit(); return;
      }
      if (q('[data-gen]')) {
        var e = S.ed; snapshot(); insertParts(autoParts(e.name, e.an)); onEdit(); toast('پیش‌نویسِ خودکار از داده‌هایِ رشد درج شد — آزادانه ویرایشش کنید.', 'success'); return;
      }
      if (q('[data-homesum]')) { insertHomeSummary(); return; }
      if (q('[data-eundo]')) { var h = S.ed.history.pop(); if (!h) return; qs('rpText').innerHTML = h.html; S.ed.photos = h.photos; qs('rpEUndo').disabled = !S.ed.history.length; onEdit(); return; }
      if ((b = q('[data-photo]'))) {
        var url = b.getAttribute('data-photo'), i = S.ed.photos.indexOf(url);
        if (i < 0) { if (S.ed.photos.length >= 12) { toast('حداکثر ۱۲ عکس قابلِ انتخاب است.', 'error'); return; } S.ed.photos.push(url); } else S.ed.photos.splice(i, 1);
        syncPhotos(); onEdit(); return;
      }
      if (q('[data-savedraft]')) { saveDraft(false); return; }
      if (q('[data-submit]')) { submitReport(); return; }
      if (q('[data-withdraw]')) { withdrawCurrent(); return; }
      if ((b = q('[data-pdf]'))) { pdfCurrent(b); return; }
      /* ---- بازخوردِ خانه ---- */
      if ((b = q('[data-day]'))) { S.hf.date = b.getAttribute('data-day'); Array.prototype.forEach.call(root.querySelectorAll('.rp-day'), function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); }); renderHomeParts(); return; }
      if ((b = q('[data-mf]'))) { S.hf.mood = b.getAttribute('data-mf'); renderHomeParts(); return; }
      if ((b = q('[data-hfq]'))) { S.hf.q = b.getAttribute('data-hfq'); S.hf.mood = 'all'; renderHomeParts(); return; }
      if ((b = q('[data-xn]'))) { var on2 = !b.classList.contains('open'); b.classList.toggle('open', on2); b.setAttribute('aria-expanded', on2 ? 'true' : 'false'); return; }
      if ((b = q('[data-towrite]'))) { S.pending = { sid: b.getAttribute('data-towrite'), mode: 'homeSummary' }; location.hash = '#/growthreports'; return; }
    });
    root.addEventListener('change', function (ev) {
      var cb = ev.target.closest && ev.target.closest('[data-pick]');
      if (cb) { var id = cb.getAttribute('data-pick'); S.sel[id] = cb.checked; var tile = cb.closest('.rp-tile'); if (tile) tile.classList.toggle('picked', cb.checked); var sd = qs('rpSide'); if (sd) { var keep = qs('rpQ'); var had = keep && document.activeElement === keep; sd.innerHTML = sideHtml(boardCounts()); if (had) qs('rpQ').focus(); } }
    });
    var qt = null;
    root.addEventListener('input', function (ev) {
      var t = ev.target;
      if (t.id === 'rpQ') { clearTimeout(qt); qt = setTimeout(function () { S.q = t.value; var g = qs('rpGrid'); if (g) g.innerHTML = gridHtml(); }, 140); return; }
      if (t.id === 'rpHfQ') { clearTimeout(qt); qt = setTimeout(function () { S.hf.q = t.value; var g = qs('rpHfGrid'), l = hfVisible(); if (g) g.innerHTML = l.length ? l.map(hfCard).join('') : '<div class="rp-empty">موردی پیدا نشد</div>'; }, 140); return; }
      if (t.id === 'rpPeriod') { S.ed.period = t.value; Array.prototype.forEach.call(root.querySelectorAll('[data-eperiod]'), function (x) { x.classList.toggle('on', pkey(x.getAttribute('data-eperiod')) === pkey(t.value)); }); onEdit(); return; }
      if (t.id === 'rpText') { onEdit(); }
    });
    root.addEventListener('paste', function (ev) {
      if (ev.target.id !== 'rpText') return;
      ev.preventDefault(); var txt = (ev.clipboardData || window.clipboardData).getData('text/plain') || '';
      document.execCommand('insertText', false, txt); onEdit();
    });
    if (!wired) {
      wired = true;
      window.addEventListener('beforeunload', function () { var e = S.ed; if (e && e.dirty && !e.readonly) { try { localSave(); } catch (x) { /* ignore */ } } });
    }
  }
})();
