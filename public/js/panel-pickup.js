/* ==========================================================================
 *  panel-pickup.js — «تحویل امن» (ولی: صدورِ بلیت QR / معلم و مدیر: اسکن و تحویل)
 *  امنیت در سرور است (امضای HMAC، یک‌بارمصرف، تأییدِ ولی، تطبیقِ هویت)؛ این‌جا فقط تجربه‌یِ کاربری.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel, S = window.HanaSafety; if (!H || !S) return;
  var api = H.api, esc = H.escapeHtml, fa = H.fa, toast = H.toast, ico = S.ico, av = S.av;
  var RELATIONS = ['پدربزرگ', 'مادربزرگ', 'عمو / دایی', 'عمه / خاله', 'راننده‌ی سرویس', 'دیگر'];
  var st = { kids: [], people: [], pickups: [], pending: [] };
  var timers = [];
  function clearTimers() { timers.forEach(clearInterval); timers = []; }
  function every(ms, fn, alive) { var t = setInterval(function () { if (alive && !alive()) { clearInterval(t); return; } fn(); }, ms); timers.push(t); return t; }
  function chipFor(status) { var s = S.STATUS[status] || [status, 'off']; return '<span class="sf-chip ' + s[1] + ' dot">' + s[0] + '</span>'; }
  function kidNames(p) { return p.students.map(function (k) { return k.name; }).join('، '); }
  function kidAvs(p) { return '<span class="sf-avs">' + p.students.slice(0, 3).map(function (k) { return av(k.name, k.imageUrl); }).join('') + '</span>'; }

  /* ======================================================================
   *  ولی
   * ====================================================================== */
  function loadParent(view) {
    view.innerHTML = '<div class="sf"><div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div></div>';
    return Promise.all([api('parent', 'getParentChildrenList', {}), api('pickup', 'listPeople', {}), api('pickup', 'myPickups', {})]).then(function (r) {
      st.kids = ((r[0] && r[0].children) || []).filter(function (c) { return c.status === 'Active'; });
      st.people = (r[1] && r[1].people) || []; st.pickups = (r[2] && r[2].pickups) || []; st.pending = (r[2] && r[2].pendingApprovals) || [];
      renderParent(view);
    }).catch(function (e) { view.innerHTML = H.emptyState('shield', 'خطا در ارتباط با سرور', e.message || ''); });
  }
  function refreshParent(view) {
    return Promise.all([api('pickup', 'listPeople', {}), api('pickup', 'myPickups', {})]).then(function (r) {
      st.people = (r[0] && r[0].people) || []; st.pickups = (r[1] && r[1].pickups) || []; st.pending = (r[1] && r[1].pendingApprovals) || []; renderParent(view);
    });
  }
  function ticketRow(p) {
    var off = p.status !== 'Active';
    return '<button type="button" class="sf-row sf-tk' + (off ? ' off' : (p.approval === 'Pending' ? ' warn' : '')) + '" data-tk="' + esc(p.id) + '">' + kidAvs(p) +
      '<span class="grow"><b>' + esc(kidNames(p)) + '</b><small>' + esc(p.person.name) + ' · ' + esc(p.person.relation) + '</small><small>' + (off ? (p.status === 'Completed' ? 'تحویل شد' : '') : 'اعتبار: ' + S.until(p.validTo)) + '</small></span>' +
      '<span style="display:grid;gap:6px;justify-items:end">' + chipFor(p.status) + (p.status === 'Active' && p.code ? '<span class="sf-chip" dir="ltr" style="letter-spacing:.12em">' + esc(p.code) + '</span>' : '') + '</span></button>';
  }
  function renderParent(view) {
    var active = st.pickups.filter(function (p) { return p.status === 'Active'; });
    var past = st.pickups.filter(function (p) { return p.status !== 'Active'; }).slice(0, 8);
    var pend = st.pickups.filter(function (p) { return p.status === 'Active' && p.approval === 'Pending'; });
    var h = '<div class="sf">';
    h += pend.map(function (p) {
      return '<div class="sf-banner" data-pend="' + esc(p.id) + '">' + av(p.person.name, p.person.imageUrl) + '<div class="grow"><b>' + esc(p.person.name) + '</b> برای تحویلِ ' + esc(kidNames(p)) + ' آمده و بلیت را به معلم نشان داده است. تأیید می‌کنید؟</div>' +
        '<button type="button" class="sf-btn ok sm" data-ap="1">بله، تأیید</button><button type="button" class="sf-btn bad sm" data-ap="0">نه، رد کن</button></div>';
    }).join('');
    h += '<section class="sf-hero"><h2>تحویلِ امنِ کودک</h2><p>برای هر تحویل یک بلیتِ QRِ امضاشده بسازید. فقط همان فرد، برای همان کودک و در همان زمان می‌تواند او را تحویل بگیرد.</p>' +
      '<div class="sf-hero-acts"><button type="button" class="sf-btn light" id="sfNew">' + ico('plus') + ' ثبتِ تحویلِ جدید</button></div></section>';
    h += '<section class="sf-card"><h3 class="sf-h">' + ico('qr') + ' بلیت‌هایِ فعال <small>' + fa(active.length) + '</small></h3>' + (active.length ? '<div class="sf-list">' + active.map(ticketRow).join('') + '</div>' : S.empty('qr', 'بلیتِ فعالی ندارید. با «ثبتِ تحویلِ جدید» یکی بسازید.')) + '</section>';
    h += '<section class="sf-card"><h3 class="sf-h">' + ico('user') + ' افرادِ مجازِ من <small>غیر از شما چه کسی می‌تواند بیاید؟</small></h3><div class="sf-people">' +
      st.people.map(function (p) { return '<button type="button" class="sf-person" data-pp="' + esc(p.id) + '">' + av(p.fullName, p.imageUrl) + '<span>' + esc(p.fullName.split(' ')[0]) + '</span></button>'; }).join('') +
      '<button type="button" class="sf-person add" id="sfAddP"><span class="sf-av">' + ico('plus') + '</span><span>افزودن</span></button></div></section>';
    if (past.length) h += '<section class="sf-card"><h3 class="sf-h">سابقه</h3><div class="sf-list">' + past.map(ticketRow).join('') + '</div></section>';
    h += '</div>';
    view.innerHTML = h;
    view.querySelector('#sfNew').addEventListener('click', function () { openNew(view); });
    view.querySelector('#sfAddP').addEventListener('click', function () { openPerson(view, null); });
    Array.prototype.forEach.call(view.querySelectorAll('[data-pp]'), function (b) { b.addEventListener('click', function () { openPerson(view, st.people.filter(function (p) { return p.id === b.getAttribute('data-pp'); })[0]); }); });
    Array.prototype.forEach.call(view.querySelectorAll('[data-tk]'), function (b) { b.addEventListener('click', function () { openTicket(view, b.getAttribute('data-tk')); }); });
    Array.prototype.forEach.call(view.querySelectorAll('[data-pend]'), function (box) {
      Array.prototype.forEach.call(box.querySelectorAll('[data-ap]'), function (b) { b.addEventListener('click', function () { respond(view, box.getAttribute('data-pend'), b.getAttribute('data-ap') === '1'); }); });
    });
  }
  function respond(view, id, approve) {
    return api('pickup', 'respondApproval', { pickupId: id, approve: approve }).then(function (r) {
      if (!r.success) return toast(r.message || 'خطا', 'error');
      S.buzz(approve ? 25 : [40, 40, 40]); toast(approve ? 'تأیید شد؛ معلم می‌تواند کودک را تحویل دهد.' : 'رد شد؛ بلیت لغو گردید و به مدیر اطلاع داده شد.', approve ? 'success' : 'info');
      refreshParent(view);
    }).catch(function (e) { toast(e.message || 'خطا', 'error'); });
  }

  /* ---------- ثبتِ تحویلِ جدید ---------- */
  function openNew(view) {
    if (!st.kids.length) return toast('فرزندِ فعالی به حسابِ شما متصل نیست.', 'error');
    var m = { kids: st.kids.length === 1 ? [st.kids[0].id] : [], person: 'self', days: 1, approval: true, note: '' };
    var sh = S.sheet({ title: 'ثبتِ تحویلِ جدید', body: '' });
    function draw() {
      var body = '';
      if (st.kids.length > 1) body += '<div class="sf-field"><span class="sf-lab">کدام فرزند؟</span><div class="sf-pills">' + st.kids.map(function (k) { return '<button type="button" class="sf-pill' + (m.kids.indexOf(k.id) >= 0 ? ' on' : '') + '" data-k="' + esc(k.id) + '">' + esc(k.fullName.split(' ')[0]) + '</button>'; }).join('') + '</div></div>';
      body += '<div class="sf-field"><span class="sf-lab">چه کسی می‌آید؟</span><div class="sf-list">' +
        '<button type="button" class="sf-opt' + (m.person === 'self' ? ' on' : '') + '" data-p="self">' + av('من', '') + '<span class="grow"><b>خودم</b><small>بدونِ نیاز به تأییدِ اضافه</small></span></button>' +
        st.people.map(function (p) { return '<button type="button" class="sf-opt' + (m.person === p.id ? ' on' : '') + '" data-p="' + esc(p.id) + '">' + av(p.fullName, p.imageUrl) + '<span class="grow"><b>' + esc(p.fullName) + '</b><small>' + esc(p.relation) + '</small></span></button>'; }).join('') +
        '<button type="button" class="sf-opt" data-p="+" style="border-style:dashed"><span class="sf-av sm">' + ico('plus') + '</span><span class="grow"><b>فردِ جدید</b><small>با عکس و کدملی (۴ رقمِ آخر)</small></span></button></div></div>';
      body += '<div class="sf-field"><span class="sf-lab">اعتبارِ بلیت</span><div class="sf-seg" id="sfDays">' + [[1, 'امروز'], [2, 'تا فردا'], [3, '۳ روز']].map(function (d) { return '<button type="button" data-d="' + d[0] + '" class="' + (m.days === d[0] ? 'on' : '') + '">' + d[1] + '</button>'; }).join('') + '</div></div>';
      if (m.person !== 'self') body += '<div class="sf-switch"><div class="grow"><b>تأییدِ لحظه‌ایِ من</b>هنگامِ اسکن، به شما اعلان می‌رسد و بدونِ تأییدِ شما کودک تحویل نمی‌شود.</div><button type="button" class="sf-tg' + (m.approval ? ' on' : '') + '" id="sfApr" aria-label="تأییدِ لحظه‌ای" aria-pressed="' + m.approval + '"></button></div>';
      body += '<div class="sf-field"><label for="sfNote">یادداشت برایِ معلم <small style="font-weight:500">(اختیاری)</small></label><input class="sf-in" id="sfNote" maxlength="160" placeholder="مثلاً: امروز زودتر می‌آید" value="' + esc(m.note) + '"></div>';
      sh.body(body);
      sh.foot('<button type="button" class="sf-btn pri block" id="sfGo">' + ico('qr') + ' صدورِ بلیت</button>');
      var b = sh.body();
      Array.prototype.forEach.call(b.querySelectorAll('[data-k]'), function (x) { x.addEventListener('click', function () { var id = x.getAttribute('data-k'), i = m.kids.indexOf(id); if (i >= 0) m.kids.splice(i, 1); else m.kids.push(id); m.note = b.querySelector('#sfNote').value; draw(); }); });
      Array.prototype.forEach.call(b.querySelectorAll('[data-p]'), function (x) { x.addEventListener('click', function () { var v = x.getAttribute('data-p'); m.note = b.querySelector('#sfNote').value; if (v === '+') { openPerson(view, null, function (id) { m.person = id; draw(); }); return; } m.person = v; m.approval = v !== 'self'; draw(); }); });
      Array.prototype.forEach.call(b.querySelectorAll('[data-d]'), function (x) { x.addEventListener('click', function () { m.days = +x.getAttribute('data-d'); m.note = b.querySelector('#sfNote').value; draw(); }); });
      var apr = b.querySelector('#sfApr'); if (apr) apr.addEventListener('click', function () { m.approval = !m.approval; m.note = b.querySelector('#sfNote').value; draw(); });
      sh.foot().querySelector('#sfGo').addEventListener('click', function () {
        m.note = b.querySelector('#sfNote').value; if (!m.kids.length) return toast('حداقل یک فرزند را انتخاب کنید.', 'error');
        var btn = this; btn.disabled = true;
        api('pickup', 'createPickup', { studentIds: m.kids, personId: m.person, days: m.days, needApproval: m.approval, note: m.note }).then(function (r) {
          if (!r.success) { btn.disabled = false; return toast(r.message || 'خطا', 'error'); }
          S.buzz(30); sh.close(); refreshParent(view).then(function () { openTicket(view, r.pickup.id); });
        }).catch(function (e) { btn.disabled = false; toast(e.message || 'خطا', 'error'); });
      });
    }
    draw();
  }

  /* ---------- فردِ مجاز ---------- */
  function openPerson(view, person, done) {
    var rel = person ? person.relation : '';
    var sh = S.sheet({ title: person ? 'ویرایشِ فردِ مجاز' : 'افزودنِ فردِ مجاز', body: '' });
    var photo;
    var body = H.photoPickerHtml('sfPhFile', 'sfPhPrev', 'عکسِ چهره (اختیاری؛ شناسایی را آسان‌تر می‌کند)', person ? person.fullName : '', person ? person.imageUrl : '') +
      '<div class="sf-field"><label for="sfPn">نام و نام‌خانوادگی</label><input class="sf-in" id="sfPn" maxlength="60" value="' + esc(person ? person.fullName : '') + '" autocomplete="off"></div>' +
      '<div class="sf-field"><span class="sf-lab">نسبت با کودک</span><div class="sf-pills" id="sfRel">' + RELATIONS.map(function (r) { return '<button type="button" class="sf-pill' + (r === rel ? ' on' : '') + '" data-r="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') + '</div></div>' +
      '<div class="sf-field"><label for="sfId4">چهار رقمِ آخرِ کدملی</label><input class="sf-in" id="sfId4" inputmode="numeric" maxlength="4" dir="ltr" placeholder="••••" value="' + esc(person ? person.idLast4 : '') + '" style="letter-spacing:.3em;text-align:center"></div>' +
      '<div class="sf-field"><label for="sfPh">تلفن <small style="font-weight:500">(اختیاری)</small></label><input class="sf-in" id="sfPh" inputmode="tel" dir="ltr" maxlength="20" value="' + esc(person ? person.phone || '' : '') + '"></div>' +
      '<p style="margin:0;color:var(--sf-mut);font-size:12.5px;line-height:1.9">معلم هنگامِ تحویل، این چهار رقم (و عکس، اگر گذاشته باشید) را با کارتِ شناساییِ فرد تطبیق می‌دهد.</p>';
    sh.body(body);
    sh.foot('<button type="button" class="sf-btn pri" id="sfSave">ذخیره</button>' + (person ? '<button type="button" class="sf-btn bad" id="sfDel">حذفِ فرد</button>' : ''));
    photo = H.wirePhotoPicker('sfPhFile', 'sfPhPrev', person ? person.imageUrl : '');
    var b = sh.body();
    b.querySelector('#sfRel').addEventListener('click', function (e) { var t = e.target.closest('[data-r]'); if (!t) return; rel = t.getAttribute('data-r'); Array.prototype.forEach.call(b.querySelectorAll('#sfRel .sf-pill'), function (x) { x.classList.toggle('on', x === t); }); });
    sh.foot().querySelector('#sfSave').addEventListener('click', function () {
      var btn = this; btn.disabled = true;
      api('pickup', 'savePerson', { personId: person ? person.id : undefined, fullName: b.querySelector('#sfPn').value, relation: rel, idLast4: b.querySelector('#sfId4').value, phone: b.querySelector('#sfPh').value, imageUrl: photo.url }).then(function (r) {
        btn.disabled = false; if (!r.success) return toast(r.message || 'خطا', 'error');
        toast('ذخیره شد', 'success'); sh.close(); refreshParent(view).then(function () { if (done) done(r.id); });
      }).catch(function (e) { btn.disabled = false; toast(e.message || 'خطا', 'error'); });
    });
    var del = sh.foot().querySelector('#sfDel');
    if (del) del.addEventListener('click', function () {
      if (!window.confirm('این فرد حذف شود؟ بلیت‌هایِ فعالِ او هم لغو می‌شود.')) return;
      api('pickup', 'removePerson', { personId: person.id }).then(function (r) { if (!r.success) return toast(r.message || 'خطا', 'error'); sh.close(); refreshParent(view); });
    });
  }

  /* ---------- بلیت (QR) ---------- */
  var TYPE_FA = { Created: 'بلیت صادر شد', Scanned: 'QR اسکن شد', ParentApproved: 'شما تأیید کردید', ParentDeclined: 'شما رد کردید', Handover: 'تحویل داده شد', Cancelled: 'لغو شد', Suspicious: 'مورد مشکوک' };
  function svgToPng(svg, size) {
    return new Promise(function (ok, bad) {
      var blob = new Blob([svg], { type: 'image/svg+xml' }), url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () { var c = document.createElement('canvas'); c.width = c.height = size; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, size, size); x.drawImage(img, 24, 24, size - 48, size - 48); URL.revokeObjectURL(url); c.toBlob(function (b) { b ? ok(b) : bad(new Error('png')); }, 'image/png'); };
      img.onerror = function () { URL.revokeObjectURL(url); bad(new Error('img')); }; img.src = url;
    });
  }
  function openTicket(view, id) {
    var sh = S.sheet({ title: 'بلیتِ تحویل', body: '<div class="loading-block"><div class="spinner"></div></div>', wide: false, onClose: function () { refreshParent(view); } }), last = '', data = null;
    function paint(d) {
      data = d; var p = d.pickup, active = p.status === 'Active', pend = active && p.approval === 'Pending';
      var done = p.status === 'Completed';
      var h = '';
      if (pend) h += '<div class="sf-banner"><div class="grow"><b>' + esc(p.person.name) + '</b> همین حالا QR را به معلم نشان داد. اجازه‌یِ تحویل می‌دهید؟</div><button type="button" class="sf-btn ok sm" data-ap="1">تأیید</button><button type="button" class="sf-btn bad sm" data-ap="0">رد</button></div>';
      if (done) h += '<div class="sf-done"><div class="big">' + ico('check').replace('class="sf-ic"', '') + '</div><b>تحویل انجام شد ✅</b></div>';
      h += '<div class="sf-qrcard' + (active ? '' : ' dim') + '">' + d.svg + (active ? '' : '<div class="stamp">' + (S.STATUS[p.status] || ['', ''])[0] + '</div>') + '</div>';
      h += '<p class="sf-code">' + esc(d.codeSpaced) + '</p><p class="sf-codehint">کدِ ۶ رقمی (اگر دوربینِ معلم کار نکرد)</p>';
      h += '<div class="sf-kv"><div><span class="k">کودک</span><b>' + esc(kidNames(p)) + '</b></div><div><span class="k">تحویل‌گیرنده</span><b>' + esc(p.person.name) + ' <small style="color:var(--sf-mut);font-weight:500">(' + esc(p.person.relation) + ')</small></b></div><div><span class="k">اعتبار</span><b>' + S.until(p.validTo) + '</b></div><div><span class="k">وضعیت</span>' + chipFor(p.status) + '</div></div>';
      if (d.events && d.events.length) h += '<ul class="sf-tl">' + d.events.map(function (e) { return '<li><span>' + (TYPE_FA[e.type] || e.type) + '<small>' + S.time(e.at) + (e.by ? ' · ' + esc(e.by) : '') + '</small></span></li>'; }).join('') + '</ul>';
      sh.body(h);
      sh.foot(active ? '<button type="button" class="sf-btn pri" id="sfShare">' + ico('share') + ' اشتراک‌گذاری</button><button type="button" class="sf-btn" id="sfSave">' + ico('download') + ' ذخیره‌ی تصویر</button><button type="button" class="sf-btn bad" id="sfCancel">لغوِ بلیت</button>' : '');
      var b = sh.body(), f = sh.foot();
      Array.prototype.forEach.call(b.querySelectorAll('[data-ap]'), function (x) { x.addEventListener('click', function () { respond(view, p.id, x.getAttribute('data-ap') === '1').then(poll); }); });
      var shr = f.querySelector('#sfShare'); if (shr) shr.addEventListener('click', function () {
        var text = 'کارتِ تحویلِ ' + kidNames(p) + ' — آکادمی حانا\nتحویل‌گیرنده: ' + p.person.name + '\nکدِ دستی: ' + d.codeSpaced + '\nاعتبار: ' + S.until(p.validTo);
        svgToPng(d.svg, 720).then(function (blob) {
          var file = new File([blob], 'hana-pickup.png', { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: 'کارتِ تحویل', text: text + '\n' + d.url });
          if (navigator.share) return navigator.share({ title: 'کارتِ تحویل', text: text, url: d.url });
          return navigator.clipboard.writeText(text + '\n' + d.url).then(function () { toast('لینکِ کارت کپی شد', 'success'); });
        }).catch(function (e) { if (e && e.name === 'AbortError') return; try { navigator.clipboard.writeText(d.url); toast('لینکِ کارت کپی شد', 'success'); } catch (x) { toast('اشتراک‌گذاری ممکن نشد', 'error'); } });
      });
      var sv = f.querySelector('#sfSave'); if (sv) sv.addEventListener('click', function () {
        svgToPng(d.svg, 1000).then(function (blob) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hana-pickup-' + d.codeSpaced.replace(/\s/g, '') + '.png'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); }).catch(function () { toast('ذخیره ممکن نشد', 'error'); });
      });
      var cn = f.querySelector('#sfCancel'); if (cn) cn.addEventListener('click', function () {
        if (!window.confirm('این بلیت لغو شود؟ دیگر قابلِ استفاده نخواهد بود.')) return;
        api('pickup', 'cancelPickup', { pickupId: p.id }).then(function (r) { if (!r.success) return toast(r.message || 'خطا', 'error'); toast('بلیت لغو شد', 'info'); sh.close(); });
      });
    }
    function poll() {
      return api('pickup', 'getTicket', { pickupId: id }).then(function (d) {
        if (!sh.isOpen()) return; if (!d.success) { sh.body('<div class="sf-empty">' + esc(d.message || 'بلیت پیدا نشد') + '</div>'); return; }
        var sig = d.pickup.status + '|' + d.pickup.approval + '|' + d.events.length;
        if (sig !== last) { var fresh = last !== ''; last = sig; paint(d); if (fresh) S.buzz(20); }
      }).catch(function () { /* آفلاین */ });
    }
    poll(); every(5000, poll, function () { return sh.isOpen(); });
  }

  /* ======================================================================
   *  کادر (معلم / مدیر / مؤسس)
   * ====================================================================== */
  var isAdmin = function () { return H.STATE.session.role === 'Manager' || H.STATE.session.role === 'Founder'; };
  var tab = 'today';
  function loadStaff(view) {
    view.innerHTML = '<div class="sf"><div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div></div>';
    var jobs = [api('pickup', 'board', {})]; if (isAdmin() && tab !== 'today') jobs.push(tab === 'history' ? api('pickup', 'history', {}) : api('pickup', 'getSettings', {}));
    return Promise.all(jobs).then(function (r) { renderStaff(view, r[0], r[1]); }).catch(function (e) { view.innerHTML = H.emptyState('shield', 'خطا در ارتباط با سرور', e.message || ''); });
  }
  function boardRow(p, admin) {
    var done = p.status === 'Completed', off = p.status !== 'Active';
    var allHanded = p.students.every(function (k) { return p.handed[k.id]; });
    return '<button type="button" class="sf-row sf-tk' + (off ? ' off' : (p.approval === 'Pending' ? ' warn' : '')) + '" data-pk="' + esc(p.id) + '">' + kidAvs(p) +
      '<span class="grow"><b>' + esc(kidNames(p)) + '</b><small>' + esc(p.person.name) + ' · ' + esc(p.person.relation) + '</small><small>' + (done ? 'تحویل شد' : 'اعتبار: ' + S.until(p.validTo)) + '</small></span>' +
      '<span style="display:grid;gap:6px;justify-items:end">' + chipFor(p.status) + (p.status === 'Active' && p.approval === 'Pending' ? '<span class="sf-chip warn">منتظرِ تأییدِ ولی</span>' : '') + (p.status === 'Active' && p.approval === 'Approved' ? '<span class="sf-chip ok">ولی تأیید کرد</span>' : '') + (!allHanded && done ? '' : '') + '</span></button>';
  }
  function renderStaff(view, board, extra) {
    var adm = isAdmin(), list = (board && board.pickups) || [];
    var h = '<div class="sf">';
    h += '<section class="sf-hero"><h2>' + (adm ? 'تحویلِ امن' : 'تحویلِ کودک') + '</h2><p>QRِ بلیتِ ولی یا فردِ مجاز را اسکن کنید. سامانه امضا، مهلت و تأییدِ ولی را بررسی می‌کند و شما فقط هویتِ فرد را تطبیق می‌دهید.</p>' +
      '<div class="sf-hero-acts"><button type="button" class="sf-btn light" id="sfScan">' + ico('scan') + ' اسکنِ QR</button><button type="button" class="sf-btn glass" id="sfCode">' + ico('keyboard') + ' ورودِ کد</button></div></section>';
    if (adm) h += '<div class="sf-seg" id="sfTabs">' + [['today', 'امروز'], ['history', 'تاریخچه و هشدار'], ['settings', 'تنظیمات']].map(function (t) { return '<button type="button" data-t="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
    if (!adm || tab === 'today') {
      h += '<section class="sf-card"><h3 class="sf-h">' + ico('clock') + ' تحویل‌هایِ امروز <small>' + fa(list.length) + '</small></h3>' + (list.length ? '<div class="sf-list">' + list.map(function (p) { return boardRow(p, adm); }).join('') + '</div>' : S.empty('shield', 'هنوز بلیتی برایِ امروز صادر نشده است.')) + '</section>';
    } else if (tab === 'history' && extra) {
      var c = extra.counts || {};
      h += '<div class="sf-stats">' + [['Active', 'فعال'], ['Completed', 'تحویل‌شده'], ['Cancelled', 'لغوشده'], ['Blocked', 'مسدود']].map(function (k) { return '<div class="sf-stat"><b>' + fa(c[k[0]] || 0) + '</b><span>' + k[1] + '</span></div>'; }).join('') + '</div>';
      if (extra.suspicious && extra.suspicious.length) h += '<section class="sf-card"><h3 class="sf-h" style="color:var(--sf-bad)">' + ico('alert') + ' موارد مشکوک</h3><ul class="sf-tl">' + extra.suspicious.map(function (e) { return '<li><span>' + esc(e.details || 'مشکوک') + '<small>' + S.dateTime(e.at) + (e.by ? ' · ' + esc(e.by) : '') + '</small></span></li>'; }).join('') + '</ul></section>';
      h += '<section class="sf-card"><h3 class="sf-h">همه‌ی بلیت‌ها</h3>' + ((extra.pickups || []).length ? '<div class="sf-list">' + extra.pickups.map(function (p) { return boardRow(p, true); }).join('') + '</div>' : S.empty('shield', 'سابقه‌ای ثبت نشده است.')) + '</section>';
    } else if (tab === 'settings' && extra && extra.settings) {
      var s = extra.settings;
      h += '<section class="sf-card sf-list"><h3 class="sf-h">' + ico('shield') + ' قوانینِ امنیتی</h3>' +
        '<div class="sf-switch"><div class="grow"><b>تطبیقِ کارتِ شناسایی (برایِ غیرِ والد)</b>معلم باید عکس و ۴ رقمِ آخر را تأیید کند.</div><button type="button" class="sf-tg' + (s.requireIdCheck ? ' on' : '') + '" data-set="requireIdCheck"></button></div>' +
        '<div class="sf-switch"><div class="grow"><b>تأییدِ لحظه‌ایِ ولی (پیش‌فرض)</b>برایِ بلیتِ فردِ غیرِ والد، با اسکن از ولی تأیید گرفته می‌شود.</div><button type="button" class="sf-tg' + (s.requireApprovalForOthers ? ' on' : '') + '" data-set="requireApprovalForOthers"></button></div></section>';
    }
    h += '</div>'; view.innerHTML = h;
    view.querySelector('#sfScan').addEventListener('click', function () { openScanner(view); });
    view.querySelector('#sfCode').addEventListener('click', function () { openManual(view); });
    Array.prototype.forEach.call(view.querySelectorAll('[data-t]'), function (b) { b.addEventListener('click', function () { tab = b.getAttribute('data-t'); loadStaff(view); }); });
    Array.prototype.forEach.call(view.querySelectorAll('[data-set]'), function (b) { b.addEventListener('click', function () { var o = {}; o[b.getAttribute('data-set')] = !b.classList.contains('on'); api('pickup', 'saveSettings', o).then(function (r) { if (r.success) { b.classList.toggle('on'); toast('ذخیره شد', 'success'); } }); }); });
    Array.prototype.forEach.call(view.querySelectorAll('[data-pk]'), function (b) { b.addEventListener('click', function () { if (adm) openDetail(b.getAttribute('data-pk')); else toast('برای تحویل، QRِ بلیت را اسکن کنید.', 'info'); }); });
  }
  function openDetail(id) {
    var sh = S.sheet({ title: 'جزئیاتِ بلیت', body: '<div class="loading-block"><div class="spinner"></div></div>' });
    api('pickup', 'pickupDetail', { pickupId: id }).then(function (d) {
      if (!d.success) return sh.body('<div class="sf-empty">' + esc(d.message) + '</div>'); var p = d.pickup;
      sh.body('<div class="sf-who">' + av(p.person.name, p.person.imageUrl, 'lg') + '<div class="grow"><b>' + esc(p.person.name) + '</b><small>' + esc(p.person.relation) + '</small>' + (p.person.idLast4 ? '<span class="last4">' + esc(p.person.idLast4) + '</span>' : '') + '</div></div>' +
        '<div class="sf-kv"><div><span class="k">کودک</span><b>' + esc(kidNames(p)) + '</b></div><div><span class="k">ولی</span><b>' + esc(d.parentName) + '</b></div><div><span class="k">اعتبار</span><b>' + S.until(p.validTo) + '</b></div><div><span class="k">وضعیت</span>' + chipFor(p.status) + '</div></div>' +
        '<ul class="sf-tl">' + d.events.map(function (e) { return '<li><span>' + (TYPE_FA[e.type] || e.type) + (e.details ? ' — ' + esc(e.details) : '') + '<small>' + S.dateTime(e.at) + (e.by ? ' · ' + esc(e.by) : '') + '</small></span></li>'; }).join('') + '</ul>');
    });
  }

  /* ---------- اسکنر ---------- */
  var TOKEN_RE = /\/p\/([\w-]{4,40}\.[\w-]{24})/, RAW_RE = /^([\w-]{4,40}\.[\w-]{24})$/;
  function extract(text) { var m = String(text || '').match(TOKEN_RE) || String(text || '').trim().match(RAW_RE); return m ? m[1] : null; }
  function loadJsQR() { return new Promise(function (ok, bad) { if (window.jsQR) return ok(); var s = document.createElement('script'); s.src = '/vendor/jsQR.js'; s.onload = ok; s.onerror = bad; document.head.appendChild(s); }); }
  function openScanner(view) {
    var wrap = document.createElement('div'); wrap.className = 'sf-scan'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', 'اسکنِ QR');
    wrap.innerHTML = '<video playsinline muted autoplay></video><div class="sf-scan-top"><h3>اسکنِ QRِ تحویل</h3><button type="button" class="sf-x" aria-label="بستن">' + ico('x').replace('class="sf-ic"', '') + '</button></div>' +
      '<div class="sf-scan-mid"><div class="sf-frame"><i></i><i></i><i></i><i></i></div></div><div class="sf-scan-bot"><p class="sf-scan-msg" id="sfScMsg">QR را داخلِ کادر بگیرید</p><button type="button" class="sf-btn block" id="sfScCode">' + ico('keyboard') + ' ورودِ کدِ ۶ رقمی</button></div>';
    document.body.appendChild(wrap);
    var video = wrap.querySelector('video'), msg = wrap.querySelector('#sfScMsg'), stream = null, stopped = false, detector = null, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    function stop() { stopped = true; try { stream && stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* */ } document.removeEventListener('keydown', onKey, true); wrap.remove(); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); stop(); } }
    document.addEventListener('keydown', onKey, true);
    wrap.querySelector('.sf-x').addEventListener('click', stop);
    wrap.querySelector('#sfScCode').addEventListener('click', function () { stop(); openManual(view); });
    function found(text) {
      var t = extract(text);
      if (!t) { msg.textContent = 'این QR مالِ تحویلِ حانا نیست.'; return false; }
      S.buzz(40); stop(); runVerify(view, { token: t }); return true;
    }
    var lastTry = 0;
    function tick() {
      if (stopped) return;
      var now = Date.now();
      if (now - lastTry > 140 && video.readyState >= 2) {
        lastTry = now;
        if (detector) { detector.detect(video).then(function (codes) { if (codes && codes[0] && !stopped) found(codes[0].rawValue); }).catch(function () { /* */ }); }
        else if (window.jsQR) {
          var w = 480, hgt = Math.round(w * video.videoHeight / video.videoWidth) || 360; canvas.width = w; canvas.height = hgt; ctx.drawImage(video, 0, 0, w, hgt);
          var img = ctx.getImageData(0, 0, w, hgt), code = window.jsQR(img.data, w, hgt, { inversionAttempts: 'dontInvert' }); if (code && code.data) found(code.data);
        }
      }
      requestAnimationFrame(tick);
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg.textContent = 'این مرورگر دوربین را پشتیبانی نمی‌کند (یا صفحه امن نیست). از «ورودِ کد» استفاده کنید.'; return; }
    var prep = ('BarcodeDetector' in window) ? window.BarcodeDetector.getSupportedFormats().then(function (f) { if (f.indexOf('qr_code') >= 0) detector = new window.BarcodeDetector({ formats: ['qr_code'] }); }).catch(function () { /* */ }) : Promise.resolve();
    prep.then(function () { return detector ? null : loadJsQR(); }).catch(function () { /* jsQR نشد */ })
      .then(function () { return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); })
      .then(function (s) { if (stopped) { s.getTracks().forEach(function (t) { t.stop(); }); return; } stream = s; video.srcObject = s; return video.play().then(tick); })
      .catch(function (e) { msg.textContent = (e && e.name === 'NotAllowedError') ? 'اجازه‌یِ دوربین داده نشد. در تنظیماتِ مرورگر/اپ دوربین را مجاز کنید، یا از «ورودِ کد» استفاده کنید.' : 'دوربین در دسترس نیست. از «ورودِ کد» استفاده کنید.'; });
  }
  function openManual(view) {
    var sh = S.sheet({ title: 'ورودِ کدِ ۶ رقمی', body: '<div class="sf-field"><label for="sfMc">کدی که ولی/فردِ مجاز نشان می‌دهد</label><input class="sf-in" id="sfMc" inputmode="numeric" maxlength="7" dir="ltr" autocomplete="one-time-code" placeholder="••• •••" style="font-size:26px;text-align:center;letter-spacing:.25em;min-height:64px"></div>', foot: '<button type="button" class="sf-btn pri block" id="sfMcGo">بررسی</button>' });
    var inp = sh.body().querySelector('#sfMc'); setTimeout(function () { inp.focus(); }, 80);
    function go() { var v = inp.value.replace(/\D/g, ''); if (v.length !== 6) return toast('کد باید ۶ رقم باشد.', 'error'); sh.close(); runVerify(view, { code: v }); }
    sh.foot().querySelector('#sfMcGo').addEventListener('click', go); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
  }

  /* ---------- نتیجه‌یِ اسکن ---------- */
  function runVerify(view, q) {
    var sh = S.sheet({ title: 'نتیجه‌یِ بررسی', body: '<div class="loading-block"><div class="spinner"></div> در حال بررسیِ امضا…</div>', onClose: function () { if (view.isConnected) loadStaff(view); } });
    api('pickup', 'verify', q).then(function (r) { if (!sh.isOpen()) return; paintResult(sh, r, q, view); }).catch(function (e) { sh.body('<div class="sf-empty">' + esc(e.message || 'خطا در ارتباط') + '</div>'); });
  }
  var BAD_HELP = { forged: 'کودک را تحویل ندهید و موضوع را به مدیر اطلاع دهید.', completed: 'این QR قبلاً استفاده شده؛ احتمالاً کپی یا اسکرین‌شات است. به مدیر اطلاع داده شد.', expired: 'ولی باید بلیتِ تازه صادر کند.', cancelled: 'ولی این بلیت را لغو کرده است.', blocked: 'این بلیت مسدود شده است.', locked: '' };
  function paintResult(sh, r, q, view) {
    if (!r.success) return sh.body('<div class="sf-empty">' + esc(r.message || 'خطا') + '</div>');
    if (!r.valid) {
      S.buzz([60, 40, 60]); sh.title('بلیت نامعتبر');
      sh.body('<div class="sf-verdict bad">' + ico('ban') + '<div>' + esc(r.message || 'نامعتبر') + '<small>' + esc(BAD_HELP[r.reason] || '') + '</small></div></div>' + (r.pickup ? '<div class="sf-kv"><div><span class="k">تحویل‌گیرنده</span><b>' + esc(r.pickup.person.name) + '</b></div></div>' : ''));
      sh.foot('<button type="button" class="sf-btn block" data-close>بستن</button>'); sh.foot().querySelector('[data-close]').addEventListener('click', sh.close); return;
    }
    var p = r.pickup, need = r.settings && r.settings.requireIdCheck && !p.person.isSelf, checked = false, current = { approval: p.approval, handed: p.handed };
    function ready() { var apprOk = !p.needApproval || current.approval === 'Approved'; return apprOk && r.canConfirm.length > 0 && (!need || checked); }
    function paint() {
      var wait = p.needApproval && current.approval !== 'Approved', declined = current.approval === 'Declined';
      var h = '<div class="sf-verdict ' + (wait ? 'wait' : 'ok') + '">' + ico(wait ? 'clock' : 'shield') + '<div>' + (declined ? 'ولی تحویل را رد کرد' : wait ? 'در انتظارِ تأییدِ ولی…' : 'بلیتِ معتبر ✓') + '<small>' + (declined ? 'کودک را تحویل ندهید.' : wait ? 'به ولی اعلان رفت؛ به‌محضِ تأیید این صفحه خودکار به‌روز می‌شود.' : 'امضایِ دیجیتال و مهلت تأیید شد' + (p.needApproval ? '؛ ولی هم تأیید کرد.' : '.')) + '</small></div></div>';
      h += '<div class="sf-who">' + av(p.person.name, p.person.imageUrl, 'lg') + '<div class="grow"><b>' + esc(p.person.name) + '</b><small style="color:var(--sf-mut)">' + esc(p.person.relation) + '</small>' + (p.person.idLast4 ? '<div><span class="last4">' + esc(p.person.idLast4) + '</span></div>' : '<div><span class="sf-chip ok">خودِ ولی</span></div>') + '</div></div>';
      if (p.note) h += '<div class="sf-kv"><div><span class="k">یادداشتِ ولی</span><b>' + esc(p.note) + '</b></div></div>';
      h += '<div class="sf-list">' + p.students.map(function (k) {
        var done = current.handed[k.id], mine = r.canConfirm.indexOf(k.id) >= 0;
        return '<div class="sf-row">' + av(k.name, k.imageUrl) + '<span class="grow"><b>' + esc(k.name) + '</b><small>' + esc(k.className) + (k.allergies ? ' · ⚠️ حساسیت: ' + esc(k.allergies) : '') + '</small></span>' + (done ? '<span class="sf-chip ok">تحویل شد</span>' : mine ? '<span class="sf-chip warn">منتظرِ تحویل</span>' : '<span class="sf-chip off">معلمِ دیگر</span>') + '</div>';
      }).join('') + '</div>';
      if (need && r.canConfirm.length) h += '<label class="sf-check"><input type="checkbox" id="sfIdc"' + (checked ? ' checked' : '') + '><span>' + (p.person.imageUrl ? 'عکسِ فرد و چهار رقمِ آخرِ کدملی' : 'چهار رقمِ آخرِ کدملیِ فرد') + ' را با <b>کارتِ شناسایی</b> تطبیق دادم.</span></label>';
      sh.title('نتیجه‌یِ بررسی'); sh.body(h);
      sh.foot('<button type="button" class="sf-btn ok" id="sfOk">' + ico('check') + ' تحویل شد</button><button type="button" class="sf-btn bad" id="sfNo">مشکوک است</button>');
      var b = sh.body(), f = sh.foot(), ok = f.querySelector('#sfOk'); ok.disabled = !ready();
      var c = b.querySelector('#sfIdc'); if (c) c.addEventListener('change', function () { checked = c.checked; ok.disabled = !ready(); });
      ok.addEventListener('click', function () {
        ok.disabled = true;
        api('pickup', 'confirmHandover', { pickupId: p.id, idChecked: checked, studentIds: r.canConfirm }).then(function (x) {
          if (!x.success) { ok.disabled = false; return toast(x.message || 'خطا', 'error'); }
          S.buzz(40); sh.title('انجام شد'); sh.body('<div class="sf-done"><div class="big">' + ico('check').replace('class="sf-ic"', '') + '</div><b>تحویل ثبت شد ✅</b><small style="color:var(--sf-mut)">به ولی اعلان رفت.</small></div>'); sh.foot('<button type="button" class="sf-btn pri block" data-close>بستن</button>'); sh.foot().querySelector('[data-close]').addEventListener('click', sh.close);
        }).catch(function (e) { ok.disabled = false; toast(e.message || 'خطا', 'error'); });
      });
      f.querySelector('#sfNo').addEventListener('click', function () { reject(sh, p); });
    }
    paint();
    if (p.needApproval && current.approval !== 'Approved') {
      every(3000, function () { api('pickup', 'peek', { pickupId: p.id }).then(function (x) { if (!x.success || !sh.isOpen()) return; if (x.approval !== current.approval) { current.approval = x.approval; current.handed = x.handed; if (x.status !== 'Active' && x.approval !== 'Declined') { r.canConfirm = []; } S.buzz(30); paint(); } }).catch(function () { /* */ }); }, function () { return sh.isOpen() && current.approval !== 'Approved' && current.approval !== 'Declined'; });
    }
  }
  function reject(sh, p) {
    sh.title('چرا تحویل داده نمی‌شود؟');
    sh.body('<div class="sf-field"><label for="sfRs">دلیل (برایِ مدیر و ولی ثبت می‌شود)</label><textarea class="sf-ta" id="sfRs" maxlength="200" placeholder="مثلاً: عکس با فرد نمی‌خواند / کارتِ شناسایی ارائه نشد"></textarea></div>');
    sh.foot('<button type="button" class="sf-btn bad" id="sfRj">مسدود کردنِ تحویل</button><button type="button" class="sf-btn" data-close>انصراف</button>');
    sh.foot().querySelector('[data-close]').addEventListener('click', sh.close);
    sh.foot().querySelector('#sfRj').addEventListener('click', function () {
      api('pickup', 'rejectPickup', { pickupId: p.id, reason: sh.body().querySelector('#sfRs').value }).then(function (x) { if (!x.success) return toast(x.message || 'خطا', 'error'); toast('تحویل مسدود شد و به ولی/مدیر اطلاع داده شد.', 'info'); sh.close(); });
    });
  }

  /* ---------- ثبتِ مسیر ---------- */
  var prev = H.ROUTES.pickup;
  H.ROUTES.pickup = function (view) {
    clearTimers();
    if (!H.STATE.session) return prev ? prev(view) : null;
    return H.STATE.session.role === 'Parent' ? loadParent(view).then(function () { every(8000, function () { api('pickup', 'myPickups', {}).then(function (r) { var sig = JSON.stringify((r.pickups || []).map(function (p) { return [p.id, p.status, p.approval]; })); if (view.__sig !== undefined && sig !== view.__sig) { st.pickups = r.pickups || []; renderParent(view); } view.__sig = sig; }).catch(function () { /* */ }); }, function () { return view.isConnected && !!view.querySelector('.sf'); }); })
      : loadStaff(view);
  };
})();
