/* ==========================================================================
 *  panel-messages-admin.js — ابزارهایِ مؤسس/مدیر: صفِ نظارت (تأییدِ اطلاعیه + گزارش‌ها)، تحلیلِ ارتباطات، سیاست‌ها
 *  باید بعد از panel-messages-ann.js لود شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel, HM = window.HanaMsg;
  if (!H || !HM) return;
  var fa = HM.fa, esc = HM.esc, ico = HM.ico, call = HM.call, M = HM.M;
  var ADMIN = ['Manager', 'Founder'];
  function byId(id) { return document.getElementById(id); }

  /* ====================================================================
   *  صفِ نظارت
   * ==================================================================== */
  var Q = { flags: [], pending: [], tab: 'pending', loaded: false };
  HM.registerMode('mod', {
    label: 'نظارت', icon: 'shield', order: 30, roles: ADMIN,
    badge: function () { return (M.meta.pendingApprovals || 0) + (M.meta.openFlags || 0); },
    render: function (host) {
      host.innerHTML = '<div class="mx-mod" id="mxMod"><div class="mx-loading"><i></i><i></i><i></i></div></div>';
      loadMod();
    }
  });
  function loadMod() {
    call('getModerationQueue', {}).then(function (r) {
      var host = byId('mxMod'); if (!host) return;
      if (!r.success) { host.innerHTML = H.emptyState('shield', 'دسترسی ندارید', r.message || ''); return; }
      Q.flags = r.flags || []; Q.pending = r.pending || []; Q.loaded = true;
      M.meta.pendingApprovals = Q.pending.length; M.meta.openFlags = Q.flags.filter(function (f) { return f.status === 'Open'; }).length;
      HM.refreshBadges(); drawMod();
    }).catch(function (e) { var h = byId('mxMod'); if (h) h.innerHTML = H.emptyState('shield', 'خطا در ارتباط', e.message || ''); });
  }
  HM.reloadMod = function () { if (byId('mxMod')) loadMod(); };

  function flagCard(f) {
    var open = f.status === 'Open';
    var h = '<article class="mx-fc st-' + f.status + '" data-id="' + esc(f.id) + '"><header><span class="mx-fic">' + ico('flag', 18) + '</span><div><b>' + esc(f.reporter) + ' <em>(' + esc(HM.ROLE_FA[f.reporterRole] || '') + ')</em></b><time>' + esc(HM.fmtWhen(new Date(f.createdAt).getTime())) + '</time></div>' +
      '<span class="mx-st2 s-' + (open ? 'Pending' : 'Published') + '">' + (open ? 'باز' : f.resolution === 'dismiss' ? 'ردشده' : f.resolution === 'remove' ? 'حذف شد' : 'تذکر داده شد') + '</span></header>' +
      '<p class="mx-reason"><b>دلیل:</b> ' + esc(f.reason) + '</p>';
    if (f.target) h += '<p class="mx-tgt">' + (f.messageId ? 'پیامِ ' : 'اطلاعیه‌یِ ') + '<b>' + esc(f.target.from) + '</b> (' + esc(HM.ROLE_FA[f.target.fromRole] || '') + ')' + (f.target.to ? ' به ' + esc(f.target.to) : '') + '</p>';
    if (f.context && f.context.length) h += '<div class="mx-ctxbox" aria-label="متنِ پیام‌هایِ اطراف">' + f.context.map(function (m) { return '<div class="mx-cm' + (m.flagged ? ' flagged' : '') + '"><b>' + esc(m.from) + '</b><span>' + esc(m.body) + '</span></div>'; }).join('') + '</div>';
    h += '<footer>' + (open ? '<button type="button" class="mx-btn sm" data-fa="dismiss">' + ico('check', 15) + ' ردِ گزارش</button><button type="button" class="mx-btn sm" data-fa="warn">' + ico('bell', 15) + ' تذکر به نویسنده</button><button type="button" class="mx-btn sm danger" data-fa="remove">' + ico('trash', 15) + ' حذفِ مورد</button>'
      : '<span class="mx-muted sm">توسطِ ' + esc(f.resolvedBy || '') + '</span><button type="button" class="mx-btn sm" data-fa="reopen">' + ico('undo', 15) + ' بازگشایی</button>') + '</footer></article>';
    return h;
  }
  function drawMod() {
    var host = byId('mxMod'); if (!host) return;
    var openF = Q.flags.filter(function (f) { return f.status === 'Open'; }), closedF = Q.flags.filter(function (f) { return f.status !== 'Open'; });
    var tabs = [['pending', 'اطلاعیه‌هایِ در انتظارِ تأیید', 'megaphone', Q.pending.length], ['flags', 'گزارش‌ها', 'flag', openF.length], ['closed', 'بسته‌شده‌ها', 'archive', closedF.length]];
    var body;
    if (Q.tab === 'pending') body = Q.pending.length ? '<div class="mx-grid">' + Q.pending.map(function (a) { return HM.annCard(Object.assign({ audience: 0 }, a)); }).join('') + '</div>' : calm('هیچ اطلاعیه‌ای منتظرِ تأیید نیست.');
    else if (Q.tab === 'flags') body = openF.length ? '<div class="mx-grid">' + openF.map(flagCard).join('') + '</div>' : calm('گزارشِ بازی وجود ندارد؛ فضا آرام است.');
    else body = closedF.length ? '<div class="mx-grid">' + closedF.map(flagCard).join('') + '</div>' : calm('هنوز گزارشی بسته نشده است.');
    host.innerHTML = '<div class="mx-strip" role="tablist" aria-label="صفِ نظارت">' + tabs.map(function (t) {
      return '<button type="button" role="tab" class="mx-sx' + (Q.tab === t[0] ? ' on' : '') + (t[0] !== 'closed' && t[3] ? ' hot' : '') + '" data-mt="' + t[0] + '" aria-selected="' + (Q.tab === t[0]) + '">' + ico(t[2], 17) + '<span>' + t[1] + '</span><b>' + fa(t[3]) + '</b></button>';
    }).join('') + '</div>' + body;
    host.onclick = function (e) {
      var t = e.target.closest('[data-mt]'); if (t) { Q.tab = t.getAttribute('data-mt'); return drawMod(); }
      var fb = e.target.closest('[data-fa]'); if (fb) { var card = fb.closest('.mx-fc'); return flagAct(card.getAttribute('data-id'), fb.getAttribute('data-fa')); }
      var ab = e.target.closest('[data-a]'); if (!ab) return;
      var card2 = ab.closest('.mx-ac'); var a = Q.pending.filter(function (x) { return x.id === card2.getAttribute('data-id'); })[0]; if (!a) return;
      var k = ab.getAttribute('data-a');
      if (k === 'approve') HM.reviewAnnouncement(a, 'approve', '', loadMod);
      else if (k === 'reject') HM.ask({ title: 'بازگشت به نویسنده', sub: 'دلیل را بنویسید.', input: 'مثلاً: تاریخ را مشخص کنید', required: true, ok: 'بازگشت' }).then(function (n) { if (n) HM.reviewAnnouncement(a, 'reject', n, loadMod); });
      else if (k === 'exp') { var p = card2.querySelector('.mx-acx'); p.classList.toggle('open'); }
      else if (k === 'edit') HM.openStudio({ edit: a });
    };
  }
  function calm(t) { return '<div class="mx-empty">' + ico('sparkle', 36) + '<b>' + t + '</b><span>اینجا هر چیزی که نیاز به تصمیمِ شما باشد جمع می‌شود.</span></div>'; }
  function flagAct(id, action) {
    var f = Q.flags.filter(function (x) { return x.id === id; })[0]; if (!f) return;
    function run(note) {
      call('resolveFlag', { id: id, action: action, note: note || '' }).then(function (r) {
        if (!r.success) return HM.toast(r.message || 'خطا', 'error');
        var lbl = { dismiss: 'گزارش رد شد', remove: 'مورد حذف شد', warn: 'تذکر فرستاده شد', reopen: 'گزارش دوباره باز شد' }[action];
        if (action !== 'reopen') HM.undoToast(lbl, function () { call('resolveFlag', { id: id, action: 'reopen' }).then(function () { loadMod(); }); });
        else HM.toast(lbl, 'ok');
        loadMod(); HM.loadContacts(false, function () { HM.refreshBadges(); });
      });
    }
    if (action === 'warn') HM.ask({ title: 'تذکر به نویسنده', sub: 'پیامِ مدیریت به‌صورتِ خصوصی برایش فرستاده می‌شود.', input: 'متنِ تذکر (اختیاری)', ok: 'ارسالِ تذکر' }).then(function (v) { if (v !== null) run(v === true ? '' : v); });
    else if (action === 'remove') HM.ask({ title: 'حذفِ مورد', text: 'پیام/اطلاعیه برایِ همه حذف می‌شود، اما می‌توانید با «بازگشایی» برگردانید.', ok: 'حذف', danger: true }).then(function (v) { if (v) run(); });
    else run();
  }

  /* ====================================================================
   *  تحلیل
   * ==================================================================== */
  var S = { days: 14, data: null };
  HM.registerMode('stats', {
    label: 'تحلیل', icon: 'chart', order: 40, roles: ADMIN,
    render: function (host) {
      host.innerHTML = '<div class="mx-stats" id="mxStats"><div class="mx-loading"><i></i><i></i><i></i></div></div>';
      loadStats();
    }
  });
  function loadStats() {
    call('getMessagingAnalytics', { days: S.days }).then(function (r) {
      var host = byId('mxStats'); if (!host) return;
      if (!r.success) { host.innerHTML = H.emptyState('chart', 'دسترسی ندارید', r.message || ''); return; }
      S.data = r; drawStats();
    }).catch(function (e) { var h = byId('mxStats'); if (h) h.innerHTML = H.emptyState('chart', 'خطا', e.message || ''); });
  }
  function minFa(m) { if (m == null) return '—'; if (m < 60) return fa(m) + ' دقیقه'; var h = Math.round(m / 6) / 10; return fa(h) + ' ساعت'; }
  function drawStats() {
    var host = byId('mxStats'), d = S.data; if (!host || !d) return;
    var t = d.totals;
    var kp = [
      ['پیام‌ها در ' + fa(d.days) + ' روز', fa(t.dm), 'chat', ''],
      ['نخواندهٔ معوق', fa(t.unreadBacklog), 'mail', t.unreadBacklog > 20 ? 'warn' : ''],
      ['میانگینِ زمانِ پاسخِ معلم', minFa(t.avgRespMin), 'clock', t.avgRespMin != null && t.avgRespMin > 360 ? 'warn' : ''],
      ['منتظرِ بیش از ۲۴ ساعت', fa(t.waiting24), 'reply', t.waiting24 ? 'hot' : 'good'],
      ['اطلاعیه‌ها', fa(t.announcements), 'megaphone', ''],
      ['میانگینِ دیده‌شدنِ اطلاعیه', t.readRate == null ? '—' : fa(t.readRate) + '٪', 'eye', t.readRate != null && t.readRate < 50 ? 'warn' : '']
    ];
    var max = Math.max.apply(null, d.daily.map(function (x) { return x.dm; }).concat([1]));
    var W = 640, Hh = 150, bw = W / d.daily.length;
    var bars = d.daily.map(function (x, i) {
      var h = Math.round(x.dm / max * (Hh - 24));
      return '<g><rect x="' + (i * bw + bw * 0.18) + '" y="' + (Hh - 18 - h) + '" width="' + (bw * 0.64) + '" height="' + Math.max(h, 2) + '" rx="4" class="bar"><title>' + fa(x.dm) + ' پیام</title></rect>' +
        (x.ann ? '<circle cx="' + (i * bw + bw / 2) + '" cy="' + (Hh - 22 - h - 6) + '" r="4" class="dot"><title>' + fa(x.ann) + ' اطلاعیه</title></circle>' : '') + '</g>';
    }).join('');
    var hmax = Math.max.apply(null, d.hours.concat([1]));
    var hrs = d.hours.map(function (n, i) { return '<i style="height:' + Math.max(4, Math.round(n / hmax * 100)) + '%" title="ساعت ' + fa(i) + ': ' + fa(n) + ' پیام" class="' + (n === hmax && n ? 'peak' : '') + '"></i>'; }).join('');
    host.innerHTML =
      '<div class="mx-sbar"><h3>' + ico('chart', 20) + ' نبضِ ارتباطات</h3><div class="mx-seg" role="radiogroup" aria-label="بازه">' + [7, 14, 30].map(function (n) { return '<button type="button" role="radio" aria-checked="' + (S.days === n) + '" class="' + (S.days === n ? 'on' : '') + '" data-d="' + n + '">' + fa(n) + ' روز</button>'; }).join('') + '</div></div>' +
      '<div class="mx-kpis six">' + kp.map(function (k) { return '<div class="mx-kpi ' + k[3] + '"><span>' + ico(k[2], 15) + ' ' + k[0] + '</span><b>' + k[1] + '</b></div>'; }).join('') + '</div>' +
      '<div class="mx-sgrid"><section class="mx-card wide"><h4>پیام‌هایِ روزانه <em>● اطلاعیه</em></h4><svg viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="نمودارِ تعدادِ پیام‌ها در ' + fa(d.days) + ' روزِ اخیر" preserveAspectRatio="none">' + bars + '</svg>' +
        '<div class="mx-axis"><span>' + esc(new Date(d.daily[0].ts).toLocaleDateString('fa-IR', { month: 'short', day: 'numeric' })) + '</span><span>امروز</span></div></section>' +
      '<section class="mx-card"><h4>ساعت‌هایِ پرتراکم</h4><div class="mx-hours" role="img" aria-label="توزیعِ پیام‌ها در ساعت‌هایِ شبانه‌روز">' + hrs + '</div><div class="mx-axis"><span>' + fa('0') + '</span><span>' + fa('12') + '</span><span>' + fa('23') + '</span></div></section>' +
      '<section class="mx-card"><h4>' + ico('reply', 16) + ' منتظرِ پاسخ بیش از ۲۴ ساعت</h4>' + (d.waiting.length ? '<ul class="mx-wlist">' + d.waiting.map(function (w) {
        return '<li><div><b>' + esc(w.parent) + '</b><span>منتظرِ ' + esc(w.teacher) + '</span></div><em>' + fa(w.hours >= 48 ? Math.round(w.hours / 24) + ' روز' : w.hours + ' ساعت') + '</em><button type="button" class="mx-btn sm" data-nudge="' + esc(w.teacherId) + '" data-p="' + esc(w.parent) + '" data-h="' + w.hours + '">' + ico('bell', 14) + ' یادآوری</button></li>';
      }).join('') + '</ul>' : '<p class="mx-muted calmline">' + ico('sparkle', 16) + ' همه پاسخ گرفته‌اند.</p>') + '</section>' +
      '<section class="mx-card wide"><h4>' + ico('users', 16) + ' عملکردِ معلمان</h4>' + (d.teachers.length ? '<div class="mx-tablewrap"><table class="mx-table"><thead><tr><th>معلم</th><th>دریافتی از اولیا</th><th>ارسالی</th><th>میانگینِ پاسخ</th><th>منتظر</th></tr></thead><tbody>' + d.teachers.map(function (x) {
        return '<tr><td><b>' + esc(x.name) + '</b></td><td>' + fa(x.received) + '</td><td>' + fa(x.sent) + '</td><td>' + minFa(x.avgRespMin) + '</td><td>' + (x.waiting ? '<span class="mx-ptag p-Urgent">' + fa(x.waiting) + '</span>' : '<span class="mx-muted">—</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="mx-muted">هنوز گفتگوی ولی↔معلم ثبت نشده است.</p>') + '</section>' +
      '<section class="mx-card wide"><h4>' + ico('megaphone', 16) + ' دیده‌شدنِ اطلاعیه‌ها</h4>' + (d.announcements.length ? '<ul class="mx-alist">' + d.announcements.map(function (a) {
        var p = a.audience ? Math.round(a.read / a.audience * 100) : 0;
        return '<li><div class="mx-at"><b>' + esc(a.title) + '</b><span>' + esc(a.scopeLabel) + '</span></div><div class="mx-bar"><i style="width:' + p + '%" class="' + (p < 50 ? 'lo' : '') + '"></i></div><em>' + fa(a.read) + '/' + fa(a.audience) + '</em></li>';
      }).join('') + '</ul>' : '<p class="mx-muted">اطلاعیه‌ای در این بازه منتشر نشده.</p>') + '</section></div>';
    host.onclick = function (e) {
      var dd = e.target.closest('[data-d]'); if (dd) { S.days = +dd.getAttribute('data-d'); host.innerHTML = '<div class="mx-loading"><i></i><i></i><i></i></div>'; return loadStats(); }
      var n = e.target.closest('[data-nudge]'); if (n) {
        var tid = n.getAttribute('data-nudge'), who = n.getAttribute('data-p'), hrsN = n.getAttribute('data-h');
        n.disabled = true;
        call('sendDirectMessage', { toUserId: tid, body: 'یادآوری: ' + who + ' بیش از ' + (hrsN >= 48 ? Math.round(hrsN / 24) + ' روز' : hrsN + ' ساعت') + ' است منتظرِ پاسخ شماست. لطفاً در اولین فرصت پاسخ دهید 🙏', priority: 'Important' }).then(function (r) {
          if (!r.success) { n.disabled = false; return HM.toast(r.message || 'خطا', 'error'); }
          HM.undoToast('یادآوری برایِ معلم فرستاده شد', function () { call('deleteDirectMessage', { messageId: r.message.id }); n.disabled = false; });
        });
      }
    };
  }

  /* ====================================================================
   *  سیاست‌ها
   * ==================================================================== */
  HM.registerMode('policy', {
    label: 'سیاست‌ها', icon: 'sliders', order: 50, roles: ADMIN,
    render: function (host) {
      host.innerHTML = '<div class="mx-policy" id="mxPolicy"><div class="mx-loading"><i></i><i></i><i></i></div></div>';
      call('getMessagePolicy', {}).then(function (r) { if (r.success) { M.meta.policy = r.policy; drawPolicy(); } });
    }
  });
  function drawPolicy() {
    var host = byId('mxPolicy'); if (!host) return;
    var p = M.meta.policy || {};
    function sw(id, on, title, sub, icn) {
      return '<label class="mx-sw" for="' + id + '"><span class="mx-swi">' + ico(icn, 20) + '</span><span class="mx-swt"><b>' + title + '</b><em>' + sub + '</em></span><input type="checkbox" role="switch" id="' + id + '"' + (on ? ' checked' : '') + '><i class="mx-knob" aria-hidden="true"></i></label>';
    }
    host.innerHTML = '<div class="mx-pgrid"><section class="mx-card"><h4>' + ico('shield', 17) + ' تأیید و دسترسی</h4>' +
      sw('mxPolA', p.teacherAnnounceApproval, 'تأییدِ اطلاعیه‌هایِ معلم', 'اطلاعیه‌یِ معلم پیش از انتشار در صفِ نظارت می‌نشیند.', 'megaphone') +
      sw('mxPolP', p.parentToTeacher !== false, 'پیامِ اولیا به معلم', 'اگر خاموش شود، اولیا فقط به مدیریت پیام می‌دهند.', 'chat') + '</section>' +
      '<section class="mx-card"><h4>' + ico('moon', 17) + ' ساعتِ آرامشِ اولیا</h4><p class="mx-muted sm">در این بازه، به کادر پیشنهادِ «ارسال برایِ صبح» نشان داده می‌شود.</p><div class="mx-trow"><label class="mx-lab">از<input type="time" class="mx-in" id="mxPolQs" value="' + esc(p.quietStart || '21:00') + '"></label><label class="mx-lab">تا<input type="time" class="mx-in" id="mxPolQe" value="' + esc(p.quietEnd || '07:00') + '"></label></div></section>' +
      '<section class="mx-card"><h4>' + ico('edit', 17) + ' محدودیتِ طولِ پیام</h4><label class="mx-lab">حداکثر نویسه<input type="number" class="mx-in" id="mxPolL" min="200" max="5000" step="100" value="' + esc(p.maxLen || 2000) + '"></label></section>' +
      '<section class="mx-card"><h4>' + ico('template', 17) + ' قالب‌هایِ مشترک</h4><p class="mx-muted sm">قالب‌هایی که برایِ همه‌یِ همکاران قابلِ استفاده‌اند.</p><button type="button" class="mx-btn" id="mxPolT">' + ico('template', 16) + ' مدیریتِ قالب‌ها</button></section></div>';
    function save(patch, label) {
      var prev = Object.assign({}, M.meta.policy);
      call('saveMessagePolicy', { patch: patch }).then(function (r) {
        if (!r.success) { HM.toast(r.message || 'خطا', 'error'); return drawPolicy(); }
        M.meta.policy = r.policy;
        HM.undoToast(label + ' ذخیره شد', function () { call('saveMessagePolicy', { patch: prev }).then(function (x) { if (x.success) { M.meta.policy = x.policy; drawPolicy(); } }); }, 5000);
      });
    }
    byId('mxPolA').addEventListener('change', function () { save({ teacherAnnounceApproval: this.checked }, 'تأییدِ اطلاعیه'); });
    byId('mxPolP').addEventListener('change', function () { save({ parentToTeacher: this.checked }, 'دسترسیِ اولیا'); });
    byId('mxPolQs').addEventListener('change', function () { save({ quietStart: this.value }, 'ساعتِ آرامش'); });
    byId('mxPolQe').addEventListener('change', function () { save({ quietEnd: this.value }, 'ساعتِ آرامش'); });
    byId('mxPolL').addEventListener('change', function () { save({ maxLen: this.value }, 'محدودیتِ طول'); });
    byId('mxPolT').addEventListener('click', function () { HM.openTemplates(); });
  }
})();
