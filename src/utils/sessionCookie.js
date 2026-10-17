/**
 * کوکیِ نشست (hana_sid): HttpOnly + SameSite=Strict. توکنِ نشست دیگر در localStorage نگهداری نمی‌شود؛ پس XSS نمی‌تواند آن را بخواند/بدزدد.
 * محافظت در برابر CSRF: (۱) SameSite=Strict، (۲) هر درخواستِ تغییردهنده با کوکی باید هدرِ سفارشیِ X-Hana-CSRF داشته باشد (فرم/تصویرِ سایتِ دیگر
 * نمی‌تواند هدرِ سفارشی بفرستد و XHR/fetchِ cross-origin هم preflight می‌خواهد که CORS آن را رد می‌کند)، (۳) اگر Origin ارسال شده باید هم‌میزبان باشد.
 * کلاینت‌های غیرمرورگری (تست/اسکریپت) همچنان می‌توانند با Authorization: Bearer کار کنند (بدونِ نیاز به CSRF چون مرورگر آن را خودکار نمی‌فرستد).
 */
const COOKIE = 'hana_sid';
const LEGACY_MEDIA = 'hana_media';

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((p) => {
    const i = p.indexOf('='); if (i < 1) return;
    const k = p.slice(0, i).trim(); if (!k || k in out) return;
    try { out[k] = decodeURIComponent(p.slice(i + 1).trim()); } catch (e) { /* ignore */ }
  });
  return out;
}
function cookieToken(headerOrReq) {
  const h = typeof headerOrReq === 'string' ? headerOrReq : (headerOrReq && headerOrReq.headers && headerOrReq.headers.cookie) || '';
  const c = parseCookies(h); return c[COOKIE] || c[LEGACY_MEDIA] || '';
}
function setSessionCookie(req, res, token, maxAgeMs) {
  res.append('Set-Cookie', `${COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${Math.floor(maxAgeMs / 1000)}; HttpOnly; SameSite=Strict${req.secure ? '; Secure' : ''}`);
}
function clearSessionCookie(res) {
  res.append('Set-Cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict`);
  res.append('Set-Cookie', `${LEGACY_MEDIA}=; Path=/uploads; Max-Age=0; HttpOnly; SameSite=Lax`);
}
/** Origin (اگر هست) باید با Host یکی باشد */
function sameOrigin(headers) {
  const o = headers.origin; if (!o) return true;
  try { return new URL(o).host === headers.host; } catch (e) { return false; }
}
module.exports = { COOKIE, parseCookies, cookieToken, setSessionCookie, clearSessionCookie, sameOrigin };
