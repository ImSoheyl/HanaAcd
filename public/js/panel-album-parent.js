/* ==========================================================================
 *  panel-album-parent.js — آلبومِ اولیا («آلبومِ خاطره‌ها»)
 *
 *  - باید بعد از panel-album.js لود شود و HanaAlbum.renderParent را تعریف می‌کند.
 *  - گالریِ شخصی: انتخابِ فرزند، استوری‌هایِ آلبوم/روز، خطِ زمانیِ تاریخ‌دار، برچسب، «تازه‌ها»،
 *    واکنش‌هایِ محدود (❤️ 👏 😍 🌟 😂)، کامنتِ کوتاه (حذفِ کامنتِ خودش) و دانلود.
 *  - اولیا فقط عکس‌هایِ «منتشرشده»‌یِ مربوط به خودشان را می‌بینند (فیلترِ اصلی سمتِ سرور است).
 * ========================================================================== */
(function () {
  'use strict';
  var A = window.HanaAlbum, H = window.HanaPanel;
  if (!A || !H) return;
  var IC = A.IC, esc = A.esc, fa = A.fa, api = A.api, toast = A.toast, qs = H.qs, STATE = H.STATE;

  var P = { root: null, data: null, posts: [], byId: {}, eng: {}, childId: 'all', scope: 'all', tag: '', q: '', seenAt: 0, view: [], shown: 80, viewer: null, storyOpen: null, seq: 0, io: null };

  function seenKey() { return 'hana_alb_seen_' + ((STATE.session && STATE.session.userId) || 'p'); }
  function norm(s) { return A.norm(s); }

  A.renderParent = function (view) {
    P.root = view; var seq = ++P.seq;
    view.innerHTML = '<div class="al alp"><div class="al-hero al-sk"><i></i></div><div class="al-skgrid">' + new Array(7).join('<div class="al-sk-ph"></div>') + '</div></div>';
    api('album', 'getClassAlbumForParent', {}).then(function (res) {
      if (seq !== P.seq) return;
      if (!res || !res.success) { view.innerHTML = A.emptyState('image', 'آلبومی برای نمایش نیست', (res && res.message) || ''); return; }
      P.data = res; P.posts = res.all || []; P.byId = {}; P.posts.forEach(function (p) { P.byId[p.id] = p; });
      P.seenAt = Number(A.lsGet(seenKey())) || 0; P.shown = 80; P.childId = (res.children || []).length === 1 ? res.children[0].id : (P.childId === 'all' || (res.children || []).some(function (c) { return c.id === P.childId; }) ? P.childId : 'all');
      mount();
      loadEngagement();
    }).catch(function (err) { if (seq === P.seq) view.innerHTML = A.emptyState('image', 'خطا در ارتباط با سرور', (err && err.message) || ''); });
  };

  function loadEngagement() {
    var ids = P.posts.map(function (p) { return p.id; }); if (!ids.length) return;
    api('album', 'getAlbumEngagementSummary', { postIds: ids }).then(function (res) {
      if (!res || !res.success) return; P.eng = res.summary || {};
      P.posts.forEach(function (p) { p.engagement = P.eng[p.id] || p.engagement; });
      repaintCards();
    }).catch(function () { /* بدونِ شمارش هم کار می‌کند */ });
  }

  /* ---------- مجموعه‌یِ مربوط به فرزندِ انتخاب‌شده ---------- */
  function childPostIds() {
    if (P.childId === 'all') return null;
    var ids = {}, d = P.data, ch = (d.children || []).filter(function (c) { return c.id === P.childId; })[0]; if (!ch) return null;
    (d.general || []).forEach(function (p) { ids[p.id] = 1; });
    (d.byChild || []).forEach(function (c) { if (c.id === P.childId) (c.photos || []).forEach(function (p) { ids[p.id] = 1; }); });
    (d.byClass || []).forEach(function (g) { if (String(g.classId) === String(ch.classId)) (g.photos || []).forEach(function (p) { ids[p.id] = 1; }); });
    return ids;
  }
  function scoped() {
    var ids = childPostIds(), q = norm(P.q);
    return P.posts.filter(function (p) {
      if (ids && !ids[p.id]) return false;
      if (P.scope !== 'all' && p.scope !== P.scope) return false;
      if (P.tag && (p.tags || []).indexOf(P.tag) < 0) return false;
      if (q && norm((p.caption || '') + ' ' + (p.albumTitle || '') + ' ' + (p.tags || []).join(' ') + ' ' + (p.scopeLabel || '')).indexOf(q) < 0) return false;
      return true;
    });
  }
  function baseSet() { var ids = childPostIds(); return P.posts.filter(function (p) { return !ids || ids[p.id]; }); }
  function dayKey(raw) { var d = new Date(raw); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  /* ---------- استوری‌ها: آلبوم‌ها + روزهایِ پرعکس ---------- */
  function storyGroups() {
    var base = baseSet(), groups = {}, order = [];
    base.forEach(function (p) {
      var key = p.albumId ? 'a:' + p.albumId : 'd:' + dayKey(p.createdAtRaw);
      var g = groups[key] || (groups[key] = { key: key, title: p.albumId ? (p.albumTitle || 'آلبوم') : A.relDay(p.createdAtRaw), posts: [], newest: 0, isAlbum: !!p.albumId });
      g.posts.push(p); if (p.createdAtRaw > g.newest) g.newest = p.createdAtRaw; order.push(key);
    });
    var list = Object.keys(groups).map(function (k) { return groups[k]; }).filter(function (g) { return g.isAlbum || g.posts.length >= 2; });
    list.forEach(function (g) { g.posts.sort(function (a, b) { return a.createdAtRaw - b.createdAtRaw; }); g.fresh = g.posts.some(function (p) { return p.createdAtRaw > P.seenAt; }); });
    return list.sort(function (a, b) { return b.newest - a.newest; }).slice(0, 16);
  }
  function storiesHtml() {
    var list = storyGroups(); if (!list.length) return '';
    return '<section class="alp-stories" aria-label="استوری‌ها"><div class="al-strip" role="group" aria-label="استوری‌ها">' + list.map(function (g, i) {
      var last = g.posts[g.posts.length - 1];
      return '<button type="button" class="al-story' + (g.fresh ? ' fresh' : ' seen') + '" data-story="' + i + '" role="listitem"><span class="rg"><span class="im"><img src="' + esc(last.imageUrl) + '" alt="" loading="lazy" decoding="async"></span><i class="n">' + fa(g.posts.length) + '</i></span><b>' + esc(g.title) + '</b></button>';
    }).join('') + '</div></section>';
  }

  /* ---------- قاب ---------- */
  function heroPolas() {
    return baseSet().slice(0, 3).map(function (p, i) { return '<span class="al-pol p' + i + '"><img src="' + esc(p.imageUrl) + '" alt="" loading="lazy" decoding="async"></span>'; }).join('');
  }
  function mount() {
    var view = P.root; if (!view || !view.isConnected) return;
    var d = P.data, kids = d.children || [], base = baseSet(), fresh = base.filter(function (p) { return p.createdAtRaw > P.seenAt; }).length;
    var childChips = kids.length > 1 ? '<div class="alp-kids" role="group" aria-label="فرزند">' +
      '<button type="button" class="alp-kid' + (P.childId === 'all' ? ' on' : '') + '" data-kid="all" aria-pressed="' + (P.childId === 'all') + '"><span class="av all">' + IC.grid + '</span><b>همه</b></button>' +
      kids.map(function (c) { return '<button type="button" class="alp-kid' + (P.childId === c.id ? ' on' : '') + '" data-kid="' + esc(c.id) + '" aria-pressed="' + (P.childId === c.id) + '"><span class="av">' + A.avatarHtml(c.fullName, c.imageUrl, 'sm') + '</span><b>' + esc(String(c.fullName).split(' ')[0]) + '</b></button>'; }).join('') + '</div>' : '';
    var who = kids.length === 1 ? kids[0].fullName : (P.childId !== 'all' ? (kids.filter(function (c) { return c.id === P.childId; })[0] || {}).fullName : '');
    view.innerHTML =
      '<div class="al alp" id="alpRoot">' +
        '<header class="al-hero parent"><div class="al-polas" aria-hidden="true" id="alpPolas">' + heroPolas() + '</div>' +
          '<div class="al-herotx"><span class="al-eyebrow">لحظه‌هایِ کلاس و خانه</span><h2>آلبومِ خاطره‌ها' + (who ? ' <small>' + esc(who) + '</small>' : '') + '</h2>' +
            '<p>' + (base.length ? fa(base.length) + ' لحظه' + (fresh ? ' — <b>' + fa(fresh) + ' تازه</b> از آخرین بازدیدِ شما' : '') : 'به‌محضِ انتشارِ عکس‌ها، اینجا می‌بینیدشان.') + '</p>' + childChips + '</div></header>' +
        '<div id="alpStories">' + storiesHtml() + '</div>' +
        '<div class="al-layout alp-layout"><aside class="al-side alp-side" id="alpSide" aria-label="فیلتر">' + sideHtml() + '</aside>' +
          '<main class="al-main"><div class="alp-bar"><label class="al-search">' + A.svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.6-4.6"/>') + '<input type="search" id="alpQ" placeholder="جست‌وجو در توضیح و برچسب…" value="' + esc(P.q) + '" autocomplete="off" aria-label="جست‌وجو"></label>' +
            '<button type="button" class="al-btn onlym" data-sideopen>' + IC.filter + '<span>فیلتر</span></button></div>' +
            '<div class="alp-chips" id="alpChips">' + chipsHtml() + '</div><div id="alpTl"></div><div class="al-more" id="alpMore"></div></main></div>' +
        '<div class="al-sr" id="alLive" aria-live="polite"></div></div>';
    wire(); renderTimeline();
    // «تازه‌ها» پس از نمایش به‌عنوانِ دیده‌شده ثبت می‌شود (نشانه‌ها تا پایانِ همین بازدید می‌مانند)
    var newest = P.posts.reduce(function (m, p) { return Math.max(m, p.createdAtRaw); }, 0); if (newest) A.lsSet(seenKey(), String(Math.max(newest, Date.now() - 1000)));
  }
  function sideHtml() {
    var base = baseSet(), months = {}, tags = {};
    base.forEach(function (p) { var m = A.monthLabel(p.createdAtRaw); months[m] = (months[m] || 0) + 1; (p.tags || []).forEach(function (t) { tags[t] = (tags[t] || 0) + 1; }); });
    var tl = Object.keys(tags).map(function (k) { return { t: k, n: tags[k] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 16);
    return '<div class="al-sidehead"><b>گشت‌وگذار</b><button type="button" class="al-x only-m" data-sideclose aria-label="بستن">' + IC.x + '</button></div>' +
      '<div class="al-tree"><div class="al-th">ماه‌ها</div>' + Object.keys(months).map(function (m) { return '<button type="button" class="al-ti" data-month="' + esc(m) + '"><span>' + esc(m) + '</span><b>' + fa(months[m]) + '</b></button>'; }).join('') + (Object.keys(months).length ? '' : '<p class="al-stip">هنوز عکسی نیست</p>') + '</div>' +
      (tl.length ? '<div class="al-tree"><div class="al-th">برچسب‌ها</div><div class="al-tgs">' + tl.map(function (t) { return '<button type="button" class="al-tg' + (P.tag === t.t ? ' on' : '') + '" data-tag="' + esc(t.t) + '" aria-pressed="' + (P.tag === t.t) + '">#' + esc(t.t) + '<b>' + fa(t.n) + '</b></button>'; }).join('') + '</div></div>' : '') +
      '<div class="al-tree"><div class="al-th">راهنما</div><p class="al-stip">روی هر عکس بزنید تا بزرگ شود؛ واکنش بدهید، کامنت بگذارید یا دانلودش کنید.</p></div>';
  }
  function chipsHtml() {
    var base = baseSet(), c = { all: base.length, General: 0, Class: 0, Student: 0 }; base.forEach(function (p) { c[p.scope] += 1; });
    return [['all', 'همه'], ['Student', 'ویژه‌یِ فرزندم'], ['Class', 'کلاس'], ['General', 'عمومی']].map(function (s) {
      return '<button type="button" class="al-sc' + (P.scope === s[0] ? ' on' : '') + '" data-scope="' + s[0] + '" aria-pressed="' + (P.scope === s[0]) + '"><span>' + s[1] + '</span><b>' + fa(c[s[0]]) + '</b></button>';
    }).join('') + (P.tag ? '<button type="button" class="al-sc on tag" data-tag="' + esc(P.tag) + '">#' + esc(P.tag) + ' ×</button>' : '');
  }

  /* ---------- خطِ زمانی ---------- */
  function renderTimeline() {
    var host = qs('alpTl'); if (!host) return;
    var list = scoped(); P.view = list.map(function (p) { return p.id; });
    if (!list.length) {
      host.innerHTML = '<div class="al-empty">' + IC.image + '<b>' + (P.posts.length ? 'عکسی با این فیلتر نیست' : 'هنوز عکسی منتشر نشده') + '</b><span>' + (P.posts.length ? 'فیلترها را کم کنید.' : 'وقتی معلم عکسی منتشر کند، همین‌جا می‌بینید و اعلانِ تازه‌ها را هم خواهید داشت.') + '</span>' +
        (P.posts.length ? '<button type="button" class="al-btn primary" data-clear>پاک‌کردنِ فیلترها</button>' : '') + '</div>'; qs('alpMore').innerHTML = ''; return;
    }
    var shown = list.slice(0, P.shown), days = [], map = {};
    shown.forEach(function (p) { var k = dayKey(p.createdAtRaw); if (!map[k]) { map[k] = { k: k, raw: p.createdAtRaw, posts: [] }; days.push(map[k]); } map[k].posts.push(p); });
    var lastMonth = '';
    host.innerHTML = days.map(function (d) {
      var m = A.monthLabel(d.raw), head = m !== lastMonth ? '<h3 class="alp-month" id="m-' + esc(m) + '">' + esc(m) + '</h3>' : ''; lastMonth = m;
      return head + '<section class="alp-day"><header><b>' + esc(A.relDay(d.raw)) + '</b><span>' + fa(d.posts.length) + ' عکس</span></header><div class="al-grid pv">' + d.posts.map(function (p) {
        var h = A.parentCardHtml(p, {}); return p.createdAtRaw > P.seenAt ? h.replace('<div class="al-ph" ', '<span class="alp-new">تازه</span><div class="al-ph" ') : h;
      }).join('') + '</div></section>';
    }).join('');
    var more = qs('alpMore');
    if (list.length > shown.length) {
      more.innerHTML = '<button type="button" class="al-btn" data-more>نمایشِ عکس‌هایِ بیشتر</button>';
      if (P.io) P.io.disconnect();
      if ('IntersectionObserver' in window) { P.io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { P.io.disconnect(); P.shown += 80; renderTimeline(); } }, { rootMargin: '700px' }); P.io.observe(more); }
    } else { more.innerHTML = ''; if (P.io) P.io.disconnect(); }
  }
  function repaintCards() {
    Array.prototype.forEach.call(document.querySelectorAll('#alpTl .al-card[data-id]'), function (el) {
      var p = P.byId[el.getAttribute('data-id')]; if (!p) return;
      var bar = el.querySelector('.al-react'); if (bar) { var tmp = document.createElement('div'); tmp.innerHTML = A.reactBarHtml(p, false); bar.replaceWith(tmp.firstChild); }
      var cm = el.querySelector('[data-cm] span'); if (cm) cm.textContent = (p.engagement && p.engagement.commentCount) ? fa(p.engagement.commentCount) + ' کامنت' : 'کامنت';
    });
  }
  function react(id, r) {
    var p = P.byId[id]; if (!p) return; var e = p.engagement || (p.engagement = { reactions: {}, likeCount: 0, myReaction: '', commentCount: 0 });
    var before = JSON.parse(JSON.stringify(e)), mine = e.myReaction;
    // خوش‌بینانه
    if (mine) { e.reactions[mine] = Math.max(0, (e.reactions[mine] || 1) - 1); if (!e.reactions[mine]) delete e.reactions[mine]; }
    if (mine === r) e.myReaction = ''; else { e.myReaction = r; e.reactions[r] = (e.reactions[r] || 0) + 1; }
    repaintCards(); if (P.viewer) P.viewer.refresh(true);
    api('album', 'toggleAlbumPostLike', { postId: id, reaction: r }).then(function (res) { if (!res || !res.success) throw new Error((res && res.message) || 'ثبت نشد'); })
      .catch(function (err) { p.engagement = before; repaintCards(); if (P.viewer) P.viewer.refresh(true); toast((err && err.message) || 'خطا در ارتباط با سرور', 'error'); });
  }

  /* ---------- نمایشگر (عکس + واکنش + کامنت) ---------- */
  function openViewer(startId, list) {
    var ids = (list && list.length ? list : (P.view.indexOf(startId) > -1 ? P.view : [startId])).slice(), idx = Math.max(0, ids.indexOf(startId)), prevFocus = document.activeElement, comments = [], cmFor = '';
    var box = document.createElement('div'); box.className = 'al-vw parent'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'نمایِ بزرگِ عکس');
    document.body.appendChild(box); A.lockBody(true);
    var api2 = { refresh: function (soft) { draw(soft); }, close: close }; P.viewer = api2;
    function cur() { return P.byId[ids[idx]]; }
    function draw(soft) {
      var p = cur(); if (!p) return close(); var e = p.engagement || {};
      box.innerHTML =
        '<div class="al-vbar"><button type="button" class="al-vb" data-vclose aria-label="بستن">' + IC.x + '</button><b class="al-vcnt">' + fa(idx + 1) + ' از ' + fa(ids.length) + '</b><div class="sp"></div>' +
          '<a class="al-vb" href="' + esc(p.imageUrl) + '" download="' + esc(A.fileName(p)) + '" aria-label="دانلودِ عکس">' + IC.download + '</a></div>' +
        '<div class="al-vstage withp"><button type="button" class="al-vnav prev" data-vnext aria-label="عکسِ بعدی"' + (idx >= ids.length - 1 ? ' disabled' : '') + '>' + IC.left + '</button>' +
          '<div class="al-vimg"><img src="' + esc(p.imageUrl) + '" alt="' + esc(p.caption || p.scopeLabel || 'عکس') + '"></div>' +
          '<button type="button" class="al-vnav next" data-vprev aria-label="عکسِ قبلی"' + (idx <= 0 ? ' disabled' : '') + '>' + IC.right + '</button></div>' +
        '<aside class="al-vpanel open" aria-label="جزئیات">' +
          '<div class="al-pvrow"><span class="al-chip sc-' + p.scope + '">' + (A.SCOPE[p.scope] || A.SCOPE.General).ico + esc(p.scopeLabel) + '</span><time>' + esc(A.dayLabel(p.createdAtRaw)) + '</time></div>' +
          (p.albumTitle ? '<div class="al-meta"><span>' + IC.folder + esc(p.albumTitle) + '</span></div>' : '') +
          (p.caption ? '<p class="al-cap big">' + esc(p.caption) + '</p>' : '') + ((p.tags || []).length ? '<div class="al-tgs">' + A.tagChipsHtml(p, 'data-vtag') + '</div>' : '') +
          A.reactBarHtml(p, false) + '<div class="al-meta"><span>' + esc(p.teacherName || '') + '</span></div>' +
          '<div class="al-field"><label>کامنت‌ها <b>' + (e.commentCount ? fa(e.commentCount) : '') + '</b></label><div class="al-cms" id="pvCms"></div></div></aside>';
      var f = box.querySelector('[data-vclose]'); if (f && !box.contains(document.activeElement)) f.focus();
      paintComments();
      if (cmFor !== p.id) { cmFor = p.id; loadComments(p.id); }
    }
    function paintComments() {
      var host = box.querySelector('#pvCms'); if (!host) return;
      host.innerHTML = (comments.length ? comments.map(function (c) { return '<div class="al-cm' + (c.mine ? ' mine' : '') + '"><div><b>' + esc(c.userName || '') + '</b><small>' + (c.userRole === 'Parent' ? 'ولی' : 'کادر') + '</small></div><p>' + esc(c.body) + '</p>' + (c.mine ? '<button type="button" class="al-link" data-cmdel="' + esc(c.id) + '">حذف</button>' : '') + '</div>'; }).join('') : '<span class="al-stip">هنوز کامنتی نیست؛ اولین نفر باشید 💬</span>') +
        '<div class="al-addrow"><input type="text" id="pvCmNew" maxlength="300" placeholder="یک کامنتِ کوتاه بنویسید…" aria-label="کامنت"><button type="button" class="al-btn primary" data-cmadd>ارسال</button></div>';
    }
    function loadComments(pid) {
      comments = []; paintComments();
      api('album', 'getAlbumComments', { postId: pid }).then(function (res) { if (!cur() || cur().id !== pid) return; comments = (res && res.comments) || []; paintComments(); }).catch(function () { /* ignore */ });
    }
    function go(d) { var n = idx + d; if (n < 0 || n >= ids.length) return; idx = n; draw(); }
    function close() { document.removeEventListener('keydown', onKey); box.remove(); A.lockBody(false); P.viewer = null; if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* ignore */ } } }
    function onKey(ev) {
      var tag = (ev.target && ev.target.tagName) || ''; if (/INPUT|TEXTAREA|SELECT/.test(tag)) { if (ev.key === 'Escape') ev.target.blur(); return; }
      if (ev.key === 'Escape') close(); else if (ev.key === 'ArrowLeft') { go(1); ev.preventDefault(); } else if (ev.key === 'ArrowRight') { go(-1); ev.preventDefault(); }
    }
    document.addEventListener('keydown', onKey);
    var sx = null; box.addEventListener('touchstart', function (e) { sx = e.touches.length === 1 && !e.target.closest('.al-vpanel') ? e.touches[0].clientX : null; }, { passive: true });
    box.addEventListener('touchend', function (e) { if (sx === null || !e.changedTouches.length) { sx = null; return; } var dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1); });
    var lastTap = 0;
    box.addEventListener('click', function (e) {
      var q = function (s) { return e.target.closest ? e.target.closest(s) : null; }, b, p = cur();
      if (q('[data-vclose]')) return close(); if (q('[data-vnext]')) return go(1); if (q('[data-vprev]')) return go(-1);
      if ((b = q('[data-react]'))) { return react(b.getAttribute('data-id'), b.getAttribute('data-react')); }
      if ((b = q('[data-vtag]'))) { P.tag = b.getAttribute('data-vtag'); close(); mount(); return; }
      if (q('.al-vimg img')) { var now = Date.now(); if (now - lastTap < 320) { var r = p.engagement && p.engagement.myReaction === '❤️' ? null : '❤️'; if (r) react(p.id, r); } lastTap = now; return; }
      if (q('[data-cmadd]')) {
        var inp = box.querySelector('#pvCmNew'), body = inp.value.trim(); if (!body) return; inp.disabled = true;
        api('album', 'addAlbumComment', { postId: p.id, body: body }).then(function (res) {
          if (!res || !res.success) { inp.disabled = false; return toast((res && res.message) || 'ثبت نشد', 'error'); }
          p.engagement = p.engagement || {}; p.engagement.commentCount = (p.engagement.commentCount || 0) + 1; comments.push(res.comment); draw(true); repaintCards();
        }).catch(function (er) { inp.disabled = false; toast((er && er.message) || 'خطا در ارتباط با سرور', 'error'); }); return;
      }
      if ((b = q('[data-cmdel]'))) {
        api('album', 'deleteAlbumComment', { commentId: b.getAttribute('data-cmdel') }).then(function (res) {
          if (!res || !res.success) return toast((res && res.message) || 'حذف نشد', 'error');
          comments = comments.filter(function (c) { return c.id !== b.getAttribute('data-cmdel'); }); p.engagement.commentCount = Math.max(0, (p.engagement.commentCount || 1) - 1); draw(true); repaintCards();
        }); return;
      }
    });
    box.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'pvCmNew') { e.preventDefault(); var bt = box.querySelector('[data-cmadd]'); if (bt) bt.click(); } });
    draw();
  }

  /* ---------- استوری (تمام‌صفحه، خودکار، با توقف) ---------- */
  function openStory(group) {
    var list = group.posts.slice(), i = 0, DUR = 5200, t0 = 0, raf = 0, paused = false, acc = 0, prevFocus = document.activeElement;
    var box = document.createElement('div'); box.className = 'alp-story'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'استوری ' + group.title);
    document.body.appendChild(box); A.lockBody(true);
    function cur() { return list[i]; }
    function draw() {
      var p = cur(), e = p.engagement || {};
      box.innerHTML = '<div class="bars">' + list.map(function (_, k) { return '<i class="' + (k < i ? 'done' : '') + '"><b data-b="' + k + '"></b></i>'; }).join('') + '</div>' +
        '<div class="top"><div class="ttl"><b>' + esc(group.title) + '</b><small>' + esc(A.relDay(p.createdAtRaw)) + ' · ' + fa(i + 1) + ' از ' + fa(list.length) + '</small></div><button type="button" class="al-vb" data-sclose aria-label="بستن">' + IC.x + '</button></div>' +
        '<div class="stage"><img src="' + esc(p.imageUrl) + '" alt="' + esc(p.caption || group.title) + '"><button type="button" class="hit l" data-snext aria-label="بعدی"></button><button type="button" class="hit r" data-sprev aria-label="قبلی"></button></div>' +
        '<div class="bot">' + (p.caption ? '<p>' + esc(p.caption) + '</p>' : '') + '<div class="rx" role="group" aria-label="واکنش">' + A.REACTIONS.map(function (r) { return '<button type="button" class="' + (e.myReaction === r ? 'on' : '') + '" data-react="' + r + '" data-id="' + esc(p.id) + '" aria-label="واکنش ' + r + '">' + r + '</button>'; }).join('') + '<button type="button" class="al-vb" data-sopen aria-label="کامنت و جزئیات">' + IC.chat + '</button></div></div>';
      acc = 0; t0 = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
      var f = box.querySelector('[data-sclose]'); if (f) f.focus();
    }
    function tick(now) {
      if (paused) { t0 = now; raf = requestAnimationFrame(tick); return; }
      acc += now - t0; t0 = now; var b = box.querySelector('[data-b="' + i + '"]'); if (b) b.style.width = Math.min(100, acc / DUR * 100) + '%';
      if (acc >= DUR) { if (i < list.length - 1) { i += 1; draw(); } else close(); return; } raf = requestAnimationFrame(tick);
    }
    function close() { cancelAnimationFrame(raf); document.removeEventListener('keydown', onKey); box.remove(); A.lockBody(false); if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* ignore */ } } mountStoriesOnly(); }
    function onKey(e) { if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') { if (i < list.length - 1) { i += 1; draw(); } e.preventDefault(); } else if (e.key === 'ArrowRight') { if (i > 0) { i -= 1; draw(); } e.preventDefault(); } else if (e.key === ' ') { paused = !paused; e.preventDefault(); } }
    document.addEventListener('keydown', onKey);
    box.addEventListener('pointerdown', function (e) { if (e.target.closest('.hit')) paused = true; });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { box.addEventListener(ev, function () { paused = false; }); });
    box.addEventListener('click', function (e) {
      var q = function (s) { return e.target.closest ? e.target.closest(s) : null; }, b;
      if (q('[data-sclose]')) return close();
      if (q('[data-snext]')) { if (i < list.length - 1) { i += 1; draw(); } else close(); return; }
      if (q('[data-sprev]')) { if (i > 0) { i -= 1; draw(); } return; }
      if ((b = q('[data-react]'))) { react(b.getAttribute('data-id'), b.getAttribute('data-react')); var p = cur(); var e2 = p.engagement || {}; Array.prototype.forEach.call(box.querySelectorAll('.rx [data-react]'), function (x) { x.classList.toggle('on', e2.myReaction === x.getAttribute('data-react')); }); return; }
      if (q('[data-sopen]')) { var pid = cur().id; close(); openViewer(pid, list.map(function (x) { return x.id; })); return; }
    });
    draw();
  }
  function mountStoriesOnly() { var h = qs('alpStories'); if (h) h.innerHTML = storiesHtml(); }

  /* ---------- رویدادها ---------- */
  function refreshAll() { var s = qs('alpSide'); if (s) s.innerHTML = sideHtml(); var c = qs('alpChips'); if (c) c.innerHTML = chipsHtml(); P.shown = 80; renderTimeline(); }
  function wire() {
    var root = qs('alpRoot');
    root.addEventListener('click', function (e) {
      var q = function (s) { return e.target.closest ? e.target.closest(s) : null; }, b;
      if ((b = q('[data-react]'))) { return react(b.getAttribute('data-id'), b.getAttribute('data-react')); }
      if ((b = q('[data-cm]'))) { return openViewer(b.getAttribute('data-cm')); }
      if ((b = q('[data-open]'))) { return openViewer(b.getAttribute('data-open')); }
      if ((b = q('[data-story]'))) { var g = storyGroups()[+b.getAttribute('data-story')]; if (g) openStory(g); return; }
      if ((b = q('[data-kid]'))) { P.childId = b.getAttribute('data-kid'); P.scope = 'all'; P.tag = ''; mount(); return; }
      if ((b = q('[data-scope]'))) { P.scope = b.getAttribute('data-scope'); refreshAll(); return; }
      if ((b = q('[data-tag]'))) { var t = b.getAttribute('data-tag'); P.tag = P.tag === t ? '' : t; refreshAll(); return; }
      if ((b = q('[data-tagf]'))) { var t2 = b.getAttribute('data-tagf'); P.tag = P.tag === t2 ? '' : t2; refreshAll(); return; }
      if ((b = q('[data-month]'))) { var el = document.getElementById('m-' + b.getAttribute('data-month')); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); var s = qs('alpSide'); if (s) { s.classList.remove('open'); A.lockBody(false); } return; }
      if (q('[data-clear]')) { P.scope = 'all'; P.tag = ''; P.q = ''; var qi = qs('alpQ'); if (qi) qi.value = ''; refreshAll(); return; }
      if (q('[data-more]')) { P.shown += 80; renderTimeline(); return; }
      if (q('[data-sideopen]')) { var s1 = qs('alpSide'); if (s1) { s1.classList.add('open'); A.lockBody(true); } return; }
      if (q('[data-sideclose]')) { var s2 = qs('alpSide'); if (s2) { s2.classList.remove('open'); A.lockBody(false); } return; }
    });
    root.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.al-ph[data-open]')) { e.preventDefault(); e.target.click(); } });
    var qt = null; root.addEventListener('input', function (e) { if (e.target.id !== 'alpQ') return; var v = e.target.value; clearTimeout(qt); qt = setTimeout(function () { P.q = v; P.shown = 80; renderTimeline(); }, 160); });
  }
}());
