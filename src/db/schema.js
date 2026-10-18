/**
 * ==================================================
 *  اسکیمای دیتابیس — معادل دقیق SHEETS_SCHEMA در Setup.gs
 * ==================================================
 * هر «شیت» قدیمی این‌جا یک جدول (آرایه‌ای از سطرها) است.
 * وقتی بعداً به MySQL/Postgres واقعی مهاجرت کردید، همین اسم‌ ستون‌ها
 * را عیناً به‌عنوان اسم ستون‌های SQL استفاده کنید — چیزی عوض نمی‌شود.
 */
module.exports = {
  Users: ['UserID', 'Username', 'PasswordHash', 'Salt', 'Role', 'FullName', 'LinkedID', 'Status', 'CreatedAt', 'LastLogin', 'ProfileImageUrl', 'FailedLoginCount', 'LockedUntil', 'MustChangePassword', 'ProfilePhotoSource', 'ChildPhotoFromParent'],
  Students: ['StudentID', 'FullName', 'BirthDate', 'ClassID', 'ParentUserID', 'ParentName', 'ParentPhone', 'Allergies', 'Notes', 'EnrollDate', 'Status', 'NationalID', 'ImageUrl',
    // اطلاعاتِ تکمیلیِ سیدا (اختیاری) — دقیقاً معادلِ ستون‌های ۱۴ تا ۲۴ در Manager.gs
    'Gender', 'Nationality', 'FatherName', 'MotherName', 'BirthCertNo', 'BirthCertSerial', 'BirthPlace', 'IssuePlace', 'HomePhone', 'PostalCode', 'Address',
    // نسخه‌ی شمسیِ تاریخ‌ها (خودکار توسط لایه‌ی دیتابیس پر می‌شود — نگاه کنید به src/db/jalaliColumns.js)
    'BirthDateJ', 'EnrollDateJ'],
  Teachers: ['TeacherID', 'FullName', 'Phone', 'ClassID', 'Specialty', 'HireDate', 'Status', 'NationalID', 'ImageUrl', 'HireDateJ'],
  Classes: ['ClassID', 'ClassName', 'Capacity', 'TeacherID'],
  News: ['NewsID', 'Title', 'Content', 'Category', 'PublishDate', 'Author', 'Status', 'ImageUrls'],
  Sessions: ['Token', 'UserID', 'Role', 'FullName', 'CreatedAt', 'ExpiresAt', 'LastActiveAt'],
  Logs: ['LogID', 'UserID', 'Username', 'Action', 'Timestamp', 'Details'],
  Attendance: ['AttendanceID', 'StudentID', 'Date', 'Status', 'RecordedBy', 'Notes'],
  Reports: ['ReportID', 'StudentID', 'Date', 'Mood', 'Meal', 'Sleep', 'Activities', 'SkillsNotes', 'TeacherID', 'CreatedAt', 'PublicVisible', 'Narrative', 'HomeTip'],
  HomeFeedback: ['FeedbackID', 'StudentID', 'Date', 'Mood', 'Traits', 'Note', 'CreatedAt'],
  Enrollments: ['EnrollmentID', 'FullName', 'Phone', 'Course', 'Note', 'SubmittedAt', 'Status'],
  // PlanID/InstallmentNo: اگر شهریه بخشی از یک برنامه‌ی اقساط باشد (BulkChargeId برای سازگاری با داده‌ی قبلی هنوز نگه داشته می‌شود)
  Tuitions: ['TuitionID', 'StudentID', 'Title', 'Amount', 'DueDate', 'CreatedAt', 'CreatedBy', 'CreatedByUserId', 'BulkChargeId',
    'PlanID', 'InstallmentNo', 'Category', 'Note', 'DueDateJ', 'CreatedAtJ'],
  Payments: ['PaymentID', 'StudentID', 'Amount', 'Date', 'Method', 'Note', 'RecordedBy', 'CreatedAt',
    'Reference', 'Gateway', 'RequestID', 'DateJ', 'CreatedAtJ'],
  // تخصیصِ صریحِ یک پرداخت به یک ردیفِ شهریه/قسط (وقتی ولی یا مدیر مشخص می‌کند این مبلغ برای کدام قسط است).
  // بخشی از پرداخت که تخصیص ندارد، مثل قبل به‌صورت FIFO روی قدیمی‌ترین سررسیدها می‌نشیند.
  PaymentAllocations: ['AllocID', 'PaymentID', 'TuitionID', 'StudentID', 'Amount', 'CreatedAt', 'CreatedAtJ'],
  // تراکنش‌های درگاهِ آنلاین (زرین‌پال) — از لحظه‌ی ساخت تا تاییدِ نهایی؛ ItemsJson = [{tuitionId, amount}]
  OnlinePayments: ['TxnID', 'Gateway', 'Authority', 'StudentID', 'StudentName', 'UserID', 'Amount', 'ItemsJson', 'Description', 'Status',
    'RefID', 'CardPan', 'Mobile', 'PaymentID', 'ErrorMessage', 'CreatedAt', 'VerifiedAt', 'CreatedAtJ', 'VerifiedAtJ'],
  // اطلاعاتِ تکمیلیِ دانش‌آموز (پدر، مادر، تحصیلات، شغل، نشانی‌ها، تلفنِ شاد، تماسِ اضطراری، …) — یک‌به‌یک با Students
  StudentProfiles: ['StudentID', 'FatherNationalID', 'FatherJob', 'FatherEducation', 'FatherMobile', 'FatherWorkPhone', 'FatherWorkAddress',
    'MotherNationalID', 'MotherJob', 'MotherEducation', 'MotherMobile', 'MotherWorkPhone', 'MotherWorkAddress',
    'ShadPhone', 'ShadOwner', 'Province', 'City', 'Neighborhood', 'HomeAddress', 'HomeLandmark',
    'EmergencyName', 'EmergencyRelation', 'EmergencyPhone', 'AuthorizedPickup', 'LivesWith', 'SiblingsCount', 'BirthOrder',
    'PreviousSchool', 'BloodType', 'MedicalNotes', 'ExtraNotes', 'UpdatedAt', 'UpdatedAtJ', 'UpdatedBy'],
  // پروفایلِ معلم/مدیر: مشخصاتِ تکمیلی + قراردادِ حقوقی (پایه‌ی محاسبه‌ی «مانده‌ی حقوقِ ماه»)
  StaffProfiles: ['ProfileID', 'PayeeType', 'PayeeID', 'MonthlySalary', 'PayDay', 'ContractType', 'StartDate', 'StartDateJ', 'Education', 'FieldOfStudy',
    'Mobile2', 'Address', 'BankName', 'Sheba', 'CardNumber', 'Note', 'UpdatedAt', 'UpdatedAtJ'],
  Expenses: ['ExpenseID', 'Title', 'Category', 'Amount', 'Date', 'Note', 'RecordedBy', 'CreatedAt', 'Payee', 'PayMethod', 'Reference', 'DateJ'],
  // PayeeType = Teacher | Manager  (TeacherID/TeacherName برای سازگاری با داده‌ی قبلی نگه داشته شده‌اند)
  // Amount = خالصِ پرداختی = BaseAmount + Bonus − Deduction ؛ ForMonth = «1405/07»
  Salaries: ['SalaryID', 'TeacherID', 'TeacherName', 'Amount', 'ForMonth', 'Date', 'Note', 'RecordedBy', 'CreatedAt',
    'PayeeType', 'PayeeID', 'BaseAmount', 'Bonus', 'Deduction', 'Method', 'Reference', 'DateJ'],
  OtherIncome: ['IncomeID', 'Title', 'Category', 'Amount', 'Date', 'Note', 'RecordedBy', 'CreatedAt', 'Source', 'PayMethod', 'Reference', 'DateJ'],
  SkillPortfolio: ['RowID', 'StudentID', 'SkillKey', 'Status', 'UpdatedAt', 'UpdatedBy'],
  SkillPrereq: ['RowID', 'SkillKey', 'ReqKey', 'Kind', 'UpdatedAt', 'UpdatedBy'],
  SkillHistory: ['RowID', 'StudentID', 'SkillKey', 'FromStatus', 'ToStatus', 'At', 'By'],
  GrowthLogs: ['LogID', 'StudentID', 'TeacherID', 'Date', 'Area', 'DurationMinutes', 'Note', 'IsTalentNote', 'CreatedAt'],
  PaymentRequests: ['RequestID', 'StudentID', 'StudentName', 'Amount', 'Method', 'ReceiptImageUrl', 'TrackingRef', 'Note', 'Status', 'SubmittedAt', 'ReviewedBy', 'ReviewedAt', 'ReviewNote', 'LinkedPaymentId',
    'PaidDate', 'PaidDateJ', 'AllocationsJson', 'SubmittedAtJ', 'ReviewedAtJ'],
  // تراکنش‌های در-انتظارِ درگاه پی‌پینگ (معادلِ شیتِ PaypingPending)؛ از لحظه‌ی ساخت تا بازگشتِ کاربر و تاییدِ نهایی
  PaypingPending: ['Code', 'StudentID', 'StudentName', 'UserId', 'Amount', 'ClientRefId', 'CreatedAt', 'Status'],
  // اطلاعیه‌ها: Status = Published/Draft/Scheduled/Pending/Archived (ردیفِ قدیمی بدونِ Status = Published)
  Announcements: ['AnnouncementID', 'AuthorUserID', 'AuthorRole', 'AuthorName', 'Scope', 'ScopeId', 'ScopeLabel', 'Title', 'Body', 'CreatedAt',
    'Priority', 'Pinned', 'Status', 'ScheduledAt', 'ReviewNote', 'ReviewedBy', 'ReviewedAt'],
  // پیام‌ها: Status = Sent/Scheduled (قدیمی = Sent)؛ Reactions = JSON {userId: emoji}؛ Deleted = پیامِ پس‌گرفته‌شده
  DirectMessages: ['MessageID', 'FromUserId', 'FromRole', 'FromName', 'ToUserId', 'ToRole', 'ToName', 'Body', 'CreatedAt', 'IsRead',
    'Priority', 'Status', 'ScheduledAt', 'Deleted', 'Reactions', 'ModeratedBy'],
  // وضعیتِ هر گفتگو برایِ هر کاربر: پین، آرشیو، پیش‌نویس (ذخیره‌یِ خودکار)، «نخوانده علامت‌زده»
  ConvState: ['StateID', 'UserID', 'OtherUserID', 'Pinned', 'Archived', 'Draft', 'DraftAt', 'MarkedUnread', 'UpdatedAt'],
  MessageTemplates: ['TemplateID', 'OwnerUserID', 'OwnerName', 'Title', 'Body', 'Category', 'Shared', 'Uses', 'CreatedAt'],
  AnnouncementReads: ['ReadID', 'AnnouncementID', 'UserID', 'ReadAt', 'AckAt'],
  MessageFlags: ['FlagID', 'MessageID', 'AnnouncementID', 'ReporterUserID', 'ReporterName', 'ReporterRole', 'Reason', 'Status', 'Resolution', 'ResolvedBy', 'ResolvedAt', 'CreatedAt', 'UserA', 'UserB'],
  ClassAlbum: ['PostID', 'Scope', 'ScopeId', 'TeacherUserID', 'TeacherName', 'ImageUrl', 'Caption', 'CreatedAt', 'PublicVisible',
    // وضعیتِ انتشار (Published/Draft/Pending/Archived)، برچسب‌ها (جداشده با کاما)، گروه‌بندیِ آلبوم و ثبتِ بازبینیِ مدیر
    'Status', 'Tags', 'AlbumID', 'AlbumTitle', 'ReviewNote', 'ReviewedBy', 'ReviewedAt'],
  AlbumLikes: ['LikeID', 'PostID', 'UserID', 'UserRole', 'UserName', 'CreatedAt', 'Reaction'],
  AlbumComments: ['CommentID', 'PostID', 'UserID', 'UserRole', 'UserName', 'Body', 'CreatedAt'],
  GrowthReports: ['ReportID', 'StudentID', 'StudentName', 'ClassID', 'TeacherUserID', 'TeacherName', 'PeriodLabel', 'ReportText', 'PhotoUrlsJson', 'Status', 'CreatedAt', 'SubmittedAt', 'ReviewedBy', 'ReviewedAt', 'ReviewNote', 'ParentEditedText', 'ParentEditedAt'],
  NotifyLinks: ['LinkID', 'UserID', 'Channel', 'ChatID', 'LinkedAt'],
  Signatures: ['UserID', 'SignatureUrl', 'UpdatedAt', 'Mode'],
  ContractSignatures: ['ID', 'StudentID', 'ContractType', 'SignedByUserId', 'SignedByName', 'SignatureUrlSnapshot', 'SignedAt', 'StaffSignatureSnapshot', 'StaffStampSnapshot', 'StaffFrozen'],
  // وضعیتِ فرم: Draft/Pending/Approved/Rejected (+Archived جداگانه)؛ ScopeType: All/Class/Student/Classes/Students (چندتایی در ScopeIds=JSON)
  // Clauses = JSON آرایه‌یِ بندهایِ تأییدِ جداگانه؛ Deadline = YYYY-MM-DD؛ AllowDecline پیش‌فرض true؛ Version برایِ ویرایش‌هایِ بعد از انتشار
  ConsentForms: ['ID', 'Title', 'BodyText', 'ScopeType', 'ScopeId', 'ScopeLabel', 'CreatedByUserId', 'CreatedByName', 'CreatedByRole', 'Status', 'ApprovedByUserId', 'ApprovedByName', 'ApprovedAt', 'RejectionNote', 'CreatedAt',
    'Category', 'ScopeIds', 'Clauses', 'Deadline', 'AllowDecline', 'Archived', 'ArchivedAt', 'PublishedAt', 'UpdatedAt', 'TemplateId', 'LastRemindAt'],
  ConsentSignatures: ['ID', 'ConsentFormId', 'StudentId', 'SignedByUserId', 'SignedByName', 'SignatureUrlSnapshot', 'ParentNote', 'SignedAt', 'Decision',
    'ViewedAt', 'ClauseAcks', 'RemindedAt', 'RemindCount', 'StaffSignatureSnapshot', 'StaffStampSnapshot', 'StaffFrozen'],
  ConsentTemplates: ['TemplateID', 'OwnerUserID', 'OwnerName', 'Title', 'BodyText', 'Category', 'Clauses', 'AllowDecline', 'Shared', 'Uses', 'CreatedAt'],
  // دفترِ ممیزیِ فرم‌هایِ رضایت: هر رویداد (ساخت، انتشار، دیدن، امضا، رد، پس‌گرفتن، یادآوری، بایگانی…)
  ConsentAudit: ['AuditID', 'FormID', 'FormTitle', 'StudentID', 'StudentName', 'Action', 'ActorUserID', 'ActorName', 'ActorRole', 'Detail', 'At'],
  BulkCharges: ['ID', 'Title', 'AmountPerStudent', 'DueDate', 'TargetType', 'TargetLabel', 'StudentCount', 'CreatedByUserId', 'CreatedByName', 'CreatedAt'],
  InstallmentPlans: ['PlanID', 'StudentID', 'Title', 'TotalAmount', 'InstallmentCount', 'StartDate', 'CreatedAt', 'CreatedByName', 'CreatedByUserId'],
  // معادلِ PropertiesService.getScriptProperties() در Apps Script — تنظیماتِ سراسریِ
  // کلید/مقدار (فعال‌بودنِ گزارشِ روزانه/رشد، لینکِ سامانه و ...). فقط یک ردیف به‌ازای هر کلید.
  Settings: ['Key', 'Value'],
  // اشتراکِ Web Push هر مرورگر/دستگاه برایِ هر کاربر (چند دستگاه به‌ازای یک کاربر مجاز است)
  PushSubscriptions: ['SubID', 'UserID', 'Endpoint', 'P256dh', 'Auth', 'UserAgent', 'CreatedAt'],
  // «تحویل امنِ کودک»: افرادِ مجازِ هر ولی، بلیتِ تحویل (QR امضاشده) و رویدادهایِ هر بلیت (ممیزی)
  PickupPeople: ['PersonID', 'ParentUserID', 'FullName', 'Relation', 'Phone', 'ImageUrl', 'IdLast4', 'Status', 'CreatedAt'],
  Pickups: ['PickupID', 'StudentIDs', 'ParentUserID', 'PersonID', 'PersonName', 'PersonRelation', 'PersonPhoto', 'PersonIdLast4', 'Code',
    'ValidFrom', 'ValidTo', 'Status', 'Approval', 'NeedApproval', 'Handed', 'Note', 'CreatedAt'],
  PickupEvents: ['EventID', 'PickupID', 'Type', 'UserID', 'Role', 'Details', 'At'],
  // «گزارشِ حادثه و بهداشت» + پروفایلِ بهداشتیِ کودک
  Incidents: ['IncidentID', 'StudentID', 'ClassID', 'Type', 'Severity', 'Location', 'Description', 'Action', 'Photo', 'ReportedBy', 'ReporterName',
    'At', 'ParentCalled', 'ParentNotifiedAt', 'AckAt', 'AckNote', 'Status', 'ManagerNote', 'ClosedAt'],
  HealthProfiles: ['StudentID', 'Conditions', 'Medications', 'BloodType', 'DoctorName', 'DoctorPhone', 'EmergencyName', 'EmergencyPhone', 'Notes', 'UpdatedAt', 'UpdatedBy']
};
