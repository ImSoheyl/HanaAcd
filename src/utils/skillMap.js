/**
 * نقشه‌ی پیش‌نیازِ مهارت‌های مونته‌سوری — گراف + موتورِ «آمادگیِ ارائه‌ی بعدی».
 * فقط از ۱۶ کلیدِ موجودِ MONTESSORI_SKILL_CATALOG استفاده می‌کند (سازگار با SkillPortfolio).
 * req = پیش‌نیازِ اصلی (باید «تسلط‌یافته» باشد)، soft = کمک‌کننده (فقط امتیاز می‌دهد).
 * ⚠ یال‌ها پیشنهادِ اولیه‌اند؛ مربیِ مونته‌سوری باید تأییدشان کند.
 */
const AREAS = {
  PracticalLife: { label: 'زندگی عملی', color: '#d97706' }, Sensorial: { label: 'حسی', color: '#db2777' },
  Math: { label: 'ریاضی', color: '#2563eb' }, Language: { label: 'زبان', color: '#7c3aed' }, Culture: { label: 'فرهنگ و علوم', color: '#059669' }
};
const RAW = {
  pl_pour:    { a: 'PracticalLife', req: [], soft: [], tip: 'با انتقال دانه با دست و قاشق شروع کنید؛ سپس آب با پارچِ کوچک.' },
  pl_clean:   { a: 'PracticalLife', req: [], soft: [], tip: 'نشان دادنِ آهسته‌ی مرتب‌کردنِ یک وسیله؛ کودک تکرار می‌کند.' },
  pl_button:  { a: 'PracticalLife', req: ['pl_pour'], soft: [], tip: 'قاب‌های دکمه و زیپِ مونته‌سوری، از دکمه‌ی بزرگ شروع کنید.' },
  pl_care:    { a: 'PracticalLife', req: ['pl_pour', 'pl_clean'], soft: ['cu_nature'], tip: 'آب‌دادنِ گلدانِ کلاس با پارچِ کوچک، با برنامه‌ی ثابت.' },
  se_sort:    { a: 'Sensorial', req: [], soft: [], tip: 'تفکیکِ دو رنگ، سپس سه رنگ؛ بعد اندازه.' },
  se_texture: { a: 'Sensorial', req: [], soft: [], tip: 'تخته‌های زبر و نرم، اول با چشمِ باز بعد با چشم‌بند.' },
  se_sound:   { a: 'Sensorial', req: ['se_texture'], soft: ['la_listen'], tip: 'استوانه‌های صدا؛ جفت‌کردنِ صداهای مشابه.' },
  ma_count:   { a: 'Math', req: [], soft: ['pl_pour'], tip: 'شمارشِ اشیای واقعی با لمس کردنِ هر کدام.' },
  ma_number:  { a: 'Math', req: ['ma_count'], soft: [], tip: 'اعدادِ سنباده‌ای؛ لمس و گفتنِ نامِ عدد.' },
  ma_compare: { a: 'Math', req: ['se_sort'], soft: ['ma_count'], tip: 'مقایسه‌ی دو شیء: «کدام بزرگ‌تر است؟» با وسایل ملموس.' },
  la_listen:  { a: 'Language', req: [], soft: [], tip: 'بازیِ دستورهای یک‌مرحله‌ای، سپس دو مرحله‌ای.' },
  la_vocab:   { a: 'Language', req: ['la_listen'], soft: [], tip: 'کارت‌های نام‌گذاریِ اشیای واقعی و گفتگوی روزانه.' },
  la_letters: { a: 'Language', req: ['la_vocab', 'se_sound'], soft: [], tip: 'حروفِ سنباده‌ای؛ اول صدا، بعد شکل.' },
  cu_social:  { a: 'Culture', req: [], soft: ['la_listen'], tip: 'کارهای گروهی کوچک؛ نوبت‌دهی و تشکر.' },
  cu_nature:  { a: 'Culture', req: ['se_sort'], soft: ['la_vocab'], tip: 'طبقه‌بندیِ برگ‌ها/جانوران؛ مشاهده‌ی طبیعت در حیاط.' },
  cu_art:     { a: 'Culture', req: ['se_texture'], soft: ['pl_pour'], tip: 'نقاشی با مواد متنوع؛ بدون الگوی از پیش‌تعیین‌شده.' }
};

const KEYS = Object.keys(RAW), MAX_REQ = 4;
const DEFAULT_EDGES = [];
KEYS.forEach((k) => { RAW[k].req.forEach((r) => DEFAULT_EDGES.push({ key: k, req: r, kind: 'req' })); RAW[k].soft.forEach((r) => DEFAULT_EDGES.push({ key: k, req: r, kind: 'soft' })); });

/** از فهرستِ یال‌ها گراف می‌سازد؛ یالِ نامعتبر/تکراری/چرخه/بیش از ۴ پیش‌نیاز → Error (پیامِ فارسی). */
function buildGraph(edges) {
  const E = edges || DEFAULT_EDGES, req = {}, soft = {}, seen = {};
  KEYS.forEach((k) => { req[k] = []; soft[k] = []; });
  E.forEach((e) => {
    if (!e || !RAW[e.key] || !RAW[e.req] || e.key === e.req) throw new Error('یالِ نامعتبر در فهرستِ پیش‌نیازها.');
    const id = e.key + '>' + e.req; if (seen[id]) throw new Error('یالِ تکراری: ' + id); seen[id] = 1;
    (e.kind === 'soft' ? soft : req)[e.key].push(e.req);
  });
  KEYS.forEach((k) => { if (req[k].length > MAX_REQ) throw new Error('هر مهارت حداکثر ' + MAX_REQ + ' پیش‌نیازِ اصلی می‌تواند داشته باشد.'); });
  const lvl = {};
  const levelOf = (k, stack) => {
    if (lvl[k]) return lvl[k];
    if (stack.includes(k)) throw new Error('این تغییر چرخه می‌سازد: ' + stack.concat(k).join(' → '));
    return (lvl[k] = 1 + Math.max(0, ...req[k].map((r) => levelOf(r, stack.concat(k)))));
  };
  KEYS.forEach((k) => levelOf(k, []));
  const unlocks = {}; KEYS.forEach((k) => { unlocks[k] = []; }); KEYS.forEach((k) => req[k].forEach((r) => unlocks[r].push(k)));
  const nodes = KEYS.map((k) => ({ key: k, area: RAW[k].a, level: lvl[k], req: req[k], soft: soft[k], unlocks: unlocks[k], tip: RAW[k].tip }));
  return { nodes, byKey: Object.fromEntries(nodes.map((n) => [n.key, n])), maxLevel: Math.max(...nodes.map((n) => n.level)), edges: E };
}
const DEFAULT_GRAPH = buildGraph();

const DAY = 86400000, STALL_DAYS = 21;
const days = (iso, now) => { const t = new Date(iso).getTime(); return isFinite(t) ? Math.floor((now - t) / DAY) : 0; };

/** statusMap: { key: {status, updatedAt} } → وضعیتِ هر گره + خلاصه + «ارائه‌ی بعدی» (g: گرافِ سفارشی یا پیش‌فرض) */
function evaluate(statusMap, now = Date.now(), g = DEFAULT_GRAPH) {
  const st = (k) => (statusMap[k] && statusMap[k].status) || 'NotStarted', B = g.byKey;
  const nodes = g.nodes.map((n) => {
    const s = st(n.key), missing = n.req.filter((r) => st(r) !== 'Mastered');
    const state = s === 'Mastered' ? 'Mastered' : s === 'Practicing' ? 'Practicing'
      : !missing.length ? 'Ready' : missing.every((r) => st(r) === 'Practicing') ? 'Soon' : 'Locked';
    const age = s === 'Practicing' ? days(statusMap[n.key].updatedAt, now) : 0;
    return { key: n.key, state, status: s, missing, stalled: s === 'Practicing' && age >= STALL_DAYS, practicingDays: age, softDone: n.soft.filter((r) => st(r) === 'Mastered').length };
  });
  const areas = {}; Object.keys(AREAS).forEach((a) => { areas[a] = { total: 0, mastered: 0, practicing: 0 }; });
  nodes.forEach((n) => { const a = areas[B[n.key].area]; a.total++; if (n.state === 'Mastered') a.mastered++; if (n.state === 'Practicing') a.practicing++; });
  const maxM = Math.max(...Object.values(areas).map((a) => a.mastered));
  const cand = nodes.filter((n) => n.state === 'Ready' || n.state === 'Soon' || n.stalled).map((n) => {
    const nu = B[n.key].unlocks.length, base = n.stalled ? 80 : n.state === 'Ready' ? 100 : 40;
    const score = base + nu * 10 + (maxM - areas[B[n.key].area].mastered) * 3 + n.softDone * 5;
    const reason = n.stalled ? `${n.practicingDays} روز است در حال تمرین است؛ شاید وقتِ ارائه‌ی دوباره یا ساده‌تر کردنِ فعالیت باشد.`
      : n.state === 'Ready' ? (B[n.key].req.length ? 'همه‌ی پیش‌نیازها تسلط یافته‌اند.' : 'نقطه‌ی شروعِ مناسب؛ پیش‌نیازی ندارد.')
      : 'پیش‌نیازِ آن در حال تمرین است؛ به‌زودی آماده می‌شود.';
    return { key: n.key, kind: n.stalled ? 'stalled' : n.state, score, reason, unlocksCount: nu };
  }).sort((x, y) => y.score - x.score);
  const mastered = nodes.filter((n) => n.state === 'Mastered').length;
  return { nodes, byKey: Object.fromEntries(nodes.map((n) => [n.key, n])), areas, next: cand.slice(0, 3), summary: { total: nodes.length, mastered, practicing: nodes.filter((n) => n.state === 'Practicing').length, ready: nodes.filter((n) => n.state === 'Ready').length, percent: Math.round((mastered / nodes.length) * 100) } };
}

module.exports = { AREAS, KEYS, MAX_REQ, NODES: DEFAULT_GRAPH.nodes, MAX_LEVEL: DEFAULT_GRAPH.maxLevel, DEFAULT_EDGES, DEFAULT_GRAPH, STALL_DAYS, buildGraph, evaluate };
