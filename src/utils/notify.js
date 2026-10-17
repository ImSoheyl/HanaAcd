/**
 * اعلان در پیام‌رسان‌های ایرانی (بله، ایتا) و پیامک — لایه‌ی بالای Pushِ مرورگر.
 *
 *  • هر Push که به یک کاربر فرستاده می‌شود (گزارش روزانه، یادآور شهریه، اطلاعیه، پیام) در صورتِ فعال‌بودنِ کانال،
 *    همزمان از این مسیرها هم می‌رود: sendPushToUser → fromPush.
 *  • بله: هر ولی/معلم با یک «کدِ اتصالِ یک‌بارمصرف» حسابش را به ربات وصل می‌کند (getUpdates)؛ پیام مستقیم به خودش می‌رسد.
 *  • پیامک (کاوه‌نگار): به شماره‌ی ولی؛ برای رویدادهای مهم (شهریه) توصیه می‌شود.
 *  • ایتا: انتشار در کانالِ رسمیِ مجموعه (برای اطلاعیه‌ها). API ایتا برای هر کاربر چت‌آی‌دی نمی‌دهد، پس به‌صورتِ کانال است.
 *  تنظیمات در Settings (NOTIFY_CONFIG_JSON)؛ توکن‌ها هرگز به کلاینت برنمی‌گردند.
 */
const crypto = require('crypto');
const db = require('../db');
const { getSetting, setSetting } = require('./settings');

const CONFIG_KEY = 'NOTIFY_CONFIG_JSON';
const BALE_BASE = () => process.env.BALE_API_BASE || 'https://tapi.bale.ai';
const EITAA_BASE = () => process.env.EITAA_API_BASE || 'https://eitaayar.ir/api';
const SMS_BASE = () => process.env.SMS_API_BASE || 'https://api.kavenegar.com/v1';
const EVENTS = ['dailyReport', 'installment', 'announcement', 'message'];
const SECRET_MASK = '••••••••';

function defaults() {
  return {
    bale: { enabled: false, token: '', botUsername: '' },
    eitaa: { enabled: false, token: '', chatId: '' },
    sms: { enabled: false, apiKey: '', sender: '' },
    events: {
      dailyReport: { bale: true, sms: false, eitaa: false },
      installment: { bale: true, sms: true, eitaa: false },
      announcement: { bale: true, sms: false, eitaa: true },
      message: { bale: true, sms: false, eitaa: false }
    }
  };
}
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
function getConfig() {
  let raw = {}; try { raw = JSON.parse(getSetting(CONFIG_KEY) || '{}'); } catch (e) { raw = {}; }
  const d = defaults();
  d.bale = { enabled: !!(raw.bale && raw.bale.enabled), token: str(raw.bale && raw.bale.token, 200), botUsername: str(raw.bale && raw.bale.botUsername, 60).replace(/^@/, '') };
  d.eitaa = { enabled: !!(raw.eitaa && raw.eitaa.enabled), token: str(raw.eitaa && raw.eitaa.token, 200), chatId: str(raw.eitaa && raw.eitaa.chatId, 80) };
  d.sms = { enabled: !!(raw.sms && raw.sms.enabled), apiKey: str(raw.sms && raw.sms.apiKey, 200), sender: str(raw.sms && raw.sms.sender, 30) };
  EVENTS.forEach((e) => ['bale', 'sms', 'eitaa'].forEach((c) => { if (raw.events && raw.events[e] && typeof raw.events[e][c] === 'boolean') d.events[e][c] = raw.events[e][c]; }));
  return d;
}
/** نسخه‌ی امن برای کلاینت (بدونِ توکن) */
function publicConfig() {
  const c = getConfig();
  return { bale: { enabled: c.bale.enabled, botUsername: c.bale.botUsername, hasToken: !!c.bale.token }, eitaa: { enabled: c.eitaa.enabled, chatId: c.eitaa.chatId, hasToken: !!c.eitaa.token },
    sms: { enabled: c.sms.enabled, sender: c.sms.sender, hasKey: !!c.sms.apiKey }, events: c.events };
}
function saveConfig(patch) {
  const cur = getConfig(); const p = patch || {};
  const keep = (v, old) => (typeof v === 'string' && v && v !== SECRET_MASK ? v.trim() : (v === '' ? '' : old));
  if (p.bale) { cur.bale.enabled = !!p.bale.enabled; cur.bale.token = keep(p.bale.token, cur.bale.token); cur.bale.botUsername = str(p.bale.botUsername, 60).replace(/^@/, '') || cur.bale.botUsername; }
  if (p.eitaa) { cur.eitaa.enabled = !!p.eitaa.enabled; cur.eitaa.token = keep(p.eitaa.token, cur.eitaa.token); cur.eitaa.chatId = str(p.eitaa.chatId, 80) || cur.eitaa.chatId; }
  if (p.sms) { cur.sms.enabled = !!p.sms.enabled; cur.sms.apiKey = keep(p.sms.apiKey, cur.sms.apiKey); cur.sms.sender = str(p.sms.sender, 30) || cur.sms.sender; }
  if (p.events) EVENTS.forEach((e) => ['bale', 'sms', 'eitaa'].forEach((c) => { if (p.events[e] && typeof p.events[e][c] === 'boolean') cur.events[e][c] = p.events[e][c]; }));
  setSetting(CONFIG_KEY, JSON.stringify(cur));
  restartPolling();
  return publicConfig();
}

/* ------------------------------- ارسال ------------------------------- */
async function http(url, opt, ms) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms || 8000);
  try { const r = await fetch(url, Object.assign({ signal: ctl.signal }, opt || {})); return { ok: r.ok, status: r.status, json: await r.json().catch(() => null) }; }
  catch (e) { return { ok: false, status: 0, error: e.message }; } finally { clearTimeout(t); }
}
async function sendBale(chatId, text) {
  const c = getConfig(); if (!c.bale.token || !chatId) return { ok: false, error: 'تنظیم ناقص' };
  return http(`${BALE_BASE()}/bot${c.bale.token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chatId, text }) });
}
async function sendEitaa(text) {
  const c = getConfig(); if (!c.eitaa.token || !c.eitaa.chatId) return { ok: false, error: 'تنظیم ناقص' };
  return http(`${EITAA_BASE()}/${c.eitaa.token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: c.eitaa.chatId, text }) });
}
async function sendSms(phone, text) {
  const c = getConfig(); const to = String(phone || '').replace(/\D/g, ''); if (!c.sms.apiKey || to.length < 10) return { ok: false, error: 'تنظیم/شماره ناقص' };
  const q = new URLSearchParams({ receptor: to, message: text }); if (c.sms.sender) q.set('sender', c.sms.sender);
  return http(`${SMS_BASE()}/${c.sms.apiKey}/sms/send.json?${q.toString()}`, { method: 'GET' });
}

/* ------------------------------- اتصالِ حساب ------------------------------- */
const codes = new Map(); // code → { userId, channel, exp }
function createLinkCode(userId, channel) {
  const code = 'HANA' + crypto.randomBytes(3).toString('hex').toUpperCase();
  for (const [k, v] of codes) if (v.exp < Date.now() || (v.userId === String(userId) && v.channel === channel)) codes.delete(k);
  codes.set(code, { userId: String(userId), channel, exp: Date.now() + 10 * 60 * 1000 });
  return { code, expiresInSec: 600 };
}
function linksOf(userId) { return db.filter('NotifyLinks', (l) => String(l.UserID) === String(userId)); }
function unlink(userId, channel) { return db.remove('NotifyLinks', (l) => String(l.UserID) === String(userId) && l.Channel === channel); }
function linkChat(userId, channel, chatId) {
  unlink(userId, channel);
  db.insert('NotifyLinks', { LinkID: 'NL-' + crypto.randomBytes(5).toString('hex'), UserID: String(userId), Channel: channel, ChatID: String(chatId), LinkedAt: new Date().toISOString() });
}

/* ------------------------------- دریافتِ پیام‌های بله (getUpdates) ------------------------------- */
let timer = null, offset = 0, polling = false;
async function pollOnce() {
  const c = getConfig(); if (!c.bale.enabled || !c.bale.token || polling) return; polling = true;
  try {
    const r = await http(`${BALE_BASE()}/bot${c.bale.token}/getUpdates?offset=${offset}&timeout=0`, { method: 'GET' }, 7000);
    const list = (r.json && r.json.ok && r.json.result) || [];
    for (const u of list) {
      offset = Math.max(offset, (u.update_id || 0) + 1);
      const m = u.message; if (!m || !m.text || !m.chat) continue;
      const mm = /(HANA[0-9A-F]{6})/i.exec(m.text); if (!mm) { await sendBale(m.chat.id, 'سلام 🌱 برای اتصال، «کدِ اتصال» را از بخش تنظیماتِ پنل بگیرید و همین‌جا بفرستید.'); continue; }
      const rec = codes.get(mm[1].toUpperCase());
      if (!rec || rec.exp < Date.now() || rec.channel !== 'bale') { await sendBale(m.chat.id, 'این کد معتبر نیست یا منقضی شده است. از پنل کدِ تازه بگیرید.'); continue; }
      codes.delete(mm[1].toUpperCase()); linkChat(rec.userId, 'bale', m.chat.id);
      await sendBale(m.chat.id, '✅ حسابتان به حاناکیدز وصل شد. از این پس گزارش‌ها و یادآورها را همین‌جا می‌گیرید.');
    }
  } catch (e) { /* خطای شبکه: دور بعد */ } finally { polling = false; }
}
function restartPolling() {
  if (timer) { clearInterval(timer); timer = null; }
  const c = getConfig(); if (c.bale.enabled && c.bale.token) { timer = setInterval(pollOnce, Number(process.env.NOTIFY_POLL_MS) || 5000); if (timer.unref) timer.unref(); pollOnce(); }
}

/* ------------------------------- مسیرِ اصلی: از Push به پیام‌رسان ------------------------------- */
function eventOf(tag) {
  const t = String(tag || '');
  if (t.startsWith('hana-daily-report')) return 'dailyReport';
  if (t.startsWith('hana-tuition')) return 'installment';
  if (t.startsWith('ann-')) return 'announcement';
  if (t.startsWith('dm-')) return 'message';
  return null;
}
const postedTags = new Map(); // dedupe کانالِ ایتا: یک اطلاعیه فقط یک‌بار
function phoneOfUser(userId) {
  const u = db.find('Users', (x) => String(x.UserID) === String(userId));
  if (u && u.Phone) return u.Phone;
  const s = db.find('Students', (x) => String(x.ParentUserID) === String(userId));
  return (s && s.ParentPhone) || '';
}
async function fromPush(userId, payload) {
  try {
    const ev = eventOf(payload && payload.tag); if (!ev) return;
    const c = getConfig(); if (!c.bale.enabled && !c.sms.enabled && !c.eitaa.enabled) return;
    const text = `${payload.title ? payload.title + '\n' : ''}${payload.body || ''}`.trim(); if (!text) return;
    const pr = [];
    if (c.bale.enabled && c.events[ev].bale) linksOf(userId).filter((l) => l.Channel === 'bale').forEach((l) => pr.push(sendBale(l.ChatID, text)));
    if (c.sms.enabled && c.events[ev].sms) { const ph = phoneOfUser(userId); if (ph) pr.push(sendSms(ph, text.replace(/\n/g, ' - '))); }
    if (c.eitaa.enabled && c.events[ev].eitaa && payload.tag && !postedTags.has(payload.tag)) {
      postedTags.set(payload.tag, Date.now()); if (postedTags.size > 300) postedTags.clear(); pr.push(sendEitaa(text));
    }
    await Promise.all(pr);
  } catch (e) { /* اعلانِ بیرونی هرگز نباید جریانِ اصلی را بشکند */ }
}

async function test(channel, userId, phone) {
  const msg = 'پیامِ آزمایشیِ حاناکیدز ✅ — اگر این را می‌بینید، کانال درست تنظیم شده است.';
  if (channel === 'bale') { const l = linksOf(userId).find((x) => x.Channel === 'bale'); if (!l) return { ok: false, error: 'ابتدا حسابِ خودتان را در بخش «اتصال به بله» وصل کنید.' }; return sendBale(l.ChatID, msg); }
  if (channel === 'sms') return sendSms(phone, msg);
  if (channel === 'eitaa') return sendEitaa(msg);
  return { ok: false, error: 'کانالِ نامعتبر' };
}

module.exports = { getConfig, publicConfig, saveConfig, createLinkCode, linksOf, unlink, fromPush, restartPolling, test, eventOf, SECRET_MASK };
