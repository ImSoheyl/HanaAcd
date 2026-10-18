/**
 * عکسِ ولی و عکسِ فرزند دو چیزِ جدا هستند:
 *   Users.ProfileImageUrl   → عکسِ خودِ ولی       Students.ImageUrl → عکسِ هر فرزند
 * ترجیحاتِ ولی (فقط نمایش؛ هیچ فایلی کپی نمی‌شود):
 *   Users.ProfilePhotoSource   '' | 'child:<StudentID>' — عکسِ نمایشیِ ولی از عکسِ یکی از فرزندان باشد
 *   Users.ChildPhotoFromParent '' | '1' — (فقط ولیِ تک‌فرزند) عکسِ ولی برای فرزند هم نمایش داده شود
 * قاعده‌ی پیش‌فرض: اگر ولیِ تک‌فرزند فقط یکی از دو عکس را گذاشته باشد، همان برای هر دو نمایش داده می‌شود.
 */
const db = require('../db');

function kidsOf(parentUserId) {
  return db.filter('Students', (s) => String(s.ParentUserID) === String(parentUserId));
}

function effectiveParentImage(user, kids) {
  if (!user) return '';
  if (user.Role !== 'Parent') return user.ProfileImageUrl || '';
  const list = kids || kidsOf(user.UserID);
  const src = String(user.ProfilePhotoSource || '');
  if (src.indexOf('child:') === 0) {
    const k = list.find((s) => String(s.StudentID) === src.slice(6));
    if (k && k.ImageUrl) return k.ImageUrl;
  }
  if (user.ProfileImageUrl) return user.ProfileImageUrl;
  if (list.length === 1 && list[0].ImageUrl) return list[0].ImageUrl;
  return '';
}

function effectiveChildImage(student, parentUser, kids) {
  if (!student) return '';
  const own = student.ImageUrl || '';
  if (!parentUser || parentUser.Role !== 'Parent') return own;
  const list = kids || kidsOf(parentUser.UserID);
  if (list.length !== 1) return own;
  if ((parentUser.ChildPhotoFromParent === '1' || parentUser.ChildPhotoFromParent === true) && parentUser.ProfileImageUrl) return parentUser.ProfileImageUrl;
  return own || parentUser.ProfileImageUrl || '';
}

function parentUserOf(student) {
  return student ? db.find('Users', (u) => String(u.UserID) === String(student.ParentUserID)) : null;
}

module.exports = { effectiveParentImage, effectiveChildImage, parentUserOf, kidsOf };
