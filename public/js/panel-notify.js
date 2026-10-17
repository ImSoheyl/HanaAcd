/* ==========================================================================
 *  panel-notify.js — «اعلان در پیام‌رسان» (تنظیمات)
 *   همه‌ی نقش‌ها: اتصالِ حساب به ربات بله با کدِ یک‌بارمصرف (باز کردنِ لینک ← Start)؛ قطعِ اتصال
 *   مدیر/مؤسس: روشن/خاموشِ کانال‌ها (بله، ایتا، پیامک)، توکن‌ها، ماتریسِ «کدام رویداد از کدام کانال»، ارسالِ آزمایشی
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HanaPanel; if (!H) return;
  var api = H.api, toast = H.toast, icon = H.icon, esc = H.escapeHtml, qs = H.qs, fa = H.fa;
  var EVS = [['dailyReport', 'گزارشِ روزانه'], ['installment', 'یادآورِ شهریه'], ['announcement', 'اطلاعیه‌ها'], ['message', 'پیام‌های مستقیم']];
  var CHS = [['bale', 'بله'], ['sms', 'پیامک'], ['eitaa', 'ایتا (کانال)']];

  /* ---------- کارتِ اتصالِ حساب (همه‌ی نقش‌ها) ---------- */
  function linkCard(ov) {
    var linked = (ov.links || []).some(function (l) { return l.channel === 'bale'; });
    return '<div class="card nf-card" id="nfLink"><div class="nf-head"><span class="nf-ico">' + icon('chat') + '</span><div><h2>گزارش‌ها در بله</h2><p>گزارشِ روزانه، یادآورِ شهریه و اطلاعیه‌ها را مستقیم در پیام‌رسانِ بله دریافت کنید؛ بدونِ نیاز به باز کردنِ پنل.</p></div></div>' +
      (!ov.bale.enabled ? '<div class="nf-off">این قابلیت هنوز توسطِ مدیریت فعال نشده است.</div>' :
        linked ? '<div class="nf-ok"><span>✅</span><div><b>حسابِ شما به بله وصل است</b><small>پیام‌ها همین‌جا برایتان می‌آید.</small></div><button type="button" class="btn btn-soft btn-sm" id="nfUnlink">قطعِ اتصال</button></div>' :
        '<div class="nf-steps"><ol><li>روی «اتصال به بله» بزنید.</li><li>در بله دکمه‌ی <b>Start</b> را بزنید.</li><li>همین‌طور! تأیید خودکار انجام می‌شود.</li></ol>' +
        '<div class="nf-act"><button type="button" class="btn btn-primary" id="nfGo">' + icon('send') + ' اتصال به بله</button></div><div id="nfCode" class="nf-code" hidden></div></div>') + '</div>';
  }
  function wireLink(card, ov) {
    var go = card.querySelector('#nfGo'), un = card.querySelector('#nfUnlink'), t = null;
    if (go) go.addEventListener('click', function () {
      go.disabled = true;
      api('notify', 'createLinkCode', { channel: 'bale' }).then(function (r) {
        go.disabled = false; if (!r.success) return toast(r.message || 'خطا', 'error');
        var box = card.querySelector('#nfCode'); box.hidden = false;
        box.innerHTML = '<p>اگر لینک باز نشد، این کد را در رباتِ <b dir="ltr">@' + esc(r.botUsername || '') + '</b> بفرستید:</p><div class="nf-cd" dir="ltr">' + esc(r.code) + '</div>' +
          (r.deepLink ? '<a class="btn btn-primary" href="' + esc(r.deepLink) + '" target="_blank" rel="noopener">باز کردنِ بله</a>' : '') + '<small>تا ۱۰ دقیقه معتبر است · در حالِ انتظارِ تأیید…</small>';
        if (r.deepLink) window.open(r.deepLink, '_blank', 'noopener');
        clearInterval(t); var n = 0;
        t = setInterval(function () {
          if (++n > 100 || !document.body.contains(card)) return clearInterval(t);
          api('notify', 'getNotifyOverview', {}).then(function (o) { if (o.success && (o.links || []).length) { clearInterval(t); toast('به بله وصل شد 🎉', 'success'); rerender(card, o); } });
        }, 3000);
      }).catch(function (e) { go.disabled = false; toast(e.message || 'خطا', 'error'); });
    });
    if (un) un.addEventListener('click', function () { if (!window.confirm('اتصال به بله قطع شود؟')) return; api('notify', 'unlink', { channel: 'bale' }).then(function () { toast('اتصال قطع شد.', 'success'); rerender(card, { links: [], bale: ov.bale }); }); });
  }
  function rerender(card, ov) { var w = document.createElement('div'); w.innerHTML = linkCard(ov); var n = w.firstChild; card.parentNode.replaceChild(n, card); wireLink(n, ov); }

  /* ---------- پیکربندیِ مدیر ---------- */
  function cfgCard(c) {
    function field(id, label, v, ph, secret) { return '<label class="nf-f"><span>' + label + '</span><input type="text" id="' + id + '" value="' + esc(v || '') + '" placeholder="' + esc(ph || '') + '" dir="ltr" autocomplete="off"' + (secret ? ' data-secret="1"' : '') + '></label>'; }
    function chan(key, title, sub, on, body) { return '<section class="nf-ch"><header><label class="nf-sw"><input type="checkbox" id="nfOn_' + key + '"' + (on ? ' checked' : '') + '><i></i></label><div><b>' + title + '</b><small>' + sub + '</small></div></header><div class="nf-body">' + body + '</div></section>'; }
    return '<div class="card nf-card" id="nfCfg"><div class="nf-head"><span class="nf-ico">' + icon('megaphone') + '</span><div><h2>کانال‌های ارتباطی با والدین</h2><p>هر رویدادی که برای والدین Push می‌شود، می‌تواند هم‌زمان در بله، پیامک یا کانالِ ایتا هم برود.</p></div></div>' +
      chan('bale', 'بله (ربات)', 'پیامِ مستقیم به هر ولیِ متصل — رایگان', c.bale.enabled, field('nfBaleTok', 'توکنِ ربات (از BotFather بله)', c.bale.hasToken ? '••••••••' : '', '123456:ABC…', 1) + field('nfBaleBot', 'نامِ کاربریِ ربات', c.bale.botUsername, 'hana_kids_bot')) +
      chan('sms', 'پیامک (کاوه‌نگار)', 'به شماره‌ی ثبت‌شده‌ی ولی — برای مواردِ مهم', c.sms.enabled, field('nfSmsKey', 'API Key', c.sms.hasKey ? '••••••••' : '', 'کلیدِ پنلِ پیامک', 1) + field('nfSmsSnd', 'شماره‌ی خط/ارسال‌کننده', c.sms.sender, '10008663')) +
      chan('eitaa', 'ایتا (کانالِ مجموعه)', 'انتشارِ اطلاعیه‌ها در کانال (ایتا چتِ تک‌تکِ والدین را نمی‌دهد)', c.eitaa.enabled, field('nfEitTok', 'توکنِ ایتایار', c.eitaa.hasToken ? '••••••••' : '', 'توکن', 1) + field('nfEitChat', 'شناسه‌ی کانال', c.eitaa.chatId, '@kindergarten')) +
      '<h3 class="nf-h3">چه رویدادی از چه کانالی برود؟</h3><div class="nf-mx"><table><thead><tr><th></th>' + CHS.map(function (x) { return '<th>' + x[1] + '</th>'; }).join('') + '</tr></thead><tbody>' +
      EVS.map(function (e) { return '<tr><td>' + e[1] + '</td>' + CHS.map(function (x) { return '<td><input type="checkbox" data-ev="' + e[0] + '" data-ch="' + x[0] + '"' + (c.events[e[0]][x[0]] ? ' checked' : '') + ' aria-label="' + e[1] + ' ← ' + x[1] + '"></td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="nf-acts"><div class="nf-tests"><button type="button" class="btn btn-soft btn-sm" data-t="bale">آزمایشِ بله</button><button type="button" class="btn btn-soft btn-sm" data-t="sms">آزمایشِ پیامک</button><button type="button" class="btn btn-soft btn-sm" data-t="eitaa">آزمایشِ ایتا</button></div><button type="button" class="btn btn-primary" id="nfSave">ذخیره‌ی تنظیمات</button></div>' +
      '<p class="nf-note">توکن‌ها فقط روی سرور نگه‌داری می‌شوند و به مرورگر برنمی‌گردند. «آزمایشِ بله» به حسابِ خودِ شما می‌فرستد (اول از کارتِ بالا وصل کنید).</p></div>';
  }
  function wireCfg(card) {
    function val(id) { var e = qs(id); return e ? e.value.trim() : ''; }
    function collect() {
      var ev = {}; card.querySelectorAll('[data-ev]').forEach(function (x) { var e = x.getAttribute('data-ev'); ev[e] = ev[e] || {}; ev[e][x.getAttribute('data-ch')] = x.checked; });
      return { bale: { enabled: qs('nfOn_bale').checked, token: val('nfBaleTok'), botUsername: val('nfBaleBot') }, sms: { enabled: qs('nfOn_sms').checked, apiKey: val('nfSmsKey'), sender: val('nfSmsSnd') },
        eitaa: { enabled: qs('nfOn_eitaa').checked, token: val('nfEitTok'), chatId: val('nfEitChat') }, events: ev };
    }
    qs('nfSave').addEventListener('click', function () {
      var b = qs('nfSave'); b.disabled = true;
      api('notify', 'saveNotifyConfig', { config: collect() }).then(function (r) { b.disabled = false; if (!r.success) return toast(r.message || 'ذخیره نشد', 'error'); toast('تنظیمات ذخیره شد.', 'success'); })
        .catch(function (e) { b.disabled = false; toast(e.message || 'خطا', 'error'); });
    });
    card.querySelectorAll('[data-t]').forEach(function (b) {
      b.addEventListener('click', function () {
        var ch = b.getAttribute('data-t'), phone = '';
        if (ch === 'sms') { phone = window.prompt('شماره‌ی موبایلِ مقصد برای پیامکِ آزمایشی:', ''); if (!phone) return; }
        b.disabled = true;
        api('notify', 'saveNotifyConfig', { config: collect() }).then(function () { return api('notify', 'sendTest', { channel: ch, phone: phone }); })
          .then(function (r) { b.disabled = false; toast(r.message || (r.success ? 'ارسال شد' : 'ناموفق'), r.success ? 'success' : 'error'); })
          .catch(function (e) { b.disabled = false; toast(e.message || 'خطا', 'error'); });
      });
    });
  }

  function overview(ctx) { return ctx.memo('nfOv', function () { return api('notify', 'getNotifyOverview', {}); }); }

  // کارتِ اتصالِ حساب به بله → بخشِ «اعلان‌ها» (همه‌ی نقش‌ها)
  H.registerSettingsPart({ id: 'nf-link', section: 'notifications', order: 0, render: function (ctx) {
    return overview(ctx).then(function (ov) {
      if (!ov || !ov.success) return null;
      return { html: '<div class="nf-wrap">' + linkCard(ov) + '</div>', wire: function (root) { wireLink(root.querySelector('#nfLink'), ov); } };
    });
  } });
  // پیکربندیِ کانال‌ها → بخشِ «کانال‌هایِ ارتباطی» (مدیر/مؤسس)
  H.registerSettingsPart({ id: 'nf-cfg', section: 'channels', order: 0, roles: ['Founder', 'Manager'], render: function (ctx) {
    return overview(ctx).then(function (ov) {
      if (!ov || !ov.success || !ov.config) return null;
      return { html: '<div class="nf-wrap">' + cfgCard(ov.config) + '</div>', wire: function (root) { wireCfg(root.querySelector('#nfCfg')); } };
    });
  } });
})();
