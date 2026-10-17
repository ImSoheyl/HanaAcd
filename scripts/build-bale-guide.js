#!/usr/bin/env node
/**
 * ساختِ PDFِ «راهنمای اتصال به بله» → public/downloads/hanakids-bale-guide.pdf
 *   node scripts/build-bale-guide.js
 *
 * عکس‌های واقعیِ برنامه را در public/images/app/ با نام‌هایِ زیر بگذارید و دوباره اجرا کنید؛
 * هر عکسی که نباشد، جایش با یک کادرِ تصویری (آیکن + عنوان) پر می‌شود.
 *   bale-0-install.jpg   صفحه‌ی نصبِ بله (فروشگاه/سایت)
 *   bale-1-settings.jpg  پنل ← تنظیمات ← اعلان‌ها (کارتِ «گزارش‌ها در بله»)
 *   bale-2-connect.jpg   دکمه‌ی «اتصال به بله» (و کدِ اتصال)
 *   bale-3-start.jpg     رباتِ حاناکیدز در بله با دکمه‌ی Start
 *   bale-4-linked.jpg    پیامِ «حسابتان به حاناکیدز وصل شد»
 *   bale-5-report.jpg    نمونه‌ی گزارشِ روزانه که در بله رسیده
 *   (برای نسخه‌ی اندروید/آیفون همین عکس‌ها کافی‌اند)
 */
const fs = require('fs');
const path = require('path');
const { renderPdf } = require('../src/pdf/engine');
const { getFontFaceCss, escapeHtml } = require('../src/pdf/helpers');

const ROOT = path.join(__dirname, '..');
const IMG = path.join(ROOT, 'public', 'images');
const OUT = path.join(ROOT, 'public', 'downloads', 'hanakids-bale-guide.pdf');

const dataUri = (file) => { try { return 'data:' + (/\.png$/i.test(file) ? 'image/png' : 'image/jpeg') + ';base64,' + fs.readFileSync(file).toString('base64'); } catch (e) { return ''; } };
const logo = dataUri(path.join(IMG, 'logo-full.png'));
const mark = dataUri(path.join(IMG, 'logo-mark.png'));
const fa = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

const ICON = {
  download: '<path d="M12 3v12M7 10.5l5 5 5-5M4.5 20h15"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="m10 8.5 5.500 3.500-5.500 3.500Z"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8.500 12.200 2.500 2.500 4.500-5"/>',
  report: '<rect x="5" y="4" width="14" height="17" rx="3"/><path d="M9 4.500h6M8.500 11h7M8.500 15h5"/>'
};
const ico = (n, size = 34) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg>`;

/** کادرِ گوشی: عکسِ واقعی اگر موجود باشد، وگرنه کادرِ جایگزین */
function phone(file, icon, label) {
  const img = dataUri(path.join(IMG, 'app', file));
  const inner = img ? `<img src="${img}" alt="">` : `<div class="ph-fb"><span>${ico(icon, 40)}</span><b>${escapeHtml(label)}</b></div>`;
  return `<div class="phone"><div class="scr">${inner}</div></div>`;
}

function step(n, title, body, file, icon, label) {
  return `<section class="step"><div class="txt"><span class="num">${fa(n)}</span><h3>${title}</h3><p>${body}</p></div>${phone(file, icon, label)}</section>`;
}

const css = `
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;background:#fff}
body{font-family:'Vazirmatn',Tahoma,sans-serif;color:#14211B;direction:rtl;font-size:14.5px;line-height:1.95}
.pg{position:relative;width:210mm;height:297mm;padding:16mm 16mm 14mm;overflow:hidden;page-break-after:always;break-after:page}
.pg:last-child{page-break-after:auto;break-after:auto}
.bar{display:flex;align-items:center;justify-content:space-between;padding-bottom:9px;border-bottom:2px solid #035C5E;margin-bottom:12px}
.bar img{height:30px}.bar span{font-size:11px;color:#6b7a73;font-weight:700}
h1{font-size:30px;line-height:1.35;margin:0 0 8px;color:#035C5E}
h2{font-size:19px;margin:0 0 6px;color:#035C5E}
h3{font-size:17px;margin:2px 0 4px;color:#14211B}
p{margin:0 0 8px;color:#3d4a43}
.cover{background:linear-gradient(160deg,#045E60 0%,#03393B 62%,#022526 100%);color:#fff;padding:0}
.cover .in{padding:22mm 18mm;height:100%;display:flex;flex-direction:column}
.cover .lg{background:#fff;border-radius:22px;padding:10px 16px;align-self:flex-start;box-shadow:0 14px 28px -12px rgba(0,0,0,.5)}
.cover .lg img{height:62px;display:block}
.cover h1{color:#fff;font-size:40px;margin:30mm 0 10px}.cover h1 em{color:#FDB515;font-style:normal}
.cover p{color:rgba(255,255,255,.86);font-size:15px;max-width:140mm}
.cover .pills{display:flex;gap:8px;flex-wrap:wrap;margin-top:12mm}
.cover .pills span{padding:6px 14px;border-radius:99px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.2);font-size:12px;color:#fff}
.cover .dots{position:absolute;inset-inline-start:-30mm;bottom:-34mm;width:130mm;height:130mm;border-radius:50%;background:rgba(255,255,255,.06)}
.cover .petals{margin-top:auto;display:flex;gap:7px}.cover .petals i{width:30px;height:8px;border-radius:9px}
.step{display:flex;align-items:center;gap:12mm;padding:7mm 0;border-bottom:1px dashed #d6e2dc;break-inside:avoid}
.step:last-of-type{border-bottom:0}
.step .txt{flex:1}
.num{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:11px;background:#FF3F5F;color:#fff;font-weight:900;font-size:16px;margin-bottom:4px}
.phone{flex:none;width:46mm;height:92mm;border-radius:16px;padding:2.2mm;background:linear-gradient(160deg,#1d2b25,#0b1511)}
.scr{width:100%;height:100%;border-radius:12px;overflow:hidden;background:#fff}
.scr img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.ph-fb{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:10px;text-align:center;background:radial-gradient(120% 70% at 50% 0,#E9F6F1,#fff 62%);color:#035C5E}
.ph-fb span{display:flex;width:54px;height:54px;border-radius:17px;align-items:center;justify-content:center;color:#fff;background:linear-gradient(145deg,#0A7B7D,#035C5E)}
.ph-fb b{font-size:11.5px;line-height:1.5}
.note{margin-top:8px;padding:11px 15px;border-radius:14px;background:#FFF6E0;border:1px solid #F5DFA0;color:#5b4300;font-size:13px}
.ok{display:flex;align-items:center;gap:8px;margin-top:8px;padding:11px 15px;border-radius:14px;background:#E6F5EC;border:1px solid #bfe3cf;color:#14543a;font-size:13px}.ok svg{flex:none}
.faq dt{font-weight:800;color:#035C5E;margin-top:8px}.faq dd{margin:0 0 4px;color:#3d4a43}
.foot{position:absolute;inset-inline:16mm;bottom:9mm;display:flex;justify-content:space-between;font-size:10px;color:#8a948d;border-top:1px solid #e3ece7;padding-top:5px}
.big{display:flex;gap:8mm;align-items:flex-start;margin:8mm 0}
.big>div{flex:1}
.flow{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:6px 0 10px}
.flow b{padding:6px 12px;border-radius:10px;background:#E4F3F1;color:#035C5E;font-size:12px}
.flow i{font-style:normal;color:#8a948d}
`;

const foot = (n) => `<div class="foot"><span>پیش‌دبستانی حاناکیدز</span><span>صفحه ${fa(n)} از ${fa(4)}</span></div>`;
const bar = `<div class="bar"><img src="${logo}" alt=""><span>راهنمای اتصال به بله</span></div>`;

const html = `<!DOCTYPE html><html dir="rtl" lang="fa"><head><meta charset="UTF-8"><title>راهنمای اتصال به بله — حاناکیدز</title><style>${getFontFaceCss()}${css}</style></head><body>

<section class="pg cover"><div class="dots"></div><div class="in">
  <div class="lg"><img src="${logo}" alt=""></div>
  <h1>گزارش‌های حاناکیدز<br>را در <em>«بله»</em> بگیرید</h1>
  <p>با یک‌بار اتصالِ حسابِ پنل به رباتِ حاناکیدز، گزارشِ روزانه، یادآورِ شهریه و اطلاعیه‌های مجموعه مستقیم در بله برایتان می‌آید؛ بدونِ باز کردنِ اپ یا سایت.</p>
  <div class="pills"><span>۴ مرحله · کمتر از ۲ دقیقه</span><span>رایگان</span><span>هر زمان قابلِ قطع</span></div>
  <div class="petals"><i style="background:#FF3F5F"></i><i style="background:#FDB515"></i><i style="background:#FF7A00"></i><i style="background:#0A7B7D"></i></div>
</div></section>

<section class="pg">${bar}
  <h2>پیش از شروع</h2>
  <p>برای اتصال لازم دارید: ۱) پیام‌رسانِ بله روی گوشی، ۲) نام کاربری و رمزِ پنلِ حاناکیدز. اگر بله ندارید، از مرحله‌ی ۱ شروع کنید.</p>
  ${step(1, 'بله را نصب کنید', 'بله را از سایتِ رسمیِ <b>bale.ai</b> (یا فروشگاهِ گوشی) دریافت و با شماره‌ی موبایلتان وارد شوید. اگر از قبل دارید، به مرحله‌ی ۲ بروید.', 'bale-0-install.jpg', 'download', 'نصب بله')}
  ${step(2, 'وارد پنل شوید و تنظیمات را باز کنید', 'اپ یا سایتِ حاناکیدز را باز کنید، وارد شوید و از منو <b>تنظیمات ← اعلان‌ها</b> را بزنید. کارتِ «گزارش‌ها در بله» را می‌بینید.', 'bale-1-settings.jpg', 'settings', 'تنظیمات ← اعلان‌ها')}
  <div class="note">اگر در کارت نوشته بود «این قابلیت هنوز توسطِ مدیریت فعال نشده است»، به مجموعه خبر دهید تا رباتِ بله را فعال کنند.</div>
  ${foot(2)}
</section>

<section class="pg">${bar}
  <h2>اتصال حساب</h2>
  ${step(3, 'روی «اتصال به بله» بزنید', 'دکمه‌ی <b>اتصال به بله</b> را بزنید. بله باز می‌شود. اگر باز نشد، <b>کدِ اتصال</b> (مثل HANA…) که زیرِ دکمه نمایش داده می‌شود را کپی کنید و در رباتِ حاناکیدز بفرستید. کد ۱۰ دقیقه معتبر است.', 'bale-2-connect.jpg', 'link', 'اتصال به بله')}
  ${step(4, 'در بله دکمه‌ی Start را بزنید', 'در گفتگوی رباتِ حاناکیدز دکمه‌ی <b>Start</b> (شروع) را بزنید. تأیید خودکار انجام می‌شود و پیامِ «حسابتان به حاناکیدز وصل شد» می‌آید.', 'bale-3-start.jpg', 'play', 'Start')}
  <div class="ok">${ico('check', 22)}<span>تمام! در پنل هم کارت سبز می‌شود: «حسابِ شما به بله وصل است».</span></div>
  ${foot(3)}
</section>

<section class="pg">${bar}
  <h2>بعد از اتصال</h2>
  ${step(5, 'گزارش‌ها همان‌جا می‌رسد', 'از این پس گزارشِ روزانه، یادآورِ سررسیدِ شهریه و اطلاعیه‌ها در همین گفتگو برایتان می‌آید.', 'bale-5-report.jpg', 'report', 'گزارش در بله')}
  <h2 style="margin-top:6mm">سؤالاتِ رایج</h2>
  <dl class="faq">
    <dt>چطور اتصال را قطع کنم؟</dt><dd>پنل ← تنظیمات ← اعلان‌ها ← «قطعِ اتصال».</dd>
    <dt>پیامی نمی‌رسد.</dt><dd>مطمئن شوید رباتِ حاناکیدز را مسدود (Block) نکرده‌اید و بله به اینترنت وصل است. اگر حل نشد، اتصال را قطع و دوباره وصل کنید.</dd>
    <dt>کد اتصال کار نکرد.</dt><dd>کد فقط ۱۰ دقیقه و یک‌بار معتبر است؛ از پنل کدِ تازه بگیرید.</dd>
    <dt>چند فرزند دارم؛ چند بار وصل کنم؟</dt><dd>خیر؛ یک‌بار. پیام‌های همه‌ی فرزندانتان به همان گفتگو می‌آید.</dd>
    <dt>رمز یا نام کاربری ندارم.</dt><dd>با مدیریتِ مجموعه تماس بگیرید: <span dir="ltr">${fa('09145273033')}</span></dd>
  </dl>
  <div class="note">رباتِ بله فقط برای ارسالِ اعلان است و هرگز رمزِ شما را نمی‌پرسد.</div>
  ${foot(4)}
</section>
</body></html>`;

(async () => {
  const pdf = await renderPdf(html);
  if (!pdf) { console.error('❌ موتورِ PDF در دسترس نیست (CHROME_PATH یا WeasyPrint را تنظیم کنید).'); process.exit(1); }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, pdf);
  fs.writeFileSync(path.join(ROOT, 'docs', 'bale-guide.source.html'), html.replace(/data:[a-z\/+-]+;base64,[A-Za-z0-9+\/=]+/g, 'data:…'));
  console.log('✅', OUT, (pdf.length / 1024).toFixed(0) + ' KB');
  process.exit(0);
})();
