/* ==========================================================================
 *  panel-dashboard-roles.js — داشبوردِ معلم و ولی (ادامه‌ی panel-dashboard.js)
 *  باید بعد از panel-dashboard.js لود شود.
 * ========================================================================== */
(function () {
  'use strict';
  var D = window.HanaDash;
  if (!D) return;
  var H = D.H, STATE = H.STATE, api = H.api, icon = H.icon, money = H.money, toast = H.toast, initials = H.initials;
  var n = D.n, pct = D.pct, fa = D.fa, esc = D.esc, pull = D.pull, safe = D.safe, fill = D.fill, card = D.card, row = D.row, pill = D.pill,
      empty = D.empty, more = D.more, kpi = D.kpi, bar = D.bar, av = D.av, wire = D.wire, setBadge = D.setBadge, short = D.short, col = D.col;

  var MOOD = { Happy: ['😊', 'شاد'], Calm: ['🙂', 'آرام'], Tired: ['😴', 'خسته'], Cranky: ['😣', 'بی‌قرار'], Crying: ['😢', 'گریان'] };
  var MOOD_COLOR = { Happy: 'sage', Calm: 'sky', Tired: 'lilac', Cranky: 'honey', Crying: 'coral' };
  var AREA_ORDER = ['PracticalLife', 'Sensorial', 'Math', 'Language', 'Culture'];
  var AREA_LABEL = { PracticalLife: 'زندگی عملی', Sensorial: 'حسی', Math: 'ریاضی', Language: 'زبان', Culture: 'فرهنگ و علوم' };
  var AREA_SHORT = { PracticalLife: 'عملی', Sensorial: 'حسی', Math: 'ریاضی', Language: 'زبان', Culture: 'علوم' };
  var AREA_COLOR = { PracticalLife: 'sage', Sensorial: 'honey', Math: 'sky', Language: 'lilac', Culture: 'coral' };

  function grid(items) { return '<div class="dx-grid">' + items.join('') + '</div>'; }
  function shell(cls, inner) { return '<div class="dx ' + cls + '">' + inner + '</div>'; }
  function after(view) { var root = view.querySelector('.dx'); wire(root); D.ensureTip(); D.startClock(); return root; }
  function isoDay(i) { return D.isoMinus(i); }
  function dayLabel(iso) { var j = window.HanaJ && window.HanaJ.toJ ? window.HanaJ.toJ(iso) : null; return j ? fa(j.jd) : fa(String(iso).slice(8)); }
  function tone(s) { return s === 'Present' ? 'sage' : s === 'Late' ? 'honey' : s === 'Absent' ? 'coral' : s === 'Excused' ? 'sky' : 'line-2'; }

  /* ======================================================================
   *  معلم
   * ====================================================================== */
  function renderTeacher(view) {
    var c = STATE.myClass;
    if (!c || !c.classId) {
      view.innerHTML = shell('dx-teacher', '<div class="dx-card"><div class="dx-cb">' + empty('layers', 'هنوز به کلاسی متصل نیستید', 'با مدیریتِ مجموعه تماس بگیرید تا کلاسی به شما اختصاص دهد.') + '</div></div>');
      return;
    }
    var students = c.students || [], N = students.length, d = D.todayIso(), S = {};

    var chips = [['users', fa(N), 'دانش‌آموز'], ['layers', esc(c.className), 'کلاسِ من']];
    var allergic = students.filter(function (s) { return s.allergies; });
    if (allergic.length) chips.push(['alert', fa(allergic.length), 'حساسیتِ غذایی']);

    view.innerHTML = shell('dx-teacher',
      D.hero({ cls: 'is-teacher', sub: 'کارهای امروزِ کلاسِ ' + c.className + ' — حضور، گزارش، رشد و ارتباط با اولیا در یک نگاه.', chips: chips,
        rings: D.heroRings([{ label: 'حاضرانِ امروز', value: null, color: 'sage-2' }, { label: 'گزارشِ روزانه', value: null, color: 'honey-2' }, { label: 'بازخوردِ خانه', value: null, color: 'sky' }], '<b>…</b><small>امروز</small>') }) +
      D.dock([['attendance', 'calendar', 'ثبتِ حضور', 'sky'], ['dailyreport', 'clipboard', 'گزارشِ روزانه', 'honey'], ['growth', 'sprout', 'رشد و مهارت', 'sage'], ['skillmap', 'target', 'نقشه‌ی مهارت', 'lilac'],
        ['growthreports', 'scroll', 'کارنامه و خانه', 'lilac'], ['album', 'image', 'آلبوم', 'honey'], ['messages', 'chat', 'پیام‌ها', 'sage'], ['pickup', 'qr', 'تحویلِ امن', 'sage'],
        ['incidents', 'alert', 'حادثه و بهداشت', 'coral'], ['consentforms', 'shield', 'رضایت‌نامه‌ها', 'coral'], ['myclass', 'users', 'کلاسِ من', 'sage'], ['mypayslip', 'wallet', 'فیش‌های حقوقی', 'honey'], ['settings', 'settings', 'تنظیمات', 'sky']]) +
      grid([
        '<div class="dx-kpis dx-span" id="dxKpis">' + [1, 2, 3, 4, 5].map(function () { return '<div class="dx-kpi dx-kpi-sk"><div class="dx-sk"></div><div class="dx-sk"></div></div>'; }).join('') + '</div>',
        card({ id: 'dxRoster', cls: 's7', tone: 'sage', icon: 'users', title: 'دانش‌آموزانِ کلاس · امروز', sub: fa(N) + ' نفر — وضعیتِ حضور، گزارش و حالِ خانه', right: more('attendance', 'ثبتِ حضور'), sk: 5 }),
        card({ id: 'dxTodo', cls: 's5', tone: 'honey', icon: 'bolt', title: 'کارهای باقی‌مانده', sub: 'به ترتیبِ اولویت', sk: 4 }),
        card({ id: 'dxWeek', cls: 's7', tone: 'sky', icon: 'activity', title: 'حضورِ کلاس · ۷ روزِ اخیر', sub: 'درصدِ حاضران در هر روز', sk: 4 }),
        card({ id: 'dxMood', cls: 's5', tone: 'coral', icon: 'heart', title: 'حالِ بچه‌ها در خانه', sub: 'بازخوردِ اولیا برای امروز', sk: 3 }),
        card({ id: 'dxSkill', cls: 's5', tone: 'lilac', icon: 'sprout', title: 'نقشه‌ی رشدِ کلاس', sub: 'میانگینِ تسلط در پنج حوزه‌ی مونته‌سوری', right: more('skillmap', 'نقشه‌ی مهارت'), sk: 4 }),
        card({ id: 'dxNeed', cls: 's4', tone: 'honey', icon: 'target', title: 'نیازمندِ ثبتِ رشد', sub: 'کم‌ترین ثبتِ اخیر', flush: true, sk: 3 }),
        card({ id: 'dxSafe', cls: 's3', tone: 'coral', icon: 'shield', title: 'ایمنی کلاس', sub: 'حادثه و تحویل', sk: 3 }),
        card({ id: 'dxCons', cls: 's4', tone: 'sage', icon: 'shield', title: 'رضایت‌نامه‌های من', sub: 'پیشرفتِ امضای اولیا', right: more('consentforms', 'مشاهده'), sk: 3 }),
        card({ id: 'dxBday', cls: 's4', tone: 'honey', icon: 'cake', title: 'تولد و حساسیت‌ها', sub: 'برای هماهنگیِ کلاس', flush: true, sk: 3 }),
        card({ id: 'dxPay', cls: 's4', tone: 'sky', icon: 'wallet', title: 'آخرین فیش حقوقی', sub: 'پرداخت‌های من', right: more('mypayslip', 'فیش‌ها'), sk: 3 })
      ]));
    var root = after(view), rings = root.querySelector('#dxRings');
    // مؤسس/مدیر در «نقشِ معلم»: فیش حقوقیِ معلم برایِ او معنا ندارد
    if (STATE.actAsTeacher) {
      Array.prototype.forEach.call(root.querySelectorAll('[data-nav="mypayslip"]'), function (b) { b.remove(); });
      var pc = root.querySelector('#dxPay'); if (pc) { var host = pc.closest('.dx-card') || pc; host.remove(); }
    }

    function ringsUpdate() {
      var att = S.att ? Object.keys(S.att).map(function (k) { return S.att[k]; }) : null;
      var present = att ? att.filter(function (v) { return v === 'Present' || v === 'Late'; }).length : 0;
      var rep = S.rep ? Object.keys(S.rep).length : 0, hf = S.hf ? (S.hf.entries || []).length : 0;
      var list = [
        { label: 'حاضرانِ امروز', value: att && att.length ? pct(present, N) : null, color: 'sage-2', text: att && att.length ? fa(present) + '/' + fa(N) : '—' },
        { label: 'گزارشِ روزانه', value: S.rep ? pct(rep, N) : null, color: 'honey-2', text: S.rep ? fa(rep) + '/' + fa(N) : '—' },
        { label: 'بازخوردِ خانه', value: S.hf ? pct(hf, N) : null, color: 'sky', text: S.hf ? fa(hf) + '/' + fa(N) : '—' }];
      var done = list.filter(function (x) { return x.value != null; });
      fill(root, 'dxRings', D.heroRings(list, done.length ? '<b>' + fa(Math.round(done.reduce(function (a, x) { return a + x.value; }, 0) / done.length)) + '٪</b><small>پیشرفتِ امروز</small>' : '<b>—</b><small>امروز</small>'));
    }

    function drawRoster() {
      if (!S.att || !S.rep) return;
      var hfBy = {}; ((S.hf && S.hf.entries) || []).forEach(function (e) { hfBy[e.studentId] = e; });
      var jm = window.HanaJ && window.HanaJ.toJ ? window.HanaJ.toJ(new Date()) : null;
      var taken = Object.keys(S.att).length > 0;
      fill(root, 'dxRoster', N ? '<div class="dx-roster">' + students.map(function (s) {
        var st = S.att[s.id], rep = S.rep[s.id], hf = hfBy[s.id];
        var j = jm && s.birthDate && window.HanaJ.toJ(s.birthDate), bd = j && jm && j.jm === jm.jm && j.jd === jm.jd;
        return '<button type="button" class="dx-stu" data-nav="attendance" title="' + esc(s.fullName) + '"><span class="dx-stu-av st-' + (st || 'none') + '">' + av(s.fullName, s.imageUrl) + '<i class="dx-stu-dot" style="background:' + col(tone(st)) + '"></i></span>' +
          '<b>' + esc((s.fullName || '').split(' ')[0]) + '</b><span class="dx-stu-m">' + (rep ? '<em title="گزارش ثبت شد">' + icon('clipboard') + '</em>' : '') + (hf && hf.mood && MOOD[hf.mood] ? '<em>' + MOOD[hf.mood][0] + '</em>' : '') + (s.allergies ? '<em class="al" title="حساسیت: ' + esc(s.allergies) + '">' + icon('alert') + '</em>' : '') + (bd ? '<em>🎂</em>' : '') + '</span></button>';
      }).join('') + '</div><div class="dx-legend-row sm"><span><i style="background:var(--p-sage)"></i>حاضر</span><span><i style="background:var(--p-honey)"></i>تأخیر</span><span><i style="background:var(--p-sky)"></i>موجه</span><span><i style="background:var(--p-coral)"></i>غایب</span><span><i style="background:var(--p-line-2)"></i>ثبت‌نشده</span></div>' +
        (taken ? '' : '<p class="dx-fine warn">حضور و غیابِ امروز هنوز ثبت نشده است.</p>') : empty('users', 'دانش‌آموزی ثبت نشده', ''));
    }
    function drawTodo() {
      if (!S.att || !S.rep) return;
      var taken = Object.keys(S.att).length > 0, rep = Object.keys(S.rep).length, unread = S.msg && S.msg.count || 0, un = S.inc && S.inc.success ? S.inc.unack : 0;
      var cta = function (nav, t) { return '<button class="dx-more" data-nav="' + nav + '">' + t + icon('chevL') + '</button>'; };
      fill(root, 'dxTodo', row(taken ? 'sage' : 'coral', taken ? 'check' : 'calendar', taken ? 'حضور و غیابِ امروز ثبت شد' : 'حضور و غیابِ امروز ثبت نشده', '', taken ? '' : cta('attendance', 'ثبت')) +
        row(rep >= N && N ? 'sage' : 'honey', rep >= N && N ? 'check' : 'clipboard', rep >= N && N ? 'گزارشِ همه‌ی بچه‌ها ثبت شد' : fa(Math.max(N - rep, 0)) + ' گزارشِ روزانه مانده', '', rep >= N && N ? '' : cta('dailyreport', 'ثبت')) +
        row(unread ? 'lilac' : 'sage', unread ? 'chat' : 'check', unread ? fa(unread) + ' پیامِ پاسخ‌نداده' : 'پیامی منتظر نیست', '', unread ? cta('messages', 'باز کن') : '') +
        row(un ? 'coral' : 'sage', un ? 'alert' : 'check', un ? fa(un) + ' حادثه بدونِ تأییدِ ولی' : 'حادثه‌ی بازی ندارید', '', un ? cta('incidents', 'پیگیری') : ''));
    }

    /* حضور و گزارش و بازخورد امروز */
    Promise.all([
      pull('t-att-' + d, function () { return api('teacher', 'getAttendanceForDate', { dateStr: d }); }, 15000),
      pull('t-rep-' + d, function () { return api('dailyReport', 'getMyClassDailyReportStatus', { dateStr: d }); }, 15000),
      pull('t-hf-' + d, function () { return api('homeFeedback', 'getMyClassHomeFeedback', { dateStr: d }); }, 15000),
      pull('msg', function () { return api('messages', 'getUnreadMessageCount', {}); }, 15000),
      pull('t-inc', function () { return api('incidents', 'list', {}); }, 20000)
    ]).then(function (r) {
      S.att = r[0].records || {}; S.rep = r[1].records || {}; S.hf = r[2]; S.msg = r[3]; S.inc = r[4];
      var vals = Object.keys(S.att).map(function (k) { return S.att[k]; });
      var present = vals.filter(function (v) { return v === 'Present' || v === 'Late'; }).length, away = vals.filter(function (v) { return v === 'Absent' || v === 'Excused'; }).length;
      var late = vals.filter(function (v) { return v === 'Late'; }).length, repN = Object.keys(S.rep).length, unread = (S.msg && S.msg.count) || 0, un = S.inc && S.inc.success ? S.inc.unack : 0;
      ringsUpdate(); drawRoster(); drawTodo();
      setBadge(root, 'messages', unread); setBadge(root, 'incidents', un);
      if (!vals.length) setBadge(root, 'attendance', N); setBadge(root, 'dailyreport', Math.max(N - repN, 0));
      fill(root, 'dxKpis',
        kpi('sage', 'checkCirc', 'حاضرانِ امروز', vals.length ? '<span data-count="' + present + '">' + fa(present) + '</span><small class="dx-of">/' + fa(N) + '</small>' : '—', vals.length ? fa(pct(present, N)) + '٪ کلاس' : 'هنوز ثبت نشده', { nav: 'attendance' }) +
        kpi('coral', 'calendar', 'غایب / موجه', vals.length ? fa(away) : '—', late ? fa(late) + ' تأخیر' : 'بدونِ تأخیر', { nav: 'attendance' }) +
        kpi('honey', 'clipboard', 'گزارشِ ثبت‌شده', fa(repN) + '<small class="dx-of">/' + fa(N) + '</small>', fa(pct(repN, N)) + '٪ پوشش', { nav: 'dailyreport' }) +
        kpi('lilac', 'chat', 'پیامِ خوانده‌نشده', fa(unread), unread ? 'منتظرِ پاسخ' : 'همه خوانده شد', { nav: 'messages' }) +
        kpi(un ? 'coral' : 'sky', 'shield', 'حادثه بدونِ تأیید', fa(un), un ? 'نیازمندِ پیگیری' : 'مورد بازی نیست', { nav: 'incidents' }));
      /* حالِ خانه */
      var ents = (S.hf && S.hf.entries) || [], mc = {};
      ents.forEach(function (e) { if (e.mood) mc[e.mood] = (mc[e.mood] || 0) + 1; });
      var items = Object.keys(MOOD).filter(function (k) { return mc[k]; }).map(function (k) { return { label: MOOD[k][0] + ' ' + MOOD[k][1], value: mc[k], color: MOOD_COLOR[k] }; });
      fill(root, 'dxMood', items.length ? '<div class="dx-dl">' + D.donut(items, { size: 118, center: fa(ents.length), sub: 'بازخورد' }) + D.legend(items) + '</div>' : empty('heart', 'هنوز بازخوردِ خانه‌ای نیامده', 'اولیا حالِ فرزندشان را از داشبوردشان ثبت می‌کنند.'));
      /* حادثه‌ها و تحویل */
      pull('t-pick', function () { return api('pickup', 'board', {}); }, 20000).then(function (p) {
        var pk = p && p.success ? p.pickups || [] : [], act = pk.filter(function (x) { return x.status === 'Active'; }).length, inc = S.inc && S.inc.success ? S.inc.incidents || [] : [];
        fill(root, 'dxSafe', '<div class="dx-mini3 two"><div><small>حادثه‌ی باز</small><b class="' + (un ? 'bad' : '') + '">' + fa(inc.filter(function (x) { return x.status === 'Open'; }).length) + '</b></div><div><small>تحویلِ امروز</small><b>' + fa(pk.length) + '</b></div></div>' +
          '<button type="button" class="dx-strip" data-nav="pickup">' + icon('qr') + '<span>تحویلِ فعال</span>' + (act ? pill('warn', fa(act)) : pill('ok', 'ندارد')) + '</button>');
      });
    });

    /* روندِ هفتگی */
    var days = []; for (var i = 6; i >= 0; i--) days.push(isoDay(i));
    Promise.all(days.map(function (dd) { return pull('t-att-' + dd, function () { return api('teacher', 'getAttendanceForDate', { dateStr: dd }); }, dd === d ? 15000 : 120000); })).then(function (res) {
      var vals = res.map(function (r) { var a = Object.keys(r.records || {}).map(function (k) { return r.records[k]; }); return a.length ? Math.round(a.filter(function (v) { return v === 'Present' || v === 'Late'; }).length / a.length * 100) : null; });
      var any = vals.some(function (v) { return v != null; });
      var avgv = any ? Math.round(vals.filter(function (v) { return v != null; }).reduce(function (a, b) { return a + b; }, 0) / vals.filter(function (v) { return v != null; }).length) : null;
      fill(root, 'dxWeek', any ? '<div class="dx-trend-top"><div><small>میانگینِ هفته</small><b>' + fa(avgv) + '٪</b></div><div><small>روزهای ثبت‌شده</small><b>' + fa(vals.filter(function (v) { return v != null; }).length) + '/۷</b></div></div><div class="dx-chart">' +
        D.areaChart({ labels: days.map(dayLabel), max: 100, min: 0, h: 180, series: [{ name: 'درصدِ حضور', color: 'sky', values: vals }], yFmt: function (v) { return fa(Math.round(v)) + '٪'; }, tipFmt: function (v) { return fa(v) + '٪'; }, label: 'حضورِ هفتگی' }) + '</div>' : empty('activity', 'حضوری در هفته‌ی اخیر ثبت نشده', 'با ثبتِ حضور و غیاب، روندِ هفتگی ظاهر می‌شود.'));
    });

    /* رشد و مهارت */
    pull('t-growth', function () { return api('growth', 'getMyClassGrowthOverview', {}); }, 60000).then(function (r) {
      if (!r.success) { fill(root, 'dxSkill', empty('sprout', 'داده‌ی رشد در دسترس نیست', r.message || '')); fill(root, 'dxNeed', empty('target', 'داده‌ای نیست', '')); return; }
      var cat = r.catalog || [], sts = r.students || {}, ids = Object.keys(sts), tot = { Mastered: 0, Practicing: 0, NotStarted: 0 };
      var byArea = cat.map(function (g) {
        var m = 0, p = 0, all = g.skills.length * (ids.length || 1);
        ids.forEach(function (id) { g.skills.forEach(function (sk) { var s = sts[id].skills[sk.key] || 'NotStarted'; tot[s] = (tot[s] || 0) + 1; if (s === 'Mastered') m++; else if (s === 'Practicing') p++; }); });
        return { area: g.area, label: AREA_SHORT[g.area] || g.areaLabel, full: g.areaLabel, mastered: pct(m, all), practicing: pct(p, all), progress: pct(m + p * 0.5, all) };
      });
      var totAll = tot.Mastered + tot.Practicing + tot.NotStarted;
      fill(root, 'dxSkill', byArea.length && ids.length ? '<div class="dx-skill">' + D.radar(byArea.map(function (a) { return a.label; }), byArea.map(function (a) { return a.progress; }), 'lilac') +
        '<div class="dx-skill-s">' + D.stackBar([{ label: 'تسلط یافته', value: tot.Mastered, color: 'sage' }, { label: 'در حال تمرین', value: tot.Practicing, color: 'honey' }, { label: 'شروع نشده', value: tot.NotStarted, color: 'line-2' }], { lg: true }) +
        '<ul class="dx-leg"><li><i style="background:var(--p-sage)"></i><span>تسلط</span><b>' + fa(pct(tot.Mastered, totAll)) + '٪</b></li><li><i style="background:var(--p-honey)"></i><span>در تمرین</span><b>' + fa(pct(tot.Practicing, totAll)) + '٪</b></li><li><i style="background:var(--p-line-2)"></i><span>شروع‌نشده</span><b>' + fa(pct(tot.NotStarted, totAll)) + '٪</b></li></ul></div></div>' : empty('sprout', 'هنوز مهارتی ثبت نشده', 'با ثبتِ رشد، نقشه‌ی کلاس ساخته می‌شود.'));
      /* نیازمندِ ثبت */
      var today = Date.now();
      var need = students.map(function (s) {
        var x = sts[s.id] || { logCount: 0, lastLog: '' };
        var days = x.lastLog ? Math.floor((today - new Date(x.lastLog).getTime()) / 86400000) : 999;
        return { s: s, logs: x.logCount, days: days };
      }).sort(function (a, b) { return b.days - a.days; }).slice(0, 4);
      fill(root, 'dxNeed', need.length ? need.map(function (x) {
        return '<div class="dx-row t-honey">' + av(x.s.fullName, x.s.imageUrl) + '<span class="dx-rt"><b>' + esc(x.s.fullName) + '</b><small>' + (x.days === 999 ? 'هنوز ثبتی ندارد' : 'آخرین ثبت: ' + fa(x.days) + ' روز پیش') + '</small></span><span class="dx-re">' + pill(x.days > 14 ? 'warn' : 'ok', fa(x.logs) + ' ثبت') + '</span></div>';
      }).join('') : empty('target', 'دانش‌آموزی نیست', ''));
    });

    /* رضایت‌نامه */
    pull('t-cons', function () { return api('consentForms', 'listConsentForms', {}); }, 60000).then(function (r) {
      var forms = (r && r.forms || []).filter(function (f) { return f.status === 'Approved' && f.progress; }).slice(0, 3), pend = (r && r.forms || []).filter(function (f) { return f.status === 'Pending'; }).length;
      setBadge(root, 'consentforms', pend);
      fill(root, 'dxCons', forms.length || pend ? '<div class="dx-hb prog">' + forms.map(function (f) { var p = f.progress; return '<div><span>' + esc(f.title) + '</span>' + D.stackBar([{ label: 'امضا', value: p.signed, color: 'sage' }, { label: 'رد', value: p.declined, color: 'coral' }, { label: 'منتظر', value: p.pending, color: 'line-2' }]) + '<b>' + fa(p.signed) + '/' + fa(p.total) + '</b></div>'; }).join('') + '</div>' + (pend ? '<p class="dx-fine warn">' + fa(pend) + ' فرم منتظرِ تأییدِ مدیریت است.</p>' : '') : empty('shield', 'فرمِ رضایتِ فعالی ندارید', 'از «فرم‌های رضایت» می‌توانید فرمِ جدید بسازید.'));
    });

    /* تولد و حساسیت */
    (function () {
      var jm = window.HanaJ && window.HanaJ.toJ ? window.HanaJ.toJ(new Date()) : null, list = [];
      if (jm) students.forEach(function (s) { if (!s.birthDate) return; var j = window.HanaJ.toJ(s.birthDate); if (j && j.jm === jm.jm) list.push({ s: s, day: j.jd }); });
      list.sort(function (a, b) { return a.day - b.day; });
      var html = list.slice(0, 3).map(function (x) { return '<div class="dx-row t-honey">' + av(x.s.fullName, x.s.imageUrl) + '<span class="dx-rt"><b>' + esc(x.s.fullName) + '</b><small>تولد: ' + fa(x.day) + ' ' + window.HanaJ.MONTHS[jm.jm - 1] + '</small></span><span class="dx-re">' + (x.day === jm.jd ? pill('warn', '🎂 امروز') : '') + '</span></div>'; }).join('') +
        allergic.slice(0, 3).map(function (s) { return '<div class="dx-row t-coral">' + av(s.fullName, s.imageUrl) + '<span class="dx-rt"><b>' + esc(s.fullName) + '</b><small>حساسیت: ' + esc(s.allergies) + '</small></span><span class="dx-re">' + pill('bad', 'مراقبت') + '</span></div>'; }).join('');
      fill(root, 'dxBday', html || empty('cake', 'موردی نیست', 'تولدِ این ماه یا حساسیتِ ثبت‌شده‌ای وجود ندارد.'));
    })();

    /* فیش حقوقی */
    pull('t-pay', function () { return api('teacher', 'getMyPayslips', {}); }, 120000).then(function (r) {
      var l = r && r.salaries || [];
      fill(root, 'dxPay', l.length ? '<div class="dx-pay"><small>' + esc(l[0].forMonthLabel || l[0].dateJ || '') + '</small><b>' + money(l[0].amount) + '</b>' +
        (l[0].bonus ? '<span class="good">+ ' + short(l[0].bonus) + ' پاداش</span>' : '') + (l[0].deduction ? '<span class="bad">− ' + short(l[0].deduction) + ' کسورات</span>' : '') + '</div>' +
        (l.length > 1 ? D.areaChart({ labels: l.slice(0, 6).reverse().map(function (x) { return x.forMonthLabel || ''; }), h: 110, series: [{ name: 'حقوق', color: 'sky', values: l.slice(0, 6).reverse().map(function (x) { return x.amount; }) }], tipFmt: function (v) { return money(v); }, label: 'روندِ حقوق' }) : '') : empty('wallet', 'فیشی ثبت نشده', 'پس از پرداختِ حقوق، این‌جا می‌آید.'));
    });
  }

  /* ======================================================================
   *  ولی
   * ====================================================================== */
  var pickedChild = '';
  function renderParent(view) {
    view.innerHTML = shell('dx-parent', '<div class="dx-card"><div class="dx-cb">' + D.skel(4) + '</div></div>');
    api('parent', 'getParentChildrenList', {}).then(function (res) {
      var kids = (res && res.children) || [];
      if (!res.success || !kids.length) { view.innerHTML = shell('dx-parent', '<div class="dx-card"><div class="dx-cb">' + empty('heart', 'هنوز فرزندی متصل نشده', (res && res.message) || 'با مدیریتِ مجموعه تماس بگیرید.') + '</div></div>'); return; }
      var cur = kids.filter(function (k) { return k.id === pickedChild; })[0] || kids.filter(function (k) { return k.status === 'Active'; })[0] || kids[0];
      pickedChild = cur.id;
      var sw = kids.length > 1 ? '<div class="dx-kids" role="tablist" aria-label="انتخابِ فرزند">' + kids.map(function (k) {
        return '<button type="button" role="tab" aria-selected="' + (k.id === pickedChild) + '" class="dx-kid' + (k.id === pickedChild ? ' on' : '') + '" data-kid="' + esc(k.id) + '">' + av(k.fullName, k.imageUrl) + '<span>' + esc(k.fullName) + '</span></button>';
      }).join('') + '</div>' : '';
      view.innerHTML = shell('dx-parent', sw + '<div id="dxPBody">' + '<div class="dx-card"><div class="dx-cb">' + D.skel(4) + '</div></div></div>');
      wire(view);
      Array.prototype.forEach.call(view.querySelectorAll('[data-kid]'), function (b) { b.addEventListener('click', function () { pickedChild = b.getAttribute('data-kid'); renderParent(view); }); });
      loadChild(view, cur);
    }).catch(function (e) { view.innerHTML = shell('dx-parent', '<div class="dx-card"><div class="dx-cb">' + empty('users', 'خطا در ارتباط با سرور', e.message || '') + '</div></div>'); });
  }

  function loadChild(view, kid) {
    var body = view.querySelector('#dxPBody'), sid = kid.id, d = D.todayIso();
    var P = {};
    pull('p-dash-' + sid, function () { return api('parent', 'getParentChildDashboard', { studentId: sid }); }, 30000).then(function (res) {
      if (!body.isConnected || pickedChild !== sid) return;
      if (!res.success) { body.innerHTML = '<div class="dx-card"><div class="dx-cb">' + empty('users', 'خطا', res.message || '') + '</div></div>'; return; }
      var st = res.student, att = res.attendance || {}, fin = res.finance || {};
      var attRate = att.rate, finPaid = fin.totalCharged ? pct(fin.totalPaid, fin.totalCharged) : null;
      body.innerHTML =
        D.hero({ cls: 'is-parent', sub: 'گزارشِ امروز، حضور، رشد، مالی و پیام‌ها — همه‌چیزِ ' + st.fullName + ' یک‌جا.',
          chips: [['layers', esc(st.className || '—'), 'کلاس'], ['userTie', esc(st.teacherName || '—'), 'مربی']].concat(st.teacherPhone ? [['phone', '<a href="tel:' + esc(st.teacherPhone) + '" class="dx-tel">تماس</a>', 'با مربی']] : []),
          rings: D.heroRings([{ label: 'حضورِ ۳۰ روز', value: attRate, color: 'sage-2' }, { label: 'تسلطِ مهارت‌ها', value: null, color: 'honey-2' }, { label: 'پرداختِ شهریه', value: finPaid, color: 'sky' }], '<b>' + av(st.fullName, st.imageUrl, 'xl') + '</b>') }) +
        D.dock([['dailyreport', 'clipboard', 'گزارشِ روزانه', 'honey'], ['growth', 'sprout', 'رشد و مهارت', 'sage'], ['skillmap', 'target', 'نقشه‌ی مهارت', 'lilac'], ['growthreports', 'scroll', 'کارنامه‌ها', 'lilac'],
          ['homefeedback', 'heart', 'بازخوردِ خانه', 'coral'], ['myfinance', 'wallet', 'شهریه و پرداخت', 'honey'], ['messages', 'chat', 'پیام‌ها', 'sage'], ['album', 'image', 'آلبوم', 'sky'],
          ['pickup', 'qr', 'تحویلِ امن', 'sage'], ['incidents', 'alert', 'حادثه و بهداشت', 'coral'], ['consentforms', 'shield', 'رضایت‌نامه‌ها', 'coral'], ['contracts', 'scroll', 'قرارداد', 'lilac'], ['settings', 'settings', 'تنظیمات', 'sky']]) +
        grid([
          '<div class="dx-kpis dx-span" id="dxKpis"></div>',
          card({ id: 'dxDaily', cls: 's7', tone: 'honey', icon: 'clipboard', title: 'گزارشِ امروز', sub: 'از مربیِ ' + (st.teacherName || 'کلاس'), right: more('dailyreport', 'همه‌ی گزارش‌ها'), sk: 4, body: dailyHtml(res.latestReport) }),
          card({ id: 'dxAttn', cls: 's5', tone: 'coral', icon: 'bell', title: 'نیازمندِ توجه', sub: 'کارهایی که از شما منتظرند', sk: 4 }),
          card({ id: 'dxAtt', cls: 's5', tone: 'sage', icon: 'calendar', title: 'حضور و غیاب · ۳۰ روز', sub: 'هر مربع یک روز', body: attHtml(att) }),
          card({ id: 'dxFin', cls: 's7', tone: 'honey', icon: 'wallet', title: 'وضعیتِ مالی', sub: 'شهریه، اقساط و درخواست‌های پرداخت', right: more('myfinance', 'شهریه و پرداخت'), sk: 4 }),
          card({ id: 'dxGrow', cls: 's5', tone: 'lilac', icon: 'sprout', title: 'پروفایلِ رشد', sub: 'تسلط در پنج حوزه‌ی مونته‌سوری', right: more('growth', 'پرونده‌ی کامل'), sk: 4 }),
          card({ id: 'dxWork', cls: 's4', tone: 'sky', icon: 'clock', title: 'زمانِ کار در هر حوزه', sub: 'مجموعِ دقیقه‌های ثبت‌شده', sk: 3 }),
          card({ id: 'dxLogs', cls: 's3', tone: 'honey', icon: 'award', title: 'استعدادها و ثبت‌ها', sub: 'آخرین یادداشت‌ها', flush: true, sk: 3 }),
          card({ id: 'dxHome', cls: 's5', tone: 'coral', icon: 'heart', title: 'امروز در خانه چطور بود؟', sub: 'با یک ضربه به مربی خبر دهید', sk: 2 }),
          card({ id: 'dxAlbum', cls: 's7', tone: 'sky', icon: 'image', title: 'تازه‌ترین عکس‌ها', sub: 'از آلبومِ کلاس', right: more('album', 'آلبوم'), sk: 2 })
        ]);
      var root = after(view);
      drawKpis(root, res); loadParentSections(root, kid, res);
    }).catch(function (e) { if (body.isConnected) body.innerHTML = '<div class="dx-card"><div class="dx-cb">' + empty('users', 'خطا در ارتباط با سرور', e.message || '') + '</div></div>'; });

    function dailyHtml(rep) {
      if (!rep) return empty('clipboard', 'هنوز گزارشی ثبت نشده', 'به‌محضِ ثبتِ مربی، این‌جا نمایش داده می‌شود.');
      var mood = rep.mood && MOOD[rep.mood] ? MOOD[rep.mood] : null;
      var tile = function (ic, l, v) { return v ? '<div class="dx-dtile"><span>' + icon(ic) + '</span><small>' + l + '</small><b>' + esc(v) + '</b></div>' : ''; };
      return '<div class="dx-daily"><span class="dx-mood">' + (mood ? mood[0] : '🙂') + '</span><div><h4>' + (mood ? esc(mood[1]) + ' بود' : 'گزارشِ روز') + '</h4><small>' + esc(rep.dateLabel || '') + '</small></div></div>' +
        '<div class="dx-dtiles">' + tile('heart', 'غذا', rep.meal) + '</div>' +
        (rep.activities ? '<p class="dx-para"><b>فعالیت‌ها: </b>' + esc(rep.activities) + '</p>' : '') +
        (rep.skillsNotes ? '<p class="dx-para"><b>یادداشتِ مربی: </b>' + esc(rep.skillsNotes) + '</p>' : '') +
        (rep.homeTip ? '<p class="dx-tip-box">' + icon('sparkle') + '<span>' + esc(rep.homeTip) + '</span></p>' : '');
    }
    function attHtml(att) {
      var days = att.days || [];
      if (!days.length) return empty('calendar', 'حضوری ثبت نشده', 'در ۳۰ روزِ اخیر.');
      return '<div class="dx-dl">' + D.gauge(att.rate || 0, 'نرخِ حضور', att.rate >= 85 ? 'sage' : att.rate >= 65 ? 'honey' : 'coral') + '<ul class="dx-leg"><li><i style="background:var(--p-sage)"></i><span>حاضر</span><b>' + fa(att.present || 0) + '</b></li><li><i style="background:var(--p-sky)"></i><span>موجه</span><b>' + fa(att.excused || 0) + '</b></li><li><i style="background:var(--p-coral)"></i><span>غایب</span><b>' + fa(att.absent || 0) + '</b></li></ul></div>' +
        '<div class="dx-heat">' + days.map(function (x) { var t = x.status === 'Present' ? 'sage' : x.status === 'Excused' ? 'sky' : x.status === 'Absent' ? 'coral' : 'line-2'; return '<i style="background:' + col(t) + '" data-tip="' + esc('<b>' + (window.HanaJ ? window.HanaJ.show(x.date) : esc(x.date)) + '</b><span>' + (x.status === 'Present' ? 'حاضر' : x.status === 'Excused' ? 'غیبتِ موجه' : x.status === 'Absent' ? 'غایب' : '—') + '</span>') + '"></i>'; }).join('') + '</div>';
    }
    function drawKpis(root, res) {
      var att = res.attendance || {}, fin = res.finance || {};
      var finTone = fin.status === 'debt' ? 'coral' : fin.status === 'partial' ? 'honey' : 'sage', finTxt = fin.status === 'debt' ? 'بدهکار' : fin.status === 'partial' ? 'پرداختِ بخشی' : fin.status === 'paid' ? 'تسویه' : 'بدونِ شارژ';
      fill(root, 'dxKpis',
        kpi('sage', 'checkCirc', 'حضورِ ۳۰ روز', att.rate == null ? '—' : '<span data-count="' + att.rate + '" data-suf="٪">' + fa(att.rate) + '٪</span>', fa(att.present || 0) + ' روز حاضر از ' + fa(att.total || 0), { spark: att.days && att.days.length > 2 ? D.spark(att.days.map(function (x) { return x.status === 'Present' ? 1 : x.status === 'Excused' ? 0.5 : 0; }), 'sage') : '' }) +
        kpi(finTone, 'wallet', 'مانده‌حساب', money(fin.balance), finTxt, { nav: 'myfinance', sm: true }) +
        '<div class="dx-kpi dx-kpi-lazy t-lilac" id="dxKUnread"><span class="dx-kpi-top"><span class="dx-kpi-ic">' + icon('chat') + '</span><span class="dx-kpi-l">پیام و اعلان</span></span><span class="dx-kpi-v">…</span><span class="dx-kpi-s">خوانده‌نشده</span></div>' +
        '<div class="dx-kpi dx-kpi-lazy t-sky" id="dxKSkill"><span class="dx-kpi-top"><span class="dx-kpi-ic">' + icon('sprout') + '</span><span class="dx-kpi-l">مهارتِ تسلط‌یافته</span></span><span class="dx-kpi-v">…</span><span class="dx-kpi-s">در پرونده‌ی رشد</span></div>');
    }
  }

  function loadParentSections(root, kid, res) {
    var sid = kid.id, d = D.todayIso(), P = {};
    var NAVKEY = 'hn';
    function attn() {
      var it = [];
      if (P.cons && P.cons.success) { var pend = (P.cons.forms || []).filter(function (f) { return f.decision === 'Pending' && String(f.studentId) === String(sid); }).length; if (pend) it.push({ s: 3, tone: 'coral', ic: 'shield', t: fa(pend) + ' رضایت‌نامه منتظرِ امضا', sub: 'پیش از مهلت پاسخ دهید', nav: 'consentforms' }); setBadge(root, 'consentforms', pend); }
      if (P.inc && P.inc.success && P.inc.unack > 0) it.push({ s: 3, tone: 'coral', ic: 'alert', t: fa(P.inc.unack) + ' گزارشِ حادثه بدونِ تأیید', sub: 'لطفاً مطالعه و تأیید کنید', nav: 'incidents' }); setBadge(root, 'incidents', P.inc && P.inc.unack);
      if (P.ct && P.ct.success && !P.ct.contractSigned) it.push({ s: 2, tone: 'lilac', ic: 'scroll', t: 'قراردادِ ثبت‌نام امضا نشده', sub: P.ct.tuitionTitle || 'امضای دیجیتال', nav: 'contracts' });
      if (P.inst && P.inst.success) { var late = (P.inst.items || []).filter(function (x) { return x.remaining > 0 && x.daysLate > 0; }); if (late.length) it.push({ s: 3, tone: 'coral', ic: 'wallet', t: fa(late.length) + ' قسطِ سررسیدگذشته', sub: 'مجموع ' + money(late.reduce(function (a, x) { return a + x.remaining; }, 0)), nav: 'myfinance' }); }
      if (P.pk && P.pk.success && (P.pk.pendingApprovals || []).length) it.push({ s: 2, tone: 'honey', ic: 'qr', t: fa(P.pk.pendingApprovals.length) + ' تحویل منتظرِ تأییدِ شما', sub: 'تأییدِ اجازه‌ی تحویلِ فرزند', nav: 'pickup' });
      if (P.ann && P.ann.success) { var ur = (P.ann.announcements || []).filter(function (a) { return !a.read; }).length; if (ur) it.push({ s: 1, tone: 'sky', ic: 'megaphone', t: fa(ur) + ' اطلاعیه‌ی جدید', sub: 'از مجموعه و مربی', nav: 'messages' }); }
      if (P.pr && P.pr.success) { var pp = (P.pr.requests || []).filter(function (x) { return x.status === 'Pending'; }).length; if (pp) it.push({ s: 0, tone: 'honey', ic: 'inbox', t: fa(pp) + ' پرداخت در انتظارِ تأیید', sub: 'در حالِ بررسی توسطِ مدیریت', nav: 'myfinance' }); }
      it.sort(function (a, b) { return b.s - a.s; });
      fill(root, 'dxAttn', it.length ? '<div class="dx-attn">' + it.slice(0, 6).map(function (x) { return '<button type="button" class="dx-at t-' + x.tone + ' s' + x.s + '" data-nav="' + x.nav + '"><span class="dx-at-ic">' + icon(x.ic) + '</span><span class="dx-at-t"><b>' + x.t + '</b><small>' + esc(x.sub) + '</small></span>' + icon('chevL') + '</button>'; }).join('') + '</div>' : empty('check', 'همه‌چیز مرتب است', 'کاری از شما منتظر نیست.'));
    }
    var unreadMsg = 0, unreadAnn = 0;
    function unreadKpi() { var k = root.querySelector('#dxKUnread'); if (!k) return; k.querySelector('.dx-kpi-v').textContent = fa(unreadMsg + unreadAnn); k.classList.add('is-link'); k.setAttribute('data-nav', 'messages'); wire(k.parentNode); setBadge(root, 'messages', unreadMsg + unreadAnn); }

    pull('msg', function () { return api('messages', 'getUnreadMessageCount', {}); }, 15000).then(function (r) { unreadMsg = (r && r.count) || 0; unreadKpi(); });
    pull('p-ann', function () { return api('messages', 'getAnnouncementsForParent', {}); }, 30000).then(function (r) { P.ann = r; unreadAnn = 0; attn(); });
    pull('p-cons', function () { return api('consentForms', 'getMyConsentForms', {}); }, 30000).then(function (r) { P.cons = r; attn(); });
    pull('p-inc', function () { return api('incidents', 'list', { studentId: sid }); }, 30000).then(function (r) { P.inc = r; attn(); });
    pull('p-ct-' + sid, function () { return api('contracts', 'getMyContractsStatus', { studentId: sid }); }, 60000).then(function (r) { P.ct = r; attn(); });
    pull('p-pk', function () { return api('pickup', 'myPickups', {}); }, 30000).then(function (r) { P.pk = r; attn(); });
    pull('p-pr-' + sid, function () { return api('payments', 'getMyPaymentRequests', { studentId: sid }); }, 30000).then(function (r) { P.pr = r; attn(); finDraw(); });
    pull('p-inst-' + sid, function () { return api('installments', 'getMyInstallmentSchedule', { studentId: sid }); }, 30000).then(function (r) { P.inst = r; attn(); finDraw(); });

    function finDraw() {
      if (!P.inst || !P.pr) return;
      var fin = res.finance || {}, items = P.inst.success ? P.inst.items || [] : [];
      var charged = fin.totalCharged || 0, paid = fin.totalPaid || 0, rem = Math.max(charged - paid, 0);
      var open = items.filter(function (x) { return x.remaining > 0; }).sort(function (a, b) { return (a.dueDateRaw || 9e15) - (b.dueDateRaw || 9e15); });
      var reqs = P.pr.success ? (P.pr.requests || []).slice(0, 3) : [];
      var RT = { Pending: ['warn', 'در انتظارِ تأیید'], Approved: ['ok', 'تأییدشده'], Rejected: ['bad', 'ردشده'] };
      fill(root, 'dxFin', (charged ? '<div class="dx-dl">' + D.donut([{ label: 'پرداخت‌شده', value: paid, color: 'sage' }, { label: 'باقی‌مانده', value: rem, color: rem ? 'coral' : 'line-2' }], { size: 124, center: fa(pct(paid, charged)) + '٪', sub: 'پرداخت‌شده' }) +
        '<div class="dx-mini3 col"><div><small>کلِ شارژ</small><b>' + money(charged) + '</b></div><div><small>پرداخت‌شده</small><b class="good">' + money(paid) + '</b></div><div><small>باقی‌مانده</small><b class="' + (rem ? 'bad' : '') + '">' + money(rem) + '</b></div></div></div>' : empty('wallet', 'شارژی ثبت نشده', 'شهریه که ثبت شود، این‌جا می‌آید.')) +
        (open.length ? '<div class="dx-sub">قسط‌های پیشِ رو</div>' + open.slice(0, 3).map(function (x) {
          var late = x.daysLate > 0;
          return row(late ? 'coral' : 'honey', late ? 'alert' : 'clock', esc(x.title || 'شارژ'), esc(x.dueDateLabel || ''), '<span class="dx-money ' + (late ? 'bad' : '') + '">' + short(x.remaining) + '</span>', 'myfinance');
        }).join('') : '') +
        (reqs.length ? '<div class="dx-sub">آخرین درخواست‌های پرداخت</div>' + reqs.map(function (x) { var t = RT[x.status] || ['', x.statusLabel || x.status]; return row('sky', 'inbox', money(x.amount), esc(x.methodLabel || '') + ' · ' + esc(x.submittedAt || ''), pill(t[0], t[1])); }).join('') : ''));
    }

    /* پروفایلِ رشد */
    pull('p-growth-' + sid, function () { return api('growth', 'getStudentGrowthProfile', { studentId: sid }); }, 60000).then(function (r) {
      if (!r.success) { fill(root, 'dxGrow', empty('sprout', 'پروفایلِ رشد در دسترس نیست', r.message || '')); fill(root, 'dxWork', empty('clock', 'داده‌ای نیست', '')); fill(root, 'dxLogs', empty('award', 'داده‌ای نیست', '')); return; }
      var cl = r.checklist || [], totM = 0, totAll = 0;
      var byArea = cl.map(function (g) {
        var m = g.skills.filter(function (s) { return s.status === 'Mastered'; }).length, p = g.skills.filter(function (s) { return s.status === 'Practicing'; }).length;
        totM += m; totAll += g.skills.length;
        return { area: g.area, label: AREA_SHORT[g.area] || g.areaLabel, v: pct(m + p * 0.5, g.skills.length), m: m, p: p, n: g.skills.length };
      });
      var kk = root.querySelector('#dxKSkill'); if (kk) { kk.querySelector('.dx-kpi-v').textContent = fa(totM); kk.querySelector('.dx-kpi-s').textContent = 'از ' + fa(totAll) + ' مهارت'; kk.classList.add('is-link'); kk.setAttribute('data-nav', 'growth'); wire(kk.parentNode); }
      var rg = root.querySelector('#dxRings'); if (rg) {
        var att = res.attendance || {}, fin = res.finance || {};
        fill(root, 'dxRings', D.heroRings([{ label: 'حضورِ ۳۰ روز', value: att.rate, color: 'sage-2' }, { label: 'تسلطِ مهارت‌ها', value: totAll ? pct(totM, totAll) : null, color: 'honey-2' }, { label: 'پرداختِ شهریه', value: fin.totalCharged ? pct(fin.totalPaid, fin.totalCharged) : null, color: 'sky' }], '<b>' + av(res.student.fullName, res.student.imageUrl, 'xl') + '</b>'));
      }
      fill(root, 'dxGrow', totAll ? '<div class="dx-skill">' + D.radar(byArea.map(function (a) { return a.label; }), byArea.map(function (a) { return a.v; }), 'lilac') + '<div class="dx-hb">' + byArea.map(function (a) {
        return '<div><span>' + esc(AREA_LABEL[a.area] || a.label) + '</span>' + D.stackBar([{ label: 'تسلط', value: a.m, color: 'sage' }, { label: 'در تمرین', value: a.p, color: 'honey' }, { label: 'شروع‌نشده', value: a.n - a.m - a.p, color: 'line-2' }]) + '<b>' + fa(a.m) + '/' + fa(a.n) + '</b></div>';
      }).join('') + '</div></div>' : empty('sprout', 'هنوز مهارتی ثبت نشده', ''));
      var wc = r.workCycleSummary || {}, wk = Object.keys(wc).filter(function (k) { return wc[k] > 0; });
      var items = wk.map(function (k) { return { label: AREA_LABEL[k] || r.areaLabels && r.areaLabels[k] || k, value: wc[k], color: AREA_COLOR[k] || 'sage' }; });
      var totMin = items.reduce(function (s, x) { return s + x.value; }, 0);
      fill(root, 'dxWork', items.length ? '<div class="dx-dl col">' + D.donut(items, { size: 112, center: fa(Math.round(totMin / 60 * 10) / 10 + '').replace('.', '٫'), sub: 'ساعت' }) + D.legend(items, function (x) { return fa(x.value) + ' د'; }) + '</div>' : empty('clock', 'زمانِ کاری ثبت نشده', 'مربی مدتِ کار را در ثبتِ رشد وارد می‌کند.'));
      var tl = (r.talentNotes || []).slice(0, 2).concat((r.logs || []).filter(function (l) { return !l.isTalentNote; }).slice(0, 3)).slice(0, 4);
      fill(root, 'dxLogs', tl.length ? tl.map(function (l) { return row(l.isTalentNote ? 'honey' : 'lilac', l.isTalentNote ? 'award' : 'sprout', esc(l.areaLabel || 'رشد'), esc(String(l.note || '').slice(0, 60)), ''); }).join('') : empty('award', 'ثبتی نیست', ''));
    });

    /* آلبوم */
    pull('p-album', function () { return api('album', 'getClassAlbumForParent', {}); }, 60000).then(function (r) {
      var all = (r && r.all) || [].concat(r && r.general || [], (r && r.byClass || []).reduce(function (a, c) { return a.concat(c.posts || []); }, []));
      all = all.filter(function (p) { return p.imageUrl; }).sort(function (a, b) { return (b.createdAtRaw || 0) - (a.createdAtRaw || 0); }).slice(0, 6);
      fill(root, 'dxAlbum', all.length ? '<div class="dx-photos">' + all.map(function (p) { return '<button type="button" class="dx-photo" data-nav="album"><img src="' + esc(p.imageUrl) + '" alt="' + esc(p.caption || '') + '" loading="lazy"><span>' + esc(p.scopeLabel || '') + '</span></button>'; }).join('') + '</div>' : empty('image', 'هنوز عکسی منتشر نشده', 'عکس‌هایی که مربی منتشر کند این‌جا می‌آید.'));
    });

    /* حالِ فرزند در خانه */
    pull('p-hf-' + sid + d, function () { return api('homeFeedback', 'getHomeFeedbackForDate', { studentId: sid, dateStr: d }); }, 5000).then(function (r) {
      var hf = r && r.success ? r.entry : null;
      fill(root, 'dxHome', '<div class="dx-moods" role="group" aria-label="حالِ فرزندتان در خانه">' + Object.keys(MOOD).map(function (k) {
        return '<button type="button" class="dx-m' + (hf && hf.mood === k ? ' on' : '') + '" data-mood="' + k + '" aria-pressed="' + !!(hf && hf.mood === k) + '"><span>' + MOOD[k][0] + '</span><small>' + MOOD[k][1] + '</small></button>';
      }).join('') + '</div><p class="dx-fine">برای ثبتِ جزئیات، از «بازخوردِ خانه» استفاده کنید.</p>');
      Array.prototype.forEach.call(root.querySelectorAll('[data-mood]'), function (b) {
        b.addEventListener('click', function () {
          var key = b.getAttribute('data-mood'), was = b.classList.contains('on');
          Array.prototype.forEach.call(root.querySelectorAll('.dx-m'), function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
          if (!was) { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); }
          api('homeFeedback', 'saveHomeFeedback', { studentId: sid, dateStr: d, form: { mood: was ? '' : key, traits: (hf && hf.traits) || [], note: (hf && hf.note) || '' } })
            .then(function (x) { toast(x.message || (x.success ? 'ذخیره شد' : 'خطا'), x.success ? 'success' : 'error'); D.dropCache(); })
            .catch(function (e) { toast(e.message || 'خطا', 'error'); });
        });
      });
    });
  }

  D.renderTeacher = renderTeacher;
  D.renderParent = renderParent;
})();
