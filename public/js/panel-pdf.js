/* ==========================================================================
 *  panel-pdf.js — نقطه‌ی واحدِ «تحویلِ سند» در کلِ برنامه (قرارداد، کارنامه‌ی
 *  رشد، رضایت‌نامه، صورت‌حساب و ...).
 *
 *  خروجیِ همه‌ی اندپوینت‌های PDF همیشه به‌شکلِ { filename, mime, base64|null, html } است:
 *   • اگر سرور PDFِ واقعی ساخته باشد (base64 پر است) → مستقیم با blob دانلود می‌شود.
 *   • اگر سرور موتورِ PDF نداشته باشد (فقط html) → سند در یک iframeِ مخفی باز و با
 *     «موتورِ چاپِ خودِ مرورگر» چاپ می‌شود (کاربر «ذخیره به‌عنوانِ PDF» را می‌زند).
 *
 *  چرا دیگر html2pdf.js / html2canvas نیست؟ این کتابخانه از صفحه «عکس» می‌گیرد و
 *  فارسیِ راست‌به‌چپ را خراب می‌کند: سند از سمتِ چپ بریده می‌شد، نقطه و دونقطه و ویرگول
 *  جابه‌جا می‌شدند، فونت‌ها Helvetica می‌شدند و متن قابلِ انتخاب/جستجو نبود. چاپِ
 *  مرورگر PDFِ برداری با فونتِ درست، RTL درست و @pageِ خودِ سند می‌سازد.
 *  (window.open هم عمداً استفاده نمی‌شود؛ بعد از await مسدود می‌شد.)
 * ========================================================================== */
(function () {
  'use strict';

  function b64ToBlob(b64, mime) {
    var bin = atob(b64), len = bin.length, arr = new Uint8Array(len);
    for (var i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime || 'application/pdf' });
  }

  function saveBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }

  function safeName(filename) {
    return String(filename || 'document.pdf').replace(/\.(html?)$/i, '.pdf');
  }

  /**
   * چاپِ HTMLِ خودبسنده (فونت‌ها به‌صورت base64 داخلِ خودش) با موتورِ چاپِ مرورگر، در یک iframeِ
   * مخفی و هم‌مبدأ (srcdoc) — بدونِ پاپ‌آپ و بدونِ تبِ جدید.
   * نکته: onload و srcdoc باید *قبل* از اتصالِ iframe به DOM ست شوند؛ وگرنه ناوبریِ اولیه‌ی
   * about:blank با loadِ واقعیِ srcdoc مسابقه می‌دهد و سندِ خالی چاپ می‌شود.
   */
  function printHtmlAsPdf(html, filename) {
    return new Promise(function (resolve, reject) {
      var iframe = document.createElement('iframe');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:794px;height:1123px;border:0;opacity:0;pointer-events:none;';
      var title = String(filename || 'document').replace(/\.pdf$/i, '');
      var settled = false, printed = false;
      var cleanup = function () { if (iframe.parentNode) iframe.remove(); };
      var timer = setTimeout(function () {
        if (settled) return; settled = true; cleanup();
        reject(new Error('بارگذاریِ محتوای سند برای چاپ خیلی طول کشید.'));
      }, 20000);

      iframe.onload = function () {
        if (printed || settled) return;
        var win = iframe.contentWindow, doc = iframe.contentDocument;
        if (!win || !doc || !doc.body || (doc.URL === 'about:blank' && !doc.body.hasChildNodes())) return; // about:blankِ اولیه را رد کن
        printed = true;
        clearTimeout(timer);
        try { doc.title = title; } catch (e) { /* نام پیشنهادیِ فایل در پنجره‌ی چاپ */ }
        var wait = function (p, ms) { return Promise.race([p, new Promise(function (r) { setTimeout(r, ms); })]); };
        var fontsReady = (doc.fonts && doc.fonts.ready) ? doc.fonts.ready.catch(function () {}) : Promise.resolve();
        var imgs = Array.prototype.slice.call(doc.images || []).filter(function (im) { return !im.complete; })
          .map(function (im) { return new Promise(function (r) { im.onload = im.onerror = r; }); });
        wait(Promise.all([fontsReady].concat(imgs)), 4000)
          .then(function () { return new Promise(function (r) { setTimeout(r, 120); }); }) // یک چرخه‌ی رندر
          .then(function () {
            try {
              win.addEventListener('afterprint', function () { setTimeout(cleanup, 500); });
              setTimeout(cleanup, 5 * 60 * 1000); // اگر afterprint نیامد (بعضی مرورگرها)
              win.focus();
              win.print();
              settled = true; resolve();
            } catch (e) { settled = true; cleanup(); reject(e); }
          });
      };
      // اسکریپت‌های چاپِ خودکار (که سرور برای حالتِ fallback اضافه می‌کند) لازم نیستند؛ خودمان چاپ می‌کنیم
      iframe.srcdoc = String(html || '').replace(/<script[\s\S]*?<\/script>/gi, '');
      document.body.appendChild(iframe);
    });
  }

  /**
   * نقطه‌ی واحدِ تحویلِ سند به کاربر. doc = { filename, mime, base64|null, html }
   * گزینه‌ها: { toast: function(msg, type) }
   * خروجی: Promise که همیشه resolve می‌شود (خطاها را خودش با toast نشان می‌دهد).
   */
  function deliver(doc, opts) {
    opts = opts || {};
    var toast = opts.toast || (window.HanaPanel && window.HanaPanel.toast) || function () {};
    if (!doc) { toast('سندی دریافت نشد.', 'error'); return Promise.resolve(); }

    if (doc.base64) {
      try {
        saveBlob(b64ToBlob(doc.base64, doc.mime || 'application/pdf'), safeName(doc.filename));
        toast('PDF آماده شد و دانلود شد.', 'success');
      } catch (err) {
        toast('خطا در دانلودِ فایل: ' + err.message, 'error');
      }
      return Promise.resolve();
    }

    if (doc.html) {
      toast('در حالِ آماده‌سازیِ سند…', 'success');
      return printHtmlAsPdf(doc.html, safeName(doc.filename)).then(function () {
        toast('پنجره‌ی چاپ باز شد؛ مقصد را «ذخیره به‌عنوانِ PDF» (Save as PDF) بگذارید.', 'success');
      }).catch(function (err) {
        // آخرین راهِ چاره: خودِ HTML را دانلود کن تا کاربر دستی چاپ/ذخیره کند.
        try {
          saveBlob(new Blob([doc.html], { type: 'text/html;charset=utf-8' }), safeName(doc.filename).replace(/\.pdf$/i, '.html'));
          toast('چاپِ خودکار ممکن نشد؛ نسخه‌ی HTML دانلود شد — با مرورگر باز و «چاپ ← ذخیره به‌عنوانِ PDF» کنید.', 'error');
        } catch (err2) {
          toast('دانلود ناموفق بود: ' + (err && err.message ? err.message : 'خطای نامشخص'), 'error');
        }
      });
    }

    toast('محتوای سند خالی است.', 'error');
    return Promise.resolve();
  }

  window.HanaPDF = { deliver: deliver, b64ToBlob: b64ToBlob, saveBlob: saveBlob };
})();
