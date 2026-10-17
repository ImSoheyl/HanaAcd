/**
 * سطلِ «واگرد» سمتِ سرور. قبلاً کلاینت کلِ ردیفِ حذف‌شده (snapshot) را برای بازگردانی پس می‌فرستاد و سرور آن را عیناً insert می‌کرد؛
 * یعنی هر کاربری می‌توانست ردیفِ دلخواه (مثلاً اطلاعیه‌ی Published با Scope=All، بدونِ تأییدِ مدیر) بسازد.
 * حالا فقط ردیفی که «همین سرور و همین کاربر» تا ۵ دقیقه‌ی پیش حذف کرده برمی‌گردد.
 */
const TTL_MS = 5 * 60 * 1000;
const bin = new Map();
const key = (kind, id, userId) => `${kind}:${id}:${userId}`;
function sweep() { const now = Date.now(); bin.forEach((v, k) => { if (now - v.at > TTL_MS) bin.delete(k); }); }
function put(kind, id, userId, row) { sweep(); bin.set(key(kind, id, userId), { at: Date.now(), row: JSON.parse(JSON.stringify(row)) }); }
function take(kind, id, userId) {
  sweep();
  const k = key(kind, id, userId); const v = bin.get(k);
  if (!v) return null; bin.delete(k); return v.row;
}
module.exports = { put, take };
