/**
 * قالبِ PDFِ «فیشِ حقوقی» معلم/مدیر — هم‌خانواده با finance/roster/contract Doc.
 *
 * طراحی:
 *  • همان نوارِ برندِ مشترکِ اسناد (سرمه‌ای/بنفش + طلایی) برای یکدستیِ بصری با بقیه‌ی اسناد.
 *  • یک کارتِ بزرگِ «خالصِ پرداختی» با گرادیانِ طلایی/بنفش که همان لحظه‌ی اول چشم را می‌گیرد.
 *  • جدولِ ریزِ اقلام (پایه/پاداش/کسورات) با ردیفِ جمعِ نهایی برجسته.
 *  • کارتِ اطلاعاتِ بانکی (برای واریز) + بارکدِ QR برای استعلامِ سندِ صادرشده.
 *  • دو خطِ امضا (تهیه‌کننده/مدیریت و دریافت‌کننده) — چاپ و بایگانیِ فیزیکی هم پاسخ‌گو باشد.
 */
/* eslint-disable */
const {
  escapeHtml, toPersianDigits, formatToman, getFontFaceCss, formatJalaliLongDate,
  getBrandBarCss_, buildBrandBarHtml_, buildDocFooterHtml_, docNumber
} = require('./helpers');

/** CSS اختصاصیِ فیشِ حقوقی */
function getPayslipCss_() {
  return getBrandBarCss_() + '' +
    '*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
    'body{margin:0;padding:22px 26px;direction:rtl;font-family:"Vazirmatn","VazirReport",Tahoma,sans-serif;color:#2B2A33;}' +
    '@page{size:A4;margin:0;}' +

    /* --- کارتِ هویتِ دریافت‌کننده --- */
    '.ps-id{display:flex;align-items:center;gap:14px;background:#F7F5FC;border:1px solid #EFEAF7;border-radius:14px;padding:14px 18px;margin-bottom:14px;}' +
    '.ps-id-av{width:52px;height:52px;border-radius:50%;flex-shrink:0;background:linear-gradient(135deg,#4A3A7A,#6C57AE);color:#EAD09B;' +
      'display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:800;border:2px solid #EAD09B;}' +
    '.ps-id-t{flex:1;min-width:0;}' +
    '.ps-id-t b{display:block;font-size:15.5px;color:#232337;}' +
    '.ps-id-t span{display:block;font-size:10.5px;color:#8A88A0;margin-top:3px;}' +
    '.ps-id-role{background:#EAD09B;color:#4A3A2A;font-size:10px;font-weight:800;border-radius:999px;padding:4px 13px;flex-shrink:0;}' +

    /* --- کارتِ بزرگِ خالصِ پرداختی --- */
    '.ps-net{position:relative;overflow:hidden;border-radius:16px;margin-bottom:16px;padding:20px 24px;' +
      'background:linear-gradient(120deg,#211F36 0%,#3A2F63 55%,#4A3A7A 100%);color:#fff;' +
      'display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;}' +
    '.ps-net::before{content:"";position:absolute;inset-inline-end:-30px;top:-70%;width:180px;height:240%;' +
      'background:radial-gradient(closest-side,rgba(234,208,155,.22),transparent 70%);pointer-events:none;}' +
    '.ps-net-l{position:relative;z-index:1;}' +
    '.ps-net-l span{font-size:11px;color:rgba(255,255,255,.75);font-weight:600;}' +
    '.ps-net-l b{display:block;font-size:30px;font-weight:800;color:#EAD09B;margin-top:4px;letter-spacing:.3px;}' +
    '.ps-net-r{position:relative;z-index:1;text-align:left;}' +
    '.ps-net-month{background:rgba(255,255,255,.14);border:1px solid rgba(234,208,155,.5);color:#fff;' +
      'font-size:11px;font-weight:700;border-radius:999px;padding:6px 16px;}' +

    /* --- جدولِ ریزِ اقلامِ حقوق --- */
    '.ps-table{width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:16px;border-radius:12px;overflow:hidden;' +
      'box-shadow:0 0 0 1px #E4E3F0;}' +
    '.ps-table thead th{background:linear-gradient(150deg,#4A3A7A,#6C57AE);color:#fff;font-weight:700;padding:10px 14px;text-align:right;font-size:11.5px;}' +
    '.ps-table tbody td{padding:10px 14px;border-top:1px solid #EFEEF7;}' +
    '.ps-table tbody tr:nth-child(even){background:#FBFAFF;}' +
    '.ps-table td.amt{text-align:left;font-weight:700;font-variant-numeric:tabular-nums;}' +
    '.ps-table td.pos{color:#1F7A45;}' +
    '.ps-table td.neg{color:#B23A3A;}' +
    '.ps-table tr.total td{border-top:2px solid #4A3A7A;background:#F7F5FC;font-weight:800;font-size:13.5px;color:#4A3A7A;padding-top:12px;padding-bottom:12px;}' +

    /* --- ردیفِ کارت‌های اطلاعاتِ تکمیلی --- */
    '.ps-row2{display:flex;gap:14px;margin-bottom:16px;align-items:stretch;flex-wrap:wrap;}' +
    '.ps-bank{flex:1.4;min-width:220px;background:#fff;border:1px solid #E4E3F0;border-radius:14px;padding:14px 18px;}' +
    '.ps-bank h4{margin:0 0 10px;font-size:11.5px;color:#4A3A7A;font-weight:800;border-right:3px solid #C79A3C;padding-right:8px;}' +
    '.ps-bank dl{display:flex;flex-wrap:wrap;gap:10px 0;margin:0;padding:0;}' +
    '.ps-bank .ps-bi{flex:0 0 50%;max-width:50%;padding-left:10px;}' +
    '.ps-bank dt{font-size:9.5px;color:#8A88A0;margin:0;display:block;}' +
    '.ps-bank dd{font-size:11.5px;color:#2B2A33;font-weight:700;margin:2px 0 0;display:block;}' +
    '.ps-qr{width:150px;flex-shrink:0;background:#fff;border:1px solid #E4E3F0;border-radius:14px;padding:12px;' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;}' +
    '.ps-qr img{width:88px;height:88px;}' +
    '.ps-qr span{font-size:8.5px;color:#8A88A0;line-height:1.5;}' +

    /* --- توضیح --- */
    '.ps-note{background:#FBF7EE;border:1px solid #F0E6CB;border-radius:10px;padding:10px 14px;font-size:11px;color:#6E5A2A;margin-bottom:16px;}' +

    /* --- امضاها --- */
    '.ps-sign{display:flex;gap:20px;margin-top:8px;}' +
    '.ps-sign > div{flex:1;text-align:center;}' +
    '.ps-sign .ln{height:52px;border-bottom:1px dashed #C9C7D8;margin-bottom:6px;}' +
    '.ps-sign span{font-size:10.5px;color:#6E6C7D;font-weight:600;}';
}

/** آواتارِ حرفِ اول (بدونِ تصویر — سندِ چاپی رنگی/تک‌رنگ هر دو خوب دیده شود) */
function initials_(name) {
  var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  var s = (parts[0] || '')[0] || '؟';
  return s;
}

/**
 * ساختِ HTMLِ فیشِ حقوقی.
 * data: {
 *   payeeName, payeeTypeLabel ('معلم'|'مدیر'), roleSub (نامِ کلاس/سمت),
 *   forMonthLabel, dateLabel (تاریخِ پرداخت، شمسیِ طولانی), method, reference, note,
 *   baseAmount, bonus, deduction, netAmount,
 *   bankName, sheba, cardNumber,
 *   docNo, qrDataUri, preparedByName
 * }
 */
function buildSalaryPayslipPdfHtml_(data) {
  var d = data || {};
  var rows = [
    { label: 'حقوقِ پایه', amount: d.baseAmount, cls: '' }
  ];
  if (d.bonus) rows.push({ label: 'پاداش / اضافه‌کار', amount: d.bonus, cls: 'pos', sign: '+' });
  if (d.deduction) rows.push({ label: 'کسورات (بیمه، مساعده و…)', amount: d.deduction, cls: 'neg', sign: '−' });

  var tableRows = rows.map(function (r) {
    return '<tr><td>' + escapeHtml(r.label) + '</td>' +
      '<td class="amt ' + (r.cls || '') + '">' + (r.sign || '') + formatToman(r.amount) + '</td></tr>';
  }).join('') + '<tr class="total"><td>خالصِ پرداختی</td><td class="amt">' + formatToman(d.netAmount) + '</td></tr>';

  var bankRows = [
    d.bankName ? ['بانک', d.bankName] : null,
    d.sheba ? ['شماره شبا', toPersianDigits(d.sheba)] : null,
    d.cardNumber ? ['شماره کارت', toPersianDigits(String(d.cardNumber).replace(/(\d{4})(?=\d)/g, '$1 '))] : null,
    d.method ? ['روشِ پرداخت', d.method] : null,
    d.reference ? ['کدِ پیگیری', toPersianDigits(d.reference)] : null,
    ['تاریخِ پرداخت', d.dateLabel || '—']
  ].filter(Boolean);

  var bankCard = '<div class="ps-bank"><h4>اطلاعاتِ پرداخت</h4><dl>' +
    bankRows.map(function (r) { return '<div class="ps-bi"><dt>' + escapeHtml(r[0]) + '</dt><dd>' + escapeHtml(r[1]) + '</dd></div>'; }).join('') +
    '</dl></div>';

  var qrCard = d.qrDataUri
    ? '<div class="ps-qr"><img src="' + d.qrDataUri + '" alt="QR"><span>استعلامِ اصالتِ سند<br>' + escapeHtml(d.docNo || '') + '</span></div>'
    : '';

  var inner = '' +
    buildBrandBarHtml_({ docTitle: 'فیشِ حقوقی', docNumber: d.docNo, dateLabel: d.forMonthLabel, extraChip: d.payeeTypeLabel }) +
    '<div class="ps-id">' +
      '<div class="ps-id-av">' + escapeHtml(initials_(d.payeeName)) + '</div>' +
      '<div class="ps-id-t"><b>' + escapeHtml(d.payeeName || '—') + '</b><span>' + escapeHtml(d.roleSub || '') + '</span></div>' +
      '<div class="ps-id-role">' + escapeHtml(d.payeeTypeLabel || '') + '</div>' +
    '</div>' +
    '<div class="ps-net">' +
      '<div class="ps-net-l"><span>خالصِ پرداختیِ این ماه</span><b>' + formatToman(d.netAmount) + '</b></div>' +
      '<div class="ps-net-r"><span class="ps-net-month">بابتِ ' + escapeHtml(d.forMonthLabel || '') + '</span></div>' +
    '</div>' +
    '<table class="ps-table"><thead><tr><th>شرح</th><th>مبلغ (تومان)</th></tr></thead><tbody>' + tableRows + '</tbody></table>' +
    '<div class="ps-row2">' + bankCard + qrCard + '</div>' +
    (d.note ? '<div class="ps-note">توضیح: ' + escapeHtml(d.note) + '</div>' : '') +
    '<div class="ps-sign"><div><div class="ln"></div><span>امضای مدیریت</span></div><div><div class="ln"></div><span>امضای دریافت‌کننده</span></div></div>' +
    buildDocFooterHtml_({ docNumber: d.docNo, generatedByName: d.preparedByName });

  return '<!DOCTYPE html><html dir="rtl" lang="fa"><head><meta charset="UTF-8"><title>فیش حقوقی</title>' +
    '<style>' + getFontFaceCss() + getPayslipCss_() + '</style>' +
    '</head><body>' + inner + '</body></html>';
}

module.exports = { buildSalaryPayslipPdfHtml_, getPayslipCss_ };
