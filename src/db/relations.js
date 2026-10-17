/**
 * ==================================================
 *  نقشه‌ی روابطِ بین‌جدولی (شبیه‌سازیِ Foreign Key)
 * ==================================================
 * چون این دیتابیس سند-محور است (نه رابطه‌ای با FK واقعی)، این فایل به‌صورت
 * دستی مشخص می‌کند که هر جدول با چه ستونی به کدام جدولِ دیگر اشاره می‌کند.
 * از این نقشه برای دو کار استفاده می‌شود:
 *   ۱) در پنلِ «مدیریتِ دیتابیس»، قبل از حذفِ یک سطر، همه‌ی داده‌های
 *      وابسته (در جدول‌های دیگر) پیدا و به مؤسس نشان داده می‌شوند تا
 *      انتخاب کند کدام‌ها هم حذف شوند (Cascade Delete با پیش‌نمایش).
 *   ۲) نمایشِ یک برچسبِ خوانا برای هر سطر (مثلاً به‌جای PaymentID خام،
 *      «۵۰۰,۰۰۰ تومان — نقدی — ۱۴۰۴/۰۶/۱۰»).
 *
 * REVERSE_REFS[TableName] = [ { table, column, label }, ... ]
 *   یعنی: جدولِ «table» با ستونِ «column» به شناسه‌ی این جدول اشاره می‌کند.
 */

const REVERSE_REFS = {
  Users: [
    { table: 'Sessions', column: 'UserID', label: 'نشست‌های ورود' },
    { table: 'StaffProfiles', column: 'PayeeID', label: 'پروفایل و قرارداد حقوقی (مدیر)' },
    { table: 'Salaries', column: 'PayeeID', label: 'فیش‌های حقوق (مدیر)' },
    { table: 'Logs', column: 'UserID', label: 'لاگ‌های سیستم' },
    { table: 'Students', column: 'ParentUserID', label: 'دانش‌آموزانی که این کاربر ولیِ آن‌هاست' },
    { table: 'DirectMessages', column: 'FromUserId', label: 'پیام‌های ارسالی' },
    { table: 'DirectMessages', column: 'ToUserId', label: 'پیام‌های دریافتی' },
    { table: 'Announcements', column: 'AuthorUserID', label: 'اطلاعیه‌های ارسالی' },
    { table: 'ClassAlbum', column: 'TeacherUserID', label: 'عکس‌های منتشرشده' },
    { table: 'AlbumLikes', column: 'UserID', label: 'لایک‌ها' },
    { table: 'AlbumComments', column: 'UserID', label: 'کامنت‌ها' },
    { table: 'Signatures', column: 'UserID', label: 'امضای دیجیتال' },
    { table: 'ContractSignatures', column: 'SignedByUserId', label: 'امضای قراردادها' },
    { table: 'ConsentForms', column: 'CreatedByUserId', label: 'فرم‌های رضایتِ ایجادشده' },
    { table: 'ConsentSignatures', column: 'SignedByUserId', label: 'امضای فرم‌های رضایت' },
    { table: 'BulkCharges', column: 'CreatedByUserId', label: 'شارژهای گروهیِ ثبت‌شده' },
    { table: 'GrowthReports', column: 'TeacherUserID', label: 'گزارش‌های رشدِ ثبت‌شده' }
  ],
  Students: [
    { table: 'Attendance', column: 'StudentID', label: 'حضور و غیاب' },
    { table: 'Reports', column: 'StudentID', label: 'گزارش‌های روزانه' },
    { table: 'HomeFeedback', column: 'StudentID', label: 'بازخوردهای خانه' },
    { table: 'Tuitions', column: 'StudentID', label: 'شهریه‌های صادرشده' },
    { table: 'Payments', column: 'StudentID', label: 'پرداخت‌های ثبت‌شده' },
    { table: 'SkillPortfolio', column: 'StudentID', label: 'پورتفولیوی مهارت' },
    { table: 'SkillHistory', column: 'StudentID', label: 'تاریخچه‌ی مهارت' },
    { table: 'GrowthLogs', column: 'StudentID', label: 'یادداشت‌های رشد' },
    { table: 'GrowthReports', column: 'StudentID', label: 'گزارش‌های رشدِ رسمی' },
    { table: 'PaymentRequests', column: 'StudentID', label: 'درخواست‌های پرداخت' },
    { table: 'PaypingPending', column: 'StudentID', label: 'تراکنش‌های در انتظارِ پی‌پینگ' },
    { table: 'ClassAlbum', column: 'ScopeId', label: 'عکس‌های اختصاصیِ آلبوم (وقتی دامنه = دانش‌آموز)' },
    { table: 'Announcements', column: 'ScopeId', label: 'اطلاعیه‌های اختصاصی (وقتی دامنه = دانش‌آموز)' },
    { table: 'ContractSignatures', column: 'StudentID', label: 'امضای قرارداد' },
    { table: 'ConsentSignatures', column: 'StudentId', label: 'امضای فرم‌های رضایت' },
    { table: 'ConsentForms', column: 'ScopeId', label: 'فرم‌های رضایتِ اختصاصی (وقتی دامنه = دانش‌آموز)' },
    { table: 'InstallmentPlans', column: 'StudentID', label: 'طرح‌های اقساط' },
    { table: 'PaymentAllocations', column: 'StudentID', label: 'تخصیص پرداخت‌ها به اقساط' },
    { table: 'OnlinePayments', column: 'StudentID', label: 'تراکنش‌های درگاه آنلاین' },
    { table: 'StudentProfiles', column: 'StudentID', label: 'اطلاعات تکمیلی (پدر، مادر، نشانی، …)' }
  ],
  Tuitions: [
    { table: 'PaymentAllocations', column: 'TuitionID', label: 'تخصیصِ پرداخت‌ها به این قسط' }
  ],
  Payments: [
    { table: 'PaymentAllocations', column: 'PaymentID', label: 'تخصیصِ این پرداخت به اقساط' }
  ],
  Teachers: [
    { table: 'Classes', column: 'TeacherID', label: 'کلاسِ تحتِ مسئولیت' },
    { table: 'Salaries', column: 'TeacherID', label: 'فیش‌های حقوق' },
    { table: 'StaffProfiles', column: 'PayeeID', label: 'پروفایل و قرارداد حقوقی' },
    { table: 'Reports', column: 'TeacherID', label: 'گزارش‌های روزانه‌ی ثبت‌شده' },
    { table: 'GrowthLogs', column: 'TeacherID', label: 'یادداشت‌های رشدِ ثبت‌شده' }
  ],
  Classes: [
    { table: 'Students', column: 'ClassID', label: 'دانش‌آموزانِ این کلاس' },
    { table: 'Teachers', column: 'ClassID', label: 'معلمِ اختصاص‌یافته' },
    { table: 'ClassAlbum', column: 'ScopeId', label: 'عکس‌های اختصاصیِ کلاس (وقتی دامنه = کلاس)' },
    { table: 'Announcements', column: 'ScopeId', label: 'اطلاعیه‌های اختصاصیِ کلاس (وقتی دامنه = کلاس)' },
    { table: 'ConsentForms', column: 'ScopeId', label: 'فرم‌های رضایتِ اختصاصیِ کلاس (وقتی دامنه = کلاس)' },
    { table: 'GrowthReports', column: 'ClassID', label: 'گزارش‌های رشدِ این کلاس' }
  ],
  ClassAlbum: [
    { table: 'AlbumLikes', column: 'PostID', label: 'لایک‌های این پست' },
    { table: 'AlbumComments', column: 'PostID', label: 'کامنت‌های این پست' }
  ],
  ConsentForms: [
    { table: 'ConsentSignatures', column: 'ConsentFormId', label: 'امضاهای ثبت‌شده روی این فرم' }
  ],
  BulkCharges: [
    { table: 'Tuitions', column: 'BulkChargeId', label: 'شهریه‌های ایجادشده در این شارژِ گروهی' }
  ]
};

/** فهرستِ ستونِ اصلیِ (Primary Key) هر جدول — همیشه اولین ستون در schema.js */
const SCHEMA = require('./schema');
function primaryKeyColumn(table) { return SCHEMA[table] && SCHEMA[table][0]; }

/**
 * یک برچسبِ خوانا برای یک سطر می‌سازد (برای نمایش در فهرستِ نمونه‌ها هنگامِ
 * پیش‌نمایشِ حذفِ آبشاری، و در انتخاب‌گرهای مختلفِ پنلِ دیتابیس).
 */
const ROW_DESCRIBERS = {
  Users: (r) => `${r.FullName || r.Username || '—'} (${r.Role || ''})`,
  Students: (r) => r.FullName || '—',
  Teachers: (r) => r.FullName || '—',
  Classes: (r) => r.ClassName || '—',
  Attendance: (r) => `${r.Date || ''} — ${r.Status || ''}`,
  Reports: (r) => `گزارش ${r.Date || ''}`,
  HomeFeedback: (r) => `بازخورد ${r.Date || ''}`,
  Tuitions: (r) => `${r.Title || 'شهریه'} — ${Number(r.Amount || 0).toLocaleString('en-US')} تومان`,
  Payments: (r) => `${Number(r.Amount || 0).toLocaleString('en-US')} تومان — ${r.Method || ''} — ${(r.Date || '').slice(0, 10)}`,
  Salaries: (r) => `حقوقِ ${r.TeacherName || ''} — ${r.ForMonth || ''}`,
  Expenses: (r) => `${r.Title || 'هزینه'} — ${Number(r.Amount || 0).toLocaleString('en-US')} تومان`,
  OtherIncome: (r) => `${r.Title || 'درآمد'} — ${Number(r.Amount || 0).toLocaleString('en-US')} تومان`,
  SkillPortfolio: (r) => `${r.SkillKey || ''}: ${r.Status || ''}`,
  SkillHistory: (r) => `${r.SkillKey || ''}: ${r.FromStatus || ''} → ${r.ToStatus || ''}`,
  SkillPrereq: (r) => `${r.SkillKey || ''} ← ${r.ReqKey || ''} (${r.Kind || ''})`,
  GrowthLogs: (r) => `${r.Area || 'یادداشت'} — ${(r.Date || '').slice(0, 10)}`,
  GrowthReports: (r) => `گزارش رشدِ ${r.StudentName || ''} — ${r.PeriodLabel || ''}`,
  PaymentRequests: (r) => `${Number(r.Amount || 0).toLocaleString('en-US')} تومان — ${r.Status || ''}`,
  PaypingPending: (r) => `${Number(r.Amount || 0).toLocaleString('en-US')} تومان — ${r.Status || ''}`,
  Announcements: (r) => `${r.Title || r.Body || 'اطلاعیه'}`,
  DirectMessages: (r) => `${(r.Body || '').slice(0, 40)}`,
  ClassAlbum: (r) => `${r.Caption || 'عکس'} — ${r.TeacherName || ''}`,
  AlbumLikes: (r) => `لایکِ ${r.UserName || ''}`,
  AlbumComments: (r) => `${(r.Body || '').slice(0, 40)}`,
  Signatures: (r) => `امضای کاربر ${r.UserID || ''}`,
  ContractSignatures: (r) => `${r.ContractType || 'قرارداد'} — ${r.SignedByName || ''}`,
  ConsentForms: (r) => r.Title || '—',
  ConsentSignatures: (r) => `${r.SignedByName || ''} — ${r.Decision || ''}`,
  BulkCharges: (r) => `${r.Title || ''} — ${r.TargetLabel || ''}`,
  InstallmentPlans: (r) => `${r.Title || 'طرح اقساط'} — ${Number(r.TotalAmount || 0).toLocaleString('en-US')} تومان`,
  News: (r) => r.Title || '—',
  Enrollments: (r) => r.FullName || '—',
  Sessions: (r) => `نشستِ ${r.FullName || r.UserID || ''}`,
  Logs: (r) => `${r.Action || ''} — ${r.Username || ''}`,
  Settings: (r) => `${r.Key || ''} = ${r.Value || ''}`
};

function describeRow(table, row) {
  if (!row) return '—';
  const fn = ROW_DESCRIBERS[table];
  try {
    const out = fn ? fn(row) : (row[primaryKeyColumn(table)] || '—');
    return String(out || '—').trim() || '—';
  } catch (e) {
    return String(row[primaryKeyColumn(table)] || '—');
  }
}

module.exports = { REVERSE_REFS, primaryKeyColumn, describeRow };
