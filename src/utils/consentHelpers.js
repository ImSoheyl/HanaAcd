/**
 * کمکی‌هایِ مشترکِ «فرم‌های رضایت»: دسته‌ها، هدف‌یابی، وضعیتِ مشتق، قالب‌هایِ آماده، دفترِ ممیزی
 */
const db = require('../db');
const { newId } = require('./crypto');

const CATEGORIES = {
  Trip: 'اردو و بازدید', Photo: 'عکس و ویدئو', Health: 'سلامت و ایمنی', Pickup: 'تحویل و خروج',
  Activity: 'فعالیتِ ویژه', Policy: 'مقررات و تعهد', Other: 'سایر'
};
const STATUS_LABELS = { Draft: 'پیش‌نویس', Pending: 'در انتظارِ تأییدِ مدیریت', Approved: 'منتشرشده', Rejected: 'ردشده' };
const REMIND_GAP_MS = 12 * 3600 * 1000;

function parseJson(s, d) { if (Array.isArray(s) || (s && typeof s === 'object')) return s; try { const v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } }
function cleanCategory(c) { return CATEGORIES[c] ? c : 'Other'; }
function cleanClauses(arr) {
  const a = Array.isArray(arr) ? arr : parseJson(arr, []);
  return (Array.isArray(a) ? a : []).map((x) => String(x || '').trim().slice(0, 300)).filter(Boolean).slice(0, 8);
}

/** دانش‌آموزانِ هدفِ یک فرم؛ allActive اختیاری برایِ سرعت */
function targetsOf(form, allActive) {
  const act = allActive || db.filter('Students', (x) => x.Status === 'Active');
  const t = form.ScopeType;
  if (t === 'Student') return act.filter((s) => String(s.StudentID) === String(form.ScopeId));
  if (t === 'Class') return act.filter((s) => String(s.ClassID) === String(form.ScopeId));
  if (t === 'Classes') { const ids = parseJson(form.ScopeIds, []).map(String); return act.filter((s) => ids.indexOf(String(s.ClassID)) > -1); }
  if (t === 'Students') { const ids = parseJson(form.ScopeIds, []).map(String); return act.filter((s) => ids.indexOf(String(s.StudentID)) > -1); }
  return act;
}

function deadlineEnd(form) {
  if (!form.Deadline) return null;
  const d = new Date(String(form.Deadline).slice(0, 10) + 'T23:59:59');
  return Number.isNaN(d.getTime()) ? null : d;
}
function isExpired(form) { const e = deadlineEnd(form); return !!e && e.getTime() < Date.now(); }
function daysLeft(form) {
  const e = deadlineEnd(form); if (!e) return null;
  return Math.ceil((e.getTime() - Date.now()) / 86400000);
}
function isArchived(form) { return form.Archived === true || form.Archived === 'true' || form.Archived === 1; }
function allowDecline(form) { return !(form.AllowDecline === false || form.AllowDecline === 'false' || form.AllowDecline === 0); }

/** وضعیتِ مشتق برایِ نمایش: draft|pending|rejected|active|completed|expired|archived */
function deriveState(form, progress) {
  if (isArchived(form)) return 'archived';
  if (form.Status === 'Draft') return 'draft';
  if (form.Status === 'Pending') return 'pending';
  if (form.Status === 'Rejected') return 'rejected';
  const p = progress || { total: 0, pending: 0 };
  if (p.total > 0 && p.pending === 0) return 'completed';
  if (isExpired(form)) return 'expired';
  return 'active';
}

function personalize(text, ctx) {
  return String(text || '')
    .replace(/\{نام_فرزند\}/g, ctx.child || '…').replace(/\{نام_ولی\}/g, ctx.parent || '…')
    .replace(/\{کلاس\}/g, ctx.className || '…').replace(/\{مؤسسه\}/g, ctx.institution || 'مؤسسه');
}

function audit(session, form, studentId, action, detail) {
  try {
    const st = studentId ? db.find('Students', (s) => String(s.StudentID) === String(studentId)) : null;
    db.insert('ConsentAudit', {
      AuditID: newId('CA-'), FormID: form ? (form.ID || form) : '', FormTitle: form && form.Title ? form.Title : '', StudentID: studentId || '', StudentName: st ? st.FullName : '',
      Action: action, ActorUserID: session ? session.userId : '', ActorName: session ? session.fullName : '', ActorRole: session ? session.role : '', Detail: detail || '', At: new Date().toISOString()
    });
  } catch (e) { /* ممیزی نباید عملیات را خراب کند */ }
}

const STARTER_TEMPLATES = [
  { id: 'starter-trip', title: 'مجوزِ اردو و بازدید', category: 'Trip', allowDecline: true,
    body: 'اینجانب {نام_ولی}، ولیِ {نام_فرزند} (کلاس {کلاس})، با شرکتِ فرزندم در اردو/بازدیدِ برگزارشده توسطِ {مؤسسه} موافقت می‌کنم.\n\nمقصد: …\nتاریخ و ساعتِ حرکت: …\nساعتِ بازگشت: …\n\nمسئولیتِ همراهیِ فرزندم در طولِ برنامه بر عهده‌یِ مربیان و همراهانِ مؤسسه است.',
    clauses: ['از برنامه، مقصد و زمانِ اردو مطلع شده‌ام.', 'با همراهیِ فرزندم با مربیانِ مؤسسه موافقم.', 'شماره‌یِ تماسِ اضطراری‌ام در مؤسسه به‌روز است.'] },
  { id: 'starter-photo', title: 'رضایت‌نامه‌یِ عکس و ویدئو', category: 'Photo', allowDecline: true,
    body: 'اینجانب {نام_ولی}، ولیِ {نام_فرزند}، به مؤسسه اجازه می‌دهم از فرزندم در جریانِ فعالیت‌هایِ آموزشی عکس و ویدئو تهیه شود.\n\nاین تصاویر فقط برایِ آلبومِ خصوصیِ والدین و گزارش‌هایِ آموزشی استفاده می‌شود و بدونِ اجازه‌یِ جداگانه در شبکه‌هایِ اجتماعی یا وب‌سایتِ عمومی منتشر نخواهد شد.',
    clauses: ['استفاده از تصاویر در آلبومِ خصوصیِ والدین را می‌پذیرم.', 'می‌دانم هر زمان می‌توانم این رضایت را پس بگیرم.'] },
  { id: 'starter-emergency', title: 'اجازه‌یِ اقدامِ اورژانسی', category: 'Health', allowDecline: false,
    body: 'اینجانب {نام_ولی}، ولیِ {نام_فرزند}، در شرایطِ اضطراری که دسترسی به من ممکن نباشد، به مؤسسه اجازه می‌دهم فرزندم را برایِ دریافتِ کمک‌هایِ اولیه به نزدیک‌ترین مرکزِ درمانی منتقل کند.\n\nاطلاعاتِ ثبت‌شده‌یِ تماس و پزشکی در پرونده‌یِ فرزندم صحیح و به‌روز است.',
    clauses: ['اطلاعاتِ تماسِ اضطراری و مراقبتیِ پرونده را بازبینی کرده‌ام.', 'اقدامِ اولیه و انتقال به مرکزِ درمانی را در شرایطِ اضطراری می‌پذیرم.'] },
  { id: 'starter-pickup', title: 'مجوزِ تحویلِ کودک به فردِ دیگر', category: 'Pickup', allowDecline: true,
    body: 'اینجانب {نام_ولی}، ولیِ {نام_فرزند}، تحویلِ فرزندم را به فردِ زیر مجاز می‌دانم:\n\nنام و نسبت: …\nشماره‌یِ تماس: …\nبازه‌یِ اعتبار: …\n\nمؤسسه فقط با ارائه‌یِ مدرکِ شناسایی کودک را تحویل می‌دهد.',
    clauses: ['فردِ معرفی‌شده را شخصاً مجاز کرده‌ام.', 'می‌دانم هنگامِ تحویل مدرکِ شناسایی بررسی می‌شود.'] },
  { id: 'starter-activity', title: 'مشارکت در فعالیتِ ویژه', category: 'Activity', allowDecline: true,
    body: 'اینجانب {نام_ولی}، ولیِ {نام_فرزند}، با شرکتِ فرزندم در فعالیتِ ویژه‌یِ زیر موافقت می‌کنم:\n\nعنوان: …\nزمان: …\nلوازمِ موردنیاز: …',
    clauses: ['توضیحاتِ فعالیت را خوانده‌ام.', 'لوازمِ موردنیاز را فراهم می‌کنم.'] },
  { id: 'starter-policy', title: 'تعهدنامه‌یِ مقرراتِ مؤسسه', category: 'Policy', allowDecline: false,
    body: 'اینجانب {نام_ولی}، ولیِ {نام_فرزند}، مقرراتِ آموزشی و انضباطیِ {مؤسسه} (ساعتِ ورود و خروج، بهداشت، پوشش و رفتار) را مطالعه کرده‌ام و به رعایتِ آن متعهد می‌شوم.',
    clauses: ['مقرراتِ مؤسسه را مطالعه کرده‌ام.', 'به رعایتِ برنامه‌یِ ورود و خروج متعهدم.'] }
];

module.exports = { CATEGORIES, STATUS_LABELS, REMIND_GAP_MS, STARTER_TEMPLATES, parseJson, cleanCategory, cleanClauses, targetsOf, deadlineEnd, isExpired, daysLeft, isArchived, allowDecline, deriveState, personalize, audit };
