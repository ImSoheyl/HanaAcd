/* ==========================================================================
 *  panel-homefeedback.js — «بازخورد خانه» برای ولی (بازطراحی)
 *   - نوارِ ۷ روزِ اخیر (روزهای ثبت‌شده علامت دارند؛ می‌شود برای روزِ قبل هم ثبت/ویرایش کرد)
 *   - ۳ مرحله‌ی کوتاه: حال‌وهوا ← آنچه در خانه دیدید (چیپ‌های دسته‌بندی‌شده) ← پیام برای مربی
 *   - عبارت‌های آماده + دیکته‌ی صوتی (اگر مرورگر پشتیبانی کند) + پیش‌نویسِ خودکار
 *   - نوارِ ثبتِ ثابت با پیشرفتِ مراحل؛ بعد از ثبت: جشنِ کوچک و «روزهای پیاپی»
 *  همان APIهای قبلی (homeFeedback.saveHomeFeedback / getHomeFeedbackForChild). بعد از panel.js لود می‌شود.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel; if (!H) return;
  var api = H.api, toast = H.toast, icon = H.icon, esc = H.escapeHtml, qs = H.qs, fa = H.fa;
  var MOODS = [['Happy', '😊', 'شاد و سرحال', 'g'], ['Calm', '🙂', 'آرام', 'b'], ['Tired', '😴', 'خسته', 'p'], ['Cranky', '😣', 'بی‌قرار', 'o'], ['Crying', '😢', 'گریان', 'r']];
  var GROUPS = [
    ['حال و رفتار', [['Energetic', '⚡', 'پرانرژی'], ['Talkative', '💬', 'پرحرف'], ['Affectionate', '🤗', 'مهربان‌تر از همیشه'], ['Quiet', '🤫', 'ساکت‌تر از همیشه'], ['Clingy', '🧸', 'به من چسبیده بود']]],
    ['غذا', [['BigAppetite', '🍽️', 'خیلی گرسنه بود'], ['LowAppetite', '🥣', 'کم‌اشتها بود']]],
    ['خواب', [['SleptWell', '🌙', 'راحت خوابید'], ['SleepTrouble', '🌧️', 'مشکلِ خواب داشت']]]
  ];
  var PHRASES = ['امروز خیلی از مهدکودک تعریف کرد 💛', 'کمی خسته به نظر می‌رسید', 'دوست دارم درباره‌ی رفتارش صحبت کنیم', 'امروز غذایش را کامل نخورد', 'دیشب دیر خوابید', 'یک چیز جدید یاد گرفته و ذوق دارد 🌱'];
  var DAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
  var S = { sid: '', date: '', hist: {}, kids: [] };

  function iso(d) { var m = d.getMonth() + 1, x = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (x < 10 ? '0' : '') + x; }
  function today() { return window.__localIsoDate ? window.__localIsoDate() : iso(new Date()); }
  function addDays(isoStr, n) { var p = isoStr.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2] + n); return iso(d); }
  function jday(isoStr) { try { var j = window.HanaJ.toJ(window.HanaJ.parse(isoStr)); return j; } catch (e) { return null; } }
  function longLabel(isoStr) { return isoStr === today() ? 'امروز' : isoStr === addDays(today(), -1) ? 'دیروز' : (window.HanaJ ? fa(window.HanaJ.show(isoStr)) : isoStr); }
  function draftKey() { return 'hfx:' + S.sid + ':' + S.date; }

  function streak() {
    var n = 0, d = today();
    if (!S.hist[d]) d = addDays(d, -1);           // امروز هنوز ثبت نشده بود → از دیروز می‌شماریم
    while (S.hist[d]) { n++; d = addDays(d, -1); }
    return n;
  }

  function stripHtml() {
    var t = today(), out = '';
    for (var i = 6; i >= 0; i--) {
      var d = addDays(t, -i), e = S.hist[d], m = e && MOODS.filter(function (x) { return x[0] === e.mood; })[0], jd = jday(d);
      out += '<button type="button" class="hfx-day' + (d === S.date ? ' on' : '') + (e ? ' done' : '') + '" data-d="' + d + '"><small>' + DAYS[(new Date(d.replace(/-/g, '/')).getDay() + 1) % 7] + '</small><b>' + fa(jd ? jd.jd : '') + '</b><i>' + (m ? m[1] : (e ? '✓' : '')) + '</i></button>';
    }
    return out;
  }

  function mount(host, o) {
    var kid = o.kid || {}, entry = S.hist[S.date] || null;
    var st = { mood: entry ? entry.mood : '', traits: entry ? entry.traits.slice() : [], note: entry ? entry.note : '' };
    try { var dr = JSON.parse(localStorage.getItem(draftKey()) || 'null'); if (dr && !entry) st = dr; } catch (e) { /* */ }
    var rec = window.SpeechRecognition || window.webkitSpeechRecognition, sr = null, listening = false;

    host.innerHTML =
      '<div class="hfx">' +
        '<header class="hfx-hero"><div class="hfx-who"><span class="hfx-av">' + H.avatarHtml(kid.fullName || '', kid.imageUrl || '') + '</span><div><small>بازخوردِ خانه</small><h2>' + esc(longLabel(S.date)) + '، ' + esc((kid.fullName || 'فرزندتان').split(' ')[0]) + ' چطور بود؟</h2></div></div>' +
        '<div class="hfx-strip" id="hfxStrip">' + stripHtml() + '</div></header>' +
        '<section class="hfx-step"><h3><span>۱</span> حال‌وهوا</h3><div class="hfx-moods" id="hfxMoods">' + MOODS.map(function (m) { return '<button type="button" class="hfx-mood ' + m[3] + (st.mood === m[0] ? ' on' : '') + '" data-m="' + m[0] + '" aria-pressed="' + (st.mood === m[0]) + '"><em>' + m[1] + '</em><b>' + m[2] + '</b></button>'; }).join('') + '</div></section>' +
        '<section class="hfx-step"><h3><span>۲</span> در خانه چه دیدید؟ <small>اختیاری، چند مورد را بزنید</small></h3>' + GROUPS.map(function (g) { return '<div class="hfx-grp"><label>' + g[0] + '</label><div class="hfx-chips">' + g[1].map(function (t) { return '<button type="button" class="hfx-chip' + (st.traits.indexOf(t[0]) > -1 ? ' on' : '') + '" data-t="' + t[0] + '" aria-pressed="' + (st.traits.indexOf(t[0]) > -1) + '"><i>' + t[1] + '</i>' + t[2] + '</button>'; }).join('') + '</div></div>'; }).join('') + '</section>' +
        '<section class="hfx-step"><h3><span>۳</span> پیامی برای مربی <small>اختیاری</small></h3>' +
          '<div class="hfx-note"><textarea id="hfxNote" rows="3" maxlength="600" placeholder="هر نکته‌ای که فکر می‌کنید مربی باید بداند…">' + esc(st.note) + '</textarea>' +
          '<div class="hfx-nt"><button type="button" class="hfx-mic" id="hfxMic"' + (rec ? '' : ' hidden') + ' aria-label="دیکته‌ی صوتی">' + icon('megaphone') + '<span>بگویید</span></button><span class="hfx-cnt" id="hfxCnt"></span></div></div>' +
          '<div class="hfx-phr">' + PHRASES.map(function (p) { return '<button type="button" data-p="' + esc(p) + '">+ ' + esc(p) + '</button>'; }).join('') + '</div></section>' +
        '<div class="hfx-bar" role="region" aria-label="ثبت"><div class="hfx-prog" id="hfxProg"><i></i><i></i><i></i></div><span class="hfx-st" id="hfxSt"></span>' +
          '<button type="button" class="btn btn-primary" id="hfxSave">' + icon('checkCirc') + ' <span>' + (entry ? 'به‌روزرسانی' : 'ثبت بازخورد') + '</span></button></div>' +
        '<section class="hfx-hist"><h3>پلِ خانه و مدرسه</h3><div class="hfx-streak" id="hfxStreak"></div><div id="hfxTl"></div></section>' +
      '</div>';

    function note() { return qs('hfxNote'); }
    function progress() {
      var done = [!!st.mood, st.traits.length > 0, !!note().value.trim()];
      qs('hfxProg').querySelectorAll('i').forEach(function (el, i) { el.classList.toggle('on', done[i]); });
      var okSave = done[0] || done[1] || done[2]; qs('hfxSave').disabled = !okSave;
      qs('hfxSt').textContent = okSave ? (done.filter(Boolean).length + '').replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }) + ' از ۳ بخش پر شد' : 'یک مورد را انتخاب کنید';
      qs('hfxCnt').textContent = fa(note().value.length) + '/۶۰۰';
    }
    function saveDraft() { if (!entry) { try { localStorage.setItem(draftKey(), JSON.stringify({ mood: st.mood, traits: st.traits, note: note().value })); } catch (e) { /* */ } } }
    function timeline() {
      var list = Object.keys(S.hist).sort().reverse().slice(0, 14), sk = streak();
      qs('hfxStreak').innerHTML = sk ? '<span class="hfx-fire">🔥 ' + fa(sk) + ' روزِ پیاپی بازخورد داده‌اید</span>' : '<span class="hfx-fire dim">با ثبتِ هر روز، «روزهای پیاپی» شما شروع می‌شود 🌱</span>';
      qs('hfxTl').innerHTML = list.length ? '<ul class="hfx-tl">' + list.map(function (d) {
        var e = S.hist[d], m = MOODS.filter(function (x) { return x[0] === e.mood; })[0];
        return '<li><button type="button" data-d="' + d + '"><span class="dot">' + (m ? m[1] : '📝') + '</span><span class="bd"><b>' + (m ? m[2] : 'ثبت شد') + '</b><time>' + esc(longLabel(d)) + '</time>' +
          (e.traitLabels && e.traitLabels.length ? '<span class="tg">' + e.traitLabels.map(function (t) { return '<i>' + esc(t) + '</i>'; }).join('') + '</span>' : '') + (e.note ? '<p>' + esc(e.note) + '</p>' : '') + '</span></button></li>';
      }).join('') + '</ul>' : '<p class="hfx-empty">هنوز بازخوردی ثبت نشده است. اولین بازخوردتان را بنویسید 💛</p>';
    }

    host.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-d')) { S.date = b.getAttribute('data-d'); return mount(host, o); }
      if (b.hasAttribute('data-m')) { st.mood = st.mood === b.getAttribute('data-m') ? '' : b.getAttribute('data-m'); host.querySelectorAll('.hfx-mood').forEach(function (x) { var on = x.getAttribute('data-m') === st.mood; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); }
      else if (b.hasAttribute('data-t')) { var k = b.getAttribute('data-t'), i = st.traits.indexOf(k); if (i < 0) st.traits.push(k); else st.traits.splice(i, 1); b.classList.toggle('on', i < 0); b.setAttribute('aria-pressed', i < 0); }
      else if (b.hasAttribute('data-p')) { var n = note(), v = n.value.trim(); n.value = (v ? v + (/[.!؟?]$/.test(v) ? ' ' : '، ') : '') + b.getAttribute('data-p'); n.dispatchEvent(new Event('input')); return; }
      else if (b.id === 'hfxMic') return toggleMic();
      else if (b.id === 'hfxSave') return save(b);
      progress(); saveDraft();
    });
    note().addEventListener('input', function () { progress(); saveDraft(); });

    function toggleMic() {
      if (!rec) return;
      if (listening && sr) { sr.stop(); return; }
      sr = new rec(); sr.lang = 'fa-IR'; sr.interimResults = false; sr.continuous = false;
      sr.onstart = function () { listening = true; qs('hfxMic').classList.add('on'); qs('hfxMic').lastChild.textContent = 'در حال گوش دادن…'; };
      sr.onend = function () { listening = false; var m = qs('hfxMic'); if (m) { m.classList.remove('on'); m.lastChild.textContent = 'بگویید'; } };
      sr.onerror = function () { toast('دیکته‌ی صوتی در دسترس نبود؛ متن را تایپ کنید.', 'error'); };
      sr.onresult = function (ev) { var t = ev.results[0][0].transcript, n = note(), v = n.value.trim(); n.value = (v ? v + ' ' : '') + t; n.dispatchEvent(new Event('input')); };
      try { sr.start(); } catch (x) { /* */ }
    }

    function save(btn) {
      var form = { mood: st.mood, traits: st.traits, note: note().value.trim() };
      btn.disabled = true; var span = btn.querySelector('span'), old = span.textContent; span.textContent = 'در حال ثبت…';
      api('homeFeedback', 'saveHomeFeedback', { studentId: S.sid, dateStr: S.date, form: form }).then(function (r) {
        if (!r.success) { btn.disabled = false; span.textContent = old; return toast(r.message || 'خطا در ثبت', 'error'); }
        try { localStorage.removeItem(draftKey()); } catch (e) { /* */ }
        var m = MOODS.filter(function (x) { return x[0] === form.mood; })[0];
        S.hist[S.date] = { date: S.date, mood: form.mood, traits: form.traits, note: form.note, traitLabels: form.traits.map(function (k) { for (var g = 0; g < GROUPS.length; g++) for (var j = 0; j < GROUPS[g][1].length; j++) if (GROUPS[g][1][j][0] === k) return GROUPS[g][1][j][2]; return k; }) };
        entry = S.hist[S.date]; strip(); timeline(); span.textContent = 'به‌روزرسانی'; progress();
        host.querySelector('.hfx').classList.add('celebrate'); setTimeout(function () { var h = host.querySelector('.hfx'); h && h.classList.remove('celebrate'); }, 1800);
        toast('بازخورد ثبت شد؛ مربی آن را می‌بیند ' + (m ? m[1] : '💛'), 'success');
      }).catch(function (err) { btn.disabled = false; span.textContent = old; toast(err.message || 'خطا', 'error'); });
    }
    function strip() { qs('hfxStrip').innerHTML = stripHtml(); }
    timeline(); progress();
  }

  function load(view) {
    view.innerHTML = '<div class="hfx"><div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div></div>';
    api('parent', 'getParentChildrenList', {}).then(function (res) {
      var kids = (res.success && res.children) || [];
      if (!kids.length) { view.innerHTML = H.emptyState('heart', 'فرزندی متصل نیست', ''); return; }
      S.kids = kids; if (!S.sid || !kids.some(function (c) { return c.id === S.sid; })) S.sid = kids[0].id;
      S.date = today();
      var kid = kids.filter(function (c) { return c.id === S.sid; })[0];
      api('homeFeedback', 'getHomeFeedbackForChild', { studentId: S.sid, limit: 60 }).then(function (h) {
        S.hist = {}; ((h && h.entries) || []).forEach(function (e) { S.hist[e.date] = e; });
        view.innerHTML = (kids.length > 1 ? '<div class="hfx-kids">' + kids.map(function (c) { return '<button type="button" data-k="' + esc(c.id) + '" class="' + (c.id === S.sid ? 'on' : '') + '">' + esc(c.fullName.split(' ')[0]) + '</button>'; }).join('') + '</div>' : '') + '<div id="hfxHost"></div>';
        view.querySelectorAll('[data-k]').forEach(function (b) { b.addEventListener('click', function () { S.sid = b.getAttribute('data-k'); load(view); }); });
        mount(view.querySelector('#hfxHost'), { kid: kid });
      });
    }).catch(function (err) { view.innerHTML = H.emptyState('heart', 'خطا در ارتباط با سرور', err.message || ''); });
  }

  var prev = H.ROUTES.homefeedback;
  H.ROUTES.homefeedback = function (view) { if (H.STATE.session.role === 'Parent') return load(view); return prev(view); };
})();
