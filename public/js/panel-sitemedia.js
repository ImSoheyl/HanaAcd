/* ==========================================================================
 *  panel-sitemedia.js — «رسانه‌ی صفحه‌ی اول» (بازطراحی)
 *   ۱) استودیوی اسلاید: قابِ طاقی با پیش‌نمایشِ زنده + ۵ جایگاهِ فیلم‌استریپ
 *   ۲) گالری: شبکه‌ی عکس با کلیدِ «نمایشِ عمومی» روی هر عکس و فیلتر
 *   ۳) گزارش‌های روزانه: کارت‌های یادداشت با کلیدِ نمایش
 *  همان APIهای قبلی؛ تصویرِ هیرو پیش از ارسال سمتِ کلاینت فشرده می‌شود. بعد از panel.js و panel-profile.js لود می‌شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel; if (!H) return;
  var api = H.api, toast = H.toast, icon = H.icon, esc = H.escapeHtml, qs = H.qs, fa = H.fa;
  var timer = null, lastTab = 'hero';

  function sw(on, attr, id) { return '<button type="button" class="sx-sw' + (on ? ' on' : '') + '" ' + attr + '="' + id + '" role="switch" aria-checked="' + !!on + '"><i></i><span>' + (on ? 'عمومی' : 'خصوصی') + '</span></button>'; }

  function slotHtml(url, i, active) {
    return '<div class="sx-slot' + (url ? ' has' : '') + (active ? ' active' : '') + '" data-slot="' + i + '">' +
      '<button type="button" class="sx-thumb" data-pick="' + i + '" aria-label="جایگاه ' + fa(i + 1) + '">' +
        (url ? '<img src="' + esc(url) + '" alt="">' : '<span class="sx-plus">' + icon('plus') + '</span>') +
        '<b>' + fa(i + 1) + '</b></button>' +
      '<div class="sx-slot-acts"><button type="button" class="btn btn-soft btn-sm" data-up="' + i + '">' + icon('upload') + (url ? ' تعویض' : ' افزودن') + '</button>' +
        (url ? '<button type="button" class="btn btn-soft btn-sm sx-del" data-del="' + i + '" aria-label="حذف">' + icon('trash') + '</button>' : '') + '</div>' +
      '<input type="file" accept="image/png,image/jpeg,image/webp" data-file="' + i + '" hidden></div>';
  }

  function render(view) {
    if (timer) { clearInterval(timer); timer = null; }
    view.innerHTML = '<div class="section-head"><div><h1>رسانه‌ی صفحه‌ی اول</h1>' +
      '<p>هرچه این‌جا «عمومی» شود، در صفحه‌ی اولِ سایت دیده می‌شود</p></div></div><div id="smBody"><div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div></div>';
    Promise.all([api('siteMedia', 'getSiteMediaOverview', {}), api('siteMedia', 'getSiteContent', {}).catch(function () { return { success: false }; })]).then(function (both) {
      var res = both[0], site = both[1], body = qs('smBody');
      if (!res.success) { body.innerHTML = '<div class="empty-state">' + esc(res.message || 'خطا در دریافت اطلاعات') + '</div>'; return; }
      var slots = (res.heroImages || ['', '', '', '', '']).slice(0, 5); while (slots.length < 5) slots.push('');
      var albums = res.albums || [], reports = res.reports || [], cur = Math.max(0, slots.findIndex(function (u) { return !!u; }));

      var pane1 = '<div id="sxBrand"></div><div id="sxHero"></div>' +
        '<section class="sx-studio"><div class="sx-stage-col"><div class="sx-arch" id="sxArch"></div><div class="sx-dots" id="sxDots"></div></div>' +
          '<div class="sx-strip-col"><h3><i class="sx-hi">' + icon('image') + '</i>اسلایدِ هیرو</h3><p>تا ۵ عکس؛ در صفحه‌ی اول خودکار جابه‌جا می‌شوند. اگر هیچ عکسی نگذارید، عکسِ پیش‌فرضِ سایت نمایش داده می‌شود.</p>' +
          '<div class="sx-strip" id="sxStrip">' + slots.map(function (u, i) { return slotHtml(u, i, i === cur); }).join('') + '</div></div></section>';
      var pane4 = '<div class="sx-stats" id="sxStats"></div>' +
        '<section class="sx-sec"><div class="sx-sec-head"><div><h3><i class="sx-hi">' + icon('layers') + '</i>آلبومِ کلاس‌ها</h3><p>عکس‌هایی که معلمان گذاشته‌اند؛ موارد عمومی بعد از عکس‌های «فضای کودکستان» وارد گالریِ صفحه‌ی اول می‌شوند.</p></div>' +
          '<div class="sx-chips" id="sxChips"><button type="button" class="on" data-f="all">همه</button><button type="button" data-f="on">عمومی</button><button type="button" data-f="off">خصوصی</button></div></div>' +
          '<div class="sx-grid" id="sxGrid"></div></section>' +
        '<section class="sx-sec"><div class="sx-sec-head"><div><h3><i class="sx-hi">' + icon('clipboard') + '</i>گزارش‌های روزانه</h3><p>گزارش‌های عمومی همراه با نامِ دانش‌آموز به‌جای «نمونه‌ی گزارش» در صفحه‌ی اول نمایش داده می‌شوند.</p></div></div>' +
          '<div class="sx-reports" id="sxReports"></div></section>';
      var TABS = [['hero', 'هیرو و لوگو', pane1], ['space', 'فضای کودکستان', '<div id="sxSpace"></div>'], ['cards', 'آمار و کارت‌ها', '<div id="sxCards"></div>'], ['lib', 'آلبوم و گزارش‌ها', pane4]];
      body.innerHTML = '<div class="sx-tabs" role="tablist">' + TABS.map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '" class="' + (t[0] === lastTab ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        TABS.map(function (t) { return '<div class="sx-pane" data-pane="' + t[0] + '"' + (t[0] === lastTab ? '' : ' hidden') + '>' + t[2] + '</div>'; }).join('');
      body.querySelector('.sx-tabs').addEventListener('click', function (e) {
        var t = e.target.closest('[data-tab]'); if (!t) return; lastTab = t.getAttribute('data-tab');
        body.querySelectorAll('.sx-tabs button').forEach(function (b) { b.classList.toggle('on', b === t); });
        body.querySelectorAll('.sx-pane').forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== lastTab; });
      });
      if (site && site.success) wireSite(body, site); else ['sxBrand', 'sxHero', 'sxSpace', 'sxCards'].forEach(function (id) { var el = qs(id); if (el) el.innerHTML = '<div class="empty-state">' + esc((site && site.message) || 'بارگذاریِ این بخش ممکن نشد.') + '</div>'; });

      var state = { slots: slots, cur: cur, filter: 'all', albums: albums, reports: reports };

      function stats() {
        var n = state.slots.filter(Boolean).length, a = state.albums.filter(function (x) { return x.publicVisible; }).length, r = state.reports.filter(function (x) { return x.publicVisible; }).length;
        qs('sxStats').innerHTML = [['image', fa(n) + '<small>/۵</small>', 'اسلایدِ هیرو'], ['layers', fa(a), 'عکسِ عمومی'], ['clipboard', fa(r), 'گزارشِ عمومی']]
          .map(function (x) { return '<div class="sx-stat">' + icon(x[0]) + '<b>' + x[1] + '</b><span>' + x[2] + '</span></div>'; }).join('');
      }
      function stage() {
        var filled = state.slots.map(function (u, i) { return u ? i : -1; }).filter(function (i) { return i >= 0; });
        var url = state.slots[state.cur];
        qs('sxArch').innerHTML = url ? '<img src="' + esc(url) + '" alt="">' : '<div class="sx-empty">' + icon('image') + '<span>هنوز عکسی انتخاب نشده</span></div>';
        qs('sxDots').innerHTML = filled.map(function (i) { return '<i class="' + (i === state.cur ? 'on' : '') + '"></i>'; }).join('');
        qs('sxStrip').querySelectorAll('.sx-slot').forEach(function (el, i) { el.classList.toggle('active', i === state.cur); });
        if (timer) clearInterval(timer);
        if (filled.length > 1) timer = setInterval(function () {
          if (!qs('sxArch')) return clearInterval(timer);
          var k = filled.indexOf(state.cur); state.cur = filled[(k + 1) % filled.length]; stage();
        }, 3200);
      }
      function strip() { qs('sxStrip').innerHTML = state.slots.map(function (u, i) { return slotHtml(u, i, i === state.cur); }).join(''); stage(); stats(); }
      function grid() {
        var list = state.albums.filter(function (p) { return state.filter === 'all' || (state.filter === 'on') === !!p.publicVisible; });
        qs('sxGrid').innerHTML = list.length ? list.map(function (p) {
          return '<figure class="sx-tile' + (p.publicVisible ? ' on' : '') + '" data-tile="' + p.id + '">' +
            (p.imageUrl ? '<img src="' + esc(p.imageUrl) + '" alt="" loading="lazy">' : '<div class="sx-noimg">' + icon('image') + '</div>') +
            '<figcaption><b>' + esc(p.caption || 'بدونِ توضیح') + '</b><small>' + esc(p.teacherName || '') + ' · ' + esc(p.createdAt || '') + '</small></figcaption>' +
            sw(p.publicVisible, 'data-sm-album', p.id) + '</figure>';
        }).join('') : H.emptyState('image', state.albums.length ? 'موردی با این فیلتر نیست' : 'هنوز عکسی در آلبوم نیست', '');
      }
      function reportsHtml() {
        qs('sxReports').innerHTML = state.reports.length ? state.reports.map(function (r) {
          return '<article class="sx-rep' + (r.publicVisible ? ' on' : '') + '"><p>' + esc((r.note || '').slice(0, 140) || 'بدونِ یادداشت') + '</p>' +
            '<footer><span class="sx-who">' + icon('users') + esc(r.studentName || '') + '</span><small>' + esc(r.date || '') + '</small>' + sw(r.publicVisible, 'data-sm-report', r.id) + '</footer></article>';
        }).join('') : H.emptyState('clipboard', 'هنوز گزارشی ثبت نشده', '');
      }
      stage(); stats(); grid(); reportsHtml();

      body.addEventListener('click', function (e) {
        var t = e.target.closest('button'); if (!t) return;
        if (t.hasAttribute('data-pick')) { state.cur = +t.getAttribute('data-pick'); stage(); return; }
        if (t.hasAttribute('data-up')) { body.querySelector('[data-file="' + t.getAttribute('data-up') + '"]').click(); return; }
        if (t.hasAttribute('data-del')) {
          var i = +t.getAttribute('data-del');
          api('siteMedia', 'removeHeroImage', { index: i }).then(function (r) {
            if (!r.success) return toast(r.message || 'خطا در حذف', 'error');
            state.slots[i] = ''; toast('عکسِ جایگاهِ ' + fa(i + 1) + ' حذف شد.', 'success'); strip();
          }).catch(function (err) { toast(err.message, 'error'); }); return;
        }
        if (t.hasAttribute('data-f')) { state.filter = t.getAttribute('data-f'); qs('sxChips').querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b === t); }); grid(); return; }
        var isA = t.hasAttribute('data-sm-album'), isR = t.hasAttribute('data-sm-report');
        if (isA || isR) {
          var id = t.getAttribute(isA ? 'data-sm-album' : 'data-sm-report');
          api(isA ? 'album' : 'dailyReport', isA ? 'toggleAlbumPublicVisible' : 'toggleReportPublicVisible', isA ? { postId: id } : { reportId: id }).then(function (r) {
            if (!r.success) return toast(r.message || 'خطا', 'error');
            (isA ? state.albums : state.reports).forEach(function (x) { if (String(x.id) === String(id)) x.publicVisible = r.publicVisible; });
            stats(); isA ? grid() : reportsHtml();
            toast(r.publicVisible ? 'برای نمایشِ عمومی روشن شد.' : 'از نمایشِ عمومی خارج شد.', 'success');
          }).catch(function (err) { toast(err.message, 'error'); });
        }
      });
      body.addEventListener('change', function (e) {
        var inp = e.target; if (!inp.hasAttribute || !inp.hasAttribute('data-file')) return;
        var i = +inp.getAttribute('data-file'), f = inp.files && inp.files[0]; if (!f) return;
        var slot = body.querySelector('[data-slot="' + i + '"]'); if (slot) slot.classList.add('busy');
        window.HanaImg.downscale(f, { maxDim: 1600, quality: 0.82 }).then(function (o) {
          return api('siteMedia', 'setHeroImage', { index: i, base64Data: o.dataUrl, mimeType: o.mime });
        }).then(function (r) {
          if (!r.success) { if (slot) slot.classList.remove('busy'); return toast(r.message || 'خطا در آپلود', 'error'); }
          state.slots[i] = r.url; state.cur = i; toast('عکسِ جایگاهِ ' + fa(i + 1) + ' به‌روزرسانی شد.', 'success'); strip();
        }).catch(function (err) { if (slot) slot.classList.remove('busy'); toast(err.message || 'خطا', 'error'); });
      });
    }).catch(function (err) { var b = qs('smBody'); if (b) b.innerHTML = '<div class="empty-state">' + esc(err.message || 'خطا') + '</div>'; });
  }

  /* ---------- لوگو/برند · فضای کودکستان · آمار · کارت‌های نمونه ---------- */
  var DEF = { dash: { title: 'پنل خانواده', percent: 96, presentText: '۴۸ از ۵۰ کودک', activities: 12, messages: 2 },
    ledger: { avatar: 'ه', stamp: '🙂', title: 'نمونه‌ی گزارشِ روزانه', sub: 'یک روزِ عادی · کلاس شکوفه', rows: ['در کارگاه مهارت با تمرکز و علاقه کار کرد', 'فعالیت خلاقیت: نقاشی با آبرنگ', 'مشارکت فعال در بازی گروهی'], note: 'امروز اولین‌بار جلوی بچه‌ها داستان تعریف کرد — خیلی مشتاق بود 🌱' } };
  function en(v) { return String(v == null ? '' : v).replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); }
  function inp(id, label, v, ph, o) { o = o || {}; return '<label class="sx-f' + (o.wide ? ' wide' : '') + '"><span>' + label + '</span><input type="text" id="' + id + '" value="' + esc(v == null ? '' : v) + '" placeholder="' + esc(ph || '') + '"' + (o.num ? ' inputmode="numeric" dir="ltr"' : '') + (o.max ? ' maxlength="' + o.max + '"' : '') + '></label>'; }

  function wireSite(body, site) {
    var C = site.content, auto = site.autoStats || {};
    function val(id) { var e = qs(id); return e ? String(e.value || '').trim() : ''; }
    function num(id) { var v = en(val(id)).replace(/\D/g, ''); return v === '' ? null : Number(v); }
    function save(section, data, btn, msg) {
      btn.disabled = true;
      api('siteMedia', 'saveSiteContent', { section: section, data: data }).then(function (r) {
        btn.disabled = false; if (!r.success) return toast(r.message || 'ذخیره انجام نشد.', 'error');
        C = r.content; toast(msg || 'ذخیره شد؛ حداکثر تا یک دقیقه‌ی دیگر در صفحه‌ی اول دیده می‌شود.', 'success');
      }).catch(function (err) { btn.disabled = false; toast(err.message || 'خطا', 'error'); });
    }
    function upload(target, index, file, opts, done) {
      window.HanaImg.downscale(file, opts).then(function (o) { return api('siteMedia', 'setSiteImage', { target: target, index: index, base64Data: o.dataUrl, mimeType: o.mime }); })
        .then(function (r) { if (!r.success) return toast(r.message || 'خطا در آپلود', 'error'); C = r.content; done(r); })
        .catch(function (err) { toast(err.message || 'خطا', 'error'); });
    }

    /* برند */
    function brand() {
      var b = C.brand;
      qs('sxBrand').innerHTML = '<section class="sx-sec sx-brand"><div class="sx-logo" id="sxLogo">' + (b.logoUrl ? '<img src="' + esc(b.logoUrl) + '" alt="">' : '<span>ح</span>') + '</div>' +
        '<div class="sx-brand-main"><h3><i class="sx-hi">' + icon('tag') + '</i>لوگو و نام</h3><p>لوگو در نوار بالا، منوی موبایل و پایینِ صفحه جایگزینِ حرفِ «ح» می‌شود. تصویرِ مربع و با پس‌زمینه‌ی شفاف بهترین نتیجه را می‌دهد.</p>' +
        '<div class="sx-fgrid">' + inp('bn_name', 'نامِ مجموعه', b.name, 'آکادمی حانا', { max: 40 }) + inp('bn_tag', 'زیرعنوان', b.tag, 'حاناکیدز', { max: 40 }) + '</div>' +
        '<div class="sx-acts"><button type="button" class="btn btn-soft" id="bn_up">' + icon('upload') + ' ' + (b.logoUrl ? 'تعویضِ لوگو' : 'آپلودِ لوگو') + '</button>' +
        (b.logoUrl ? '<button type="button" class="btn btn-soft" id="bn_del">' + icon('trash') + ' حذفِ لوگو</button>' : '') +
        '<button type="button" class="btn btn-primary" id="bn_save">ذخیره‌ی نام</button></div><input type="file" id="bn_file" accept="image/png,image/jpeg,image/webp" hidden></div></section>';
      qs('bn_up').addEventListener('click', function () { qs('bn_file').click(); });
      qs('bn_file').addEventListener('change', function (e) { var f = e.target.files[0]; if (f) upload('logo', 0, f, { maxDim: 512, quality: 0.9 }, function () { toast('لوگو به‌روز شد.', 'success'); brand(); }); });
      var d = qs('bn_del'); if (d) d.addEventListener('click', function () { api('siteMedia', 'removeSiteImage', { target: 'logo' }).then(function (r) { if (r.success) { C = r.content; toast('لوگو حذف شد.', 'success'); brand(); } }); });
      qs('bn_save').addEventListener('click', function () { save('brand', { name: val('bn_name'), tag: val('bn_tag'), logoUrl: C.brand.logoUrl }, qs('bn_save')); });
    }
    brand();

    /* متنِ هیرو (تیتر، کلمه‌ی برجسته، توضیح، نشانِ بالای تیتر) */
    var HD = { eyebrow: 'سال تحصیلی ۱۴۰۵–۱۴۰۶ · ثبت‌نام باز است', title: 'هر روز، یک برگه از پرونده‌ی فرزندتان برایتان می‌نویسیم', highlight: 'فرزندتان',
      lede: 'این شعار نیست؛ نمونه‌ی واقعیِ همان برگه‌ای‌ست که هر عصر برای خانواده‌ی هر دانش‌آموزِ حاناکیدز ثبت و ارسال می‌شود — از فعالیت‌ها و خلق‌وخو تا اولین قصه‌ای که برای دوستانش تعریف کرد.' };
    function heroPreview() {
      var t = val('hr_title') || HD.title, hl = val('hr_hl') || (val('hr_title') ? '' : HD.highlight), i = hl ? t.indexOf(hl) : -1;
      var h = i < 0 ? esc(t) : esc(t.slice(0, i)) + '<em>' + esc(hl) + '</em>' + esc(t.slice(i + hl.length));
      qs('sxpHero').innerHTML = '<div class="sxp-hero"><span class="sxp-eb"><i></i>' + esc(val('hr_eb') || HD.eyebrow) + '</span><h4>' + h + '</h4><p>' + esc(val('hr_lede') || HD.lede) + '</p></div>';
      var w = qs('hr_hl_warn'); if (w) w.hidden = !(val('hr_hl') && val('hr_title') && val('hr_title').indexOf(val('hr_hl')) < 0);
    }
    function heroForm() {
      var h = C.hero || { eyebrow: '', title: '', highlight: '', lede: '' };
      qs('sxHero').innerHTML = '<section class="sx-sec"><div class="sx-sec-head"><div><h3><i class="sx-hi">' + icon('megaphone') + '</i>متنِ هیرو</h3><p>تیتر و توضیحِ بالای صفحه‌ی اول. فیلدِ خالی = متنِ پیش‌فرض. کلمه‌ی برجسته باید عیناً در تیتر باشد.</p></div></div>' +
        '<div class="sx-split"><div><div class="sx-fgrid">' + inp('hr_eb', 'نشانِ بالای تیتر', h.eyebrow, HD.eyebrow, { max: 80, wide: 1 }) + inp('hr_title', 'تیتر', h.title, HD.title, { max: 120, wide: 1 }) + inp('hr_hl', 'کلمه‌ی برجسته در تیتر', h.highlight, HD.highlight, { max: 40 }) +
        '<div class="sx-warn" id="hr_hl_warn" hidden>این کلمه در تیتر پیدا نشد؛ برجسته نمی‌شود.</div>' +
        '<label class="sx-f wide"><span>توضیحِ زیرِ تیتر</span><textarea id="hr_lede" rows="3" maxlength="320" placeholder="' + esc(HD.lede) + '">' + esc(h.lede) + '</textarea></label></div>' +
        '<div class="sx-acts end"><button type="button" class="btn btn-primary" id="hr_save">ذخیره‌ی متنِ هیرو</button></div></div>' +
        '<aside class="sxp-wrap"><small>پیش‌نمایشِ زنده</small><div id="sxpHero"></div></aside></div></section>';
      qs('sxHero').addEventListener('input', heroPreview); heroPreview();
      qs('hr_save').addEventListener('click', function () { save('hero', { eyebrow: val('hr_eb'), title: val('hr_title'), highlight: val('hr_hl'), lede: val('hr_lede') }, qs('hr_save')); });
    }
    heroForm();

    /* فضای کودکستان */
    function space() {
      qs('sxSpace').innerHTML = '<section class="sx-sec"><div class="sx-sec-head"><div><h3><i class="sx-hi">' + icon('home') + '</i>عکس‌های فضای کودکستان</h3><p>تا ۶ عکس با توضیحِ کوتاه؛ در گالریِ «فضایی که فرزندتان هر روز در آن است» اول نمایش داده می‌شوند. اگر چیزی نگذارید، عکس‌های پیش‌فرضِ سایت می‌مانند.</p></div></div>' +
        '<div class="sx-space">' + C.space.map(function (x, i) {
          return '<div class="sx-sp" data-sp="' + i + '"><div class="sx-sp-img">' + (x.url ? '<img src="' + esc(x.url) + '" alt="">' : '<span>' + icon('image') + '</span>') + '<b>' + fa(i + 1) + '</b></div>' +
            inp('sp_cap_' + i, 'توضیح', x.caption, 'مثلاً: حیاطِ بازی', { max: 60, wide: 1 }) +
            '<div class="sx-acts"><button type="button" class="btn btn-soft btn-sm" data-spup="' + i + '">' + icon('upload') + (x.url ? ' تعویض' : ' افزودن') + '</button>' +
            (x.url ? '<button type="button" class="btn btn-soft btn-sm" data-spdel="' + i + '" aria-label="حذف">' + icon('trash') + '</button>' : '') + '</div>' +
            '<input type="file" data-spfile="' + i + '" accept="image/png,image/jpeg,image/webp" hidden></div>';
        }).join('') + '</div><div class="sx-acts end"><button type="button" class="btn btn-primary" id="sp_save">ذخیره‌ی توضیح‌ها</button></div></section>';
    }
    space();
    function spaceData() { return C.space.map(function (x, i) { return { url: x.url, caption: val('sp_cap_' + i) }; }); }
    qs('sxSpace').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-spup')) { qs('sxSpace').querySelector('[data-spfile="' + b.getAttribute('data-spup') + '"]').click(); return; }
      if (b.hasAttribute('data-spdel')) { var i = +b.getAttribute('data-spdel'); var caps = spaceData(); api('siteMedia', 'removeSiteImage', { target: 'space', index: i }).then(function (r) { if (!r.success) return toast(r.message || 'خطا', 'error'); C = r.content; caps.forEach(function (x, k) { C.space[k].caption = x.caption; }); toast('عکس حذف شد.', 'success'); space(); }); return; }
      if (b.id === 'sp_save') save('space', spaceData(), b);
    });
    qs('sxSpace').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; if (!f || !e.target.hasAttribute('data-spfile')) return;
      var i = +e.target.getAttribute('data-spfile'), caps = spaceData();
      upload('space', i, f, { maxDim: 1600, quality: 0.82 }, function () { caps.forEach(function (x, k) { C.space[k].caption = x.caption; }); toast('عکس ذخیره شد.', 'success'); space(); });
    });

    /* آمار و کارت‌ها */
    var SL = { families: 'خانواده‌ی همراه', teachers: 'مربیِ فعال', attendance: 'میانگین حضور ۳۰ روز (٪)' };
    function pv(id, def) { return val(id) || def; }
    function preview() {
      var pc = Math.min(100, num('ds_percent') == null ? DEF.dash.percent : num('ds_percent'));
      qs('sxpDash').innerHTML = '<div class="sxp-dash"><div class="sxp-dt"><span>' + esc(pv('ds_title', DEF.dash.title)) + '</span><i>امروز</i></div>' +
        '<div class="sxp-top"><div class="sxp-ring" style="--p:' + pc + '"><b>' + fa(pc) + '٪</b></div><div><small>حضور امروز</small><strong>' + esc(fa(en(pv('ds_present', DEF.dash.presentText)))) + '</strong></div></div>' +
        '<ul><li><span>فعالیت ثبت‌شده</span><b>' + fa(num('ds_act') == null ? DEF.dash.activities : num('ds_act')) + '</b></li><li><span>پیام جدید از مربی</span><b>' + fa(num('ds_msg') == null ? DEF.dash.messages : num('ds_msg')) + '</b></li></ul></div>';
      var L = DEF.ledger, tick = '<i class="sxp-tick">' + icon('checkCirc') + '</i>';
      qs('sxpLedger').innerHTML = '<div class="sxp-led"><div class="sxp-lh"><span class="sxp-av">' + esc(pv('lg_avatar', L.avatar)) + '</span><div><b>' + esc(pv('lg_title', L.title)) + '</b><small>' + esc(pv('lg_sub', L.sub)) + '</small></div><span class="sxp-st">' + esc(pv('lg_stamp', L.stamp)) + '</span></div>' +
        [0, 1, 2].map(function (i) { return '<div class="sxp-row">' + tick + esc(pv('lg_row' + i, L.rows[i])) + '</div>'; }).join('') + '<p>' + esc(pv('lg_note', L.note)) + '</p></div>';
    }
    function cards() {
      var st = C.stats, d = C.dash, l = C.ledger;
      qs('sxCards').innerHTML =
        '<section class="sx-sec"><div class="sx-sec-head"><div><h3><i class="sx-hi">' + icon('users') + '</i>آمارِ صفحه‌ی اول</h3><p>«خودکار» از اطلاعاتِ واقعیِ سامانه محاسبه می‌شود. «دستی» عددِ دلخواهِ شما را نشان می‌دهد و «پنهان» آن آمار را برمی‌دارد.</p></div></div>' +
        '<div class="sx-statrows">' + Object.keys(SL).map(function (k) {
          return '<div class="sx-statrow"><div><b>' + SL[k] + '</b><small>مقدارِ خودکارِ فعلی: ' + (auto[k] ? fa(auto[k]) : 'داده‌ی کافی نیست') + '</small></div>' +
            '<div class="sx-seg" role="radiogroup"><input type="hidden" id="st_m_' + k + '" value="' + st[k].mode + '">' + [['auto', 'خودکار'], ['manual', 'دستی'], ['hide', 'پنهان']].map(function (o) { return '<button type="button" role="radio" data-k="' + k + '" data-v="' + o[0] + '" class="' + (st[k].mode === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div>' +
            '<input type="text" id="st_v_' + k + '" inputmode="numeric" dir="ltr" value="' + (st[k].value == null ? '' : st[k].value) + '" placeholder="عدد"' + (st[k].mode === 'manual' ? '' : ' disabled') + '></div>';
        }).join('') + '</div><div class="sx-acts end"><button type="button" class="btn btn-primary" id="st_save">ذخیره‌ی آمار</button></div></section>' +
        '<section class="sx-sec"><div class="sx-sec-head"><div><h3><i class="sx-hi">' + icon('users') + '</i>کارتِ «پنل خانواده»</h3><p>کارتِ نمونه‌ی زیرِ عکسِ هیرو. فیلدِ خالی = مقدارِ پیش‌فرض.</p></div></div>' +
        '<div class="sx-split"><div><div class="sx-fgrid">' + inp('ds_title', 'عنوان', d.title, DEF.dash.title, { max: 30 }) + inp('ds_percent', 'درصدِ حضور', d.percent, String(DEF.dash.percent), { num: 1, max: 3 }) +
        inp('ds_present', 'متنِ حضور', d.presentText, DEF.dash.presentText, { max: 40 }) + inp('ds_act', 'فعالیتِ ثبت‌شده', d.activities, String(DEF.dash.activities), { num: 1, max: 3 }) + inp('ds_msg', 'پیامِ جدید از مربی', d.messages, String(DEF.dash.messages), { num: 1, max: 3 }) + '</div>' +
        '<div class="sx-acts end"><button type="button" class="btn btn-primary" id="ds_save">ذخیره‌ی کارت</button></div></div><aside class="sxp-wrap"><small>پیش‌نمایشِ زنده</small><div id="sxpDash"></div></aside></div></section>' +
        '<section class="sx-sec"><div class="sx-sec-head"><div><h3><i class="sx-hi">' + icon('clipboard') + '</i>کارتِ «نمونه‌ی گزارشِ روزانه»</h3><p>وقتی گزارشِ عمومی واقعی در سامانه روشن باشد، آن به‌جای این نمونه نمایش داده می‌شود. فیلدِ خالی = مقدارِ پیش‌فرض.</p></div></div>' +
        '<div class="sx-split"><div><div class="sx-fgrid">' + inp('lg_avatar', 'حرفِ آواتار', l.avatar, DEF.ledger.avatar, { max: 2 }) + inp('lg_stamp', 'ایموجیِ حال‌وهوا', l.stamp, DEF.ledger.stamp, { max: 4 }) +
        inp('lg_title', 'عنوان', l.title, DEF.ledger.title, { max: 50 }) + inp('lg_sub', 'زیرعنوان', l.sub, DEF.ledger.sub, { max: 60 }) +
        [0, 1, 2].map(function (i) { return inp('lg_row' + i, 'مورد ' + fa(i + 1), l.rows[i], DEF.ledger.rows[i], { max: 70, wide: 1 }); }).join('') +
        inp('lg_note', 'یادداشتِ مربی', l.note, DEF.ledger.note, { max: 140, wide: 1 }) + '</div>' +
        '<div class="sx-acts end"><button type="button" class="btn btn-primary" id="lg_save">ذخیره‌ی کارت</button></div></div><aside class="sxp-wrap"><small>پیش‌نمایشِ زنده</small><div id="sxpLedger"></div></aside></div></section>';
      qs('sxCards').addEventListener('input', preview); preview();
      qs('sxCards').addEventListener('click', function (e) {
        var b = e.target.closest('.sx-seg button'); if (!b) return; var k = b.getAttribute('data-k'), v = b.getAttribute('data-v');
        qs('st_m_' + k).value = v; b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
        var n = qs('st_v_' + k); n.disabled = v !== 'manual'; if (v === 'manual') n.focus();
      });
      qs('st_save').addEventListener('click', function () {
        var o = {}; Object.keys(SL).forEach(function (k) { o[k] = { mode: val('st_m_' + k), value: num('st_v_' + k) }; });
        for (var k in o) if (o[k].mode === 'manual' && !(o[k].value > 0)) return toast('برای حالتِ «دستی» یک عددِ بزرگ‌تر از صفر وارد کنید (' + SL[k] + ').', 'error');
        save('stats', o, qs('st_save'));
      });
      qs('ds_save').addEventListener('click', function () { save('dash', { title: val('ds_title'), percent: num('ds_percent'), presentText: en(val('ds_present')), activities: num('ds_act'), messages: num('ds_msg') }, qs('ds_save')); });
      qs('lg_save').addEventListener('click', function () { save('ledger', { avatar: val('lg_avatar'), stamp: val('lg_stamp'), title: val('lg_title'), sub: val('lg_sub'), rows: [val('lg_row0'), val('lg_row1'), val('lg_row2')], note: val('lg_note') }, qs('lg_save')); });
    }
    cards();
  }
  H.ROUTES.sitemedia = render;
})();
