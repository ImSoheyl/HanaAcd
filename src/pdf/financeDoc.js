/**
 * قالبِ PDFهای مالی — پورتِ عینیِ FinancePdfServer.gs
 */
/* eslint-disable */
const { escapeHtml, toPersianDigits, formatToman, getFontFaceCss, dateLabel, formatJalaliLongDate, getBrandBarCss_, buildBrandBarHtml_, buildDocFooterHtml_, docNumber } = require('./helpers');

var FINANCE_STATUS_LABELS_SRV_ = { paid: { text: 'تسویه' }, partial: { text: 'پرداخت جزئی' }, debt: { text: 'بدهکار' }, 'no-charge': { text: 'بدون شهریه' } };

/** CSS مستقلِ گزارش‌های مالیِ PDF (هم‌ارزِ .print-table/.print-header در Stylesheet.html) */
function getFinancePdfCss_() {
  return getBrandBarCss_() + '' +
    'body{margin:0;padding:20px 26px;direction:rtl;font-family:"VazirReport",Tahoma,sans-serif;color:#2B2A33;}' +
    '.print-table{width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:14px;}' +
    '.print-table th,.print-table td{border:1px solid #E4E3F0;padding:8px 9px;text-align:right;}' +
    '.print-table th{background:linear-gradient(150deg,#4A3A7A,#6C57AE);color:#fff;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
    '.print-table tr:nth-child(even) td{background:#FBFAFF;}' +
    '.print-summary-row{display:flex;gap:12px;margin-bottom:16px;font-size:12px;flex-wrap:wrap;}' +
    '.print-summary-row span{flex:1;min-width:150px;background:linear-gradient(135deg,#F7F5FC,#FBF7EE);border:1px solid #EFEAF7;' +
      'border-radius:10px;padding:10px 14px;display:block;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
    '.print-summary-row b{display:block;color:#4A3A7A;font-size:14px;margin-top:3px;}' +
    '.print-section-title{font-size:13.5px;font-weight:800;color:#232337;margin:16px 0 8px;border-right:3px solid #4A3A7A;padding-right:9px;}' +
    '.print-balance-line{display:flex;justify-content:flex-end;gap:24px;font-size:13px;border-top:2px solid #4A3A7A;padding-top:10px;margin-top:4px;}' +
    '.print-balance-line b{font-size:15px;color:#4A3A7A;}' +
    '@page{size:A4;margin:12mm 14mm;}';
}


/**
 * ساختِ HTML «گزارش کلی وضعیت مالی» — کاملاً هم‌ارزِ printFinanceOverview
 * در JavaScript.html، اما سمت سرور.
 */
function buildFinanceOverviewPdfHtml_(students, summary, preparedByName) {
  var rows = students.map(function (s) {
    var st = FINANCE_STATUS_LABELS_SRV_[s.status] || { text: s.status };
    return '<tr><td>' + escapeHtml(s.fullName) + '</td><td>' + escapeHtml(s.className) + '</td>' +
      '<td>' + escapeHtml(s.parentName) + '</td><td>' + formatToman(s.totalCharged) + '</td>' +
      '<td>' + formatToman(s.totalPaid) + '</td><td>' + formatToman(s.balance) + '</td>' +
      '<td>' + st.text + '</td></tr>';
  }).join('');

  var todayLabel = formatJalaliLongDate(new Date());
  var docNo = docNumber('FIN-OV', preparedByName, new Date());
  var inner = '' +
    buildBrandBarHtml_({ docTitle: 'گزارش کلی وضعیت مالی', docNumber: docNo, dateLabel: todayLabel }) +
    '<div class="hk-info-strip">' +
      '<div><span>تهیه‌شده توسط</span><b>' + escapeHtml(preparedByName || '—') + '</b></div>' +
      '<div><span>موضوع</span><b>فهرست شهریه، پرداختی و بدهیِ دانش‌آموزانِ فعال</b></div>' +
    '</div>' +
    '<div class="print-summary-row">' +
      '<span>کل شهریه<b>' + formatToman(summary.totalCharged) + '</b></span>' +
      '<span>کل دریافتی<b>' + formatToman(summary.totalPaid) + '</b></span>' +
      '<span>مانده کل بدهی<b>' + formatToman(summary.totalOutstanding) + '</b></span>' +
      '<span>دانش‌آموز دارای بدهی<b>' + toPersianDigits(summary.debtCount) + ' نفر</b></span>' +
    '</div>' +
    '<div class="print-section-title">ریز وضعیتِ دانش‌آموزان</div>' +
    '<table class="print-table"><thead><tr><th>دانش‌آموز</th><th>کلاس</th><th>ولی</th><th>شهریه کل</th><th>پرداختی</th><th>مانده</th><th>وضعیت</th></tr></thead>' +
    '<tbody>' + (rows || '<tr><td colspan="7">دانش‌آموزی ثبت نشده است.</td></tr>') + '</tbody></table>' +
    buildDocFooterHtml_({ docNumber: docNo, generatedByName: preparedByName });

  return '<!DOCTYPE html><html dir="rtl" lang="fa"><head><meta charset="UTF-8">' +
    '<style>' + getFontFaceCss() + getFinancePdfCss_() + '</style>' +
    '</head><body>' + inner + '</body></html>';
}

/** ساختِ HTML «صورت‌حساب یک دانش‌آموز» — هم‌ارزِ printStudentStatement، سمت سرور. */
function buildStudentStatementPdfHtml_(detail) {
  var st = FINANCE_STATUS_LABELS_SRV_[detail.status] || { text: detail.status };

  var chargeRows = detail.charges.length ? detail.charges.map(function (c) {
    return '<tr><td>' + escapeHtml(c.title) + '</td><td>' + formatToman(c.amount) + '</td><td>' + dateLabel(c.dueDate) + '</td></tr>';
  }).join('') : '<tr><td colspan="3">شهریه‌ای ثبت نشده است.</td></tr>';

  var paymentRows = detail.payments.length ? detail.payments.map(function (p) {
    return '<tr><td>' + dateLabel(p.date) + '</td><td>' + formatToman(p.amount) + '</td><td>' + escapeHtml(p.method) + '</td><td>' + escapeHtml(p.note || '—') + '</td></tr>';
  }).join('') : '<tr><td colspan="4">پرداختی ثبت نشده است.</td></tr>';

  var todayLabel = formatJalaliLongDate(new Date());
  var docNo = docNumber('FIN-ST', detail.studentId || detail.studentName, new Date());
  var inner = '' +
    buildBrandBarHtml_({ docTitle: 'صورت‌حساب شهریه', docNumber: docNo, dateLabel: todayLabel, extraChip: st.text }) +
    '<div class="hk-info-strip">' +
      '<div><span>دانش‌آموز</span><b>' + escapeHtml(detail.studentName) + '</b></div>' +
      '<div><span>کلاس</span><b>' + escapeHtml(detail.className) + '</b></div>' +
    '</div>' +
    '<div class="print-section-title">ریز شهریه‌ها</div>' +
    '<table class="print-table"><thead><tr><th>عنوان</th><th>مبلغ</th><th>سررسید</th></tr></thead><tbody>' + chargeRows + '</tbody></table>' +
    '<div class="print-section-title">ریز پرداخت‌ها</div>' +
    '<table class="print-table"><thead><tr><th>تاریخ</th><th>مبلغ</th><th>روش</th><th>توضیح</th></tr></thead><tbody>' + paymentRows + '</tbody></table>' +
    '<div class="print-balance-line">' +
      '<span>شهریه کل: <b>' + formatToman(detail.totalCharged) + '</b></span>' +
      '<span>پرداختی: <b>' + formatToman(detail.totalPaid) + '</b></span>' +
      '<span>مانده حساب (' + st.text + '): <b>' + formatToman(detail.balance) + '</b></span>' +
    '</div>' +
    buildDocFooterHtml_({ docNumber: docNo });

  return '<!DOCTYPE html><html dir="rtl" lang="fa"><head><meta charset="UTF-8">' +
    '<style>' + getFontFaceCss() + getFinancePdfCss_() + '</style>' +
    '</head><body>' + inner + '</body></html>';
}

module.exports = { buildFinanceOverviewPdfHtml_, buildStudentStatementPdfHtml_, getFinancePdfCss_ };
