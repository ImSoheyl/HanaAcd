/**
 * قالبِ PDFهای رضایت‌نامه — پورتِ عینیِ ConsentForms.gs
 * (رضایت‌نامه‌ی امضاشده + گزارشِ وضعیتِ امضاها)
 */
/* eslint-disable */
const { INSTITUTION_NAME, escapeHtml, toPersianDigits, getFontFaceCss, getBrandBarCss_, buildBrandBarHtml_, buildDocFooterHtml_, docNumber, formatJalaliLongDate } = require('./helpers');
const { getContractPdfCss_, buildSignRowHtml_ } = require('./contractDoc');

/** CSS اختصاصیِ PDF رضایت‌نامه — سبک، مختصر و خوانا (بر خلافِ قراردادها که چندصفحه‌ای‌اند) */
function getConsentPdfCss_() {
  return getContractPdfCss_() + getBrandBarCss_() + 'body{padding:24px 30px;} .cn-body{font-size:12px;line-height:2;color:#3A3945;white-space:pre-wrap;background:#FBFAFF;border-radius:10px;padding:16px 18px;margin:14px 0;border:1px solid #EFEAF7;} .cn-note-box{margin-top:12px;background:#F7F5FC;border-radius:8px;padding:10px 14px;font-size:11px;color:#4A3A7A;}';
}

/** ساختِ PDF رضایت‌نامه‌ی امضاشده — برای دانلودِ فوریِ ولی پس از امضا */
function buildConsentPdf_(data) {
  var noteHtml = data.note ? '<div class="cn-note-box"><b>توضیحِ ولی:</b> ' + escapeHtml(data.note) + '</div>' : '';
  var docNo = docNumber('CN', data.studentId || data.studentName, new Date());
  var inner = '' +
    buildBrandBarHtml_({ docTitle: 'رضایت‌نامه', docNumber: docNo, dateLabel: data.createdAt || formatJalaliLongDate(new Date()), extraChip: data.scopeLabel }) +
    '<div class="ctr-parties">' +
      '<div class="ctr-party"><h4>دانش‌آموز</h4><div><span>نام:</span><b>' + escapeHtml(data.studentName) + '</b></div><div><span>کلاس:</span><b>' + escapeHtml(data.className) + '</b></div></div>' +
      '<div class="ctr-party"><h4>ولی</h4><div><span>نام:</span><b>' + escapeHtml(data.parentName) + '</b></div><div><span>کد ملی:</span><b>' + toPersianDigits(data.parentNationalId) + '</b></div></div>' +
    '</div>' +
    '<div class="cn-body">' + escapeHtml(data.bodyText) + '</div>' +
    noteHtml +
    buildSignRowHtml_({ name: data.createdByName, signatureUrl: data.staffSignatureUrl || '' }, { url: data.signatureUrl, dateLabel: data.signedDateLabel }) +
    buildDocFooterHtml_({ docNumber: docNo, generatedByName: data.createdByName });

  return '<!DOCTYPE html><html dir="rtl" lang="fa"><head><meta charset="UTF-8">' +
    '<style>' + getFontFaceCss() + getConsentPdfCss_() + '</style>' +
    '</head><body>' + inner + '</body></html>';
}

/** CSS اختصاصیِ گزارشِ وضعیتِ امضاهای رضایت‌نامه (جدول + خلاصه‌ی آماری) */
function getConsentStatusReportCss_() {
  return getContractPdfCss_() + getBrandBarCss_() + '' +
    'body{padding:20px 28px;}' +
    '.csr-summary{display:flex;gap:12px;margin:16px 0 18px;flex-wrap:wrap;}' +
    '.csr-summary span{flex:1;min-width:140px;background:linear-gradient(135deg,#F7F5FC,#FBF7EE);border:1px solid #EFEAF7;' +
      'border-radius:10px;padding:10px 14px;font-size:11.5px;color:#4A3A7A;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
    '.csr-summary b{display:block;font-size:15px;margin-top:3px;}' +
    '.csr-table{width:100%;border-collapse:collapse;font-size:11px;}' +
    '.csr-table th,.csr-table td{border:1px solid #E4E3F0;padding:8px 9px;text-align:right;}' +
    '.csr-table th{background:linear-gradient(150deg,#4A3A7A,#6C57AE);color:#fff;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
    '.csr-table tr:nth-child(even) td{background:#FBFAFF;}' +
    '.csr-status{display:inline-block;font-size:10px;font-weight:800;padding:3px 10px;border-radius:999px;}' +
    '.csr-status-signed{background:#E4F5EC;color:#2F9E6E;}' +
    '.csr-status-declined{background:#FBE7E5;color:#C1443A;}' +
    '.csr-status-pending{background:#FDEFE3;color:#B36A2E;}';
}

/** ساختِ HTML گزارشِ وضعیتِ امضاها برای تبدیل به PDF */
function buildConsentStatusReportPdf_(data) {
  var rowsHtml = data.list.map(function (r) {
    var st = r.signed
      ? '<span class="csr-status csr-status-signed">✓ امضا شده</span>'
      : (r.declined ? '<span class="csr-status csr-status-declined">✕ عدمِ رضایت</span>' : '<span class="csr-status csr-status-pending">در انتظار</span>');
    return '<tr>' +
      '<td>' + escapeHtml(r.fullName) + '</td>' +
      '<td>' + escapeHtml(r.className) + '</td>' +
      '<td>' + escapeHtml(r.parentName) + '</td>' +
      '<td>' + st + '</td>' +
      '<td>' + (r.decidedAt ? escapeHtml(r.decidedAt) : '—') + '</td>' +
      '<td>' + (r.note ? escapeHtml(r.note) : '—') + '</td>' +
    '</tr>';
  }).join('');

  var docNo = docNumber('CN-RPT', data.title, new Date());
  var inner = '' +
    buildBrandBarHtml_({ docTitle: 'گزارشِ وضعیتِ امضاها', docNumber: docNo, dateLabel: data.generatedAt || formatJalaliLongDate(new Date()), extraChip: data.title }) +
    '<div class="csr-summary">' +
      '<span>مجموعِ مشمولین<b>' + toPersianDigits(String(data.list.length)) + '</b></span>' +
      '<span>امضا شده<b style="color:#2F9E6E">' + toPersianDigits(String(data.signedCount)) + '</b></span>' +
      '<span>عدمِ رضایت<b style="color:#C1443A">' + toPersianDigits(String(data.declinedCount)) + '</b></span>' +
      '<span>در انتظار<b style="color:#B36A2E">' + toPersianDigits(String(data.pendingCount)) + '</b></span>' +
    '</div>' +
    '<table class="csr-table"><thead><tr><th>دانش‌آموز</th><th>کلاس</th><th>ولی</th><th>وضعیت</th><th>تاریخِ تصمیم</th><th>توضیح</th></tr></thead>' +
    '<tbody>' + (rowsHtml || '<tr><td colspan="6">دانش‌آموزِ مشمولی یافت نشد.</td></tr>') + '</tbody></table>' +
    buildDocFooterHtml_({ docNumber: docNo, generatedByName: data.preparedByName });

  return '<!DOCTYPE html><html dir="rtl" lang="fa"><head><meta charset="UTF-8">' +
    '<style>' + getFontFaceCss() + getConsentStatusReportCss_() + '</style>' +
    '</head><body>' + inner + '</body></html>';
}

module.exports = { buildConsentPdf_, buildConsentStatusReportPdf_ };
