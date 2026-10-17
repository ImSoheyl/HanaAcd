/* ==========================================================================
 *  panel-incidents.js — «حادثه و بهداشت»
 *   معلم/مدیر: ثبتِ گزارش در ۳ گام (کودک ← نوع/شدت/محل ← توضیح) · ولی: دریافتِ فوری، «دیدم»، پروفایلِ بهداشتی · مدیر: صفِ پیگیری و آمار
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel, S = window.HanaSafety; if (!H || !S) return;
  var api = H.api, esc = H.escapeHtml, fa = H.fa, toast = H.toast, ico = S.ico, av = S.av;
  var TYPES = [['Fall', '🤕', 'افتادن / ضربه'], ['Fever', '🌡️', 'تب / بیماری'], ['Allergy', '🤧', 'حساسیت'], ['Medication', '💊', 'دارو'], ['Conflict', '🤝', 'درگیری'], ['Other', '📝', 'سایر']];
  var SEV = [['Info', 'اطلاعاتی'], ['Attention', 'نیازمندِ توجه'], ['Urgent', 'فوری']];
  var LOC = { Head: 'سر', Face: 'صورت', Torso: 'تنه', Arm: 'بازو', Hand: 'دست', Leg: 'پا', Foot: 'کفِ پا' };
  var PHRASES = { Fall: ['در حیاط زمین خورد', 'به گوشه‌یِ میز خورد', 'از روی صندلی افتاد', 'خراشِ سطحی دارد'], Fever: ['احساسِ گرما و بی‌حالی داشت', 'تب‌سنج دمای بالا نشان داد', 'استفراغ کرد', 'سرفه و آبریزشِ بینی'], Allergy: ['جوش/قرمزی روی پوست', 'پس از خوردنِ غذا ناراحت شد', 'عطسه و خارشِ چشم'], Medication: ['دارو طبقِ دستورِ ولی داده شد'], Conflict: ['با هم‌کلاسی دعوا کرد', 'گاز گرفت / هل داد', 'اشک ریخت و آرام شد'], Other: [] };
  var ACTIONS = ['شست‌وشو و ضدعفونی', 'کمپرسِ سرد', 'استراحت و آرام‌سازی', 'نوشیدنیِ ولرم', 'چسب‌زخم', 'دارو طبقِ دستورِ ولی'];
  var st = { kids: [], filter: '' };
  function sevCls(s) { return s === 'Urgent' ? 'bad' : s === 'Attention' ? 'warn' : ''; }
  function sevChip(r) { return '<span class="sf-chip ' + sevCls(r.severity) + '">' + esc(r.severityLabel) + '</span>'; }
  function typeEmoji(t) { var x = TYPES.filter(function (y) { return y[0] === t; })[0]; return x ? x[1] : '📝'; }
  function statusChip(r) { return r.status === 'Closed' ? '<span class="sf-chip off">بسته شد</span>' : (r.ackAt ? '<span class="sf-chip ok dot">ولی دید</span>' : '<span class="sf-chip warn dot">منتظرِ دیدنِ ولی</span>'); }
  function incRow(r, who) {
    return '<button type="button" class="sf-row sf-tk sf-inc sev-' + esc(r.severity) + '" data-inc="' + esc(r.id) + '"><span style="font-size:28px;line-height:1">' + typeEmoji(r.type) + '</span><span class="grow"><b>' + esc(who ? r.studentName : r.typeLabel) + '</b><small>' + esc(who ? r.typeLabel + (r.locationLabel && r.locationLabel !== '—' ? ' · ' + r.locationLabel : '') : r.description) + '</small><small>' + S.dateTime(r.at) + (r.reporterName ? ' · ' + esc(r.reporterName) : '') + '</small></span><span style="display:grid;gap:6px;justify-items:end">' + sevChip(r) + statusChip(r) + '</span></button>';
  }

  /* ---------------- شکلِ بدن ---------------- */
  function bodyFig(sel) {
    function z(k, d) { return '<path class="zone' + (sel === k ? ' on' : '') + '" data-z="' + k + '" d="' + d + '"><title>' + LOC[k] + '</title></path>'; }
    return '<svg viewBox="0 0 120 220" role="group" aria-label="محلِ آسیب">' +
      z('Head', 'M60 6a24 24 0 1 1-.1 0z') + z('Face', 'M46 30a14 12 0 0 0 28 0a14 8 0 0 0-28 0z') + z('Torso', 'M38 56h44l4 58H34z') +
      z('Arm', 'M30 58 12 112l12 4 20-48zM90 58l18 54-12 4-20-48z') + z('Hand', 'M12 114l-4 22 12 2 4-22zM108 114l4 22-12 2-4-22z') +
      z('Leg', 'M36 116h22l-2 62H40zM62 116h22l-4 62H64z') + z('Foot', 'M36 180h20l2 24H32zM64 180h20l4 24H62z') + '</svg>';
  }

  /* ---------------- ثبتِ گزارش ---------------- */
  function openCreate(view, preKid) {
    var m = { kid: preKid || null, type: '', sev: 'Info', loc: 'None', desc: '', action: [], photo: '', called: false, step: preKid ? 2 : 1, q: '' };
    var sh = S.sheet({ title: 'گزارشِ جدید', steps: true, body: '<div class="loading-block"><div class="spinner"></div></div>' });
    var photoState = null;
    api('incidents', 'students', {}).then(function (r) { st.kids = (r && r.students) || []; draw(); });
    function head(n) { sh.steps(n, 3); }
    function draw() {
      if (m.step === 1) {
        head(1); sh.title('کدام کودک؟');
        var list = st.kids.filter(function (k) { return !m.q || k.name.indexOf(m.q) >= 0; });
        sh.body((st.kids.length > 12 ? '<input class="sf-in" id="sfQ" placeholder="جست‌وجوی نام…" value="' + esc(m.q) + '">' : '') + (list.length ? '<div class="sf-kids">' + list.map(function (k) { return '<button type="button" class="sf-kid' + (m.kid && m.kid.id === k.id ? ' on' : '') + '" data-k="' + esc(k.id) + '">' + av(k.name, k.imageUrl) + '<span>' + esc(k.name.split(' ')[0]) + '</span>' + (k.allergies ? '<span class="al">⚠ ' + esc(k.allergies.slice(0, 14)) + '</span>' : '') + '</button>'; }).join('') + '</div>' : S.empty('user', 'کودکی پیدا نشد.')));
        sh.foot('');
        var b = sh.body(), q = b.querySelector('#sfQ'); if (q) q.addEventListener('input', function () { m.q = q.value; var pos = q.selectionStart; draw(); var q2 = sh.body().querySelector('#sfQ'); if (q2) { q2.focus(); q2.setSelectionRange(pos, pos); } });
        Array.prototype.forEach.call(b.querySelectorAll('[data-k]'), function (x) { x.addEventListener('click', function () { m.kid = st.kids.filter(function (k) { return k.id === x.getAttribute('data-k'); })[0]; m.step = 2; draw(); }); });
      } else if (m.step === 2) {
        head(2); sh.title('چه اتفاقی افتاد؟');
        var needLoc = m.type === 'Fall' || m.type === 'Allergy' || m.type === 'Conflict' || m.type === 'Other';
        sh.body('<div class="sf-row">' + av(m.kid.name, m.kid.imageUrl) + '<span class="grow"><b>' + esc(m.kid.name) + '</b><small>' + esc(m.kid.className) + '</small></span><button type="button" class="sf-btn sm" id="sfChg">تغییر</button></div>' +
          '<div class="sf-types">' + TYPES.map(function (t) { return '<button type="button" class="sf-type' + (m.type === t[0] ? ' on' : '') + '" data-t="' + t[0] + '"><span class="e">' + t[1] + '</span>' + t[2] + '</button>'; }).join('') + '</div>' +
          '<div class="sf-field"><span class="sf-lab">شدت</span><div class="sf-sev">' + SEV.map(function (s) { return '<button type="button" data-s="' + s[0] + '" class="' + (m.sev === s[0] ? 'on' : '') + '">' + s[1] + '</button>'; }).join('') + '</div></div>' +
          (needLoc ? '<div class="sf-field"><span class="sf-lab">محلِ آسیب <small style="font-weight:500">(اگر مربوط است، روی بدن بزنید)</small></span><div class="sf-body">' + bodyFig(m.loc) + '<div class="sf-pills">' + Object.keys(LOC).map(function (k) { return '<button type="button" class="sf-pill' + (m.loc === k ? ' on' : '') + '" data-l="' + k + '">' + LOC[k] + '</button>'; }).join('') + '<button type="button" class="sf-pill' + (m.loc === 'None' ? ' on' : '') + '" data-l="None">ندارد</button></div></div></div>' : ''));
        sh.foot('<button type="button" class="sf-btn pri block" id="sfNx">ادامه</button>'); var b2 = sh.body();
        b2.querySelector('#sfChg').addEventListener('click', function () { m.step = 1; draw(); });
        Array.prototype.forEach.call(b2.querySelectorAll('[data-t]'), function (x) { x.addEventListener('click', function () { m.type = x.getAttribute('data-t'); if (m.type === 'Fever' && m.sev === 'Info') m.sev = 'Attention'; draw(); }); });
        Array.prototype.forEach.call(b2.querySelectorAll('[data-s]'), function (x) { x.addEventListener('click', function () { m.sev = x.getAttribute('data-s'); draw(); }); });
        Array.prototype.forEach.call(b2.querySelectorAll('[data-l]'), function (x) { x.addEventListener('click', function () { m.loc = x.getAttribute('data-l'); draw(); }); });
        Array.prototype.forEach.call(b2.querySelectorAll('[data-z]'), function (x) { x.addEventListener('click', function () { m.loc = x.getAttribute('data-z'); draw(); }); });
        sh.foot().querySelector('#sfNx').addEventListener('click', function () { if (!m.type) return toast('نوعِ گزارش را انتخاب کنید.', 'error'); m.step = 3; draw(); });
      } else {
        head(3); sh.title('توضیح و اقدام');
        sh.body('<div class="sf-field"><label for="sfDs">چه شد؟</label><textarea class="sf-ta" id="sfDs" maxlength="600" placeholder="یک یا دو جمله‌یِ روشن…">' + esc(m.desc) + '</textarea><div class="sf-pills">' + (PHRASES[m.type] || []).map(function (p) { return '<button type="button" class="sf-pill" data-ph="' + esc(p) + '">' + esc(p) + '</button>'; }).join('') + '</div></div>' +
          '<div class="sf-field"><span class="sf-lab">اقدامِ انجام‌شده</span><div class="sf-pills">' + ACTIONS.map(function (a) { return '<button type="button" class="sf-pill' + (m.action.indexOf(a) >= 0 ? ' on' : '') + '" data-a="' + esc(a) + '">' + esc(a) + '</button>'; }).join('') + '</div></div>' +
          H.photoPickerHtml('sfIncFile', 'sfIncPrev', 'عکس (اختیاری)', '', m.photo) +
          '<div class="sf-switch"><div class="grow"><b>با ولی تماس گرفتم</b>اعلانِ فوری در هر صورت برایِ ولی ارسال می‌شود.</div><button type="button" class="sf-tg' + (m.called ? ' on' : '') + '" id="sfCl" aria-label="تماس با ولی" aria-pressed="' + m.called + '"></button></div>');
        sh.foot('<button type="button" class="sf-btn" id="sfBk">قبلی</button><button type="button" class="sf-btn pri" id="sfSend">ثبت و اطلاع به ولی</button>');
        photoState = H.wirePhotoPicker('sfIncFile', 'sfIncPrev', m.photo); var b3 = sh.body();
        Array.prototype.forEach.call(b3.querySelectorAll('[data-ph]'), function (x) { x.addEventListener('click', function () { var t = b3.querySelector('#sfDs'); t.value = (t.value ? t.value.replace(/\s*$/, '، ') : '') + x.getAttribute('data-ph'); t.focus(); }); });
        Array.prototype.forEach.call(b3.querySelectorAll('[data-a]'), function (x) { x.addEventListener('click', function () { var a = x.getAttribute('data-a'), i = m.action.indexOf(a); if (i >= 0) m.action.splice(i, 1); else m.action.push(a); x.classList.toggle('on'); }); });
        b3.querySelector('#sfCl').addEventListener('click', function () { m.called = !m.called; this.classList.toggle('on', m.called); });
        sh.foot().querySelector('#sfBk').addEventListener('click', function () { m.desc = b3.querySelector('#sfDs').value; m.photo = photoState.url; m.step = 2; draw(); });
        sh.foot().querySelector('#sfSend').addEventListener('click', function () {
          m.desc = b3.querySelector('#sfDs').value; m.photo = photoState.url; var btn = this; btn.disabled = true;
          api('incidents', 'create', { studentId: m.kid.id, type: m.type, severity: m.sev, location: m.loc, description: m.desc, action: m.action.join('، '), photo: m.photo, parentCalled: m.called }).then(function (r) {
            if (!r.success) { btn.disabled = false; return toast(r.message || 'خطا', 'error'); }
            S.buzz(30); sh.steps(3, 3); sh.title('ثبت شد'); sh.body('<div class="sf-done"><div class="big">' + ico('check').replace('class="sf-ic"', '') + '</div><b>گزارش ثبت و به ولی اطلاع داده شد</b><small style="color:var(--sf-mut)">' + (m.sev === 'Urgent' ? 'برایِ گزارشِ فوری، حتماً با ولی تماسِ تلفنی هم بگیرید.' : 'ولی با «دیدم» تأیید می‌کند و شما اعلان می‌گیرید.') + '</small></div>');
            sh.foot('<button type="button" class="sf-btn pri block" data-close>بستن</button>'); sh.foot().querySelector('[data-close]').addEventListener('click', sh.close); if (view.isConnected) loadStaff(view);
          }).catch(function (e) { btn.disabled = false; toast(e.message || 'خطا', 'error'); });
        });
      }
    }
  }

  /* ---------------- جزئیات ---------------- */
  function openDetail(view, r, role) {
    var sh = S.sheet({ title: esc(r.studentName), body: '' });
    var h = '<div class="sf-who"><span style="font-size:40px">' + typeEmoji(r.type) + '</span><div class="grow"><b>' + esc(r.typeLabel) + '</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' + sevChip(r) + statusChip(r) + '</div></div></div>' +
      '<div class="sf-kv"><div><span class="k">زمان</span><b>' + S.dateTime(r.at) + '</b></div><div><span class="k">ثبت‌کننده</span><b>' + esc(r.reporterName) + '</b></div><div><span class="k">کلاس</span><b>' + esc(r.className) + '</b></div>' + (r.locationLabel && r.locationLabel !== '—' ? '<div><span class="k">محل</span><b>' + esc(r.locationLabel) + '</b></div>' : '') + (r.parentCalled ? '<div><span class="k">تماس با ولی</span><b>انجام شد</b></div>' : '') + '</div>' +
      '<div class="sf-field"><span class="sf-lab">توضیح</span><div class="sf-row" style="display:block;line-height:2">' + esc(r.description || '—') + '</div></div>' + (r.action ? '<div class="sf-field"><span class="sf-lab">اقدامِ انجام‌شده</span><div class="sf-row" style="display:block;line-height:2">' + esc(r.action) + '</div></div>' : '') +
      (r.photo ? '<img src="' + esc(r.photo) + '" alt="" style="width:100%;border-radius:20px;max-height:260px;object-fit:cover">' : '') + (r.ackAt ? '<div class="sf-banner" style="background:var(--sf-okbg)"><div class="grow"><b style="color:var(--sf-ok)">ولی دید</b> · ' + S.dateTime(r.ackAt) + (r.ackNote ? '<br>«' + esc(r.ackNote) + '»' : '') + '</div></div>' : '');
    if (role === 'Parent' && !r.ackAt) h += '<div class="sf-field"><label for="sfAn">پیامی برایِ مربی <small style="font-weight:500">(اختیاری)</small></label><input class="sf-in" id="sfAn" maxlength="300" placeholder="مثلاً: ممنون، در خانه هم مراقبش هستم"></div>';
    if (role === 'Admin') h += '<div class="sf-field"><label for="sfMn">یادداشتِ پیگیریِ مدیر</label><textarea class="sf-ta" id="sfMn" maxlength="400">' + esc(r.managerNote) + '</textarea></div>';
    sh.body(h);
    var foot = '';
    if (role === 'Parent' && !r.ackAt) foot = '<button type="button" class="sf-btn ok block" id="sfAck">' + ico('check') + ' دیدم</button>';
    if (role === 'Admin') foot = '<button type="button" class="sf-btn pri" id="sfSv">ذخیره</button>' + (r.status !== 'Closed' ? '<button type="button" class="sf-btn ok" id="sfCl">بستنِ پرونده</button>' : '<button type="button" class="sf-btn" id="sfRe">بازکردنِ دوباره</button>');
    sh.foot(foot); var f = sh.foot(), b = sh.body();
    function done(msg) { toast(msg, 'success'); sh.close(); if (view.isConnected) (role === 'Parent' ? loadParent(view) : loadStaff(view)); }
    var ack = f.querySelector('#sfAck'); if (ack) ack.addEventListener('click', function () { ack.disabled = true; api('incidents', 'acknowledge', { incidentId: r.id, note: (b.querySelector('#sfAn') || {}).value }).then(function (x) { if (!x.success) { ack.disabled = false; return toast(x.message || 'خطا', 'error'); } S.buzz(25); done('ثبت شد؛ مربی مطلع شد'); }); });
    function upd(status) { api('incidents', 'update', { incidentId: r.id, status: status, managerNote: b.querySelector('#sfMn').value }).then(function (x) { if (!x.success) return toast(x.message || 'خطا', 'error'); done('ذخیره شد'); }); }
    var sv = f.querySelector('#sfSv'); if (sv) sv.addEventListener('click', function () { upd(r.status); });
    var cl = f.querySelector('#sfCl'); if (cl) cl.addEventListener('click', function () { upd('Closed'); });
    var re = f.querySelector('#sfRe'); if (re) re.addEventListener('click', function () { upd('Open'); });
  }

  /* ---------------- پروفایلِ بهداشتی ---------------- */
  function openHealth(view, kid, role) {
    var sh = S.sheet({ title: 'پروفایلِ بهداشتیِ ' + esc((kid.name || kid.fullName || '').split(' ')[0]), body: '<div class="loading-block"><div class="spinner"></div></div>', wide: true });
    api('incidents', 'getHealth', { studentId: kid.id }).then(function (r) {
      if (!r.success) return sh.body('<div class="sf-empty">' + esc(r.message || 'دسترسی ندارید') + '</div>'); var p = r.profile, ed = r.canEdit;
      function f(id, label, val, ph, ta) { return '<div class="sf-field"><label for="' + id + '">' + label + '</label>' + (ta ? '<textarea class="sf-ta" id="' + id + '" ' : '<input class="sf-in" id="' + id + '" ') + (ed ? '' : 'readonly ') + 'maxlength="300" placeholder="' + (ed ? ph : '—') + '"' + (ta ? '>' + esc(val) + '</textarea>' : ' value="' + esc(val) + '">') + '</div>'; }
      sh.body('<p style="margin:0;color:var(--sf-mut);font-size:12.5px;line-height:1.9">این اطلاعات فقط برایِ ولی، معلمِ همین کلاس و مدیریت قابلِ مشاهده است و هر بار مشاهده توسطِ کادر ثبت می‌شود.</p>' +
        f('hAl', 'حساسیت‌ها (غذایی/دارویی)', p.allergies, 'مثلاً بادام‌زمینی، پنی‌سیلین') + f('hCo', 'بیماری یا شرایطِ خاص', p.conditions, 'مثلاً آسم', true) + f('hMe', 'داروهایِ مصرفی', p.medications, 'نام و زمانِ مصرف', true) +
        '<div class="sf-field"><label for="hBt">گروهِ خون</label><input class="sf-in" id="hBt" dir="ltr" maxlength="4" ' + (ed ? '' : 'readonly ') + 'value="' + esc(p.bloodType) + '" placeholder="O+"></div>' + f('hDn', 'پزشکِ معالج', p.doctorName, 'نام') + f('hDp', 'تلفنِ پزشک', p.doctorPhone, '09…') + f('hEn', 'تماسِ اضطراری — نام', p.emergencyName, 'نام و نسبت') + f('hEp', 'تماسِ اضطراری — تلفن', p.emergencyPhone, '09…') + f('hNo', 'نکاتِ دیگر', p.notes, '', true));
      var phones = sh.body().querySelectorAll('#hDp,#hEp,#hBt'); Array.prototype.forEach.call(phones, function (x) { x.setAttribute('dir', 'ltr'); });
      if (ed) { sh.foot('<button type="button" class="sf-btn pri block" id="sfHs">ذخیره</button>'); sh.foot().querySelector('#sfHs').addEventListener('click', function () { var b = sh.body(); function g(i) { return b.querySelector('#' + i).value; } var btn = this; btn.disabled = true; api('incidents', 'saveHealth', { studentId: kid.id, allergies: g('hAl'), conditions: g('hCo'), medications: g('hMe'), bloodType: g('hBt'), doctorName: g('hDn'), doctorPhone: g('hDp'), emergencyName: g('hEn'), emergencyPhone: g('hEp'), notes: g('hNo') }).then(function (x) { btn.disabled = false; if (!x.success) return toast(x.message || 'خطا', 'error'); toast('ذخیره شد', 'success'); sh.close(); }); }); }
    });
  }

  /* ---------------- صفحه‌ها ---------------- */
  function loadParent(view) {
    view.innerHTML = '<div class="sf"><div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div></div>';
    return Promise.all([api('parent', 'getParentChildrenList', {}), api('incidents', 'list', {})]).then(function (r) {
      var kids = ((r[0] && r[0].children) || []).filter(function (c) { return c.status === 'Active'; }); var list = (r[1] && r[1].incidents) || [], un = (r[1] && r[1].unack) || 0;
      var h = '<div class="sf">';
      if (un) h += '<div class="sf-banner"><div class="grow"><b>' + fa(un) + ' گزارشِ تازه</b> منتظرِ دیدنِ شماست.</div></div>';
      h += '<section class="sf-hero"><h2>حادثه و بهداشت</h2><p>هر اتفاقِ مهمِ سلامتی یا حادثه برایِ فرزندتان، همان لحظه اینجا و با اعلان به شما می‌رسد. اطلاعاتِ بهداشتیِ او را هم به‌روز نگه دارید تا در موقعِ لزوم سریع‌تر اقدام شود.</p><div class="sf-hero-acts">' +
        kids.map(function (k) { return '<button type="button" class="sf-btn glass" data-h="' + esc(k.id) + '">' + ico('heart') + ' پروفایلِ ' + esc(k.fullName.split(' ')[0]) + '</button>'; }).join('') + '</div></section>';
      h += '<section class="sf-card"><h3 class="sf-h">' + ico('clipboard') + ' گزارش‌ها <small>' + fa(list.length) + '</small></h3>' + (list.length ? '<div class="sf-list">' + list.map(function (x) { return incRow(x, kids.length > 1); }).join('') + '</div>' : S.empty('heart', 'خوشبختانه گزارشی ثبت نشده است. 💚')) + '</section></div>';
      view.innerHTML = h;
      Array.prototype.forEach.call(view.querySelectorAll('[data-h]'), function (b) { b.addEventListener('click', function () { var k = kids.filter(function (c) { return c.id === b.getAttribute('data-h'); })[0]; openHealth(view, { id: k.id, name: k.fullName }, 'Parent'); }); });
      Array.prototype.forEach.call(view.querySelectorAll('[data-inc]'), function (b) { b.addEventListener('click', function () { openDetail(view, list.filter(function (x) { return x.id === b.getAttribute('data-inc'); })[0], 'Parent'); }); });
      try { H.setNavBadge('incidents', un); } catch (e) { /* */ }
    }).catch(function (e) { view.innerHTML = H.emptyState('heart', 'خطا در ارتباط با سرور', e.message || ''); });
  }
  function loadStaff(view) {
    var admin = H.STATE.session.role !== 'Teacher';
    view.innerHTML = '<div class="sf"><div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div></div>';
    var jobs = [api('incidents', 'list', { status: st.filter || undefined })]; if (admin) jobs.push(api('incidents', 'stats', {}));
    return Promise.all(jobs).then(function (r) {
      var list = (r[0] && r[0].incidents) || [], stt = r[1];
      var h = '<div class="sf"><section class="sf-hero"><h2>' + (admin ? 'حادثه و بهداشتِ مجموعه' : 'گزارشِ حادثه و بهداشت') + '</h2><p>ثبتِ هر اتفاق کمتر از ۳۰ ثانیه طول می‌کشد؛ ولی همان لحظه اعلان می‌گیرد.</p><div class="sf-hero-acts"><button type="button" class="sf-btn light" id="sfNewInc">' + ico('plus') + ' ثبتِ گزارشِ جدید</button><button type="button" class="sf-btn glass" id="sfHl">' + ico('heart') + ' پرونده‌یِ بهداشتی</button></div></section>';
      if (admin && stt && stt.success) h += '<div class="sf-stats"><div class="sf-stat"><b>' + fa(stt.total30) + '</b><span>۳۰ روزِ اخیر</span></div><div class="sf-stat"><b>' + fa(stt.open) + '</b><span>پرونده‌یِ باز</span></div><div class="sf-stat"><b style="color:' + (stt.unack ? 'var(--sf-bad)' : 'inherit') + '">' + fa(stt.unack) + '</b><span>ندیده توسطِ ولی</span></div><div class="sf-stat"><b>' + fa((stt.bySeverity || {}).Urgent || 0) + '</b><span>فوری (۳۰ روز)</span></div></div>';
      h += '<div class="sf-seg" id="sfFl">' + [['', 'همه'], ['Open', 'باز'], ['Unack', 'ندیده'], ['Closed', 'بسته']].map(function (f) { return '<button type="button" data-f="' + f[0] + '" class="' + (st.filter === f[0] ? 'on' : '') + '">' + f[1] + '</button>'; }).join('') + '</div>';
      h += '<section class="sf-card">' + (list.length ? '<div class="sf-list">' + list.map(function (x) { return incRow(x, true); }).join('') + '</div>' : S.empty('clipboard', 'گزارشی در این فهرست نیست.')) + '</section></div>';
      view.innerHTML = h;
      view.querySelector('#sfNewInc').addEventListener('click', function () { openCreate(view); });
      view.querySelector('#sfHl').addEventListener('click', function () {
        api('incidents', 'students', {}).then(function (rs) { var kids = (rs && rs.students) || []; var sh = S.sheet({ title: 'پرونده‌یِ بهداشتیِ کدام کودک؟', body: '<div class="sf-kids">' + kids.map(function (k) { return '<button type="button" class="sf-kid" data-k="' + esc(k.id) + '">' + av(k.name, k.imageUrl) + '<span>' + esc(k.name.split(' ')[0]) + '</span></button>'; }).join('') + '</div>' }); Array.prototype.forEach.call(sh.body().querySelectorAll('[data-k]'), function (b) { b.addEventListener('click', function () { var k = kids.filter(function (x) { return x.id === b.getAttribute('data-k'); })[0]; sh.close(); openHealth(view, k, 'Staff'); }); }); });
      });
      Array.prototype.forEach.call(view.querySelectorAll('[data-f]'), function (b) { b.addEventListener('click', function () { st.filter = b.getAttribute('data-f'); loadStaff(view); }); });
      Array.prototype.forEach.call(view.querySelectorAll('[data-inc]'), function (b) { b.addEventListener('click', function () { openDetail(view, list.filter(function (x) { return x.id === b.getAttribute('data-inc'); })[0], admin ? 'Admin' : 'Teacher'); }); });
    }).catch(function (e) { view.innerHTML = H.emptyState('heart', 'خطا در ارتباط با سرور', e.message || ''); });
  }

  var prev = H.ROUTES.incidents;
  H.ROUTES.incidents = function (view) {
    if (!H.STATE.session) return prev ? prev(view) : null;
    return H.STATE.session.role === 'Parent' ? loadParent(view) : loadStaff(view);
  };
})();
