/* ==========================================================================
 *  panel-consent-parent.js — «فرم‌های رضایت» نقشِ ولی: صندوقِ شخصی، امضایِ تک‌ضربه (خواندن ← بندها ← امضا)، پس‌گرفتنِ پاسخ، تاریخچه
 *  باید بعد از panel-consent.js لود شود.
 * ========================================================================== */
(function () {
  'use strict';
  var HC = window.HanaConsent; if (!HC) return;
  var H = window.HanaPanel, fa = HC.fa, esc = HC.esc, ico = HC.ico, byId = HC.byId, call = HC.call, toast = HC.toast;
  var PP = { data: null, tab: 'todo', child: '', view: null };
  var STATE_TXT = { todo: 'نیازمندِ امضا', urgent: 'فوری', signed: 'امضا شده', declined: 'عدمِ رضایت', expired: 'مهلت گذشته' };

  HC.mountParent = function (view) { PP.view = view; PP.tab = 'todo'; PP.child = ''; load(true); };
  function load(first) {
    call('getMyConsentFormsPro').then(function (r) {
      var root = byId('cfRoot');
      if (!r || !r.success || !Array.isArray(r.forms) || !Array.isArray(r.children)) { r = { success: false, message: (r && r.message) || 'پاسخِ سرور ناقص بود' }; }
      if (!r.success) { if (root) root.innerHTML = '<div class="cf-empty">' + ico('alert', 30) + '<b>' + esc(r.message || 'بارگذاری انجام نشد') + '</b><button type="button" class="cf-btn" id="cfRetryP">تلاش دوباره</button></div>'; var b = byId('cfRetryP'); if (b) b.onclick = function () { load(true); }; return; }
      PP.data = r; draw(); try { H.refreshNavBadges(); } catch (e) { /* ignore */ }
    });
  }
  HC.reloadParent = function () { load(false); };

  function list() {
    var d = PP.data; return d.forms.filter(function (f) { return !PP.child || String(f.studentId) === String(PP.child); });
  }
  function isTodo(f) { return f.decision === 'Pending' && f.cardState !== 'expired'; }

  function draw() {
    var root = byId('cfRoot'); if (!root || !PP.data) return; var d = PP.data, all = list();
    var todo = all.filter(isTodo), done = all.filter(function (f) { return f.decision !== 'Pending' || f.cardState === 'expired'; });
    var total = all.filter(function (f) { return f.cardState !== 'expired' || f.decision !== 'Pending'; }).length, answered = all.filter(function (f) { return f.decision !== 'Pending'; }).length;
    var pct = total ? Math.round(answered / total * 100) : 100;
    var h = '<header class="cf-ptop"><div class="cf-brand"><span class="cf-logo">' + ico('seal', 26) + '</span><div><h2>فرم‌های رضایت</h2><p>' + (todo.length ? fa(todo.length) + ' فرم منتظرِ پاسخِ شماست' : 'همه‌یِ فرم‌ها پاسخ داده شده است') + '</p></div></div>' +
      '<div class="cf-phero ' + (todo.length ? 'has' : 'clear') + '"><span class="cf-ring lg" style="--p:' + pct + '"><b>' + fa(pct) + '٪</b></span><div><b>' + (todo.length ? 'چند قدم تا تکمیل' : 'عالی! همه‌چیز مرتب است') + '</b><span>' + fa(answered) + ' از ' + fa(total) + ' فرم پاسخ داده شده</span></div></div></header>';
    if (!d.hasSignature) h += '<div class="cf-sigbanner">' + ico('sig', 22) + '<div><b>امضایِ خود را یک‌بار ثبت کنید</b><span>بعد از آن، امضایِ هر فرم فقط یک ضربه است.</span></div><button type="button" class="cf-btn gold" id="cfSigSetup">ثبتِ امضا</button></div>';
    if (d.children.length > 1) h += '<div class="cf-chips kids" role="group" aria-label="فرزند"><button type="button" class="cf-chip' + (!PP.child ? ' on' : '') + '" data-kid="">همه‌یِ فرزندان</button>' + d.children.map(function (c) { return '<button type="button" class="cf-chip' + (PP.child === c.id ? ' on' : '') + '" data-kid="' + esc(c.id) + '">' + ico('user', 14) + esc(c.name) + '</button>'; }).join('') + '</div>';
    h += '<nav class="cf-ptabs" role="tablist">' + [['todo', 'نیازمندِ اقدام', todo.length], ['done', 'پاسخ‌داده‌شده', done.length], ['history', 'تاریخچه', null]].map(function (t) { return '<button type="button" role="tab" class="' + (PP.tab === t[0] ? 'on' : '') + '" data-tab="' + t[0] + '" aria-selected="' + (PP.tab === t[0]) + '">' + t[1] + (t[2] != null ? ' <b>' + fa(t[2]) + '</b>' : '') + '</button>'; }).join('') + '</nav>';
    if (PP.tab === 'todo') {
      var hot = todo.filter(function (f) { return f.cardState === 'urgent'; });
      if (hot.length) h += '<section class="cf-hot"><h4>' + ico('alert', 16) + 'مهلتِ این‌ها رو به پایان است</h4><div class="cf-snap">' + hot.map(pcard).join('') + '</div></section>';
      var rest = todo.filter(function (f) { return f.cardState !== 'urgent'; });
      h += '<div class="cf-pgrid">' + (rest.length ? rest.map(pcard).join('') : (hot.length ? '' : '<div class="cf-empty">' + ico('seal', 36) + '<b>فرمِ بی‌پاسخی ندارید</b><span>هر فرمِ تازه‌ای که مؤسسه بفرستد همین‌جا و با اعلان به شما می‌رسد.</span></div>')) + '</div>';
    } else if (PP.tab === 'done') {
      h += '<div class="cf-pgrid">' + (done.length ? done.map(pcard).join('') : '<div class="cf-empty">' + ico('doc', 32) + '<b>هنوز پاسخی ثبت نشده</b></div>') + '</div>';
    } else {
      var hist = all.filter(function (f) { return f.decision !== 'Pending' && f.signedAt; }).sort(function (a, b) { return a.signedAt < b.signedAt ? 1 : -1; });
      h += hist.length ? '<ol class="cf-timeline">' + hist.map(function (f) { return '<li class="' + (f.decision === 'Signed' ? 'ok' : 'bad') + '"><i></i><div><b>' + esc(f.title) + '</b><span>' + esc(f.studentName) + ' · ' + (f.decision === 'Signed' ? 'امضا شد' : 'عدمِ رضایت ثبت شد') + '</span></div><time>' + HC.pdate(f.signedAt) + '<small>' + HC.ptime(f.signedAt) + '</small></time><button type="button" class="cf-ib sm" data-open="' + esc(f.id) + '|' + esc(f.studentId) + '" aria-label="مشاهده">' + ico('eye', 16) + '</button></li>'; }).join('') + '</ol>' : '<div class="cf-empty">' + ico('clock', 32) + '<b>تاریخچه‌ای وجود ندارد</b></div>';
    }
    root.innerHTML = h;
    root.onclick = function (e) {
      var k = e.target.closest('[data-kid]'); if (k) { PP.child = k.getAttribute('data-kid'); draw(); return; }
      var t = e.target.closest('[data-tab]'); if (t) { PP.tab = t.getAttribute('data-tab'); draw(); return; }
      var o = e.target.closest('[data-open]'); if (o) { var p = o.getAttribute('data-open').split('|'); openSign(p[0], p[1]); return; }
      if (e.target.closest('#cfSigSetup')) openSigSetup();
    };
  }
  function pcard(f) {
    var st = f.cardState; var due = f.deadline ? '<span class="cf-due tone-' + HC.dueTone(f.daysLeft, true) + '">' + ico('calendar', 13) + ' ' + (f.decision === 'Pending' ? HC.leftLabel(f.daysLeft, true) : HC.pshort(f.deadline)) + '</span>' : '';
    return '<article class="cf-card pcard st-' + (st === 'signed' ? 'completed' : st === 'declined' ? 'rejected' : st === 'expired' ? 'expired' : 'active') + (st === 'urgent' ? ' urgent' : '') + '" cat="' + f.category + '">' +
      '<span class="cf-spine"></span><header class="cf-ch"><span class="cf-cat">' + ico(HC.CAT_ICO[f.category], 14) + esc(f.categoryLabel) + '</span><span class="cf-stamp s-' + (st === 'signed' ? 'completed' : st === 'declined' ? 'rejected' : st === 'expired' ? 'expired' : st === 'urgent' ? 'rejected' : 'active') + '">' + STATE_TXT[st] + '</span></header>' +
      '<button type="button" class="cf-title" data-open="' + esc(f.id) + '|' + esc(f.studentId) + '">' + esc(f.title) + '</button>' +
      '<p class="cf-scope">' + ico('user', 14) + '<span>' + esc(f.studentName) + '</span><em>· ' + esc(f.className) + '</em></p>' +
      '<p class="cf-excerpt">' + esc(f.preview) + '…</p>' +
      '<footer class="cf-cf">' + due + (f.clauseCount ? '<span class="cf-due tone-none">' + ico('list', 13) + ' ' + fa(f.clauseCount) + ' بند</span>' : '') + '<span class="cf-acts">' +
      (f.decision === 'Pending' && st !== 'expired' ? '<button type="button" class="cf-btn gold" data-open="' + esc(f.id) + '|' + esc(f.studentId) + '">' + ico('pen', 15) + 'مطالعه و امضا</button>' : '<button type="button" class="cf-btn sm" data-open="' + esc(f.id) + '|' + esc(f.studentId) + '">مشاهده</button>') + '</span></footer></article>';
  }

  /* ------------------------------ پدِ امضا ------------------------------ */
  function padHtml() { return '<div class="cf-pad"><canvas id="cfPad" width="640" height="220" aria-label="محلِ امضا با انگشت یا ماوس"></canvas><span class="cf-padhint" id="cfPadH">اینجا امضا کنید</span><button type="button" class="cf-btn sm" id="cfPadClr">' + ico('undo', 14) + 'پاک‌کردن</button></div>'; }
  function wirePad(root) {
    var cv = root.querySelector('#cfPad'); if (!cv) return null; var ctx = cv.getContext('2d'), drawing = false, dirty = false, lx = 0, ly = 0;
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#17233C';
    function pos(e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }
    cv.addEventListener('pointerdown', function (e) { e.preventDefault(); drawing = true; var p = pos(e); lx = p[0]; ly = p[1]; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } ctx.beginPath(); ctx.arc(lx, ly, 1.6, 0, 7); ctx.fillStyle = '#17233C'; ctx.fill(); dirty = true; var h = root.querySelector('#cfPadH'); if (h) h.hidden = true; if (api.onChange) api.onChange(); });
    cv.addEventListener('pointermove', function (e) { if (!drawing) return; e.preventDefault(); var p = pos(e); ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(p[0], p[1]); ctx.stroke(); lx = p[0]; ly = p[1]; });
    function up() { drawing = false; } cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', up);
    var api = {
      isEmpty: function () { return !dirty; }, onChange: null,
      data: function () { return cv.toDataURL('image/png').split(',')[1]; },
      clear: function () { ctx.clearRect(0, 0, cv.width, cv.height); dirty = false; var h = root.querySelector('#cfPadH'); if (h) h.hidden = false; if (api.onChange) api.onChange(); }
    };
    root.querySelector('#cfPadClr').addEventListener('click', api.clear); void dark; return api;
  }
  function openSigSetup() {
    HC.openSheet({ title: 'ثبتِ امضایِ من', sub: 'این امضا فقط زیرِ فرم‌هایی که خودتان تأیید می‌کنید قرار می‌گیرد.', body: padHtml() + '<div class="cf-sh-act"><button type="button" class="cf-btn" data-x>بعداً</button><button type="button" class="cf-btn gold" id="cfPadSave">' + ico('check', 16) + 'ذخیره‌یِ امضا</button></div>',
      onMount: function (w) {
        var pad = wirePad(w);
        w.querySelector('#cfPadSave').addEventListener('click', function () {
          if (pad.isEmpty()) return toast('ابتدا امضا کنید.', 'warn'); var b = this; b.disabled = true;
          H.api('signatures', 'saveMySignature', { base64Data: pad.data(), mimeType: 'image/png' }).then(function (r) { b.disabled = false; if (!r || !r.success) return HC.fail(r); HC.closeSheet(); toast('امضا ذخیره شد.'); HC.reloadParent(); });
        });
      } });
  }

  /* ------------------------------ برگهٔ امضا ------------------------------ */
  var G = null;
  function openSign(formId, studentId) {
    G = { formId: formId, studentId: studentId, read: false, acks: {}, sibs: {}, newSig: false, declineMode: false, data: null };
    HC.openSheet({ title: 'فرمِ رضایت', wide: true, cls: 'cf-signwrap', body: '<div class="cf-loading"><i></i><i></i><i></i></div>' });
    call('getConsentDetailPro', { formId: formId, studentId: studentId }).then(function (r) {
      if (!r.success) { HC.closeSheet(); return HC.fail(r); } G.d = r; paintSign();
    });
  }
  function paintSign() {
    var w = HC.sheetEl(); if (!w) return; var d = G.d, f = d.form; var pending = d.decision === 'Pending';
    var t = w.querySelector('#cfShT'); if (t) t.textContent = f.categoryLabel;
    var h = '<article class="cf-paper sign"><div class="cf-pseal">' + ico('seal', 28) + '</div><h4>' + esc(f.title) + '</h4>' +
      '<div class="cf-pmetaRow"><span class="cf-scope">' + ico('user', 14) + '<span>' + esc(d.child.name) + '</span><em>· ' + esc(d.child.className) + '</em></span>' +
      (f.deadline ? '<span class="cf-due tone-' + HC.dueTone(f.daysLeft, true) + '">' + ico('calendar', 13) + ' ' + (pending ? HC.leftLabel(f.daysLeft, true) : HC.pdate(f.deadline)) + '</span>' : '') + '</div>';
    if (!pending) {
      h += '<div class="cf-result ' + (d.decision === 'Signed' ? 'ok' : 'bad') + '">' + ico(d.decision === 'Signed' ? 'check' : 'close', 22) + '<div><b>' + (d.decision === 'Signed' ? 'شما این فرم را امضا کرده‌اید' : 'عدمِ رضایتِ شما ثبت شده است') + '</b><span>' + HC.pdate(d.signedAt) + ' · ' + HC.ptime(d.signedAt) + '</span></div></div>';
    } else if (!d.canRespond) h += '<div class="cf-result bad">' + ico('calendar', 22) + '<div><b>مهلتِ پاسخ به پایان رسیده است</b><span>برایِ تمدید با مؤسسه تماس بگیرید.</span></div></div>';
    h += '<div class="cf-readbox" id="cfRead" tabindex="0" aria-label="متنِ فرم"><div class="cf-ptext">' + esc(f.bodyText).replace(/\n/g, '<br>') + '</div></div>';
    if (pending && d.canRespond) h += '<div class="cf-readbar" id="cfReadBar"><i></i><span id="cfReadT">متن را تا انتها بخوانید</span><button type="button" class="cf-link" id="cfReadEnd">پرش به پایان</button></div>';
    if (f.clauses && f.clauses.length) {
      h += '<fieldset class="cf-ackset"' + (pending && d.canRespond ? '' : ' disabled') + '><legend>بندهایِ تأیید</legend>' + f.clauses.map(function (c, i) { var on = pending ? !!G.acks[i] : d.acks.indexOf(i) > -1; return '<label class="cf-ack' + (on ? ' on' : '') + '"><input type="checkbox" data-ack="' + i + '"' + (on ? ' checked' : '') + '><i></i><span>' + esc(c) + '</span></label>'; }).join('') + '</fieldset>';
    }
    if (pending && d.canRespond) {
      var sibs = d.siblings.filter(function (s) { return s.decision === 'Pending'; });
      if (sibs.length) h += '<div class="cf-sibs"><b>' + ico('users', 16) + 'همین فرم را برایِ فرزندانِ دیگرِ من هم ثبت کن</b>' + sibs.map(function (s) { return '<label class="cf-ack mini' + (G.sibs[s.id] ? ' on' : '') + '"><input type="checkbox" data-sib="' + esc(s.id) + '"' + (G.sibs[s.id] ? ' checked' : '') + '><i></i><span>' + esc(s.name) + '</span></label>'; }).join('') + '</div>';
      h += '<label class="cf-fl"><span id="cfNoteL">' + (G.declineMode ? 'دلیلِ عدمِ رضایت (الزامی)' : 'توضیحِ اختیاری') + '</span><textarea class="cf-ta" id="cfNote" rows="2" maxlength="500" placeholder="' + (G.declineMode ? 'لطفاً دلیل را بنویسید' : 'اگر نکته‌ای دارید بنویسید') + '">' + esc(G.note || '') + '</textarea></label>';
      if (!G.declineMode) {
        h += '<div class="cf-sigbox"><header><b>' + ico('sig', 16) + 'امضایِ شما</b>' + (d.mySignatureUrl && !G.newSig ? '<button type="button" class="cf-link" id="cfSigNew">امضایِ تازه</button>' : G.newSig && d.mySignatureUrl ? '<button type="button" class="cf-link" id="cfSigOld">استفاده از امضایِ ذخیره‌شده</button>' : '') + '</header>' +
          (d.mySignatureUrl && !G.newSig ? '<div class="cf-sigprev"><img src="' + esc(d.mySignatureUrl) + '" alt="امضایِ ذخیره‌شده‌یِ شما"></div>' : padHtml()) + '</div>';
      }
    } else if (d.decision === 'Signed' && d.signatureSnapshot) h += '<div class="cf-sigbox"><header><b>' + ico('sig', 16) + 'امضایِ ثبت‌شده</b></header><div class="cf-sigprev"><img src="' + esc(d.signatureSnapshot) + '" alt="امضایِ ثبت‌شده"></div></div>';
    if (!pending && d.parentNote) h += '<blockquote class="cf-pnote">' + esc(d.parentNote) + '</blockquote>';
    h += '</article>';
    if (d.history.length) h += '<details class="cf-hist"><summary>' + ico('clock', 15) + 'تاریخچهٔ این فرم (' + fa(d.history.length) + ')</summary><ol class="cf-log">' + d.history.map(HC.logItem).join('') + '</ol></details>';
    var body = w.querySelector('#cfShB'); body.innerHTML = h;
    var foot = w.querySelector('#cfShF'); if (!foot) { foot = document.createElement('footer'); foot.className = 'cf-sh-f'; foot.id = 'cfShF'; w.querySelector('.cf-sheet').appendChild(foot); }
    foot.innerHTML = footHtml(); wireSign(w); checkRead(); updateGate();
  }
  function footHtml() {
    var d = G.d, pending = d.decision === 'Pending';
    if (pending && d.canRespond) {
      return '<div class="cf-gate" id="cfGate" aria-live="polite"></div><div class="cf-sfoot">' + (G.declineMode ? '<button type="button" class="cf-btn" id="cfBackSign">بازگشت</button><span class="cf-sp"></span><button type="button" class="cf-btn danger lg" id="cfDeclineGo">' + ico('close', 16) + 'ثبتِ عدمِ رضایت</button>'
        : (d.form.allowDecline ? '<button type="button" class="cf-btn" id="cfDeclineMode">عدمِ رضایت</button>' : '') + '<span class="cf-sp"></span><button type="button" class="cf-btn gold lg" id="cfSignGo" disabled>' + ico('pen', 17) + '<span>امضا و ثبت</span></button>') + '</div>';
    }
    return '<div class="cf-sfoot">' + (d.canRetract ? '<button type="button" class="cf-btn" id="cfRetract">' + ico('undo', 16) + 'تغییرِ پاسخ</button>' : '') + '<span class="cf-sp"></span><button type="button" class="cf-btn primary" data-x>بستن</button></div>';
  }
  function checkRead() {
    var box = byId('cfRead'); var bar = byId('cfReadBar'); if (!box) return;
    if (!bar) { G.read = true; return; }
    var over = box.scrollHeight - box.clientHeight > 8;
    if (!over) { G.read = true; bar.classList.add('done'); byId('cfReadT').textContent = 'متن کامل نمایش داده شد'; var be = byId('cfReadEnd'); if (be) be.hidden = true; return; }
    var pct = Math.min(1, box.scrollTop / (box.scrollHeight - box.clientHeight)); bar.firstChild.style.transform = 'scaleX(' + pct + ')';
    if (pct >= 0.96 || G.read) { G.read = true; bar.classList.add('done'); byId('cfReadT').textContent = 'متن را تا انتها مطالعه کردید'; var be2 = byId('cfReadEnd'); if (be2) be2.hidden = true; }
    else byId('cfReadT').textContent = 'متن را تا انتها بخوانید · ' + fa(Math.round(pct * 100)) + '٪';
  }
  function missing() {
    var d = G.d, f = d.form, m = [];
    if (!G.read) m.push('متن را تا انتها بخوانید');
    var n = (f.clauses || []).filter(function (c, i) { return !G.acks[i]; }).length; if (n) m.push(fa(n) + ' بند را تأیید کنید');
    if (!(d.mySignatureUrl && !G.newSig) && (!G.pad || G.pad.isEmpty())) m.push('امضا کنید');
    return m;
  }
  function updateGate() {
    var go = byId('cfSignGo'), gate = byId('cfGate'); if (!gate) return;
    if (G.declineMode) { var note = byId('cfNote'); var ok = note && note.value.trim().length > 2; var dg = byId('cfDeclineGo'); if (dg) dg.disabled = !ok; gate.textContent = ok ? '' : 'برایِ ثبتِ عدمِ رضایت، دلیل را بنویسید'; gate.classList.toggle('ready', false); return; }
    var m = missing(); if (go) { go.disabled = m.length > 0; go.classList.toggle('ready', !m.length); }
    gate.textContent = m.length ? 'برایِ فعال‌شدنِ دکمه: ' + m.join(' · ') : 'همه‌چیز آماده است — با یک ضربه ثبت کنید';
    gate.classList.toggle('ready', !m.length);
  }
  function wireSign(w) {
    var box = byId('cfRead');
    if (box) { box.addEventListener('scroll', function () { checkRead(); updateGate(); }); setTimeout(function () { checkRead(); updateGate(); }, 120); }
    G.pad = null; var padRoot = w.querySelector('.cf-sigbox .cf-pad'); if (padRoot) { G.pad = wirePad(w.querySelector('.cf-sigbox')); if (G.pad) G.pad.onChange = updateGate; }
    w.addEventListener('change', function (e) {
      var a = e.target.getAttribute && e.target.getAttribute('data-ack'); if (a != null) { G.acks[a] = e.target.checked; e.target.closest('.cf-ack').classList.toggle('on', e.target.checked); updateGate(); return; }
      var s = e.target.getAttribute && e.target.getAttribute('data-sib'); if (s != null) { G.sibs[s] = e.target.checked; e.target.closest('.cf-ack').classList.toggle('on', e.target.checked); }
    });
    w.addEventListener('input', function (e) { if (e.target.id === 'cfNote') { G.note = e.target.value; updateGate(); } });
    w.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('#cfReadEnd')) { var bx = byId('cfRead'); bx.scrollTo ? bx.scrollTo({ top: bx.scrollHeight, behavior: 'smooth' }) : (bx.scrollTop = bx.scrollHeight); setTimeout(function () { checkRead(); updateGate(); }, 500); }
      else if (t.closest('#cfSigNew')) { G.newSig = true; keepNote(); paintSign(); }
      else if (t.closest('#cfSigOld')) { G.newSig = false; keepNote(); paintSign(); }
      else if (t.closest('#cfDeclineMode')) { keepNote(); G.declineMode = true; paintSign(); var n = byId('cfNote'); if (n) n.focus(); }
      else if (t.closest('#cfBackSign')) { keepNote(); G.declineMode = false; paintSign(); }
      else if (t.closest('#cfSignGo')) doSign(t.closest('#cfSignGo'));
      else if (t.closest('#cfDeclineGo')) doDecline(t.closest('#cfDeclineGo'));
      else if (t.closest('#cfRetract')) doRetract(t.closest('#cfRetract'));
    });
  }
  function keepNote() { var n = byId('cfNote'); if (n) G.note = n.value; }
  function ids() { return [G.studentId].concat(Object.keys(G.sibs).filter(function (k) { return G.sibs[k]; })); }
  function doSign(btn) {
    var m = missing(); if (m.length) return toast(m[0], 'warn'); keepNote();
    var body = { formId: G.formId, studentIds: ids(), parentNote: G.note || '', clauseAcks: Object.keys(G.acks).filter(function (k) { return G.acks[k]; }).map(Number) };
    if (G.d.mySignatureUrl && !G.newSig) { /* امضای ذخیره‌شده */ } else if (G.pad && !G.pad.isEmpty()) { body.signatureBase64 = G.pad.data(); body.signatureMime = 'image/png'; }
    btn.disabled = true; btn.classList.add('busy');
    call('signConsentFormPro', body).then(function (r) {
      btn.classList.remove('busy');
      if (!r.success) { btn.disabled = false; if (r.needsSignatureSetup) { toast(r.message, 'warn'); } else HC.fail(r); return; }
      celebrate(r, body.studentIds);
    });
  }
  function celebrate(r, sids) {
    var w = HC.sheetEl(); if (!w) return;
    var body = w.querySelector('#cfShB'); var foot = w.querySelector('#cfShF');
    body.innerHTML = '<div class="cf-done"><div class="cf-stampbig"><span>' + ico('seal', 54) + '</span><i></i></div><h3>ثبت شد</h3><p>' + esc(r.message) + '</p><div class="cf-confetti" aria-hidden="true">' + new Array(16).join('<s></s>') + '</div></div>';
    foot.innerHTML = '<div class="cf-sfoot">' + (r.pdf ? '<button type="button" class="cf-btn" id="cfDlPdf">' + ico('pdf', 16) + 'دریافتِ نسخهٔ PDF</button>' : '') + '<button type="button" class="cf-btn" id="cfUndoSign">' + ico('undo', 16) + 'واگرد (پس‌گرفتن)</button><span class="cf-sp"></span><button type="button" class="cf-btn primary lg" id="cfDoneClose">تمام</button></div>';
    foot.addEventListener('click', function (e) {
      if (e.target.closest('#cfDlPdf')) HC.deliver(r.pdf);
      else if (e.target.closest('#cfUndoSign')) call('retractConsentResponse', { formId: G.formId, studentIds: sids }).then(function (u) { if (!u.success) return HC.fail(u); HC.closeSheet(); toast('امضا پس گرفته شد.', 'warn'); HC.reloadParent(); });
      else if (e.target.closest('#cfDoneClose')) HC.closeSheet();
    });
    HC.reloadParent(); if (navigator.vibrate) { try { navigator.vibrate(30); } catch (x) { /* ignore */ } }
  }
  function doDecline(btn) {
    keepNote(); var note = (G.note || '').trim(); if (note.length < 3) return toast('دلیل را بنویسید.', 'warn'); btn.disabled = true;
    call('declineConsentFormPro', { formId: G.formId, studentIds: ids(), parentNote: note }).then(function (r) {
      if (!r.success) { btn.disabled = false; return HC.fail(r); }
      HC.closeSheet(); HC.reloadParent();
      HC.undoToast('عدمِ رضایتِ شما ثبت شد.', function () { call('retractConsentResponse', { formId: G.formId, studentIds: ids() }).then(function () { toast('پاسخ پس گرفته شد.', 'warn'); HC.reloadParent(); }); }, 8000);
    });
  }
  function doRetract(btn) {
    btn.disabled = true;
    call('retractConsentResponse', { formId: G.formId, studentIds: [G.studentId] }).then(function (r) {
      if (!r.success) { btn.disabled = false; return HC.fail(r); }
      toast('پاسخ پس گرفته شد؛ می‌توانید دوباره پاسخ دهید.', 'warn'); HC.reloadParent();
      call('getConsentDetailPro', { formId: G.formId, studentId: G.studentId }).then(function (d) { if (d.success) { G.d = d; G.acks = {}; G.sibs = {}; G.declineMode = false; G.read = false; G.newSig = false; paintSign(); } });
    });
  }
})();
