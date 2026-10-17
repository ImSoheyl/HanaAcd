/**
 * یادآورِ سررسیدِ شهریه — پورتِ همان الگویِ maintenance.js (تایمرِ داخلیِ سرور،
 * بدونِ کتابخانه‌ی جانبیِ cron): یک‌بار پس از راه‌اندازی + هر ۲۴ ساعت.
 *
 * برایِ هر قسط/شهریه‌ی پرداخت‌نشده، دقیقاً در سه لحظه یک اعلانِ Push به والدین
 * می‌فرستد (نه هر روز، تا اعلان‌ها آزاردهنده نشوند):
 *   daysLate === -3   → «۳ روزِ دیگر سررسید می‌شود»
 *   daysLate ===  0   → «امروز سررسید است»
 *   daysLate ===  1   → «یک روز از سررسید گذشت»
 */
const db = require('../db');
const { computeAllChargeAllocations, buildInstallmentViewItems } = require('./finance');
const { sendPushToUser } = require('./push');
const { getSetting, setSetting } = require('./settings');
const { formatToman } = require('../pdf/helpers');

const SENT_KEY = 'TUITION_REMINDER_SENT_JSON';
const LASTRUN_KEY = 'TUITION_REMINDER_LASTRUN_DAY';
const WINDOW_FROM = 9, WINDOW_TO = 20;

const MILESTONES = {
  '-3': (title, amt) => ({ title: 'یادآورِ سررسیدِ شهریه', body: `«${title}» به مبلغِ ${amt}، ۳ روزِ دیگر سررسید می‌شود.` }),
  '0': (title, amt) => ({ title: 'سررسیدِ شهریه امروز است', body: `«${title}» به مبلغِ ${amt}، امروز سررسید می‌شود.` }),
  '1': (title, amt) => ({ title: 'شهریه‌یِ معوق', body: `«${title}» به مبلغِ ${amt}، از دیروز سررسید گذشته است.` })
};

/** تاریخِ میلادیِ امروز و ساعت، به وقتِ تهران */
function tehranNow(d) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false });
  const p = {}; f.formatToParts(d || new Date()).forEach((x) => { p[x.type] = x.value; });
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 };
}
function loadSent() { try { return JSON.parse(getSetting(SENT_KEY) || '{}') || {}; } catch (e) { return {}; } }
function saveSent(map, today) {
  const cutoff = Date.now() - 60 * 24 * 3600 * 1000;
  Object.keys(map).forEach((k) => { if (new Date(map[k]).getTime() < cutoff) delete map[k]; });
  setSetting(SENT_KEY, JSON.stringify(map));
}

async function runTuitionReminders() {
  let sent = 0; let checked = 0; let skipped = 0;
  const today = tehranNow().day;
  const done = loadSent();
  try {
    const byStudent = computeAllChargeAllocations();
    const studentsById = Object.fromEntries(db.all('Students').map((s) => [String(s.StudentID), s]));

    for (const studentId of Object.keys(byStudent)) {
      const student = studentsById[studentId];
      if (!student || !student.ParentUserID) continue;
      const items = buildInstallmentViewItems(byStudent[studentId].charges || []);
      for (const c of items) {
        checked += 1;
        if (c.remaining <= 0) continue;
        const key = String(c.daysLate);
        const build = MILESTONES[key];
        if (!build) continue;
        const dedupe = `${c.id}|${key}`;
        if (done[dedupe]) { skipped += 1; continue; }
        const { title, body } = build(c.title, formatToman(c.remaining));
        // eslint-disable-next-line no-await-in-loop
        const res = await sendPushToUser(student.ParentUserID, {
          title, body, tag: 'hana-tuition-' + c.id, url: '/panel.html#/myfinance', requireInteraction: key !== '-3'
        });
        // حتی اگر Push نرسید (دستگاهی ثبت نیست)، «بله/پیامک» از داخلِ sendPushToUser رفته؛ پس تکرارش نمی‌کنیم
        done[dedupe] = today;
        sent += res.sent;
      }
    }
    saveSent(done, today);
    setSetting(LASTRUN_KEY, today);
  } catch (err) {
    console.error('⚠️ یادآورِ شهریه ناموفق بود:', err.message);
    try { saveSent(done, today); } catch (e) { /* ignore */ }
  }
  return `✅ یادآورِ شهریه: ${checked} قسط بررسی شد، ${sent} اعلانِ Push ارسال شد (${skipped} مورد قبلاً ارسال شده بود).`;
}

let timer = null;
function tick() {
  const now = tehranNow();
  if (now.hour < WINDOW_FROM || now.hour >= WINDOW_TO) return;
  if (getSetting(LASTRUN_KEY) === now.day) return;
  runTuitionReminders().then((m) => console.log(m)).catch(() => {});
}
function startTuitionReminderScheduler() {
  if (timer) return;
  setTimeout(tick, 45 * 1000).unref();
  timer = setInterval(tick, 20 * 60 * 1000);
  timer.unref();
}

module.exports = { runTuitionReminders, startTuitionReminderScheduler, tehranNow };
