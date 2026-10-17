/**
 * پورتِ News.gs — مدیریتِ اخبار از پنلِ مدیر (لیست/افزودن/ویرایش/تغییرِ
 * وضعیت/حذف). فقط Manager و Founder دسترسی دارند (چک‌شده در news.routes.js).
 */
const db = require('../db');
const { clampStr } = require('../utils/inputs');
/** فقط آرایه‌ای از مسیرهای /uploads/… (حداکثر ۱۰). ذخیره‌ی CSV با ویرگول است، پس data: و هر آدرسِ دارای ویرگول رد می‌شود؛ آدرسِ بیرونیِ صفحه‌ی عمومی = ردیابیِ بازدیدکننده. */
function cleanImages(v) {
  if (v === undefined || v === null || v === '') return [];
  if (!Array.isArray(v) || v.length > 10) return null;
  const out = [];
  for (const u of v) {
    if (typeof u !== 'string' || !/^\/uploads\/[\w\-./]+$/.test(u) || u.includes('..')) return null;
    out.push(u);
  }
  return out;
}
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');

/** POST /api/news/getNewsListForManager — همه‌ی اخبار (منتشرشده + پیش‌نویس) */
function getNewsListForManager(req, res) {
  try {
    const out = db.all('News').map((n) => ({
      id: n.NewsID, title: n.Title, content: n.Content, category: n.Category,
      dateRaw: n.PublishDate ? new Date(n.PublishDate).getTime() : 0,
      date: n.PublishDate ? new Date(n.PublishDate).toLocaleDateString('en-CA') : '',
      author: n.Author, status: n.Status,
      imageUrls: n.ImageUrls ? String(n.ImageUrls).split(',').filter(Boolean) : []
    })).sort((a, b) => b.dateRaw - a.dateRaw);
    res.json({ success: true, news: out });
  } catch (err) {
    res.json({ success: false, message: err.message, news: [] });
  }
}

/** POST /api/news/addNews  { title, content, category, status, imageUrls: string[] } */
function addNews(req, res) {
  const form = req.body || {};
  if (!form.title || !form.content) return res.json({ success: false, message: 'عنوان و متن خبر الزامی است.' });
  if (String(form.title).trim().length < 3) return res.json({ success: false, message: 'عنوان خبر باید حداقل ۳ کاراکتر باشد.' });
  const imgs = cleanImages(form.imageUrls);
  if (imgs === null) return res.json({ success: false, message: 'آدرسِ تصاویرِ خبر نامعتبر است (فقط تصاویرِ آپلودشده در سامانه).' });

  const newsId = newId('N-');
  const status = form.status === 'Draft' ? 'Draft' : 'Published';
  db.insert('News', {
    NewsID: newsId, Title: clampStr(String(form.title), 200), Content: clampStr(String(form.content), 20000),
    Category: clampStr(form.category, 40) || 'اطلاعیه', PublishDate: new Date().toISOString(),
    Author: req.session.fullName || 'مدیریت', Status: status,
    ImageUrls: imgs.join(',')
  });
  logAction(req.session.userId, '', 'NEWS_ADDED', String(form.title).slice(0, 200));
  res.json({ success: true, message: status === 'Published' ? 'خبر ثبت و منتشر شد.' : 'خبر به‌صورت پیش‌نویس ذخیره شد.' });
}

/** POST /api/news/updateNews  { newsId, title, content, category, status, imageUrls } */
function updateNews(req, res) {
  const { newsId } = req.body || {};
  const form = req.body || {};
  if (!newsId) return res.json({ success: false, message: 'شناسه خبر نامعتبر است.' });
  if (!form.title || !form.content) return res.json({ success: false, message: 'عنوان و متن خبر الزامی است.' });

  const news = db.find('News', (n) => n.NewsID === newsId);
  if (!news) return res.json({ success: false, message: 'خبر مورد نظر یافت نشد.' });

  const patch = { Title: clampStr(String(form.title), 200), Content: clampStr(String(form.content), 20000), Category: clampStr(form.category, 40) || news.Category };
  if (form.imageUrls !== undefined) {
    const imgs = cleanImages(form.imageUrls);
    if (imgs === null) return res.json({ success: false, message: 'آدرسِ تصاویرِ خبر نامعتبر است (فقط تصاویرِ آپلودشده در سامانه).' });
    patch.ImageUrls = imgs.join(',');
  }
  if (form.status === 'Draft' || form.status === 'Published') patch.Status = form.status;
  db.update('News', (n) => n.NewsID === newsId, patch);

  logAction(req.session.userId, '', 'NEWS_UPDATED', String(form.title).slice(0, 200));
  res.json({ success: true, message: 'خبر با موفقیت ویرایش شد.' });
}

/** POST /api/news/toggleNewsStatus  { newsId } */
function toggleNewsStatus(req, res) {
  const { newsId } = req.body || {};
  const news = db.find('News', (n) => n.NewsID === newsId);
  if (!news) return res.json({ success: false, message: 'خبر مورد نظر یافت نشد.' });

  const newStatus = news.Status === 'Published' ? 'Draft' : 'Published';
  db.update('News', (n) => n.NewsID === newsId, { Status: newStatus });
  logAction(req.session.userId, '', 'NEWS_STATUS_TOGGLED', `${news.Title} -> ${newStatus}`);
  res.json({
    success: true, status: newStatus,
    message: newStatus === 'Published' ? 'خبر منتشر شد.' : 'خبر به پیش‌نویس تبدیل شد و از صفحه اصلی حذف شد.'
  });
}

/** POST /api/news/deleteNews  { newsId } */
function deleteNews(req, res) {
  const { newsId } = req.body || {};
  const news = db.find('News', (n) => n.NewsID === newsId);
  if (!news) return res.json({ success: false, message: 'خبر مورد نظر یافت نشد.' });

  db.remove('News', (n) => n.NewsID === newsId);
  logAction(req.session.userId, '', 'NEWS_DELETED', news.Title);
  res.json({ success: true, message: `خبر «${news.Title}» حذف شد.` });
}

module.exports = { getNewsListForManager, addNews, updateNews, toggleNewsStatus, deleteNews };
