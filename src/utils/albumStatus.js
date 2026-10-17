/**
 * وضعیتِ انتشارِ عکس‌هایِ آلبوم — یک منبعِ واحد برایِ همه‌یِ مصرف‌کننده‌ها (آلبوم، سایتِ عمومی، کارنامه‌یِ رشد، رسانه‌یِ صفحه‌یِ اول).
 *
 *  Published : منتشرشده؛ برایِ اولیایِ مربوطه دیده می‌شود.
 *  Draft     : پیش‌نویس؛ فقط برایِ صاحبِ عکس و مدیریت.
 *  Pending   : در انتظارِ تأییدِ مدیر/مؤسس.
 *  Archived  : بایگانی؛ از نمایِ اولیا و سایت خارج است ولی پاک نشده (بازگشت‌پذیر).
 *
 * سازگاریِ عقب‌رو: ردیف‌هایِ قدیمی بدونِ ستونِ Status «منتشرشده» حساب می‌شوند.
 */
const ALBUM_STATUSES = ['Published', 'Draft', 'Pending', 'Archived'];

function albumStatus(row) { return row && ALBUM_STATUSES.indexOf(row.Status) !== -1 ? row.Status : 'Published'; }
function isAlbumLive(row) { return albumStatus(row) === 'Published'; }

/** برچسب‌ها: رشته‌یِ جداشده با کاما ↔ آرایه (حداکثر ۸ برچسب، هرکدام ≤ ۲۴ نویسه، بدونِ تکرار) */
function parseTags(str) {
  return String(str || '').split(',').map((t) => t.trim()).filter(Boolean);
}
function cleanTags(input) {
  const arr = Array.isArray(input) ? input : parseTags(input);
  const seen = {}; const out = [];
  arr.forEach((t) => {
    const v = String(t || '').replace(/[,\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (v && !seen[v] && out.length < 8) { seen[v] = 1; out.push(v); }
  });
  return out;
}

module.exports = { ALBUM_STATUSES, albumStatus, isAlbumLive, parseTags, cleanTags };
