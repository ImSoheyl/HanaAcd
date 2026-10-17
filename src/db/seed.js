const db = require('./index');
const { generateSalt, hashPassword, newId } = require('../utils/crypto');

/** معادل seedFounderAccount_ / seedSampleClasses_ / seedSampleNews_ در Setup.gs */
async function seedIfEmpty() {
  if (!db.find('Users', (u) => u.Username === 'founder')) {
    // رمزِ ثابت و مستندشده (Preschool@1404) یعنی هر کسی که سرور را در لحظه‌ی اولِ استقرار (یا پس از یک fallbackِ ناخواسته
    // به JSON خالی) ببیند، مؤسس می‌شود. حالا: یا از FOUNDER_INITIAL_PASSWORD می‌آید یا تصادفی تولید و فقط یک‌بار در لاگ چاپ می‌شود.
    const envPw = String(process.env.FOUNDER_INITIAL_PASSWORD || '');
    const initialPassword = envPw.length >= 10 ? envPw : require('crypto').randomBytes(9).toString('base64').replace(/[+/=]/g, 'x');
    const salt = generateSalt();
    db.insert('Users', {
      UserID: newId('U-'),
      Username: 'founder',
      PasswordHash: await hashPassword(initialPassword),
      Salt: salt,
      Role: 'Founder',
      FullName: 'مؤسس مجموعه',
      LinkedID: '',
      Status: 'Active',
      CreatedAt: new Date().toISOString(),
      LastLogin: '',
      ProfileImageUrl: '',
      // رمزِ پیش‌فرض عمومی/مستندشده است؛ اولین ورود باید رمز را عوض کند.
      MustChangePassword: true
    });
    console.log(envPw.length >= 10
      ? '✅ حساب مؤسس ساخته شد → کاربری: founder / رمز: مقدارِ FOUNDER_INITIAL_PASSWORD (در اولین ورود، تغییرِ رمز اجباری است)'
      : `✅ حساب مؤسس ساخته شد → کاربری: founder / رمزِ موقتِ تصادفی (فقط همین یک‌بار نمایش داده می‌شود): ${initialPassword}`);
  }

  if (db.all('Classes').length === 0) {
    db.insert('Classes', { ClassID: 'C-1', ClassName: 'کلاس پروانه‌ها (۳ تا ۴ سال)', Capacity: 15, TeacherID: '' });
    db.insert('Classes', { ClassID: 'C-2', ClassName: 'کلاس ستاره‌ها (۴ تا ۵ سال)', Capacity: 15, TeacherID: '' });
    db.insert('Classes', { ClassID: 'C-3', ClassName: 'کلاس رنگین‌کمان (۵ تا ۶ سال)', Capacity: 18, TeacherID: '' });
  }

  if (db.all('News').length === 0) {
    db.insert('News', {
      NewsID: 'N-1',
      Title: 'به پرتال جدید پیش‌دبستانی خوش آمدید 🎈',
      Content: 'وب‌سایت و پنل مدیریتی جدید مجموعه راه‌اندازی شد.',
      Category: 'اطلاعیه',
      PublishDate: new Date().toISOString(),
      Author: 'مدیریت',
      Status: 'Published',
      ImageUrls: ''
    });
  }
}

module.exports = { seedIfEmpty };
