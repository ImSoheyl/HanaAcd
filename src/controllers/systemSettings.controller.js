/**
 * پورتِ SystemSettings.gs — فعال/غیرفعال‌سازیِ سراسریِ امکانات (نگارشِ
 * گزارشِ روزانه/رشد توسطِ معلم، پیش‌فرض غیرفعال) + لینکِ سامانه.
 * getSystemSettings برایِ هر نقشِ واردشده‌ای قابلِ خواندن است (برایِ
 * نمایش/قفل‌کردنِ UI لازم است)؛ نوشتن فقط با Manager/Founder، و تغییرِ
 * لینکِ سامانه فقط با Founder — این تفاوتِ دسترسی در systemSettings.routes.js
 * پیاده شده (نه در سطحِ کلِ روتر).
 */
const db = require('../db');
const { logAction } = require('../utils/log');
const { KEYS, getSetting, setSetting, deleteSetting, isFeatureEnabled } = require('../utils/settings');

/** POST /api/systemSettings/getSystemSettings — هر کاربرِ واردشده‌ای */
function getSystemSettings(req, res) {
  res.json({
    success: true,
    dailyReportsEnabled: isFeatureEnabled(KEYS.dailyReportsEnabled),
    growthReportsEnabled: isFeatureEnabled(KEYS.growthReportsEnabled),
    systemUrl: getSetting(KEYS.systemUrl) || ''
  });
}

/** POST /api/systemSettings/saveSystemSettings  { dailyReportsEnabled, growthReportsEnabled, systemUrl? } — Manager/Founder */
function saveSystemSettings(req, res) {
  const form = req.body || {};
  // اعتبارسنجی «قبل از» هر نوشتن: قبلاً مدیر با ارسالِ systemUrl، پرچم‌ها ذخیره می‌شد و بعد خطا می‌گرفت (ذخیره‌ی نیمه‌کاره)
  let urlToSave;
  if (form.systemUrl !== undefined && form.systemUrl !== null) {
    if (req.session.role !== 'Founder') {
      return res.json({ success: false, message: 'فقط مؤسس می‌تواند لینک سامانه را تغییر دهد.' });
    }
    urlToSave = String(form.systemUrl).trim();
    if (urlToSave && (!/^https?:\/\/[^\s<>"']+$/i.test(urlToSave) || urlToSave.length > 300)) {
      return res.json({ success: false, message: 'لینک سامانه باید یک آدرسِ معتبر با http:// یا https:// باشد.' });
    }
  }
  // فقط پرچم‌هایی که ارسال شده‌اند تغییر می‌کنند (قبلاً نبودنِ فیلد = غیرفعال‌شدنِ بی‌صدای امکان)
  const parts = [];
  if (form.dailyReportsEnabled !== undefined) { setSetting(KEYS.dailyReportsEnabled, form.dailyReportsEnabled ? '1' : '0'); parts.push(`گزارش روزانه: ${form.dailyReportsEnabled ? 'فعال' : 'غیرفعال'}`); }
  if (form.growthReportsEnabled !== undefined) { setSetting(KEYS.growthReportsEnabled, form.growthReportsEnabled ? '1' : '0'); parts.push(`گزارش رشد: ${form.growthReportsEnabled ? 'فعال' : 'غیرفعال'}`); }
  if (urlToSave !== undefined) {
    if (urlToSave) setSetting(KEYS.systemUrl, urlToSave); else deleteSetting(KEYS.systemUrl);
    parts.push('لینک سامانه به‌روزرسانی شد');
  }
  const logDetails = parts.join(' — ');

  logAction(req.session.userId, '', 'SYSTEM_SETTINGS_UPDATED', logDetails);
  res.json({ success: true, message: 'تنظیمات با موفقیت ذخیره شد.' });
}

/** POST /api/systemSettings/getAllStudentsForReports — Manager/Founder؛ همه‌ی دانش‌آموزان (برای نوشتنِ گزارش برای هر کلاسی) */
function getAllStudentsForReports(req, res) {
  try {
    const classNameById = Object.fromEntries(db.all('Classes').map((c) => [c.ClassID, c.ClassName]));
    const out = db.all('Students').map((s) => ({
      id: s.StudentID, fullName: `${s.FullName} (${classNameById[s.ClassID] || '—'})`, classId: s.ClassID
    })).sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'));
    res.json({ success: true, students: out });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, students: [] });
  }
}

module.exports = { getSystemSettings, saveSystemSettings, getAllStudentsForReports };
