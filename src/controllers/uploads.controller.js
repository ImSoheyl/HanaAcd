/**
 * پورتِ کاملِ Image.gs — آپلودِ تصویر. از فازِ رفعِ باگِ ذخیره‌سازی به بعد،
 * تصویر به‌صورتِ فایلِ فیزیکی زیرِ DATA_DIR/uploads ذخیره می‌شود و فقط یک
 * URL کوتاه در دیتابیس می‌نشیند (نگاه کنید به src/utils/upload.js برایِ
 * جزئیاتِ کامل و دلیلِ این تصمیم).
 */
const db = require('../db');
const { saveBase64Image, deleteUploadedFile } = require('../utils/upload');
const { logAction } = require('../utils/log');
const { isParentOfStudent } = require('../utils/parent');
const { effectiveParentImage, effectiveChildImage, kidsOf } = require('../utils/profilePhotos');

/** POST /api/uploads/uploadImage  { base64Data, mimeType } — عمومی برای هر کاربرِ واردشده */
async function uploadImage(req, res) {
  const { base64Data, mimeType } = req.body || {};
  res.json(await saveBase64Image({ base64Data, mimeType, subfolder: 'general' }));
}

/** POST /api/uploads/uploadNewsImage — Manager/Founder */
async function uploadNewsImage(req, res) {
  if (!['Manager', 'Founder'].includes(req.session.role)) return res.json({ success: false, message: 'دسترسی مجاز نیست.' });
  const { base64Data, mimeType } = req.body || {};
  res.json(await saveBase64Image({ base64Data, mimeType, subfolder: 'news' }));
}

/** POST /api/uploads/uploadProfileImage — Manager/Founder (عکسِ دانش‌آموز/معلم هنگامِ ثبت) */
async function uploadProfileImage(req, res) {
  if (!['Manager', 'Founder'].includes(req.session.role)) return res.json({ success: false, message: 'دسترسی مجاز نیست.' });
  const { base64Data, mimeType } = req.body || {};
  res.json(await saveBase64Image({ base64Data, mimeType, subfolder: 'profiles' }));
}

/** POST /api/uploads/uploadPaymentReceipt — Parent */
async function uploadPaymentReceipt(req, res) {
  if (req.session.role !== 'Parent') return res.json({ success: false, message: 'دسترسی مجاز نیست.' });
  const { base64Data, mimeType } = req.body || {};
  res.json(await saveBase64Image({ base64Data, mimeType, subfolder: 'receipts' }));
}

/** POST /api/uploads/uploadClassAlbumPhoto — Teacher/Manager/Founder */
async function uploadClassAlbumPhoto(req, res) {
  if (!['Teacher', 'Manager', 'Founder'].includes(req.session.role)) return res.json({ success: false, message: 'دسترسی مجاز نیست.' });
  const { base64Data, mimeType } = req.body || {};
  res.json(await saveBase64Image({ base64Data, mimeType, subfolder: 'album' }));
}

/** عکسی که الان برای خودِ کاربر نمایش داده می‌شود (برای ولی ممکن است از فرزند قرض گرفته شده باشد) */
function shownParent(userId, fallback) {
  const u = db.find('Users', (x) => x.UserID === userId);
  return u ? effectiveParentImage(u) : (fallback || '');
}

/**
 * POST /api/uploads/uploadOwnProfilePhoto — هر ۴ نقش. آدرس در Users.ProfileImageUrl ذخیره می‌شود و
 * برای معلم، عکسِ پرونده‌ی رسمی‌اش در Teachers هم هماهنگ می‌شود.
 */
async function uploadOwnProfilePhoto(req, res) {
  const { base64Data, mimeType } = req.body || {};
  const result = await saveBase64Image({ base64Data, mimeType, subfolder: 'profiles' });
  if (!result.success) return res.json(result);
  const user = db.find('Users', (u) => u.UserID === req.session.userId);
  if (!user) return res.json({ success: false, message: 'کاربر یافت نشد.' });
  const oldUrl = user.ProfileImageUrl;
  db.update('Users', (u) => u.UserID === req.session.userId, { ProfileImageUrl: result.url, ProfilePhotoSource: '' }); // عکسِ تازه‌ی خودِ ولی = دیگر از عکسِ فرزند قرض نمی‌گیرد
  if (req.session.role === 'Teacher' && req.session.linkedId) {
    db.update('Teachers', (t) => t.TeacherID === req.session.linkedId, { ImageUrl: result.url });
  }
  deleteUploadedFile(oldUrl); // پاک‌سازیِ فایلِ عکسِ قبلی از رویِ دیسک تا فضا هدر نرود
  logAction(req.session.userId, '', 'PROFILE_PHOTO_CHANGED', '');
  res.json({ success: true, url: result.url, shown: shownParent(req.session.userId, result.url), message: 'عکس پروفایل با موفقیت تغییر یافت.' });
}

/** POST /api/uploads/removeOwnProfilePhoto — هر ۴ نقش: حذفِ عکسِ پروفایلِ خود (برمی‌گردد به حروفِ اول) */
async function removeOwnProfilePhoto(req, res) {
  const user = db.find('Users', (u) => u.UserID === req.session.userId);
  if (!user) return res.json({ success: false, message: 'کاربر یافت نشد.' });
  const oldUrl = user.ProfileImageUrl;
  db.update('Users', (u) => u.UserID === req.session.userId, { ProfileImageUrl: '', ProfilePhotoSource: '', ChildPhotoFromParent: '' });
  if (req.session.role === 'Teacher' && req.session.linkedId) {
    db.update('Teachers', (t) => t.TeacherID === req.session.linkedId, { ImageUrl: '' });
  }
  deleteUploadedFile(oldUrl);
  logAction(req.session.userId, '', 'PROFILE_PHOTO_REMOVED', '');
  res.json({ success: true, shown: shownParent(req.session.userId, ''), message: 'عکس پروفایل حذف شد.' });
}

/** POST /api/uploads/uploadChildProfilePhoto  { studentId, base64Data, mimeType } — فقط ولیِ واقعیِ همان دانش‌آموز */
async function uploadChildProfilePhoto(req, res) {
  if (req.session.role !== 'Parent') return res.json({ success: false, message: 'این عملیات فقط برای اولیا مجاز است.' });
  const { studentId, base64Data, mimeType } = req.body || {};
  if (!isParentOfStudent(req.session.userId, studentId)) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });
  const result = await saveBase64Image({ base64Data, mimeType, subfolder: 'profiles' });
  if (!result.success) return res.json(result);
  const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
  if (!student) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
  const oldUrl = student.ImageUrl;
  db.update('Students', (s) => String(s.StudentID) === String(studentId), { ImageUrl: result.url });
  deleteUploadedFile(oldUrl);
  logAction(req.session.userId, '', 'CHILD_PHOTO_CHANGED', `عکسِ ${student.FullName} توسط ولی تغییر یافت`);
  res.json({ success: true, url: result.url, studentId, message: `عکس ${student.FullName} با موفقیت تغییر کرد.` });
}

/** POST /api/uploads/removeChildProfilePhoto  { studentId } — فقط ولیِ واقعیِ همان دانش‌آموز */
async function removeChildProfilePhoto(req, res) {
  if (req.session.role !== 'Parent') return res.json({ success: false, message: 'این عملیات فقط برای اولیا مجاز است.' });
  const { studentId } = req.body || {};
  if (!isParentOfStudent(req.session.userId, studentId)) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });
  const student = db.find('Students', (s) => String(s.StudentID) === String(studentId));
  if (!student) return res.json({ success: false, message: 'دانش‌آموز یافت نشد.' });
  const oldUrl = student.ImageUrl;
  db.update('Students', (s) => String(s.StudentID) === String(studentId), { ImageUrl: '' });
  // اگر عکسِ نمایشیِ ولی از همین فرزند بود، به عکسِ خودش برمی‌گردد
  const u = db.find('Users', (x) => x.UserID === req.session.userId);
  if (u && u.ProfilePhotoSource === 'child:' + studentId) db.update('Users', (x) => x.UserID === u.UserID, { ProfilePhotoSource: '' });
  deleteUploadedFile(oldUrl);
  logAction(req.session.userId, '', 'CHILD_PHOTO_REMOVED', `عکسِ ${student.FullName} توسط ولی حذف شد`);
  res.json({ success: true, studentId, message: `عکس ${student.FullName} حذف شد.` });
}

/** POST /api/uploads/getPhotoSettings — فقط ولی: عکسِ خودش، عکسِ هر فرزند و ترجیحاتِ نمایش */
function getPhotoSettings(req, res) {
  if (req.session.role !== 'Parent') return res.json({ success: false, message: 'این بخش فقط برای اولیا است.' });
  const u = db.find('Users', (x) => x.UserID === req.session.userId);
  if (!u) return res.json({ success: false, message: 'کاربر یافت نشد.' });
  const kids = kidsOf(u.UserID).sort((a, b) => String(a.FullName).localeCompare(String(b.FullName), 'fa'));
  const src = String(u.ProfilePhotoSource || '');
  res.json({
    success: true,
    own: u.ProfileImageUrl || '',
    shown: effectiveParentImage(u, kids),
    parentSource: src.indexOf('child:') === 0 && kids.some((k) => 'child:' + k.StudentID === src) ? src : 'own',
    childFromParent: kids.length === 1 && (u.ChildPhotoFromParent === '1' || u.ChildPhotoFromParent === true),
    children: kids.map((k) => ({ id: k.StudentID, fullName: k.FullName, own: k.ImageUrl || '', shown: effectiveChildImage(k, u, kids) }))
  });
}

/** POST /api/uploads/setPhotoPrefs  { parentSource: 'own'|'child:<id>', childFromParent: bool } — فقط ولی */
function setPhotoPrefs(req, res) {
  if (req.session.role !== 'Parent') return res.json({ success: false, message: 'این بخش فقط برای اولیا است.' });
  const { parentSource, childFromParent } = req.body || {};
  const kids = kidsOf(req.session.userId);
  const patch = {};
  if (parentSource !== undefined) {
    if (parentSource === 'own' || parentSource === '') patch.ProfilePhotoSource = '';
    else if (String(parentSource).indexOf('child:') === 0 && kids.some((k) => 'child:' + k.StudentID === parentSource)) patch.ProfilePhotoSource = parentSource;
    else return res.json({ success: false, message: 'گزینه‌ی نامعتبر است.' });
  }
  if (childFromParent !== undefined) patch.ChildPhotoFromParent = (childFromParent && kids.length === 1) ? '1' : '';
  db.update('Users', (x) => x.UserID === req.session.userId, patch);
  logAction(req.session.userId, '', 'PHOTO_PREFS_CHANGED', '');
  res.json({ success: true, message: 'تنظیمِ نمایشِ عکس‌ها ذخیره شد.' });
}

module.exports = {
  uploadImage, removeOwnProfilePhoto, uploadNewsImage, uploadProfileImage, uploadPaymentReceipt, uploadClassAlbumPhoto,
  uploadOwnProfilePhoto, uploadChildProfilePhoto, removeChildProfilePhoto, getPhotoSettings, setPhotoPrefs
};
