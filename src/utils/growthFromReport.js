/**
 * پیشنهادِ خودکارِ «رشدِ دانش‌آموز» از روی گزارشِ روزانه.
 *  - فعالیت‌ها و یادداشتِ مهارتیِ معلم ← حوزه‌هایِ مونته‌سوری (قاعده‌محور؛ بدونِ سرویسِ بیرونی)
 *  - خروجی فقط «پیشنهاد» است؛ چیزی ذخیره نمی‌شود. معلم می‌خواند، ویرایش می‌کند و تایید می‌زند.
 *  - مهارت فقط از «هنوز شروع نشده» به «در حال تمرین» پیشنهاد می‌شود؛ «تسلط» هرگز خودکار نیست.
 *  - شناسه‌ی یادداشتِ رشد قطعی است (GL-DR-<ReportID>-<Area>) تا تایید/ویرایشِ دوباره، یادداشتِ تکراری نسازد.
 */
const crypto = require('crypto');

const AREA_LABEL = { PracticalLife: 'زندگی عملی', Sensorial: 'حسی', Math: 'ریاضی', Language: 'زبان', Culture: 'فرهنگ و علوم' };
const SKILL_LABEL = {
  pl_pour: 'ریختن و انتقال (آب/دانه)', pl_button: 'دکمه/زیپ/بند کفش', pl_clean: 'نظافت و مرتب‌سازی وسایل خود', pl_care: 'مراقبت از گیاه/محیط',
  se_sort: 'تفکیک رنگ/شکل/اندازه', se_texture: 'تشخیص بافت و جنس', se_sound: 'تشخیص صداها',
  ma_count: 'شمارش تا ۱۰', ma_number: 'تشخیص اعداد و نمادها', ma_compare: 'مقایسه (کم/زیاد، کوچک/بزرگ)',
  la_vocab: 'دایره واژگان و بیان جمله', la_letters: 'آشنایی با حروف/صداها', la_listen: 'گوش‌دادن فعال و پیگیریِ دستور',
  cu_nature: 'کنجکاوی درباره‌ی طبیعت/جانوران', cu_social: 'همکاری و تعاملِ اجتماعی', cu_art: 'بیانِ هنری (نقاشی/رنگ)'
};

// کلمه‌ی کلیدی (پس از یکسان‌سازیِ ی/ک و نیم‌فاصله) ← حوزه + مهارتِ مرتبط (اختیاری)
const RULES = [
  { re: /نقاشی|کاردستی|رنگ آمیزی|رنگ‌آمیزی|خمیر|هنر|کلاژ/, area: 'Culture', skill: 'cu_art' },
  { re: /موسیقی|آواز|ریتم|ساز/, area: 'Sensorial', skill: 'se_sound' },
  { re: /قصه|داستان|کتاب/, area: 'Language', skill: 'la_listen' },
  { re: /شعر|سرود|گفتگو|گفت و گو|صحبت/, area: 'Language', skill: 'la_vocab' },
  { re: /حروف|الفبا|نوشتن/, area: 'Language', skill: 'la_letters' },
  { re: /اعداد|عدد|شمارش|ریاضی|شمردن/, area: 'Math', skill: 'ma_number' },
  { re: /مقایسه|بزرگ و کوچک|کم و زیاد/, area: 'Math', skill: 'ma_compare' },
  { re: /مواد حسی|حسی|بافت|لمس|رنگ ها|جور کردن|دسته بندی|دسته‌بندی/, area: 'Sensorial', skill: 'se_sort' },
  { re: /زندگی عملی|ریختن|دکمه|زیپ|نظافت|مرتب|ظرف|سفره/, area: 'PracticalLife', skill: null },
  { re: /گیاه|گلدان|باغچه|آبیاری/, area: 'PracticalLife', skill: 'pl_care' },
  { re: /حیاط|طبیعت|حشره|حیوان|علوم|آزمایش/, area: 'Culture', skill: 'cu_nature' },
  { re: /بازی گروهی|بازی دسته جمعی|گروهی|همکاری|دوست/, area: 'Culture', skill: 'cu_social' }
];
// یادداشتِ مهارتی ← حوزه‌ی مشاهده و/یا نشانه‌ی استعداد
const NOTE_RULES = [
  { re: /همکاری|دوست|تعامل/, area: 'Culture', skill: 'cu_social' },
  { re: /استقلال|مستقل/, area: 'PracticalLife', skill: null },
  { re: /پیشرفت چشمگیر|استعداد|خلاق|درخشان/, talent: true }
];

const norm = (s) => String(s || '').replace(/[\u064B-\u0652]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/‌/g, ' ').replace(/\s+/g, ' ').trim();
const toks = (t) => String(t || '').split(/\s*[،,\n]\s*/).map((x) => x.trim()).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
const seedOf = (s) => crypto.createHash('md5').update(String(s)).digest().readUInt32BE(0);
const pick = (arr, seed) => arr[seed % arr.length];

const OPEN = [
  '{n} امروز در {a} مشارکت داشت.',
  'امروز {n} با {a} کار کرد.',
  '{n} امروز به {a} پرداخت.',
  'در کارِ امروزِ {n}: {a}.',
  '{n} امروز {a} را انتخاب کرد و روی آن وقت گذاشت.'
];
const OBS = ['مشاهده‌ی مربی: {s}.', 'نکته‌ی مربی: {s}.', 'در این کار دیده شد: {s}.'];

/** شناسه‌ی قطعیِ یادداشتِ رشدِ ساخته‌شده از یک گزارش */
function logIdFor(reportId, area) { return `GL-DR-${reportId}-${area || 'General'}`.slice(0, 64); }

/**
 * @param {{ firstName:string, reportId:string, dateStr:string, activities?:string, skillsNotes?:string, mood?:string }} r
 * @param {Object<string,string>} statusMap وضعیتِ فعلیِ مهارت‌هایِ دانش‌آموز (SkillKey → Status)
 * @returns {{ entries:{area:string, areaLabel:string, note:string, isTalentNote:boolean, durationMinutes:number, logId:string}[],
 *             skills:{skillKey:string, label:string, area:string, areaLabel:string, from:string, to:string}[] }}
 */
function suggest(r, statusMap) {
  const n = String(r.firstName || '').trim() || 'کودک';
  const byArea = {}; const skillKeys = []; let talent = false;
  const addArea = (area, act) => { (byArea[area] = byArea[area] || { acts: [], obs: [] }); if (act && byArea[area].acts.indexOf(act) < 0) byArea[area].acts.push(act); };
  const addSkill = (k) => { if (k && skillKeys.indexOf(k) < 0) skillKeys.push(k); };

  toks(r.activities).forEach((tok) => {
    const t = norm(tok); let hit = false;
    RULES.forEach((rule) => { if (rule.re.test(t)) { addArea(rule.area, tok); addSkill(rule.skill); hit = true; } });
    if (!hit) addArea('Culture', tok); // فعالیتِ نامشخص ← کلی‌ترین حوزه؛ معلم می‌تواند عوض کند
  });
  const generalObs = [];
  toks(r.skillsNotes).forEach((tok) => {
    const t = norm(tok); let areaHit = false;
    NOTE_RULES.forEach((rule) => {
      if (!rule.re.test(t)) return;
      if (rule.talent) talent = true;
      if (rule.area) { areaHit = true; addArea(rule.area, ''); byArea[rule.area].obs.push(tok); addSkill(rule.skill); }
    });
    if (!areaHit) generalObs.push(tok); // مشاهده‌ی بدونِ حوزه‌ی مشخص ← به اولین یادداشت اضافه می‌شود
  });

  const areas = Object.keys(byArea);
  const seedBase = `${r.reportId}:${n}`;
  const entries = [];
  areas.slice(0, 3).forEach((area, idx) => {
    const g = byArea[area];
    const parts = [];
    if (g.acts.length) parts.push(pick(OPEN, seedOf(seedBase + area)).replace(/\{n\}/g, n).replace('{a}', '«' + g.acts.slice(0, 3).join('» و «') + '»'));
    const obs = g.obs.concat(idx === 0 ? generalObs : []);
    if (obs.length) parts.push(pick(OBS, seedOf(seedBase + area + 'o')).replace('{s}', obs.slice(0, 3).join('، ')));
    if (!parts.length) return;
    entries.push({ area, areaLabel: AREA_LABEL[area], note: parts.join(' '), isTalentNote: talent && idx === 0, durationMinutes: 0, logId: logIdFor(r.reportId, area) });
  });
  if (!entries.length && generalObs.length) {
    entries.push({ area: '', areaLabel: 'یادداشتِ کلی', note: `مشاهده‌ی مربی درباره‌ی ${n}: ${generalObs.slice(0, 3).join('، ')}.`, isTalentNote: talent, durationMinutes: 0, logId: logIdFor(r.reportId, '') });
  }

  const skills = skillKeys.filter((k) => SKILL_LABEL[k] && (statusMap[k] || 'NotStarted') === 'NotStarted').slice(0, 4).map((k) => {
    const area = Object.keys(AREA_LABEL).find((a) => k.indexOf({ PracticalLife: 'pl_', Sensorial: 'se_', Math: 'ma_', Language: 'la_', Culture: 'cu_' }[a]) === 0);
    return { skillKey: k, label: SKILL_LABEL[k], area, areaLabel: AREA_LABEL[area], from: 'NotStarted', to: 'Practicing' };
  });
  return { entries, skills };
}

module.exports = { suggest, logIdFor, AREA_LABEL, SKILL_LABEL };
