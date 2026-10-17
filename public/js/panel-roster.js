/* ==========================================================================
 *  panel-roster.js — دکمه‌های «PDF لیست دانش‌آموزان» (دانش‌آموز، ولی، موبایل، نشانی)
 *   ۱) صفحه‌ی «دانش‌آموزان»: کنارِ فیلترها؛ لیست را بر اساسِ کلاس و وضعیتِ انتخاب‌شده می‌سازد
 *      (کلاس = «همه‌ی کلاس‌ها» → لیستِ کلی).
 *   ۲) صفحه‌ی «کلاس‌ها»: بالای صفحه «لیستِ کلیِ دانش‌آموزان» و روی هر کارتِ کلاس «لیست PDF».
 *  باید بعد از panel.js / panel-ui.js / panel-people.js لود شود. هیچ‌کدام از فایل‌های دیگر را تغییر نمی‌دهد؛
 *  با یک MutationObserver دکمه‌ها را بعد از هر رسمِ دوباره‌ی صفحه اضافه می‌کند.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel, U = window.HanaUI;
  if (!H || !U || !U.runDocAction) return;
  var api = H.api, STATE = H.STATE;

  var ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/></svg>';

  (function addStyle() {
    var st = document.createElement('style');
    st.textContent = '.rs-cls-row{margin-top:10px}.rs-cls-row .rs-cls-btn{width:100%;display:inline-flex;align-items:center;justify-content:center;gap:6px}#rsAllBtn{display:inline-flex;align-items:center;gap:6px}#rsPdfBtn{display:inline-flex;align-items:center;gap:6px}#rsPdfBtn svg{flex:none}';
    document.head.appendChild(st);
  })();

  function allowed() {
    var r = STATE && STATE.session && STATE.session.role;
    return r === 'Founder' || r === 'Manager';
  }

  function run(btn, classId, status) {
    return U.runDocAction(btn, function () {
      return api('classes', 'generateStudentRosterPdf', { classId: classId || 'all', status: status || 'Active' });
    });
  }

  function decorate() {
    if (!allowed()) return;

    // ۱) نوارِ ابزارِ «دانش‌آموزان» (فقط تبِ دانش‌آموزان؛ دکمه‌ی «فقط بدهکاران» فقط همان‌جا هست)
    var tb = document.querySelector('.pp-toolbar');
    if (tb && tb.querySelector('#ppDebt') && !tb.querySelector('#rsPdfBtn')) {
      var b = document.createElement('button');
      b.type = 'button'; b.id = 'rsPdfBtn'; b.className = 'pp-toggle';
      b.title = 'PDF لیستِ دانش‌آموزان (نام، ولی، موبایل، نشانی) — بر اساسِ کلاس و وضعیتِ انتخاب‌شده';
      b.innerHTML = ICON + ' لیست PDF';
      b.addEventListener('click', function () {
        var sel = document.getElementById('ppClass');
        var on = document.querySelector('#ppStatus button.on');
        run(b, sel ? sel.value : 'all', on ? on.getAttribute('data-v') : 'Active');
      });
      var sp = tb.querySelector('.sp');
      if (sp) tb.insertBefore(b, sp); else tb.appendChild(b);
    }

    // ۲) صفحه‌ی کلاس‌ها
    var addBtn = document.getElementById('btnAddClass');
    if (addBtn && !document.getElementById('rsAllBtn')) {
      var all = document.createElement('button');
      all.type = 'button'; all.id = 'rsAllBtn'; all.className = 'btn btn-outline';
      all.innerHTML = ICON + ' لیستِ کلیِ دانش‌آموزان';
      all.addEventListener('click', function () { run(all, 'all', 'Active'); });
      addBtn.parentNode.insertBefore(all, addBtn);
    }
    document.querySelectorAll('.hp-class-card').forEach(function (card) {
      if (card.querySelector('.rs-cls-btn')) return;
      var edit = card.querySelector('[data-edit-class]');
      if (!edit) return;
      var id = edit.getAttribute('data-edit-class');
      var c = document.createElement('button');
      c.type = 'button'; c.className = 'btn btn-sm btn-outline rs-cls-btn';
      c.title = 'PDF لیستِ دانش‌آموزانِ این کلاس';
      c.innerHTML = ICON + ' لیست PDF';
      c.addEventListener('click', function () { run(c, id, 'Active'); });
      var row = document.createElement('div'); row.className = 'rs-cls-row'; row.appendChild(c);
      card.appendChild(row); // ردیفِ جدا و تمام‌عرض؛ ردیفِ «ویرایش» جا برای دو دکمه ندارد
    });
  }

  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    (window.requestAnimationFrame || setTimeout)(function () { queued = false; try { decorate(); } catch (e) { /* رابطِ اصلی نباید به‌خاطرِ این دکمه‌ها بشکند */ } });
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  schedule();
})();
