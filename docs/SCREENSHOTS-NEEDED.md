# عکس‌های موردنیاز از برنامه

هر عکس را با **همین نام** در `public/images/app/` بگذارید؛ خودکار جایگزین صفحه‌ی پیش‌فرضِ گوشی در `/app` و صفحه‌ی اول می‌شود.
اندازه‌ی پیشنهادی: اسکرین‌شاتِ عمودی گوشی (مثلاً ۱۰۸۰×۲۲۰۰) به‌صورت JPG. (عکس نبود ⇒ کادرِ پیش‌فرض نمایش داده می‌شود.)

## صفحه‌ی اول / هیرو
- hero.jpg — داشبوردِ ولی در اپ

## نصب اندروید
- android-1-download.jpg — دانلودِ APK در مرورگر
- android-2-unknown-sources.jpg — پنجره‌ی «اجازه‌ی نصب از این منبع»
- android-3-install.jpg — صفحه‌ی نصب / «باز کردن»
- android-4-login.jpg — صفحه‌ی ورودِ اپ

## نصب آیفون (وب‌اپ)
- ios-1-safari.jpg — سایت در Safari
- ios-2-share.jpg — دکمه‌ی اشتراک‌گذاری
- ios-3-add.jpg — Add to Home Screen
- ios-4-home.jpg — آیکن روی صفحه‌ی اصلی

## وب‌اپ اندروید/کامپیوتر
web-1-chrome.jpg · web-2-install.jpg · web-3-open.jpg

## راهنمای استفاده (ولی)
guide-login · guide-dashboard · guide-daily-report · guide-growth · guide-finance · guide-contract · guide-messages · guide-album · guide-consent · guide-bale  (همه .jpg)

## راهنمای استفاده (مربی)
guide-teacher-attendance · guide-teacher-daily-report · guide-teacher-growth · guide-teacher-album · guide-teacher-messages  (همه .jpg)

## PDF راهنمای بله
bale-0-install (نصب بله) · bale-1-settings (تنظیمات ← اعلان‌ها) · bale-2-connect (اتصال به بله) · bale-3-start (Start در بله) · bale-5-report (گزارش رسیده در بله)  (همه .jpg)

بعد از گذاشتنِ عکس‌های بله: `node scripts/build-bale-guide.js` تا PDF دوباره ساخته شود.
