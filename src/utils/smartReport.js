/**
 * نویسنده‌ی گزارشِ روزانه — از چند ضربه‌ی معلم یک متنِ گرم و دقیق برای ولی می‌سازد.
 *  • پایه: قالب‌های متنیِ متنوع (بدونِ هیچ سرویسِ بیرونی؛ همیشه کار می‌کند)
 *  • اختیاری: اگر ANTHROPIC_API_KEY تنظیم شده باشد، متن توسطِ Claude روان‌تر می‌شود
 *    (بدونِ افزودنِ اطلاعاتِ تازه؛ هر خطا → همان متنِ قالبی).
 *  • «پیشنهادِ امشب در خانه» از مهارت‌هایِ در حالِ تمرینِ همان کودک ساخته می‌شود.
 */
const crypto = require('crypto');

const MOOD = {
  Happy: ['امروز {n} سرحال و پُرانرژی بود و با لبخند در کلاس حضور داشت.', '{n} امروز حالِ خیلی خوبی داشت؛ پر از شور و خنده.', 'امروز از آن روزهایی بود که {n} با شادی همه‌ی کلاس را گرم کرد.'],
  Calm: ['امروز {n} آرام و متمرکز بود.', '{n} امروز با آرامش و حوصله در فعالیت‌ها شرکت کرد.', 'روزِ آرام و دلنشینی برای {n} بود.'],
  Tired: ['امروز {n} کمی خسته به نظر می‌رسید و ما با ملایمت همراهش بودیم.', '{n} امروز انرژیِ کمتری داشت؛ فرصتِ استراحتِ بیشتری به او دادیم.'],
  Upset: ['امروز {n} در چند لحظه دل‌گیر بود؛ با گفت‌وگو و آغوشِ مربی دوباره آرام شد.', '{n} امروز کمی ناراحت بود و ما کنارش ماندیم تا حالش بهتر شود.'],
  Sick: ['{n} امروز بی‌حال به نظر می‌رسید؛ لطفاً سلامتش را در خانه هم زیرِ نظر داشته باشید.', 'امروز حالِ عمومیِ {n} چندان خوب نبود و بیشتر استراحت کرد.']
};
const MEAL = { Full: ['غذایش را کامل و با اشتها خورد.', 'غذایش را تا آخر میل کرد.'], Partial: ['بخشی از غذایش را خورد.', 'غذا را تا حدی میل کرد.'], Little: ['اشتهای کمی داشت و غذا را کم خورد.', 'امروز غذای کمی خورد.'], None: ['امروز غذا میل نکرد؛ اگر در خانه هم کم‌اشتهاست خبر بدهید.'] };
const SLEEP = { Good: ['خوابِ آرامی هم داشت.', 'در زمانِ استراحت راحت خوابید.'], Partial: ['کمی در زمانِ استراحت خوابید.'], None: ['در زمانِ استراحت نخوابید و بیدار ماند.'] };
const OPEN_ACT = ['در فعالیت‌های «{a}» مشارکت داشت', 'امروز با علاقه در «{a}» شرکت کرد', 'بخشِ مهمی از روزش به «{a}» گذشت'];
const CLOSE = ['ممنون که همراهِ ما هستید 🌱', 'منتظرِ دیدنِ دوباره‌ی لبخندش هستیم 💛', 'هر روز یک قدمِ کوچکِ تازه برمی‌دارد.', 'از همراهی‌تان سپاسگزاریم.'];

// مهارت → پیشنهادِ خانگیِ ساده و عملی
const TIPS = {
  pl_pour: 'امشب هنگامِ شام بگذارید خودش برای همه آب بریزد (ریختنِ کمی آب اشکالی ندارد).',
  pl_button: 'امشب لباسِ خواب را خودش دکمه/زیپ کند و شما فقط تماشا کنید.',
  pl_clean: 'پیش از خواب از او بخواهید اسباب‌بازی‌هایش را سرِ جایشان بگذارد؛ آن را به یک بازیِ کوتاه تبدیل کنید.',
  pl_care: 'یک گلدان یا گیاه را به او بسپارید تا امشب خودش آب بدهد.',
  se_sort: 'چند دکمه یا میوه‌ی رنگی بریزید و بخواهید بر اساسِ رنگ یا اندازه جدا کنند.',
  se_texture: 'چشم‌بسته یک چیزِ نرم و یک چیزِ زبر به او بدهید و بپرسید: «کدام نرم است؟»',
  se_sound: 'پنج دقیقه ساکت بنشینید و با هم بشمارید چند صدا می‌شنوید.',
  ma_count: 'پله‌ها یا قاشق‌ها را با هم تا ۱۰ بشمارید.',
  ma_number: 'روی در و ساعت و کتاب‌ها دنبالِ عددها بگردید («عددِ ۳ را پیدا کن!»).',
  ma_compare: 'دو لیوان با مقدارِ آبِ متفاوت بگذارید و بپرسید: «کدام بیشتر است؟»',
  la_vocab: 'امشب از او بخواهید روزش را در سه جمله برایتان تعریف کند.',
  la_letters: 'حرفِ اولِ اسمش را در اطراف پیدا کنید: «چه چیزهایی با این صدا شروع می‌شوند؟»',
  la_listen: 'یک بازیِ «سه دستور»: «برو، کتاب را بیاور و روی میز بگذار!»',
  cu_nature: 'اگر ممکن است چند دقیقه بیرون بروید و یک برگ یا حشره را با هم تماشا کنید.',
  cu_social: 'امشب از او بخواهید در چیدنِ سفره یا کاری در خانه به شما کمک کند و تشکرش کنید.',
  cu_art: 'کاغذ و مدادرنگی بدهید و بخواهید «بهترین لحظه‌ی امروز» را نقاشی کند.'
};
const AREA_TIP = { PracticalLife: 'pl_clean', Sensorial: 'se_sort', Math: 'ma_count', Language: 'la_vocab', Culture: 'cu_art' };
const MOOD_TIP = { Tired: 'امشب کمی زودتر بخوابد و یک قصه‌ی کوتاه قبل از خواب بخوانید.', Upset: 'پنج دقیقه آغوش و گفت‌وگو درباره‌ی احساسش کمک می‌کند آرام‌تر بخوابد.', Sick: 'استراحت و مایعاتِ گرم؛ اگر تب یا علامتِ دیگری دیدید با مربی در تماس باشید.' };

function pick(arr, seed, off) { return arr[(seed + (off || 0)) % arr.length]; }
function seedOf(s) { return crypto.createHash('md5').update(String(s)).digest().readUInt32BE(0); }
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const toks = (t) => String(t || '').split(/\s*[،,]\s*/).map(clean).filter(Boolean);

/**
 * @param {{ firstName:string, mood?:string, meal?:string, sleep?:string, activities?:string, skillsNotes?:string,
 *           practicing?:{key:string,area:string}[], area?:string, variant?:number, seedKey?:string }} i
 * @returns {{ text:string, tip:string }}
 */
function compose(i) {
  const n = clean(i.firstName) || 'کودک', seed = seedOf((i.seedKey || n) + ':' + (i.variant || 0));
  const parts = [];
  if (MOOD[i.mood]) parts.push(pick(MOOD[i.mood], seed).replace(/\{n\}/g, n));
  const eat = MEAL[i.meal] ? pick(MEAL[i.meal], seed, 1) : '', slp = SLEEP[i.sleep] ? pick(SLEEP[i.sleep], seed, 2) : '';
  if (eat && slp) parts.push(eat.replace(/\.$/, '') + ' و ' + slp);
  else if (eat || slp) parts.push(eat || slp);
  const acts = toks(i.activities).slice(0, 3);
  if (acts.length) parts.push(pick(OPEN_ACT, seed, 3).replace('{a}', acts.join('» و «')) + '.');
  const sk = toks(i.skillsNotes).slice(0, 3);
  if (sk.length) parts.push('در مشاهده‌های امروز: ' + sk.join('، ') + '.');
  if (!parts.length) parts.push(n + ' امروز روزِ خوبی را در کنارِ دوستانش گذراند.');
  // پیشنهادِ خانگی: مهارتِ در حالِ تمرین ← حوزه‌ی هدف ← حالِ کودک
  let tip = '';
  const pr = (i.practicing || []).filter((p) => TIPS[p.key]);
  if (MOOD_TIP[i.mood]) tip = MOOD_TIP[i.mood];
  else if (pr.length) tip = TIPS[pr[seed % pr.length].key];
  else if (i.area && TIPS[AREA_TIP[i.area]]) tip = TIPS[AREA_TIP[i.area]];
  else tip = TIPS[Object.keys(TIPS)[seed % Object.keys(TIPS).length]];
  parts.push(pick(CLOSE, seed, 4));
  return { text: parts.join(' '), tip };
}

/** بازنویسیِ اختیاری با Claude (فقط روان‌سازی؛ بدونِ افزودنِ واقعیتِ تازه). هر خطا → null */
async function polish(text, tip, firstName) {
  const key = process.env.ANTHROPIC_API_KEY; if (!key) return null;
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: 400,
        system: 'تو دستیارِ نوشتنِ گزارشِ روزانه‌ی کودکستان هستی. متنِ داده‌شده را به فارسیِ گرم، ساده و صمیمی برای ولی بازنویسی کن. فقط همان اطلاعات را بگو؛ چیزِ تازه اضافه نکن، تشخیصِ پزشکی نده، حداکثر ۴ جمله. خروجی فقط خودِ متن باشد.',
        messages: [{ role: 'user', content: `نامِ کودک: ${firstName}\nمتن:\n${text}` }] })
    });
    if (!r.ok) return null;
    const j = await r.json(); const out = clean(j && j.content && j.content[0] && j.content[0].text);
    return out && out.length > 20 && out.length < 900 ? out : null;
  } catch (e) { return null; } finally { clearTimeout(to); }
}

module.exports = { compose, polish, TIPS };
