const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { io } = require('socket.io-client');

const PORT = 3700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-rt-'));

function nid(base9) { let sum = 0; for (let i = 0; i < 9; i += 1) sum += Number(base9[i]) * (10 - i); const r = sum % 11; return base9 + (r < 2 ? r : 11 - r); }

async function call(p, body, token) {
  const r = await fetch(`${BASE}/api/${p}`, {
    method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: `Bearer ${token}` } : {}),
    body: JSON.stringify(body || {})
  });
  return r.json();
}

(async () => {
  const server = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'), env: Object.assign({}, process.env, { PORT: String(PORT), DB_DRIVER: 'json', DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Preschool@1404' })
  });
  server.stdout.on('data', () => {}); server.stderr.on('data', (d) => process.stderr.write(d));
  await new Promise((res) => setTimeout(res, 2500));

  try {
    const { loginFlow } = require('./_loginFlow');
    const post = (u, b, t) => call(u.replace(/^\/api\//, ''), b, t);
    const founderLogin = await loginFlow(post, 'founder', 'Preschool@1404');
    if (!founderLogin.success) throw new Error('founder login failed: ' + JSON.stringify(founderLogin));
    const founderToken = founderLogin.token, founderId = founderLogin.userId;
    console.log('✅ ورودِ مؤسس موفق');

    const mgrRes = await call('founder/addManager', { fullName: 'مدیر تست', nationalId: nid('111222333') }, founderToken);
    if (!mgrRes.success) throw new Error('addManager failed: ' + JSON.stringify(mgrRes));
    console.log('✅ مدیرِ تست ساخته شد، رمزِ پیش‌فرض:', mgrRes.credentials.password);
    const defaultPw = mgrRes.credentials.password;
    const mgrUsername = mgrRes.credentials.username;

    const mgrLogin = await loginFlow(post, mgrUsername, defaultPw);
    if (!mgrLogin.success) throw new Error('manager login failed: ' + JSON.stringify(mgrLogin));
    const mgrToken = mgrLogin.token, mgrId = mgrLogin.userId;
    console.log('✅ ورودِ مدیر موفق');

    // --- اتصالِ دو سوکت (مؤسس و مدیر) ---
    const sFounder = io(BASE, { path: '/socket.io', auth: { token: founderToken }, transports: ['websocket'] });
    const sManager = io(BASE, { path: '/socket.io', auth: { token: mgrToken }, transports: ['websocket'] });
    await Promise.all([
      new Promise((res, rej) => { sFounder.on('connect', res); sFounder.on('connect_error', rej); }),
      new Promise((res, rej) => { sManager.on('connect', res); sManager.on('connect_error', rej); })
    ]);
    console.log('✅ هر دو سوکت متصل شدند');

    // --- تست: پیامِ زنده ---
    const dmPromise = new Promise((res) => sManager.once('dm:new', res));
    const sendRes = await call('messages/sendDirectMessage', { toUserId: mgrId, body: 'سلام — تستِ زنده' }, founderToken);
    if (!sendRes.success) throw new Error('sendDirectMessage failed: ' + JSON.stringify(sendRes));
    const dmReceived = await Promise.race([dmPromise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout: dm:new never received')), 3000))]);
    console.log('✅ dm:new آنی دریافت شد →', dmReceived.body);

    // --- تست: تایپینگ ---
    const typingPromise = new Promise((res) => sManager.once('typing:update', res));
    sFounder.emit('typing:start', { toUserId: mgrId });
    const typingReceived = await Promise.race([typingPromise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout: typing:update never received')), 3000))]);
    console.log('✅ typing:update دریافت شد →', JSON.stringify(typingReceived));

    // --- تست: دیده‌شدن (read receipt) ---
    const readPromise = new Promise((res) => sFounder.once('dm:read', res));
    await call('messages/getConversationThread', { otherUserId: founderId }, mgrToken); // مدیر گفتگو را باز می‌کند → پیام‌های واردی Read می‌شود
    const readReceived = await Promise.race([readPromise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout: dm:read never received')), 3000))]);
    console.log('✅ dm:read آنی دریافت شد →', JSON.stringify(readReceived));

    // --- تست: presence آنی رویِ قطع‌شدن ---
    const offlinePromise = new Promise((res) => sFounder.once('presence:update', res));
    sManager.disconnect();
    const offlineReceived = await Promise.race([offlinePromise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout: presence:update never received')), 3000))]);
    console.log('✅ presence:update (آفلاین) آنی دریافت شد →', JSON.stringify(offlineReceived));

    console.log('\n🎉 همه‌ی تست‌های پیام‌رسانیِ زنده موفق بودند.');
    sFounder.disconnect();
    process.exitCode = 0;
  } catch (err) {
    console.error('❌ تست ناموفق:', err.message);
    process.exitCode = 1;
  } finally {
    server.kill();
    fs.rmSync(DATA, { recursive: true, force: true });
  }
})();
