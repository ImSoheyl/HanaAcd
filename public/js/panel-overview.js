/* ==========================================================================
 *  panel-overview.js — «نمای کلی» (Overview) برای چهار نقش: موسس، مدیر، مربی، ولی
 *  یک پوسته‌ی مشترک (هدر هوشمند ← KPI ← Bento ← پیشنهادها) + محتوای اختصاصیِ هر نقش.
 *  فقط از داده‌های واقعیِ موجود استفاده می‌شود (بدون روندِ ساختگی). باید بعد از panel.js لود شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel;
  if (!H) return;
  window.HANA_EXTRA_ICONS = Object.assign(window.HANA_EXTRA_ICONS || {}, {
    chevL: '<polyline points="15 18 9 12 15 6"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>'
  });
  var STATE = H.STATE, api = H.api, esc = H.escapeHtml, fa = H.fa, icon = H.icon, money = H.money,
      initials = H.initials, ROUTES = H.ROUTES, toast = H.toast;

  /* ---------------------------- ابزارها ---------------------------- */
  function todayIso() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function todayFa() {
    try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()); }
    catch (e) { return ''; }
  }
  function greet() {
    var h = new Date().getHours();
    return h < 5 ? 'شب‌بخیر' : h < 12 ? 'صبح‌بخیر' : h < 17 ? 'ظهرتان بخیر' : h < 21 ? 'عصرتان بخیر' : 'شب‌بخیر';
  }
  function firstName() { return esc((STATE.session.fullName || '').split(' ')[0] || ''); }
  function safe(p) { return p.catch(function () { return { success: false }; }); }
  function pct(a, b) { return b > 0 ? Math.round((a / b) * 100) : 0; }
  function mount(view) { return view.querySelector('.ov'); }

  /* ---------------------------- اجزای مشترک ---------------------------- */
  function head(title, sub, chips, actions) {
    return '<header class="ov-head">' +
      '<div class="ov-head-txt"><span class="ov-date"><i></i>' + esc(todayFa()) + '</span>' +
      '<h2>' + greet() + (firstName() ? '، <em>' + firstName() + '</em>' : '') + '</h2>' +
      '<p>' + esc(sub) + '</p>' +
      (chips && chips.length ? '<div class="ov-chips" id="ovChips">' + chips.join('') + '</div>' : '<div class="ov-chips" id="ovChips"></div>') +
      '</div>' +
      '<div class="ov-actions" role="group" aria-label="دسترسی سریع">' + (actions || []).map(function (a) {
        return '<button type="button" class="ov-act" data-nav="' + a[0] + '">' + icon(a[1]) + '<span>' + esc(a[2]) + '</span></button>';
      }).join('') + '</div></header>';
  }
  function chip(tone, text) { return '<span class="ov-chip ' + tone + '">' + text + '</span>'; }

  /** KPI: value + label + (اختیاری) ring یا نوارِ نسبت؛ هر کارت می‌تواند لینک باشد */
  function kpi(tone, ic, value, label, opt) {
    opt = opt || {};
    var extra = '';
    if (typeof opt.ratio === 'number') {
      extra = '<div class="ov-bar"><i data-w="' + Math.round(Math.max(0, Math.min(opt.ratio, 1)) * 100) + '%"></i></div>';
    }
    var tag = opt.nav ? 'button type="button" data-nav="' + opt.nav + '"' : 'div';
    var end = opt.nav ? 'button' : 'div';
    return '<' + tag + ' class="ov-kpi ' + tone + (opt.nav ? ' is-link' : '') + '"' + (opt.id ? ' id="' + opt.id + '"' : '') + '>' +
      '<span class="ov-kpi-ic" aria-hidden="true">' + icon(ic) + '</span>' +
      '<span class="ov-kpi-v' + (opt.sm ? ' sm' : '') + '">' + value + '</span>' +
      '<span class="ov-kpi-l">' + esc(label) + '</span>' + (opt.hint ? '<span class="ov-kpi-h">' + opt.hint + '</span>' : '') + extra +
      '</' + end + '>';
  }
  function card(cls, tone, ic, title, sub, right, body, flush) {
    return '<section class="ov-card ' + cls + '">' +
      '<div class="ov-card-h ' + tone + '"><span class="ov-card-ic" aria-hidden="true">' + icon(ic) + '</span>' +
      '<div class="ov-card-t"><h3>' + esc(title) + '</h3>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>' + (right || '') + '</div>' +
      '<div class="ov-card-b' + (flush ? ' flush' : '') + '">' + body + '</div></section>';
  }
  function link(nav, text) { return '<button type="button" class="ov-link" data-nav="' + nav + '">' + esc(text) + icon('chevL') + '</button>'; }
  function empty(ic, title, sub) {
    return '<div class="ov-empty"><span>' + icon(ic) + '</span><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
  }
  function skeleton(n) { var s = ''; for (var i = 0; i < n; i++) s += '<div class="ov-sk"></div>'; return s; }
  function row(tone, ic, title, sub, end) {
    return '<div class="ov-row ' + tone + '"><span class="ov-row-ic">' + icon(ic) + '</span>' +
      '<span class="ov-row-t"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + (end ? '<span class="ov-row-e">' + end + '</span>' : '') + '</div>';
  }
  function avatar(name, url) {
    return '<span class="ov-av">' + (url ? '<img src="' + esc(url) + '" alt="">' : esc(initials(name))) + '</span>';
  }

  /** پیشنهادهای هوشمندِ قاعده‌محور؛ هرکدام یک اقدامِ مشخص دارد */
  function suggestions(list) {
    list = list.filter(Boolean).slice(0, 4);
    if (!list.length) return card('ov-span-all', 't-sage', 'checkCirc', 'همه‌چیز مرتب است', 'فعلاً موردِ فوری‌ای برای پیگیری نیست.', '', empty('checkCirc', 'کارِ معوقه‌ای نیست', 'به‌محضِ نیازِ توجه، پیشنهادها این‌جا ظاهر می‌شوند.'));
    return '<section class="ov-sugg ov-span-all" aria-label="پیشنهادهای هوشمند"><h3>' + icon('sparkle') + 'پیشنهادهای امروز</h3><div class="ov-sugg-list">' +
      list.map(function (s) {
        return '<button type="button" class="ov-sg ' + s.tone + '" data-nav="' + s.nav + '"><b>' + esc(s.title) + '</b><small>' + esc(s.sub) + '</small><span>' + esc(s.cta) + icon('chevL') + '</span></button>';
      }).join('') + '</div></section>';
  }

  function finish(view) {
    var root = view;
    Array.prototype.forEach.call(root.querySelectorAll('[data-nav]'), function (el) {
      if (el.__ovWired) return; el.__ovWired = true;
      el.addEventListener('click', function () { location.hash = '#/' + el.getAttribute('data-nav'); });
    });
    H.hxAnimate(root);
    Array.prototype.forEach.call(root.querySelectorAll('.ov-card, .ov-kpi, .ov-sugg'), function (el, i) {
      el.style.setProperty('--i', Math.min(i, 12));
    });
  }
  function setChips(view, arr) { var c = view.querySelector('#ovChips'); if (c) c.innerHTML = arr.join(''); }
  function setSlot(view, id, html) { var el = view.querySelector('#' + id); if (el) { el.innerHTML = html; finish(view); } }

  /* ============================== مدیر / موسس ============================== */
  function renderAdmin(view) {
    var founder = STATE.session.role === 'Founder';
    var s = STATE.stats || {}, c = s.counts || { classes: 0, teachers: 0, students: 0, parents: 0 };
    var f = s.finance || { totalIncome: 0, totalOutflow: 0, netProfit: 0, outstandingDebt: 0 };
    var dist = s.classDistribution || [], top = s.topStudents || [];
    var classes = STATE.classes || [], students = STATE.students || [];
    var debtors = students.filter(function (x) { return x.status === 'Active' && x.financeStatus === 'debt'; });
    var full = classes.filter(function (k) { return k.capacity && k.studentCount / k.capacity >= 0.9; });
    var noTeacher = classes.filter(function (k) { return !k.teacherId; });
    var collection = f.totalIncome + f.outstandingDebt > 0 ? f.totalIncome / (f.totalIncome + Math.max(f.outstandingDebt, 0)) : 0;
    var moneyMax = Math.max(f.totalIncome, f.totalOutflow, Math.abs(f.netProfit), 1);
    var occupied = classes.reduce(function (a, k) { return a + (k.studentCount || 0); }, 0);
    var cap = classes.reduce(function (a, k) { return a + (Number(k.capacity) || 0); }, 0);

    var kpis = founder ?
      kpi('t-sage', 'wallet', money(f.totalIncome), 'درآمدِ کل', { sm: true, nav: 'finance', ratio: f.totalIncome / moneyMax }) +
      kpi(f.netProfit >= 0 ? 't-sky' : 't-coral', 'checkCirc', money(f.netProfit), 'سودِ خالص', { sm: true, nav: 'finance', ratio: Math.abs(f.netProfit) / moneyMax }) +
      kpi('t-coral', 'inbox', money(f.outstandingDebt), 'مطالباتِ وصول‌نشده', { sm: true, nav: 'finance', hint: fa(debtors.length) + ' خانواده بدهکار' }) +
      kpi('t-honey', 'layers', fa(pct(occupied, cap)) + '٪', 'اشغالِ ظرفیتِ کلاس‌ها', { nav: 'classes', ratio: cap ? occupied / cap : 0, hint: fa(occupied) + ' از ' + fa(cap) }) +
      kpi('t-lilac', 'users', fa(c.students), 'دانش‌آموزِ فعال', { nav: 'people', hint: fa(c.teachers) + ' مربی · ' + fa(c.classes) + ' کلاس' }) :
      kpi('t-sage', 'users', fa(c.students), 'دانش‌آموزِ فعال', { nav: 'people' }) +
      kpi('t-sky', 'userTie', fa(c.teachers), 'مربیِ فعال', { nav: 'people' }) +
      kpi('t-honey', 'layers', fa(pct(occupied, cap)) + '٪', 'اشغالِ ظرفیت', { nav: 'classes', ratio: cap ? occupied / cap : 0, hint: fa(occupied) + ' از ' + fa(cap) }) +
      kpi('t-coral', 'wallet', fa(debtors.length), 'خانواده‌ی بدهکار', { nav: 'finance', hint: 'پیگیریِ مالی' }) +
      kpi('t-lilac', 'inbox', '…', 'درخواستِ ثبت‌نامِ جدید', { nav: 'enrollments', id: 'ovKEnroll' });

    var distBody = dist.length ? dist.map(function (d, i) {
      var mx = Math.max.apply(null, dist.map(function (x) { return x.count; }).concat([1]));
      return '<div class="ov-bar-row"><span>' + esc(d.name) + '</span><div class="ov-bar"><i data-w="' + Math.round(d.count / mx * 100) + '%" style="background:' + esc(d.color || '') + '"></i></div><b>' + fa(d.count) + '</b></div>';
    }).join('') : empty('layers', 'کلاسی ثبت نشده', 'از بخشِ «کلاس‌ها» شروع کنید.');

    var rank = top.length ? top.map(function (t, i) {
      return row('t-sage', 'checkCirc', esc(t.fullName), 'حضورِ ماهانه', '<span class="ov-pill">' + fa(t.percentage) + '٪</span>');
    }).join('') : empty('checkCirc', 'حضوری ثبت نشده', 'با ثبتِ حضور و غیاب، برترین‌ها این‌جا می‌آیند.');

    var finBody = '<div class="ov-fin">' +
      [['t-sage', 'درآمد', f.totalIncome], ['t-coral', 'هزینه و حقوق', f.totalOutflow], [f.netProfit >= 0 ? 't-sky' : 't-coral', 'سودِ خالص', f.netProfit]].map(function (m) {
        return '<div class="ov-fin-i ' + m[0] + '"><small>' + m[1] + '</small><b>' + money(m[2]) + '</b><div class="ov-bar"><i data-w="' + Math.round(Math.abs(m[2]) / moneyMax * 100) + '%"></i></div></div>';
      }).join('') + '</div>' +
      '<div class="ov-meter"><div><small>نرخِ وصولِ شهریه</small><b>' + fa(Math.round(collection * 100)) + '٪</b></div><div class="ov-bar lg"><i data-w="' + Math.round(collection * 100) + '%"></i></div></div>';

    var debtBody = debtors.length ? debtors.slice(0, 5).map(function (d) {
      return row('t-coral', 'wallet', esc(d.fullName), esc(d.className || ''), '<span class="ov-pill bad">' + money(d.balance) + '</span>');
    }).join('') : empty('checkCirc', 'بدهیِ معوقه‌ای نیست', 'همه‌ی حساب‌ها تسویه یا بدونِ مانده‌اند.');

    var news = (STATE.news || []).slice(0, 4);
    var newsBody = news.length ? news.map(function (n) {
      return row('t-lilac', 'news', esc(n.title), esc(n.author || ''), n.status === 'Draft' ? '<span class="ov-pill warn">پیش‌نویس</span>' : '<span class="ov-pill">منتشرشده</span>');
    }).join('') : empty('news', 'هنوز خبری منتشر نشده', 'از «اخبار» یک اطلاعیه اضافه کنید.');

    var actions = founder ?
      [['finance', 'wallet', 'مالی'], ['people', 'users', 'اشخاص'], ['news', 'megaphone', 'خبر جدید'], ['enrollments', 'inbox', 'درخواست‌ها']] :
      [['attendance', 'calendar', 'حضور'], ['people', 'users', 'دانش‌آموزان'], ['messages', 'chat', 'پیام‌ها'], ['enrollments', 'inbox', 'درخواست‌ها']];

    view.innerHTML = '<div class="ov ov-' + (founder ? 'founder' : 'manager') + '">' +
      head('', founder ? 'تصویرِ مالی و رشدِ مجموعه در یک نگاه.' : 'عملیاتِ امروزِ مجموعه: حضور، گزارش‌ها و درخواست‌ها.', [], actions) +
      '<div class="ov-kpis ov-kpis-5">' + kpis + '</div>' +
      '<div class="ov-bento">' +
        (founder ? card('ov-w2', 't-honey', 'wallet', 'نمای مالی', 'درآمد، هزینه و نرخِ وصول', link('finance', 'گزارشِ کامل'), finBody)
                 : card('ov-w2', 't-sky', 'layers', 'توزیعِ دانش‌آموزان', 'سهمِ هر کلاس', link('classes', 'کلاس‌ها'), '<div class="ov-bars">' + distBody + '</div>')) +
        card('', 't-coral', 'wallet', founder ? 'بدهکارانِ اصلی' : 'مطالباتِ باز', fa(debtors.length) + ' خانواده', link('finance', 'مالی'), debtBody, true) +
        card('', 't-sage', 'checkCirc', 'برترین‌های حضور', 'بر اساسِ حضورِ ثبت‌شده', '', rank, true) +
        (founder ? card('', 't-sky', 'layers', 'توزیعِ دانش‌آموزان', 'سهمِ هر کلاس', link('classes', 'کلاس‌ها'), '<div class="ov-bars">' + distBody + '</div>') : card('', 't-honey', 'calendar', 'امروزِ مدرسه', 'حضور و گزارشِ روزانه', '', '<div id="ovToday">' + skeleton(3) + '</div>')) +
        card('', 't-lilac', 'megaphone', 'اخبار و اطلاعیه‌ها', 'محتوای صفحه‌ی اصلیِ سایت', link('news', 'مدیریت'), newsBody, true) +
      '</div>' +
      '<div id="ovSugg" class="ov-span-all"></div></div>';
    finish(view);

    /* بارگذاریِ ناهمگام: درخواست‌های جدید، پیام‌های خوانده‌نشده، پوششِ گزارشِ روزانه */
    var d = todayIso();
    Promise.all([
      safe(api('enrollment', 'getEnrollmentsList', {})),
      safe(api('messages', 'getUnreadMessageCount', {})),
      safe(api('dailyReport', 'getAllStudentsDailyReportStatus', { dateStr: d }))
    ]).then(function (r) {
      var newEnroll = (r[0].enrollments || []).filter(function (e) { return e.status === 'New'; }).length;
      var unread = (r[1] && r[1].count) || 0;
      var rep = r[2] && r[2].records ? Object.keys(r[2].records).length : 0;
      var kEl = view.querySelector('#ovKEnroll .ov-kpi-v'); if (kEl) kEl.textContent = fa(newEnroll);
      var chips = [];
      if (unread) chips.push(chip('warn', fa(unread) + ' پیامِ خوانده‌نشده'));
      if (newEnroll) chips.push(chip('info', fa(newEnroll) + ' درخواستِ جدید'));
      chips.push(chip('ok', fa(c.students) + ' دانش‌آموزِ فعال'));
      setChips(view, chips);
      if (!founder) {
        setSlot(view, 'ovToday', '<div class="ov-today"><div><b>' + fa(rep) + '</b><small>گزارشِ روزانه ثبت‌شده</small></div><div><b>' + fa(Math.max(c.students - rep, 0)) + '</b><small>بدونِ گزارش</small></div></div>' +
          '<div class="ov-bar lg"><i data-w="' + pct(rep, c.students) + '%"></i></div>');
      }
      setSlot(view, 'ovSugg', suggestions([
        debtors.length ? { tone: 't-coral', nav: 'finance', title: fa(debtors.length) + ' خانواده بدهی دارند', sub: 'مجموعِ مطالباتِ باز ' + money(f.outstandingDebt), cta: 'پیگیریِ مالی' } : null,
        newEnroll ? { tone: 't-lilac', nav: 'enrollments', title: fa(newEnroll) + ' درخواستِ ثبت‌نامِ بررسی‌نشده', sub: 'پاسخِ سریع شانسِ ثبت‌نام را بالا می‌برد', cta: 'بررسی' } : null,
        full.length ? { tone: 't-honey', nav: 'classes', title: fa(full.length) + ' کلاس نزدیکِ ظرفیت', sub: full.slice(0, 2).map(function (k) { return k.name; }).join('، '), cta: 'مدیریتِ کلاس‌ها' } : null,
        noTeacher.length ? { tone: 't-sky', nav: 'classes', title: fa(noTeacher.length) + ' کلاس بدونِ مربی', sub: noTeacher.slice(0, 2).map(function (k) { return k.name; }).join('، '), cta: 'تخصیصِ مربی' } : null,
        !founder && c.students - rep > 0 ? { tone: 't-sage', nav: 'dailyreport', title: fa(c.students - rep) + ' گزارشِ روزانه ثبت نشده', sub: 'اولیا منتظرِ گزارشِ امروزند', cta: 'مشاهده' } : null
      ]));
    });
  }

  /* ================================= مربی ================================= */
  function renderTeacher(view) {
    var c = STATE.myClass;
    if (!c || !c.classId) {
      view.innerHTML = '<div class="ov"><div class="ov-card"><div class="ov-card-b">' + empty('layers', 'هنوز به کلاسی متصل نیستید', 'با مدیریتِ مجموعه تماس بگیرید تا کلاسی به شما اختصاص دهد.') + '</div></div></div>';
      return;
    }
    var students = c.students || [], n = students.length;
    var listBody = n ? students.map(function (st) {
      return '<div class="ov-row" data-sid="' + esc(st.id) + '">' + avatar(st.fullName, st.imageUrl) +
        '<span class="ov-row-t"><b>' + esc(st.fullName) + '</b><small>' + esc(st.parentName || 'ولیِ ثبت‌نشده') + '</small></span>' +
        '<span class="ov-row-e" data-st="' + esc(st.id) + '"></span></div>';
    }).join('') : empty('users', 'دانش‌آموزی ثبت نشده', 'به‌محضِ ثبتِ دانش‌آموز در این کلاس، این‌جا می‌آید.');

    view.innerHTML = '<div class="ov ov-teacher">' +
      head('', 'کارهای امروزِ کلاسِ ' + c.className + ' — به ترتیبِ اولویت.', [chip('ok', esc(c.className)), chip('info', fa(n) + ' دانش‌آموز')],
        [['attendance', 'calendar', 'ثبتِ حضور'], ['dailyreport', 'clipboard', 'گزارشِ روزانه'], ['growth', 'sprout', 'ثبتِ رشد'], ['album', 'image', 'آلبوم']]) +
      '<div class="ov-kpis ov-kpis-4">' +
        kpi('t-sage', 'checkCirc', '…', 'حاضرانِ امروز', { id: 'ovKPres', nav: 'attendance', ratio: 0 }) +
        kpi('t-coral', 'calendar', '…', 'غایب / تأخیر', { id: 'ovKAbs', nav: 'attendance' }) +
        kpi('t-honey', 'clipboard', '…', 'گزارشِ ثبت‌شده', { id: 'ovKRep', nav: 'dailyreport', ratio: 0 }) +
        kpi('t-lilac', 'chat', '…', 'پیامِ خوانده‌نشده', { id: 'ovKMsg', nav: 'messages' }) +
      '</div>' +
      '<div class="ov-bento">' +
        card('ov-w2 ov-r2', 't-sage', 'users', 'دانش‌آموزانِ کلاس', fa(n) + ' نفر', link('myclass', 'کلاسِ من'), '<div id="ovList">' + listBody + '</div>', true) +
        card('', 't-honey', 'clipboard', 'کارهای باقی‌مانده', 'امروز', '', '<div id="ovTodo">' + skeleton(3) + '</div>') +
        card('', 't-lilac', 'sprout', 'میان‌برهای ثبت', 'ورودِ سریعِ داده', '', '<div class="ov-qgrid">' +
          [['attendance', 'calendar', 'حضور و غیاب'], ['dailyreport', 'clipboard', 'گزارشِ گروهی'], ['growth', 'sprout', 'مهارت و رشد'], ['consent', 'shield', 'رضایت‌نامه‌ها']].map(function (q) {
            return '<button type="button" class="ov-q" data-nav="' + q[0] + '">' + icon(q[1]) + '<span>' + q[2] + '</span></button>';
          }).join('') + '</div>') +
      '</div><div id="ovSugg" class="ov-span-all"></div></div>';
    finish(view);

    var d = todayIso();
    Promise.all([
      safe(api('teacher', 'getAttendanceForDate', { dateStr: d })),
      safe(api('dailyReport', 'getMyClassDailyReportStatus', { dateStr: d })),
      safe(api('messages', 'getUnreadMessageCount', {}))
    ]).then(function (r) {
      var att = r[0].records || {}, rep = r[1].records || {}, unread = (r[2] && r[2].count) || 0;
      var vals = Object.keys(att).map(function (k) { return att[k]; });
      var present = vals.filter(function (v) { return v === 'Present' || v === 'Late'; }).length;
      var away = vals.filter(function (v) { return v === 'Absent' || v === 'Excused' || v === 'Late'; }).length;
      var taken = vals.length > 0, repN = Object.keys(rep).length;
      function set(id, txt, ratio) {
        var el = view.querySelector('#' + id); if (!el) return;
        el.querySelector('.ov-kpi-v').textContent = txt;
        var b = el.querySelector('.ov-bar i'); if (b && ratio != null) b.setAttribute('data-w', Math.round(ratio * 100) + '%');
      }
      set('ovKPres', taken ? fa(present) + '/' + fa(n) : '—', n ? present / n : 0);
      set('ovKAbs', taken ? fa(away) : '—');
      set('ovKRep', fa(repN) + '/' + fa(n), n ? repN / n : 0);
      set('ovKMsg', fa(unread));
      Array.prototype.forEach.call(view.querySelectorAll('[data-st]'), function (el) {
        var id = el.getAttribute('data-st'), st = att[id];
        var map = { Present: ['ok', 'حاضر'], Late: ['warn', 'تأخیر'], Absent: ['bad', 'غایب'], Excused: ['warn', 'موجه'] };
        el.innerHTML = (map[st] ? '<span class="ov-pill ' + map[st][0] + '">' + map[st][1] + '</span>' : '') + (rep[id] ? '<span class="ov-pill">گزارش ✓</span>' : '');
      });
      var todo = '';
      todo += row(taken ? 't-sage' : 't-coral', 'calendar', taken ? 'حضور و غیاب ثبت شد' : 'حضور و غیابِ امروز ثبت نشده', '', taken ? '' : '<button class="ov-link" data-nav="attendance">ثبت' + icon('chevL') + '</button>');
      todo += row(repN >= n && n ? 't-sage' : 't-honey', 'clipboard', repN >= n && n ? 'گزارشِ همه ثبت شد' : fa(Math.max(n - repN, 0)) + ' گزارشِ روزانه مانده', '', repN >= n && n ? '' : '<button class="ov-link" data-nav="dailyreport">ثبت' + icon('chevL') + '</button>');
      todo += row(unread ? 't-lilac' : 't-sage', 'chat', unread ? fa(unread) + ' پیامِ پاسخ‌نداده' : 'پیامی منتظر نیست', '', unread ? '<button class="ov-link" data-nav="messages">باز کن' + icon('chevL') + '</button>' : '');
      setSlot(view, 'ovTodo', todo);
      setSlot(view, 'ovSugg', suggestions([
        !taken ? { tone: 't-coral', nav: 'attendance', title: 'حضور و غیاب را ثبت کنید', sub: 'اولیا و مدیریت آن را همین حالا می‌بینند', cta: 'ثبتِ حضور' } : null,
        repN < n ? { tone: 't-honey', nav: 'dailyreport', title: 'گزارشِ روزانه را گروهی ثبت کنید', sub: fa(n - repN) + ' دانش‌آموز بدونِ گزارش‌اند', cta: 'گزارشِ گروهی' } : null
      ]));
    });
  }

  /* ================================== ولی ================================== */
  var pickedChild = '';
  function renderParent(view) {
    view.innerHTML = '<div class="ov ov-parent"><div class="ov-skel-page">' + skeleton(4) + '</div></div>';
    api('parent', 'getParentChildrenList', {}).then(function (res) {
      var kids = (res && res.children) || [];
      if (!res.success || !kids.length) {
        view.innerHTML = '<div class="ov"><div class="ov-card"><div class="ov-card-b">' + empty('heart', 'هنوز فرزندی متصل نشده', (res && res.message) || 'با مدیریتِ مجموعه تماس بگیرید.') + '</div></div></div>';
        return;
      }
      var cur = kids.filter(function (k) { return k.id === pickedChild; })[0] || kids.filter(function (k) { return k.status === 'Active'; })[0] || kids[0];
      pickedChild = cur.id;
      var sw = kids.length > 1 ? '<div class="ov-kids" role="tablist">' + kids.map(function (k) {
        return '<button type="button" role="tab" aria-selected="' + (k.id === pickedChild) + '" class="ov-kid' + (k.id === pickedChild ? ' on' : '') + '" data-kid="' + esc(k.id) + '">' + avatar(k.fullName, k.imageUrl) + '<span>' + esc(k.fullName) + '</span></button>';
      }).join('') + '</div>' : '';
      view.innerHTML = '<div class="ov ov-parent">' +
        head('', 'گزارشِ امروز، حضور، رشد و وضعیتِ مالیِ ' + cur.fullName + '.', [], [['dailyreport', 'clipboard', 'گزارشِ روزانه'], ['growth', 'sprout', 'پرونده‌ی رشد'], ['messages', 'chat', 'پیام به مربی'], ['album', 'image', 'آلبوم']]) +
        sw + '<div id="ovBody">' + '<div class="ov-skel-page">' + skeleton(4) + '</div></div></div>';
      finish(view);
      Array.prototype.forEach.call(view.querySelectorAll('[data-kid]'), function (b) {
        b.addEventListener('click', function () { pickedChild = b.getAttribute('data-kid'); renderParent(view); });
      });
      loadChild(view);
    }).catch(function (e) { view.innerHTML = '<div class="ov"><div class="ov-card"><div class="ov-card-b">' + empty('users', 'خطا در ارتباط با سرور', e.message || '') + '</div></div></div>'; });
  }

  var MOODS = [['Happy', '😊', 'شاد'], ['Calm', '🙂', 'آرام'], ['Tired', '😴', 'خسته'], ['Cranky', '😣', 'بی‌قرار'], ['Crying', '😢', 'گریان']];
  var DR_MOOD = { Happy: ['😊', 'شاد و سرحال'], Calm: ['🙂', 'آرام'], Tired: ['😴', 'خسته'], Cranky: ['😣', 'بی‌قرار'], Crying: ['😢', 'گریان'] };

  function loadChild(view) {
    var body = view.querySelector('#ovBody'); if (!body) return;
    var d = todayIso(), sid = pickedChild;
    Promise.all([
      api('parent', 'getParentChildDashboard', { studentId: sid }),
      safe(api('homeFeedback', 'getHomeFeedbackForDate', { studentId: sid, dateStr: d })),
      safe(api('messages', 'getUnreadMessageCount', {}))
    ]).then(function (r) {
      var res = r[0]; if (!res.success) { body.innerHTML = empty('users', 'خطا', res.message || ''); return; }
      var st = res.student, att = res.attendance || {}, rep = res.latestReport, growth = res.growthLogs || [], fin = res.finance || {};
      var hf = r[1] && r[1].success ? r[1].entry : null, unread = (r[2] && r[2].count) || 0;
      var finTone = fin.status === 'debt' ? 't-coral' : fin.status === 'partial' ? 't-honey' : 't-sage';
      var finTxt = fin.status === 'debt' ? 'بدهکار' : fin.status === 'partial' ? 'پرداختِ بخشی' : 'تسویه';

      /* گزارشِ روزانه: المانِ اصلی */
      var mood = rep && rep.mood ? (DR_MOOD[rep.mood] || ['🙂', rep.mood]) : null;
      var daily = rep ? '<div class="ov-daily"><span class="ov-mood" aria-hidden="true">' + (mood ? mood[0] : '🙂') + '</span><div><h4>' + (mood ? esc(mood[1]) : 'گزارشِ امروز') + '</h4><small>' + esc(rep.dateLabel || '') + '</small></div></div>' +
        (rep.activities ? '<p><b>فعالیت‌ها: </b>' + esc(rep.activities) + '</p>' : '') +
        (rep.skillsNotes ? '<p><b>یادداشتِ مربی: </b>' + esc(rep.skillsNotes) + '</p>' : '') :
        empty('clipboard', 'هنوز گزارشِ امروز ثبت نشده', 'به‌محضِ ثبتِ مربی، این‌جا نمایش داده می‌شود.');

      var heat = (att.days || []).length ? '<div class="ov-heat">' + att.days.map(function (x) {
        var cls = x.status === 'Present' ? 'p' : x.status === 'Excused' ? 'e' : x.status === 'Absent' ? 'a' : 'n';
        return '<i class="' + cls + '" title="' + esc(x.status || '') + '"></i>';
      }).join('') + '</div><div class="ov-legend"><span><i class="p"></i>حاضر</span><span><i class="e"></i>موجه</span><span><i class="a"></i>غایب</span></div>' :
        empty('calendar', 'حضوری ثبت نشده', 'در ۳۰ روزِ اخیر.');

      var gBody = growth.length ? growth.slice(0, 4).map(function (g) {
        return row(g.isTalentNote ? 't-honey' : 't-lilac', g.isTalentNote ? 'heart' : 'sprout', esc(g.area || 'رشد'), esc(g.note || ''), '');
      }).join('') : empty('sprout', 'ثبتِ رشدی وجود ندارد', 'یادداشت‌های رشد این‌جا می‌آید.');

      var mBtns = '<div class="ov-moods" role="group" aria-label="حالِ فرزندتان در خانه">' + MOODS.map(function (m) {
        return '<button type="button" class="ov-m' + (hf && hf.mood === m[0] ? ' on' : '') + '" data-mood="' + m[0] + '" aria-pressed="' + !!(hf && hf.mood === m[0]) + '"><span>' + m[1] + '</span><small>' + m[2] + '</small></button>';
      }).join('') + '</div><p class="ov-fine">برای ثبتِ جزئیاتِ بیشتر، «پیام به مربی» را بزنید.</p>';

      body.innerHTML =
        '<div class="ov-child">' + avatar(st.fullName, st.imageUrl) + '<div><h3>' + esc(st.fullName) + '</h3><small>' + esc(st.className || '') + (st.teacherName ? ' · مربی: ' + esc(st.teacherName) : '') + '</small></div>' +
        (st.teacherPhone ? '<a class="ov-call" href="tel:' + esc(st.teacherPhone) + '" aria-label="تماس با مربی">' + icon('phone') + '</a>' : '') + '</div>' +
        '<div class="ov-kpis ov-kpis-4">' +
          kpi('t-sage', 'checkCirc', att.rate == null ? '—' : fa(att.rate) + '٪', 'حضورِ ۳۰ روز', { ratio: (att.rate || 0) / 100 }) +
          kpi('t-sky', 'calendar', fa(att.total || 0), 'روزِ ثبت‌شده') +
          kpi(finTone, 'wallet', money(fin.balance), 'مانده‌حساب · ' + finTxt, { sm: true, nav: 'myfinance' }) +
          kpi('t-lilac', 'chat', fa(unread), 'پیامِ خوانده‌نشده', { nav: 'messages' }) +
        '</div>' +
        '<div class="ov-bento">' +
          card('ov-w2', 't-honey', 'clipboard', 'گزارشِ امروز', 'از مربیِ فرزندتان', link('dailyreport', 'همه‌ی گزارش‌ها'), daily) +
          card('', 't-coral', 'heart', 'امروز در خانه چطور بود؟', 'یک ضربه کافی است', '', mBtns) +
          card('', 't-sage', 'calendar', 'حضور و غیاب', 'هر مربع یک روز', '', heat) +
          card('ov-w2', 't-lilac', 'sprout', 'آخرین ثبت‌های رشد', 'پورتفولیوی مونته‌سوری', link('growth', 'پرونده‌ی کامل'), gBody, true) +
        '</div>';
      finish(view);
      Array.prototype.forEach.call(body.querySelectorAll('[data-mood]'), function (b) {
        b.addEventListener('click', function () {
          var key = b.getAttribute('data-mood'), was = b.classList.contains('on');
          Array.prototype.forEach.call(body.querySelectorAll('.ov-m'), function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
          if (!was) { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); }
          api('homeFeedback', 'saveHomeFeedback', { studentId: sid, dateStr: d, form: { mood: was ? '' : key, traits: (hf && hf.traits) || [], note: (hf && hf.note) || '' } })
            .then(function (x) { toast(x.message || (x.success ? 'ذخیره شد' : 'خطا'), x.success ? 'success' : 'error'); })
            .catch(function (e) { toast(e.message || 'خطا', 'error'); });
        });
      });
    }).catch(function (e) { body.innerHTML = empty('users', 'خطا در ارتباط با سرور', e.message || ''); });
  }

  /* ------------------------------ روت ------------------------------ */
  var prev = ROUTES.dashboard;
  ROUTES.dashboard = function (view) {
    var role = STATE.session.role;
    if (role === 'Founder' || role === 'Manager') return renderAdmin(view);
    if (role === 'Teacher') return renderTeacher(view);
    if (role === 'Parent') return renderParent(view);
    return prev ? prev(view) : null;
  };
})();
