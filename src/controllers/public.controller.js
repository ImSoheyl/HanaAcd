const { isAlbumLive } = require('../utils/albumStatus');
const db = require('../db');
const { newId } = require('../utils/crypto');
const { getHeroImages, getSiteContent } = require('../utils/settings');
const { parseAnyDate } = require('../utils/jalali');

const MOOD_EMOJI = { Happy: '😊', Calm: '🙂', Tired: '😴', Upset: '😕', Sick: '🤒' };
const MEAL_LABEL = { Full: 'کامل میل شد 🍽️', Partial: 'تا حدی میل شد', Little: 'کم میل شد', None: 'میل نکرد' };
const SLEEP_LABEL = { Good: 'خوب خوابید 😴', Partial: 'کمی خوابید', None: 'نخوابید' };

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** GET /api/public/hero — اسلایدِ عکس‌های هیروی سایت (تا ۵ عکس، به‌ترتیبِ جایگاه)، هرچه مؤسس در پنل تعریف کند */
function getPublicHero(req, res) {
  const heroImages = getHeroImages().filter(Boolean);
  res.json({ heroImages, heroImageUrl: heroImages[0] || '' }); // heroImageUrl برای سازگاریِ عقب‌رو نگه داشته شده
}

/** GET /api/public/gallery?limit=6 — رندومِ عکس‌های تأییدشده‌ی آلبومِ کلاس‌ها برای گالریِ صفحه‌ی اول */
function getPublicGallery(req, res) {
  const limit = Math.min(parseInt(req.query.limit, 10) || 6, 12);
  const visible = db.filter('ClassAlbum', (p) => !!p.PublicVisible && p.ImageUrl && isAlbumLive(p));
  const picked = shuffle(visible).slice(0, limit).map((p) => ({ imageUrl: p.ImageUrl, caption: p.Caption || '' }));
  res.json(picked);
}

/**
 * GET /api/public/sampleReport — یک نمونه‌ی رندومِ گزارشِ روزانه (برای سازگاریِ عقب‌رو).
 * GET /api/public/sampleReports?limit=6 — چند نمونه برای نمایشِ اسلایدی؛ فقط از میانِ
 * گزارش‌هایی که مدیریت با «نمایشِ عمومی» موافقت کرده. نامِ دانش‌آموز نمایش داده می‌شود.
 */
function mapPublicReport(pick) {
  const student = db.find('Students', (s) => s.StudentID === pick.StudentID);
  const cls = student ? db.find('Classes', (c) => c.ClassID === student.ClassID) : null;
  return {
    studentName: student ? student.FullName : '',
    moodEmoji: MOOD_EMOJI[pick.Mood] || '🙂',
    meal: MEAL_LABEL[pick.Meal] || '',
    sleep: SLEEP_LABEL[pick.Sleep] || '',
    note: pick.Narrative || pick.Activities || pick.SkillsNotes || '',
    className: cls ? cls.ClassName : ''
  };
}
function getPublicSampleReport(req, res) {
  const eligible = db.filter('Reports', (r) => !!r.PublicVisible && (r.Narrative || r.Activities || r.SkillsNotes));
  if (!eligible.length) return res.json(null);
  const pick = eligible[Math.floor(Math.random() * eligible.length)];
  res.json(mapPublicReport(pick));
}
function getPublicSampleReports(req, res) {
  const limit = Math.min(parseInt(req.query.limit, 10) || 6, 10);
  const eligible = db.filter('Reports', (r) => !!r.PublicVisible && (r.Narrative || r.Activities || r.SkillsNotes));
  const picked = shuffle(eligible).slice(0, limit).map(mapPublicReport);
  res.json(picked);
}

// throttle ساده‌ی حافظه‌ای برای جلوگیری از ارسال مکرر همان شماره در کمتر از ۵ دقیقه
// (معادل CacheService.getScriptCache() در نسخه‌ی Apps Script؛ چون این سرور تک‌فرآیندی
// است نیازی به کش توزیع‌شده نیست، یک Map ساده کافی است)
const enrollThrottle = new Map();
const enrollByIp = new Map(); // ip → [timestamps]
const THROTTLE_MS = 5 * 60 * 1000;
const MAX_ENROLL_PER_IP_PER_HOUR = 10;
const MAX_NEW_ENROLLMENTS_QUEUE = 2000; // سقفِ سخت: اسپمِ انبوه نباید دیتابیسِ درون‌حافظه‌ای را باد کند
function sweepThrottles(now) {
  enrollThrottle.forEach((t, k) => { if (now - t > THROTTLE_MS) enrollThrottle.delete(k); });
  enrollByIp.forEach((arr, k) => { const keep = arr.filter((t) => now - t < 3600 * 1000); if (keep.length) enrollByIp.set(k, keep); else enrollByIp.delete(k); });
}

/** GET /api/public/news */
function getPublicNews(req, res) {
  const rows = db
    .filter('News', (n) => n.Status === 'Published')
    .map((n) => ({
      id: n.NewsID,
      title: n.Title,
      content: n.Content,
      category: n.Category,
      date: n.PublishDate,
      author: n.Author,
      imageUrls: n.ImageUrls ? String(n.ImageUrls).split(',').filter(Boolean) : []
    }))
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  res.json(rows);
}

/** GET /api/public/teachers */
function getPublicTeachersShowcase(req, res) {
  const classes = db.all('Classes');
  const classNameById = Object.fromEntries(classes.map((c) => [c.ClassID, c.ClassName]));
  const rows = db
    .filter('Teachers', (t) => t.Status === 'Active')
    .map((t) => ({
      fullName: t.FullName,
      specialty: t.Specialty || 'مربی پیش‌دبستانی',
      className: classNameById[t.ClassID] || '',
      imageUrl: t.ImageUrl || ''
    }));
  res.json(rows);
}

/**
 * GET /api/public/stats — آمارِ تجمیعیِ واقعی برای صفحه‌ی اول (بدون هیچ اطلاعاتِ شخصی).
 * هر مقدار که داده‌ی کافی نداشته باشد null برمی‌گردد تا صفحه آن را اصلاً نشان ندهد (عددِ ساختگی نداریم).
 *  - families: خانواده‌های فعال (والدینِ یکتا؛ در نبودِ اطلاعاتِ والد، تعدادِ دانش‌آموزِ فعال)
 *  - teachers: مربیانِ فعال
 *  - attendance: درصدِ حضورِ ۳۰ روزِ اخیر (فقط اگر دست‌کم ۴۰ رکورد ثبت شده باشد)
 */
/** آمارِ خودکار از دیتابیس (بدونِ بازنویسیِ دستیِ مدیر) */
function computePublicStats() {
  const students = db.filter('Students', (x) => x.Status === 'Active');
  const parentKeys = new Set();
  students.forEach((x) => {
    const k = x.ParentUserID || x.ParentPhone || x.ParentName;
    if (k) parentKeys.add(String(k).trim());
  });
  const families = parentKeys.size || students.length;
  const teachers = db.filter('Teachers', (t) => t.Status === 'Active').length;

  const since = Date.now() - 30 * 24 * 3600 * 1000;
  let present = 0, total = 0;
  db.filter('Attendance', () => true).forEach((a) => {
    const d = parseAnyDate(a.Date);
    if (!d || d.getTime() < since || d.getTime() > Date.now() + 24 * 3600 * 1000) return;
    if (a.Status === 'Present') { present += 1; total += 1; }
    else if (a.Status === 'Absent') { total += 1; }
  });
  const attendance = total >= 40 ? Math.round((present / total) * 100) : null;

  return { families: families || null, teachers: teachers || null, attendance };
}

/** GET /api/public/stats — آمارِ خودکار + بازنویسیِ دستیِ مدیر (auto | manual | hide) */
function getPublicStats(req, res) {
  const out = computePublicStats(); const ov = getSiteContent().stats;
  Object.keys(ov).forEach((k) => {
    if (ov[k].mode === 'hide') out[k] = null;
    else if (ov[k].mode === 'manual' && ov[k].value > 0) out[k] = ov[k].value;
  });
  res.set('Cache-Control', 'public, max-age=60');
  res.json(out);
}

/** GET /api/public/siteContent — لوگو/برند، عکس‌های فضا و کارت‌های نمونه (فقط مقادیرِ پاک‌سازی‌شده) */
function getPublicSiteContent(req, res) {
  const c = getSiteContent();
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ brand: c.brand, hero: c.hero, space: c.space.filter((x) => x.url), dash: c.dash, ledger: c.ledger });
}

/**
 * POST /api/public/submitEnrollment  { name, phone, course, note }
 * پورتِ submitEnrollment در Enrollment.gs — بدون نیاز به ورود، از صفحه‌ی اصلی صدا زده می‌شود.
 */
function submitEnrollment(req, res) {
  const { name, phone, course, note } = req.body || {};
  if (!name || !phone) return res.json({ success: false, message: 'نام و شماره تماس الزامی است.' });

  if (typeof name !== 'string' || typeof phone !== 'string') return res.json({ success: false, message: 'ورودی نامعتبر است.' });
  // کلیدِ throttle باید دقیقاً همان مقدارِ ذخیره‌شده باشد (قبلاً با افزودنِ کاراکترِ اضافه دور زده می‌شد) و فقط ارقام
  const cleanPhone = String(phone).replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0)).replace(/[^\d+]/g, '').slice(0, 30);
  if (cleanPhone.replace(/\D/g, '').length < 8) return res.json({ success: false, message: 'شماره تماس معتبر نیست.' });
  const now = Date.now();
  sweepThrottles(now);
  const ip = req.ip || 'unknown';
  const hits = enrollByIp.get(ip) || [];
  if (hits.length >= MAX_ENROLL_PER_IP_PER_HOUR) return res.json({ success: false, message: 'تعدادِ درخواست‌ها از این شبکه زیاد بوده؛ بعداً تلاش کنید یا تماس بگیرید.' });
  if (db.filter('Enrollments', (e) => e.Status === 'New').length >= MAX_NEW_ENROLLMENTS_QUEUE) return res.json({ success: false, message: 'ثبت‌نامِ آنلاین موقتاً در دسترس نیست؛ لطفاً تماس بگیرید.' });
  const lastSubmit = enrollThrottle.get(cleanPhone);
  if (lastSubmit && Date.now() - lastSubmit < THROTTLE_MS) {
    return res.json({ success: false, message: 'درخواست شما قبلاً ثبت شده است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.' });
  }

  db.insert('Enrollments', {
    EnrollmentID: newId('E-'),
    FullName: String(name).trim().slice(0, 100),
    Phone: cleanPhone,
    Course: String(course || '').slice(0, 100),
    Note: String(note || '').slice(0, 500),
    SubmittedAt: new Date().toISOString(),
    Status: 'New'
  });
  enrollThrottle.set(cleanPhone, Date.now());
  enrollByIp.set(ip, hits.concat(now));
  res.json({ success: true, message: 'درخواست شما با موفقیت ثبت شد. همکاران ما به‌زودی تماس می‌گیرند.' });
}

module.exports = {
  getPublicNews, getPublicTeachersShowcase, submitEnrollment,
  getPublicHero, getPublicGallery, getPublicStats, computePublicStats, getPublicSiteContent, getPublicSampleReport, getPublicSampleReports
};
