/* ==========================================================================
 *  panel-offline-attendance.js — ثبتِ آفلاینِ حضور و غیاب برایِ معلم
 *
 *  ایده: هرگز اجازه نده نبودِ اینترنت جلویِ ثبتِ حضور را بگیرد.
 *   ۱) آخرین فهرستِ کلاس/حضورِ هر روز در IndexedDB کش می‌شود → باز کردنِ
 *      صفحه‌ی حضور و غیاب حتی آفلاین هم فهرستِ بچه‌ها را نشان می‌دهد.
 *   ۲) اگر «ذخیره» وقتی آفلاین باشد زده شود، به‌جایِ خطا، در یک صفِ محلی
 *      ذخیره می‌شود و به‌محضِ وصل‌شدنِ اینترنت (رویدادِ online + هر ۲۰ ثانیه
 *      + کلیکِ دستی) خودکار به سرور ارسال می‌شود.
 *  این ماژول API عمومی‌اش را رویِ window.HanaOfflineAttendance می‌گذارد؛
 *  panel.js (بخشِ ROUTES.attendance) از همین‌ها استفاده می‌کند.
 * ========================================================================== */
(function () {
  'use strict';
  var DB_NAME = 'hana-offline', DB_VERSION = 1;
  var STORE_QUEUE = 'attendanceQueue', STORE_CACHE = 'attendanceCache';
  var dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('IndexedDB در دسترس نیست'));
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE_QUEUE)) db.createObjectStore(STORE_QUEUE, { keyPath: 'qid' });
        if (!db.objectStoreNames.contains(STORE_CACHE)) db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }

  function tx(store, mode) { return openDb().then(function (db) { return db.transaction(store, mode).objectStore(store); }); }
  function reqToPromise(req) { return new Promise(function (res, rej) { req.onsuccess = function () { res(req.result); }; req.onerror = function () { rej(req.error); }; }); }

  /* ---------------- کشِ آخرین فهرست/وضعیتِ حضور (برایِ بازِ کردنِ آفلاین) ---------------- */
  function cachePut(key, value) {
    return tx(STORE_CACHE, 'readwrite').then(function (s) { return reqToPromise(s.put({ key: key, value: value, at: Date.now() })); }).catch(function () {});
  }
  function cacheGet(key) {
    return tx(STORE_CACHE, 'readonly').then(function (s) { return reqToPromise(s.get(key)); }).then(function (r) { return r ? r.value : null; }).catch(function () { return null; });
  }

  /* ---------------- صفِ ارسال‌نشده‌هایِ حضور و غیاب ---------------- */
  function queueAdd(dateStr, records) {
    var qid = 'q_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    // uid: صفِ هر معلم جدا است؛ در دستگاهِ مشترک، ورودِ کاربرِ دیگر نباید حضورِ معلمِ قبلی را با حسابِ خودش بفرستد
    var H0 = window.HanaPanel; var uid = (H0 && H0.STATE && H0.STATE.session && H0.STATE.session.userId) || '';
    return tx(STORE_QUEUE, 'readwrite').then(function (s) { return reqToPromise(s.put({ qid: qid, uid: uid, dateStr: dateStr, records: records, savedAt: Date.now(), fails: 0 })); });
  }
  function queueAll() {
    return tx(STORE_QUEUE, 'readonly').then(function (s) { return reqToPromise(s.getAll ? s.getAll() : s.get()); }).catch(function () { return []; });
  }
  function queuePut(item) { return tx(STORE_QUEUE, 'readwrite').then(function (s) { return reqToPromise(s.put(item)); }).catch(function () {}); }
  function queueRemove(qid) {
    return tx(STORE_QUEUE, 'readwrite').then(function (s) { return reqToPromise(s.delete(qid)); }).catch(function () {});
  }

  var syncing = false;
  function syncQueue() {
    if (syncing || !navigator.onLine || document.hidden) return Promise.resolve(0);
    var H = window.HanaPanel; if (!H || !H.STATE || !H.STATE.token || !H.STATE.session) return Promise.resolve(0);
    var me = H.STATE.session.userId, stopAll = false;
    syncing = true;
    return queueAll().then(function (items) {
    // فقط موردهای خودِ همین کاربر (موردهای قدیمیِ بدونِ uid متعلق به اولین کاربرِ واردشده حساب می‌شوند)
    items = items.filter(function (it) { return !it.uid || it.uid === me; });
    if (!items.length) { syncing = false; return 0; }
      var okCount = 0;
      return items.reduce(function (chain, item) {
        return chain.then(function () {
        if (stopAll) return;
        return H.api('teacher', 'saveAttendance', { dateStr: item.dateStr, records: item.records }).then(function (res) {
          if (res && res.success) { okCount += 1; return queueRemove(item.qid); }
          // ردِ قطعیِ سرور (تاریخ/کلاس نامعتبر، …): تکرارِ بی‌نهایت فایده ندارد؛ بعد از ۳ بار دور ریخته و به کاربر گفته می‌شود
          item.fails = (item.fails || 0) + 1;
          if (item.fails >= 3) {
            if (H.toast) H.toast('حضورِ آفلاینِ ' + item.dateStr + ' توسط سرور پذیرفته نشد' + (res && res.message ? ': ' + res.message : '') + ' — لطفاً دوباره ثبت کنید.', 'error');
            return queueRemove(item.qid);
          }
          return queuePut(item);
        }).catch(function (err) {
          // نشست منقضی/ممنوع: ارسالِ بقیه فایده ندارد و داده باید در صف بماند؛ خطای شبکه هم همین‌طور
          if (err && (err.status === 401 || err.status === 403)) stopAll = true;
        });
        });
      }, Promise.resolve()).then(function () {
        syncing = false;
        if (okCount && window.HanaPanel && window.HanaPanel.toast) window.HanaPanel.toast(okCount + ' حضور و غیابِ آفلاین با موفقیت ارسال شد.', 'success');
        broadcastQueueSize();
        return okCount;
      });
    }).catch(function () { syncing = false; return 0; });
  }

  function broadcastQueueSize() {
    queueAll().then(function (items) {
      document.dispatchEvent(new CustomEvent('hana:offline-queue', { detail: { pending: items.length } }));
    });
  }

  window.addEventListener('online', syncQueue);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) syncQueue(); });
  setInterval(syncQueue, 30000);
  setTimeout(syncQueue, 3000);

  window.HanaOfflineAttendance = {
    isOnline: function () { return navigator.onLine; },
    cachePut: cachePut, cacheGet: cacheGet,
    queueAdd: function (dateStr, records) { return queueAdd(dateStr, records).then(broadcastQueueSize); },
    pendingCount: function () { return queueAll().then(function (items) { return items.length; }); },
    syncNow: syncQueue
  };
})();
