/* ==========================================================================
 *  panel-messages-ann.js — «اطلاعیه‌ها»: تابلوی اطلاعیه (ولی/کادر) + استودیوی نوشتن با پیش‌نمایشِ زنده‌یِ نمای ولی
 *  وضعیت‌ها: پیش‌نویس · زمان‌بندی‌شده · در انتظارِ تأیید · منتشرشده · آرشیو — همه با واگرد.
 *  باید بعد از panel-messages.js لود شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel, HM = window.HanaMsg;
  if (!H || !HM) return;
  var STATE = H.STATE, fa = HM.fa, esc = HM.esc, ico = HM.ico, call = HM.call, M = HM.M;
  function byId(id) { return document.getElementById(id); }

  var PRI_FA = { Normal: 'عادی', Important: 'مهم', Urgent: 'فوری' };
  var STATUS_FA = { Published: 'منتشرشده', Draft: 'پیش‌نویس', Scheduled: 'زمان‌بندی‌شده', Pending: 'در انتظارِ تأیید', Archived: 'آرشیو' };
  var STATUS_ICO = { Published: 'megaphone', Draft: 'edit', Scheduled: 'clock', Pending: 'shield', Archived: 'archive' };
  var SCOPE_ICO = { All: 'globe', Class: 'layers', Student: 'user' };
  var QUICK = [
    { t: 'تعطیلی', title: 'تعطیلی', body: 'اولیایِ گرامی، به‌دلیلِ … فردا مجموعه تعطیل است. از همراهی شما سپاسگزاریم.' },
    { t: 'جلسه‌یِ اولیا', title: 'جلسه‌یِ اولیا', body: 'اولیایِ گرامی، جلسه‌یِ اولیا روزِ … ساعتِ … برگزار می‌شود. حضورِ شما مایه‌یِ خوشحالی است.' },
    { t: 'رویداد', title: 'رویدادِ ویژه', body: 'کودکانِ عزیزمان روزِ … در یک رویدادِ ویژه شرکت می‌کنند. لطفاً … همراهِ فرزندتان باشد.' },
    { t: 'یادآوری', title: 'یادآوری', body: 'یادآوری می‌شود که … لطفاً تا تاریخِ … اقدام فرمایید.' },
    { t: 'بهداشت', title: 'نکته‌یِ بهداشتی', body: 'با توجه به فصلِ سرما، لطفاً در صورتِ علائمِ سرماخوردگی کودک را در خانه نگه دارید و ما را مطلع کنید.' }
  ];

  var A = { list: [], loaded: false, tab: 'Published', filter: 'all', q: '', sel: {}, readQueue: {}, io: null, readTimer: null };
  function staff() { return HM.isStaff(); }

  /* ------------------------------ ثبتِ حالت ------------------------------ */
  HM.registerMode('board', {
    label: 'اطلاعیه‌ها', icon: 'megaphone', order: 20,
    badge: function () { return staff() ? (HM.isAdmin() ? (M.meta.pendingApprovals || 0) : 0) : (M.meta.annUnread || 0); },
    render: renderBoard
  });

  function load(cb) {
    var fn = staff() ? 'getAnnouncementsForManagement' : 'getAnnouncementsForParent';
    call(fn, {}).then(function (r) {
      if (!byId('mxBoard')) return;
      if (!r.success) { byId('mxBoard').innerHTML = H.emptyState('megaphone', 'اطلاعیه‌ای نیست', r.message || ''); return; }
      A.list = r.announcements || []; A.loaded = true;
      if (!staff()) M.meta.annUnread = A.list.filter(function (a) { return !a.read; }).length;
      HM.refreshBadges(); cb && cb();
    }).catch(function (e) { if (byId('mxBoard')) byId('mxBoard').innerHTML = H.emptyState('megaphone', 'خطا در ارتباط با سرور', e.message || ''); });
  }

  function renderBoard(host) {
    A.sel = {};
    host.innerHTML = '<div class="mx-board" id="mxBoard" data-role="' + (staff() ? 'staff' : 'parent') + '"><div class="mx-loading"><i></i><i></i><i></i></div></div>';
    load(draw);
  }
  HM.reloadBoard = function () { if (byId('mxBoard')) load(draw); };

  /* ------------------------------ محاسبه‌ها ------------------------------ */
  function counts() {
    var c = { Published: 0, Draft: 0, Scheduled: 0, Pending: 0, Archived: 0 };
    A.list.forEach(function (a) { c[a.status] = (c[a.status] || 0) + 1; });
    return c;
  }
  function visible() {
    var q = A.q.trim().toLowerCase();
    return A.list.filter(function (a) {
      if (staff() && a.status !== A.tab) return false;
      if (A.filter === 'unread' && (a.read || staff())) return false;
      if (A.filter === 'urgent' && a.priority === 'Normal') return false;
      if (A.filter === 'Class' && a.scope !== 'Class') return false;
      if (A.filter === 'All' && a.scope !== 'All') return false;
      if (A.filter === 'Student' && a.scope !== 'Student') return false;
      if (A.filter === 'mine' && a.authorUserId !== HM.me().userId) return false;
      if (q && ((a.title || '') + ' ' + a.body + ' ' + a.scopeLabel + ' ' + a.authorName).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  /* ------------------------------ کارت ------------------------------ */
  function cardHtml(a, o) {
    o = o || {};
    var parentView = o.preview || !staff();
    var cls = 'mx-ac pr-' + a.priority + ' st-' + a.status + (a.pinned ? ' pinned' : '') + (parentView && !a.read && !o.preview ? ' unread' : '') + (A.sel[a.id] ? ' sel' : '');
    var h = '<article class="' + cls + '" data-id="' + esc(a.id) + '" aria-label="' + esc(a.title || 'اطلاعیه') + '">';
    h += '<header class="mx-ach">' + H.avatarHtml(a.authorName, a.authorAvatarUrl, 'sm') +
      '<div class="mx-acw"><b>' + esc(a.authorName) + '</b><span><span class="mx-rl r-' + a.authorRole + '">' + esc(a.authorRoleLabel) + '</span> <time>' + esc(o.preview ? 'اکنون' : HM.fmtWhen(a.createdAtRaw || Date.now())) + '</time></span></div>' +
      '<div class="mx-acb">' + (a.pinned ? '<span class="mx-pinned" title="سنجاق‌شده">' + ico('pin', 14) + '</span>' : '') +
      (a.priority !== 'Normal' ? '<span class="mx-ptag p-' + a.priority + '">' + ico(a.priority === 'Urgent' ? 'bolt' : 'flag', 12) + ' ' + PRI_FA[a.priority] + '</span>' : '') +
      (staff() && !o.preview ? '<button type="button" class="mx-sel mx-acsel" data-a="sel" aria-pressed="' + !!A.sel[a.id] + '" aria-label="انتخاب"><em class="mx-tickbox">' + ico('check', 15) + '</em></button>' : '') + '</div></header>';
    h += '<div class="mx-acs"><span class="mx-sc2 sc-' + a.scope + '">' + ico(SCOPE_ICO[a.scope] || 'users', 13) + ' ' + esc(a.scopeLabel) + '</span>' +
      (staff() && !o.preview ? '<span class="mx-st2 s-' + a.status + '">' + ico(STATUS_ICO[a.status], 13) + ' ' + STATUS_FA[a.status] + (a.status === 'Scheduled' && a.scheduledAt ? ' · ' + esc(HM.fmtWhen(a.scheduledAt)) : '') + '</span>' : '') + '</div>';
    if (a.title) h += '<h3 class="mx-act">' + esc(a.title) + '</h3>';
    h += '<p class="mx-acx' + (o.expanded ? ' open' : '') + '">' + esc(a.body).replace(/\n/g, '<br>') + '</p>';
    if (!o.preview && a.body.length > 220) h += '<button type="button" class="mx-link mx-exp" data-a="exp">نمایشِ بیشتر</button>';
    if (a.reviewNote && a.status === 'Draft' && staff()) h += '<div class="mx-rev">' + ico('warn', 15) + '<span><b>بازگشتی از مدیریت:</b> ' + esc(a.reviewNote) + '</span></div>';
    if (staff() && !o.preview && (a.status === 'Published' || a.status === 'Archived')) {
      var pct = a.audience ? Math.round(a.readCount / a.audience * 100) : 0;
      h += '<div class="mx-reach" data-a="reach" role="button" tabindex="0" aria-label="دیده‌شدن: ' + fa(a.readCount) + ' از ' + fa(a.audience) + '"><div class="mx-bar"><i style="width:' + pct + '%"></i></div><span><b>' + fa(a.readCount) + '</b> از ' + fa(a.audience) + ' ولی دیدند' + (a.ackCount ? ' · ' + fa(a.ackCount) + ' تأیید' : '') + '</span></div>';
    }
    h += '<footer class="mx-acf">' + footerActions(a, o) + '</footer></article>';
    return h;
  }
  function footerActions(a, o) {
    if (o.preview) return '<button type="button" class="mx-ack" disabled>' + ico('ok', 16) + ' دیدم</button>';
    if (!staff()) {
      return (a.acked ? '<button type="button" class="mx-ack done" data-a="unack" aria-pressed="true">' + ico('ok', 16) + ' تأیید کردید</button>' : '<button type="button" class="mx-ack" data-a="ack">' + ico('ok', 16) + ' دیدم، متوجه شدم</button>') +
        '<button type="button" class="mx-ib" data-a="report" title="گزارش" aria-label="گزارشِ اطلاعیه">' + ico('flag', 16) + '</button>';
    }
    var mine = a.authorUserId === HM.me().userId, adm = HM.isAdmin(), can = mine || adm, h = '';
    if (o.mod) return '<button type="button" class="mx-btn sm primary" data-a="approve">' + ico('check', 15) + ' تأیید و انتشار</button><button type="button" class="mx-btn sm danger" data-a="reject">' + ico('undo', 15) + ' بازگشت با یادداشت</button><button type="button" class="mx-ib" data-a="edit" title="ویرایش" aria-label="ویرایش">' + ico('edit', 16) + '</button>';
    if (a.status === 'Pending' && adm) h += '<button type="button" class="mx-btn sm primary" data-a="approve">' + ico('check', 15) + ' تأیید و انتشار</button><button type="button" class="mx-btn sm danger" data-a="reject">' + ico('undo', 15) + ' بازگشت با یادداشت</button>';
    else if (a.status === 'Draft' && can) h += '<button type="button" class="mx-btn sm primary" data-a="publish">' + ico('send', 15) + ' انتشار</button>';
    else if (a.status === 'Scheduled' && can) h += '<button type="button" class="mx-btn sm" data-a="publish">' + ico('send', 15) + ' همین حالا</button><button type="button" class="mx-btn sm" data-a="todraft">' + ico('edit', 15) + ' به پیش‌نویس</button>';
    else if (a.status === 'Published') h += '<button type="button" class="mx-btn sm" data-a="remind">' + ico('bell', 15) + ' یادآوری به ندیده‌ها</button>';
    if (can) {
      h += '<button type="button" class="mx-ib" data-a="edit" title="ویرایش" aria-label="ویرایش">' + ico('edit', 16) + '</button>' +
        '<button type="button" class="mx-ib' + (a.pinned ? ' on' : '') + '" data-a="pin" title="سنجاق" aria-label="سنجاق" aria-pressed="' + a.pinned + '">' + ico('pin', 16) + '</button>' +
        '<button type="button" class="mx-ib" data-a="dup" title="کپی به‌عنوان اطلاعیه‌یِ جدید" aria-label="تکرار">' + ico('copy', 16) + '</button>' +
        (a.status === 'Archived' ? '<button type="button" class="mx-ib" data-a="unarchive" title="بازگردانی" aria-label="بازگردانی">' + ico('inbox', 16) + '</button>' : (a.status !== 'Pending' ? '<button type="button" class="mx-ib" data-a="archive" title="آرشیو" aria-label="آرشیو">' + ico('archive', 16) + '</button>' : '')) +
        '<button type="button" class="mx-ib danger" data-a="del" title="حذف" aria-label="حذف">' + ico('trash', 16) + '</button>';
    }
    return h;
  }

  /* ------------------------------ رسمِ تابلو ------------------------------ */
  function draw() {
    var host = byId('mxBoard'); if (!host) return;
    var c = counts(), list = visible(), sp = staff();
    var top = '';
    if (sp) {
      top += '<div class="mx-strip" role="tablist" aria-label="وضعیتِ اطلاعیه‌ها">' + ['Published', 'Draft', 'Scheduled', 'Pending', 'Archived'].filter(function (s) { return s !== 'Pending' || c.Pending || HM.isAdmin() || (M.meta.policy && M.meta.policy.teacherAnnounceApproval); }).map(function (s) {
        return '<button type="button" role="tab" class="mx-sx s-' + s + (A.tab === s ? ' on' : '') + '" data-tab="' + s + '" aria-selected="' + (A.tab === s) + '">' + ico(STATUS_ICO[s], 17) + '<span>' + STATUS_FA[s] + '</span><b>' + fa(c[s] || 0) + '</b></button>';
      }).join('') + '</div>';
    } else {
      var hot = A.list.filter(function (a) { return a.pinned || a.priority === 'Urgent'; }).slice(0, 6);
      if (hot.length) top += '<div class="mx-hot" aria-label="اطلاعیه‌هایِ مهم"><h4>' + ico('pin', 15) + ' مهم‌ترین‌ها</h4><div class="mx-hotrow">' + hot.map(function (a) {
        return '<button type="button" class="mx-hotc pr-' + a.priority + (a.read ? '' : ' unread') + '" data-hot="' + esc(a.id) + '"><b>' + esc(a.title || a.body.slice(0, 34)) + '</b><span>' + esc(a.scopeLabel) + '</span></button>';
      }).join('') + '</div></div>';
    }
    var fl = sp ? [['all', 'همه'], ['urgent', 'مهم و فوری'], ['All', 'همه‌یِ اولیا'], ['Class', 'کلاسی'], ['Student', 'شخصی'], ['mine', 'ارسالیِ من']] : [['all', 'همه'], ['unread', 'ندیده'], ['urgent', 'مهم و فوری'], ['Class', 'کلاس من'], ['All', 'عمومی']];
    top += '<div class="mx-bf"><label class="mx-search">' + ico('search', 16) + '<input type="search" id="mxAQ" placeholder="جست‌وجو در اطلاعیه‌ها…" value="' + esc(A.q) + '" aria-label="جست‌وجو"></label><div class="mx-chipset" role="group" aria-label="فیلتر">' +
      fl.map(function (f) { return '<button type="button" class="mx-chip' + (A.filter === f[0] ? ' on' : '') + '" data-f="' + f[0] + '" aria-pressed="' + (A.filter === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      (!sp && A.list.some(function (a) { return !a.read; }) ? '<button type="button" class="mx-btn sm" id="mxAllRead">' + ico('check2' in HM.P ? 'check2' : 'check', 15) + ' همه را خوانده علامت بزن</button>' : '') + '</div>';
    var bulk = '';
    var ids = Object.keys(A.sel);
    if (sp && ids.length) {
      bulk = '<div class="mx-bulk" role="toolbar" aria-label="عملیاتِ گروهی"><b>' + fa(ids.length) + ' انتخاب</b>' +
        '<button type="button" class="mx-btn sm" data-bk="Published">' + ico('send', 15) + ' انتشار</button><button type="button" class="mx-btn sm" data-bk="Draft">' + ico('edit', 15) + ' پیش‌نویس</button>' +
        '<button type="button" class="mx-btn sm" data-bk="Archived">' + ico('archive', 15) + ' آرشیو</button><button type="button" class="mx-ib" data-bk="clear" aria-label="لغو">' + ico('close', 16) + '</button></div>';
    }
    var body = !A.loaded ? '<div class="mx-loading"><i></i><i></i><i></i></div>' : list.length ? '<div class="mx-grid">' + list.map(function (a) { return cardHtml(a); }).join('') + '</div>' :
      '<div class="mx-empty">' + ico('megaphone', 36) + '<b>' + (sp ? 'اطلاعیه‌ای در «' + STATUS_FA[A.tab] + '» نیست' : 'اطلاعیه‌ای نیست') + '</b><span>' + (sp ? 'با دکمه‌یِ «اطلاعیه» اولین اطلاعیه را بسازید؛ پیش‌نمایشِ زنده نشان می‌دهد ولی چه می‌بیند.' : 'اطلاعیه‌هایِ مدرسه این‌جا نمایش داده می‌شود.') + '</span>' + (sp ? '<button type="button" class="mx-btn primary" id="mxEmptyNew">' + ico('plus', 16) + ' اطلاعیه‌یِ جدید</button>' : '') + '</div>';
    var kp = sp ? kpis() : '';
    host.innerHTML = kp + top + bulk + body;
    wire(host);
    observeReads();
  }
  function kpis() {
    var pub = A.list.filter(function (a) { return a.status === 'Published'; });
    var aud = 0, rd = 0, ack = 0; pub.forEach(function (a) { aud += a.audience || 0; rd += a.readCount || 0; ack += a.ackCount || 0; });
    var wk = pub.filter(function (a) { return Date.now() - a.createdAtRaw < 7 * 86400000; }).length;
    return '<div class="mx-kpis"><div class="mx-kpi"><span>منتشرشده در ۷ روز</span><b>' + fa(wk) + '</b></div><div class="mx-kpi"><span>میانگینِ دیده‌شدن</span><b>' + (aud ? fa(Math.round(rd / aud * 100)) + '٪' : '—') + '</b></div><div class="mx-kpi"><span>تأییدِ «دیدم»</span><b>' + (rd ? fa(Math.round(ack / rd * 100)) + '٪' : '—') + '</b></div><div class="mx-kpi' + (HM.isAdmin() && M.meta.pendingApprovals ? ' hot' : '') + '"><span>' + (HM.isAdmin() ? 'منتظرِ تأیید' : 'پیش‌نویس‌ها') + '</span><b>' + fa(HM.isAdmin() ? (M.meta.pendingApprovals || 0) : counts().Draft) + '</b></div></div>';
  }

  /* ------------------------------ رویدادها ------------------------------ */
  function find(id) { for (var i = 0; i < A.list.length; i++) if (A.list[i].id === id) return A.list[i]; return null; }
  function wire(host) {
    var q = byId('mxAQ'); if (q) q.addEventListener('input', H.debounce(function () { A.q = q.value; drawGridOnly(); }, 140));
    var nb = byId('mxEmptyNew'); if (nb) nb.addEventListener('click', function () { HM.openStudio(); });
    var ar = byId('mxAllRead'); if (ar) ar.addEventListener('click', function () {
      var ids = A.list.filter(function (a) { return !a.read; }).map(function (a) { return a.id; });
      A.list.forEach(function (a) { a.read = true; }); M.meta.annUnread = 0; HM.refreshBadges(); draw();
      call('markAnnouncementsRead', { ids: ids });
    });
    host.onclick = function (e) {
      var t = e.target.closest('[data-tab]'); if (t) { A.tab = t.getAttribute('data-tab'); A.sel = {}; return draw(); }
      var f = e.target.closest('[data-f]'); if (f) { A.filter = f.getAttribute('data-f'); return draw(); }
      var hot = e.target.closest('[data-hot]'); if (hot) { var el = host.querySelector('.mx-ac[data-id="' + hot.getAttribute('data-hot') + '"]'); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 1200); } return; }
      var bk = e.target.closest('[data-bk]'); if (bk) { var k = bk.getAttribute('data-bk'); if (k === 'clear') { A.sel = {}; draw(); } else setStatus(Object.keys(A.sel), k); return; }
      var card = e.target.closest('.mx-ac'); if (!card) return;
      var a = find(card.getAttribute('data-id')); if (!a) return;
      var b = e.target.closest('[data-a]'); if (!b) return;
      act(a, b.getAttribute('data-a'), card);
    };
    host.onkeydown = function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.mx-reach')) { e.preventDefault(); e.target.click(); } };
  }
  function drawGridOnly() { draw(); var q = byId('mxAQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }

  function act(a, k, card) {
    switch (k) {
      case 'exp': var p = card.querySelector('.mx-acx'); p.classList.toggle('open'); card.querySelector('.mx-exp').textContent = p.classList.contains('open') ? 'کمتر' : 'نمایشِ بیشتر'; break;
      case 'sel': if (A.sel[a.id]) delete A.sel[a.id]; else A.sel[a.id] = true; draw(); break;
      case 'ack': ack(a, false); break;
      case 'unack': ack(a, true); break;
      case 'report': HM.ask({ title: 'گزارشِ اطلاعیه', sub: 'مدیریت بررسی می‌کند.', input: 'دلیل را بنویسید…', required: true, ok: 'ارسالِ گزارش' }).then(function (v) { if (!v) return; call('flagMessage', { announcementId: a.id, reason: v }).then(function (r) { HM.toast(r.success ? (r.message || 'گزارش ثبت شد') : (r.message || 'خطا'), r.success ? 'ok' : 'error'); }); }); break;
      case 'reach': reach(a); break;
      case 'remind': call('remindUnread', { id: a.id }).then(function (r) { HM.toast(r.success ? (r.count ? 'یادآوری برایِ ' + fa(r.count) + ' ولی فرستاده شد' : 'همه دیده‌اند 🎉') : (r.message || 'خطا'), r.success ? 'ok' : 'error'); }); break;
      case 'approve': review(a, 'approve'); break;
      case 'reject': HM.ask({ title: 'بازگشت به نویسنده', sub: 'دلیل را بنویسید تا نویسنده اصلاح کند.', input: 'مثلاً: ساعت و مکان را اضافه کنید', required: true, ok: 'بازگشت' }).then(function (n) { if (n) review(a, 'reject', n); }); break;
      case 'publish': setStatus([a.id], 'Published'); break;
      case 'todraft': setStatus([a.id], 'Draft'); break;
      case 'archive': setStatus([a.id], 'Archived'); break;
      case 'unarchive': setStatus([a.id], 'Published'); break;
      case 'pin': patch(a, { pinned: !a.pinned }); break;
      case 'edit': HM.openStudio({ edit: a }); break;
      case 'dup': HM.openStudio({ dup: a }); break;
      case 'del': del(a); break;
    }
  }
  function patch(a, p) {
    var prev = { pinned: a.pinned, priority: a.priority, title: a.title, body: a.body };
    Object.keys(p).forEach(function (k) { a[k] = p[k]; }); draw();
    call('updateAnnouncement', { id: a.id, patch: p }).then(function (r) {
      if (!r.success) { Object.keys(p).forEach(function (k) { a[k] = prev[k]; }); draw(); return HM.toast(r.message || 'خطا', 'error'); }
      if (p.pinned != null) HM.undoToast(a.pinned ? 'اطلاعیه سنجاق شد' : 'سنجاق برداشته شد', function () { patch(a, { pinned: !a.pinned }); });
    });
  }
  function ack(a, undo) {
    a.acked = !undo; a.read = true; draw();
    call('ackAnnouncement', { id: a.id, undo: undo }).then(function (r) { if (!r.success) { a.acked = undo; draw(); HM.toast(r.message || 'خطا', 'error'); } else if (!undo) HM.undoToast('تأیید شد؛ مدرسه می‌بیند که خواندید', function () { ack(a, true); }, 4500); });
  }
  function setStatus(ids, status) {
    ids = ids.filter(Boolean); if (!ids.length) return;
    call('setAnnouncementStatus', { ids: ids, status: status }).then(function (r) {
      if (!r.success) return HM.toast(r.message || 'خطا', 'error');
      A.sel = {};
      var lbl = { Published: r.queued ? 'برایِ تأیید ارسال شد' : 'منتشر شد', Draft: 'به پیش‌نویس رفت', Archived: 'آرشیو شد' }[status];
      HM.undoToast(fa(r.changed) + ' اطلاعیه ' + lbl, function () { call('restoreAnnouncementStatuses', { previous: r.previous }).then(function () { HM.reloadBoard(); HM.loadContacts(false, function () { HM.refreshBadges(); }); }); });
      load(draw); HM.loadContacts(false, function () { HM.refreshBadges(); });
    });
  }
  function review(a, decision, note) {
    call('reviewAnnouncement', { id: a.id, decision: decision, note: note || '' }).then(function (r) {
      if (!r.success) return HM.toast(r.message || 'خطا', 'error');
      HM.undoToast(decision === 'approve' ? 'اطلاعیه منتشر شد' : 'به نویسنده بازگشت', function () { call('undoReviewAnnouncement', { id: a.id }).then(function () { HM.reloadBoard(); if (HM.reloadMod) HM.reloadMod(); }); });
      HM.loadContacts(false, function () { HM.refreshBadges(); }); HM.reloadBoard(); if (HM.reloadMod) HM.reloadMod();
    });
  }
  HM.reviewAnnouncement = function (a, decision, note, done) {
    call('reviewAnnouncement', { id: a.id, decision: decision, note: note || '' }).then(function (r) {
      if (!r.success) return HM.toast(r.message || 'خطا', 'error');
      HM.undoToast(decision === 'approve' ? 'اطلاعیه منتشر شد' : 'به نویسنده بازگشت', function () { call('undoReviewAnnouncement', { id: a.id }).then(function () { if (done) done(); }); });
      HM.loadContacts(false, function () { HM.refreshBadges(); }); if (done) done();
    });
  };
  function del(a) {
    call('deleteAnnouncement', { announcementId: a.id }).then(function (r) {
      if (!r.success) return HM.toast(r.message || 'خطا', 'error');
      A.list = A.list.filter(function (x) { return x.id !== a.id; }); draw();
      HM.undoToast('اطلاعیه حذف شد', function () { call('restoreAnnouncement', { snapshot: r.snapshot }).then(function () { HM.reloadBoard(); }); }, 8000);
    });
  }
  function reach(a) {
    HM.openSheet({
      title: 'چه کسانی دیدند؟', sub: a.title || a.scopeLabel, wide: true,
      body: '<div class="mx-loading"><i></i><i></i><i></i></div>',
      onMount: function (w) {
        call('getAnnouncementReach', { id: a.id }).then(function (r) {
          var b = w.querySelector('#mxShB'); if (!r.success) { b.innerHTML = H.emptyState('eye', 'خطا', r.message || ''); return; }
          var un = r.people.filter(function (p) { return !p.read; });
          b.innerHTML = '<div class="mx-reachsum"><div><b>' + fa(r.read) + '</b><span>دیده‌اند</span></div><div><b>' + fa(r.total - r.read) + '</b><span>ندیده‌اند</span></div><div><b>' + fa(r.acked) + '</b><span>تأیید کرده‌اند</span></div></div>' +
            '<div class="mx-bar big"><i style="width:' + (r.total ? Math.round(r.read / r.total * 100) : 0) + '%"></i></div>' +
            (un.length && a.status === 'Published' ? '<div class="mx-sh-act left"><button type="button" class="mx-btn primary" id="mxRemAll">' + ico('bell', 16) + ' یادآوری به ' + fa(un.length) + ' نفرِ ندیده</button></div>' : '') +
            '<ul class="mx-plist">' + r.people.map(function (p) {
              return '<li class="' + (p.read ? 'rd' : 'un') + '"><span class="mx-pdot"></span><b>' + esc(p.name) + '</b><em>' + esc(p.childName || '') + '</em>' + (p.acked ? '<span class="mx-rl r-Teacher">تأیید</span>' : '') +
                (!p.read ? '<button type="button" class="mx-link" data-msg="' + esc(p.userId) + '">پیام</button>' : '') + '</li>';
            }).join('') + '</ul>';
          var rb = b.querySelector('#mxRemAll'); if (rb) rb.addEventListener('click', function () { call('remindUnread', { id: a.id }).then(function (x) { HM.toast('یادآوری برایِ ' + fa(x.count || 0) + ' ولی فرستاده شد', 'ok'); }); });
          b.addEventListener('click', function (e) { var m = e.target.closest('[data-msg]'); if (m) { HM.closeSheet(); HM.openThreadWith(m.getAttribute('data-msg')); } });
        });
      }
    });
  }

  /* ---- علامتِ «دیده شد» با دیده‌شدنِ کارت ---- */
  function observeReads() {
    if (staff() || typeof window.IntersectionObserver !== 'function') return;
    if (A.io) A.io.disconnect();
    A.io = new window.IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = en.target.getAttribute('data-id'), a = find(id);
        if (a && !a.read) A.readQueue[id] = true;
        A.io.unobserve(en.target);
      });
      clearTimeout(A.readTimer);
      A.readTimer = setTimeout(flushReads, 1600);
    }, { threshold: 0.6 });
    document.querySelectorAll('#mxBoard .mx-ac.unread').forEach(function (el) { A.io.observe(el); });
  }
  function flushReads() {
    var ids = Object.keys(A.readQueue); A.readQueue = {}; if (!ids.length) return;
    ids.forEach(function (id) { var a = find(id); if (a) a.read = true; var el = document.querySelector('#mxBoard .mx-ac[data-id="' + id + '"]'); if (el) el.classList.remove('unread'); });
    M.meta.annUnread = Math.max(0, A.list.filter(function (a) { return !a.read; }).length); HM.refreshBadges();
    call('markAnnouncementsRead', { ids: ids });
  }
  HM.annCard = function (a) { return cardHtml(a, { mod: true }); };
  HM.markVisibleRead = flushReads; HM._annQueue = function (id) { A.readQueue[id] = true; };

  /* ======================================================================
   *  استودیوی نوشتن
   * ====================================================================== */
  function draftKey() { return 'mx_ann_draft_' + HM.me().userId; }
  HM.openStudio = function (opts) {
    opts = opts || {};
    var editing = opts.edit || null, base = editing || opts.dup || null;
    var role = HM.me().role, adm = HM.isAdmin();
    var pol = M.meta.policy || {};
    var needApproval = role === 'Teacher' && pol.teacherAnnounceApproval;
    var f = { scope: adm ? 'All' : 'Class', scopeId: '', title: '', body: '', priority: 'Normal', pinned: false, schedAt: 0 };
    var restored = false;
    if (base) { f.scope = base.scope; f.scopeId = base.scopeId; f.title = base.title; f.body = base.body; f.priority = base.priority; f.pinned = !!base.pinned; }
    else {
      try { var sv = JSON.parse(HM.lsGet(draftKey()) || 'null'); if (sv && (sv.body || sv.title)) { f = Object.assign(f, sv); restored = true; } } catch (e) { /* ignore */ }
    }
    if (role === 'Teacher' && f.scope === 'All') f.scope = 'Class';
    var teacherClass = role === 'Teacher' ? (STATE.myClass || {}) : null;
    var students = []; // برایِ معلم

    var w = HM.openSheet({
      title: editing ? 'ویرایشِ اطلاعیه' : 'اطلاعیه‌یِ جدید', xwide: true,
      sub: editing ? 'مخاطبان قابلِ تغییر نیست؛ متن، اولویت و سنجاق را می‌توانید اصلاح کنید.' : 'سمتِ چپ را بنویسید، سمتِ راست همان چیزی است که ولی می‌بیند.',
      body: '<div class="mx-studio"><form class="mx-sform" id="mxSForm" novalidate>' +
        (restored ? '<div class="mx-restored">' + ico('undo', 14) + ' پیش‌نویسِ قبلی بازیابی شد. <button type="button" class="mx-link" id="mxSFresh">شروع از نو</button></div>' : '') +
        (needApproval ? '<div class="mx-notice">' + ico('shield', 16) + ' طبقِ سیاستِ مدیریت، این اطلاعیه پس از تأییدِ مدیر منتشر می‌شود.</div>' : '') +
        '<fieldset class="mx-fs"' + (editing ? ' disabled' : '') + '><legend>مخاطبان</legend><div class="mx-seg" id="mxSScope" role="radiogroup" aria-label="مخاطبان">' +
          (adm ? '<button type="button" role="radio" data-v="All">' + ico('globe', 16) + ' همه‌یِ اولیا</button>' : '') +
          '<button type="button" role="radio" data-v="Class">' + ico('layers', 16) + ' ' + (adm ? 'یک کلاس' : 'کلاسِ من') + '</button>' +
          '<button type="button" role="radio" data-v="Student">' + ico('user', 16) + ' یک ولی</button></div>' +
          '<div class="mx-sw" id="mxSScopeWrap" hidden><select class="mx-in" id="mxSScopeId" aria-label="انتخاب"></select></div><p class="mx-est" id="mxSEst"></p></fieldset>' +
        '<fieldset class="mx-fs"><legend>اهمیت</legend><div class="mx-seg pri" id="mxSPri" role="radiogroup" aria-label="اهمیت">' +
          ['Normal', 'Important', 'Urgent'].map(function (p) { return '<button type="button" role="radio" data-v="' + p + '" class="p-' + p + '">' + ico(p === 'Urgent' ? 'bolt' : p === 'Important' ? 'flag' : 'megaphone', 15) + ' ' + PRI_FA[p] + '</button>'; }).join('') + '</div>' +
          '<label class="mx-chk"><input type="checkbox" id="mxSPin"> سنجاق در بالایِ تابلو</label></fieldset>' +
        '<div class="mx-chips" id="mxSQuick" aria-label="قالب‌هایِ آماده">' + QUICK.map(function (q, i) { return '<button type="button" class="mx-qc" data-i="' + i + '">' + ico('template', 13) + '<span>' + q.t + '</span></button>'; }).join('') + '</div>' +
        '<label class="mx-lab">عنوان (اختیاری)<input class="mx-in" id="mxSTitle" maxlength="120" placeholder="مثلاً: جشنِ پاییزه"></label>' +
        '<label class="mx-lab">متنِ اطلاعیه<textarea class="mx-ta" id="mxSBody" rows="7" maxlength="4000" placeholder="اطلاعیه را بنویسید…" data-autofocus></textarea></label>' +
        '<div class="mx-dst" id="mxSSt" aria-live="polite"></div>' +
        '<div class="mx-sh-act wrap"><button type="button" class="mx-btn" data-x>انصراف</button>' +
          (editing ? '' : '<button type="button" class="mx-btn" id="mxSDraft">' + ico('edit', 16) + ' ذخیره در پیش‌نویس</button><button type="button" class="mx-btn" id="mxSSched">' + ico('clock', 16) + ' <span id="mxSSchedT">زمان‌بندی</span></button>') +
          '<button type="submit" class="mx-btn primary" id="mxSGo">' + ico('send', 16) + ' <span>' + (editing ? 'ذخیره‌یِ تغییرات' : needApproval ? 'ارسال برایِ تأیید' : 'انتشار') + '</span></button></div></form>' +
        '<aside class="mx-spre" aria-label="پیش‌نمایشِ نمای ولی"><div class="mx-prev-l">' + ico('eye', 14) + ' نمای ولی (زنده)</div><div id="mxSPrev"></div><p class="mx-muted sm">اولیا هشدارِ پوش هم دریافت می‌کنند' + '؛ اطلاعیه‌یِ «فوری» با اولویتِ بالا نمایش داده می‌شود.</p></aside></div>',
      onMount: function (el) {
        var $ = function (s) { return el.querySelector(s); };
        function setSeg(sel, val) { el.querySelectorAll(sel + ' button').forEach(function (b) { var on = b.getAttribute('data-v') === val; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); }
        function classOpts() {
          if (teacherClass && teacherClass.classId === 'ALL') return (STATE.classes || []).map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('');
          if (teacherClass) return teacherClass.classId ? '<option value="' + esc(teacherClass.classId) + '">' + esc(teacherClass.className) + '</option>' : '<option value="">کلاسی متصل نیست</option>';
          return H.classOptionsHtml ? H.classOptionsHtml(f.scopeId) : '';
        }
        function drawScopeSel() {
          var wrap = $('#mxSScopeWrap'), sel = $('#mxSScopeId');
          if (f.scope === 'All') { wrap.hidden = true; return est(); }
          wrap.hidden = false;
          if (f.scope === 'Class') { sel.innerHTML = classOpts(); if (!f.scopeId || !sel.querySelector('option[value="' + f.scopeId + '"]')) f.scopeId = sel.value; else sel.value = f.scopeId; est(); }
          else {
            var fill = function (arr) { sel.innerHTML = arr.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.fullName) + '</option>'; }).join('') || '<option value="">دانش‌آموزی نیست</option>'; if (f.scopeId && sel.querySelector('option[value="' + f.scopeId + '"]')) sel.value = f.scopeId; else f.scopeId = sel.value; est(); };
            if (role === 'Teacher') { if (students.length) fill(students); else { sel.innerHTML = '<option>در حال بارگذاری…</option>'; call('getMyClassStudentsForAnnouncement', {}).then(function (r) { students = r.students || []; fill(students); }); } }
            else sel.innerHTML = H.studentOptionsHtml ? H.studentOptionsHtml(f.scopeId) : '', f.scopeId = sel.value, est();
          }
        }
        function scopeLabel() {
          if (f.scope === 'All') return 'همه‌یِ اولیا';
          var sel = $('#mxSScopeId'); var t = sel && sel.selectedOptions && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '';
          return f.scope === 'Class' ? 'اولیایِ ' + t : 'ولیِ ' + t;
        }
        function est() {
          var n;
          if (editing) n = editing.audience;
          else if (f.scope === 'All') n = M.contacts.filter(function (c) { return c.role === 'Parent'; }).length;
          else if (f.scope === 'Class') n = M.contacts.filter(function (c) { return c.role === 'Parent' && String(c.classId) === String(f.scopeId); }).length;
          else n = 1;
          $('#mxSEst').textContent = n || n === 0 ? (n ? 'حدوداً ' + fa(n) + ' ولی این اطلاعیه را دریافت می‌کنند.' : '') : '';
          prev();
        }
        function prev() {
          var a = {
            id: 'preview', authorName: HM.me().fullName || 'شما', authorRole: role, authorRoleLabel: HM.ROLE_FA[role] || '', authorAvatarUrl: '', scope: f.scope, scopeLabel: editing ? editing.scopeLabel : scopeLabel(),
            title: f.title, body: f.body || 'متنِ اطلاعیه این‌جا دیده می‌شود…', priority: f.priority, pinned: f.pinned, status: 'Published', read: true, acked: false, createdAtRaw: Date.now()
          };
          $('#mxSPrev').innerHTML = cardHtml(a, { preview: true, expanded: true });
        }
        var saveT = null;
        function autosave() {
          if (editing) return prev();
          $('#mxSSt').textContent = 'در حال ذخیره…';
          clearTimeout(saveT);
          saveT = setTimeout(function () {
            var empty = !f.title.trim() && !f.body.trim();
            HM.lsSet(draftKey(), empty ? '' : JSON.stringify({ scope: f.scope, scopeId: f.scopeId, title: f.title, body: f.body, priority: f.priority, pinned: f.pinned }));
            var s = byId('mxSSt'); if (s) s.textContent = empty ? '' : 'پیش‌نویس به‌طور خودکار ذخیره شد ✓';
          }, 500);
          prev();
        }
        $('#mxSTitle').value = f.title; $('#mxSBody').value = f.body; $('#mxSPin').checked = f.pinned;
        setSeg('#mxSScope', f.scope); setSeg('#mxSPri', f.priority); drawScopeSel();
        $('#mxSScope').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || editing) return; f.scope = b.getAttribute('data-v'); f.scopeId = ''; setSeg('#mxSScope', f.scope); drawScopeSel(); autosave(); });
        $('#mxSScopeId').addEventListener('change', function () { f.scopeId = this.value; est(); autosave(); });
        $('#mxSPri').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; f.priority = b.getAttribute('data-v'); setSeg('#mxSPri', f.priority); autosave(); });
        $('#mxSPin').addEventListener('change', function () { f.pinned = this.checked; autosave(); });
        $('#mxSTitle').addEventListener('input', function () { f.title = this.value; autosave(); });
        $('#mxSBody').addEventListener('input', function () { f.body = this.value; autosave(); });
        $('#mxSQuick').addEventListener('click', function (e) { var b = e.target.closest('.mx-qc'); if (!b) return; var q = QUICK[+b.getAttribute('data-i')]; if (!f.title) { f.title = q.title; $('#mxSTitle').value = q.title; } $('#mxSBody').value = (f.body ? f.body + '\n' : '') + q.body; f.body = $('#mxSBody').value; autosave(); $('#mxSBody').focus(); });
        var fresh = $('#mxSFresh'); if (fresh) fresh.addEventListener('click', function () { f.title = ''; f.body = ''; f.priority = 'Normal'; f.pinned = false; $('#mxSTitle').value = ''; $('#mxSBody').value = ''; $('#mxSPin').checked = false; setSeg('#mxSPri', 'Normal'); HM.lsSet(draftKey(), ''); fresh.parentNode.remove(); prev(); });
        var sc = $('#mxSSched'); if (sc) sc.addEventListener('click', function () {
          if (f.schedAt) { f.schedAt = 0; $('#mxSSchedT').textContent = 'زمان‌بندی'; return; }
          HM.schedulePicker(0, function (at) { f.schedAt = at; var t = byId('mxSSchedT'); if (t) t.textContent = HM.fmtWhen(at); var g = byId('mxSGo'); if (g) g.querySelector('span').textContent = needApproval ? 'ارسال برایِ تأیید' : 'زمان‌بندیِ انتشار'; });
        });
        function submit(draft) {
          if (!f.body.trim()) { HM.toast('متنِ اطلاعیه را بنویسید.', 'warn'); $('#mxSBody').focus(); return; }
          if (!editing && f.scope !== 'All' && !f.scopeId) { HM.toast('مخاطب را انتخاب کنید.', 'warn'); return; }
          var go = $('#mxSGo'); go.disabled = true;
          var req = editing ? call('updateAnnouncement', { id: editing.id, patch: { title: f.title, body: f.body, priority: f.priority, pinned: f.pinned } }) :
            call('sendAnnouncement', { form: { scope: f.scope, scopeId: f.scopeId, title: f.title, body: f.body, priority: f.priority, pinned: f.pinned, draft: !!draft, scheduledAt: f.schedAt ? new Date(f.schedAt).toISOString() : '' } });
          req.then(function (r) {
            go.disabled = false;
            if (!r.success) return HM.toast(r.message || 'خطا', 'error');
            HM.lsSet(draftKey(), ''); HM.closeSheet();
            if (editing) { HM.undoToast('تغییرات ذخیره شد', function () { call('updateAnnouncement', { id: editing.id, patch: r.previous }).then(function () { HM.reloadBoard(); }); }); }
            else if (r.status === 'Published') HM.undoToast('اطلاعیه منتشر شد', function () { call('deleteAnnouncement', { announcementId: r.id }).then(function () { HM.toast('انتشار پس گرفته شد', 'ok'); HM.reloadBoard(); }); }, 8000);
            else HM.toast(r.message || 'ذخیره شد', 'ok');
            if (!editing) { A.tab = r.status || 'Published'; }
            HM.loadContacts(false, function () { HM.refreshBadges(); });
            if (M.mode !== 'board') HM.setMode('board'); else HM.reloadBoard();
          }).catch(function (e) { go.disabled = false; HM.toast(e.message || 'خطا', 'error'); });
        }
        $('#mxSForm').addEventListener('submit', function (e) { e.preventDefault(); submit(false); });
        var dr = $('#mxSDraft'); if (dr) dr.addEventListener('click', function () { submit(true); });
        $('#mxSBody').addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submit(false); } });
        prev();
      }
    });
    return w;
  };
})();
