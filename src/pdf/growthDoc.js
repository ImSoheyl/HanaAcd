/**
 * قالبِ «کارنامه‌ی رشد فردی» — پورتِ عینیِ GrowthReportPdfServer.gs + getGrowthReportPdfCss_ از GrowthReport.gs
 */
/* eslint-disable */
const { escapeHtml, toPersianDigits, getFontFaceCss } = require('./helpers');
const { toJalaali } = require('../utils/jalali');

function formatJalaliShort(date) {
  if (!date) return '';
  const d = (date instanceof Date) ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  const j = toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return toPersianDigits(j.jy + '/' + ('0' + j.jm).slice(-2) + '/' + ('0' + j.jd).slice(-2));
}

/**
 * ساختِ HTML کاملِ «کارنامه‌ی رشد فردی» — دقیقاً هم‌ارزِ buildGrowthReportNarrativeHtml_
 * در JavaScript.html (همان کلاس‌های CSS، همان ساختار)، اما کاملاً سمت سرور،
 * برای استفاده در generateGrowthReportPdfDirect. ورودی همان شکلِ خروجیِ
 * loadGrowthReportForPrint_ است: { report, analytics, studentImageUrl, profile }.
 */
function buildGrowthReportNarrativeHtmlSrv_(loaded) {
  var report = loaded.report, analytics = loaded.analytics, profile = loaded.profile || {};
  var now = new Date();
  var todayLabel = formatJalaliShort(now);
  var reportCode = growthReportCodeSrv_(report.studentId, now);

  var avatarHtml = loaded.studentImageUrl
    ? '<img src="' + loaded.studentImageUrl + '" class="gx-avatar">'
    : '<span class="gx-avatar gx-avatar-fb">' + escapeHtml((report.studentName || '؟').trim().charAt(0)) + '</span>';

  var age = profile.birthDate ? calcAgeLabelSrv_(profile.birthDate) : '';
  var facts = [];
  if (profile.className) facts.push('<span><i>کلاس</i><b>' + escapeHtml(profile.className) + '</b></span>');
  if (age) facts.push('<span><i>سن</i><b>' + escapeHtml(age) + '</b></span>');
  facts.push('<span><i>معلم</i><b>' + escapeHtml(report.teacherName || '—') + '</b></span>');
  facts.push('<span><i>بازه‌ی گزارش</i><b>' + escapeHtml(report.periodLabel) + '</b></span>');

  // رنگ‌ها: هر حوزه یک رنگِ پررنگ + یک زمینه‌ی روشن؛ نشانه‌ی سه‌سطحی (پر / نیمه / توخالی) در سیاه‌وسفید هم خوانا می‌ماند.
  var AREA_COLORS_SRV_ = {
    PracticalLife: { bar: '#B8643A', bg: '#FBEEE6' }, Sensorial: { bar: '#6F52A0', bg: '#F1ECF8' },
    Math: { bar: '#2F63B5', bg: '#E9F0FB' }, Language: { bar: '#BF4574', bg: '#FAE9F0' },
    Culture: { bar: '#16807A', bg: '#E4F4F2' }
  };
  var totalSkills = 0, totalMastered = 0, totalPracticing = 0;
  var areaCardsHtml = (analytics.areaStats || []).map(function (a) {
    var color = AREA_COLORS_SRV_[a.area] || { bar: '#2F7A55', bg: '#E8F3EC' };
    var practicing = a.practicing || 0;
    totalSkills += a.total; totalMastered += a.mastered; totalPracticing += practicing;
    var dots = '';
    for (var i = 0; i < a.total; i++) {
      dots += '<i class="gx-dot ' + (i < a.mastered ? 'm' : (i < a.mastered + practicing ? 'p' : 'n')) + '"></i>';
    }
    var state = a.mastered ? toPersianDigits(a.mastered) + ' مهارتِ تثبیت‌شده' : 'در آغازِ مسیر';
    var sub = practicing ? toPersianDigits(practicing) + ' مهارت در حالِ تمرین' : '&nbsp;';
    return '<div class="gx-area" style="--ac:' + color.bar + ';--bg:' + color.bg + '">' +
      '<div class="gx-area-h"><span class="gx-area-mark"></span><b>' + escapeHtml(a.areaLabel) + '</b></div>' +
      '<div class="gx-area-state">' + state + '</div>' +
      '<div class="gx-dots">' + dots + '</div>' +
      '<div class="gx-area-sub">' + sub + '</div>' +
    '</div>';
  }).join('');

  var photosHtml = (report.photoUrls || []).slice(0, 6).map(function (url) {
    return '<img src="' + url + '" class="gx-photo">';
  }).join('');

  var att = analytics.attendance || { present: 0, total: 0 };
  var attText = att.total ? toPersianDigits(att.present) + ' از ' + toPersianDigits(att.total) + ' روز' : '—';

  return '' +
    '<div class="gx">' +

      '<div class="gx-head">' +
        '<div class="gx-brand">' +
          '<span class="gx-mark"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#2F7A55" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-8"/><path d="M12 13c0-4 2.5-6.5 7-7 .3 4.5-2.5 7-7 7Z"/><path d="M12 15c0-3-2-5-6-5.3-.2 3.600 2 5.300 6 5.300Z"/></svg></span>' +
          '<span class="gx-brand-t"><b class="font-hasti">پیش‌دبستانی حانا</b><i>رویکرد آموزشی مونته‌سوری</i></span>' +
        '</div>' +
        '<div class="gx-doc"><b>کارنامه‌ی رشد فردی</b><i>کد ' + reportCode + ' · صدور ' + todayLabel + '</i></div>' +
      '</div>' +

      '<div class="gx-who">' + avatarHtml +
        '<div class="gx-who-i"><h1>' + escapeHtml(report.studentName) + '</h1><div class="gx-facts">' + facts.join('') + '</div></div>' +
      '</div>' +

      '<div class="gx-sum">' +
        '<div class="gx-sum-c"><b>' + toPersianDigits(totalMastered) + '<small> از ' + toPersianDigits(totalSkills) + '</small></b><span>مهارتِ تثبیت‌شده</span></div>' +
        '<div class="gx-sum-c"><b>' + toPersianDigits(totalPracticing) + '</b><span>مهارت در حالِ تمرین</span></div>' +
        '<div class="gx-sum-c"><b>' + toPersianDigits(analytics.totalWorkMinutes) + '<small> دقیقه</small></b><span>چرخه‌ی کار</span></div>' +
        '<div class="gx-sum-c"><b>' + attText + '</b><span>حضور در کلاس</span></div>' +
      '</div>' +

      '<h2 class="gx-h2"><span></span>مسیرِ رشد در پنج حوزه‌ی مونته‌سوری</h2>' +
      '<div class="gx-legend"><span><i class="gx-dot m"></i> تثبیت‌شده</span><span><i class="gx-dot p"></i> در حالِ تمرین</span><span><i class="gx-dot n"></i> هنوز شروع نشده</span></div>' +
      '<div class="gx-areas">' + areaCardsHtml + '</div>' +

      '<h2 class="gx-h2"><span></span>یادداشتِ معلم</h2>' +
      '<div class="gx-note"><div class="gr-text gx-text">' + report.reportText + '</div></div>' +

      (photosHtml ? '<h2 class="gx-h2"><span></span>لحظه‌هایِ این دوره</h2><div class="gx-gallery">' + photosHtml + '</div>' : '') +

      '<div class="gx-philo">این گزارش بر پایه‌ی رویکردِ مونته‌سوری تهیه شده است؛ هدف، مقایسه یا رتبه‌بندیِ کودکان نیست، بلکه ثبتِ مسیرِ رشدِ فردیِ همین کودک در طولِ زمان است.</div>' +

      '<div class="gx-sign">' +
        '<div><span>معلم / تهیه‌کننده</span><b>' + escapeHtml(report.teacherName || '—') + '</b></div>' +
        '<div><span>تاییدیه‌ی مدیریت</span><b>' + escapeHtml(report.reviewedBy || '—') + '</b></div>' +
      '</div>' +

      '<div class="print-footer gx-foot">پیش‌دبستانی حانا &nbsp;•&nbsp; صادرشده در ' + todayLabel + ' &nbsp;•&nbsp; کد ' + reportCode + '</div>' +
    '</div>';
}

/** سنِ کودک به فارسی از روی تاریخ تولد؛ خروجی مثل «۳ سال و ۴ ماه» (نسخه‌ی سرور) */
function calcAgeLabelSrv_(birthDate) {
  if (!birthDate) return '';
  var b = (birthDate instanceof Date) ? birthDate : new Date(birthDate);
  if (isNaN(b.getTime())) return '';
  var now = new Date();
  var months = (now.getFullYear() - b.getFullYear()) * 12 + (now.getMonth() - b.getMonth());
  if (now.getDate() < b.getDate()) months--;
  if (months < 0) return '';
  var years = Math.floor(months / 12);
  var remMonths = months % 12;
  var parts = [];
  if (years > 0) parts.push(toPersianDigits(years) + ' سال');
  if (remMonths > 0 || years === 0) parts.push(toPersianDigits(remMonths) + ' ماه');
  return parts.join(' و ');
}

/** شناسه‌ی کوتاه و خوانا برای گزارش (نسخه‌ی سرور، عیناً هم‌ارز نسخه‌ی کلاینت) */
function growthReportCodeSrv_(studentId, d) {
  var tail = String(studentId || '').replace(/[^A-Za-z0-9]/g, '').slice(-4).toUpperCase();
  var y = d.getFullYear(), m = ('0' + (d.getMonth() + 1)).slice(-2), day = ('0' + d.getDate()).slice(-2);
  return 'GR-' + (tail || '0000') + '-' + y + m + day;
}

/** CSS مستقلِ لازم برای رندر گزارش رشد در سندِ PDF (نسخه‌ی بدون‌وابستگی از استایل چاپِ اپ). */
function getGrowthReportPdfCss_() {
  return '' +
    'body { margin:0; padding:18px 26px; direction:rtl; font-family:"VazirReport",Tahoma,sans-serif; color:#2B2A33; }' +
    '.print-footer { margin-top:24px; font-size:10.5px; color:#A3A1AC; text-align:center; }' +
    '.gr-report { direction:rtl; font-family:"VazirReport",Tahoma,sans-serif; }' +
    '.gr-brand-bar { background:linear-gradient(135deg,#232337 0%,#2C2E52 45%,#38449E 100%); color:#FFFFFF; border-radius:14px 14px 0 0; padding:16px 22px; display:flex; align-items:center; justify-content:space-between; gap:14px; -webkit-print-color-adjust:exact; print-color-adjust:exact; }' +
    '.gr-brand-left { display:flex; align-items:center; gap:12px; }' +
    '.gr-brand-mark { width:38px; height:38px; border-radius:50%; flex-shrink:0; background:rgba(255,255,255,0.14); border:1px solid rgba(255,255,255,0.28); display:flex; align-items:center; justify-content:center; }' +
    '.gr-brand-text { display:flex; flex-direction:column; }' +
    '.gr-brand-name { font-family:"Hasti","VazirReport",Tahoma,sans-serif; color:#EAD09B; font-size:25px; line-height:1.1; }' +
    '.gr-brand-tagline { font-size:10px; color:rgba(255,255,255,0.72); font-weight:600; margin-top:3px; }' +
    '.gr-brand-right { text-align:left; display:flex; flex-direction:column; gap:4px; }' +
    '.gr-doc-title { font-size:13.5px; font-weight:800; }' +
    '.gr-doc-code { font-size:9.5px; color:rgba(255,255,255,0.68); font-weight:500; }' +
    '.gr-student-card { background:#FBFAF8; border:1px solid #E7E5DE; border-top:none; border-radius:0 0 14px 14px; padding:14px 22px; margin-bottom:16px; display:flex; align-items:center; gap:14px; }' +
    '.gr-avatar { width:54px; height:54px; border-radius:50%; object-fit:cover; border:2px solid #38449E; flex-shrink:0; }' +
    '.gr-avatar-fallback { display:flex; align-items:center; justify-content:center; background:#EEF0FB; color:#38449E; font-weight:800; font-size:19px; }' +
    '.gr-student-info { flex:1; min-width:0; }' +
    '.gr-student-info h1 { font-size:17px; margin:0 0 6px; color:#232337; }' +
    '.gr-student-chips { display:flex; flex-wrap:wrap; gap:6px; }' +
    '.gr-chip { font-size:10px; font-weight:700; color:#6B6975; background:#FFFFFF; border:1px solid #E7E5DE; border-radius:999px; padding:3px 10px; }' +
    '.gr-student-period { text-align:left; font-size:10px; color:#6B6975; flex-shrink:0; }' +
    '.gr-student-period span { display:block; margin-bottom:3px; }' +
    '.gr-student-period b { font-size:11px; color:#232337; }' +
    '.gr-stat-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin-bottom:16px; }' +
    '.gr-stat-card { border:1px solid #E7E5DE; border-radius:12px; padding:10px 8px; text-align:center; display:flex; flex-direction:column; align-items:center; gap:2px; -webkit-print-color-adjust:exact; print-color-adjust:exact; }' +
    '.gr-stat-icon { font-size:15px; margin-bottom:2px; }' +
    '.gr-stat-card b { font-size:19px; font-weight:800; }' +
    '.gr-stat-card span { font-size:9.5px; color:#6B6975; font-weight:600; }' +
    '.gr-stat-mastered { background:#E7F5EC; } .gr-stat-mastered b { color:#1F7A4D; }' +
    '.gr-stat-practicing { background:#FBF0DE; } .gr-stat-practicing b { color:#A6621F; }' +
    '.gr-stat-time { background:#EEF0FB; } .gr-stat-time b { color:#38449E; }' +
    '.gr-section-title { font-size:13.5px; font-weight:800; color:#232337; margin:16px 0 10px; border-right:3px solid #38449E; padding-right:9px; }' +
    '.gr-areas-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:12px; margin-bottom:6px; }' +
    '.gr-area-card { border:1px solid #E7E5DE; border-top:3px solid #4A5DC7; border-radius:10px; padding:10px 12px 6px; background:#FFFFFF; -webkit-print-color-adjust:exact; print-color-adjust:exact; }' +
    '.gr-area-card-head { display:flex; align-items:center; gap:8px; margin-bottom:2px; }' +
    '.gr-area-icon { width:26px; height:26px; border-radius:50%; flex-shrink:0; font-size:13px; display:flex; align-items:center; justify-content:center; -webkit-print-color-adjust:exact; print-color-adjust:exact; }' +
    '.gr-area-card-title { flex:1; min-width:0; }' +
    '.gr-area-card-title h3 { font-size:12px; font-weight:800; margin:0; color:#2B2A33; }' +
    '.gr-area-sub { font-size:9px; color:#A3A1AC; }' +
    '.gr-area-pct { font-size:14px; font-weight:800; }' +
    '.gr-progress-track { height:10px; border-radius:999px; background:#EFEEE8; overflow:hidden; -webkit-print-color-adjust:exact; print-color-adjust:exact; }' +
    '.gr-progress-track-sm { height:6px; margin:6px 0 8px; }' +
    '.gr-progress-fill { height:100%; border-radius:999px; -webkit-print-color-adjust:exact; print-color-adjust:exact; }' +
    '.gr-note-card { border:1px solid #E4E3F0; border-radius:10px; padding:9px 13px; background:#FCFBFF; }' +
    '.gr-note-card-lg { padding:16px 20px; }' +
    '.gr-note-quote { font-size:16px; font-weight:800; color:#C9C6DA; line-height:1; }' +
    '.gr-text { font-size:12.5px; line-height:2; position:relative; z-index:1; }' +
    '.gr-text p { margin:0 0 8px; }' +
    '.gr-text .rt-box { display:block; background:#EEF0FB; border-right:4px solid #4A5DC7; border-radius:8px; padding:10px 14px; margin:8px 0; -webkit-print-color-adjust:exact; print-color-adjust:exact; }' +
    '.gr-gallery { display:flex; flex-wrap:wrap; gap:10px; margin-top:4px; }' +
    '.gr-photo { width:150px; height:150px; object-fit:cover; border-radius:12px; border:1px solid #E7E5DE; }' +
    '.gr-philosophy-box { display:flex; align-items:center; gap:10px; margin-top:18px; padding:10px 16px; background:#F1EFE9; border-radius:10px; }' +
    '.gr-philosophy-icon { font-size:18px; flex-shrink:0; }' +
    '.gr-philosophy-box p { margin:0; font-size:10.5px; color:#6B6975; line-height:1.8; }' +
    '.gr-signoff { display:flex; gap:12px; margin-top:18px; }' +
    '.gr-signoff-box { flex:1; border:1px dashed #D9D6CC; border-radius:10px; padding:12px 14px 22px; display:flex; flex-direction:column; gap:4px; font-size:10px; color:#6B6975; }' +
    '.gr-signoff-box b { font-size:11.5px; color:#232337; }' +
    '.gr-footer { margin-top:14px; }' +
    getGrowthReportPdfCssV2_() +
    '@page { size:A4; margin:12mm 14mm; }';
}

/** استایلِ «رشد نرم» برای کارنامه — فقط کلاس‌های gx-* ؛ چاپ‌پذیر در رنگ و سیاه‌وسفید، A4. */
function getGrowthReportPdfCssV2_() {
  return '' +
    '.gx { direction:rtl; font-family:"VazirReport",Tahoma,sans-serif; color:#26302B; font-size:12px; -webkit-print-color-adjust:exact; print-color-adjust:exact; }' +
    '.gx h1,.gx h2,.gx p { margin:0; }' +
    '.gx-head { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 14px; background:#EEF5F0; border:1px solid #D5E4DA; border-bottom:2px solid #D9694F; border-radius:12px 12px 0 0; }' +
    '.gx-brand { display:flex; align-items:center; gap:10px; }' +
    '.gx-mark { width:34px; height:34px; border-radius:50%; background:#FFFFFF; border:1px solid #BFD6C7; display:flex; align-items:center; justify-content:center; }' +
    '.gx-brand-t { display:flex; flex-direction:column; line-height:1.3; }' +
    '.gx-brand-t b { font-family:"Hasti","VazirReport",Tahoma,sans-serif; font-size:20px; color:#1F5A3F; font-weight:400; }' +
    '.gx-brand-t i { font-style:normal; font-size:9px; color:#5C6B62; font-weight:600; }' +
    '.gx-doc { text-align:left; display:flex; flex-direction:column; gap:2px; }' +
    '.gx-doc b { font-size:13px; color:#1F5A3F; font-weight:800; }' +
    '.gx-doc i { font-style:normal; font-size:9px; color:#6B776F; }' +
    '.gx-who { display:flex; align-items:center; gap:14px; padding:12px 14px; border:1px solid #E2E7E3; border-top:none; border-radius:0 0 12px 12px; margin-bottom:12px; background:#FFFFFF; }' +
    '.gx-avatar { width:58px; height:58px; border-radius:50%; object-fit:cover; border:2px solid #2F7A55; flex:none; }' +
    '.gx-avatar-fb { display:flex; align-items:center; justify-content:center; background:#E8F3EC; color:#1F5A3F; font-weight:800; font-size:21px; }' +
    '.gx-who-i { flex:1; min-width:0; }' +
    '.gx-who-i h1 { font-size:18px; font-weight:800; color:#1B2520; margin-bottom:6px; }' +
    '.gx-facts { display:flex; flex-wrap:wrap; gap:4px 16px; }' +
    '.gx-facts span { font-size:10.5px; color:#5C6B62; } .gx-facts i { font-style:normal; margin-left:5px; } .gx-facts b { color:#1B2520; font-weight:700; }' +
    '.gx-sum { display:grid; grid-template-columns:repeat(4,1fr); border:1px solid #E2E7E3; border-radius:12px; margin-bottom:6px; background:#FAFBFA; }' +
    '.gx-sum-c { padding:9px 10px; text-align:center; border-left:1px solid #E2E7E3; }' +
    '.gx-sum-c:last-child { border-left:none; }' +
    '.gx-sum-c b { display:block; font-size:16px; font-weight:800; color:#1F5A3F; line-height:1.4; }' +
    '.gx-sum-c b small { font-size:9.5px; font-weight:600; color:#6B776F; }' +
    '.gx-sum-c span { font-size:9.5px; color:#5C6B62; font-weight:600; }' +
    '.gx-h2 { display:flex; align-items:center; gap:8px; font-size:13px; font-weight:800; color:#1B2520; margin:14px 0 8px; page-break-after:avoid; }' +
    '.gx-h2 span { width:4px; height:15px; border-radius:2px; background:#D9694F; }' +
    '.gx-legend { display:flex; gap:14px; font-size:9.5px; color:#5C6B62; margin:-2px 2px 8px; }' +
    '.gx-legend span { display:inline-flex; align-items:center; gap:5px; }' +
    '.gx-areas { display:grid; grid-template-columns:repeat(2,1fr); gap:9px; }' +
    '.gx-area { border:1px solid #E2E7E3; border-top:3px solid var(--ac); border-radius:10px; padding:9px 11px 8px; background:#FFFFFF; page-break-inside:avoid; break-inside:avoid; }' +
    '.gx-area:last-child:nth-child(odd) { grid-column:1 / -1; }' +
    '.gx-area-h { display:flex; align-items:center; gap:7px; }' +
    '.gx-area-mark { width:10px; height:10px; border-radius:50%; background:var(--ac); flex:none; }' +
    '.gx-area-h b { font-size:12px; font-weight:800; color:#1B2520; }' +
    '.gx-area-state { font-size:10.5px; font-weight:700; color:var(--ac); margin:5px 0 6px; }' +
    '.gx-dots { display:flex; flex-wrap:wrap; gap:4px; }' +
    '.gx-dot { display:inline-block; width:9px; height:9px; border-radius:50%; box-sizing:border-box; border:1.5px solid #8A958E; background:#FFFFFF; }' +
    '.gx-area .gx-dot { border-color:var(--ac); }' +
    '.gx-dot.m { background:#2F7A55; border-color:#2F7A55; } .gx-area .gx-dot.m { background:var(--ac); }' +
    '.gx-dot.p { background:#DDE9E1; border-color:#2F7A55; } .gx-area .gx-dot.p { background:var(--bg); }' +
    '.gx-dot.n { background:#FFFFFF; border-color:#B7C0BA; } .gx-area .gx-dot.n { border-color:#C5CBC7; }' +
    '.gx-area-sub { font-size:9px; color:#7A857E; margin-top:5px; min-height:12px; }' +
    '.gx-note { border:1px solid #E2E7E3; border-right:4px solid #2F7A55; border-radius:10px; padding:12px 16px; background:#FBFCFB; }' +
    '.gx-text { font-size:12px; line-height:2.05; }' +
    '.gx-text p { margin:0 0 7px; }' +
    '.gx-text .rt-box { display:block; background:#E8F3EC; border-right:3px solid #2F7A55; border-radius:7px; padding:8px 12px; margin:7px 0; }' +
    '.gx-gallery { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }' +
    '.gx-photo { width:100%; height:120px; object-fit:cover; border-radius:10px; border:1px solid #E2E7E3; }' +
    '.gx-philo { margin-top:14px; padding:8px 12px; border-radius:9px; background:#F3F5F3; font-size:9.5px; color:#5C6B62; line-height:1.9; }' +
    '.gx-sign { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:12px; page-break-inside:avoid; }' +
    '.gx-sign div { border:1px dashed #C9D1CC; border-radius:9px; padding:8px 12px 20px; display:flex; flex-direction:column; gap:3px; }' +
    '.gx-sign span { font-size:9.5px; color:#6B776F; } .gx-sign b { font-size:11px; color:#1B2520; }' +
    '.gx-foot { margin-top:12px; font-size:9px; color:#8A958E; text-align:center; border-top:1px solid #E2E7E3; padding-top:7px; }';
}


module.exports = { buildGrowthReportNarrativeHtmlSrv_, getGrowthReportPdfCss_, getGrowthReportPdfCssV2_, calcAgeLabelSrv_, growthReportCodeSrv_ };
