/**
 * قالبِ PDFِ «لیست دانش‌آموزان» — هم برای یک کلاس، هم لیستِ کلیِ همه‌ی کلاس‌ها.
 * ستون‌ها: دانش‌آموز — ولی — موبایل — نشانی
 *
 * طراحی:
 *  • نوارِ برندِ مشترکِ اسناد (سرمه‌ای/بنفش + طلایی) تا با بقیه‌ی PDFها یکدست باشد.
 *  • رنگ اطلاعات می‌رساند: هر کلاس یک رنگِ ثابت دارد (نوارِ کلاس، دایره‌ی حرفِ اولِ نام، راهنما)،
 *    پس در لیستِ کلی چشم به‌سرعت مرزِ کلاس‌ها را می‌گیرد.
 *  • نوارِ نامِ کلاس داخلِ thead است؛ یعنی اگر جدولِ یک کلاس به صفحه‌ی بعد برود، نامِ کلاس
 *    و عنوانِ ستون‌ها بالای همان صفحه دوباره تکرار می‌شود.
 *  • ردیف‌ها بین دو صفحه شکسته نمی‌شوند؛ شماره‌ی صفحه با @page margin-box (Chromium/WeasyPrint).
 */
/* eslint-disable */
const {
  escapeHtml, toPersianDigits, wrapDocument, dateLabel, formatJalaliLongDate,
  getBrandBarCss_, buildBrandBarHtml_, buildDocFooterHtml_, docNumber
} = require('./helpers');

/** رنگِ هر کلاس: [پررنگ، پس‌زمینه‌ی ملایم، خطِ ملایم] — به‌ترتیبِ کلاس‌ها تکرار می‌شود */
const PALETTE = [
  ['#4A3A7A', '#F1EEFA', '#DDD6F1'], // بنفشِ برند
  ['#1F7A74', '#E8F5F3', '#C5E6E1'], // سبزآبی
  ['#B7791F', '#FBF3E2', '#F0DDB2'], // عسلی
  ['#B23A6B', '#FBECF2', '#F1CADB'], // رز
  ['#2F5FA8', '#EAF0FA', '#C9D9F1'], // آبی
  ['#5B7F2B', '#F0F6E6', '#D6E5BC']  // سبزِ برگی
];

function normalizeDigits(s) {
  return String(s == null ? '' : s)
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
}

/** «09123456789» یا «+98 912 …» → «۰۹۱۲ ۳۴۵ ۶۷۸۹» (اگر موبایلِ استاندارد نبود، فقط ارقامِ فارسی) */
function formatMobile(raw) {
  const d = normalizeDigits(raw).replace(/\D/g, '');
  if (!d) return '';
  let m = d;
  if (/^98\d{10}$/.test(d)) m = '0' + d.slice(2);
  else if (/^9\d{9}$/.test(d)) m = '0' + d;
  if (/^09\d{9}$/.test(m)) return toPersianDigits(`${m.slice(0, 4)} ${m.slice(4, 7)} ${m.slice(7)}`);
  return toPersianDigits(d);
}

function getRosterCss_() {
  return getBrandBarCss_() +
    '*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
    'body{margin:0;padding:0;direction:rtl;font-family:"Vazirmatn","VazirReport",Tahoma,sans-serif;color:#2B2A33;font-size:11px;line-height:1.6;}' +
    '@page{size:A4;margin:12mm 12mm 17mm;' +
      '@bottom-center{content:"صفحه " counter(page, persian) " از " counter(pages, persian);font-family:"Vazirmatn",Tahoma,sans-serif;font-size:9px;color:#8A88A0;}}' +

    /* خلاصه و راهنمای رنگِ کلاس‌ها */
    '.rs-legend{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px;}' +
    '.rs-chip{display:flex;align-items:center;gap:7px;border-radius:999px;padding:4px 12px 4px 10px;font-size:10.5px;font-weight:600;border:1px solid transparent;}' +
    '.rs-chip i{display:block;width:9px;height:9px;border-radius:50%;}' +
    '.rs-chip b{font-weight:800;}' +
    '.rs-total{margin-right:auto;background:linear-gradient(120deg,#211F36,#4A3A7A);color:#fff;border-radius:999px;padding:4px 14px;font-size:10.5px;font-weight:700;}' +
    '.rs-total b{color:#EAD09B;font-size:12px;}' +

    /* جدول */
    'table.rs{width:100%;border-collapse:separate;border-spacing:0;margin:0 0 16px;table-layout:fixed;}' +
    'table.rs thead{display:table-header-group;}' +
    'table.rs tr{break-inside:avoid;page-break-inside:avoid;}' +
    'table.rs th,table.rs td{text-align:right;vertical-align:middle;}' +

    '.rs-band th{padding:0;border:0;}' +
    '.rs-band-in{display:flex;align-items:center;gap:12px;padding:9px 14px;border-radius:12px 12px 0 0;border-right:6px solid;}' +
    '.rs-band-name{font-size:14px;font-weight:800;}' +
    '.rs-band-meta{font-size:10.5px;color:#6E6C7D;font-weight:500;}' +
    '.rs-band-count{margin-right:auto;font-size:10.5px;font-weight:700;border-radius:999px;padding:2px 11px;background:#fff;}' +

    '.rs-cols th{font-size:10px;font-weight:700;color:#6E6C7D;padding:7px 10px;background:#FBFAFF;border-top:1px solid #E9E7F3;border-bottom:1px solid #E4E3F0;}' +
    '.rs-cols th.n{text-align:center;}' +

    'table.rs tbody td{padding:8px 10px;border-bottom:1px solid #EFEDF7;font-size:11px;}' +
    'table.rs tbody tr:nth-child(even) td{background:#FBFAFE;}' +
    'table.rs tbody tr:last-child td{border-bottom:1px solid #E4E3F0;}' +
    'td.n{text-align:center;color:#A3A1AC;font-size:10px;font-weight:600;}' +
    'td.nm{font-weight:700;color:#232337;}' +
    '.rs-av{display:inline-block;width:22px;height:22px;line-height:22px;border-radius:50%;text-align:center;font-size:11px;font-weight:800;margin-left:8px;vertical-align:middle;}' +
    '.rs-nm-t{vertical-align:middle;}' +
    'td.pr{color:#3B3A4A;}' +
    'td.mb{white-space:nowrap;}' +
    'td.mb span{direction:ltr;unicode-bidi:isolate;display:inline-block;font-weight:600;letter-spacing:.2px;color:#2B2A33;}' +
    'td.ad{font-size:10.5px;color:#4B4A5A;line-height:1.75;}' +
    '.rs-empty,td.mb span.rs-empty{color:#C4C2CE;font-weight:400;}' +
    '.rs-note{font-size:9.5px;color:#8A88A0;margin:2px 2px 0;}';
}

function initialOf(name) {
  const t = String(name || '').trim();
  return t ? Array.from(t)[0] : '؟';
}

function sectionHtml_(sec, idx, showBand) {
  const [ink, tint, line] = PALETTE[idx % PALETTE.length];
  const rows = sec.rows.map((r, i) => (
    '<tr>' +
      `<td class="n">${toPersianDigits(i + 1)}</td>` +
      `<td class="nm"><span class="rs-av" style="background:${tint};color:${ink};box-shadow:inset 0 0 0 1px ${line};">${escapeHtml(initialOf(r.name))}</span><span class="rs-nm-t">${escapeHtml(r.name)}</span></td>` +
      `<td class="pr">${r.parent ? escapeHtml(toPersianDigits(r.parent)) : '<span class="rs-empty">—</span>'}</td>` +
      `<td class="mb">${r.mobile ? `<span>${escapeHtml(r.mobile)}</span>` : '<span class="rs-empty">—</span>'}</td>` +
      `<td class="ad">${r.address ? escapeHtml(toPersianDigits(r.address)) : '<span class="rs-empty">—</span>'}</td>` +
    '</tr>'
  )).join('');

  const band = showBand
    ? '<tr class="rs-band"><th colspan="5">' +
        `<div class="rs-band-in" style="background:${tint};border-right-color:${ink};">` +
          `<span class="rs-band-name" style="color:${ink};">${escapeHtml(sec.className)}</span>` +
          (sec.teacherName ? `<span class="rs-band-meta">معلم: ${escapeHtml(sec.teacherName)}</span>` : '') +
          `<span class="rs-band-count" style="color:${ink};box-shadow:inset 0 0 0 1px ${line};">${toPersianDigits(sec.rows.length)} دانش‌آموز</span>` +
        '</div></th></tr>'
    : '';

  return '<table class="rs">' +
    '<colgroup><col style="width:30px"><col style="width:27%"><col style="width:21%"><col style="width:17%"><col></colgroup>' +
    '<thead>' + band +
      '<tr class="rs-cols"><th class="n">#</th><th>دانش‌آموز</th><th>ولی</th><th>موبایل</th><th>نشانی</th></tr>' +
    '</thead><tbody>' + rows + '</tbody></table>';
}

/**
 * data = {
 *   mode: 'class' | 'all',
 *   statusLabel: 'فعال' | 'غیرفعال' | 'همه‌ی وضعیت‌ها',
 *   sections: [{ className, teacherName, capacity, rows: [{ name, parent, mobile, address }] }],
 *   generatedByName
 * }
 */
function buildRosterPdfHtml_(data) {
  const sections = data.sections || [];
  const total = sections.reduce((s, x) => s + x.rows.length, 0);
  const isAll = data.mode === 'all';
  const now = new Date();
  const docNo = docNumber('LST', String(now.getTime()), now); // ۵ رقمِ آخرِ زمان → شماره‌ی منحصربه‌فردِ هر بار صدور
  const title = isAll ? 'لیست کلی دانش‌آموزان' : 'لیست دانش‌آموزان';

  let top = buildBrandBarHtml_({
    docTitle: isAll ? title : `${title} — ${sections[0] ? sections[0].className : ''}`,
    docNumber: docNo, dateLabel: formatJalaliLongDate(now), extraChip: data.statusLabel
  });

  if (isAll) {
    top += '<div class="rs-legend">' + sections.map((sec, i) => {
      const [ink, tint, line] = PALETTE[i % PALETTE.length];
      return `<div class="rs-chip" style="background:${tint};color:${ink};border-color:${line};"><i style="background:${ink};"></i>${escapeHtml(sec.className)} <b>${toPersianDigits(sec.rows.length)}</b></div>`;
    }).join('') + `<div class="rs-total">مجموع <b>${toPersianDigits(total)}</b> دانش‌آموز</div></div>`;
  } else {
    const s = sections[0] || { rows: [] };
    top += '<div class="hk-info-strip">' +
      `<div><span>کلاس</span><b>${escapeHtml(s.className || '—')}</b></div>` +
      `<div><span>معلم کلاس</span><b>${escapeHtml(s.teacherName || 'بدون معلم')}</b></div>` +
      `<div><span>تعداد دانش‌آموزان</span><b>${toPersianDigits(s.rows.length)}${s.capacity ? ' نفر — ظرفیت ' + toPersianDigits(s.capacity) : ' نفر'}</b></div>` +
    '</div>';
  }

  const body = top +
    sections.map((sec, i) => sectionHtml_(sec, i, isAll)).join('') +
    buildDocFooterHtml_({ docNumber: docNo, generatedByName: data.generatedByName });

  return wrapDocument(title, getRosterCss_(), body);
}

module.exports = { buildRosterPdfHtml_, formatMobile, getRosterCss_ };
