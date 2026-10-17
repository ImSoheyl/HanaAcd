/**
 * پنلِ «رسانه‌ی صفحه‌ی اول» — فقط Manager/Founder.
 * مدیریتِ عکسِ هیروی سایت + مرورِ آلبومِ کلاس‌ها و گزارش‌های روزانه برای تعیینِ
 * اینکه کدام‌ها اجازه‌ی «نمایشِ عمومی» (رندوم در صفحه‌ی اول) دارند.
 * سوییچ‌های واقعی در album.controller.toggleAlbumPublicVisible و
 * dailyReport.controller.toggleReportPublicVisible انجام می‌شوند؛ این‌جا فقط
 * فهرستِ یکجا برای پنل و آپلودِ عکسِ هیرو قرار دارد.
 */
const { isAlbumLive } = require('../utils/albumStatus');
const db = require('../db');
const { saveBase64Image, deleteUploadedFile } = require('../utils/upload');
const { logAction } = require('../utils/log');
const { HERO_SLOTS, getHeroImages, setHeroImageSlot, SPACE_SLOTS, getSiteContent, saveSiteContentSection } = require('../utils/settings');
const { dateToClientStr } = require('../utils/jalali');

function isManager(req) { return req.session.role === 'Manager' || req.session.role === 'Founder'; }

/** POST /api/siteMedia/getSiteMediaOverview */
function getSiteMediaOverview(req, res) {
  if (!isManager(req)) return res.json({ success: false, message: 'این بخش فقط برای مدیر/مؤسس در دسترس است.' });
  try {
    const studentNameMap = Object.fromEntries(db.all('Students').map((s) => [s.StudentID, s.FullName]));

    const albums = db.filter('ClassAlbum', (a) => isAlbumLive(a))
      .sort((a, b) => new Date(b.CreatedAt) - new Date(a.CreatedAt))
      .slice(0, 40)
      .map((p) => ({
        id: p.PostID, imageUrl: p.ImageUrl, caption: p.Caption || '',
        teacherName: p.TeacherName || '', createdAt: dateToClientStr(p.CreatedAt),
        publicVisible: !!p.PublicVisible
      }));

    const reports = db.all('Reports')
      .filter((r) => r.Activities || r.SkillsNotes)
      .sort((a, b) => new Date(b.Date) - new Date(a.Date))
      .slice(0, 40)
      .map((r) => ({
        id: r.ReportID, studentName: studentNameMap[r.StudentID] || '—',
        date: dateToClientStr(r.Date), note: r.Activities || r.SkillsNotes || '',
        publicVisible: !!r.PublicVisible
      }));

    res.json({ success: true, heroImages: getHeroImages(), heroSlots: HERO_SLOTS, albums, reports });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}` });
  }
}

/** POST /api/siteMedia/setHeroImage  { index, base64Data, mimeType } — یکی از ۵ جایگاهِ اسلایدِ هیرو را تنظیم می‌کند */
async function setHeroImage(req, res) {
  if (!isManager(req)) return res.json({ success: false, message: 'این عملیات فقط برای مدیر/مؤسس مجاز است.' });
  const { index, base64Data, mimeType } = req.body || {};
  const i = Number.isInteger(index) ? index : parseInt(index, 10) || 0;
  if (i < 0 || i >= HERO_SLOTS) return res.json({ success: false, message: 'جایگاهِ عکسِ هیرو نامعتبر است.' });
  const oldUrl = getHeroImages()[i];
  const result = await saveBase64Image({ base64Data, mimeType, subfolder: 'site' });
  if (!result.success) return res.json(result);
  const heroImages = setHeroImageSlot(i, result.url);
  deleteUploadedFile(oldUrl);
  logAction(req.session.userId, req.session.fullName, 'HERO_IMAGE_CHANGED', `جایگاه ${i + 1}`);
  res.json({ success: true, url: result.url, index: i, heroImages });
}

/** POST /api/siteMedia/removeHeroImage  { index } — پاک‌کردنِ یکی از ۵ جایگاهِ اسلایدِ هیرو */
function removeHeroImage(req, res) {
  if (!isManager(req)) return res.json({ success: false, message: 'این عملیات فقط برای مدیر/مؤسس مجاز است.' });
  const { index } = req.body || {};
  const i = Number.isInteger(index) ? index : parseInt(index, 10);
  if (!Number.isInteger(i) || i < 0 || i >= HERO_SLOTS) return res.json({ success: false, message: 'جایگاهِ عکسِ هیرو نامعتبر است.' });
  const oldUrl = getHeroImages()[i];
  const heroImages = setHeroImageSlot(i, '');
  deleteUploadedFile(oldUrl);
  logAction(req.session.userId, req.session.fullName, 'HERO_IMAGE_REMOVED', `جایگاه ${i + 1}`);
  res.json({ success: true, index: i, heroImages });
}


const DENY = { success: false, message: 'این عملیات فقط برای مدیر/مؤسس مجاز است.' };

/** POST /api/siteMedia/getSiteContent — محتوای قابل‌ویرایشِ صفحه‌ی اول + عددِ خودکارِ آمار (برای راهنمای فرم) */
function getSiteContentAdmin(req, res) {
  if (!isManager(req)) return res.json(DENY);
  const stats = require('./public.controller').computePublicStats();
  res.json({ success: true, content: getSiteContent(), heroImages: getHeroImages(), autoStats: stats });
}

/** POST /api/siteMedia/saveSiteContent  { section: brand|space|stats|dash|ledger, data } */
function saveSiteContent(req, res) {
  if (!isManager(req)) return res.json(DENY);
  const { section, data } = req.body || {};
  try {
    const content = saveSiteContentSection(section, data);
    logAction(req.session.userId, req.session.fullName, 'SITE_CONTENT_SAVED', String(section));
    res.json({ success: true, content });
  } catch (e) { res.json({ success: false, message: e.message || 'ذخیره انجام نشد.' }); }
}

function targetInfo(target, index) {
  const c = getSiteContent();
  if (target === 'logo') return { old: c.brand.logoUrl, sub: 'logo', apply: (url) => saveSiteContentSection('brand', { ...c.brand, logoUrl: url }) };
  if (target === 'space') {
    const i = Number.isInteger(index) ? index : parseInt(index, 10);
    if (!Number.isInteger(i) || i < 0 || i >= SPACE_SLOTS) return null;
    return { old: c.space[i].url, sub: 'site', apply: (url) => { const sp = c.space.map((x) => ({ ...x })); sp[i].url = url; return saveSiteContentSection('space', sp); } };
  }
  return null;
}

/** POST /api/siteMedia/setSiteImage  { target: 'logo'|'space', index?, base64Data, mimeType } */
async function setSiteImage(req, res) {
  if (!isManager(req)) return res.json(DENY);
  const { target, index, base64Data, mimeType } = req.body || {};
  const t = targetInfo(target, index);
  if (!t) return res.json({ success: false, message: 'مقصدِ تصویر نامعتبر است.' });
  const result = await saveBase64Image({ base64Data, mimeType, subfolder: t.sub });
  if (!result.success) return res.json(result);
  const content = t.apply(result.url);
  deleteUploadedFile(t.old);
  logAction(req.session.userId, req.session.fullName, 'SITE_IMAGE_CHANGED', `${target}${target === 'space' ? ' ' + (Number(index) + 1) : ''}`);
  res.json({ success: true, url: result.url, content });
}

/** POST /api/siteMedia/removeSiteImage  { target, index? } */
function removeSiteImage(req, res) {
  if (!isManager(req)) return res.json(DENY);
  const { target, index } = req.body || {};
  const t = targetInfo(target, index);
  if (!t) return res.json({ success: false, message: 'مقصدِ تصویر نامعتبر است.' });
  const content = t.apply('');
  deleteUploadedFile(t.old);
  logAction(req.session.userId, req.session.fullName, 'SITE_IMAGE_REMOVED', String(target));
  res.json({ success: true, content });
}

module.exports = { getSiteMediaOverview, setHeroImage, removeHeroImage, getSiteContent: getSiteContentAdmin, saveSiteContent, setSiteImage, removeSiteImage };
