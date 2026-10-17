/**
 * قالبِ «کتابِ خاطراتِ رشد» — ۷ صفحه‌ی A4 برای هر کودک.
 * جلد · درباره‌ی من · باغِ من · لحظه‌های ماندگار · روزهای من · حرفِ مربی · پشتِ جلد
 */
/* eslint-disable */
const { escapeHtml, toPersianDigits, getFontFaceCss } = require('./helpers');
const { emojify } = require('./emoji');

const FORE = '#0E1D16', SAGE = '#1F6B45', SAGE2 = '#2E8C5B', SOFT = '#E6EFE6', HONEY = '#C68A21', CREAM = '#FBF8F0';

/** بلوک‌هایِ متنیِ «حرفِ مربی» → HTML ایمن (عنوان، پاراگراف، لیست) */
function letterHtml(blocks) {
  let out = '', inList = false;
  for (const b of blocks) {
    if (b.t === 'li') { if (!inList) { out += '<ul>'; inList = true; } out += `<li>${escapeHtml(b.text)}</li>`; continue; }
    if (inList) { out += '</ul>'; inList = false; }
    out += b.t === 'h' ? `<h4>${escapeHtml(b.text)}</h4>` : `<p>${escapeHtml(b.text)}</p>`;
  }
  return inList ? out + '</ul>' : out;
}
const fa = (v) => toPersianDigits(String(v == null ? '' : v));

function css() {
  return `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; }
body { font-family: 'Vazirmatn','Tahoma',sans-serif; color: ${FORE}; direction: rtl; }
.pg { position: relative; width: 210mm; height: 297mm; overflow: hidden; page-break-after: always; background: ${CREAM}; padding: 16mm 15mm; }
.pg:last-child { page-break-after: auto; }
.bub { position: absolute; border-radius: 50%; }
.hd { display: flex; align-items: center; gap: 10px; margin-bottom: 8mm; }
.em { width: 1.15em; height: 1.15em; vertical-align: -0.2em; display: inline-block; }
.hd i .em, .tile em .em, .mo em .em, .lvl em .em, .bd em .em { width: 1em; height: 1em; vertical-align: middle; }
.hd i { width: 11mm; height: 11mm; border-radius: 4mm; background: ${SOFT}; display: grid; place-items: center; font-style: normal; font-size: 18px; }
.hd h2 { margin: 0; font-size: 22px; font-weight: 800; } .hd small { display: block; font-size: 11px; color: #5E6A63; font-weight: 500; }
.ft { position: absolute; bottom: 8mm; left: 15mm; right: 15mm; display: flex; justify-content: space-between; font-size: 9.5px; color: #8A968F; }
/* cover */
.cover { background: linear-gradient(155deg, ${FORE} 0%, #15402B 48%, ${SAGE} 100%); color: #fff; padding: 22mm 18mm; display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center; }
.cover .brand { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 16px; position: relative; z-index: 2; }
.cover .brand img { width: 13mm; height: 13mm; object-fit: contain; border-radius: 4mm; background: #fff; padding: 1mm; }
.arch { position: relative; z-index: 2; width: 92mm; height: 118mm; border-radius: 46mm 46mm 10mm 10mm; overflow: hidden; border: 3mm solid rgba(255,255,255,.92); box-shadow: 0 18mm 30mm -14mm rgba(0,0,0,.6); background: ${SOFT}; display: grid; place-items: center; }
.arch img { width: 100%; height: 100%; object-fit: cover; } .arch b { font-size: 70px; color: ${SAGE}; }
.cover h1 { margin: 0; font-size: 34px; line-height: 1.5; font-weight: 800; position: relative; z-index: 2; } .cover h1 em { font-style: normal; color: #D3E39A; }
.cover p { margin: 4px 0 0; font-size: 14px; opacity: .85; position: relative; z-index: 2; }
.cover .yr { display: inline-block; padding: 5px 16px; border-radius: 99px; background: rgba(255,255,255,.14); font-size: 12px; margin-top: 8px; }
/* about */
.facts { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin-bottom: 8mm; }
.fact { background: #fff; border-radius: 6mm; padding: 5mm 6mm; border: 1px solid #E6E1D2; } .fact small { display: block; font-size: 10.5px; color: #7A857F; } .fact b { font-size: 16px; }
.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; }
.tile { text-align: center; padding: 7mm 3mm; border-radius: 6mm; background: ${SOFT}; } .tile em { display: block; font-style: normal; font-size: 26px; } .tile b { display: block; font-size: 22px; color: ${SAGE}; margin-top: 2px; } .tile span { font-size: 10.5px; color: #4A5650; }
.qt { margin-top: 8mm; padding: 7mm 8mm; border-radius: 6mm; background: linear-gradient(135deg, #FFF7DE, #FBF1CF); font-size: 13px; line-height: 2.1; color: #5A4A1C; }
/* garden */
.gd { border-radius: 8mm; overflow: hidden; border: 1px solid #DDE6DD; background: #fff; } .gd svg { width: 100%; height: auto; display: block; }
.lvl { display: flex; align-items: center; gap: 10px; margin: 6mm 0; padding: 5mm 6mm; border-radius: 6mm; background: ${SOFT}; } .lvl em { font-style: normal; font-size: 30px; } .lvl b { font-size: 18px; } .lvl small { display: block; color: #5E6A63; font-size: 11px; }
.ar { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4mm; margin-bottom: 6mm; } .ar div { text-align: center; font-size: 10.5px; } .ar i { display: block; height: 5px; background: #E5EAE6; border-radius: 99px; margin-top: 4px; overflow: hidden; } .ar u { display: block; height: 100%; }
.bds { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4mm; } .bd { text-align: center; padding: 4mm 2mm; border-radius: 5mm; background: #fff; border: 1px dashed #D8D2C0; opacity: .45; } .bd.on { opacity: 1; border: 1px solid ${HONEY}; background: #FFF7E1; } .bd em { display: block; font-style: normal; font-size: 22px; } .bd small { font-size: 9.5px; font-weight: 700; }
/* moments */
.ph { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; } .ph figure { margin: 0; background: #fff; padding: 3mm 3mm 9mm; border-radius: 3mm; box-shadow: 0 3mm 7mm -4mm rgba(0,0,0,.35); } .ph figure:nth-child(odd) { transform: rotate(-1.2deg); } .ph figure:nth-child(even) { transform: rotate(1.1deg); }
.ph img { width: 100%; height: 50mm; object-fit: cover; display: block; border-radius: 1.5mm; } .ph figcaption { margin-top: 2.5mm; font-size: 10.5px; line-height: 1.8; text-align: center; color: #4A5650; } .ph figcaption small { display: block; color: #98a29b; font-size: 9px; }
.empty { padding: 30mm 10mm; text-align: center; color: #7A857F; font-size: 14px; line-height: 2.2; border: 2px dashed #D8D2C0; border-radius: 8mm; background: #fff; }
/* days */
.mo { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4mm; margin-bottom: 8mm; } .mo div { text-align: center; padding: 5mm 2mm; border-radius: 5mm; background: #fff; border: 1px solid #E6E1D2; } .mo em { display: block; font-style: normal; font-size: 26px; } .mo b { display: block; font-size: 18px; color: ${SAGE}; } .mo span { font-size: 10px; color: #5E6A63; }
.rw { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 5mm; margin-bottom: 8mm; } .ring { text-align: center; padding: 5mm; border-radius: 6mm; background: ${SOFT}; } .ring b { display: block; font-size: 24px; color: ${SAGE}; } .ring span { font-size: 10.5px; color: #4A5650; }
.cl { display: flex; flex-wrap: wrap; gap: 2.5mm; } .cl i { font-style: normal; padding: 2mm 4.5mm; border-radius: 99px; background: ${SOFT}; color: ${SAGE}; font-size: 11.5px; font-weight: 700; }
/* teacher */
.nt { margin: 0 0 5mm; padding: 6mm 7mm; border-radius: 5mm; background: #fff; border-inline-start: 1.6mm solid ${HONEY}; font-size: 12.5px; line-height: 2.1; box-shadow: 0 2mm 6mm -4mm rgba(0,0,0,.25); } .nt small { display: block; margin-top: 2mm; color: #98a29b; font-size: 10px; }
.ltr { padding: 7mm 8mm; border-radius: 6mm; background: #fff; border: 1px solid #E6E1D2; font-size: 12.5px; line-height: 2.1; }
.ltr h4 { margin: 3mm 0 1mm; font-size: 13.5px; font-weight: 800; color: #3E6B52; }
.ltr h4:first-child { margin-top: 0; }
.ltr p { margin: 0 0 2.5mm; }
.ltr ul { margin: 0 0 2.5mm; padding-inline-start: 6mm; }
.ltr li { margin: 0 0 .8mm; }
.sg { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 8mm; } .sg div { text-align: center; font-size: 11px; min-width: 50mm; } .sg img { max-height: 20mm; max-width: 48mm; object-fit: contain; display: block; margin: 0 auto 1mm; } .sg b { display: block; border-top: 1px solid #C9C3B0; padding-top: 2mm; }
.back { background: linear-gradient(160deg, ${SAGE}, ${FORE}); color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 8mm; }
.back h2 { font-size: 30px; margin: 0; line-height: 1.7; } .back p { font-size: 14px; opacity: .85; line-height: 2.2; max-width: 120mm; margin: 0; }
`;
}

function head(emoji, title, sub) { return `<div class="hd"><i>${emoji}</i><div><h2>${escapeHtml(title)}</h2>${sub ? `<small>${escapeHtml(sub)}</small>` : ''}</div></div>`; }
function foot(d, n) { return `<div class="ft"><span>${escapeHtml(d.schoolName)}</span><span>${fa(n)}</span><span>کتابِ خاطراتِ ${escapeHtml(d.firstName)}</span></div>`; }

function buildMemoryBookHtml_(d) {
  const bub = (s, x, y, c) => `<div class="bub" style="width:${s}mm;height:${s}mm;inset-inline-start:${x}mm;top:${y}mm;background:${c}"></div>`;
  // 1) cover
  const cover = `<section class="pg cover">${bub(120, -40, -40, 'rgba(211,227,154,.10)')}${bub(70, 150, 190, 'rgba(255,255,255,.07)')}${bub(30, 20, 230, 'rgba(211,227,154,.14)')}
    <div class="brand">${d.logoUrl ? `<img src="${escapeHtml(d.logoUrl)}" alt="">` : ''}<span>${escapeHtml(d.schoolName)}</span></div>
    <div class="arch">${d.photoUrl ? `<img src="${escapeHtml(d.photoUrl)}" alt="">` : `<b>${escapeHtml((d.fullName || '؟')[0])}</b>`}</div>
    <div><h1>کتابِ خاطراتِ<br><em>${escapeHtml(d.firstName)}</em></h1><p>${escapeHtml(d.className || '')}</p><span class="yr">سال تحصیلی ${fa(d.yearLabel)}</span></div></section>`;
  // 2) about
  const about = `<section class="pg">${head('🌟', 'درباره‌ی من', 'کمی از آنچه مرا می‌سازد')}
    <div class="facts"><div class="fact"><small>نام</small><b>${escapeHtml(d.fullName)}</b></div><div class="fact"><small>کلاس</small><b>${escapeHtml(d.className || '—')}</b></div>
    <div class="fact"><small>تاریخ تولد</small><b>${fa(d.birthLabel || '—')}</b></div><div class="fact"><small>سن</small><b>${fa(d.ageLabel || '—')}</b></div>
    <div class="fact"><small>مربیِ من</small><b>${escapeHtml(d.teacherName || '—')}</b></div><div class="fact"><small>همراهِ همیشگی</small><b>${escapeHtml(d.parentName || '—')}</b></div></div>
    <div class="tiles"><div class="tile"><em>📒</em><b>${fa(d.stats.reports)}</b><span>گزارشِ روزانه</span></div><div class="tile"><em>📷</em><b>${fa(d.photos.length)}</b><span>لحظه‌ی ثبت‌شده</span></div><div class="tile"><em>🌱</em><b>${fa(d.garden.M)}</b><span>مهارتِ کامل‌شده</span></div></div>
    <div class="qt">«${escapeHtml(d.firstName)} هر روز یک قدم بزرگ‌تر می‌شود؛ این کتاب مجموعه‌ای از همین قدم‌های کوچک و زیباست — ثبت‌شده با عشق توسط مربیان و خانواده.»</div>${foot(d, 2)}</section>`;
  // 3) garden
  const COL = { PracticalLife: '#E9A23B', Sensorial: '#E4647A', Math: '#4C8BF5', Language: '#9B7BE0', Culture: '#2FB58A' };
  const garden = `<section class="pg">${head('🌻', 'باغِ من', 'هر مهارت، یک گیاه؛ هر گیاه، یک افتخار')}
    <div class="gd">${d.gardenSvg}</div>
    <div class="lvl"><em>${d.garden.emoji}</em><div><b>${escapeHtml(d.garden.name)}</b><small>${fa(d.garden.M)} مهارت از ${fa(d.garden.N)} مهارت کامل شده است (${fa(d.garden.pct)}٪)</small></div></div>
    <div class="ar">${d.areas.map((a) => `<div>${escapeHtml(a.label)}<br><b>${fa(a.mastered)}/${fa(a.total)}</b><i><u style="width:${a.total ? Math.round(a.mastered / a.total * 100) : 0}%;background:${COL[a.area] || SAGE2}"></u></i></div>`).join('')}</div>
    <div class="bds">${d.badges.map((b) => `<div class="bd${b[3] ? ' on' : ''}"><em>${b[0]}</em><small>${escapeHtml(b[1])}</small></div>`).join('')}</div>${foot(d, 3)}</section>`;
  // 4) moments
  const moments = `<section class="pg">${head('📷', 'لحظه‌های ماندگار', 'تصاویری که مربیان برای ما ثبت کرده‌اند')}
    ${d.photos.length ? `<div class="ph">${d.photos.slice(0, 6).map((p) => `<figure><img src="${escapeHtml(p.url)}" alt="">${p.caption || p.dateLabel ? `<figcaption>${escapeHtml(p.caption || '')}${p.dateLabel ? `<small>${fa(p.dateLabel)}</small>` : ''}</figcaption>` : ''}</figure>`).join('')}</div>` : `<div class="empty">هنوز عکسی برای ${escapeHtml(d.firstName)} در آلبوم ثبت نشده است.<br>با هر لحظه‌ی تازه، این صفحه پُر می‌شود 💛</div>`}${foot(d, 4)}</section>`;
  // 5) days
  const M = d.stats.moods, tot = Object.keys(M).reduce((a, k) => a + M[k].n, 0) || 1;
  const days = `<section class="pg">${head('☀️', 'روزهای من', 'حال‌وهوا، حضور و فعالیت‌های محبوب')}
    <div class="mo">${Object.keys(M).map((k) => `<div><em>${M[k].emoji}</em><b>${fa(M[k].n)}</b><span>${escapeHtml(M[k].label)}</span></div>`).join('')}</div>
    <div class="rw"><div class="ring"><b>${d.stats.attendanceRate === null ? '—' : fa(d.stats.attendanceRate) + '٪'}</b><span>حضور در کلاس</span></div><div class="ring"><b>${d.stats.mealRate === null ? '—' : fa(d.stats.mealRate) + '٪'}</b><span>ناهار کامل</span></div><div class="ring"><b>${d.stats.sleepRate === null ? '—' : fa(d.stats.sleepRate) + '٪'}</b><span>خوابِ خوب</span></div></div>
    <div class="hd"><i>🎨</i><div><h2 style="font-size:17px">فعالیت‌های محبوبِ من</h2></div></div>
    ${d.stats.activities.length ? `<div class="cl">${d.stats.activities.map((a) => `<i>${escapeHtml(a)}</i>`).join('')}</div>` : '<div class="empty" style="padding:12mm">با ثبتِ گزارش‌های روزانه، فعالیت‌های محبوب این‌جا می‌آید.</div>'}${foot(d, 5)}</section>`;
  // 6) teacher
  const teacher = `<section class="pg">${head('💌', 'حرفِ مربی', d.teacherName ? 'از طرفِ ' + d.teacherName : '')}
    ${d.talents.length ? d.talents.slice(0, 3).map((t) => `<p class="nt">«${escapeHtml(t.note)}»<small>${fa(t.dateLabel || '')}</small></p>`).join('') : ''}
    ${(d.letter && d.letter.length) ? `<div class="ltr">${letterHtml(d.letter)}</div>` : (d.talents.length ? '' : '<div class="empty" style="padding:20mm">یادداشت‌های مربی در طولِ سال این‌جا جمع می‌شود 🌿</div>')}
    <div class="sg"><div>${d.staffSignatureUrl ? `<img src="${escapeHtml(d.staffSignatureUrl)}" alt="">` : '<span style="display:block;height:16mm"></span>'}<b>${escapeHtml(d.teacherName || 'مربی')}</b></div></div>${foot(d, 6)}</section>`;
  // 7) back
  const back = `<section class="pg back">${bub(100, 110, -30, 'rgba(255,255,255,.07)')}${bub(60, -20, 200, 'rgba(211,227,154,.12)')}
    <div style="font-size:54px">🌱</div><h2>رشدِ ${escapeHtml(d.firstName)}<br>ادامه دارد…</h2><p>ممنون که بخشی از این سفر بودید.<br>تاریخِ تنظیم: ${fa(d.dateLabel)}</p><p style="font-size:12px;opacity:.7">${escapeHtml(d.schoolName)}</p><p style="font-size:8.5px;opacity:.45">Emoji: Twemoji (CC-BY 4.0)</p></section>`;
  return emojify(`<!DOCTYPE html><html dir="rtl" lang="fa"><head><meta charset="UTF-8"><title>کتابِ خاطراتِ ${escapeHtml(d.fullName)}</title><style>${getFontFaceCss()}${css()}</style></head><body>${cover}${about}${garden}${moments}${days}${teacher}${back}</body></html>`);
}

module.exports = { buildMemoryBookHtml_ };
