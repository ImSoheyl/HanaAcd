/**
 * پورتِ Maintenance.gs — پاک‌سازیِ نشست‌های منقضی و لاگ‌های قدیمی.
 * به‌جای تریگرِ زمان‌بندی‌شده‌ی Apps Script، یک تایمرِ داخلیِ سرور (هر ۲۴ ساعت + یک‌بار پس از راه‌اندازی).
 */
const db = require('../db');

const LOG_RETENTION_DAYS = 90;
const SESSION_GRACE_HOURS = 1;

function cleanupExpiredSessions() {
  const cutoff = Date.now() - SESSION_GRACE_HOURS * 3600 * 1000;
  const before = db.all('Sessions').length;
  db.remove('Sessions', (s) => { const t = new Date(s.ExpiresAt).getTime(); return !Number.isNaN(t) && t < cutoff; });
  const after = db.all('Sessions').length;
  return `✅ Sessions: ${before - after} نشستِ منقضی‌شده حذف شد (${after} نشست باقی ماند).`;
}

function trimOldLogs(days = LOG_RETENTION_DAYS) {
  const cutoff = Date.now() - days * 86400 * 1000;
  const before = db.all('Logs').length;
  db.remove('Logs', (l) => { const t = new Date(l.Timestamp).getTime(); return !Number.isNaN(t) && t < cutoff; });
  const after = db.all('Logs').length;
  return `✅ Logs: ${before - after} ردیفِ قدیمی‌تر از ${days} روز حذف شد (${after} ردیف باقی ماند).`;
}

function runDailyMaintenance() {
  const out = [];
  try { out.push(cleanupExpiredSessions()); } catch (e) { out.push(`❌ خطا در پاک‌سازی Sessions: ${e.message}`); }
  try { out.push(trimOldLogs()); } catch (e) { out.push(`❌ خطا در پاک‌سازی Logs: ${e.message}`); }
  return out.join('\n');
}

let timer = null;
function startMaintenanceScheduler() {
  if (timer) return;
  setTimeout(() => { try { console.log(runDailyMaintenance()); } catch (e) { /* */ } }, 15 * 1000).unref();
  timer = setInterval(() => { try { console.log(runDailyMaintenance()); } catch (e) { /* */ } }, 24 * 3600 * 1000);
  timer.unref();
}

module.exports = { cleanupExpiredSessions, trimOldLogs, runDailyMaintenance, startMaintenanceScheduler };
