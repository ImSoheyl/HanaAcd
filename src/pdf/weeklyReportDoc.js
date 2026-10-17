/**
 * قالبِ «گزارشِ هفتگیِ فرزند» برای اولیا — خلاصه‌ی ۷ روزِ اخیر:
 * گزارش‌های روزانه (حال‌وهوا/وعده/خواب/فعالیت)، حضور و غیاب، و ثبت‌های رشد.
 * از همان زبانِ بصریِ growthDoc.js پیروی می‌کند تا سندهای مدرسه یک‌دست بمانند.
 */
/* eslint-disable */
const { escapeHtml, toPersianDigits } = require('./helpers');
const { toJalaali } = require('../utils/jalali');

function jShort(date) {
  if (!date) return '';
  const d = (date instanceof Date) ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  const j = toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return toPersianDigits(j.jy + '/' + ('0' + j.jm).slice(-2) + '/' + ('0' + j.jd).slice(-2));
}
function jWeekday(date) {
  const names = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
  const d = (date instanceof Date) ? date : new Date(date);
  return names[d.getDay()] || '';
}

const MOOD_MAP = { Happy: { label: 'شاد و سرحال', emoji: '😊' }, Calm: { label: 'آرام', emoji: '🙂' }, Tired: { label: 'خسته', emoji: '😴' }, Upset: { label: 'ناراحت', emoji: '😕' }, Sick: { label: 'بی‌حال/بیمار', emoji: '🤒' } };
const MEAL_MAP = { Full: 'کامل میل شد', Partial: 'تا حدی میل شد', Little: 'کم میل شد', None: 'میل نکرد' };
const SLEEP_MAP = { Good: 'خوب خوابید', Partial: 'کمی خوابید', None: 'نخوابید' };
const AREA_MAP = { PracticalLife: { label: 'زندگیِ عملی', icon: '🧺' }, Sensorial: { label: 'حسی', icon: '🧩' }, Math: { label: 'ریاضی', icon: '🔢' }, Language: { label: 'زبان', icon: '📖' }, Culture: { label: 'فرهنگ و علوم', icon: '🌍' } };

function buildWeeklyReportHtml_(data) {
  const student = data.student, periodLabel = data.periodLabel;
  const now = new Date();
  const todayLabel = jShort(now);

  const avatarHtml = student.imageUrl
    ? '<img src="' + student.imageUrl + '" class="gr-avatar">'
    : '<span class="gr-avatar gr-avatar-fallback">' + escapeHtml((student.fullName || '؟').trim().charAt(0)) + '</span>';

  const chips = [];
  if (student.className) chips.push('<span class="gr-chip">🏫 کلاس ' + escapeHtml(student.className) + '</span>');
  chips.push('<span class="gr-chip">👩‍🏫 معلم: ' + escapeHtml(student.teacherName || '—') + '</span>');

  const daysHtml = (data.days || []).map((d) => {
    const mood = MOOD_MAP[d.mood] || null;
    const rows = [];
    if (mood) rows.push('<span>' + mood.emoji + ' ' + escapeHtml(mood.label) + '</span>');
    if (d.meal && MEAL_MAP[d.meal]) rows.push('<span>🍽 ' + escapeHtml(MEAL_MAP[d.meal]) + '</span>');
    if (d.sleep && SLEEP_MAP[d.sleep]) rows.push('<span>😴 ' + escapeHtml(SLEEP_MAP[d.sleep]) + '</span>');
    return '<div class="wr-day">' +
      '<div class="wr-day-head"><b>' + escapeHtml(jWeekday(d.date)) + '</b><span>' + jShort(d.date) + '</span></div>' +
      (rows.length ? '<div class="wr-day-rows">' + rows.join('') + '</div>' : '<div class="wr-day-rows wr-empty">گزارشی ثبت نشده</div>') +
      (d.activities ? '<p>' + escapeHtml(d.activities) + '</p>' : '') +
      (d.skillsNotes ? '<p class="wr-note-teacher"><b>یادداشتِ مربی: </b>' + escapeHtml(d.skillsNotes) + '</p>' : '') +
    '</div>';
  }).join('');

  const growthHtml = (data.growthLogs || []).length
    ? '<div class="wr-growth-list">' + data.growthLogs.map((g) => {
        const area = AREA_MAP[g.area] || { label: g.area || 'عمومی', icon: '🌱' };
        return '<div class="wr-growth-item"><span class="wr-growth-icon">' + area.icon + '</span>' +
          '<div><b>' + escapeHtml(area.label) + '</b>' + (g.durationMinutes ? ' <span class="wr-dur">· ' + toPersianDigits(g.durationMinutes) + ' دقیقه</span>' : '') +
          (g.note ? '<p>' + escapeHtml(g.note) + '</p>' : '') + '</div></div>';
      }).join('') + '</div>'
    : '<p class="wr-empty">در این بازه ثبتِ رشدی وجود ندارد.</p>';

  return '' +
    '<div class="gr-report wr-report">' +
      '<div class="gr-brand-bar">' +
        '<div class="gr-brand-left">' +
          '<div class="gr-brand-mark"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="M7 10.5V16c0 1.8 2.5 3.2 5 3.2s5-1.4 5-3.2v-5.5"/></svg></div>' +
          '<div class="gr-brand-text"><span class="gr-brand-name font-hasti">پیش‌دبستانی حانا</span><span class="gr-brand-tagline">گزارشِ هفتگیِ فرزند</span></div>' +
        '</div>' +
        '<div class="gr-brand-right"><span class="gr-doc-title">خلاصه‌ی هفته</span><span class="gr-doc-code">تاریخِ صدور: ' + todayLabel + '</span></div>' +
      '</div>' +

      '<div class="gr-student-card">' + avatarHtml +
        '<div class="gr-student-info"><h1>' + escapeHtml(student.fullName) + '</h1><div class="gr-student-chips">' + chips.join('') + '</div></div>' +
        '<div class="gr-student-period"><span>بازه‌ی گزارش</span><b>' + escapeHtml(periodLabel) + '</b></div>' +
      '</div>' +

      '<div class="gr-stat-grid" style="grid-template-columns:repeat(3,1fr);">' +
        '<div class="gr-stat-card gr-stat-practicing"><span class="gr-stat-icon">📅</span><b>' + toPersianDigits(data.attendance.rate == null ? '—' : data.attendance.rate) + (data.attendance.rate == null ? '' : '٪') + '</b><span>درصد حضور در این هفته</span></div>' +
        '<div class="gr-stat-card gr-stat-mastered"><span class="gr-stat-icon">📝</span><b>' + toPersianDigits(data.days.filter((d) => d.mood).length) + '</b><span>روزِ دارایِ گزارش</span></div>' +
        '<div class="gr-stat-card gr-stat-time"><span class="gr-stat-icon">🌱</span><b>' + toPersianDigits((data.growthLogs || []).length) + '</b><span>ثبتِ رشدِ جدید</span></div>' +
      '</div>' +

      '<h2 class="gr-section-title">📋 مرورِ روز‌به‌روز</h2>' +
      '<div class="wr-days-grid">' + daysHtml + '</div>' +

      '<h2 class="gr-section-title">🌸 ثبت‌های رشد در این هفته</h2>' +
      growthHtml +

      '<div class="gr-philosophy-box"><span class="gr-philosophy-icon">🌿</span><p>این گزارش خلاصه‌ای از یک هفته‌ی حضورِ فرزندتان در آکادمی است تا در جریانِ روزهای او باشید — جایگزینِ گفت‌وگوی رودررو با مربی نیست.</p></div>' +
      '<div class="print-footer gr-footer">پیش‌دبستانی حانا — سامانه‌ی مدیریتِ یکپارچه &nbsp;•&nbsp; صادرشده در تاریخ ' + todayLabel + '</div>' +
    '</div>';
}

function getWeeklyReportPdfCss_() {
  const { getGrowthReportPdfCss_ } = require('./growthDoc');
  return getGrowthReportPdfCss_() + '' +
    '.wr-days-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:10px; margin-bottom:6px; }' +
    '.wr-day { border:1px solid #E7E5DE; border-radius:10px; padding:10px 12px; background:#FFFFFF; }' +
    '.wr-day-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:6px; }' +
    '.wr-day-head b { font-size:12px; color:#232337; }' +
    '.wr-day-head span { font-size:10px; color:#A3A1AC; }' +
    '.wr-day-rows { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:4px; }' +
    '.wr-day-rows span { font-size:10px; background:#F5F4EF; border-radius:8px; padding:3px 8px; }' +
    '.wr-day p { font-size:10.5px; color:#4A4959; margin:4px 0 0; line-height:1.7; }' +
    '.wr-note-teacher { color:#38449E !important; }' +
    '.wr-empty { color:#A3A1AC; font-size:10.5px; }' +
    '.wr-growth-list { display:grid; grid-template-columns:repeat(2,1fr); gap:10px; }' +
    '.wr-growth-item { display:flex; gap:8px; border:1px solid #E7E5DE; border-radius:10px; padding:9px 11px; background:#FBFAF8; }' +
    '.wr-growth-icon { font-size:16px; flex-shrink:0; }' +
    '.wr-growth-item b { font-size:11.5px; color:#232337; }' +
    '.wr-dur { font-size:9.5px; color:#A3A1AC; font-weight:600; }' +
    '.wr-growth-item p { margin:3px 0 0; font-size:10px; color:#6B6975; line-height:1.6; }';
}

module.exports = { buildWeeklyReportHtml_, getWeeklyReportPdfCss_ };
