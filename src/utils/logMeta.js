/** پورتِ LOG_CATEGORY_MAP_ / LOG_ACTION_LABELS_ / LOG_SEVERITY_MAP_ / LOG_CATEGORY_LABELS_ از Founder.gs */

const CATEGORY_MAP = {
  LOGIN_SUCCESS: 'auth', LOGIN_FAILED: 'auth', PASSWORD_CHANGED: 'auth', PASSWORD_RESET: 'auth',
  STUDENT_ADDED: 'students', STUDENT_UPDATED: 'students', STUDENT_STATUS_TOGGLED: 'students', STUDENT_MOVED_CLASS: 'students',
  TEACHER_ADDED: 'teachers', TEACHER_UPDATED: 'teachers', TEACHER_STATUS_TOGGLED: 'teachers',
  MANAGER_ADDED: 'managers', MANAGER_UPDATED: 'managers', MANAGER_STATUS_TOGGLED: 'managers',
  CLASS_ADDED: 'classes', CLASS_UPDATED: 'classes', CLASS_DELETED: 'classes', CLASS_TEACHER_ASSIGNED: 'classes',
  TUITION_ADDED: 'finance', TUITION_UPDATED: 'finance', TUITION_DELETED: 'finance', TUITION_INSTALLMENTS_ADDED: 'finance',
  PAYMENT_RECORDED: 'finance', PAYMENT_UPDATED: 'finance', PAYMENT_DELETED: 'finance',
  EXPENSE_ADDED: 'finance', EXPENSE_UPDATED: 'finance', EXPENSE_DELETED: 'finance',
  SALARY_PAID: 'finance', SALARY_UPDATED: 'finance', SALARY_DELETED: 'finance',
  INCOME_ADDED: 'finance', INCOME_UPDATED: 'finance', INCOME_DELETED: 'finance',
  NEWS_ADDED: 'news', NEWS_UPDATED: 'news', NEWS_STATUS_TOGGLED: 'news', NEWS_DELETED: 'news',
  ENROLLMENT_STATUS_UPDATED: 'enrollment',
  ATTENDANCE_SAVED: 'attendance',
  PROFILE_PHOTO_CHANGED: 'profile',
  GROWTH_LOG_ADDED: 'students',
  DB_ROW_DELETED: 'database', DB_TABLE_TRUNCATED: 'database', DB_BACKUP_EXPORTED: 'database', DB_BACKUP_IMPORTED: 'database',
  DB_VAULT_UNLOCKED: 'database', DB_VAULT_DENIED: 'database', DB_ROW_INSERTED: 'database', DB_ROW_UPDATED: 'database',
  CONSENT_FORM_CREATED: 'consent', CONSENT_FORM_APPROVED: 'consent', CONSENT_FORM_REJECTED: 'consent',
  CONSENT_FORM_DELETED: 'consent', CONSENT_FORM_SIGNED: 'consent', CONSENT_FORM_DECLINED: 'consent'
};

const ACTION_LABELS = {
  LOGIN_SUCCESS: 'ورود موفق', LOGIN_FAILED: 'تلاش ورود ناموفق', PASSWORD_CHANGED: 'تغییر رمز عبور شخصی', PASSWORD_RESET: 'بازنشانی رمز عبور',
  STUDENT_ADDED: 'افزودن دانش‌آموز', STUDENT_UPDATED: 'ویرایش اطلاعات دانش‌آموز', STUDENT_STATUS_TOGGLED: 'تغییر وضعیت فعال/غیرفعال دانش‌آموز', STUDENT_MOVED_CLASS: 'جابجایی کلاس دانش‌آموز',
  TEACHER_ADDED: 'افزودن معلم', TEACHER_UPDATED: 'ویرایش اطلاعات معلم', TEACHER_STATUS_TOGGLED: 'تغییر وضعیت فعال/غیرفعال معلم',
  MANAGER_ADDED: 'افزودن مدیر', MANAGER_UPDATED: 'ویرایش اطلاعات مدیر', MANAGER_STATUS_TOGGLED: 'تغییر وضعیت فعال/غیرفعال مدیر',
  CLASS_ADDED: 'افزودن کلاس', CLASS_UPDATED: 'ویرایش کلاس', CLASS_DELETED: 'حذف کلاس', CLASS_TEACHER_ASSIGNED: 'تخصیص معلم به کلاس',
  TUITION_ADDED: 'ثبت شهریه', TUITION_UPDATED: 'ویرایش شهریه', TUITION_DELETED: 'حذف شهریه', TUITION_INSTALLMENTS_ADDED: 'ثبت شهریه‌ی تقسیطی',
  PAYMENT_RECORDED: 'ثبت پرداخت', PAYMENT_UPDATED: 'ویرایش پرداخت', PAYMENT_DELETED: 'حذف پرداخت',
  EXPENSE_ADDED: 'ثبت هزینه', EXPENSE_UPDATED: 'ویرایش هزینه', EXPENSE_DELETED: 'حذف هزینه',
  SALARY_PAID: 'پرداخت حقوق معلم', SALARY_UPDATED: 'ویرایش رکورد حقوق', SALARY_DELETED: 'حذف رکورد حقوق',
  INCOME_ADDED: 'ثبت درآمد جدید', INCOME_UPDATED: 'ویرایش درآمد', INCOME_DELETED: 'حذف درآمد',
  NEWS_ADDED: 'افزودن خبر', NEWS_UPDATED: 'ویرایش خبر', NEWS_STATUS_TOGGLED: 'تغییر وضعیت انتشار خبر', NEWS_DELETED: 'حذف خبر',
  ENROLLMENT_STATUS_UPDATED: 'به‌روزرسانی درخواست ثبت‌نام',
  ATTENDANCE_SAVED: 'ثبت حضور و غیاب کلاس',
  PROFILE_PHOTO_CHANGED: 'تغییر عکس پروفایل',
  GROWTH_LOG_ADDED: 'ثبت رشد/مشاهده‌ی مونته‌سوری',
  STUDENT_MOVED_CLASS: 'جابجایی کلاس دانش‌آموز',
  DB_ROW_DELETED: 'حذف رکورد دیتابیس', DB_TABLE_TRUNCATED: 'خالی‌کردن کامل یک جدول', DB_BACKUP_EXPORTED: 'دریافت پشتیبان دیتابیس', DB_BACKUP_IMPORTED: 'بازگردانی پشتیبان دیتابیس',
  DB_VAULT_UNLOCKED: 'ورود موفق به پنل دیتابیس', DB_VAULT_DENIED: 'تلاش ناموفق برای ورود به پنل دیتابیس', DB_ROW_INSERTED: 'افزودن سطر در دیتابیس', DB_ROW_UPDATED: 'ویرایش سطر در دیتابیس',
  CONSENT_FORM_CREATED: 'ساخت فرم رضایت', CONSENT_FORM_APPROVED: 'تایید فرم رضایت', CONSENT_FORM_REJECTED: 'رد فرم رضایت',
  CONSENT_FORM_DELETED: 'حذف فرم رضایت', CONSENT_FORM_SIGNED: 'امضای فرم رضایت توسط ولی', CONSENT_FORM_DECLINED: 'رد فرم رضایت توسط ولی'
};

const SEVERITY_MAP = {
  LOGIN_FAILED: 'danger',
  CLASS_DELETED: 'danger', TUITION_DELETED: 'danger', PAYMENT_DELETED: 'danger',
  EXPENSE_DELETED: 'danger', SALARY_DELETED: 'danger', INCOME_DELETED: 'danger', NEWS_DELETED: 'danger',
  DB_ROW_DELETED: 'danger', DB_TABLE_TRUNCATED: 'danger', DB_BACKUP_IMPORTED: 'danger', DB_VAULT_DENIED: 'danger', CONSENT_FORM_REJECTED: 'danger', CONSENT_FORM_DELETED: 'danger', CONSENT_FORM_DECLINED: 'danger',
  DB_ROW_UPDATED: 'warning',
  STUDENT_STATUS_TOGGLED: 'warning', TEACHER_STATUS_TOGGLED: 'warning', MANAGER_STATUS_TOGGLED: 'warning',
  NEWS_STATUS_TOGGLED: 'warning', PASSWORD_RESET: 'warning',
  LOGIN_SUCCESS: 'success', STUDENT_ADDED: 'success', TEACHER_ADDED: 'success', MANAGER_ADDED: 'success',
  CLASS_ADDED: 'success', TUITION_ADDED: 'success', PAYMENT_RECORDED: 'success', EXPENSE_ADDED: 'success',
  SALARY_PAID: 'success', INCOME_ADDED: 'success', NEWS_ADDED: 'success', DB_BACKUP_EXPORTED: 'success', DB_VAULT_UNLOCKED: 'success', DB_ROW_INSERTED: 'success', CONSENT_FORM_CREATED: 'success', CONSENT_FORM_APPROVED: 'success', CONSENT_FORM_SIGNED: 'success'
};

const CATEGORY_LABELS = {
  auth: 'ورود و امنیت', students: 'دانش‌آموزان', teachers: 'معلمان', managers: 'مدیران',
  classes: 'کلاس‌ها', finance: 'مالی', news: 'اخبار', enrollment: 'ثبت‌نام',
  attendance: 'حضور و غیاب', profile: 'پروفایل', database: 'دیتابیس', consent: 'فرم‌های رضایت', other: 'سایر'
};


/* ---------- تکمیلِ برچسب‌ها: رخدادهایی که قبلاً به‌صورت کدِ انگلیسی نمایش داده می‌شدند ---------- */
Object.assign(ACTION_LABELS, {
  LOGIN_LOCKED: 'قفل‌شدنِ حساب پس از تلاش‌های ناموفق', LOGIN_BLOCKED_LOCKED: 'ورودِ مسدود (حساب قفل است)',
  ALBUM_POST_ADDED: 'افزودن عکس به آلبوم', ALBUM_POST_DELETED: 'حذف عکس از آلبوم', ALBUM_POSTS_UPDATED: 'ویرایش عکس‌های آلبوم',
  ALBUM_PUBLIC_VISIBLE_TOGGLED: 'تغییر نمایشِ عمومیِ آلبوم', REPORT_PUBLIC_VISIBLE_TOGGLED: 'تغییر نمایشِ عمومیِ گزارش',
  ANNOUNCEMENT_SENT: 'ارسال اعلان', ANNOUNCEMENT_DELETED: 'حذف اعلان', ANNOUNCEMENT_REVIEW: 'بررسیِ اعلان توسط مدیر',
  DM_BULK_SENT: 'ارسال پیامِ گروهی', MESSAGE_POLICY: 'تغییر سیاستِ پیام‌رسانی',
  MESSAGE_FLAG_PIN: 'سنجاق‌کردنِ پیام', MESSAGE_FLAG_UNPIN: 'برداشتنِ سنجاقِ پیام', MESSAGE_FLAG_STAR: 'نشان‌دارکردنِ پیام',
  MESSAGE_FLAG_UNSTAR: 'برداشتنِ نشانِ پیام', MESSAGE_FLAG_ARCHIVE: 'بایگانیِ پیام', MESSAGE_FLAG_UNARCHIVE: 'خروج پیام از بایگانی',
  MESSAGE_FLAG_MUTE: 'بی‌صدا کردنِ گفتگو', MESSAGE_FLAG_UNMUTE: 'فعال‌کردنِ صدای گفتگو',
  BULK_TUITION_ADDED: 'ثبتِ گروهیِ شهریه', TUITION_CONVERTED_TO_INSTALLMENTS: 'تبدیلِ شهریه به اقساط',
  PAYMENT_REQUEST_SUBMITTED: 'ارسالِ درخواستِ پرداخت', PAYMENT_REQUEST_EDITED: 'ویرایشِ درخواستِ پرداخت', PAYMENT_REQUEST_DELETED: 'حذفِ درخواستِ پرداخت',
  PAYMENT_SETTINGS_UPDATED: 'ویرایشِ تنظیماتِ پرداخت', PAYPING_PAYMENT_VERIFIED: 'تأییدِ پرداختِ آنلاین (پی‌پینگ)',
  ZARINPAL_PAYMENT_STARTED: 'شروعِ پرداختِ آنلاین (زرین‌پال)', ZARINPAL_PAYMENT_VERIFIED: 'تأییدِ پرداختِ آنلاین (زرین‌پال)',
  CHILD_PHOTO_CHANGED: 'تغییر عکسِ کودک', HERO_IMAGE_CHANGED: 'تغییر تصویرِ صفحه‌ی اصلی', HERO_IMAGE_REMOVED: 'حذف تصویرِ صفحه‌ی اصلی',
  INSTITUTION_STAMP_UPDATED: 'ویرایشِ مُهرِ مجموعه', SIGNATURE_UPDATED: 'ثبت/ویرایشِ امضای دیجیتال',
  CONTRACT_SIGNED_BY_PARENT: 'امضای قرارداد توسط ولی', ENROLLMENT_CONTRACTS_REISSUED: 'صدورِ مجددِ قراردادهای ثبت‌نام',
  CONSENT_STATUS_PDF_DOWNLOADED: 'دریافتِ PDF وضعیتِ فرم رضایت', CONSENT_FORM_PUBLISHED: 'انتشارِ فرم رضایت', CONSENT_FORM_DRAFT_SAVED: 'ذخیره‌ی پیش‌نویسِ فرم رضایت',
  DAILY_REPORT_SAVED: 'ثبتِ گزارشِ روزانه', DAILY_REPORT_BULK_SAVED: 'ثبتِ گروهیِ گزارشِ روزانه', HOME_FEEDBACK_SAVED: 'ثبتِ بازخوردِ خانه توسط ولی',
  GROWTH_LOG_DELETED: 'حذفِ یادداشتِ رشد', GROWTH_REPORT_CREATED: 'ایجادِ کارنامه‌ی رشد', GROWTH_REPORT_UPDATED: 'ویرایشِ کارنامه‌ی رشد',
  GROWTH_REPORT_BULK_SUBMITTED: 'ارسالِ گروهیِ کارنامه‌ها برای تأیید', GROWTH_REPORT_DRAFTS_DELETED: 'حذفِ پیش‌نویس‌هایِ کارنامه',
  GROWTH_REPORT_WITHDRAWN: 'پس‌گرفتنِ کارنامه از صفِ تأیید', GROWTH_REPORT_REVISION_REQUESTED: 'درخواستِ بازبینیِ کارنامه توسط ولی',
  GROWTH_REPORT_PRINTED: 'چاپِ کارنامه‌ی رشد', GROWTH_REPORT_PDF_DOWNLOADED: 'دریافتِ PDF کارنامه‌ی رشد',
  GROWTH_REPORT_APPROVED: 'تأییدِ کارنامه‌ی رشد', GROWTH_REPORT_REJECTED: 'ردِ کارنامه‌ی رشد',
  GROWTH_REPORT_PENDINGAPPROVAL: 'ارسالِ کارنامه برای تأیید', GROWTH_REPORT_DRAFT: 'بازگشتِ کارنامه به پیش‌نویس',
  GROWTH_REPORT_REVISIONREQUESTED: 'درخواستِ بازبینیِ کارنامه',
  SKILLMAP_PREREQ_SAVE: 'ویرایشِ پیش‌نیازهای نقشه‌ی مهارت', SKILLMAP_PREREQ_RESET: 'بازگشتِ پیش‌نیازهای مهارت به پیش‌فرض',
  PARENT_WEEKLY_REPORT_PDF_DOWNLOADED: 'دریافتِ PDF گزارشِ هفتگی توسط ولی', FINANCE_OVERVIEW_PDF_DOWNLOADED: 'دریافتِ PDF نمای کلیِ مالی',
  SALARY_PAYSLIP_PDF_DOWNLOADED: 'دریافتِ PDF فیش حقوقی', STUDENT_ROSTER_PDF_DOWNLOADED: 'دریافتِ PDF فهرستِ دانش‌آموزان',
  STUDENT_STATEMENT_PDF_DOWNLOADED: 'دریافتِ PDF صورتحسابِ دانش‌آموز',
  STUDENT_PROFILE_SAVED: 'ثبتِ اطلاعاتِ تکمیلیِ دانش‌آموز', STAFF_PROFILE_SAVED: 'ثبتِ اطلاعاتِ تکمیلیِ همکار',
  STUDENTS_BULK_MOVED: 'جابه‌جاییِ گروهیِ دانش‌آموزان', PEOPLE_BULK_STATUS: 'تغییرِ گروهیِ وضعیت',
  SYSTEM_SETTINGS_UPDATED: 'ویرایشِ تنظیماتِ سامانه', MAINTENANCE_RUN: 'اجرای نگه‌داریِ سامانه', DB_OPTIMIZE: 'بهینه‌سازیِ دیتابیس',
  PUSH_SUBSCRIBED: 'فعال‌سازیِ اعلان‌هایِ دستگاه'
});
Object.assign(CATEGORY_MAP, {
  LOGIN_LOCKED: 'auth', LOGIN_BLOCKED_LOCKED: 'auth', SIGNATURE_UPDATED: 'profile', CHILD_PHOTO_CHANGED: 'profile', PUSH_SUBSCRIBED: 'profile',
  ALBUM_POST_ADDED: 'album', ALBUM_POST_DELETED: 'album', ALBUM_POSTS_UPDATED: 'album', ALBUM_PUBLIC_VISIBLE_TOGGLED: 'album', REPORT_PUBLIC_VISIBLE_TOGGLED: 'album',
  HERO_IMAGE_CHANGED: 'settings', HERO_IMAGE_REMOVED: 'settings', INSTITUTION_STAMP_UPDATED: 'settings', SYSTEM_SETTINGS_UPDATED: 'settings', PAYMENT_SETTINGS_UPDATED: 'settings', MAINTENANCE_RUN: 'settings',
  ANNOUNCEMENT_SENT: 'messages', ANNOUNCEMENT_DELETED: 'messages', ANNOUNCEMENT_REVIEW: 'messages', DM_BULK_SENT: 'messages', MESSAGE_POLICY: 'messages',
  BULK_TUITION_ADDED: 'finance', TUITION_CONVERTED_TO_INSTALLMENTS: 'finance', PAYMENT_REQUEST_SUBMITTED: 'finance', PAYMENT_REQUEST_EDITED: 'finance', PAYMENT_REQUEST_DELETED: 'finance',
  PAYPING_PAYMENT_VERIFIED: 'finance', ZARINPAL_PAYMENT_STARTED: 'finance', ZARINPAL_PAYMENT_VERIFIED: 'finance', FINANCE_OVERVIEW_PDF_DOWNLOADED: 'finance', SALARY_PAYSLIP_PDF_DOWNLOADED: 'finance', STUDENT_STATEMENT_PDF_DOWNLOADED: 'finance',
  CONTRACT_SIGNED_BY_PARENT: 'enrollment', ENROLLMENT_CONTRACTS_REISSUED: 'enrollment',
  CONSENT_STATUS_PDF_DOWNLOADED: 'consent', CONSENT_FORM_PUBLISHED: 'consent', CONSENT_FORM_DRAFT_SAVED: 'consent',
  DAILY_REPORT_SAVED: 'reports', DAILY_REPORT_BULK_SAVED: 'reports', HOME_FEEDBACK_SAVED: 'reports', PARENT_WEEKLY_REPORT_PDF_DOWNLOADED: 'reports',
  GROWTH_LOG_DELETED: 'growth', GROWTH_LOG_ADDED: 'growth', GROWTH_REPORT_CREATED: 'growth', GROWTH_REPORT_UPDATED: 'growth', GROWTH_REPORT_BULK_SUBMITTED: 'growth', GROWTH_REPORT_DRAFTS_DELETED: 'growth',
  GROWTH_REPORT_WITHDRAWN: 'growth', GROWTH_REPORT_REVISION_REQUESTED: 'growth', GROWTH_REPORT_PRINTED: 'growth', GROWTH_REPORT_PDF_DOWNLOADED: 'growth',
  GROWTH_REPORT_APPROVED: 'growth', GROWTH_REPORT_REJECTED: 'growth', GROWTH_REPORT_PENDINGAPPROVAL: 'growth', GROWTH_REPORT_DRAFT: 'growth', GROWTH_REPORT_REVISIONREQUESTED: 'growth', SKILLMAP_PREREQ_SAVE: 'growth', SKILLMAP_PREREQ_RESET: 'growth',
  STUDENT_PROFILE_SAVED: 'students', STUDENTS_BULK_MOVED: 'students', STUDENT_ROSTER_PDF_DOWNLOADED: 'students', STAFF_PROFILE_SAVED: 'teachers', PEOPLE_BULK_STATUS: 'students',
  DB_OPTIMIZE: 'database'
});
Object.assign(SEVERITY_MAP, {
  LOGIN_LOCKED: 'danger', LOGIN_BLOCKED_LOCKED: 'danger', ALBUM_POST_DELETED: 'danger', ANNOUNCEMENT_DELETED: 'danger', PAYMENT_REQUEST_DELETED: 'danger',
  GROWTH_LOG_DELETED: 'danger', GROWTH_REPORT_REJECTED: 'danger', GROWTH_REPORT_DRAFTS_DELETED: 'warning', GROWTH_REPORT_WITHDRAWN: 'warning', GROWTH_REPORT_REVISION_REQUESTED: 'warning',
  MESSAGE_POLICY: 'warning', SYSTEM_SETTINGS_UPDATED: 'warning', PAYMENT_SETTINGS_UPDATED: 'warning', MAINTENANCE_RUN: 'warning', DB_OPTIMIZE: 'warning', PEOPLE_BULK_STATUS: 'warning',
  STUDENTS_BULK_MOVED: 'warning', TUITION_CONVERTED_TO_INSTALLMENTS: 'warning', ENROLLMENT_CONTRACTS_REISSUED: 'warning',
  GROWTH_REPORT_APPROVED: 'success', GROWTH_REPORT_CREATED: 'success', PAYPING_PAYMENT_VERIFIED: 'success', ZARINPAL_PAYMENT_VERIFIED: 'success', CONTRACT_SIGNED_BY_PARENT: 'success',
  ALBUM_POST_ADDED: 'success', ANNOUNCEMENT_SENT: 'success', BULK_TUITION_ADDED: 'success', CONSENT_FORM_PUBLISHED: 'success'
});
Object.assign(CATEGORY_LABELS, { album: 'آلبوم', settings: 'تنظیمات', messages: 'پیام‌ها و اعلان‌ها', reports: 'گزارش‌ها و بازخورد', growth: 'رشد و کارنامه' });

const ROLE_LABELS = { Founder: 'مؤسس', Manager: 'مدیر', Teacher: 'معلم', Parent: 'ولی' };
const STATUS_LABELS = { Active: 'فعال', Inactive: 'غیرفعال', Draft: 'پیش‌نویس', Published: 'منتشرشده', Scheduled: 'زمان‌بندی‌شده', PendingApproval: 'در انتظار تأیید', Approved: 'تأییدشده', Rejected: 'ردشده', Pending: 'در انتظار' };
const KIND_LABELS = { students: 'دانش‌آموز', student: 'دانش‌آموز', teachers: 'معلم', teacher: 'معلم', managers: 'مدیر', manager: 'مدیر' };
const TABLE_LABELS_SRV = { Users: 'کاربران', Students: 'دانش‌آموزان', Teachers: 'معلمان', Classes: 'کلاس‌ها', News: 'اخبار', Logs: 'گزارش رخدادها', Attendance: 'حضور و غیاب', Payments: 'پرداخت‌ها', Tuitions: 'شهریه‌ها' };
const POLICY_KEYS = { parentToParent: 'پیام ولی به ولی', parentToTeacher: 'پیام ولی به معلم', teacherToParent: 'پیام معلم به ولی', enabled: 'فعال', allowed: 'مجاز' };

function faDigits(v) { return String(v).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]); }

/**
 * جزئیاتِ رخداد را برای نمایش فارسی و خوانا می‌کند. فقط «نمایش» را تغییر می‌دهد؛
 * مقدارِ خامِ ذخیره‌شده در دیتابیس دست‌نخورده می‌ماند.
 */
function humanizeDetails(action, details) {
  let d = String(details == null ? '' : details).trim();
  if (!d) return '';
  const idLike = /^[A-Z]{1,4}-[A-Za-z0-9_-]{4,}$/;
  if (action === 'DB_OPTIMIZE') return d === 'ALL_TABLES' ? 'همه‌ی جدول‌ها' : 'جدولِ «' + (TABLE_LABELS_SRV[d] || d) + '»';
  if (action === 'PEOPLE_BULK_STATUS') {
    const m = /^(\w+)\s*×\s*(\d+)\s*→\s*(\w+)$/.exec(d);
    if (m) return faDigits(m[2]) + ' ' + (KIND_LABELS[m[1]] || 'مورد') + ' ← ' + (STATUS_LABELS[m[3]] || m[3]);
  }
  if (action === 'STUDENT_ROSTER_PDF_DOWNLOADED') {
    const a = /^all\s*\((\d+)\)$/.exec(d); if (a) return 'همه‌ی کلاس‌ها (' + faDigits(a[1]) + ' دانش‌آموز)';
    const b = /^(.*)\s\((\d+)\)$/.exec(d); if (b) return 'کلاسِ ' + b[1] + ' (' + faDigits(b[2]) + ' دانش‌آموز)';
  }
  if (action === 'SALARY_PAYSLIP_PDF_DOWNLOADED') d = d.replace(/^self\s*—\s*/, 'فیشِ شخصی — ');
  if (action === 'ANNOUNCEMENT_REVIEW') {
    const m = /^(.+?):(\w+)$/.exec(d); if (m) return (/^approve/i.test(m[2]) ? 'تأیید' : /^reject/i.test(m[2]) ? 'رد' : m[2]) + ' شد';
  }
  if (action === 'ANNOUNCEMENT_SENT') {
    d = d.replace(/\[(\w+)\]/, (_, st) => '(' + (STATUS_LABELS[st] || st) + ')');
  }
  if (action === 'MESSAGE_POLICY') {
    try {
      const o = JSON.parse(d);
      return Object.keys(o).map((k) => (POLICY_KEYS[k] || 'گزینه') + ': ' + (o[k] === true ? 'بله' : o[k] === false ? 'خیر' : faDigits(o[k]))).join('، ');
    } catch (e) { return 'سیاستِ پیام‌رسانی تغییر کرد'; }
  }
  if (action === 'PAYPING_PAYMENT_VERIFIED' || action === 'ZARINPAL_PAYMENT_VERIFIED') {
    d = d.replace(/ref:\s*(\S+)/i, 'کد پیگیری: $1');
  }
  if (/^GROWTH_REPORT_/.test(action) || action === 'GROWTH_LOG_DELETED' || action === 'PAYMENT_REQUEST_DELETED') {
    if (idLike.test(d) || /^[A-Za-z0-9_-]{8,}$/.test(d)) return 'شناسه: ' + d;
  }
  if (/^MESSAGE_FLAG_/.test(action) && /^[A-Za-z0-9_-]{6,}$/.test(d)) return 'شناسه‌ی پیام: ' + d;
  if (/^(ALL|all)$/.test(d)) return 'همه';
  return d;
}

/** برچسبِ فارسیِ رخدادهای پویا (مثل GROWTH_REPORT_<STATUS> یا MESSAGE_FLAG_<X>) که در جدول نیستند */
function actionLabelFor(action) {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  if (/^MESSAGE_FLAG_/.test(action)) return 'تغییر وضعیتِ پیام';
  if (/^GROWTH_REPORT_/.test(action)) return 'تغییر وضعیتِ کارنامه‌ی رشد';
  if (/^DB_/.test(action)) return 'عملیات روی دیتابیس';
  return 'رخدادِ سامانه';
}
function categoryFor(action) {
  if (CATEGORY_MAP[action]) return CATEGORY_MAP[action];
  if (/^MESSAGE_FLAG_/.test(action)) return 'messages';
  if (/^GROWTH_REPORT_/.test(action)) return 'growth';
  if (/^DB_/.test(action)) return 'database';
  return 'other';
}

module.exports = { CATEGORY_MAP, ACTION_LABELS, SEVERITY_MAP, CATEGORY_LABELS, ROLE_LABELS, humanizeDetails, actionLabelFor, categoryFor };
