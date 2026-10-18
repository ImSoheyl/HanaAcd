/* ==========================================================================
 *  panel-people.js — بخشِ یکپارچه‌ی «دانش‌آموزان و کادر»
 *  دانش‌آموزان، معلمان و مدیران در یک صفحه با سه تبِ کاشی‌مانند؛ کارت‌های شناسایی، پرونده‌ی کامل،
 *  فرمِ ثبت با دکمه‌ی «اطلاعات تکمیلی» (پدر/مادر، تحصیلات، نشانی‌ها، تلفنِ شاد، …) و تاریخِ شمسی.
 *  باید بعد از panel.js و panel-ui.js لود شود (روت‌های قدیمیِ students/teachers/managers را جایگزین می‌کند).
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel, U = window.HanaUI, J = window.HanaJ;
  if (!H || !U || !J) return;
  var STATE = H.STATE, api = H.api, esc = H.escapeHtml, fa = H.fa, icon = H.icon, qs = H.qs, money = H.money, toast = H.toast;
  var ROUTES = H.ROUTES;

  var TABS = [
    { key: 'students', label: 'دانش‌آموزان', icon: 'users', tone: 'sage', single: 'دانش‌آموز' },
    { key: 'teachers', label: 'معلمان', icon: 'userTie', tone: 'sky', single: 'معلم' },
    { key: 'managers', label: 'مدیران', icon: 'shield', tone: 'honey', single: 'مدیر' }
  ];
  var pv = { tab: 'students', mode: 'cards', q: '', cls: 'all', status: 'Active', sort: 'name', debt: false, fin: 'all', account: 'all', allergy: false, pick: false, sel: {} };
  var FIN_OPTS = [['all', 'وضعیتِ مالی: همه'], ['debt', 'بدهکار'], ['partial', 'پرداختِ بخشی'], ['paid', 'تسویه‌شده']];
  var ACC_OPTS = [['all', 'وضعیتِ حساب: همه'], ['never', 'هرگز وارد نشده'], ['locked', 'قفل‌شده'], ['must', 'نیازمندِ تغییرِ رمز']];
  function accMatch(acc, mode) {
    if (mode === 'all') return true;
    if (!acc) return mode === 'never';
    if (mode === 'never') return !acc.lastLoginJ && !acc.lastLogin;
    if (mode === 'locked') return !!acc.locked;
    if (mode === 'must') return !!acc.mustChangePassword;
    return true;
  }

  function isFounder() { return STATE.session.role === 'Founder'; }
  function visibleTabs() { return TABS.filter(function (t) { return t.key !== 'managers' || isFounder(); }); }
  function tabInfo(k) { return TABS.filter(function (t) { return t.key === k; })[0]; }
  function list(kind) { return kind === 'students' ? STATE.students : kind === 'teachers' ? STATE.teachers : (STATE.managers || []); }
  function byId(kind, id) { return list(kind).filter(function (x) { return String(x.id) === String(id); })[0]; }
  function reload() { return H.refreshBootstrap().then(function () { H.route(); }); }
  function v(x) { return esc(x == null ? '' : x); }

  /* ============================== روت ============================== */
  function renderPeople(view, forcedTab) {
    var p = (STATE.routeParams || [])[0];
    if (forcedTab) pv.tab = forcedTab;
    else if (p && tabInfo(p)) pv.tab = p;
    if (!visibleTabs().some(function (t) { return t.key === pv.tab; })) pv.tab = 'students';
    draw(view);
  }
  ROUTES.people = function (view) { renderPeople(view); };
  ROUTES.students = function (view) { renderPeople(view, 'students'); };
  ROUTES.teachers = function (view) { renderPeople(view, 'teachers'); };
  ROUTES.managers = function (view) {
    if (!isFounder()) return renderPeople(view, 'students');
    return renderPeople(view, 'managers');
  };

  /* ============================== رندر ============================== */
  function counts() {
    var st = STATE.students, te = STATE.teachers, ma = STATE.managers || [];
    function act(a) { return a.filter(function (x) { return x.status === 'Active'; }).length; }
    return { students: [st.length, act(st)], teachers: [te.length, act(te)], managers: [ma.length, act(ma)] };
  }

  function miniStats(tab) {
    if (tab === 'students') {
      var st_ = STATE.students;
      var debt = st_.filter(function (x) { return x.financeStatus === 'debt' || x.financeStatus === 'partial'; }).length;
      var health = st_.filter(function (x) { return x.allergies || x.hasMedicalFlag; }).length;
      var never = st_.filter(function (x) { return accMatch(x.parentAccount, 'never'); }).length;
      return '<button type="button" class="pp-mini-it" data-tone="coral" data-mini="debt">' + icon('wallet') + '<b>' + fa(debt) + '</b><span>دارایِ بدهی</span></button>' +
        '<button type="button" class="pp-mini-it" data-tone="honey" data-mini="health">' + icon('shield') + '<b>' + fa(health) + '</b><span>هشدارِ سلامت</span></button>' +
        '<button type="button" class="pp-mini-it" data-tone="lilac" data-mini="never">' + icon('key') + '<b>' + fa(never) + '</b><span>ورودِ ولی: هرگز</span></button>';
    }
    if (tab === 'teachers') {
      var te_ = STATE.teachers;
      var noCls = te_.filter(function (x) { return !x.classId; }).length;
      var never2 = te_.filter(function (x) { return accMatch(x.account, 'never'); }).length;
      return '<button type="button" class="pp-mini-it" data-tone="sky" data-mini="nocls">' + icon('layers') + '<b>' + fa(noCls) + '</b><span>بدونِ کلاس</span></button>' +
        '<button type="button" class="pp-mini-it" data-tone="lilac" data-mini="never">' + icon('key') + '<b>' + fa(never2) + '</b><span>ورود: هرگز</span></button>';
    }
    return '';
  }
  function bindMini(view) {
    view.querySelectorAll('[data-mini]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = b.getAttribute('data-mini');
        if (m === 'debt') pv.fin = 'debt'; else if (m === 'health') { pv.fin = 'all'; pv.allergy = true; } else if (m === 'never') pv.account = 'never'; else if (m === 'nocls') pv.cls = 'none';
        draw(view);
      });
    });
  }
  function draw(view) {
    var tab = pv.tab, info = tabInfo(tab), c = counts();
    var latest = STATE.students.slice(-4).reverse();
    var stack = latest.map(function (s) { return H.avatarHtml(s.fullName, s.imageUrl, 'sm'); }).join('');
    view.innerHTML =
      '<section class="pp-hero">' +
        '<div class="pp-hero-top">' +
          '<div><h1>دانش‌آموزان و کادر</h1><p>' + esc(J.long(new Date())) + ' — ' + fa(c.students[1]) + ' دانش‌آموز، ' + fa(c.teachers[1]) + ' معلم و ' + fa(c.managers[1]) + ' مدیرِ فعال</p></div>' +
          '<div class="pp-stack" aria-hidden="true">' + stack + '</div>' +
          '<button type="button" class="pp-add" id="ppAdd">' + icon('plus') + ' افزودنِ ' + info.single + '</button>' +
        '</div>' +
        '<div class="pp-tiles" role="tablist">' + visibleTabs().map(function (t) {
          return '<button type="button" role="tab" class="pp-tile' + (t.key === tab ? ' on' : '') + '" data-tab="' + t.key + '" data-tone="' + t.tone + '">' +
            '<span class="pp-tile-ic">' + icon(t.icon) + '</span><span class="pp-tile-tx"><b>' + fa(c[t.key][0]) + '</b><span>' + t.label + '</span></span>' +
            '<small>' + fa(c[t.key][1]) + ' فعال</small></button>';
        }).join('') + '</div>' +
        '<div class="pp-mini">' + miniStats(tab) + '</div>' +
      '</section>' +
      '<div class="pp-toolbar">' + toolbarHtml() + '</div>' +
      '<div id="ppBody"></div>';

    bindShell(view);
    bindMini(view);
    drawBody();
    H.hxAnimate && H.hxAnimate(view);
  }

  function toolbarHtml() {
    var h = '<div class="hs-search-in">' + icon('search') + '<input type="search" id="ppSearch" placeholder="جست‌وجوی نام، کد ملی یا تلفن…" value="' + v(pv.q) + '"></div>';
    if (pv.tab !== 'managers') {
      h += '<select class="select-chip" id="ppClass" aria-label="فیلترِ کلاس"><option value="all">همه‌ی کلاس‌ها</option>' + STATE.classes.map(function (c) {
        return '<option value="' + c.id + '"' + (pv.cls === c.id ? ' selected' : '') + '>' + v(c.name) + '</option>';
      }).join('') + '</select>';
    }
    h += '<div class="pp-seg" id="ppStatus">' + [['Active', 'فعال'], ['Inactive', 'غیرفعال'], ['all', 'همه']].map(function (s) {
      return '<button type="button" data-v="' + s[0] + '" class="' + (pv.status === s[0] ? 'on' : '') + '">' + s[1] + '</button>';
    }).join('') + '</div>';
    if (pv.tab === 'students') {
      h += '<select class="select-chip" id="ppFin" aria-label="فیلترِ وضعیتِ مالی">' + FIN_OPTS.map(function (o) { return '<option value="' + o[0] + '"' + (pv.fin === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>';
      h += '<button type="button" class="pp-toggle' + (pv.allergy ? ' on' : '') + '" id="ppAllergy" title="فقط دانش‌آموزانِ دارایِ آلرژی یا نکته‌ی پزشکی">' + icon('shield') + ' هشدارِ سلامت</button>';
    }
    if (pv.tab !== 'managers') {
      h += '<select class="select-chip" id="ppAccount" aria-label="فیلترِ وضعیتِ حساب">' + ACC_OPTS.map(function (o) { return '<option value="' + o[0] + '"' + (pv.account === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>';
    }
    h += '<div class="sp"></div><select class="select-chip" id="ppSort" aria-label="مرتب‌سازی">' + sortOptions() + '</select>';
    h += '<div class="pp-seg pp-mode" id="ppMode"><button type="button" data-v="cards" class="' + (pv.mode === 'cards' ? 'on' : '') + '" title="کارت">' + icon('layers') + '</button>' +
      '<button type="button" data-v="table" class="' + (pv.mode === 'table' ? 'on' : '') + '" title="جدول">' + icon('menu') + '</button></div>';
    if (pv.tab !== 'managers') {
      h += '<button type="button" class="pp-toggle' + (pv.pick ? ' on' : '') + '" id="ppPick">' + icon('checkCirc') + ' انتخابِ گروهی</button>';
    }
    return h;
  }
  function sortOptions() {
    var opts = [['name', 'مرتب‌سازی: نام']];
    if (pv.tab === 'students') opts.push(['newest', 'جدیدترین ثبت‌نام'], ['debt', 'بیشترین بدهی'], ['age', 'کوچک‌ترین سن']);
    if (pv.tab === 'teachers') opts.push(['newest', 'جدیدترین استخدام']);
    return opts.map(function (o) { return '<option value="' + o[0] + '"' + (pv.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
  }

  function bindShell(view) {
    view.querySelectorAll('.pp-tile').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-tab'); pv.tab = t; pv.cls = 'all'; pv.debt = false;
        if (pv.sort !== 'name' && !(t === 'students') && !(t === 'teachers' && pv.sort === 'newest')) pv.sort = 'name';
        history.replaceState(null, '', '#/people/' + t); draw(view);
      });
    });
    qs('ppAdd').addEventListener('click', function () {
      if (pv.tab === 'students') openStudentForm(); else if (pv.tab === 'teachers') openTeacherForm(); else openManagerForm();
    });
    var s = qs('ppSearch');
    s.addEventListener('input', H.debounce(function () { pv.q = s.value; drawBody(); }, 160));
    var cl = qs('ppClass'); if (cl) cl.addEventListener('change', function () { pv.cls = cl.value; drawBody(); });
    qs('ppStatus').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; pv.status = b.getAttribute('data-v'); toggleOn(qs('ppStatus'), b); drawBody(); });
    var fin = qs('ppFin'); if (fin) fin.addEventListener('change', function () { pv.fin = fin.value; drawBody(); });
    var al = qs('ppAllergy'); if (al) al.addEventListener('click', function () { pv.allergy = !pv.allergy; al.classList.toggle('on', pv.allergy); drawBody(); });
    var acc = qs('ppAccount'); if (acc) acc.addEventListener('change', function () { pv.account = acc.value; drawBody(); });
    qs('ppSort').addEventListener('change', function (e) { pv.sort = e.target.value; drawBody(); });
    qs('ppMode').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; pv.mode = b.getAttribute('data-v'); toggleOn(qs('ppMode'), b); drawBody(); });
    var pk = qs('ppPick'); if (pk) pk.addEventListener('click', function () { pv.pick = !pv.pick; pv.sel = {}; pk.classList.toggle('on', pv.pick); drawBody(); });
  }
  function selCount() { return Object.keys(pv.sel).filter(function (k) { return pv.sel[k]; }).length; }
  function bulkBarHtml() {
    var n = selCount(); if (!pv.pick || !n) return '';
    var moveOpt = pv.tab === 'students' ? '<select class="select-chip" id="bkMove"><option value="">انتقال به کلاس…</option>' + STATE.classes.map(function (c) { return '<option value="' + c.id + '">' + v(c.name) + '</option>'; }).join('') + '</select>' : '';
    return '<div class="pp-bulk"><b>' + fa(n) + ' مورد انتخاب شد</b>' + moveOpt +
      '<button type="button" class="btn btn-outline btn-sm" id="bkActivate">فعال‌سازی</button>' +
      '<button type="button" class="btn btn-outline btn-sm" id="bkDeactivate">غیرفعال‌سازی</button>' +
      '<button type="button" class="btn btn-outline btn-sm" id="bkExport">' + icon('download') + ' خروجیِ CSV</button>' +
      '<button type="button" class="btn btn-outline btn-sm" id="bkClear">لغوِ انتخاب</button></div>';
  }
  function bindBulk() {
    var mv = qs('bkMove'); if (mv) mv.addEventListener('change', function () {
      if (!mv.value) return;
      var ids = Object.keys(pv.sel).filter(function (k) { return pv.sel[k]; });
      api('people', 'bulkMoveStudents', { studentIds: ids, classId: mv.value }).then(function (r) {
        toast(r.message || 'انجام شد', r.success ? 'success' : 'error'); if (r.success) { pv.sel = {}; pv.pick = false; reload(); }
      }).catch(function (e) { toast(e.message, 'error'); });
    });
    var doStatus = function (status) {
      var ids = Object.keys(pv.sel).filter(function (k) { return pv.sel[k]; });
      var going = status === 'Active' ? 'فعال' : 'غیرفعال';
      U.confirmBox({ title: going + '‌سازیِ گروهی', text: fa(ids.length) + ' مورد ' + going + ' می‌شود.' + (pv.tab === 'students' && status === 'Inactive' ? ' حسابِ ولیِ فاقدِ فرزندِ فعالِ دیگر نیز مسدود می‌شود.' : ''), yes: going + '‌سازی', danger: status === 'Inactive' }).then(function (ok) {
        if (!ok) return;
        api('people', 'bulkSetStatus', { kind: pv.tab, ids: ids, status: status }).then(function (r) {
          toast(r.message || 'انجام شد', r.success ? 'success' : 'error'); if (r.success) { pv.sel = {}; pv.pick = false; reload(); }
        }).catch(function (e) { toast(e.message, 'error'); });
      });
    };
    var a1 = qs('bkActivate'); if (a1) a1.addEventListener('click', function () { doStatus('Active'); });
    var a2 = qs('bkDeactivate'); if (a2) a2.addEventListener('click', function () { doStatus('Inactive'); });
    var ce = qs('bkClear'); if (ce) ce.addEventListener('click', function () { pv.sel = {}; drawBody(); });
    var ex = qs('bkExport'); if (ex) ex.addEventListener('click', exportCsv);
  }
  function exportCsv() {
    var ids = Object.keys(pv.sel).filter(function (k) { return pv.sel[k]; });
    var rows = list(pv.tab).filter(function (x) { return ids.indexOf(String(x.id)) > -1; });
    var head, body;
    var T = function (x) { return { t: String(x == null ? '' : x) }; }; // متنِ اجباری: اکسل صفرِ ابتدایی را نمی‌خورد
    if (pv.tab === 'students') {
      head = ['نام', 'کد ملی', 'کلاس', 'ولی', 'موبایل ولی', 'مانده', 'وضعیت'];
      body = rows.map(function (r) { return [r.fullName, T(r.nationalId), r.className, r.parentName, T(r.parentPhone), r.balance, r.status]; });
    } else {
      head = ['نام', 'کد ملی', 'کلاس', 'تلفن', 'وضعیت'];
      body = rows.map(function (r) { return [r.fullName, T(r.nationalId), r.className || '', T(r.phone || ''), r.status]; });
    }
    var csv = '\uFEFF' + [head].concat(body).map(function (r) { return r.map(function (c) { if (c && typeof c === 'object') return c.t ? '="' + c.t.replace(/"/g, '') + '"' : '""'; return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'people-export.csv'; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function toggleOn(wrap, btn) { wrap.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === btn); }); }

  function filtered() {
    var q = pv.q.trim().toLowerCase();
    var a = list(pv.tab).filter(function (x) {
      if (pv.status !== 'all' && x.status !== pv.status) return false;
      if (pv.tab !== 'managers' && pv.cls !== 'all' && x.classId !== pv.cls) return false;
      if (pv.tab === 'students' && pv.debt && !(x.balance > 0)) return false;
      if (pv.tab === 'students' && pv.fin !== 'all' && x.financeStatus !== pv.fin) return false;
      if (pv.tab === 'students' && pv.allergy && !(x.allergies || x.hasMedicalFlag)) return false;
      if (pv.tab !== 'managers' && pv.account !== 'all' && !accMatch(pv.tab === 'students' ? x.parentAccount : x.account, pv.account)) return false;
      if (q) {
        var hay = [x.fullName, x.nationalId, x.parentName, x.parentPhone, x.phone, x.username, x.specialty, x.className].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    var fa2 = function (x, y) { return String(x.fullName).localeCompare(String(y.fullName), 'fa'); };
    if (pv.sort === 'name') a.sort(fa2);
    else if (pv.sort === 'newest') a.sort(function (x, y) { return String(y.enrollDateJ || y.hireDateJ || '').localeCompare(String(x.enrollDateJ || x.hireDateJ || '')) || fa2(x, y); });
    else if (pv.sort === 'debt') a.sort(function (x, y) { return (y.balance || 0) - (x.balance || 0) || fa2(x, y); });
    else if (pv.sort === 'age') a.sort(function (x, y) { return String(y.birthDate || '').localeCompare(String(x.birthDate || '')) || fa2(x, y); });
    return a;
  }

  function drawBody() {
    var body = qs('ppBody'); if (!body) return;
    var items = filtered(), tab = pv.tab, info = tabInfo(tab);
    if (!items.length) {
      body.innerHTML = H.emptyState(info.icon, 'موردی پیدا نشد', list(tab).length ? 'فیلترها یا عبارتِ جست‌وجو را تغییر دهید.' : 'اولین ' + info.single + ' را با دکمه‌ی «افزودن» ثبت کنید.');
      return;
    }
    var head = '<div class="pp-count">' + fa(items.length) + ' مورد</div>' + bulkBarHtml();
    if (pv.mode === 'table') { body.innerHTML = head + tableHtml(items); }
    else { body.innerHTML = head + '<div class="pp-grid">' + items.map(cardHtml).join('') + '</div>'; }
    body.querySelectorAll('[data-act]').forEach(function (el) {
      el.addEventListener('click', function (e) { e.stopPropagation(); act(el.getAttribute('data-act'), el.getAttribute('data-id')); });
    });
    body.querySelectorAll('[data-open]').forEach(function (el) {
      el.addEventListener('click', function (e) { if (e.target.closest('a,button,input,label')) return; act('view', el.getAttribute('data-open')); });
    });
    body.querySelectorAll('[data-pick]').forEach(function (el) {
      el.addEventListener('click', function (e) { e.stopPropagation(); });
      el.addEventListener('change', function () { pv.sel[el.getAttribute('data-pick')] = el.checked; drawBody(); });
    });
    bindBulk();
  }

  /* ============================== کارت‌ها ============================== */
  function actBtns(kind, x) {
    var b = function (a, ic, tt, cls) { return '<button type="button" class="pp-ib ' + (cls || '') + '" data-act="' + a + '" data-id="' + x.id + '" title="' + tt + '" aria-label="' + tt + '">' + icon(ic) + '</button>'; };
    var out = '';
    if (kind === 'students') out += b('fin', 'wallet', 'پرونده‌ی مالی', 'money');
    out += b('edit', 'pencil', 'ویرایش');
    out += b('reset', 'key', 'بازنشانی رمز');
    out += b('toggle', 'power', x.status === 'Active' ? 'غیرفعال‌سازی' : 'فعال‌سازی', x.status === 'Active' ? '' : 'off');
    return out;
  }
  function accChip(acc) {
    if (!acc) return '';
    if (acc.locked) return '<span class="hs-chip" data-tone="coral" title="ورودهای ناموفقِ پیاپی">قفل‌شده</span>';
    if (!acc.lastLoginJ && !acc.lastLogin) return '<span class="hs-chip" data-tone="lilac">هرگز وارد نشده</span>';
    if (acc.mustChangePassword) return '<span class="hs-chip" data-tone="honey">نیازِ تغییرِ رمز</span>';
    return '';
  }
  function cardHtml(x) {
    var tab = pv.tab;
    var tone = tabInfo(tab).tone;
    var inactive = x.status !== 'Active';
    var lines = '';
    var extra = '';
    var acc = tab === 'students' ? x.parentAccount : x.account;
    var chips = accChip(acc);
    if (tab === 'students') {
      lines += '<div class="pp-line">' + icon('layers') + '<span>' + v(x.className) + '</span></div>';
      lines += '<div class="pp-line">' + icon('calendar') + '<span>' + (x.birthDateJ ? 'متولد <bdi>' + fa(x.birthDateJ) + '</bdi>' + (x.age ? ' · <bdi>' + x.age + '</bdi>' : '') : 'تاریخ تولد ثبت نشده') + '</span></div>';
      lines += '<div class="pp-line">' + icon('userTie') + '<span>' + v(x.parentName) + '</span></div>';
      lines += '<a class="pp-line tel" href="tel:' + v(x.parentPhone) + '">' + icon('phone') + '<span class="num-ltr">' + fa(v(x.parentPhone)) + '</span></a>';
      if (x.attendanceRate30d != null) lines += '<div class="pp-line">' + icon('calendar') + '<span>حضورِ ۳۰ روزِ اخیر: <bdi>' + fa(x.attendanceRate30d) + '٪</bdi></span></div>';
      extra = finStrip(x) + (x.allergies ? '<div class="pp-warn" title="' + v(x.allergies) + '">⚠️ ' + v(x.allergies) + '</div>' : (x.hasMedicalFlag ? '<div class="pp-warn">⚠️ نکته‌ی پزشکی ثبت‌شده</div>' : '')) +
        (chips ? '<div class="pp-chips2">' + chips + '</div>' : '');
    } else if (tab === 'teachers') {
      lines += '<div class="pp-line">' + icon('layers') + '<span>' + v(x.className) + (x.studentCount ? ' · ' + fa(x.studentCount) + ' دانش‌آموز' : '') + '</span></div>';
      lines += '<div class="pp-line">' + icon('sprout') + '<span>' + v(x.specialty || 'بدون تخصص ثبت‌شده') + '</span></div>';
      lines += '<a class="pp-line tel" href="tel:' + v(x.phone) + '">' + icon('phone') + '<span class="num-ltr">' + fa(v(x.phone)) + '</span></a>';
      if (x.hireDateJ) lines += '<div class="pp-line">' + icon('calendar') + '<span>شروع همکاری: ' + fa(x.hireDateJ) + (x.contractType ? ' · ' + v(x.contractType) : '') + '</span></div>';
      extra = chips ? '<div class="pp-chips2">' + chips + '</div>' : '';
    } else {
      lines += '<div class="pp-line">' + icon('key') + '<span class="num-ltr">' + v(x.username) + '</span></div>';
      if (x.createdAtJ) lines += '<div class="pp-line">' + icon('calendar') + '<span>ایجاد حساب: ' + fa(x.createdAtJ) + '</span></div>';
    }
    var pick = (pv.pick && tab !== 'managers') ? '<label class="pp-pick"><input type="checkbox" data-pick="' + x.id + '"' + (pv.sel[x.id] ? ' checked' : '') + '></label>' : '';
    return '<article class="pp-card' + (inactive ? ' inactive' : '') + (pv.sel[x.id] ? ' picked' : '') + '" data-tone="' + tone + '" data-open="' + x.id + '">' +
      pick + '<div class="pp-band"><span class="pp-role">' + tabInfo(tab).single + '</span>' + (inactive ? '<span class="pp-off">غیرفعال</span>' : '') + '</div>' +
      '<div class="pp-av">' + H.avatarHtml(x.fullName, x.imageUrl, 'lg') + '</div>' +
      '<div class="pp-main"><h3>' + v(x.fullName) + '</h3>' + (x.nationalId && tab !== 'managers' ? '<small class="num-ltr nid">' + v(x.nationalId) + '</small>' : '') +
      '<div class="pp-lines">' + lines + '</div>' + extra + '</div>' +
      '<div class="pp-acts">' + actBtns(tab, x) + '</div></article>';
  }
  function finStrip(x) {
    if (x.financeStatus === 'no-charge' || !x.totalCharged) return '<div class="pp-fin none">بدون شهریه‌ی ثبت‌شده</div>';
    var pct = Math.min(100, Math.round((x.totalPaid / x.totalCharged) * 100));
    if (x.balance > 0) {
      return '<button type="button" class="pp-fin debt" data-act="fin" data-id="' + x.id + '"><span><b>' + money(x.balance) + '</b> مانده</span><i style="--w:' + pct + '%"></i></button>';
    }
    return '<div class="pp-fin ok"><span>تسویه‌شده</span><i style="--w:100%"></i></div>';
  }

  function tableHtml(items) {
    var tab = pv.tab, cols;
    var name = function (r) { return '<div class="cell-name">' + H.avatarHtml(r.fullName, r.imageUrl) + '<div class="t"><b>' + v(r.fullName) + '</b>' + (r.nationalId && tab !== 'managers' ? '<small class="num-ltr">' + fa(v(r.nationalId)) + '</small>' : '') + '</div></div>'; };
    var st = function (r) { return H.statusBadge(r.status); };
    var acts = function (r) { return '<div class="act">' + actBtns(tab, r) + '</div>'; };
    var accCell = function (r) { var c = accChip(tab === 'students' ? r.parentAccount : r.account); return c || '<span class="mu">—</span>'; };
    var pickCol = (pv.pick && tab !== 'managers') ? [{ label: '', cls: 'pick-cell', render: function (r) { return '<input type="checkbox" data-pick="' + r.id + '"' + (pv.sel[r.id] ? ' checked' : '') + '>'; } }] : [];
    if (tab === 'students') {
      cols = pickCol.concat([{ label: 'دانش‌آموز', render: name, primary: true }, { label: 'کلاس', key: 'className' }, { label: 'سن', render: function (r) { return r.age || '—'; } },
        { label: 'ولی', render: function (r) { return v(r.parentName) + '<small class="num-ltr">' + fa(v(r.parentPhone)) + '</small>'; } },
        { label: 'مانده', cls: 'num', render: function (r) { return r.balance > 0 ? '<span class="hs-money neg">' + money(r.balance) + '</span>' : '<span class="hs-money pos">' + (r.totalCharged ? 'تسویه' : '—') + '</span>'; } },
        { label: 'حساب', render: accCell },
        { label: 'وضعیت', render: st }, { label: '', cls: 'act-cell', render: acts }]);
    } else if (tab === 'teachers') {
      cols = pickCol.concat([{ label: 'معلم', render: name, primary: true }, { label: 'کلاس', key: 'className' }, { label: 'تخصص', render: function (r) { return v(r.specialty || '—'); } },
        { label: 'تلفن', render: function (r) { return '<span class="num-ltr">' + fa(v(r.phone)) + '</span>'; } }, { label: 'شروع همکاری', render: function (r) { return r.hireDateJ ? fa(r.hireDateJ) : '—'; } },
        { label: 'حساب', render: accCell },
        { label: 'وضعیت', render: st }, { label: '', cls: 'act-cell', render: acts }]);
    } else {
      cols = [{ label: 'مدیر', render: name, primary: true }, { label: 'نام کاربری', render: function (r) { return '<span class="num-ltr">' + v(r.username) + '</span>'; } },
        { label: 'تاریخ ایجاد', render: function (r) { return r.createdAtJ ? fa(r.createdAtJ) : '—'; } }, { label: 'وضعیت', render: st }, { label: '', cls: 'act-cell', render: acts }];
    }
    return '<div class="hs-card">' + U.table(cols, items, { rowAttr: function (r) { return 'class="clickable" data-open="' + r.id + '"'; } }) + '</div>';
  }

  /* ============================== اکشن‌ها ============================== */
  function act(a, id) {
    var tab = pv.tab, x = byId(tab, id); if (!x) return;
    if (a === 'view') { if (tab === 'students') openStudentSheet(id); else openStaffSheet(tab, id); }
    else if (a === 'fin') { location.hash = '#/finance/student/' + encodeURIComponent(id); }
    else if (a === 'edit') { if (tab === 'students') openStudentForm(id); else if (tab === 'teachers') openTeacherForm(id); else openManagerForm(id); }
    else if (a === 'reset') {
      U.confirmBox({ title: 'بازنشانی رمز عبور', text: 'برای «' + x.fullName + '» رمز او به کد ملی‌اش (همان نام کاربری) برمی‌گردد و در اولین ورود باید آن را تغییر دهد.', yes: 'بازنشانی' }).then(function (ok) {
        if (!ok) return;
        var call = tab === 'students' ? api('manager', 'resetStudentParentPassword', { studentId: id }) : tab === 'teachers' ? api('manager', 'resetTeacherPassword', { teacherId: id }) : api('founder', 'resetManagerPassword', { userId: id });
        call.then(function (r) { toast(r.message || 'انجام شد', r.success ? 'success' : 'error'); if (r.credentials) H.showCredentialsModal(r.credentials); }).catch(function (e) { toast(e.message, 'error'); });
      });
    } else if (a === 'toggle') {
      var going = x.status === 'Active' ? 'غیرفعال' : 'فعال';
      U.confirmBox({ title: going + '‌سازیِ ' + tabInfo(tab).single, text: '«' + x.fullName + '» ' + going + ' می‌شود.' + (tab === 'students' && x.status === 'Active' ? ' ولیِ او دیگر نمی‌تواند وارد شود.' : ''), yes: going + '‌سازی', danger: x.status === 'Active' }).then(function (ok) {
        if (!ok) return;
        var call = tab === 'students' ? api('manager', 'toggleStudentStatus', { studentId: id }) : tab === 'teachers' ? api('manager', 'toggleTeacherStatus', { teacherId: id }) : api('founder', 'toggleManagerStatus', { userId: id });
        call.then(function (r) { toast(r.message || 'انجام شد', r.success ? 'success' : 'error'); if (r.success) reload(); }).catch(function (e) { toast(e.message, 'error'); });
      });
    }
  }

  /* ============================== پرونده‌ی دانش‌آموز ============================== */
  function kv(label, val, cls) { return '<div class="pp-kv' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><b>' + (val ? v(val) : '<em>—</em>') + '</b></div>'; }
  function kvHtml(label, html, cls) { return '<div class="pp-kv' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><b>' + (html || '<em>—</em>') + '</b></div>'; }
  function kvNum(label, val, latin) { return '<div class="pp-kv"><span>' + label + '</span><b class="num-ltr' + (latin ? ' nid' : '') + '">' + (val ? (latin ? v(val) : fa(v(val))) : '<em>—</em>') + '</b></div>'; }
  function sheetSection(ic, title, inner) { return '<section class="pp-sec"><h4>' + icon(ic) + title + '</h4><div class="pp-kvs">' + inner + '</div></section>'; }

  function heatmapHtml(days) {
    var map = {}; (days || []).forEach(function (d) { map[d.date] = d.status; });
    var cells = [];
    for (var i = 29; i >= 0; i--) {
      var d = new Date(Date.now() - i * 86400000), key = d.toISOString().slice(0, 10);
      var st_ = map[key]; var cls_ = st_ === 'Absent' ? 'a' : st_ === 'Excused' ? 'e' : st_ === 'Present' ? 'p' : '';
      cells.push('<i class="' + cls_ + '" title="' + fa(J.jstr ? J.jstr(d) : '') + (st_ ? ' — ' + (st_ === 'Present' ? 'حاضر' : st_ === 'Absent' ? 'غایب' : 'موجه') : '') + '"></i>');
    }
    return '<div class="pp-heat">' + cells.join('') + '</div><div class="pp-heat-leg"><span><i class="p"></i> حاضر</span><span><i class="a"></i> غایب</span><span><i class="e"></i> موجه</span></div>';
  }
  function accessSection(acc, onReset, onToggle, statusText) {
    if (!acc) return sheetSection('key', 'دسترسی', kv('وضعیتِ حساب', 'حسابی برای این فرد ثبت نشده'));
    var rows = kvNum('نامِ کاربری', acc.username, true) + kv('آخرینِ ورود', acc.lastLoginJ ? fa(acc.lastLoginJ) : 'هرگز وارد نشده') +
      kv('نیازمندِ تغییرِ رمز', acc.mustChangePassword ? 'بله' : 'خیر') + kv('وضعیتِ قفل', acc.locked ? 'قفل‌شده تا ' + fa(acc.lockedUntil || '') : 'باز') + kvNum('تلاش‌های ناموفقِ اخیر', acc.failedLoginCount);
    return sheetSection('key', 'دسترسی و امنیتِ حساب', rows) +
      '<div class="pp-sheet-acts" style="margin-top:-6px"><button type="button" class="btn btn-outline btn-sm" id="accReset">' + icon('key') + ' بازنشانیِ رمز</button>' +
      '<button type="button" class="btn btn-outline btn-sm" id="accToggle">' + icon('power') + ' ' + statusText + '</button></div>';
  }
  function activityHtml(items) {
    if (!items || !items.length) return '<p class="mu" style="padding:6px 2px">رخدادِ ثبت‌شده‌ای یافت نشد.</p>';
    return '<ul class="pp-activity">' + items.map(function (l) { return '<li><b>' + v(l.action) + '</b><span>' + fa(l.when) + '</span><p>' + v(l.details) + '</p></li>'; }).join('') + '</ul>';
  }

  var SHEET_TABS_STUDENT = [
    { key: 'overview', label: 'نمای کلی', icon: 'users' }, { key: 'family', label: 'خانواده و تماس', icon: 'userTie' },
    { key: 'health', label: 'سلامت و تحویل', icon: 'shield' }, { key: 'growth', label: 'حضور و رشد', icon: 'sprout' },
    { key: 'finance', label: 'مالی', icon: 'wallet' }, { key: 'docs', label: 'مدارک', icon: 'box' }, { key: 'access', label: 'دسترسی', icon: 'key' }
  ];
  function openStudentSheet(id) {
    var s = byId('students', id); if (!s) return;
    var cache = { profile: null, overview: null }, curTab = 'overview';
    H.openModal({
      wide: true, title: '',
      body:
        '<div class="pp-sheet-head" data-tone="sage">' + H.avatarHtml(s.fullName, s.imageUrl, 'lg') +
          '<div><h2>' + v(s.fullName) + '</h2><p>' + v(s.className) + (s.age ? ' · ' + s.age : '') + '</p>' +
          '<div class="pp-chips">' + H.statusBadge(s.status) + (s.gender ? '<span class="hs-chip" data-tone="lilac">' + (s.gender === 'Male' ? 'پسر' : 'دختر') + '</span>' : '') +
          (s.allergies ? '<span class="hs-chip" data-tone="coral">⚠️ ' + v(s.allergies) + '</span>' : '') + accChip(s.parentAccount) + '</div></div></div>' +
        '<div class="pp-sheet-acts">' +
          '<button type="button" class="btn btn-primary btn-sm" id="shFin">' + icon('wallet') + ' پرونده‌ی مالی</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="shEdit">' + icon('pencil') + ' ویرایش</button>' +
          '<a class="btn btn-outline btn-sm" href="tel:' + v(s.parentPhone) + '">' + icon('phone') + ' تماس با ولی</a>' +
        '</div>' +
        U.tabs('shTabs', SHEET_TABS_STUDENT, curTab) +
        '<div id="shBody"><div class="loading-block"><div class="spinner"></div></div></div>'
    });
    qs('shFin').addEventListener('click', function () { H.closeModal(); location.hash = '#/finance/student/' + encodeURIComponent(id); });
    qs('shEdit').addEventListener('click', function () { H.closeModal(); openStudentForm(id); });
    function ensure() {
      var need = [];
      if (!cache.profile) need.push(api('people', 'getStudentProfile', { studentId: id }).then(function (r) { cache.profile = r; }));
      if (!cache.overview) need.push(api('people', 'getStudentOverview', { studentId: id }).then(function (r) { cache.overview = r; }));
      return Promise.all(need);
    }
    function render() {
      var b = qs('shBody'); if (!b) return;
      var p = (cache.profile && cache.profile.profile) || {}, ov = cache.overview || {};
      if (curTab === 'overview') {
        var fn = ov.finance || {}, cls = ov.classInfo || {};
        b.innerHTML = sheetSection('users', 'مشخصاتِ فردی', kvNum('کد ملی', s.nationalId, true) + kv('تاریخ تولد', s.birthDateJ ? fa(s.birthDateJ) : '') + kv('محل تولد', s.birthPlace) + kv('تابعیت', s.nationality) + kv('تاریخ ثبت‌نام', s.enrollDateJ ? fa(s.enrollDateJ) : '') +
            kvNum('شماره شناسنامه', s.birthCertNo) + kvNum('سریال شناسنامه', s.birthCertSerial) + kv('محل صدور', s.issuePlace)) +
          sheetSection('layers', 'کلاس', kv('کلاس', cls.name) + kv('معلم', cls.teacherName) + kvNum('تلفنِ معلم', cls.teacherPhone)) +
          sheetSection('wallet', 'خلاصه‌ی مالی', kvHtml('وضعیت', U.chip((fn.status === 'paid' ? 'تسویه' : fn.status === 'partial' ? 'پرداختِ بخشی' : (fn.status === 'debt' || fn.status === 'unpaid') ? 'بدهکار' : 'بدونِ شهریه'), U.toneOfStatus(fn.status))) +
            kv('کلِ شهریه', fn.totalCharged ? money(fn.totalCharged) : '') + kv('پرداخت‌شده', fn.totalPaid ? money(fn.totalPaid) : '') + kv('مانده', fn.balance ? money(fn.balance) : '—'));
      } else if (curTab === 'family') {
        b.innerHTML = sheetSection('userTie', 'پدر', kv('نام', s.fatherName) + kvNum('کد ملی', p.fatherNationalId) + kv('شغل', p.fatherJob) + kv('تحصیلات', p.fatherEducation) + kvNum('موبایل', p.fatherMobile) + kvNum('تلفن محل کار', p.fatherWorkPhone) + kv('نشانی محل کار', p.fatherWorkAddress, 'wide')) +
          sheetSection('heart', 'مادر', kv('نام', s.motherName) + kvNum('کد ملی', p.motherNationalId) + kv('شغل', p.motherJob) + kv('تحصیلات', p.motherEducation) + kvNum('موبایل', p.motherMobile) + kvNum('تلفن محل کار', p.motherWorkPhone) + kv('نشانی محل کار', p.motherWorkAddress, 'wide')) +
          sheetSection('phone', 'تماس و نشانی', kvNum('موبایل ولی', s.parentPhone) + kvNum('تلفن منزل', s.homePhone) + kvNum('تلفن شاد', p.shadPhone) + kv('صاحبِ خطِ شاد', p.shadOwner) +
            kv('استان / شهر', [p.province, p.city].filter(Boolean).join(' / ')) + kv('محله', p.neighborhood) + kvNum('کد پستی', s.postalCode) + kv('نشانی منزل', p.homeAddress || s.address, 'wide') + kv('نشانه', p.homeLandmark)) +
          (ov.siblings && ov.siblings.length ? sheetSection('users', 'فرزندانِ دیگرِ همین ولی', ov.siblings.map(function (sib) { return kv(sib.fullName, sib.status === 'Active' ? 'فعال' : 'غیرفعال'); }).join('')) : '');
      } else if (curTab === 'health') {
        b.innerHTML = sheetSection('shield', 'سلامت', kv('حساسیت / آلرژی', s.allergies) + kv('گروه خونی', p.bloodType) + kv('نکات پزشکی', p.medicalNotes, 'wide')) +
          sheetSection('users', 'تحویل و سرپرستی', kv('زندگی با', p.livesWith) + kv('تعداد فرزندان', p.siblingsCount ? fa(p.siblingsCount) : '') + kv('فرزندِ چندم', p.birthOrder ? fa(p.birthOrder) : '') + kv('مهد/مدرسه‌ی قبلی', p.previousSchool)) +
          sheetSection('phone', 'تماسِ اضطراری', kv('نام', p.emergencyName) + kv('نسبت', p.emergencyRelation) + kvNum('تلفن', p.emergencyPhone) + kv('افرادِ مجاز به تحویل', p.authorizedPickup, 'wide')) +
          sheetSection('box', 'توضیحاتِ دیگر', kv('یادداشت', s.notes) + kv('توضیحاتِ تکمیلی', p.extraNotes, 'wide'));
      } else if (curTab === 'growth') {
        var att = ov.attendance || {};
        b.innerHTML = sheetSection('calendar', 'حضور و غیابِ ۳۰ روزِ اخیر', kvNum('حاضر', att.present) + kvNum('غایب', att.absent) + kvNum('موجه', att.excused) + kv('نرخِ حضور', att.rate != null ? fa(att.rate) + '٪' : '—')) +
          '<div style="padding:0 4px 10px">' + heatmapHtml(att.days) + '</div>' +
          sheetSection('sprout', 'آخرین گزارش‌های روزانه', (ov.reports || []).length ? ov.reports.map(function (r) { return kv(fa(r.dateJ || r.date), [r.mood, r.meal].filter(Boolean).join(' · ') + (r.activities ? ' — ' + r.activities : ''), 'wide'); }).join('') : kv('—', 'گزارشِ روزانه‌ای ثبت نشده')) +
          sheetSection('heart', 'بازخوردِ خانه', (ov.feedback || []).length ? ov.feedback.map(function (f) { return kv(fa(f.dateJ), (f.mood || '') + (f.traits && f.traits.length ? ' · ' + f.traits.join('، ') : '') + (f.note ? ' — ' + f.note : ''), 'wide'); }).join('') : kv('—', 'بازخوردی ثبت نشده')) +
          sheetSection('sprout', 'ثبت‌هایِ رشد (مونته‌سوری)', kv('مهارت‌هایِ تسلط‌یافته', ov.skills ? fa(ov.skills.mastered) + ' از ' + fa(ov.skills.total) : '') +
            ((ov.growth || []).length ? ov.growth.map(function (g) { return kv((g.isTalentNote ? '⭐ ' : '') + v(g.area), fa(g.dateJ) + ' — ' + fa(g.minutes) + ' دقیقه' + (g.note ? ' — ' + g.note : ''), 'wide'); }).join('') : ''));
      } else if (curTab === 'finance') {
        var fn2 = ov.finance || {};
        b.innerHTML = sheetSection('wallet', 'خلاصه‌ی مالی', kv('کلِ شهریه', fn2.totalCharged ? money(fn2.totalCharged) : '—') + kv('پرداخت‌شده', fn2.totalPaid ? money(fn2.totalPaid) : '—') + kv('مانده', fn2.balance ? money(fn2.balance) : 'تسویه')) +
          '<div class="pp-sheet-acts"><button type="button" class="btn btn-primary btn-sm" id="finLedger">' + icon('wallet') + ' دفترِ حساب و اقساط</button></div>';
        var lg = qs('finLedger'); if (lg) lg.addEventListener('click', function () { H.closeModal(); location.hash = '#/finance/student/' + encodeURIComponent(id); });
      } else if (curTab === 'docs') {
        b.innerHTML = sheetSection('box', 'امضایِ قراردادها', (ov.contracts || []).length ? ov.contracts.map(function (c) { return kv(({ unified: 'قراردادِ یکپارچه', financial: 'قراردادِ مالی', general: 'قراردادِ عمومی' })[c.type] || 'قرارداد', 'امضاشده توسطِ ' + v(c.signedBy) + ' — ' + fa(c.signedAtJ)); }).join('') : kv('—', 'قراردادی امضا نشده')) +
          sheetSection('shield', 'فرم‌هایِ رضایت', (ov.consents || []).length ? ov.consents.map(function (c) { return kv(v(c.title), (c.decision === 'Signed' ? 'پذیرفته' : c.decision === 'Declined' ? 'ردشده' : 'بدونِ پاسخ') + (c.signedAtJ ? ' — ' + fa(c.signedAtJ) : '')); }).join('') : kv('—', 'فرمِ رضایتی ثبت نشده'));
      } else if (curTab === 'access') {
        b.innerHTML = accessSection(ov.account, null, null, s.status === 'Active' ? 'غیرفعال‌سازی' : 'فعال‌سازی');
        var ar = qs('accReset'); if (ar) ar.addEventListener('click', function () { H.closeModal(); act('reset', id); });
        var at_ = qs('accToggle'); if (at_) at_.addEventListener('click', function () { H.closeModal(); act('toggle', id); });
        api('people', 'getPersonActivity', { name: s.fullName }).then(function (r) {
          var box = document.createElement('div'); box.className = 'pp-sec'; box.innerHTML = '<h4>' + icon('box') + 'رخدادهایِ اخیر</h4>' + activityHtml(r.items);
          b.appendChild(box);
        });
      }
    }
    ensure().then(render).catch(render);
    U.onTabs('shTabs', function (k) { curTab = k; qs('shBody').innerHTML = '<div class="loading-block"><div class="spinner"></div></div>'; render(); qs('shTabs').querySelectorAll('.hs-tab').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === k); }); });
  }

  var SHEET_TABS_STAFF = [
    { key: 'overview', label: 'نمای کلی', icon: 'userTie' }, { key: 'pay', label: 'قرارداد و حقوق', icon: 'wallet' }, { key: 'access', label: 'دسترسی', icon: 'key' }
  ];
  function openStaffSheet(kind, id) {
    var x = byId(kind, id); if (!x) return;
    var type = kind === 'managers' ? 'Manager' : 'Teacher';
    var cache = { profile: null }, curTab = 'overview';
    H.openModal({
      wide: true, title: '',
      body:
        '<div class="pp-sheet-head" data-tone="' + tabInfo(kind).tone + '">' + H.avatarHtml(x.fullName, x.imageUrl, 'lg') +
          '<div><h2>' + v(x.fullName) + '</h2><p>' + (kind === 'teachers' ? v(x.className) + (x.specialty ? ' · ' + v(x.specialty) : '') : 'مدیر مجموعه') + '</p><div class="pp-chips">' + H.statusBadge(x.status) + accChip(x.account) + '</div></div></div>' +
        '<div class="pp-sheet-acts"><button type="button" class="btn btn-outline btn-sm" id="shEdit">' + icon('pencil') + ' ویرایش</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="shPay">' + icon('wallet') + ' حقوق و پرداخت‌ها</button>' +
          (x.phone ? '<a class="btn btn-outline btn-sm" href="tel:' + v(x.phone) + '">' + icon('phone') + ' تماس</a>' : '') + '</div>' +
        U.tabs('shTabs', SHEET_TABS_STAFF, curTab) +
        '<div id="shBody"><div class="loading-block"><div class="spinner"></div></div></div>'
    });
    qs('shEdit').addEventListener('click', function () { H.closeModal(); if (kind === 'teachers') openTeacherForm(id); else openManagerForm(id); });
    qs('shPay').addEventListener('click', function () { H.closeModal(); location.hash = '#/finance/' + (kind === 'teachers' ? 'teachers-pay' : 'managers-pay'); });
    function ensure() { return cache.profile ? Promise.resolve() : api('people', 'getStaffProfile', { payeeType: type, payeeId: id }).then(function (r) { cache.profile = r; }); }
    function render() {
      var p = (cache.profile && cache.profile.profile) || {}, b = qs('shBody'); if (!b) return;
      if (curTab === 'overview') {
        b.innerHTML = sheetSection('userTie', 'مشخصات', (kind === 'teachers' ? kvNum('کد ملی', x.nationalId) + kvNum('تلفن', x.phone) + kv('کلاس', x.className) + kvNum('تعدادِ دانش‌آموز', x.studentCount) : kvNum('نام کاربری', x.username)) +
          kvNum('موبایل دوم', p.mobile2) + kv('تحصیلات', p.education) + kv('رشته', p.fieldOfStudy) + kv('نشانی', p.address, 'wide'));
      } else if (curTab === 'pay') {
        b.innerHTML = sheetSection('wallet', 'قرارداد و حقوق', kv('نوع همکاری', p.contractType) + kv('حقوق ماهانه', p.monthlySalary ? money(p.monthlySalary) : '') + kv('روزِ پرداخت', p.payDay ? 'روزِ ' + fa(p.payDay) + ' هر ماه' : '') + kv('شروع همکاری', p.startDate ? fa(p.startDate) : (x.hireDateJ ? fa(x.hireDateJ) : '')) +
          kv('بانک', p.bankName) + kvNum('شماره شبا', p.sheba) + kvNum('شماره کارت', p.cardNumber) + kv('توضیحات', p.note, 'wide'));
      } else if (curTab === 'access') {
        b.innerHTML = accessSection(x.account, null, null, x.status === 'Active' ? 'غیرفعال‌سازی' : 'فعال‌سازی');
        var ar = qs('accReset'); if (ar) ar.addEventListener('click', function () { H.closeModal(); act('reset', id); });
        var at_ = qs('accToggle'); if (at_) at_.addEventListener('click', function () { H.closeModal(); act('toggle', id); });
        api('people', 'getPersonActivity', { name: x.fullName }).then(function (r) {
          var box = document.createElement('div'); box.className = 'pp-sec'; box.innerHTML = '<h4>' + icon('box') + 'رخدادهایِ اخیر</h4>' + activityHtml(r.items);
          b.appendChild(box);
        });
      }
    }
    ensure().then(render).catch(render);
    U.onTabs('shTabs', function (k) { curTab = k; qs('shBody').innerHTML = '<div class="loading-block"><div class="spinner"></div></div>'; render(); qs('shTabs').querySelectorAll('.hs-tab').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === k); }); });
  }

  /* ============================== فرمِ دانش‌آموز ============================== */
  var EDU = ['', 'ابتدایی', 'سیکل', 'دیپلم', 'کاردانی', 'کارشناسی', 'کارشناسی ارشد', 'دکتری', 'حوزوی'];
  function fld(id, label, val, opt) {
    opt = opt || {};
    var cls = opt.ltr ? ' class="num-ltr"' : '';
    var input = opt.select
      ? '<select id="' + id + '">' + opt.select.map(function (o) { return '<option value="' + v(o) + '"' + (o === val ? ' selected' : '') + '>' + (o || '—') + '</option>'; }).join('') + '</select>'
      : opt.jsel ? '<input type="hidden" id="' + id + '" data-jsel value="' + v(val) + '">'
      : opt.area ? '<textarea id="' + id + '" rows="2">' + v(val) + '</textarea>'
      : '<input type="' + (opt.type || 'text') + '" id="' + id + '"' + cls + (opt.ph ? ' placeholder="' + opt.ph + '"' : '') + (opt.req ? ' required' : '') + (opt.dis ? ' disabled' : '') + (opt.jdate ? ' data-jdate="j"' : '') + ' value="' + v(val) + '"' + (opt.max ? ' maxlength="' + opt.max + '"' : '') + '>';
    return '<div class="field' + (opt.wide ? ' pp-wide' : '') + '"><label>' + label + (opt.req ? ' *' : '') + '</label>' + input + '</div>';
  }
  function grid(cols, inner) { return '<div class="pp-fgrid c' + cols + '">' + inner + '</div>'; }
  function group(title, ic, inner) { return '<div class="pp-fgroup"><h5>' + icon(ic) + title + '</h5>' + inner + '</div>'; }

  /** بخشِ «اطلاعات تکمیلی» — پنلِ بازشونده با دکمه */
  function extendedStudentHtml(s, p) {
    s = s || {}; p = p || {};
    return '<button type="button" class="pp-more-toggle" id="ppMoreBtn" aria-expanded="false" aria-controls="ppMore">' +
        '<span class="pp-more-ic">' + icon('plus') + '</span><span class="pp-more-tx"><b>اطلاعاتِ تکمیلی</b><small>مشخصاتِ پدر و مادر، تحصیلات و شغل، نشانی‌ها، تلفنِ شاد، تماسِ اضطراری و …</small></span>' +
        '<i class="pp-more-n" id="ppMoreN" hidden></i><span class="pp-more-chev">' + icon('chevron') + '</span></button>' +
      '<div class="pp-more" id="ppMore"><div class="pp-more-in">' +
        group('پدر', 'userTie', grid(3, fld('x_fatherName', 'نام و نام‌خانوادگی', s.fatherName) + fld('x_fatherNationalId', 'کد ملی', p.fatherNationalId, { ltr: 1, max: 10 }) + fld('x_fatherJob', 'شغل', p.fatherJob) +
          fld('x_fatherEducation', 'تحصیلات', p.fatherEducation, { select: EDU }) + fld('x_fatherMobile', 'موبایل', p.fatherMobile, { ltr: 1, type: 'tel' }) + fld('x_fatherWorkPhone', 'تلفن محل کار', p.fatherWorkPhone, { ltr: 1, type: 'tel' }) +
          fld('x_fatherWorkAddress', 'نشانی محل کار', p.fatherWorkAddress, { wide: 1 }))) +
        group('مادر', 'heart', grid(3, fld('x_motherName', 'نام و نام‌خانوادگی', s.motherName) + fld('x_motherNationalId', 'کد ملی', p.motherNationalId, { ltr: 1, max: 10 }) + fld('x_motherJob', 'شغل', p.motherJob) +
          fld('x_motherEducation', 'تحصیلات', p.motherEducation, { select: EDU }) + fld('x_motherMobile', 'موبایل', p.motherMobile, { ltr: 1, type: 'tel' }) + fld('x_motherWorkPhone', 'تلفن محل کار', p.motherWorkPhone, { ltr: 1, type: 'tel' }) +
          fld('x_motherWorkAddress', 'نشانی محل کار', p.motherWorkAddress, { wide: 1 }))) +
        group('تماس و نشانی', 'phone', grid(3, fld('x_shadPhone', 'شماره‌ی شاد', p.shadPhone, { ltr: 1, type: 'tel' }) + fld('x_shadOwner', 'خطِ شاد به نامِ', p.shadOwner, { ph: 'مثلاً مادر' }) + fld('x_homePhone', 'تلفن منزل', s.homePhone, { ltr: 1, type: 'tel' }) +
          fld('x_province', 'استان', p.province) + fld('x_city', 'شهر', p.city) + fld('x_neighborhood', 'محله', p.neighborhood) +
          fld('x_homeAddress', 'نشانیِ کاملِ منزل', p.homeAddress || s.address, { wide: 1, area: 1 }) + fld('x_postalCode', 'کد پستی', s.postalCode, { ltr: 1 }) + fld('x_homeLandmark', 'نشانه / پلاک', p.homeLandmark))) +
        group('تماسِ اضطراری و تحویل', 'shield', grid(3, fld('x_emergencyName', 'نام', p.emergencyName) + fld('x_emergencyRelation', 'نسبت', p.emergencyRelation, { ph: 'مثلاً مادربزرگ' }) + fld('x_emergencyPhone', 'تلفن', p.emergencyPhone, { ltr: 1, type: 'tel' }) +
          fld('x_authorizedPickup', 'افرادِ مجاز به تحویلِ کودک (نام و نسبت)', p.authorizedPickup, { wide: 1, area: 1 }))) +
        group('اطلاعاتِ سجلی و فردی', 'users', grid(3, fld('x_gender', 'جنسیت', s.gender || '', { select: ['', 'Male', 'Female'] }) + fld('x_nationality', 'تابعیت', s.nationality, { ph: 'ایرانی' }) + fld('x_birthPlace', 'محل تولد', s.birthPlace) +
          fld('x_birthCertNo', 'شماره شناسنامه', s.birthCertNo, { ltr: 1 }) + fld('x_birthCertSerial', 'سریال شناسنامه', s.birthCertSerial, { ltr: 1 }) + fld('x_issuePlace', 'محل صدور', s.issuePlace) +
          fld('x_livesWith', 'کودک با چه کسی زندگی می‌کند', p.livesWith, { select: ['', 'پدر و مادر', 'فقط مادر', 'فقط پدر', 'سرپرست دیگر'] }) + fld('x_siblingsCount', 'تعدادِ فرزندانِ خانواده', p.siblingsCount, { type: 'number', ltr: 1 }) + fld('x_birthOrder', 'فرزندِ چندم', p.birthOrder, { type: 'number', ltr: 1 }) +
          fld('x_previousSchool', 'مهد/مدرسه‌ی قبلی', p.previousSchool) + fld('x_bloodType', 'گروه خونی', p.bloodType, { select: ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] }) +
          fld('x_medicalNotes', 'نکاتِ پزشکی و مراقبتی', p.medicalNotes, { wide: 1, area: 1 }) + fld('x_extraNotes', 'توضیحاتِ دیگر', p.extraNotes, { wide: 1, area: 1 }))) +
      '</div></div>';
  }

  function wireMore() {
    var btn = qs('ppMoreBtn'), box = qs('ppMore'); if (!btn) return;
    btn.addEventListener('click', function () {
      var open = !box.classList.contains('open'); box.classList.toggle('open', open); btn.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open));
      if (open) setTimeout(function () { btn.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    });
    var upd = function () {
      var n = 0; box.querySelectorAll('input,select,textarea').forEach(function (el) { if (String(el.value || '').trim()) n += 1; });
      var b = qs('ppMoreN'); if (b) { b.hidden = !n; b.textContent = fa(n) + ' فیلد پر شده'; }
    };
    box.addEventListener('input', upd); box.addEventListener('change', upd); upd();
    return upd;
  }
  function val(id) { var e = qs(id); return e ? String(e.value || '').trim() : ''; }
  function collectStudentExtras() {
    var out = {}, keys = ['fatherNationalId', 'fatherJob', 'fatherEducation', 'fatherMobile', 'fatherWorkPhone', 'fatherWorkAddress', 'motherNationalId', 'motherJob', 'motherEducation', 'motherMobile', 'motherWorkPhone', 'motherWorkAddress',
      'shadPhone', 'shadOwner', 'province', 'city', 'neighborhood', 'homeAddress', 'homeLandmark', 'emergencyName', 'emergencyRelation', 'emergencyPhone', 'authorizedPickup', 'livesWith', 'siblingsCount', 'birthOrder', 'previousSchool', 'bloodType', 'medicalNotes', 'extraNotes'];
    keys.forEach(function (k) { out[k] = val('x_' + k); });
    return out;
  }

  function openStudentForm(id) {
    var s = id ? byId('students', id) : null, isEdit = !!s; s = s || {};
    var tuition = isEdit ? '' :
      H.sectionTitle('wallet', 'شهریه') +
      grid(3, fld('f_tuitionAmount', 'مبلغِ شهریه (تومان)', '', { type: 'number', ltr: 1, req: 1 }) + fld('f_tuitionTitle', 'عنوانِ شهریه', '', { ph: 'شهریه ثبت‌نام' }) + fld('f_installmentCount', 'تعدادِ اقساط', '1', { type: 'number', ltr: 1 })) +
      '<div class="pp-inst" id="instBox" hidden>' + grid(2, fld('f_installStart', 'سررسیدِ قسط اول (شمسی)', J.today(), { jdate: 1 }) + '<div class="field"><label>پیش‌نمایشِ اقساط</label><div id="instPreview" class="pp-inst-prev"></div></div>') + '</div>';
    H.openModal({
      wide: true, title: isEdit ? 'ویرایشِ دانش‌آموز' : 'افزودنِ دانش‌آموزِ جدید',
      subtitle: isEdit ? 'کد ملیِ دانش‌آموز پس از ثبت قابل‌تغییر نیست.' : 'حسابِ کاربریِ ولی به‌صورتِ خودکار ساخته می‌شود.',
      body:
        '<form id="stuForm" novalidate>' +
          H.photoPickerHtml('f_photoFile', 'f_photoPreview', 'عکسِ دانش‌آموز', s.fullName, s.imageUrl) +
          H.sectionTitle('users', 'مشخصاتِ دانش‌آموز') +
          grid(2, fld('f_fullName', 'نام و نام‌خانوادگی', s.fullName, { req: 1 }) + fld('f_nationalId', 'کد ملی', s.nationalId && s.nationalId !== '—' ? s.nationalId : '', { ltr: 1, req: 1, dis: isEdit, max: 10 }) +
            fld('f_birthDate', 'تاریخ تولد (شمسی)', s.birthDate || '', { jsel: 1 }) +
            '<div class="field"><label>کلاس *</label><select id="f_classId"><option value="">انتخاب کنید</option>' + H.classOptionsHtml(s.classId) + '</select></div>') +
          H.sectionTitle('phone', 'مشخصاتِ ولی') +
          grid(3, fld('f_parentName', 'نام و نام‌خانوادگیِ ولی', s.parentName, { req: 1 }) + (isEdit ? '' : fld('f_parentNationalId', 'کد ملیِ ولی', '', { ltr: 1, req: 1, max: 10 })) + fld('f_parentPhone', 'موبایلِ ولی', s.parentPhone, { ltr: 1, type: 'tel', req: 1 })) +
          grid(2, fld('f_allergies', 'حساسیت / آلرژی', s.allergies) + fld('f_notes', 'یادداشت', s.notes)) +
          tuition +
          '<div id="ppExtWrap">' + extendedStudentHtml(s, null) + '</div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary" id="stuSubmit">' + (isEdit ? 'ذخیره‌ی تغییرات' : 'ثبت دانش‌آموز') + '</button></div>' +
        '</form>'
    });
    var photo = H.wirePhotoPicker('f_photoFile', 'f_photoPreview', s.imageUrl || '');
    var upd = wireMore();

    // پیش‌نمایشِ اقساط (سررسیدها به‌صورتِ ماهِ شمسی)
    var cnt = qs('f_installmentCount');
    function instPreview() {
      if (!cnt) return;
      var n = Math.round(Number(cnt.value) || 1), amt = Number(qs('f_tuitionAmount').value) || 0, box = qs('instBox');
      box.hidden = n < 2; if (n < 2) return;
      var start = J.parse(qs('f_installStart').value), per = Math.floor(amt / n);
      var t = J.toJ(start); if (!t) { qs('instPreview').textContent = 'تاریخِ شروع را وارد کنید.'; return; }
      var rows = [];
      for (var i = 0; i < Math.min(n, 4); i++) {
        var m = t.jm - 1 + i, y = t.jy + Math.floor(m / 12), mm = (m % 12) + 1, dd = Math.min(t.jd, J.monthLen(y, mm));
        rows.push(fa(y + '/' + (mm < 10 ? '0' : '') + mm + '/' + (dd < 10 ? '0' : '') + dd));
      }
      qs('instPreview').innerHTML = fa(n) + ' قسط × ' + (amt ? money(per) : '—') + '<br><small>' + rows.join(' ، ') + (n > 4 ? ' …' : '') + '</small>';
    }
    if (cnt) { ['input', 'change'].forEach(function (ev) { qs('stuForm').addEventListener(ev, function (e) { if (['f_installmentCount', 'f_tuitionAmount', 'f_installStart'].indexOf(e.target.id) > -1) instPreview(); }); }); }

    var ready = !isEdit;
    var submit = qs('stuSubmit');
    if (isEdit) {
      submit.disabled = true;
      api('people', 'getStudentProfile', { studentId: s.id }).then(function (r) {
        var p = (r && r.profile) || {};
        Object.keys(p).forEach(function (k) { var el = qs('x_' + k); if (el && p[k] !== undefined && p[k] !== '') el.value = p[k]; });
        upd(); ready = true; submit.disabled = false;
      }).catch(function () { ready = true; submit.disabled = false; });
    }

    qs('stuForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!ready) return;
      var body = {
        fullName: val('f_fullName'), classId: val('f_classId'), birthDate: val('f_birthDate'), parentName: val('f_parentName'), parentPhone: val('f_parentPhone'),
        allergies: val('f_allergies'), notes: val('f_notes'), imageUrl: photo.url,
        gender: val('x_gender'), nationality: val('x_nationality'), birthPlace: val('x_birthPlace'), fatherName: val('x_fatherName'), motherName: val('x_motherName'),
        birthCertNo: val('x_birthCertNo'), birthCertSerial: val('x_birthCertSerial'), issuePlace: val('x_issuePlace'), homePhone: val('x_homePhone'), postalCode: val('x_postalCode'),
        address: val('x_homeAddress'), profile: collectStudentExtras()
      };
      if (!body.fullName || !body.classId || !body.parentName || !body.parentPhone) return H.modalMsg('نام، کلاس، نامِ ولی و موبایلِ ولی الزامی است.');
      var call;
      if (isEdit) { body.studentId = s.id; call = api('manager', 'updateStudent', body); }
      else {
        body.nationalId = val('f_nationalId'); body.parentNationalId = val('f_parentNationalId');
        body.tuitionAmount = val('f_tuitionAmount'); body.tuitionTitle = val('f_tuitionTitle'); body.installmentCount = val('f_installmentCount'); body.installmentStartDate = val('f_installStart');
        if (!body.nationalId || !body.parentNationalId || !body.tuitionAmount) return H.modalMsg('کد ملیِ دانش‌آموز، کد ملیِ ولی و مبلغِ شهریه الزامی است.');
        call = api('manager', 'addStudent', body);
      }
      submit.disabled = true; var old = submit.textContent; submit.textContent = 'در حال ذخیره…';
      call.then(function (res) {
        submit.disabled = false; submit.textContent = old;
        if (!res.success) return H.modalMsg(res.message || 'خطا در ذخیره‌سازی');
        H.closeModal(); toast(res.message, 'success');
        if (res.credentials) H.showCredentialsModal(res.credentials, res);
        reload();
      }).catch(function (err) { submit.disabled = false; submit.textContent = old; H.modalMsg(err.message); });
    });
  }

  /* ============================== فرمِ معلم / مدیر ============================== */
  var CONTRACTS = ['', 'تمام‌وقت', 'پاره‌وقت', 'ساعتی', 'قراردادی'];
  function extendedStaffHtml(p, isManager) {
    p = p || {};
    return '<button type="button" class="pp-more-toggle" id="ppMoreBtn" aria-expanded="false" aria-controls="ppMore">' +
        '<span class="pp-more-ic">' + icon('plus') + '</span><span class="pp-more-tx"><b>اطلاعاتِ تکمیلی و قرارداد</b><small>تحصیلات، نشانی، حقوقِ ماهانه، روزِ پرداخت و اطلاعاتِ بانکی</small></span>' +
        '<i class="pp-more-n" id="ppMoreN" hidden></i><span class="pp-more-chev">' + icon('chevron') + '</span></button>' +
      '<div class="pp-more" id="ppMore"><div class="pp-more-in">' +
        group('مشخصاتِ تکمیلی', 'userTie', grid(3, fld('x_education', 'تحصیلات', p.education, { select: ['', 'دیپلم', 'کاردانی', 'کارشناسی', 'کارشناسی ارشد', 'دکتری'] }) + fld('x_fieldOfStudy', 'رشته‌ی تحصیلی', p.fieldOfStudy) + fld('x_mobile2', 'موبایلِ دوم', p.mobile2, { ltr: 1, type: 'tel' }) +
          fld('x_address', 'نشانی', p.address, { wide: 1, area: 1 }))) +
        group('قرارداد و حقوق', 'wallet', grid(3, fld('x_contractType', 'نوعِ همکاری', p.contractType, { select: CONTRACTS }) + fld('x_monthlySalary', 'حقوقِ ماهانه (تومان)', p.monthlySalary, { type: 'number', ltr: 1 }) + fld('x_payDay', 'روزِ پرداخت در ماه', p.payDay, { type: 'number', ltr: 1, ph: '۱ تا ۳۱' }) +
          fld('x_startDate', 'تاریخِ شروعِ همکاری (شمسی)', p.startDate || '', { jdate: 1 }) + fld('x_bankName', 'بانک', p.bankName) + fld('x_sheba', 'شماره‌ی شبا', p.sheba, { ltr: 1, ph: 'IR…' }) + fld('x_cardNumber', 'شماره‌ی کارت', p.cardNumber, { ltr: 1 }) +
          fld('x_note', 'توضیحات', p.note, { wide: 1 }))) +
      '</div></div>';
  }
  function collectStaffExtras() {
    var o = {}; ['education', 'fieldOfStudy', 'mobile2', 'address', 'contractType', 'monthlySalary', 'payDay', 'startDate', 'bankName', 'sheba', 'cardNumber', 'note'].forEach(function (k) { o[k] = val('x_' + k); }); return o;
  }

  function openTeacherForm(id) {
    var t = id ? byId('teachers', id) : null, isEdit = !!t; t = t || {};
    H.openModal({
      wide: true, title: isEdit ? 'ویرایشِ معلم' : 'افزودنِ معلمِ جدید',
      body:
        '<form id="teaForm" novalidate>' + H.photoPickerHtml('t_photoFile', 't_photoPreview', 'عکسِ معلم', t.fullName, t.imageUrl) +
          grid(2, fld('t_fullName', 'نام و نام‌خانوادگی', t.fullName, { req: 1 }) + (isEdit ? fld('t_nid', 'کد ملی', t.nationalId, { ltr: 1, dis: 1 }) : fld('t_nationalId', 'کد ملی', '', { ltr: 1, req: 1, max: 10 })) +
            fld('t_phone', 'موبایل', t.phone, { ltr: 1, type: 'tel', req: 1 }) + '<div class="field"><label>کلاس *</label><select id="t_classId"><option value="">انتخاب کنید</option>' + H.classOptionsHtml(t.classId) + '</select></div>' +
            fld('t_specialty', 'تخصص', t.specialty, { ph: 'مثلاً کاردستی، موسیقی' })) +
          '<div id="ppExtWrap">' + extendedStaffHtml(null) + '</div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary" id="teaSubmit">' + (isEdit ? 'ذخیره‌ی تغییرات' : 'ثبت معلم') + '</button></div></form>'
    });
    var photo = H.wirePhotoPicker('t_photoFile', 't_photoPreview', t.imageUrl || '');
    var upd = wireMore(), submit = qs('teaSubmit');
    if (isEdit) {
      submit.disabled = true;
      api('people', 'getStaffProfile', { payeeType: 'Teacher', payeeId: t.id }).then(function (r) {
        var p = (r && r.profile) || {}; Object.keys(p).forEach(function (k) { var el = qs('x_' + k); if (el && p[k] !== '') el.value = p[k]; }); upd(); submit.disabled = false;
      }).catch(function () { submit.disabled = false; });
    }
    qs('teaForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var body = { fullName: val('t_fullName'), phone: val('t_phone'), classId: val('t_classId'), specialty: val('t_specialty'), imageUrl: photo.url, profile: collectStaffExtras() };
      if (!body.fullName || !body.phone || !body.classId) return H.modalMsg('نام، موبایل و کلاس الزامی است.');
      var call; if (isEdit) { body.teacherId = t.id; call = api('manager', 'updateTeacher', body); } else { body.nationalId = val('t_nationalId'); if (!body.nationalId) return H.modalMsg('کد ملی الزامی است.'); call = api('manager', 'addTeacher', body); }
      submit.disabled = true;
      call.then(function (res) {
        submit.disabled = false; if (!res.success) return H.modalMsg(res.message || 'خطا');
        H.closeModal(); toast(res.message, 'success'); if (res.credentials) H.showCredentialsModal(res.credentials); reload();
      }).catch(function (err) { submit.disabled = false; H.modalMsg(err.message); });
    });
  }

  function openManagerForm(id) {
    var m = id ? byId('managers', id) : null, isEdit = !!m; m = m || {};
    H.openModal({
      wide: true, title: isEdit ? 'ویرایشِ مدیر' : 'افزودنِ مدیرِ جدید',
      subtitle: isEdit ? '' : 'نامِ کاربری و رمزِ اولیه از روی کد ملی ساخته می‌شود.',
      body:
        '<form id="mgrForm" novalidate>' + grid(2, fld('m_fullName', 'نام و نام‌خانوادگی', m.fullName, { req: 1 }) + (isEdit ? fld('m_un', 'نامِ کاربری', m.username, { ltr: 1, dis: 1 }) : fld('m_nationalId', 'کد ملی', '', { ltr: 1, req: 1, max: 10 }))) +
          '<div id="ppExtWrap">' + extendedStaffHtml(null, true) + '</div>' +
          '<div class="modal-actions"><button type="button" class="btn btn-outline" data-close-modal>انصراف</button><button type="submit" class="btn btn-primary" id="mgrSubmit">' + (isEdit ? 'ذخیره‌ی تغییرات' : 'ثبت مدیر') + '</button></div></form>'
    });
    var upd = wireMore(), submit = qs('mgrSubmit');
    if (isEdit) {
      submit.disabled = true;
      api('people', 'getStaffProfile', { payeeType: 'Manager', payeeId: m.id }).then(function (r) {
        var p = (r && r.profile) || {}; Object.keys(p).forEach(function (k) { var el = qs('x_' + k); if (el && p[k] !== '') el.value = p[k]; }); upd(); submit.disabled = false;
      }).catch(function () { submit.disabled = false; });
    }
    qs('mgrForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = val('m_fullName'); if (!name) return H.modalMsg('نام الزامی است.');
      submit.disabled = true;
      var call;
      if (isEdit) {
        call = api('founder', 'updateManager', { userId: m.id, fullName: name }).then(function (r) {
          if (!r.success) return r;
          return api('people', 'saveStaffProfile', { payeeType: 'Manager', payeeId: m.id, profile: collectStaffExtras() }).then(function (r2) { return r2.success ? r : r2; });
        });
      } else {
        var nid = val('m_nationalId'); if (!nid) { submit.disabled = false; return H.modalMsg('کد ملی الزامی است.'); }
        call = api('founder', 'addManager', { fullName: name, nationalId: nid, profile: collectStaffExtras() });
      }
      call.then(function (res) {
        submit.disabled = false; if (!res.success) return H.modalMsg(res.message || 'خطا');
        H.closeModal(); toast(res.message, 'success'); if (res.credentials) H.showCredentialsModal(res.credentials); reload();
      }).catch(function (err) { submit.disabled = false; H.modalMsg(err.message); });
    });
  }
})();
