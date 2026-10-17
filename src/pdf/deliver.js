/**
 * تحویلِ سند به کلاینت.
 * خروجی همیشه: { filename, html, base64?, mime }
 *  - اگر موتورِ PDF در دسترس بود: base64 (PDF واقعی) + html
 *  - وگرنه: فقط html با اسکریپتِ چاپِ خودکار (کلاینت در تبِ جدید باز می‌کند)
 */
const { renderPdf } = require('./engine');
const { inlineLocalImages } = require('./inline');

const PRINT_SNIPPET = '<script>window.addEventListener("load",function(){setTimeout(function(){try{window.print()}catch(e){}},400)})</script>';

async function deliverDocument(html, filename, opts) {
  html = await inlineLocalImages(html); // امضا/مهر/عکس‌ها data-URI شوند؛ وگرنه موتورِ PDF آن‌ها را خالی می‌کند
  // opts.fast → بدونِ موتورِ PDF (فقط HTMLِ چاپی) — برای مسیرهایی که نباید هیچ‌وقت معطل شوند (مثل ثبتِ دانش‌آموز)
  const pdf = (opts && opts.fast) ? null : await renderPdf(html);
  const baseName = String(filename || 'document').replace(/\.(pdf|html)$/i, '');
  if (pdf) return { filename: `${baseName}.pdf`, mime: 'application/pdf', base64: pdf.toString('base64'), html };
  return { filename: `${baseName}.pdf`, mime: 'text/html', base64: null, html: html.replace('</body>', `${PRINT_SNIPPET}</body>`), printFallback: true };
}

module.exports = { deliverDocument };
