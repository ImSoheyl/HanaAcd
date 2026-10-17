/**
 * نگاشتِ «ستونِ تاریخِ میلادی → ستونِ معادلِ شمسی».
 * لایه‌ی دیتابیس (src/db/index.js) در هر insert/update این ستون‌ها را خودکار از روی
 * ستونِ اصلی پر می‌کند (قالبِ «1405/07/15» با ارقامِ لاتین؛ مرتب‌شونده و قابلِ جست‌وجو).
 * هر تاریخِ جدیدی که به سامانه اضافه شود کافی است این‌جا و در schema.js ثبت شود.
 */
module.exports = {
  Students: { BirthDate: 'BirthDateJ', EnrollDate: 'EnrollDateJ' },
  Teachers: { HireDate: 'HireDateJ' },
  Tuitions: { DueDate: 'DueDateJ', CreatedAt: 'CreatedAtJ' },
  Payments: { Date: 'DateJ', CreatedAt: 'CreatedAtJ' },
  PaymentAllocations: { CreatedAt: 'CreatedAtJ' },
  OnlinePayments: { CreatedAt: 'CreatedAtJ', VerifiedAt: 'VerifiedAtJ' },
  StudentProfiles: { UpdatedAt: 'UpdatedAtJ' },
  StaffProfiles: { StartDate: 'StartDateJ', UpdatedAt: 'UpdatedAtJ' },
  PaymentRequests: { PaidDate: 'PaidDateJ', SubmittedAt: 'SubmittedAtJ', ReviewedAt: 'ReviewedAtJ' },
  Expenses: { Date: 'DateJ' },
  Salaries: { Date: 'DateJ' },
  OtherIncome: { Date: 'DateJ' }
};
