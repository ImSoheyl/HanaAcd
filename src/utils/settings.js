/**
 * جایگزینِ PropertiesService.getScriptProperties() در SystemSettings.gs —
 * ذخیره‌ی تنظیماتِ سراسریِ کلید/مقدار در جدولِ Settings.
 */
const db = require('../db');

const KEYS = {
  dailyReportsEnabled: 'FEATURE_DAILY_REPORTS_ENABLED',
  growthReportsEnabled: 'FEATURE_GROWTH_REPORTS_ENABLED',
  systemUrl: 'SYSTEM_PORTAL_URL',
  institutionStampUrl: 'INSTITUTION_STAMP_URL',
  vapidPublicKey: 'PUSH_VAPID_PUBLIC_KEY',
  vapidPrivateKey: 'PUSH_VAPID_PRIVATE_KEY',
  heroImageUrl: 'SITE_HERO_IMAGE_URL', // قدیمی — فقط برای مهاجرتِ یک‌باره نگه‌داشته شده
  heroImages: 'SITE_HERO_IMAGES_JSON', // جدید — آرایه‌ی JSON با ۵ جایگاهِ اسلایدِ هیرو
  siteContent: 'SITE_CONTENT_JSON'     // لوگو/برند، عکس‌های فضا، آمار، کارت‌های نمونه‌ی صفحه‌ی اول
};

/** تعدادِ جایگاه‌های اسلایدِ هیروی صفحه‌ی اول (ثابت) */
const HERO_SLOTS = 5;

/**
 * آرایه‌ی ۵ جایگاهیِ عکس‌های هیرو را برمی‌گرداند (خانه‌های خالی = رشته‌ی خالی).
 * اگر هنوز آرایه‌ی جدید ذخیره نشده ولی مقدارِ قدیمیِ تک‌عکسی وجود داشته باشد،
 * همان را به‌عنوانِ جایگاهِ اول مهاجرت می‌دهد (بدونِ نیاز به اسکریپتِ جداگانه).
 */
function getHeroImages() {
  const raw = getSetting(KEYS.heroImages);
  let arr;
  if (raw) {
    try { arr = JSON.parse(raw); } catch (e) { arr = []; }
  } else {
    const legacy = getSetting(KEYS.heroImageUrl);
    arr = legacy ? [legacy] : [];
  }
  if (!Array.isArray(arr)) arr = [];
  arr = arr.slice(0, HERO_SLOTS).map((v) => (typeof v === 'string' ? v : ''));
  while (arr.length < HERO_SLOTS) arr.push('');
  return arr;
}

/** یک جایگاهِ (0..4) از اسلایدِ هیرو را تنظیم/پاک می‌کند و آرایه‌ی کامل را برمی‌گرداند */
function setHeroImageSlot(index, url) {
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= HERO_SLOTS) throw new Error('جایگاهِ عکسِ هیرو نامعتبر است.');
  const arr = getHeroImages();
  arr[i] = url || '';
  setSetting(KEYS.heroImages, JSON.stringify(arr));
  return arr;
}


/* ====================== محتوای قابل‌ویرایشِ صفحه‌ی اول ====================== */
const SPACE_SLOTS = 6;
const STAT_KEYS = ['families', 'teachers', 'attendance'];
const cleanStr = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
/** فقط مسیرِ فایل‌های آپلودیِ خودِ سامانه پذیرفته می‌شود (جلوگیری از تزریقِ آدرسِ بیرونی/جاوااسکریپت) */
const cleanUrl = (v) => (typeof v === 'string' && /^\/uploads\/[a-zA-Z0-9_-]+\/[\w.-]+$/.test(v) ? v : '');
const cleanNum = (v, min, max) => { if (v === '' || v === null || v === undefined) return null; const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };

function defaultSiteContent() {
  return {
    brand: { name: '', tag: '', logoUrl: '' },
    hero: { eyebrow: '', title: '', highlight: '', lede: '' },
    space: Array.from({ length: SPACE_SLOTS }, () => ({ url: '', caption: '' })),
    stats: { families: { mode: 'auto', value: null }, teachers: { mode: 'auto', value: null }, attendance: { mode: 'auto', value: null } },
    dash: { title: '', percent: null, presentText: '', activities: null, messages: null },
    ledger: { title: '', sub: '', avatar: '', stamp: '', rows: ['', '', ''], note: '' }
  };
}
function sanitizeSiteContent(raw) {
  const d = defaultSiteContent(); const r = raw && typeof raw === 'object' ? raw : {};
  const h = r.hero || {}; const title = cleanStr(h.title, 120), hl = cleanStr(h.highlight, 40);
  d.hero = { eyebrow: cleanStr(h.eyebrow, 80), title, highlight: title.includes(hl) ? hl : '', lede: cleanStr(h.lede, 320) };
  const b = r.brand || {}; d.brand = { name: cleanStr(b.name, 40), tag: cleanStr(b.tag, 40), logoUrl: cleanUrl(b.logoUrl) };
  (Array.isArray(r.space) ? r.space : []).slice(0, SPACE_SLOTS).forEach((x, i) => { d.space[i] = { url: cleanUrl(x && x.url), caption: cleanStr(x && x.caption, 60) }; });
  const s = r.stats || {};
  STAT_KEYS.forEach((k) => {
    const x = s[k] || {}; const mode = ['auto', 'manual', 'hide'].includes(x.mode) ? x.mode : 'auto';
    d.stats[k] = { mode, value: cleanNum(x.value, 0, k === 'attendance' ? 100 : 100000) };
  });
  const a = r.dash || {}; d.dash = { title: cleanStr(a.title, 30), percent: cleanNum(a.percent, 0, 100), presentText: cleanStr(a.presentText, 40), activities: cleanNum(a.activities, 0, 999), messages: cleanNum(a.messages, 0, 999) };
  const l = r.ledger || {};
  d.ledger = { title: cleanStr(l.title, 50), sub: cleanStr(l.sub, 60), avatar: cleanStr(l.avatar, 2), stamp: cleanStr(l.stamp, 4), rows: [0, 1, 2].map((i) => cleanStr((l.rows || [])[i], 70)), note: cleanStr(l.note, 140) };
  return d;
}
function getSiteContent() {
  const raw = getSetting(KEYS.siteContent); let obj = null;
  if (raw) { try { obj = JSON.parse(raw); } catch (e) { obj = null; } }
  return sanitizeSiteContent(obj);
}
/** یک بخش را جایگزین می‌کند و کلِ محتوای پاک‌سازی‌شده را برمی‌گرداند */
function saveSiteContentSection(section, data) {
  if (!['brand', 'hero', 'space', 'stats', 'dash', 'ledger'].includes(section)) throw new Error('بخشِ نامعتبر است.');
  const cur = getSiteContent(); cur[section] = data;
  const clean = sanitizeSiteContent(cur);
  setSetting(KEYS.siteContent, JSON.stringify(clean));
  return clean;
}

function getSetting(key) {
  const row = db.find('Settings', (s) => s.Key === key);
  return row ? row.Value : null;
}

function setSetting(key, value) {
  if (db.find('Settings', (s) => s.Key === key)) {
    db.update('Settings', (s) => s.Key === key, { Value: value });
  } else {
    db.insert('Settings', { Key: key, Value: value });
  }
}

function deleteSetting(key) {
  db.remove('Settings', (s) => s.Key === key);
}

/** true فقط اگر مدیر/مؤسس صراحتاً فعالش کرده باشد (پیش‌فرض: غیرفعال) */
function isFeatureEnabled(key) {
  return getSetting(key) === '1';
}

module.exports = {
  KEYS, getSetting, setSetting, deleteSetting, isFeatureEnabled,
  HERO_SLOTS, getHeroImages, setHeroImageSlot,
  SPACE_SLOTS, getSiteContent, saveSiteContentSection, sanitizeSiteContent, cleanUrl
};
