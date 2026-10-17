const db = require('../db');
const { newId } = require('./crypto');

/**
 * هر رخداد مهم (ثبت/ویرایش/حذف/تغییر وضعیت و ...) را در جدول Logs می‌نویسد —
 * معادل logAction_ در Auth.gs. هرگز نباید باعث شکستِ عملیاتِ اصلی شود، برای
 * همین کاملاً silent-fail است.
 */
function logAction(userId, username, action, details) {
  try {
    db.insert('Logs', {
      LogID: newId('L-'),
      UserID: userId || '',
      Username: username || '',
      Action: action,
      Timestamp: new Date().toISOString(),
      Details: details || ''
    });
  } catch (e) { /* لاگ نباید هیچ‌وقت باعث شکست عملیات اصلی شود */ }
}

module.exports = { logAction };
