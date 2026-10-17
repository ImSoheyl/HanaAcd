/**
 * قالبِ «قراردادِ یکپارچه‌ی ثبت‌نام» — نسخه‌ی بازطراحی‌شده: مینیمال، حرفه‌ای،
 * پس‌زمینه‌ی سفید، فونتِ وزیرمتن، justify راست‌به‌چپ، مناسبِ چاپِ رنگی و
 * سیاه‌وسفید هر دو، اندازه‌ی A4.
 *
 * ⚠️ رفعِ باگِ اصلی: نسخه‌ی قبلی، عناصرِ صفحه‌ی «اطلاعاتِ دسترسی» (کارتِ
 * کاربری/رمز، لینکِ ورود، یادداشتِ محرمانگی) را با الگویِ `max-width` +
 * `margin:0 auto` وسط‌چین می‌کرد. این الگو زیرِ موتورهایِ HTML→PDF (به‌خصوص
 * fallback هایِ ضعیف‌تر مثلِ wkhtmltopdf، و حتی برخی نسخه‌های headless
 * chromium) در حالتِ RTL به‌درستی resolve نمی‌شود و باعث می‌شود جعبه از
 * وسط به‌سمتِ راست/چپ سُر بخورد و از لبه‌ی صفحه بیرون بزند — همان چیزی که
 * در PDF خراب دیده می‌شد. راه‌حل: یک والدِ `text-align:center` +
 * `display:inline-block` با `width` صریح (نه فقط max-width) رویِ خودِ
 * جعبه‌ها؛ این ترکیب در همه‌ی موتورها robust است.
 */
/* eslint-disable */
const { INSTITUTION_NAME, escapeHtml, toPersianDigits, formatToman, getFontFaceCss } = require('./helpers');

/** CSS مستقلِ قراردادهای PDF — مینیمال، سفید، وزیرمتن */
function getContractPdfCss_() {
  return '' +
    '*{box-sizing:border-box;}' +
    'html,body{background:#fff;}' +
    'body{margin:0;padding:0;direction:rtl;text-align:right;' +
      'font-family:"Vazirmatn",Tahoma,sans-serif;color:#232230;font-size:10.6px;line-height:1.72;}' +
    'b,strong{font-weight:700;}' +

    '.ctr-header{display:flex;justify-content:space-between;align-items:flex-end;' +
      'border-bottom:1.6px solid #2f2a4a;padding-bottom:8px;margin-bottom:0;}' +
    '.ctr-kicker{display:inline-block;font-size:8.3px;font-weight:700;color:#8a6a1f;' +
      'border:1px solid #dcc78f;border-radius:3px;padding:2px 8px;margin-bottom:7px;letter-spacing:.3px;}' +
    '.ctr-title{font-size:18.5px;font-weight:700;color:#2f2a4a;margin:0 0 3px;}' +
    '.ctr-sub{font-size:9.6px;color:#7a7788;margin:0;}' +
    '.ctr-header-left{text-align:left;font-size:8.6px;color:#7a7788;line-height:1.9;min-width:150px;}' +
    '.ctr-header-left b{color:#2f2a4a;font-weight:700;}' +
    '.ctr-gold-rule{height:2px;background:#b8903f;width:100%;margin:0 0 12px;}' +

    '.ctr-parties{width:100%;border-collapse:collapse;margin-bottom:11px;table-layout:fixed;}' +
    '.ctr-parties td{width:50%;vertical-align:top;border:1px solid #e4e2ee;padding:8px 12px;}' +
    '.ctr-parties td:first-child{border-left:none;}' +
    '.ctr-party-h{font-size:10.6px;font-weight:700;color:#2f2a4a;margin:0 0 5px;padding-bottom:4px;' +
      'border-bottom:1px solid #eeecf5;}' +
    '.ctr-party-row{display:flex;justify-content:space-between;gap:6px;font-size:9.7px;margin-bottom:2.5px;}' +
    '.ctr-party-row span{color:#8a8798;}' +
    '.ctr-party-row b{font-weight:700;color:#232230;}' +

    '.ctr-intro{font-size:9.9px;color:#3a3945;background:#faf9fc;border-right:2.5px solid #b8903f;' +
      'padding:7px 11px;margin-bottom:10px;text-align:justify;text-align-last:right;}' +

    '.ctr-article{margin-bottom:6px;break-inside:avoid-page;}' +
    '.ctr-article h3{font-size:11px;font-weight:700;margin:0 0 3px;color:#232230;' +
      'display:flex;align-items:center;gap:6px;}' +
    '.ctr-article h3 .num{flex-shrink:0;width:16px;height:16px;border-radius:50%;border:1.3px solid #2f2a4a;' +
      'color:#2f2a4a;font-size:8.6px;font-weight:700;display:flex;align-items:center;justify-content:center;}' +
    '.ctr-article p,.ctr-article li{font-size:9.9px;color:#3a3945;margin:0 0 2px;' +
      'text-align:justify;text-align-last:right;}' +
    '.ctr-article ol,.ctr-article ul{margin:2px 0 2px;padding-right:16px;}' +

    '.ctr-amount-box{display:flex;justify-content:space-between;align-items:center;background:#faf9fc;' +
      'border:1px solid #e4e2ee;border-radius:4px;padding:7px 13px;margin:5px 0 6px;}' +
    '.ctr-amount-box span{font-size:10px;color:#4a4560;font-weight:700;}' +
    '.ctr-amount-box b{font-size:13.5px;color:#2f2a4a;}' +

    '.ctr-closing{font-size:10px;font-weight:700;color:#2f2a4a;text-align:center;background:#faf9fc;' +
      'border:1px dashed #cfc9e6;border-radius:6px;padding:8px 14px;margin:9px 0 3px;line-height:1.7;}' +

    '.ctr-sign-wrap{break-inside:avoid-page;}' +
    '.ctr-sign-label{display:flex;align-items:center;gap:8px;margin:12px 0 8px;}' +
    '.ctr-sign-label .dash{flex:1;height:1px;background:#e4e2ee;}' +
    '.ctr-sign-label span{font-size:9px;font-weight:700;color:#8a6a1f;border:1px solid #dcc78f;' +
      'border-radius:3px;padding:2px 9px;}' +
    '.ctr-sign-note{font-size:8.8px;color:#5b5972;background:#faf9fc;border:1px solid #eeecf5;border-radius:6px;' +
      'padding:7px 11px;margin:0 0 9px;line-height:1.7;text-align:justify;text-align-last:right;}' +
    '.ctr-sign-note b{color:#2f2a4a;}' +
    '.ctr-sign-row{display:flex;justify-content:space-between;gap:16px;break-inside:avoid-page;}' +
    '.ctr-sign-box{flex:1;text-align:center;border:1.3px solid #e4e2ee;border-radius:8px;padding:12px 10px 10px;}' +
    '.ctr-sign-box .top-rule{height:2px;width:56px;background:#2f2a4a;margin:0 auto 10px;}' +
    '.ctr-sign-slot{height:46px;display:flex;align-items:center;justify-content:center;margin-bottom:6px;}' +
    '.ctr-sig-img{max-width:170px;max-height:44px;object-fit:contain;}' +
    '.ctr-sign-box .line{border-top:1.2px solid #d6d3e4;margin-top:6px;padding-top:6px;font-size:10px;' +
      'font-weight:700;color:#2f2a4a;}' +
    '.ctr-sign-name{display:block;font-size:9.4px;font-weight:400;color:#3a3945;margin-top:2px;}' +
    '.ctr-sign-date{display:inline-block;font-size:8.4px;font-weight:700;color:#2c6e46;background:#e9f5ee;' +
      'border:1px solid #bfe3cf;border-radius:999px;padding:2px 10px;margin-top:6px;}' +
    '.ctr-sign-pending{display:inline-block;font-size:8.6px;font-weight:700;color:#a3711f;background:#fbf3df;' +
      'border:1px solid #eeddb3;border-radius:999px;padding:2px 10px;margin-top:6px;}' +

    '.ctr-legal-note{margin-top:10px;font-size:8px;color:#a3a1ac;border-top:1px dashed #eeecf5;padding-top:5px;}' +
    '.ctr-footer{margin-top:5px;font-size:8.3px;color:#a3a1ac;text-align:center;}' +

    '.ctr-page-break{break-before:page;page-break-before:always;padding-top:2mm;}' +
    '.ctr-cred-hero{text-align:center;margin-bottom:18px;}' +
    '.ctr-cred-hero .ico{width:44px;height:44px;margin:0 auto 9px;border-radius:12px;border:1.4px solid #2f2a4a;' +
      'color:#2f2a4a;display:flex;align-items:center;justify-content:center;font-size:19px;}' +
    '.ctr-cred-hero h2{font-size:14.5px;margin:0 0 4px;color:#2f2a4a;}' +
    '.ctr-cred-hero p{font-size:9.6px;color:#7a7788;margin:0;}' +
    '.ctr-cred-center{text-align:center;}' +
    '.ctr-cred-card{display:inline-block;width:340px;text-align:right;margin:0 0 14px;' +
      'border:1.4px solid #2f2a4a;border-radius:10px;padding:16px 20px;}' +
    '.ctr-cred-line{display:flex;justify-content:space-between;align-items:center;padding:9px 0;' +
      'border-bottom:1px dashed #e4e2ee;}' +
    '.ctr-cred-line:last-child{border-bottom:none;}' +
    '.ctr-cred-line span{font-size:9.6px;color:#7a7788;}' +
    '.ctr-cred-code{font-family:"Vazirmatn";font-size:12.5px;font-weight:700;color:#2f2a4a;letter-spacing:1.5px;' +
      'background:#faf9fc;border:1px solid #e4e2ee;border-radius:5px;padding:4px 11px;}' +
    '.ctr-cred-card-foot{text-align:center;font-size:8px;color:#b3aecb;margin-top:10px;letter-spacing:2px;}' +
    '.ctr-cred-hint{display:inline-block;width:340px;text-align:center;font-size:9px;color:#a3711f;' +
      'background:#fbf3df;border:1px solid #eeddb3;border-radius:6px;padding:6px 11px;margin:9px 0 0;line-height:1.7;}' +
    '.ctr-cred-qr-row{display:flex;align-items:center;justify-content:center;gap:20px;margin:16px 0;}' +
    '.ctr-cred-qr-row img{width:100px;height:100px;border:1px solid #e4e2ee;border-radius:6px;padding:5px;}' +
    '.ctr-cred-qr-row p{font-size:8.8px;color:#7a7788;margin:6px 0 0;max-width:120px;text-align:center;}' +
    '.ctr-cred-link{display:inline-block;width:340px;font-size:9.8px;color:#2f2a4a;text-align:center;' +
      'word-break:break-all;background:#faf9fc;border:1px solid #e4e2ee;border-radius:6px;padding:8px 13px;margin:0 0 12px;}' +
    '.ctr-cred-note{display:inline-block;width:340px;font-size:9.3px;color:#a3711f;background:#fbf3df;' +
      'border:1px solid #eeddb3;border-radius:6px;padding:9px 13px;margin:0;line-height:1.8;text-align:center;}' +

    '.ctr-inst-summary{display:flex;gap:10px;margin-bottom:14px;}' +
    '.ctr-inst-summary div{flex:1;border:1px solid #e4e2ee;border-radius:6px;padding:9px 12px;text-align:center;}' +
    '.ctr-inst-summary span{display:block;font-size:8.8px;color:#7a7788;margin-bottom:3px;}' +
    '.ctr-inst-summary b{font-size:12.5px;color:#2f2a4a;}' +
    '.ctr-inst-table{width:100%;border-collapse:collapse;font-size:9.6px;}' +
    '.ctr-inst-table th{background:#2f2a4a;color:#fff;padding:7px;font-weight:700;}' +
    '.ctr-inst-table td{padding:7px;border-bottom:1px solid #eeecf5;text-align:center;}' +
    '.ctr-inst-table tr:nth-child(even) td{background:#faf9fc;}' +
    '.ctr-inst-status{display:inline-block;font-size:8.2px;font-weight:700;border-radius:999px;padding:2px 9px;' +
      'border:1px solid #cfc9e6;color:#5b5972;}' +
    '.ctr-inst-status-paid{border-color:#bfe3cf;color:#2c6e46;}' +
    '.ctr-inst-status-partial{border-color:#eeddb3;color:#a3711f;}' +
    '.ctr-inst-note{font-size:8.6px;color:#8a8798;margin-top:10px;}' +

    '@page{size:A4;margin:16mm 16mm 14mm;' +
      '@bottom-center{content:"صفحه " counter(page) " از " counter(pages);' +
        'font-family:"Vazirmatn",Tahoma,sans-serif;font-size:8px;color:#9a97a8;}' +
    '}';
}

function buildSignRowHtml_(staff, parentSign) {
  // مهرِ مؤسسه عمداً حذف شده است: فقط امضای نماینده‌ی مؤسسه درج می‌شود (مهر با امضا تداخل پیدا می‌کرد).
  var staffSlot = staff.signatureUrl ? '<img class="ctr-sig-img" src="' + staff.signatureUrl + '">' : '';

  var parentSlot = parentSign && parentSign.url ? '<img class="ctr-sig-img" src="' + parentSign.url + '">' : '';
  var parentCaption = parentSign
    ? '<span class="ctr-sign-date">✓ امضای دیجیتال ثبت‌شده در ' + parentSign.dateLabel + '</span>'
    : '<span class="ctr-sign-pending">⏳ در انتظارِ امضا (دیجیتال از پنلِ اولیا یا دستی روی نسخه‌ی چاپی)</span>';

  return '' +
    '<div class="ctr-sign-wrap">' +
      '<div class="ctr-sign-label"><span>امضای طرفین</span><div class="dash"></div></div>' +
      '<p class="ctr-sign-note">این قرارداد به هر دو روشِ زیر قابلِ امضاست و هر دو، به‌طورِ کامل و یکسان، دارایِ اعتبارِ قانونی و لازم‌الاجرا هستند: <b>۱)</b> امضایِ دستی با خودکار روی نسخه‌ی چاپ‌شده، یا <b>۲)</b> امضایِ دیجیتال از طریقِ حسابِ کاربریِ محافظت‌شده با رمزِ عبورِ شخصیِ ولی در «پنلِ اولیا ← قراردادها». طرف دوم با انتخابِ هرکدام، امکانِ انکارِ بعدیِ آن را صرفاً به‌استنادِ روشِ امضا نخواهد داشت.</p>' +
      '<div class="ctr-sign-row">' +
        '<div class="ctr-sign-box">' +
          '<div class="top-rule"></div>' +
          '<div class="ctr-sign-slot">' + staffSlot + '</div>' +
          '<div class="line">امضای نماینده‌ی مؤسسه<span class="ctr-sign-name">' + escapeHtml(staff.name || '—') + '</span></div>' +
        '</div>' +
        '<div class="ctr-sign-box">' +
          '<div class="top-rule"></div>' +
          '<div class="ctr-sign-slot">' + parentSlot + '</div>' +
          '<div class="line">امضایِ ولیِ دانش‌آموز (دستی یا دیجیتال)' + parentCaption + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
}

function buildCredentialsPageHtml_(data) {
  var hasPassword = data.credentials && data.credentials.password;
  var username = data.credentials ? data.credentials.username : '—';

  var passwordCode = hasPassword ? String(data.credentials.password) : '••••‑••••‑••••';
  var passwordLine = '<div class="ctr-cred-line"><span>رمزِ عبور</span><span class="ctr-cred-code">' + escapeHtml(passwordCode) + '</span></div>';
  var passwordCaption = hasPassword
    ? 'این کد فقط همین یک‌بار صادر شده — پس از اولین ورود از «تنظیمات» تغییرش دهید.'
    : 'این حساب پیش‌تر برایِ خانواده صادر شده؛ رمزِ فعلی تغییر نکرده است.';

  var cardHtml = '' +
    '<div class="ctr-cred-center"><div class="ctr-cred-card">' +
      '<div class="ctr-cred-line"><span>نامِ کاربری</span><span class="ctr-cred-code">' + escapeHtml(username) + '</span></div>' +
      passwordLine +
      '<div class="ctr-cred-card-foot">SECURE ACCESS TOKEN</div>' +
    '</div></div>' +
    '<div class="ctr-cred-center"><div class="ctr-cred-hint">' + escapeHtml(passwordCaption) + '</div></div>';

  var qrHtml = data.qrDataUri
    ? '<div class="ctr-cred-qr-row"><div style="text-align:center;"><img src="' + data.qrDataUri + '" alt="QR"><p>اسکن برای ورودِ سریع به سامانه</p></div></div>'
    : '';

  var note = '🔒 این صفحه، همراه با اطلاعاتِ ورود، شخصی و محرمانه است؛ لطفاً آن را جدا نگه دارید و در اختیارِ فردِ دیگری قرار ندهید.';

  return '' +
    '<div class="ctr-page-break">' +
      '<div class="ctr-cred-hero">' +
        '<div class="ico">🔐</div>' +
        '<h2>اطلاعاتِ کاربری و نحوه‌ی دسترسی به سامانه</h2>' +
        '<p>با این مشخصات وارد پنلِ اولیا شوید و وضعیتِ شهریه، گزارش‌ها و قراردادهایِ فرزندتان را دنبال کنید.</p>' +
      '</div>' +
      cardHtml +
      qrHtml +
      '<div class="ctr-cred-center"><div class="ctr-cred-link">لینکِ ورود به سامانه: ' + escapeHtml(data.systemUrl || '—') + '</div></div>' +
      '<div class="ctr-cred-center"><div class="ctr-cred-note">' + note + '</div></div>' +
    '</div>';
}

function buildUnifiedContractHtml_(data) {
  var amountLabel = formatToman(data.tuitionAmount);

  var inner = '' +
    '<div class="ctr-header">' +
      '<div>' +
        '<span class="ctr-kicker">سندِ رسمی و لازم‌الاجرا</span>' +
        '<h1 class="ctr-title">قراردادِ یکپارچه‌ی ثبت‌نام — ' + INSTITUTION_NAME + '</h1>' +
        '<p class="ctr-sub">شرایطِ عمومی، مالی، ایمنی و آموزشیِ ثبت‌نام — سالِ تحصیلیِ جاری</p>' +
      '</div>' +
      '<div class="ctr-header-left">' +
        'شماره قرارداد: <b>' + toPersianDigits(data.contractCode) + '</b><br>' +
        'تاریخ تنظیم: <b>' + data.contractDate + '</b><br>' +
        'ساختار سند: قرارداد + دسترسی + اقساط' +
      '</div>' +
    '</div>' +
    '<div class="ctr-gold-rule"></div>' +

    '<table class="ctr-parties"><tr>' +
      '<td>' +
        '<p class="ctr-party-h">طرف دوم (ولیِ دانش‌آموز)</p>' +
        '<div class="ctr-party-row"><span>دانش‌آموز:</span><b>' + escapeHtml(data.studentName) + ' — ' + escapeHtml(data.className) + '</b></div>' +
        '<div class="ctr-party-row"><span>نام ولی:</span><b>' + escapeHtml(data.parentName) + '</b></div>' +
        '<div class="ctr-party-row"><span>کد ملی / تماس:</span><b>' + toPersianDigits(data.parentNationalId) + ' — ' + toPersianDigits(data.parentPhone) + '</b></div>' +
      '</td>' +
      '<td>' +
        '<p class="ctr-party-h">طرف اول (مؤسسه)</p>' +
        '<div class="ctr-party-row"><span>نام مؤسسه:</span><b>' + INSTITUTION_NAME + '</b></div>' +
        '<div class="ctr-party-row"><span>نماینده / تنظیم‌کننده:</span><b>' + escapeHtml(data.preparedByName || '—') + '</b></div>' +
      '</td>' +
    '</tr></table>' +

    '<p class="ctr-intro">این سند، مطابقِ اصولِ کلیِ حاکم بر قراردادها، میانِ طرفینِ زیر منعقد می‌شود. با امضای آن (دستی یا دیجیتال)، طرف دوم اقرار می‌کند مفادِ زیر را پیش از امضا کاملاً مطالعه کرده، پذیرفته و متعهد به اجرای آن است؛ این قرارداد از تاریخِ تنظیم، برای طرفین و برای سالِ تحصیلیِ جاری لازم‌الاجراست.</p>' +

    '<div class="ctr-article"><h3><span class="num">۱</span>ماده ۱ — طرفین، موضوع و مدت</h3>' +
      '<p>موضوعِ این قرارداد، ثبت‌نام، نگهداری و آموزشِ دانش‌آموزِ <b>' + escapeHtml(data.studentName) + '</b> (کد ملی: ' + toPersianDigits(data.studentNationalId) + ')، کلاسِ «' + escapeHtml(data.className) + '»، توسطِ ' + INSTITUTION_NAME + ' و بر عهده‌گیریِ تعهدِ پرداختِ شهریه توسطِ ولی/سرپرستِ قانونی (طرف دوم) است. اعتبار برای سالِ تحصیلیِ جاری بوده و تمدید، منوطِ به ثبتِ شهریه و توافقِ مجددِ طرفین از طریقِ سامانه است.</p></div>' +

    '<div class="ctr-article"><h3><span class="num">۲</span>ماده ۲ — تعهداتِ مؤسسه</h3>' +
      '<ol>' +
        '<li>ارائه‌ی آموزشِ متناسب با سنِ کودک توسطِ مربیانِ واجدِ شرایط، و رعایتِ اصولِ ایمنی و بهداشتِ فردی/محیطی.</li>' +
        '<li>اطلاع‌رسانیِ به‌موقع درباره‌ی وضعیتِ جسمی، رفتاری و آموزشیِ کودک از طریقِ سامانه؛ نگهداریِ اطلاعاتِ خانواده مطابقِ ضوابطِ محرمانگیِ ماده‌ی ۸.</li>' +
        '<li>مسئولیتِ مؤسسه محدود به مواردِ ناشی از قصورِ اثبات‌شده‌ی کارکنان است و فراتر از استانداردهایِ متعارفِ مراقبتِ کودک نیست.</li>' +
      '</ol></div>' +

    '<div class="ctr-article"><h3><span class="num">۳</span>ماده ۳ — تعهدات و اقراراتِ ولی</h3>' +
      '<ol>' +
        '<li>حضور و تحویل/تحویل‌گیریِ به‌موقعِ کودک طبقِ ساعاتِ اعلامی؛ صحت و کاملیِ اطلاعاتِ ارائه‌شده (پزشکی، حساسیت‌ها، تماسِ اضطراری) را اقرار می‌کند و مسئولیتِ کتمان یا نادرستیِ آن بر عهده‌ی اوست.</li>' +
        '<li>اطلاع‌رسانیِ فوریِ بیماریِ واگیردار یا تغییرِ وضعیتِ خاصِ کودک، پرداختِ به‌موقعِ شهریه طبقِ مواد ۴ و ۵، و رعایتِ مقرراتِ عمومیِ مؤسسه.</li>' +
      '</ol></div>' +

    '<div class="ctr-article"><h3><span class="num">۴</span>ماده ۴ — شهریه و نحوه‌ی پرداخت</h3>' +
      '<div class="ctr-amount-box"><span>' + escapeHtml(data.tuitionTitle) + '</span><b>' + amountLabel + '</b></div>' +
      '<p>مبلغِ فوق شاملِ آموزش، نگهداریِ روزانه و خدماتِ استانداردِ اعلامیِ مؤسسه است؛ هزینه‌ی جانبیِ اختیاری (اردو، فوق‌برنامه) جداگانه و پس از تاییدِ ولی از طریقِ سامانه اعمال می‌شود. در صورتِ پرداختِ اقساطی، جدولِ دقیقِ اقساط و سررسیدِ هرکدام، پس از این متن، در صفحه‌ای مستقل («جدولِ اقساط») پیوستِ همین سند آمده و از طریقِ «پنلِ اولیا ← شهریه و پرداخت‌ها» نیز همیشه قابلِ مشاهده است؛ عدمِ مشاهده یا عدمِ دریافتِ یادآوری، رافعِ تعهدِ پرداخت در سررسید نیست. مسئولیتِ پیگیریِ وضعیتِ مالی بر عهده‌ی ولی است.</p></div>' +

    '<div class="ctr-article"><h3><span class="num">۵</span>ماده ۵ — تأخیر در پرداخت و ضمانتِ اجرا</h3>' +
      '<ol>' +
        '<li>عدمِ پرداخت تا <b>۱۵ روز</b> پس از سررسیدِ اعلامی، تأخیر تلقی شده و مؤسسه ضمنِ اطلاع‌رسانیِ سامانه‌ای، مجاز به پیگیریِ مطالبات از طرقِ قانونی است.</li>' +
        '<li>در صورتِ تأخیرِ بیش از <b>۳۰ روز</b> و عدمِ پاسخ به اخطارها، مؤسسه حق دارد خدماتِ غیرِآموزشی (آلبوم، پیام‌رسانی، گزارش) را تا تسویه موقتاً محدود کند؛ این امر فسخِ یک‌جانبه تلقی نمی‌شود و بدهی کماکان قابلِ‌مطالبه است. هزینه‌ی پیگیریِ حقوقیِ احتمالی بر عهده‌ی ولی است.</li>' +
      '</ol></div>' +

    '<div class="ctr-article"><h3><span class="num">۶</span>ماده ۶ — بهداشت، ایمنی و غیبت</h3>' +
      '<p>در صورتِ علائمِ بیماریِ واگیردار، ولی از فرستادنِ کودک تا بهبودیِ کامل خودداری می‌کند و مؤسسه می‌تواند تحویلِ فوری را درخواست کند. غیبتِ کودک به هر دلیل، موجبِ کسر/استردادِ شهریه نمی‌شود مگر در تعطیلیِ رسمی و کاملِ مؤسسه، که نحوه‌ی جبرانِ آن از طریقِ سامانه اعلام می‌شود. در صورتِ رفتارِ پرخطرِ مکرر پس از اخطارِ کتبی، مؤسسه حقِ تعلیق/لغوِ ثبت‌نام را محفوظ می‌دارد.</p></div>' +

    '<div class="ctr-article"><h3><span class="num">۷</span>ماده ۷ — انصراف، فسخ و استردادِ وجه</h3>' +
      '<p>اعلامِ انصراف باید کتباً یا از طریقِ سامانه، حداقل ۱۵ روز پیش از تاریخِ مدنظر اعلام شود. هزینه‌ی خدماتِ ارائه‌شده تا آن تاریخ غیرقابلِ‌استرداد است؛ استردادِ بخشِ استفاده‌نشده‌ی دوره‌های آتیِ پرداخت‌شده، طبقِ آیین‌نامه‌ی داخلی و حداکثر ظرفِ ۳۰ روزِ کاری انجام می‌شود. در موردِ فسخ به‌دلیلِ تخلفِ ولی/دانش‌آموز یا تأخیرِ پرداختِ موضوعِ ماده‌ی ۵، مؤسسه تعهدی به استردادِ شهریه‌ی دوره‌ی جاری ندارد.</p></div>' +

    '<div class="ctr-article"><h3><span class="num">۸</span>ماده ۸ — رضایتِ رسانه‌ای و محرمانگی</h3>' +
      '<p>ولی با ثبت و انتشارِ تصاویر/ویدیویِ فعالیت‌های کودک صرفاً در فضاهایِ رسمیِ مؤسسه موافقت می‌کند؛ این رضایت هر زمان با اعلامِ کتبی/سامانه‌ای قابلِ بازپس‌گیری است (بدونِ اثرِ گذشته‌نگر). اطلاعاتِ شخصیِ خانواده صرفاً برایِ اهدافِ آموزشی/اداری/ایمنی نگهداری و جز در مواردِ ضروریِ قانونی یا با رضایتِ صریح، در اختیارِ اشخاصِ ثالث قرار نمی‌گیرد؛ ولی نیز متعهد به عدمِ سوءاستفاده از اطلاعاتِ سایرِ خانواده‌ها می‌شود.</p></div>' +

    '<div class="ctr-article"><h3><span class="num">۹</span>ماده ۹ — تغییراتِ آیین‌نامه، شهریه و فورس‌ماژور</h3>' +
      '<p>تغییرِ شهریه‌ی دوره‌های آتی حداقل ۳۰ روز پیش، و تغییرِ آیین‌نامه‌های غیرِمالی با اطلاعِ قبلی، از طریقِ سامانه اعلام می‌شود؛ ادامه‌ی استفاده پس از اطلاع‌رسانی، پذیرشِ تلقی می‌گردد. در مواردِ خارج از اراده‌ی طرفین (بلایایِ طبیعی، بحرانِ بهداشتِ عمومی، دستورِ مراجعِ رسمی)، مؤسسه مسئولیتی در قبالِ وقفه‌ی خدمات ندارد و نحوه‌ی جبران، در صورتِ امکان، متعاقباً اعلام می‌شود.</p></div>' +

    '<div class="ctr-article"><h3><span class="num">۱۰</span>ماده ۱۰ — حلِ اختلاف و اعتبارِ امضا</h3>' +
      '<p>طرفین می‌کوشند اختلافاتِ ناشی از این قرارداد را ابتدا از طریقِ مذاکره حل کنند؛ در صورتِ عدمِ توافق، موضوع قابلِ ارجاع به مراجعِ صالحِ قانونی/قضاییِ محلِ استقرارِ مؤسسه است. این سند به هر دو روشِ <b>امضایِ دستی روی نسخه‌ی چاپی</b> یا <b>امضایِ دیجیتال از حسابِ کاربریِ ولی در سامانه</b> قابلِ‌امضاست و هر دو روش، با اعتبار و اثرِ قانونیِ کاملاً یکسان، برای طرفین لازم‌الاجراست؛ انتخابِ هرکدام از این دو روش، حقِ انکارِ بعدیِ سند را صرفاً به‌دلیلِ نوعِ روشِ امضا از طرفِ امضاکننده سلب می‌کند.</p></div>' +

    '<p class="ctr-closing">این قرارداد در ۱۰ ماده، به‌همراهِ صفحه‌ی اطلاعاتِ دسترسی و جدولِ اقساط، در کمالِ صحت و سلامتِ عقل و اراده، فی‌مابینِ طرفینِ فوق تنظیم و مورد قبولِ هر دو طرف واقع گردید و با درجِ امضا در ردیفِ ذیل، برایِ طرفین، قائم‌مقام و وراثِ قانونیِ ایشان لازم‌الاجراست.</p>' +

    buildSignRowHtml_(data.staff, data.parentSign) +
    buildCredentialsPageHtml_(data) +
    buildInstallmentScheduleInnerHtml_(data) +
    '<div class="ctr-legal-note">این سند بر اساسِ رویه‌های متداولِ قراردادهای آموزشی تنظیم شده است. توصیه می‌شود پیش از استفاده‌ی رسمی و گسترده، توسط مشاورِ حقوقیِ مؤسسه بازبینیِ نهایی شود.</div>' +
    '<div class="ctr-footer">این سند به‌صورت خودکار از سامانه‌ی مدیریت ' + INSTITUTION_NAME + ' تولید شده است — کد پیگیری: ' + toPersianDigits(data.contractCode) + '</div>';

  return '<!DOCTYPE html><html dir="rtl" lang="fa"><head><meta charset="UTF-8">' +
    '<style>' + getFontFaceCss() + getContractPdfCss_() + '</style>' +
    '</head><body>' + inner + '</body></html>';
}

function buildInstallmentScheduleInnerHtml_(data) {
  var schedule = data.installmentSchedule;
  var rows;
  if (schedule && schedule.length) {
    rows = schedule;
  } else {
    rows = [{ seq: 1, title: data.tuitionTitle, amount: data.tuitionAmount, dueDateLabel: 'پرداختِ یک‌جا — بدونِ اقساط', status: null }];
  }

  var totalAmount = 0;
  rows.forEach(function (r) { totalAmount += (Number(r.amount) || 0); });

  var statusLabel = { paid: ['پرداخت‌شده', 'ctr-inst-status-paid'], partial: ['بخشی پرداخت‌شده', 'ctr-inst-status-partial'], unpaid: ['در انتظار', ''] };

  var bodyRows = rows.map(function (r) {
    var st = r.status && statusLabel[r.status] ? statusLabel[r.status] : ['در انتظار', ''];
    var stHtml = '<span class="ctr-inst-status ' + st[1] + '">' + st[0] + '</span>';
    return '<tr><td>' + toPersianDigits(r.seq) + '</td><td style="text-align:right">' + escapeHtml(r.title) + '</td>' +
      '<td>' + formatToman(r.amount) + '</td><td>' + escapeHtml(r.dueDateLabel) + '</td><td>' + stHtml + '</td></tr>';
  }).join('');

  return '' +
    '<div class="ctr-page-break">' +
      '<div class="ctr-sign-label"><span>جدولِ اقساط و سررسیدها</span><div class="dash"></div></div>' +
      '<div class="ctr-inst-summary">' +
        '<div><span>دانش‌آموز</span><b>' + escapeHtml(data.studentName || '—') + '</b></div>' +
        '<div><span>جمعِ کل</span><b>' + formatToman(totalAmount) + '</b></div>' +
        '<div><span>تعدادِ ردیف</span><b>' + toPersianDigits(rows.length) + '</b></div>' +
      '</div>' +
      '<table class="ctr-inst-table"><thead><tr><th>ردیف</th><th>عنوان</th><th>مبلغ</th><th>سررسید</th><th>وضعیت</th></tr></thead><tbody>' +
      bodyRows + '</tbody></table>' +
      '<p class="ctr-inst-note">این جدول در «پنلِ اولیا ← شهریه و پرداخت‌ها ← جدولِ اقساط» همیشه به‌صورتِ زنده و به‌روز نیز قابلِ مشاهده است.</p>' +
    '</div>';
}

module.exports = { getContractPdfCss_, buildSignRowHtml_, buildCredentialsPageHtml_, buildUnifiedContractHtml_, buildInstallmentScheduleInnerHtml_ };
