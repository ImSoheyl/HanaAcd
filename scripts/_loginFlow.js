/**
 * ورودِ تست‌ها مثلِ کاربرِ واقعی: اگر حساب MustChangePassword دارد (مؤسسِ تازه‌ساخته، مدیر/معلم/ولیِ جدید)،
 * سرور تا تغییرِ رمز فقط /api/auth/* را باز می‌گذارد؛ پس اول رمز عوض می‌شود و دوباره وارد می‌شویم.
 * post(path, body, token) باید JSON برگرداند؛ path با یا بدونِ پیشوندِ /api پذیرفته می‌شود.
 */
const changed = {};
async function loginFlow(post, username, password) {
  const norm = (p) => (p.startsWith('/api/') ? p : `/api/${p.replace(/^\//, '')}`);
  const pw = changed[username] || password;
  let r = await post(norm('auth/login'), { username, password: pw });
  if (r && r.success && r.mustChangePassword) {
    const np = `${password}-Changed1`;
    await post(norm('auth/change-password'), { oldPassword: pw, newPassword: np }, r.token);
    changed[username] = np;
    r = await post(norm('auth/login'), { username, password: np });
  }
  return r;
}
module.exports = { loginFlow };
