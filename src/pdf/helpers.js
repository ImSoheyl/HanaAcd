/**
 * ابزارهای مشترکِ ساختِ اسنادِ PDF/HTML — معادلِ توابعِ *Srv_ در فایل‌های
 * ContractPdfServer.gs / FinancePdfServer.gs / GrowthReportPdfServer.gs
 */
const fs = require('fs');
const path = require('path');
const { toPersianDigits, formatJalaliLongDate } = require('../utils/jalali');

const INSTITUTION_NAME = 'پیش‌دبستانیِ حانا';
const FONT_DIR = path.join(__dirname, '..', '..', 'public', 'fonts');

function escapeHtml(str) {
  if (str === undefined || str === null) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function formatToman(n) {
  n = Math.round(Number(n) || 0);
  const s = Math.abs(n).toLocaleString('en-US');
  return `${toPersianDigits((n < 0 ? '−' : '') + s)} تومان`;
}

/** نام فایلِ امن (بدون کاراکترهای غیرمجاز) */
function safeFileName(name) {
  return String(name || '').replace(/[^\u0600-\u06FFa-zA-Z0-9]/g, '-');
}

/** تاریخِ کلاینتیِ «yyyy/M/d» یا هر مقدارِ Date → «۲۳ مرداد ۱۴۰۵» (یا «—») */
function dateLabel(val) {
  if (!val) return '—';
  const d = require('../utils/jalali').parseAnyDate(val); // شمسی، «yyyy/M/d» میلادی یا ISO
  if (!d) return String(val);
  return formatJalaliLongDate(d);
}

let fontCss = null;
function b64(file) {
  try { return fs.readFileSync(path.join(FONT_DIR, file)).toString('base64'); } catch (e) { return ''; }
}
/** @font-face با داده‌ی base64 — تا PDF بدونِ هیچ وابستگیِ شبکه‌ای با فونتِ درست ساخته شود */
function getFontFaceCss() {
  if (fontCss) return fontCss;
  const hasti = b64('hasti.woff');
  const reg = b64('vazir-regular.woff2');
  const bold = b64('vazir-bold.woff2');
  // وزیرمتن — فونتِ جدیدِ اسنادِ مینیمال (قرارداد و هر سندِ دیگری که آن را انتخاب کند)
  const vmReg = b64('Vazirmatn-Regular.woff2');
  const vmMed = b64('Vazirmatn-Medium.woff2');
  const vmBold = b64('Vazirmatn-Bold.woff2');
  fontCss = '' +
    (hasti ? `@font-face{font-family:'Hasti';src:url(data:font/woff;base64,${hasti}) format('woff');font-weight:400 900;font-style:normal;}` : '') +
    (reg ? `@font-face{font-family:'VazirReport';src:url(data:font/woff2;base64,${reg}) format('woff2');font-weight:400;font-style:normal;}` : '') +
    (bold ? `@font-face{font-family:'VazirReport';src:url(data:font/woff2;base64,${bold}) format('woff2');font-weight:700 900;font-style:normal;}` : '') +
    (vmReg ? `@font-face{font-family:'Vazirmatn';src:url(data:font/woff2;base64,${vmReg}) format('woff2');font-weight:400;font-style:normal;}` : '') +
    (vmMed ? `@font-face{font-family:'Vazirmatn';src:url(data:font/woff2;base64,${vmMed}) format('woff2');font-weight:500;font-style:normal;}` : '') +
    (vmBold ? `@font-face{font-family:'Vazirmatn';src:url(data:font/woff2;base64,${vmBold}) format('woff2');font-weight:700 900;font-style:normal;}` : '');
  return fontCss;
}

/** پوششِ کاملِ سند: <html> + فونت‌ها + CSS + بدنه */
function wrapDocument(title, css, bodyHtml) {
  return `<!DOCTYPE html><html dir="rtl" lang="fa"><head><meta charset="UTF-8"><title>${escapeHtml(title || 'سند')}</title>` +
    `<style>${getFontFaceCss()}${css}</style></head><body>${bodyHtml}</body></html>`;
}

/** شناسه‌ی کوتاه و خوانا: پیشوند-۴رقمِ‌آخرِ‌شناسه-تاریخ */
function shortCode(prefix, studentId, d) {
  const tail = String(studentId || '').replace(/[^A-Za-z0-9]/g, '').slice(-4).toUpperCase();
  const y = d.getFullYear(); const m = (`0${d.getMonth() + 1}`).slice(-2); const day = (`0${d.getDate()}`).slice(-2);
  return `${prefix}-${tail || '0000'}-${y}${m}${day}`;
}

/** ساعتِ فعلی با اعدادِ فارسی، مثل «۱۴:۳۲» */
function timeLabel(d) {
  const dt = d || new Date();
  const h = (`0${dt.getHours()}`).slice(-2), m = (`0${dt.getMinutes()}`).slice(-2);
  return toPersianDigits(`${h}:${m}`);
}

/** شماره‌ی رهگیریِ سند: پیشوند + ۶ کاراکترِ تصادفی/زمانی + تاریخ (برای نمایش در سرتیتر) */
function docNumber(prefix, seed, d) {
  const dt = d || new Date();
  const y = dt.getFullYear(), m = (`0${dt.getMonth() + 1}`).slice(-2), day = (`0${dt.getDate()}`).slice(-2);
  const tail = String(seed || Math.random().toString(36)).replace(/[^A-Za-z0-9]/g, '').slice(-5).toUpperCase();
  return toPersianDigits(`${prefix}-${y}${m}${day}-${tail || '00000'}`);
}

/* ==========================================================================
 *  نوارِ برندِ مشترک — هدرِ شکیل و یکدست برایِ همه‌ی اسنادِ PDF (مالی، رضایت‌نامه،
 *  قرارداد، کارنامه). طرح: نوارِ گرادیانِ سرمه‌ای/بنفش با آرمِ دایره‌ای، نامِ
 *  آکادمی با فونتِ Hasti به‌رنگِ طلایی، عنوانِ سند + شماره‌ی سند + تاریخِ شمسی
 *  در سمتِ چپ. زیرِ نوار یک کارتِ سفیدِ ریز-اطلاعات (اختیاری) می‌آید.
 * ========================================================================== */

/** CSS نوارِ برند + فوترِ استاندارد؛ به CSS اختصاصیِ هر سند اضافه شود */
function getBrandBarCss_() {
  return '' +
    '.hk-brand-bar{background:linear-gradient(120deg,#211F36 0%,#332B57 48%,#4A3A7A 100%);color:#fff;' +
      'border-radius:16px;padding:16px 22px;display:flex;align-items:center;justify-content:space-between;gap:16px;' +
      'position:relative;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact;margin-bottom:14px;}' +
    '.hk-brand-bar::after{content:"";position:absolute;inset-inline-start:-40px;top:-60%;width:160px;height:220%;' +
      'background:radial-gradient(closest-side,rgba(199,154,60,.20),transparent 70%);pointer-events:none;}' +
    '.hk-brand-bar::before{content:"";position:absolute;inset-inline-end:0;bottom:0;left:0;right:0;height:4px;' +
      'background:linear-gradient(90deg,#C79A3C,#EAD09B 45%,#C79A3C);}' +
    '.hk-brand-left{display:flex;align-items:center;gap:12px;position:relative;z-index:1;}' +
    '.hk-brand-mark{width:42px;height:42px;border-radius:50%;flex-shrink:0;background:rgba(255,255,255,.12);' +
      'border:1px solid rgba(234,208,155,.55);display:flex;align-items:center;justify-content:center;}' +
    '.hk-brand-text{display:flex;flex-direction:column;line-height:1.15;}' +
    '.hk-brand-name{font-family:"Hasti","VazirReport",Tahoma,sans-serif;color:#EAD09B;font-size:26px;}' +
    '.hk-brand-tagline{font-size:10px;color:rgba(255,255,255,.72);font-weight:600;margin-top:4px;letter-spacing:.2px;}' +
    '.hk-brand-right{text-align:left;position:relative;z-index:1;display:flex;flex-direction:column;align-items:flex-end;gap:6px;}' +
    '.hk-doc-title{font-size:14.5px;font-weight:800;color:#fff;}' +
    '.hk-doc-meta-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;}' +
    '.hk-doc-chip{font-size:9.5px;font-weight:700;color:#2B2A33;background:#EAD09B;border-radius:999px;padding:3px 11px;' +
      'letter-spacing:.2px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
    '.hk-doc-chip.is-ghost{background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.28);}' +
    '.hk-info-strip{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;}' +
    '.hk-info-strip > div{flex:1;min-width:140px;background:#F7F5FC;border:1px solid #EFEAF7;border-radius:10px;' +
      'padding:8px 13px;}' +
    '.hk-info-strip span{display:block;font-size:9.5px;color:#8A88A0;margin-bottom:2px;}' +
    '.hk-info-strip b{font-size:12px;color:#2B2A33;}' +
    '.hk-footer{margin-top:22px;padding-top:12px;border-top:1px solid #E4E3F0;position:relative;}' +
    '.hk-footer::before{content:"";position:absolute;top:-1px;right:0;width:64px;height:3px;background:#C79A3C;}' +
    '.hk-footer-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}' +
    '.hk-footer-brand{display:flex;align-items:center;gap:8px;font-size:10px;color:#8A88A0;font-weight:600;}' +
    '.hk-footer-brand b{font-family:"Hasti","VazirReport",Tahoma,sans-serif;color:#4A3A7A;font-size:13px;font-weight:400;}' +
    '.hk-footer-meta{font-size:9.5px;color:#A3A1AC;text-align:left;line-height:1.7;}' +
    '.hk-footer-meta b{color:#6E6C7D;}' +
    '.hk-footer-dots{width:100%;text-align:center;font-size:9px;letter-spacing:5px;color:#D8D6E4;margin-top:8px;}';
}

/**
 * ساختِ نوارِ برندِ بالایِ سند.
 * opts: { docTitle, docNumber, dateLabel, extraChip }
 */
function buildBrandBarHtml_(opts) {
  const o = opts || {};
  const chips = [
    o.docNumber ? `<span class="hk-doc-chip">شماره سند: ${escapeHtml(o.docNumber)}</span>` : '',
    `<span class="hk-doc-chip is-ghost">${escapeHtml(o.dateLabel || formatJalaliLongDate(new Date()))}</span>`,
    o.extraChip ? `<span class="hk-doc-chip is-ghost">${escapeHtml(o.extraChip)}</span>` : ''
  ].join('');
  return '' +
    '<div class="hk-brand-bar">' +
      '<div class="hk-brand-left">' +
        '<div class="hk-brand-mark"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#EAD09B" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="M7 10.5V16c0 1.8 2.5 3.2 5 3.2s5-1.4 5-3.2v-5.5"/></svg></div>' +
        '<div class="hk-brand-text">' +
          `<span class="hk-brand-name">${escapeHtml(INSTITUTION_NAME)}</span>` +
          '<span class="hk-brand-tagline">آکادمیِ آموزشیِ حاناکیدز</span>' +
        '</div>' +
      '</div>' +
      '<div class="hk-brand-right">' +
        `<span class="hk-doc-title">${escapeHtml(o.docTitle || 'سند')}</span>` +
        `<div class="hk-doc-meta-row">${chips}</div>` +
      '</div>' +
    '</div>';
}

/**
 * ساختِ فوترِ استانداردِ همه‌ی اسناد — شاملِ نامِ آکادمی (فونتِ Hasti)، تاریخ و
 * ساعتِ صدور (شمسی)، شماره‌ی سند و یک ردیفِ نقطه‌چینِ تزئینی.
 * opts: { docNumber, generatedByName }
 */
function buildDocFooterHtml_(opts) {
  const o = opts || {};
  const now = new Date();
  return '' +
    '<div class="hk-footer">' +
      '<div class="hk-footer-row">' +
        '<div class="hk-footer-brand"><b>' + escapeHtml(INSTITUTION_NAME) + '</b> — سامانه‌ی مدیریتِ یکپارچه</div>' +
        '<div class="hk-footer-meta">' +
          (o.docNumber ? `شماره سند: <b>${escapeHtml(o.docNumber)}</b>&nbsp;•&nbsp;` : '') +
          `صادر شده در ${formatJalaliLongDate(now)}، ساعت ${timeLabel(now)}` +
          (o.generatedByName ? `<br>تهیه‌شده توسط: <b>${escapeHtml(o.generatedByName)}</b>` : '') +
        '</div>' +
      '</div>' +
      '<div class="hk-footer-dots">• • • • • • • • • • • • • • • • • • • • • • • • • • • •</div>' +
    '</div>';
}

module.exports = {
  INSTITUTION_NAME, escapeHtml, formatToman, safeFileName, dateLabel, getFontFaceCss, wrapDocument, shortCode,
  toPersianDigits, formatJalaliLongDate, timeLabel, docNumber,
  getBrandBarCss_, buildBrandBarHtml_, buildDocFooterHtml_
};
