/* ==========================================================================
 *  panel-consent-studio.js — «فرم‌های رضایت»: استودیوی ساخت (پیش‌نمایشِ زندهٔ نمایِ والد، ذخیرهٔ خودکار، انتشارِ دومرحله‌ای) و کتابخانهٔ قالب‌ها
 *  باید بعد از panel-consent.js لود شود.
 * ========================================================================== */
(function () {
  'use strict';
  var HC = window.HanaConsent; if (!HC) return;
  var fa = HC.fa, esc = HC.esc, ico = HC.ico, byId = HC.byId, call = HC.call, toast = HC.toast, CATS = HC.CATS;

  var INSERTS = [['{نام_فرزند}', 'نامِ فرزند'], ['{نام_ولی}', 'نامِ ولی'], ['{کلاس}', 'کلاس'], ['{مؤسسه}', 'نامِ مؤسسه'], ['…', 'جای‌خالی']];
  var CLAUSE_IDEAS = {
    Trip: ['از برنامه، مقصد و زمانِ اردو مطلع شده‌ام.', 'با همراهیِ مربیانِ مؤسسه موافقم.'], Photo: ['استفاده از تصاویر فقط در آلبومِ خصوصیِ والدین را می‌پذیرم.', 'می‌دانم هر زمان می‌توانم رضایت را پس بگیرم.'],
    Health: ['اطلاعاتِ تماسِ اضطراری را بازبینی کرده‌ام.', 'اقدامِ اولیه در شرایطِ اضطراری را می‌پذیرم.'], Pickup: ['فردِ معرفی‌شده را شخصاً مجاز کرده‌ام.', 'می‌دانم هنگامِ تحویل مدرکِ شناسایی بررسی می‌شود.'],
    Activity: ['توضیحاتِ فعالیت را خوانده‌ام.', 'لوازمِ موردنیاز را فراهم می‌کنم.'], Policy: ['مقرراتِ مؤسسه را مطالعه کرده‌ام.', 'به رعایتِ برنامه‌یِ ورود و خروج متعهدم.'], Other: ['متنِ فرم را کامل خوانده‌ام.']
  };
  var S = null, scopeOpts = null, saveTimer = null, saving = false, touchedServer = false;

  function blank() { return { formId: '', title: '', body: '', category: 'Other', scopeType: 'All', scopeIds: [], clauses: [], deadline: '', allowDecline: true, templateId: '', shared: false, tplId: '' }; }
  function fromForm(f) {
    var t = f.scopeType, ids = (f.scopeIds && f.scopeIds.length) ? f.scopeIds.slice() : (f.scopeId ? [f.scopeId] : []);
    return { formId: f.id, title: f.title, body: f.bodyText || '', category: f.category || 'Other', scopeType: t === 'Class' ? 'Classes' : t === 'Student' ? 'Students' : t, scopeIds: ids, clauses: (f.clauses || []).slice(), deadline: f.deadline || '', allowDecline: f.allowDecline !== false, templateId: f.templateId || '' };
  }
  function fromTpl(t) { var s = blank(); s.title = t.title; s.body = t.bodyText; s.category = t.category; s.clauses = (t.clauses || []).slice(); s.allowDecline = t.allowDecline !== false; s.templateId = String(t.id || '').indexOf('starter-') === 0 ? '' : (t.id || ''); return s; }
  function lsKey() { return 'studio.' + (S.tplMode ? 'tpl' : (S.formId || 'new')); }

  function audience() {
    if (!scopeOpts) return { n: 0, label: '' };
    var st = scopeOpts.students || [];
    if (S.scopeType === 'All') return { n: st.length, label: 'همه‌یِ دانش‌آموزان' };
    if (S.scopeType === 'Classes') { var n = st.filter(function (x) { return S.scopeIds.indexOf(x.classId) > -1; }).length; return { n: n, label: fa(S.scopeIds.length) + ' کلاس' }; }
    return { n: S.scopeIds.length, label: fa(S.scopeIds.length) + ' دانش‌آموز' };
  }
  function sampleStudent() {
    if (!scopeOpts) return null; var st = scopeOpts.students || [];
    var pool = S.scopeType === 'All' ? st : S.scopeType === 'Classes' ? st.filter(function (x) { return S.scopeIds.indexOf(x.classId) > -1; }) : st.filter(function (x) { return S.scopeIds.indexOf(x.id) > -1; });
    if (S.sampleId) { var f = pool.filter(function (x) { return x.id === S.sampleId; })[0]; if (f) return f; }
    return pool[0] || st[0] || null;
  }
  function className(id) { var c = (scopeOpts.classes || []).filter(function (x) { return x.id === id; })[0]; return c ? c.name : '…'; }
  function personalize(text) {
    var s = sampleStudent();
    return String(text || '').replace(/\{نام_فرزند\}/g, s ? s.name : 'نامِ فرزند').replace(/\{نام_ولی\}/g, 'نامِ ولی').replace(/\{کلاس\}/g, s ? className(s.classId) : 'کلاس').replace(/\{مؤسسه\}/g, 'مؤسسه');
  }

  /* ------------------------------ باز کردن ------------------------------ */
  HC.openStudio = function (o) {
    o = o || {}; touchedServer = false;
    var proceed = function () {
      if (o.templateMode) { S = o.tpl ? { tplMode: true, tplId: o.tpl.id, title: o.tpl.title, body: o.tpl.bodyText, category: o.tpl.category, clauses: (o.tpl.clauses || []).slice(), allowDecline: o.tpl.allowDecline !== false, shared: !!o.tpl.shared } : Object.assign(blank(), { tplMode: true, shared: HC.isAdmin() }); S.scopeType = 'All'; S.scopeIds = []; }
      else if (o.edit) S = fromForm(o.edit); else if (o.template) S = fromTpl(o.template); else S = blank();
      S.view = 'edit'; S.sampleId = '';
      var restored = null;
      if (!o.edit && !o.template && !o.templateMode) restored = HC.lsGet('studio.new', null);
      else if (o.edit) { var r = HC.lsGet('studio.' + o.edit.id, null); if (r && r.at && o.edit.updatedAt !== undefined && false) restored = r; }
      renderStudio(restored);
    };
    if (o.templateMode || scopeOpts) return proceed();
    call('getConsentScopeOptions').then(function (r) { if (!r.success) return HC.fail(r); scopeOpts = r; proceed(); });
  };

  function renderStudio(restored) {
    var admin = HC.isAdmin(); var tpl = S.tplMode;
    HC.openSheet({
      title: tpl ? (S.tplId ? 'ویرایشِ قالب' : 'قالبِ جدید') : (S.formId ? 'ویرایشِ فرم' : 'فرمِ رضایتِ جدید'), sub: tpl ? 'قالب‌ها را یک‌بار می‌نویسید و بارها استفاده می‌کنید.' : (admin ? 'با انتشار، فرم فوراً برایِ والدین ارسال می‌شود.' : 'پس از تأییدِ مدیریت برایِ والدین ارسال می‌شود.'),
      xwide: true, persist: true, cls: 'cf-studio-wrap', onEsc: function () { attemptClose(); },
      headExtra: '<span class="cf-savest" id="cfSaveSt" data-s="idle" aria-live="polite"></span><div class="cf-vtabs" role="tablist"><button type="button" role="tab" class="on" data-v="edit">نوشتن</button><button type="button" role="tab" data-v="prev">پیش‌نمایشِ والد</button></div>',
      body: '<div class="cf-studio" id="cfStudio" data-view="edit"><div class="cf-ed" id="cfEd"></div><aside class="cf-pv" id="cfPv" aria-label="پیش‌نمایشِ زندهٔ فرم از دیدِ والد"></aside></div>',
      foot: '<div class="cf-sfoot" id="cfSFoot"></div>',
      onClose: function () { clearTimeout(saveTimer); if (touchedServer) HC.reloadHub(); },
      onMount: function (w) { mountStudio(w, restored); }
    });
  }

  function mountStudio(w, restored) {
    drawEditor(); drawPreview(); drawFoot();
    if (restored && (restored.title || restored.body)) {
      var bn = document.createElement('div'); bn.className = 'cf-restore'; bn.innerHTML = ico('undo', 16) + '<span>پیش‌نویسِ ذخیره‌نشده‌ای پیدا شد (' + HC.ago(restored.at) + ')</span><button type="button" class="cf-btn sm" data-r="1">بازیابی</button><button type="button" class="cf-btn sm" data-r="0">نادیده</button>';
      w.querySelector('#cfEd').prepend(bn);
      bn.addEventListener('click', function (e) { var b = e.target.closest('[data-r]'); if (!b) return; if (b.getAttribute('data-r') === '1') { var keep = S.view; S = Object.assign(blank(), restored.s || {}); S.view = keep; drawEditor(); drawPreview(); drawFoot(); } else HC.lsDel('studio.new'); bn.remove(); });
    }
    w.querySelector('#cfShB').addEventListener('input', onInput);
    w.querySelector('#cfShB').addEventListener('click', onClick);
    w.querySelector('.cf-vtabs').addEventListener('click', function (e) { var b = e.target.closest('[data-v]'); if (!b) return; S.view = b.getAttribute('data-v'); byId('cfStudio').setAttribute('data-view', S.view); w.querySelectorAll('.cf-vtabs button').forEach(function (x) { x.classList.toggle('on', x === b); }); });
    w.querySelector('#cfSFoot').addEventListener('click', onFoot);
    setSaveSt('idle');
  }

  function chipsRow(items, cur, attr) { return '<div class="cf-chips">' + items.map(function (i) { return '<button type="button" class="cf-chip' + (cur === i[0] ? ' on' : '') + '" ' + attr + '="' + esc(i[0]) + '" aria-pressed="' + (cur === i[0]) + '">' + i[2] + esc(i[1]) + '</button>'; }).join('') + '</div>'; }

  function drawEditor() {
    var ed = byId('cfEd'); if (!ed) return; var keepScroll = ed.scrollTop; var tpl = S.tplMode;
    var h = '';
    h += '<section class="cf-sec"><header><span class="cf-no">۱</span><h4>محتوا</h4><button type="button" class="cf-btn sm" data-act="pickTpl">' + ico('library', 15) + 'شروع از قالب</button></header>' +
      '<label class="cf-fl"><span>عنوانِ فرم</span><input type="text" class="cf-in" id="cfSTitle" maxlength="120" value="' + esc(S.title) + '" placeholder="مثلاً: مجوزِ اردویِ باغِ گیاه‌شناسی" data-autofocus></label>' +
      '<div class="cf-fl"><span>دسته</span>' + chipsRow(Object.keys(CATS).map(function (k) { return [k, CATS[k], ico(HC.CAT_ICO[k], 14)]; }), S.category, 'data-scat') + '</div>' +
      '<label class="cf-fl"><span>متنِ فرم</span><div class="cf-inserts" aria-label="درج در متن">' + INSERTS.map(function (i) { return '<button type="button" class="cf-ins" data-ins="' + esc(i[0]) + '">' + (i[0] === '…' ? '…' : '+ ') + esc(i[1]) + '</button>'; }).join('') + '</div>' +
      '<textarea class="cf-ta big" id="cfSBody" rows="9" maxlength="6000" placeholder="متنِ رضایت‌نامه را بنویسید. با دکمه‌هایِ بالا نامِ فرزند یا ولی درج می‌شود و برایِ هر والد شخصی‌سازی می‌شود.">' + esc(S.body) + '</textarea><small class="cf-hint"><b id="cfBodyN">' + fa(S.body.length) + '</b> / ۶٬۰۰۰ نویسه</small></label></section>';
    h += '<section class="cf-sec"><header><span class="cf-no">۲</span><h4>بندهایِ تأیید</h4><small>هر بند را والد جداگانه تأیید می‌کند (اختیاری)</small></header><div id="cfClauses">' + clausesHtml() + '</div>' +
      '<div class="cf-ideas">' + (CLAUSE_IDEAS[S.category] || []).filter(function (c) { return S.clauses.indexOf(c) < 0; }).map(function (c) { return '<button type="button" class="cf-chip idea" data-idea="' + esc(c) + '">' + ico('plus', 13) + esc(c.length > 40 ? c.slice(0, 40) + '…' : c) + '</button>'; }).join('') + '</div></section>';
    if (!tpl) {
      h += '<section class="cf-sec"><header><span class="cf-no">۳</span><h4>مخاطبان</h4><span class="cf-aud" id="cfAud"></span></header>' + audienceHtml() + '</section>';
      h += '<section class="cf-sec"><header><span class="cf-no">۴</span><h4>مهلت و تنظیمات</h4></header>' + deadlineHtml() + '</section>';
    } else {
      h += '<section class="cf-sec"><header><span class="cf-no">۳</span><h4>تنظیمات</h4></header><label class="cf-switch"><input type="checkbox" id="cfAllowDec"' + (S.allowDecline ? ' checked' : '') + '><i></i><span>والد بتواند «عدمِ رضایت» ثبت کند</span></label>' +
        (HC.isAdmin() ? '<label class="cf-switch"><input type="checkbox" id="cfShared"' + (S.shared ? ' checked' : '') + '><i></i><span>اشتراک با همه‌یِ معلم‌ها</span></label>' : '') + '</section>';
    }
    ed.innerHTML = (ed.querySelector('.cf-restore') ? ed.querySelector('.cf-restore').outerHTML : '') + h; ed.scrollTop = keepScroll; updateAud();
  }
  function clausesHtml() {
    var h = S.clauses.map(function (c, i) {
      return '<div class="cf-clause"><span class="cf-cn">' + fa(i + 1) + '</span><input type="text" class="cf-in" data-cl="' + i + '" maxlength="300" value="' + esc(c) + '" aria-label="بند ' + fa(i + 1) + '"><button type="button" class="cf-ib sm" data-cldel="' + i + '" aria-label="حذفِ بند">' + ico('close', 15) + '</button></div>';
    }).join('');
    if (S.clauses.length < 8) h += '<button type="button" class="cf-btn sm dashed" data-act="addClause">' + ico('plus', 15) + 'افزودنِ بند</button>';
    return h;
  }
  function audienceHtml() {
    var h = '<div class="cf-seg3" role="tablist">' + [['All', 'همه', 'users'], ['Classes', 'کلاس‌ها', 'grid'], ['Students', 'دانش‌آموزان خاص', 'user']].filter(function (x) { return !(x[0] === 'All' && scopeOpts && scopeOpts.allowAllScope === false); }).map(function (x) {
      return '<button type="button" role="tab" class="' + (S.scopeType === x[0] ? 'on' : '') + '" data-sc="' + x[0] + '" aria-selected="' + (S.scopeType === x[0]) + '">' + ico(x[2], 16) + x[1] + '</button>';
    }).join('') + '</div>';
    if (S.scopeType === 'Classes') h += '<div class="cf-chips pad">' + (scopeOpts.classes || []).map(function (c) { var on = S.scopeIds.indexOf(c.id) > -1; var n = (scopeOpts.students || []).filter(function (s) { return s.classId === c.id; }).length; return '<button type="button" class="cf-chip' + (on ? ' on' : '') + '" data-scls="' + esc(c.id) + '" aria-pressed="' + on + '">' + (on ? ico('check', 13) : '') + esc(c.name) + ' <small>' + fa(n) + '</small></button>'; }).join('') + '</div>';
    if (S.scopeType === 'Students') {
      var q = S.stq || '';
      h += '<label class="cf-search sm">' + ico('search', 15) + '<input type="search" id="cfStq" placeholder="جست‌وجویِ دانش‌آموز" value="' + esc(q) + '"></label><div class="cf-stlist" id="cfStList">' + studentListHtml(q) + '</div>';
    }
    return h;
  }
  function studentListHtml(q) {
    var list = (scopeOpts.students || []).filter(function (s) { return !q || s.name.indexOf(q) > -1; }).slice(0, 80);
    if (!list.length) return '<div class="cf-empty sm"><span>موردی نیست</span></div>';
    return list.map(function (s) { var on = S.scopeIds.indexOf(s.id) > -1; return '<label class="cf-stitem' + (on ? ' on' : '') + '"><input type="checkbox" data-sst="' + esc(s.id) + '"' + (on ? ' checked' : '') + '><i></i><span>' + esc(s.name) + '</span><small>' + esc(className(s.classId)) + '</small></label>'; }).join('');
  }
  function deadlineHtml() {
    var pre = [[3, '۳ روز'], [7, '۱ هفته'], [14, '۲ هفته'], [30, '۱ ماه']];
    return '<div class="cf-fl"><span>آخرین مهلتِ پاسخ</span><div class="cf-chips">' + pre.map(function (p) { var v = HC.addDays(p[0]); return '<button type="button" class="cf-chip' + (S.deadline === v ? ' on' : '') + '" data-dl="' + v + '">' + p[1] + '</button>'; }).join('') + '<button type="button" class="cf-chip' + (!S.deadline ? ' on' : '') + '" data-dl="">بدونِ مهلت</button></div>' +
      '<div class="cf-dlrow"><input type="date" class="cf-in" id="cfDl" value="' + esc(S.deadline) + '" min="' + HC.toISODate(new Date()) + '" aria-label="تاریخ مهلت"><span class="cf-dlp" id="cfDlP">' + (S.deadline ? HC.pdate(S.deadline) + ' · ' + HC.leftLabel(Math.ceil((new Date(S.deadline + 'T23:59:59') - Date.now()) / 86400000), true) : 'پس از انتشار هر زمان قابل‌پاسخ است') + '</span></div></div>' +
      '<label class="cf-switch"><input type="checkbox" id="cfAllowDec"' + (S.allowDecline ? ' checked' : '') + '><i></i><span>والد بتواند «عدمِ رضایت» ثبت کند <small>(برایِ تعهدنامه‌هایِ اجباری خاموش کنید)</small></span></label>';
  }
  function updateAud() { var a = byId('cfAud'); if (!a) return; var x = audience(); a.innerHTML = x.n ? '<b>' + fa(x.n) + '</b> دانش‌آموز · ' + esc(x.label) : '<em>مخاطبی انتخاب نشده</em>'; a.classList.toggle('warn', !x.n); }

  /* ------------------------------ پیش‌نمایشِ نمایِ والد ------------------------------ */
  function drawPreview() {
    var pv = byId('cfPv'); if (!pv) return; var s = sampleStudent(); var studs = [];
    if (scopeOpts && !S.tplMode) { var st = scopeOpts.students || []; studs = (S.scopeType === 'All' ? st : S.scopeType === 'Classes' ? st.filter(function (x) { return S.scopeIds.indexOf(x.classId) > -1; }) : st.filter(function (x) { return S.scopeIds.indexOf(x.id) > -1; })).slice(0, 40); }
    var dl = S.deadline ? Math.ceil((new Date(S.deadline + 'T23:59:59') - Date.now()) / 86400000) : null;
    pv.innerHTML = '<div class="cf-pvbar"><b>' + ico('eye', 16) + ' نمایِ والد</b>' + (studs.length > 1 ? '<label class="cf-sel sm"><span>به‌عنوان</span><select id="cfSample">' + studs.map(function (x) { return '<option value="' + esc(x.id) + '"' + (s && s.id === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label>' : '') + '</div>' +
      '<article class="cf-paper live"><div class="cf-pseal">' + ico('seal', 26) + '</div><span class="cf-cat">' + ico(HC.CAT_ICO[S.category], 14) + esc(CATS[S.category]) + '</span><h4>' + (S.title ? esc(S.title) : '<em>عنوانِ فرم</em>') + '</h4>' +
      (S.deadline ? '<span class="cf-due tone-' + HC.dueTone(dl, true) + '">' + ico('calendar', 13) + ' ' + HC.leftLabel(dl, true) + '</span>' : '') +
      '<div class="cf-ptext">' + (S.body ? esc(personalize(S.body)).replace(/\n/g, '<br>') : '<em>متنِ فرم اینجا نمایش داده می‌شود…</em>') + '</div>' +
      (S.clauses.length ? '<ul class="cf-pcl">' + S.clauses.map(function (c) { return '<li><i></i><span>' + esc(c) + '</span></li>'; }).join('') + '</ul>' : '') +
      '<div class="cf-psig">' + ico('sig', 20) + '<span>محلِ امضایِ والد</span></div>' +
      '<div class="cf-pbtn"><span class="cf-btn gold">' + ico('pen', 16) + 'امضا و ثبت</span>' + (S.allowDecline ? '<span class="cf-btn">عدمِ رضایت</span>' : '') + '</div></article>' + readyHtml();
  }
  function readyHtml() {
    if (S.tplMode) return '';
    var items = [[!!S.title.trim(), 'عنوان'], [!!S.body.trim(), 'متنِ فرم'], [audience().n > 0, 'مخاطبان'], [!!S.deadline, 'مهلت (توصیه‌شده)']];
    return '<ul class="cf-ready" aria-label="آمادگیِ انتشار">' + items.map(function (i) { return '<li class="' + (i[0] ? 'ok' : '') + '">' + (i[0] ? ico('check', 14) : '<i></i>') + i[1] + '</li>'; }).join('') + '</ul>';
  }

  /* ------------------------------ نوار پایین ------------------------------ */
  function drawFoot() {
    var f = byId('cfSFoot'); if (!f) return; var admin = HC.isAdmin(); var a = audience();
    if (S.tplMode) { f.innerHTML = '<button type="button" class="cf-btn" data-x>انصراف</button><span class="cf-sp"></span><button type="button" class="cf-btn gold" data-f="saveTpl">' + ico('check', 16) + 'ذخیره‌یِ قالب</button>'; return; }
    f.innerHTML = '<button type="button" class="cf-btn" data-f="draft">' + ico('archive', 16) + 'ذخیره‌یِ پیش‌نویس</button><button type="button" class="cf-btn" data-f="asTpl">' + ico('library', 16) + 'ذخیره به‌عنوان قالب</button><span class="cf-sp"></span>' +
      '<button type="button" class="cf-btn gold lg" data-f="publish" id="cfPub">' + ico('send', 17) + '<span>' + (admin ? 'انتشار' + (a.n ? ' برایِ ' + fa(a.n) + ' دانش‌آموز' : '') : 'ارسال برایِ تأییدِ مدیریت') + '</span></button>';
  }

  /* ------------------------------ رویدادها ------------------------------ */
  function onInput(e) {
    var t = e.target;
    if (t.id === 'cfSTitle') S.title = t.value; else if (t.id === 'cfSBody') { S.body = t.value; var n = byId('cfBodyN'); if (n) n.textContent = fa(S.body.length); }
    else if (t.hasAttribute && t.hasAttribute('data-cl')) S.clauses[Number(t.getAttribute('data-cl'))] = t.value;
    else if (t.id === 'cfDl') { S.deadline = t.value; refreshDeadlineUI(); }
    else if (t.id === 'cfStq') { S.stq = t.value; var l = byId('cfStList'); if (l) l.innerHTML = studentListHtml(S.stq); return; }
    else if (t.id === 'cfSample') { S.sampleId = t.value; drawPreview(); return; }
    else if (t.id === 'cfAllowDec') S.allowDecline = t.checked; else if (t.id === 'cfShared') S.shared = t.checked;
    else if (t.hasAttribute && t.hasAttribute('data-sst')) { var id = t.getAttribute('data-sst'), i = S.scopeIds.indexOf(id); if (t.checked && i < 0) S.scopeIds.push(id); else if (!t.checked && i > -1) S.scopeIds.splice(i, 1); t.closest('.cf-stitem').classList.toggle('on', t.checked); updateAud(); drawFoot(); }
    else return;
    changed();
  }
  function refreshDeadlineUI() {
    var p = byId('cfDlP'); if (p) p.textContent = S.deadline ? HC.pdate(S.deadline) + ' · ' + HC.leftLabel(Math.ceil((new Date(S.deadline + 'T23:59:59') - Date.now()) / 86400000), true) : 'پس از انتشار هر زمان قابل‌پاسخ است';
    var ed = byId('cfEd'); if (ed) ed.querySelectorAll('[data-dl]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-dl') === S.deadline); });
  }
  function onClick(e) {
    var t = e.target, b;
    if ((b = t.closest('[data-scat]'))) { S.category = b.getAttribute('data-scat'); drawEditor(); }
    else if ((b = t.closest('[data-ins]'))) { insertAtCursor(b.getAttribute('data-ins')); return; }
    else if ((b = t.closest('[data-idea]'))) { if (S.clauses.length < 8) S.clauses.push(b.getAttribute('data-idea')); drawEditor(); }
    else if ((b = t.closest('[data-cldel]'))) { S.clauses.splice(Number(b.getAttribute('data-cldel')), 1); drawEditor(); }
    else if ((b = t.closest('[data-act]'))) { var a = b.getAttribute('data-act'); if (a === 'addClause') { S.clauses.push(''); drawEditor(); var ins = byId('cfEd').querySelectorAll('[data-cl]'); if (ins.length) ins[ins.length - 1].focus(); } else if (a === 'pickTpl') { pickTemplate(); return; } }
    else if ((b = t.closest('[data-sc]'))) { S.scopeType = b.getAttribute('data-sc'); S.scopeIds = []; drawEditor(); }
    else if ((b = t.closest('[data-scls]'))) { var id = b.getAttribute('data-scls'), i = S.scopeIds.indexOf(id); if (i < 0) S.scopeIds.push(id); else S.scopeIds.splice(i, 1); drawEditor(); }
    else if ((b = t.closest('[data-dl]'))) { S.deadline = b.getAttribute('data-dl'); var di = byId('cfDl'); if (di) di.value = S.deadline; refreshDeadlineUI(); }
    else return;
    changed();
  }
  function insertAtCursor(txt) {
    var ta = byId('cfSBody'); if (!ta) return; var a = ta.selectionStart || 0, z = ta.selectionEnd || 0;
    ta.value = ta.value.slice(0, a) + txt + ta.value.slice(z); S.body = ta.value; ta.focus(); ta.setSelectionRange(a + txt.length, a + txt.length);
    var n = byId('cfBodyN'); if (n) n.textContent = fa(S.body.length); changed();
  }
  function pickTemplate() {
    call('getConsentTemplates').then(function (r) {
      if (!r.success) return HC.fail(r); var all = r.starters.concat(r.templates);
      clearTimeout(saveTimer);
      var w = HC.openSheet({ title: 'انتخابِ قالب', sub: 'متن و بندها جایگزینِ محتوایِ فعلی می‌شود.', body: '<div class="cf-tplpick">' + all.map(function (t, i) { return '<button type="button" class="cf-tp" data-i="' + i + '"><span class="cf-cat">' + ico(HC.CAT_ICO[t.category], 14) + esc(t.categoryLabel) + '</span><b>' + esc(t.title) + '</b><small>' + fa((t.clauses || []).length) + ' بند · ' + esc(t.starter ? 'قالبِ آماده' : t.ownerName) + '</small></button>'; }).join('') + '</div>',
        onClose: function () { setTimeout(reopenAfterTpl, 200); } });
      w.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (!b) return; applyTpl(all[Number(b.getAttribute('data-i'))]); HC.closeSheet(); });
    });
  }
  function applyTpl(t) {
    var keep = { formId: S.formId, scopeType: S.scopeType, scopeIds: S.scopeIds, deadline: S.deadline, tplMode: S.tplMode, tplId: S.tplId, shared: S.shared };
    S = Object.assign(fromTpl(t), keep, { title: t.title, view: 'edit', picked: true });
  }
  function reopenAfterTpl() {
    var snapshot = S, picked = S.picked; S.picked = false; renderStudio(null); S = snapshot; drawEditor(); drawPreview(); drawFoot(); if (picked) changed();
  }

  /* ------------------------------ ذخیره / انتشار ------------------------------ */
  function setSaveSt(st, txt) { var el = byId('cfSaveSt'); if (!el) return; el.setAttribute('data-s', st); el.innerHTML = st === 'saving' ? '<i class="cf-dotspin"></i>در حال ذخیره…' : st === 'saved' ? ico('check', 13) + (txt || 'ذخیره شد') : st === 'dirty' ? 'تغییراتِ ذخیره‌نشده' : st === 'err' ? ico('alert', 13) + 'ذخیره نشد' : ''; }
  function changed() {
    drawPreview(); drawFoot(); updateAud();
    HC.lsSet(lsKey(), { s: S, at: new Date().toISOString() });
    if (S.tplMode) { setSaveSt('dirty'); return; }
    setSaveSt('dirty'); clearTimeout(saveTimer);
    if (!S.title.trim() && !S.body.trim()) return;
    saveTimer = setTimeout(function () { saveDraft(true); }, 2600);
  }
  function payload(mode) {
    var scopeType = S.scopeType === 'Classes' && S.scopeIds.length === 1 ? 'Class' : S.scopeType === 'Students' && S.scopeIds.length === 1 ? 'Student' : S.scopeType;
    return { formId: S.formId || undefined, title: S.title, bodyText: S.body, category: S.category, clauses: S.clauses.filter(function (c) { return c.trim(); }), allowDecline: S.allowDecline, deadline: S.deadline || '', scopeType: S.scopeType, scopeIds: S.scopeIds, templateId: S.templateId || undefined, mode: mode };
  }
  function saveDraft(silent) {
    if (saving) return Promise.resolve(); saving = true; setSaveSt('saving');
    return call('saveConsentFormPro', payload('draft')).then(function (r) {
      saving = false;
      if (!r.success) { setSaveSt('err'); if (!silent) HC.fail(r); return r; }
      if (!S.formId) { HC.lsDel('studio.new'); S.formId = r.form.id; } touchedServer = true; HC.lsDel('studio.' + S.formId);
      setSaveSt('saved', 'ذخیره شد · ' + HC.ptime(new Date().toISOString())); if (!silent) toast('پیش‌نویس ذخیره شد.'); return r;
    });
  }
  var pubArmed = null;
  function onFoot(e) {
    var b = e.target.closest('[data-f]'); if (!b) return; var k = b.getAttribute('data-f');
    if (k === 'draft') { clearTimeout(saveTimer); if (!S.title.trim() && !S.body.trim()) return toast('ابتدا عنوان یا متنِ فرم را بنویسید.', 'warn'); saveDraft(false); }
    else if (k === 'publish') {
      var miss = S.title.trim() ? (S.body.trim() ? (audience().n ? '' : 'مخاطبی انتخاب نشده است.') : 'متنِ فرم را بنویسید.') : 'عنوانِ فرم را بنویسید.';
      if (miss) { toast(miss, 'warn'); return; }
      if (!pubArmed) { pubArmed = setTimeout(function () { pubArmed = null; drawFoot(); }, 4200); b.classList.add('armed'); b.querySelector('span').textContent = 'تأییدِ نهایی — ' + (HC.isAdmin() ? 'ارسال برایِ ' + fa(audience().n) + ' دانش‌آموز' : 'ارسال برایِ تأیید'); return; }
      clearTimeout(pubArmed); pubArmed = null; clearTimeout(saveTimer); b.disabled = true;
      call('saveConsentFormPro', payload('publish')).then(function (r) {
        if (!r.success) { b.disabled = false; drawFoot(); return HC.fail(r); }
        HC.lsDel('studio.new'); if (S.formId) HC.lsDel('studio.' + S.formId); touchedServer = true; HC.closeSheet(); toast(r.message); HC.setMode('forms', true);
      });
    }
    else if (k === 'asTpl') {
      if (!S.title.trim() || !S.body.trim()) return toast('برایِ ساختِ قالب، عنوان و متن لازم است.', 'warn');
      call('saveConsentTemplate', { title: S.title, bodyText: S.body, category: S.category, clauses: S.clauses, allowDecline: S.allowDecline, shared: HC.isAdmin() }).then(function (r) { if (r.success) toast('به‌عنوان قالب ذخیره شد.'); else HC.fail(r); });
    }
    else if (k === 'saveTpl') {
      if (!S.title.trim() || !S.body.trim()) return toast('عنوان و متنِ قالب الزامی است.', 'warn');
      call('saveConsentTemplate', { templateId: S.tplId || undefined, title: S.title, bodyText: S.body, category: S.category, clauses: S.clauses, allowDecline: S.allowDecline, shared: S.shared }).then(function (r) { if (!r.success) return HC.fail(r); HC.lsDel('studio.tpl'); HC.closeSheet(); toast('قالب ذخیره شد.'); if (HC.C.mode === 'library') HC.setMode('library', true); });
    }
  }
  function attemptClose() {
    if (!S || S.tplMode || (!S.title.trim() && !S.body.trim())) { HC.closeSheet(); return; }
    clearTimeout(saveTimer); saveDraft(true).then(function () { HC.closeSheet(); toast('پیش‌نویس ذخیره شد.'); });
  }
  document.addEventListener('click', function (e) {
    var w = HC.sheetEl(); if (!w || !w.classList.contains('cf-studio-wrap')) return;
    if (e.target.classList.contains('cf-scrim') || (e.target.closest('.cf-sh-h') && e.target.closest('[data-x]'))) { e.stopPropagation(); attemptClose(); }
  }, true);

  /* ------------------------------ کتابخانهٔ قالب‌ها ------------------------------ */
  var L = { cat: '', q: '', data: null };
  HC.registerMode('library', { label: 'قالب‌ها', icon: 'library', render: renderLibrary });
  function renderLibrary(stage) {
    call('getConsentTemplates').then(function (r) {
      if (!r.success) { stage.innerHTML = '<div class="cf-empty">' + esc(r.message || 'خطا') + '</div>'; return; } L.data = r; drawLibrary(stage);
    });
  }
  function drawLibrary(stage) {
    var all = L.data.starters.concat(L.data.templates).filter(function (t) { return (!L.cat || t.category === L.cat) && (!L.q || (t.title + t.bodyText).indexOf(L.q) > -1); });
    stage.innerHTML = '<div class="cf-lib"><div class="cf-libbar"><div><h3>کتابخانهٔ قالب‌ها</h3><p>یک قالب را انتخاب کنید؛ در چند ثانیه فرمِ آماده دارید.</p></div><button type="button" class="cf-btn gold" id="cfNewTpl">' + ico('plus', 16) + 'قالبِ جدید</button></div>' +
      '<div class="cf-libtools"><label class="cf-search">' + ico('search', 17) + '<input type="search" id="cfLq" placeholder="جست‌وجو در قالب‌ها" value="' + esc(L.q) + '"></label><div class="cf-chips"><button type="button" class="cf-chip' + (!L.cat ? ' on' : '') + '" data-lc="">همه</button>' + Object.keys(CATS).map(function (k) { return '<button type="button" class="cf-chip' + (L.cat === k ? ' on' : '') + '" data-lc="' + k + '">' + CATS[k] + '</button>'; }).join('') + '</div></div>' +
      '<div class="cf-grid lib">' + (all.length ? all.map(function (t, i) {
        return '<article class="cf-card tpl" cat="' + t.category + '"><span class="cf-spine"></span><header class="cf-ch"><span class="cf-cat">' + ico(HC.CAT_ICO[t.category], 14) + esc(t.categoryLabel) + '</span>' + (t.starter ? '<span class="cf-stamp s-gold">آماده</span>' : t.shared ? '<span class="cf-stamp s-active">مشترک</span>' : '<span class="cf-stamp s-draft">شخصی</span>') + '</header>' +
          '<b class="cf-title static">' + esc(t.title) + '</b><p class="cf-excerpt">' + esc(String(t.bodyText).slice(0, 120)) + '…</p><div class="cf-legend"><span>' + fa((t.clauses || []).length) + ' بند</span><span>' + (t.allowDecline ? 'قابلِ رد' : 'اجباری') + '</span>' + (t.uses ? '<span>' + fa(t.uses) + ' بار استفاده</span>' : '') + '</div>' +
          '<footer class="cf-cf"><span class="cf-due tone-none">' + esc(t.ownerName || '') + '</span><span class="cf-acts">' + (t.mine || (HC.isAdmin() && !t.starter) ? '<button type="button" class="cf-ib sm" data-tedit="' + L.data.starters.concat(L.data.templates).indexOf(t) + '" aria-label="ویرایش">' + ico('edit', 16) + '</button><button type="button" class="cf-ib sm" data-tdel="' + L.data.starters.concat(L.data.templates).indexOf(t) + '" aria-label="حذف">' + ico('trash', 16) + '</button>' : '') + '<button type="button" class="cf-btn sm primary" data-tuse="' + L.data.starters.concat(L.data.templates).indexOf(t) + '">استفاده</button></span></footer></article>';
      }).join('') : '<div class="cf-empty">' + ico('library', 30) + '<b>قالبی پیدا نشد</b></div>') + '</div></div>';
    var full = L.data.starters.concat(L.data.templates);
    stage.querySelector('#cfNewTpl').onclick = function () { HC.openStudio({ templateMode: true }); };
    var q = stage.querySelector('#cfLq'), tm; q.oninput = function () { clearTimeout(tm); tm = setTimeout(function () { L.q = q.value; drawLibrary(stage); var nq = stage.querySelector('#cfLq'); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); }, 140); };
    stage.querySelector('.cf-libtools').onclick = function (e) { var b = e.target.closest('[data-lc]'); if (b) { L.cat = b.getAttribute('data-lc'); drawLibrary(stage); } };
    stage.querySelector('.cf-grid').onclick = function (e) {
      var u = e.target.closest('[data-tuse]'), ed = e.target.closest('[data-tedit]'), dl = e.target.closest('[data-tdel]');
      if (u) HC.openStudio({ template: full[Number(u.getAttribute('data-tuse'))] });
      else if (ed) HC.openStudio({ templateMode: true, tpl: full[Number(ed.getAttribute('data-tedit'))] });
      else if (dl) { var t = full[Number(dl.getAttribute('data-tdel'))]; call('deleteConsentTemplate', { templateId: t.id }).then(function (r) { if (!r.success) return HC.fail(r); drawLibraryReload(stage); HC.undoToast('قالب حذف شد.', function () { call('restoreConsentTemplate', { snapshot: r.snapshot }).then(function () { drawLibraryReload(stage); toast('قالب بازگردانده شد.', 'warn'); }); }); }); }
    };
  }
  function drawLibraryReload(stage) { renderLibrary(stage); }
})();
