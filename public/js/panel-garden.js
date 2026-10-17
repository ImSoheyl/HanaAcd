/* ==========================================================================
 *  panel-garden.js — «باغ حانا»: رشدِ کودک به‌شکلِ باغِ زنده
 *   هر حوزه‌ی مهارت (زندگی عملی، حسی، ریاضی، زبان، فرهنگ) یک گیاه است که با پیشرفتِ کودک از بذر تا گلِ کامل رشد می‌کند.
 *   سطحِ باغ، نشان‌ها و «تا مرحله‌ی بعد چند مهارت مانده» از همان چک‌لیستِ مهارت‌ها محاسبه می‌شود (هیچ داده‌ی جدیدی لازم نیست).
 *   API: HanaGarden.html(checklist) · HanaGarden.mount(el, checklist) · HanaGarden.setStatus(el, skillKey, status)
 * ========================================================================== */
(function () {
  'use strict';
  var FA = '۰۱۲۳۴۵۶۷۸۹';
  function fa(n) { return String(n).replace(/\d/g, function (d) { return FA[d]; }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var COL = { PracticalLife: '#E9A23B', Sensorial: '#E4647A', Math: '#4C8BF5', Language: '#9B7BE0', Culture: '#2FB58A' };
  var LEVELS = [[0, 'بذرِ امید', '🌰'], [1, 'جوانه', '🌱'], [20, 'نهالِ شاداب', '🌿'], [45, 'باغبانِ کوچک', '🌻'], [75, 'استادِ باغ', '🌳']];

  function stats(checklist) {
    var areas = [], M = 0, P = 0, N = 0;
    (checklist || []).forEach(function (g) {
      var m = 0, p = 0, t = g.skills.length, keys = {};
      g.skills.forEach(function (s) { keys[s.key] = s.status; if (s.status === 'Mastered') m++; else if (s.status === 'Practicing') p++; });
      areas.push({ area: g.area, label: g.areaLabel, total: t, mastered: m, practicing: p, keys: keys }); M += m; P += p; N += t;
    });
    return { areas: areas, M: M, P: P, N: N, pct: N ? Math.round(M / N * 100) : 0 };
  }
  function stageOf(a) {
    if (!a.total) return 0; var r = a.mastered / a.total;
    if (r >= 1) return 5; if (r >= 0.75) return 4; if (r >= 0.5) return 3; if (r >= 0.25 || a.mastered > 0) return 2; return a.practicing > 0 ? 1 : 0;
  }
  function level(S) { var L = LEVELS[0], next = null; for (var i = 0; i < LEVELS.length; i++) { var need = i === 0 ? 0 : (i === 1 ? 1 : LEVELS[i][0]); var ok = i === 1 ? S.M >= 1 : S.pct >= LEVELS[i][0]; if (i === 0 || ok) L = LEVELS[i]; } var idx = LEVELS.indexOf(L); next = LEVELS[idx + 1] || null; return { cur: L, next: next, idx: idx }; }
  function toNext(S, lv) { if (!lv.next) return 0; var target = lv.idx + 1 === 1 ? 1 : Math.ceil(S.N * LEVELS[lv.idx + 1][0] / 100); return Math.max(1, target - S.M); }

  function badges(S) {
    var by = {}; S.areas.forEach(function (a) { by[a.area] = a; });
    var cov = function (k, th) { return by[k] && by[k].total && by[k].mastered / by[k].total >= th; };
    var allAreas = S.areas.length && S.areas.every(function (a) { return a.mastered >= 1; });
    var art = by.Culture && by.Culture.keys.cu_art === 'Mastered';
    return [
      ['🌱', 'اولین جوانه', 'اولین مهارت را کامل کرد', S.M >= 1], ['🔍', 'کاوشگر', '۳ مهارت در حال تمرین یا کامل', S.M + S.P >= 3],
      ['🔢', 'ریاضی‌دانِ کوچک', 'دو‌سومِ مهارت‌های ریاضی', cov('Math', 0.66)], ['📖', 'زبان‌آور', 'دو‌سومِ مهارت‌های زبان', cov('Language', 0.66)],
      ['🎨', 'هنرمند', 'بیانِ هنری را کامل کرد', !!art], ['🧺', 'دستانِ ماهر', 'نیمی از مهارت‌های زندگی عملی', cov('PracticalLife', 0.5)],
      ['🌈', 'همه‌فن‌حریف', 'در هر ۵ حوزه حداقل یک مهارت', !!allAreas], ['🏆', 'باغبانِ ماهر', '۷۵٪ کلِ مهارت‌ها', S.pct >= 75]
    ];
  }

  function plantSvg(cx, stage, col, idx) {
    var base = 150, hs = [0, 22, 42, 60, 76, 88], h = hs[stage], t = '';
    t += '<g transform="translate(' + cx + ' ' + base + ')"><ellipse cx="0" cy="5" rx="23" ry="7" fill="#7d5b3b"/><ellipse cx="0" cy="2" rx="19" ry="5.5" fill="#97714b"/>';
    if (stage === 0) { t += '<circle cx="-4" cy="1" r="2.2" fill="#5d4129"/><circle cx="5" cy="2" r="1.8" fill="#5d4129"/></g>'; return t; }
    t += '<g class="hg-sway" style="animation-delay:' + (idx * 0.4) + 's"><path d="M0 0 C-4 ' + (-h * 0.35) + ' 4 ' + (-h * 0.7) + ' 0 ' + (-h) + '" stroke="#3f9a5e" stroke-width="' + (2.6 + stage * 0.45) + '" fill="none" stroke-linecap="round"/>';
    var nl = Math.min(stage + 1, 5);
    for (var i = 1; i <= nl; i++) { var y = -h * (i / (nl + 0.6)), side = i % 2 ? 1 : -1, sz = 6 + stage * 1.3; t += '<ellipse cx="' + (side * (sz + 2)) + '" cy="' + y.toFixed(1) + '" rx="' + sz + '" ry="' + (sz * 0.5).toFixed(1) + '" fill="#4fb374" transform="rotate(' + (side * -28) + ' ' + (side * 2) + ' ' + y.toFixed(1) + ')"/>'; }
    var top = -h;
    if (stage === 1) t += '<ellipse cx="-5" cy="' + (top + 2) + '" rx="6" ry="3.2" fill="#5cc383" transform="rotate(-30 -3 ' + top + ')"/><ellipse cx="5" cy="' + (top + 2) + '" rx="6" ry="3.2" fill="#5cc383" transform="rotate(30 3 ' + top + ')"/>';
    else if (stage === 2) t += '<circle cx="0" cy="' + (top - 4) + '" r="5" fill="' + col + '" opacity=".55"/>';
    else if (stage === 3) t += '<circle cx="0" cy="' + (top - 5) + '" r="7.5" fill="' + col + '" opacity=".8"/><path d="M-6 ' + (top - 1) + ' q6 8 12 0" fill="#4fb374"/>';
    else {
      var R = stage === 5 ? 10 : 8, pr = stage === 5 ? 6.6 : 5.6;
      for (var k = 0; k < 7; k++) { var a = (k / 7) * Math.PI * 2; t += '<circle cx="' + (Math.cos(a) * R).toFixed(1) + '" cy="' + (top - 8 + Math.sin(a) * R).toFixed(1) + '" r="' + pr + '" fill="' + col + '"/>'; }
      t += '<circle cx="0" cy="' + (top - 8) + '" r="' + (stage === 5 ? 6 : 5) + '" fill="#FFD95A"/>';
      if (stage === 5) t += '<g class="hg-twinkle"><path d="M-22 ' + (top - 22) + ' l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" fill="#FFD95A"/><path d="M20 ' + (top - 14) + ' l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" fill="#fff"/></g>';
    }
    return t + '</g></g>';
  }

  function html(checklist, only, o) {
    var S = stats(checklist); if (!S.N) return '';
    var lv = level(S), nxt = toNext(S, lv), n = S.areas.length, W = 360, step = W / n;
    var sun = Math.min(1, S.pct / 100);
    var svg = '<svg viewBox="0 0 360 190" class="hg-svg" role="img" aria-label="باغِ رشدِ کودک — سطح ' + esc(lv.cur[1]) + '"><defs><linearGradient id="hgSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFEBFF"/><stop offset="1" stop-color="#F4FBEA"/></linearGradient><linearGradient id="hgHill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ED78B"/><stop offset="1" stop-color="#6CBB75"/></linearGradient></defs>' +
      '<rect width="360" height="190" fill="url(#hgSky)"/>' +
      '<g class="hg-sun" opacity="' + (0.55 + sun * 0.45).toFixed(2) + '"><circle cx="44" cy="38" r="' + (13 + sun * 4).toFixed(1) + '" fill="#FFD95A"/><circle cx="44" cy="38" r="' + (22 + sun * 6).toFixed(1) + '" fill="#FFD95A" opacity=".25"/></g>' +
      '<g class="hg-cloud"><ellipse cx="250" cy="34" rx="22" ry="8" fill="#fff" opacity=".9"/><ellipse cx="236" cy="38" rx="14" ry="6" fill="#fff" opacity=".9"/><ellipse cx="266" cy="38" rx="14" ry="6" fill="#fff" opacity=".9"/></g>' +
      '<path d="M0 128 Q 70 100 140 124 T 280 118 T 360 122 V190 H0Z" fill="url(#hgHill)"/><rect y="150" width="360" height="40" fill="#8d6a46" opacity=".16"/>' +
      S.areas.map(function (a, i) { return plantSvg(W - (step * i + step / 2), stageOf(a), COL[a.area] || '#E9A23B', i); }).join('')   /* راست‌به‌چپ: هم‌ترتیب با برچسب‌ها */ +
      (S.pct >= 40 ? '<g class="hg-fly"><path d="M0 0 q-6-7-9-1 q2 6 9 1 q7 5 9-1 q-3-6-9 1z" fill="#FF8FA3"/></g>' : '') + '</svg>';
    if (only === 'svg') return svg;
    var labels = '<div class="hg-labs" style="--n:' + n + '">' + S.areas.map(function (a) {
      var p = a.total ? Math.round(a.mastered / a.total * 100) : 0;
      return '<div class="hg-lab" style="--c:' + (COL[a.area] || '#E9A23B') + '"><b>' + esc(a.label) + '</b><small>' + fa(a.mastered) + '/' + fa(a.total) + '</small><i><u style="width:' + p + '%"></u></i></div>';
    }).join('') + '</div>';
    var bs = badges(S), earned = bs.filter(function (b) { return b[3]; }).length;
    var badgeHtml = '<div class="hg-badges"><div class="hg-bh"><b>نشان‌ها</b><span>' + fa(earned) + ' از ' + fa(bs.length) + '</span></div><div class="hg-bl">' + bs.map(function (b) { return '<span class="hg-bd' + (b[3] ? ' on' : '') + '" title="' + esc(b[1] + ' — ' + b[2]) + '"><em>' + b[0] + '</em><small>' + esc(b[1]) + '</small></span>'; }).join('') + '</div></div>';
    return '<section class="hg" aria-label="باغ حانا">' +
      '<header class="hg-head"><div class="hg-lv"><span class="hg-lvi">' + lv.cur[2] + '</span><div><small>باغِ حانا · سطحِ ' + fa(lv.idx + 1) + '</small><h3>' + esc(lv.cur[1]) + '</h3></div></div>' +
      '<div class="hg-nx">' + (lv.next ? '<b>' + fa(nxt) + ' مهارتِ دیگر</b><span>تا «' + esc(lv.next[1]) + '» ' + lv.next[2] + '</span>' : '<b>باغ کامل شد! 🎉</b><span>همه‌ی حوزه‌ها شکوفا شده‌اند</span>') + '</div></header>' +
      '<div class="hg-scene">' + svg + '</div>' + labels + badgeHtml +
      (o && o.studentId ? '<footer class="hg-cta"><div><b>📖 کتابِ خاطراتِ رشد</b><span>یک PDFِ زیبا از سفرِ ' + esc(o.name || 'کودک') + ' — آماده‌ی چاپ و هدیه</span></div><button type="button" class="btn btn-primary" data-mb="' + esc(o.studentId) + '">دریافتِ کتاب</button></footer>' : '') + '</section>';
  }

  function mount(el, checklist, o) {
    el.__hgData = checklist; el.__hgOpts = o || null;
    var w = el.querySelector('.hg-slot'); if (!w) { w = document.createElement('div'); w.className = 'hg-slot'; el.insertBefore(w, el.firstChild); }
    w.innerHTML = html(checklist, null, o);
    if (!w.__mb) { w.__mb = true; w.addEventListener('click', function (e) { var b = e.target.closest('[data-mb]'); if (b) buildBook(b); }); }
  }
  /** ساختِ کتابِ خاطرات (PDF) و باز کردنِ آن */
  function buildBook(btn) {
    var H = window.HanaPanel; if (!H) return; var old = btn.textContent; btn.disabled = true; btn.textContent = 'در حال ساختِ کتاب… (چند ثانیه)';
    H.api('memoryBook', 'buildMemoryBook', { studentId: btn.getAttribute('data-mb') }).then(function (r) {
      btn.disabled = false; btn.textContent = old;
      if (!r.success) return H.toast(r.message || 'ساختِ کتاب انجام نشد.', 'error');
      H.toast('کتابِ خاطرات آماده شد 📖', 'success'); (H.openGeneratedDocument || window.HanaPDF.deliver)(r.document);
    }).catch(function (e) { btn.disabled = false; btn.textContent = old; H.toast(e.message || 'خطا', 'error'); });
  }
  function setStatus(el, key, status) {
    var host = el; while (host && !host.__hgData) host = host.parentElement; if (!host) return;
    host.__hgData.forEach(function (g) { g.skills.forEach(function (s) { if (s.key === key) s.status = status; }); });
    var w = host.querySelector('.hg-slot'); if (w) w.innerHTML = html(host.__hgData, null, host.__hgOpts);
  }
  window.HanaGarden = { html: html, svg: function (c) { return html(c, 'svg'); }, mount: mount, setStatus: setStatus, stats: stats, badges: function (c) { return badges(stats(c)); }, level: function (c) { var S = stats(c), lv = level(S); return { name: lv.cur[1], emoji: lv.cur[2], idx: lv.idx, pct: S.pct, M: S.M, N: S.N }; } };
})();
