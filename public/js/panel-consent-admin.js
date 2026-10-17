/* ==========================================================================
 *  panel-consent-admin.js — «فرم‌های رضایت»: داشبوردِ انطباق (مدیر/مؤسس) و دفترِ ممیزی (مدیر/مؤسس/معلمِ فرم‌هایِ خود)
 *  باید بعد از panel-consent.js لود شود.
 * ========================================================================== */
(function () {
  'use strict';
  var HC = window.HanaConsent; if (!HC) return;
  var fa = HC.fa, esc = HC.esc, ico = HC.ico, call = HC.call;

  /* ------------------------------ انطباق ------------------------------ */
  HC.registerMode('compliance', { label: 'انطباق', icon: 'chart', roles: ['Manager', 'Founder'], render: renderCompliance });
  function barRow(name, pct, sub, tone) {
    return '<div class="cf-brow"><span class="cf-bn">' + esc(name) + '</span><div class="cf-bt" role="img" aria-label="' + fa(pct) + ' درصد"><i class="' + (tone || (pct >= 80 ? 'ok' : pct >= 50 ? 'mid' : 'low')) + '" style="width:' + Math.max(2, pct) + '%"></i></div><b>' + fa(pct) + '٪</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  }
  function renderCompliance(stage) {
    call('getConsentCompliance').then(function (r) {
      if (!r.success) { stage.innerHTML = '<div class="cf-empty">' + esc(r.message || 'خطا') + '</div>'; return; }
      var k = r.kpis; var sigPct = k.parentsTotal ? Math.round((k.parentsTotal - k.parentsNoSignature) / k.parentsTotal * 100) : 100;
      var h = '<div class="cf-comp"><div class="cf-kpis six">' + [
        ['ring', k.completionPct, 'تکمیلِ کلِ پاسخ‌ها', 'gold'], ['n', k.forms, 'فرمِ منتشرشده', 'ink'], ['n', k.signed, 'امضا', 'ok'], ['n', k.declined, 'عدمِ رضایت', 'hot'],
        ['n', k.overdue, 'فرمِ مهلت‌گذشته با پاسخِ ناقص', k.overdue ? 'hot' : 'ink'], ['ring', sigPct, 'والدینِ دارایِ امضایِ ثبت‌شده', sigPct >= 80 ? 'ok' : 'amber']
      ].map(function (x) { return '<div class="cf-kpi t-' + x[3] + '">' + (x[0] === 'ring' ? '<span class="cf-ring" style="--p:' + x[1] + '"><b>' + fa(x[1]) + '٪</b></span>' : '<span class="cf-kn">' + fa(x[1]) + '</span>') + '<span class="cf-kt">' + x[2] + '</span></div>'; }).join('') + '</div>';
      if (k.pendingReview || k.draft) h += '<div class="cf-note amber">' + ico('clock', 15) + '<span>' + (k.pendingReview ? fa(k.pendingReview) + ' فرم منتظرِ تأییدِ شماست. ' : '') + (k.draft ? fa(k.draft) + ' پیش‌نویس در سیستم هست.' : '') + '</span></div>';
      h += '<div class="cf-twocol"><section class="cf-panel"><header><h4>تکمیلِ پاسخ به تفکیکِ کلاس</h4><span>کم‌ترین‌ها اول</span></header>' + (r.byClass.length ? r.byClass.map(function (c) { return barRow(c.name, c.pct, fa(c.done) + ' از ' + fa(c.total)); }).join('') : '<div class="cf-empty sm"><span>داده‌ای نیست</span></div>') + '</section>' +
        '<section class="cf-panel"><header><h4>به تفکیکِ دسته</h4></header>' + (r.byCategory.length ? r.byCategory.map(function (c) { return barRow(c.label, c.pct, fa(c.done) + ' از ' + fa(c.total), 'ink'); }).join('') : '<div class="cf-empty sm"><span>داده‌ای نیست</span></div>') + '</section></div>';
      h += '<div class="cf-twocol"><section class="cf-panel"><header><h4>' + ico('calendar', 16) + 'مهلت گذشته، بی‌پاسخ</h4></header>' + (r.overdue.length ? r.overdue.map(function (o) { return '<div class="cf-item"><div><b>' + esc(o.title) + '</b><span>مهلت: ' + HC.pdate(o.deadline) + '</span></div><span class="cf-dec bad">' + fa(o.pending) + ' بی‌پاسخ</span><button type="button" class="cf-btn sm" data-ext="' + esc(o.formId) + '">+۷ روز</button><button type="button" class="cf-ib sm" data-open="' + esc(o.formId) + '" aria-label="پیگیری">' + ico('eye', 16) + '</button></div>'; }).join('') : '<div class="cf-empty sm">' + ico('check', 24) + '<span>مورد معوقی نیست</span></div>') + '</section>' +
        '<section class="cf-panel"><header><h4>' + ico('bell', 16) + 'والدینِ دیرپاسخ</h4><span>۲ فرمِ بی‌پاسخ یا بیشتر</span></header>' + (r.slow.length ? r.slow.map(function (s) { return '<div class="cf-item"><div><b>' + esc(s.parent) + '</b><span>' + esc(s.children.join('، ')) + '</span></div><span class="cf-dec mute">' + fa(s.pending) + ' فرم</span>' + (s.hasParent ? '' : '<span class="cf-dec bad">بدونِ حساب</span>') + '</div>'; }).join('') : '<div class="cf-empty sm">' + ico('check', 24) + '<span>همه به‌روزند</span></div>') + '</section></div>';
      h += '<section class="cf-panel"><header><h4>' + ico('ban', 16) + 'آخرین عدمِ رضایت‌ها</h4><span>برایِ پیگیریِ تماس</span></header>' + (r.declines.length ? r.declines.map(function (d) { return '<div class="cf-item"><div><b>' + esc(d.studentName) + ' <small>· ' + esc(d.className) + '</small></b><span>' + esc(d.formTitle) + '</span>' + (d.note ? '<q>' + esc(d.note) + '</q>' : '') + '</div><time>' + HC.ago(d.at) + '</time><button type="button" class="cf-ib sm" data-open="' + esc(d.formId) + '" aria-label="مشاهده">' + ico('eye', 16) + '</button></div>'; }).join('') : '<div class="cf-empty sm"><span>عدمِ رضایتی ثبت نشده</span></div>') + '</section></div>';
      stage.innerHTML = '<div id="cfCompWrap">' + h + '</div>';
      stage.firstChild.onclick = function (e) {
        var o = e.target.closest('[data-open]'); if (o) return HC.openRoster(o.getAttribute('data-open'));
        var x = e.target.closest('[data-ext]'); if (x) { HC.extend(x.getAttribute('data-ext'), 7); setTimeout(function () { renderCompliance(stage); }, 600); }
      };
    });
  }

  /* ------------------------------ ممیزی ------------------------------ */
  var A = { action: '', q: '' };
  HC.registerMode('audit', { label: 'دفترِ ممیزی', icon: 'ledger', render: renderAudit });
  var FILTERS = [['', 'همه'], ['Signed', 'امضا'], ['Declined', 'عدمِ رضایت'], ['Retracted', 'پس‌گرفته‌شده'], ['Reminded', 'یادآوری'], ['Published', 'انتشار'], ['Approved', 'تأیید'], ['Deadline', 'مهلت'], ['Deleted', 'حذف']];
  function renderAudit(stage) {
    stage.innerHTML = '<div class="cf-aud"><div class="cf-libbar"><div><h3>دفترِ ممیزی</h3><p>ثبتِ تغییرناپذیرِ هر رویدادِ فرم‌ها: چه کسی، چه زمانی، چه کاری.</p></div></div>' +
      '<div class="cf-libtools"><label class="cf-search">' + ico('search', 17) + '<input type="search" id="cfAq" placeholder="جست‌وجو در نام، فرم یا شرح" value="' + esc(A.q) + '"></label><div class="cf-chips">' + FILTERS.map(function (f) { return '<button type="button" class="cf-chip' + (A.action === f[0] ? ' on' : '') + '" data-af="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div></div>' +
      '<div id="cfAuList"><div class="cf-loading"><i></i><i></i><i></i></div></div></div>';
    stage.querySelector('.cf-chips').onclick = function (e) { var b = e.target.closest('[data-af]'); if (b) { A.action = b.getAttribute('data-af'); renderAudit(stage); } };
    var q = stage.querySelector('#cfAq'), tm; q.oninput = function () { A.q = q.value; clearTimeout(tm); tm = setTimeout(function () { paint(); }, 160); };
    var data = null;
    function paint() {
      var host = document.getElementById('cfAuList'); if (!host || !data) return; var qq = A.q.trim();
      var rows = data.log.filter(function (a) { return !qq || (a.actorName + a.formTitle + a.studentName + a.detail).indexOf(qq) > -1; });
      host.innerHTML = rows.length ? '<ol class="cf-log big">' + rows.map(function (a) { var base = HC.logItem(a); return base.replace('<time>', '<em class="cf-ltitle">' + esc(a.formTitle || '') + '</em><time title="' + esc(HC.pdate(a.at) + ' ' + HC.ptime(a.at)) + '">'); }).join('') + '</ol><p class="cf-hint c">' + fa(rows.length) + ' رویدادِ اخیر از ' + fa(data.total) + '</p>' : '<div class="cf-empty">' + ico('ledger', 32) + '<b>رویدادی یافت نشد</b></div>';
    }
    call('getConsentAudit', { action: A.action || undefined, limit: 200 }).then(function (r) { if (!r.success) { var h = document.getElementById('cfAuList'); if (h) h.innerHTML = '<div class="cf-empty">' + esc(r.message || 'خطا') + '</div>'; return; } data = r; paint(); });
  }
})();
