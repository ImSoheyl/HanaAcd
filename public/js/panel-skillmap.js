/*! نقشهٔ مهارت — هانا (نسخهٔ ۲: بازطراحیِ کامل). بدونِ وابستگی؛ RTL، تم روشن/تیره (از توکن‌های پنل)، دسترس‌پذیر، ریسپانسیو.
 *
 *  SkillMap.mount(el, { mode:'student', studentId })   // معلم/مدیر/ولی
 *  SkillMap.mount(el, { mode:'class', classId })        // معلم (کلاسِ خودش) / مدیر (classId لازم)
 *  SkillMap.mountEditor(el, { onSaved })               // مدیر/مؤسس: ویرایشِ پیش‌نیازها
 *  اختیاری: { api:(action,body)=>Promise<json>, growthApi:(action,body)=>Promise<json>, base:'/api/skillmap' }
 *
 *  زبانِ بصری: «رنگ = حوزه، شکل = وضعیت».
 *    تسلط‌یافته = پر و تیک · در تمرین = نیم‌دایره · آماده = حلقه‌ی درخشان · به‌زودی = خط‌چین · قفل = کم‌رنگ
 *  نقشه: هر حوزه یک مسیر (ردیف) است و مرحله‌ها از راست به چپ پیش می‌روند؛ یال‌های پیش‌نیاز با خط وصل شده‌اند.
 */
(function () {
  'use strict';
  var fa = function (n) { return Number(n).toLocaleString('fa-IR'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* ---------- آیکن‌ها (SVG خطی؛ بدونِ ایموجی) ---------- */
  var IC = {
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    half: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
    spark: '<path d="M12 3.5 14.2 9.8 20.5 12l-6.3 2.2L12 20.5l-2.2-6.3L3.5 12l6.3-2.2z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2.2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    map: '<path d="M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7z"/><path d="M9 4v13M15 7v13"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r=".8"/><circle cx="3.5" cy="12" r=".8"/><circle cx="3.5" cy="18" r=".8"/>',
    alert: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
    users: '<path d="M17 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-6A3.5 3.5 0 0 0 4 18.5V20"/><circle cx="10.5" cy="8" r="3.5"/><path d="M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.3M15.5 4.7a3.5 3.5 0 0 1 0 6.6"/>',
    arrow: '<path d="M19 12H5m6-6-6 6 6 6"/>',
    pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    undo: '<path d="M3 7v5h5"/><path d="M3.5 12A9 9 0 1 1 6 18.4"/>',
    seed: '<path d="M7 20h10"/><path d="M10 20c0-4.5-1-6-4-8 3-1 6 .5 6 4"/><path d="M14 20c0-6 2-8 6-10-1 5-2 7-6 8"/>',
    empty: '<circle cx="12" cy="12" r="8" stroke-dasharray="3.2 3.2"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>'
  };
  function ico(n, s) { s = s || 18; return '<svg class="sk-i" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (IC[n] || '') + '</svg>'; }

  var ST = {
    Mastered: { t: 'تسلط یافته', i: 'check', d: 'کودک بر این مهارت تسلط دارد.' },
    Practicing: { t: 'در حال تمرین', i: 'half', d: 'کودک در حال تمرینِ این مهارت است.' },
    Ready: { t: 'آمادهٔ ارائه', i: 'spark', d: 'همهٔ پیش‌نیازها تسلط یافته‌اند؛ می‌توان این مهارت را ارائه کرد.' },
    Soon: { t: 'به‌زودی آماده', i: 'clock', d: 'پیش‌نیازِ آن در حال تمرین است.' },
    Locked: { t: 'نیازمند پیش‌نیاز', i: 'lock', d: 'پیش‌نیازهایش هنوز شروع یا کامل نشده‌اند.' }
  };
  var LEVEL = ['پایه', 'میانی', 'پیشرفته'];
  var lvName = function (L) { return LEVEL[L - 1] ? 'مرحلهٔ ' + LEVEL[L - 1] : 'مرحلهٔ ' + fa(L); };
  var KIND = { Ready: 'همین حالا مناسب است', stalled: 'نیازمند توجه', Soon: 'به‌زودی' };
  var STN = { NotStarted: 'شروع نشده', Practicing: 'در حال تمرین', Mastered: 'تسلط یافت' };
  var FILTERS = [['all', 'همه'], ['Ready', 'آمادهٔ ارائه'], ['Practicing', 'در حال تمرین'], ['Mastered', 'تسلط یافته'], ['Locked', 'در انتظار پیش‌نیاز']];

  /* ---------- استایل (روی توکن‌های --p-* پنل؛ تیره خودکار) ---------- */
  var CSS = `
.sk,.sk-layer{--k-surf:var(--p-surface,#fff);--k-surf2:var(--p-canvas-2,#F3F6F4);--k-ink:var(--p-ink,#1B2420);--k-ink2:var(--p-ink-2,#4A5650);--k-ink3:var(--p-ink-3,#5E6A63);--k-line:var(--p-line,#E5EAE6);--k-line2:var(--p-line-2,#D2DBD5);--k-ok:var(--p-sage,#1F6B45);--k-warn:var(--p-honey,#C68A21);--k-focus:var(--p-sky,#3767B5);--onb:#fff;
--a-PracticalLife:var(--p-honey,#C68A21);--a-Sensorial:var(--p-coral,#B63C26);--a-Math:var(--p-sky,#3767B5);--a-Language:var(--p-lilac,#6F5DA8);--a-Culture:var(--p-sage,#1F6B45);--ac:var(--k-ink2);
font:inherit;color:var(--k-ink);line-height:1.7}
html[data-theme="dark"] .sk,html[data-theme="dark"] .sk-layer{--onb:#0F1512}
.sk{display:grid;gap:16px;max-width:100%;min-width:0;grid-template-columns:minmax(0,1fr)}.sk *,.sk-layer *{box-sizing:border-box}.sk>*{min-width:0}
.sk button,.sk-layer button{font:inherit;color:inherit;cursor:pointer}.sk button:disabled,.sk-layer button:disabled{cursor:not-allowed;opacity:.55}
.sk :focus-visible,.sk-layer :focus-visible{outline:3px solid var(--k-focus);outline-offset:2px}
.sk-i{flex:none;display:block}.sk-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.sk-card{background:var(--k-surf);border:1px solid var(--k-line);border-radius:20px;box-shadow:var(--p-sh-1,0 1px 2px rgba(0,0,0,.05))}
.sk-sub{margin:0;color:var(--k-ink2);font-size:.86rem}.sk-h{margin:0;font-size:1.02rem;font-weight:800;color:var(--k-ink)}
.sk-btn{min-height:44px;padding:8px 16px;border-radius:12px;border:1px solid var(--k-line2);background:var(--k-surf);display:inline-flex;gap:8px;align-items:center;justify-content:center;font-weight:700;transition:background var(--dur-1,.14s),border-color var(--dur-1,.14s)}
.sk-btn:hover:not(:disabled){background:var(--k-surf2);border-color:var(--k-ink3)}
.sk-btn.pri{background:var(--p-sage-fill,#1F6B45);border-color:var(--p-sage-fill,#1F6B45);color:#fff}.sk-btn.pri:hover:not(:disabled){background:var(--p-sage,#1F6B45);border-color:var(--p-sage,#1F6B45)}
html[data-theme="dark"] .sk-btn.pri:hover:not(:disabled){background:var(--p-sage-2-fill,#287C4F);border-color:var(--p-sage-2-fill,#287C4F)}
.sk-btn.sm{min-height:40px;padding:4px 12px;font-size:.86rem}
.sk-seg{display:inline-flex;padding:4px;gap:4px;border-radius:14px;background:var(--k-surf2);border:1px solid var(--k-line);max-width:100%}
.sk-seg button{min-height:40px;padding:4px 16px;border:0;border-radius:10px;background:transparent;font-weight:700;color:var(--k-ink2);display:inline-flex;gap:8px;align-items:center;white-space:nowrap}
.sk-seg button[aria-pressed=true],.sk-seg button[aria-checked=true]{background:var(--k-surf);color:var(--k-ink);box-shadow:var(--p-sh-1,0 1px 3px rgba(0,0,0,.1))}
.sk-seg button:disabled{opacity:.5}
.sk-bar{display:flex;height:8px;border-radius:99px;background:var(--k-line);overflow:hidden}.sk-bar>i{display:block;height:100%;background:var(--ac)}.sk-bar>i.p{background:color-mix(in srgb,var(--ac) 42%,transparent)}
/* بالا: تب‌ها + فهرستِ کودکان */
.sk-top{display:grid;gap:12px}.sk-tabrow{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.sk-find{margin-inline-start:auto;min-height:40px;min-width:0;width:min(100%,200px);padding:0 14px;border-radius:12px;border:1px solid var(--k-line2);background:var(--k-surf);color:var(--k-ink);font:inherit}
.sk-roster{display:flex;gap:8px;overflow-x:auto;padding:4px 2px 8px;scroll-snap-type:x proximity;scrollbar-width:thin}
.sk-kid{flex:none;scroll-snap-align:start;min-height:56px;padding:6px 16px 6px 8px;border-radius:99px;border:1px solid var(--k-line2);background:var(--k-surf);display:flex;gap:10px;align-items:center;text-align:start}
.sk-kid[aria-pressed=true]{border-color:var(--k-ok);background:var(--p-sage-soft,#E6EFE6);box-shadow:0 0 0 1px var(--k-ok) inset}
.sk-kid .av{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:.85rem;background:var(--k-surf2);color:var(--k-ink);border:2px solid var(--k-line2);flex:none}
.sk-kid small{display:flex;gap:6px;align-items:center;color:var(--k-ink2);font-size:.76rem;line-height:1.3}.sk-kid b{font-size:.9rem;line-height:1.4}.sk-kid .w{color:var(--k-ink);display:inline-flex}
/* خلاصه */
.sk-hero{display:grid;grid-template-columns:auto minmax(0,1fr);gap:16px 22px;align-items:center;padding:20px}
.sk-ring{width:96px;height:96px;flex:none}.sk-ring .t{font-size:24px;font-weight:800;fill:var(--k-ink)}.sk-ring .u{font-size:9px;fill:var(--k-ink2)}
.sk-hero h2{margin:0;font-size:1.3rem;font-weight:800;line-height:1.4}
.sk-pills{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.sk-pill{display:inline-flex;gap:6px;align-items:center;padding:3px 12px;border-radius:99px;border:1px solid var(--k-line2);font-size:.82rem;color:var(--k-ink2);background:var(--k-surf2)}.sk-pill b{color:var(--k-ink)}
.sk-areas{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:14px;padding-top:16px;border-top:1px solid var(--k-line)}
.sk-ar{display:grid;gap:6px;--ac:var(--k-ink2)}.sk-ar>div{display:flex;justify-content:space-between;gap:8px;font-size:.82rem;align-items:baseline}.sk-ar b{font-weight:700}.sk-ar span{color:var(--k-ink2)}
/* ارائهٔ بعدی */
.sk-sec{display:grid;gap:10px}.sk-sec>header{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
.sk-next{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr))}
.sk-nx{--ad:color-mix(in srgb,var(--ac) 72%,#000);position:relative;display:grid;gap:6px;align-content:start;padding:16px 18px 14px;border-radius:18px;overflow:hidden}
.sk-nx::before{content:"";position:absolute;inset-block:0;inset-inline-start:0;width:5px;background:var(--ac)}
.sk-nx .k{display:inline-flex;gap:6px;align-items:center;font-size:.78rem;font-weight:800;color:var(--k-ink2)}.sk-nx.stalled .k{color:var(--ink-warn,#92660B)}
.sk-nx b.n{font-size:1.04rem;line-height:1.5}.sk-nx .why{font-size:.84rem;color:var(--k-ink2)}
.sk-tip{display:flex;gap:8px;align-items:flex-start;font-size:.84rem;color:var(--k-ink);background:var(--p-honey-soft,#FBEFD8);border-radius:12px;padding:8px 12px}.sk-tip .sk-i{margin-top:3px;color:var(--ink-warn,#92660B)}
.sk-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}
.sk-done{display:flex;gap:12px;align-items:center;padding:16px 20px;color:var(--k-ink)}.sk-done .sk-i{color:var(--k-ok)}
/* نوار ابزار */
.sk-tools{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.sk-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:thin;flex:1 1 auto;min-width:0}
.sk-chip{flex:none;min-height:40px;padding:2px 14px;border-radius:99px;border:1px solid var(--k-line2);background:var(--k-surf);display:flex;gap:8px;align-items:center;white-space:nowrap;font-weight:600;font-size:.88rem}
.sk-chip em{font-style:normal;color:var(--k-ink2);font-weight:700;font-size:.8rem}
.sk-chip[aria-pressed=true]{background:var(--k-ink);border-color:var(--k-ink);color:var(--k-surf)}.sk-chip[aria-pressed=true] em{color:inherit;opacity:.85}
.sk-sw{width:14px;height:14px;border-radius:50%;flex:none;display:inline-block;border:2px solid var(--ac);color:var(--ac)}
.sk-sw.Mastered{background:var(--ac)}.sk-sw.Practicing{background:linear-gradient(90deg,transparent 50%,var(--ac) 50%)}.sk-sw.Ready{box-shadow:0 0 0 3px color-mix(in srgb,var(--ac) 30%,transparent)}.sk-sw.Locked{border-style:dotted;opacity:.7}
/* گره‌ها: رنگ = حوزه، شکل = وضعیت */
.sk-n{--ad:color-mix(in srgb,var(--ac) 72%,#000);position:relative;z-index:2;display:flex;gap:10px;align-items:center;text-align:start;width:100%;min-height:58px;padding:9px 14px 9px 12px;border-radius:14px;border:1.5px solid var(--k-line2);background:var(--k-surf);box-shadow:var(--p-sh-1,0 1px 2px rgba(0,0,0,.06));transition:opacity var(--dur-2,.24s),box-shadow var(--dur-1,.14s),transform var(--dur-1,.14s)}
html[data-theme="dark"] .sk-n{--ad:var(--ac)}
.sk-n:hover{transform:translateY(-1px)}
.sk-n::after{content:"";position:absolute;inset-block:12px;inset-inline-start:-1.5px;width:5px;border-radius:5px;background:var(--ac)}
.sk-ico{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;flex:none;border:2px solid var(--ac);color:var(--ad);margin-inline-start:4px}
.sk-nt{display:grid;min-width:0;line-height:1.45}.sk-nt b{font-size:.92rem;font-weight:700;overflow-wrap:anywhere}.sk-nt small{font-size:.76rem;color:var(--k-ink2)}.sk-nt small u{text-decoration:none;color:var(--ink-warn,#92660B);font-weight:800}
.sk-n.st-Mastered{background:color-mix(in srgb,var(--ac) 15%,var(--k-surf));border-color:color-mix(in srgb,var(--ac) 50%,var(--k-surf))}.sk-n.st-Mastered .sk-ico{background:var(--ad);border-color:var(--ad);color:var(--onb)}
.sk-n.st-Practicing{background:color-mix(in srgb,var(--ac) 7%,var(--k-surf));border-color:var(--ac)}
.sk-n.st-Ready{border-color:var(--ac);box-shadow:0 0 0 4px color-mix(in srgb,var(--ac) 26%,transparent),var(--p-sh-2,0 4px 14px rgba(0,0,0,.1))}.sk-n.st-Ready .sk-ico{background:color-mix(in srgb,var(--ac) 22%,var(--k-surf))}
.sk-n.st-Soon{border-style:dashed;border-color:var(--ac)}.sk-n.st-Soon .sk-ico{border-style:dashed}
.sk-n.st-Locked{border-style:dotted;background:var(--k-surf2);box-shadow:none}.sk-n.st-Locked .sk-ico{border-color:var(--k-line2);border-style:dotted;color:var(--k-ink3)}.sk-n.st-Locked .sk-nt b{color:var(--k-ink2)}
.sk-n.is-sel{outline:3px solid var(--k-ink);outline-offset:3px;opacity:1}.sk-n.dim{opacity:.28}.sk-n.hide{display:none}
.sk-map.has-sel .sk-n:not(.is-sel):not(.is-req):not(.is-unl):not(.is-soft){opacity:.3}
/* نقشه */
.sk-mapwrap{overflow-x:auto;padding:4px 2px 10px}.sk-map{position:relative;display:grid;grid-template-columns:128px repeat(var(--cols),minmax(176px,1fr));column-gap:48px;min-width:calc(128px + var(--cols)*224px);padding:6px 16px 10px}
.sk-edges{position:absolute;inset:0;z-index:1;pointer-events:none;overflow:visible}
.sk-e{fill:none;stroke:var(--k-line2);stroke-width:1.8;transition:opacity var(--dur-2,.24s),stroke var(--dur-2,.24s)}
.sk-e.walked{stroke:var(--k-ok);stroke-width:2.6}.sk-e.soft{stroke:var(--k-ink3);stroke-dasharray:3 6;stroke-width:1.6}
.sk-map.has-sel .sk-e{opacity:.12}.sk-map.has-sel .sk-e.on{opacity:1;stroke:var(--k-ink);stroke-width:2.6}.sk-map.has-sel .sk-e.soft.on{stroke:var(--k-ink2)}.sk-edot{fill:var(--k-line2)}.sk-edot.walked{fill:var(--k-ok)}.sk-map.has-sel .sk-edot{opacity:.12}.sk-map.has-sel .sk-edot.on{opacity:1;fill:var(--k-ink)}
.sk-lh{grid-row:1;padding:4px 0 12px;display:flex;gap:10px;align-items:center;color:var(--k-ink2);font-size:.82rem;font-weight:700}.sk-lh:after{content:"";flex:1;height:2px;border-radius:2px;background:repeating-linear-gradient(90deg,var(--k-line2) 0 6px,transparent 6px 11px)}
.sk-band{grid-column:1/-1;z-index:0;margin-inline:-16px;border-radius:18px;background:color-mix(in srgb,var(--ac) 6%,var(--k-surf));border:1px solid color-mix(in srgb,var(--ac) 14%,var(--k-line))}
.sk-lane{grid-column:1;z-index:2;align-self:center;display:grid;gap:6px;text-align:start;padding:8px 4px;background:transparent;border:0;border-radius:12px}
.sk-lane b{display:flex;gap:8px;align-items:center;font-size:.9rem}.sk-lane b:before{content:"";width:10px;height:26px;border-radius:5px;background:var(--ac);flex:none}.sk-lane small{color:var(--k-ink2);font-size:.76rem}.sk-lane[aria-pressed=true]{background:color-mix(in srgb,var(--ac) 18%,var(--k-surf))}
.sk-lane .sk-bar{height:6px}
.sk-cell{z-index:2;display:flex;flex-direction:column;justify-content:center;gap:12px;padding:14px 0;min-height:92px}
.sk-map .sk-n.laneoff{opacity:.28}
/* فهرست (موبایل) */
.sk-list{display:grid;gap:16px}.sk-asec{display:grid;gap:8px}.sk-asec>header{display:grid;gap:6px;padding-inline:4px}.sk-asec>header>div{display:flex;gap:8px;align-items:center;justify-content:space-between}.sk-asec h3{margin:0;font-size:.95rem;display:flex;gap:8px;align-items:center}.sk-asec h3:before{content:"";width:10px;height:22px;border-radius:5px;background:var(--ac)}.sk-asec header span{font-size:.8rem;color:var(--k-ink2)}
.sk-asec .sk-n small.need{display:block;margin-top:2px}
.sk-empty{padding:28px 20px;text-align:center;color:var(--k-ink2);display:grid;gap:10px;justify-items:center}
.sk-skel{height:84px;border-radius:18px;background:var(--k-surf2);animation:skp 1.3s ease-in-out infinite}
@keyframes skp{50%{opacity:.5}}
/* نمای کلاس */
.sk-tiles{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}.sk-tile{padding:14px 18px;display:grid;gap:2px}.sk-tile b{font-size:1.5rem;line-height:1.3}.sk-tile span{font-size:.82rem;color:var(--k-ink2)}
.sk-two{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));align-items:start}.sk-pad{padding:16px 18px;display:grid;gap:10px}
.sk-bn{display:grid;gap:4px;padding:10px 12px;border-radius:14px;border:1px solid var(--k-line);background:var(--k-surf2)}.sk-bn b{font-size:.92rem}.sk-bn small{color:var(--k-ink2)}
.sk-grp{display:grid;gap:8px;padding:12px;border-radius:14px;border:1px solid var(--k-line);background:var(--k-surf2)}.sk-grp>div{display:flex;gap:8px;flex-wrap:wrap}
.sk-name{display:inline-flex;min-height:36px;padding:2px 14px;align-items:center;border-radius:99px;border:1px solid var(--k-line2);background:var(--k-surf);font-size:.86rem;font-weight:600}
.sk-dist{display:grid;gap:8px;padding:16px 18px}.sk-dg{display:grid;gap:8px}.sk-dg>h4{margin:6px 0 0;font-size:.85rem;display:flex;gap:8px;align-items:center}.sk-dg>h4:before{content:"";width:8px;height:18px;border-radius:4px;background:var(--ac)}
.sk-dr{display:grid;grid-template-columns:minmax(110px,170px) minmax(0,1fr);gap:4px 14px;align-items:center;font-size:.86rem}.sk-dr .c{grid-column:2;font-size:.76rem;color:var(--k-ink2);margin-top:-2px}
.sk-dbar{display:flex;height:14px;border-radius:7px;background:var(--k-surf2);border:1px solid var(--k-line);overflow:hidden}.sk-dbar i{display:block;height:100%}.sk-dbar .m{background:var(--ac)}.sk-dbar .p{background:color-mix(in srgb,var(--ac) 45%,transparent)}.sk-dbar .r{background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--ac) 55%,transparent) 0 3px,transparent 3px 6px)}
/* پنل جزئیات */
.sk-layer{position:fixed;inset:0;z-index:9998;display:flex;align-items:flex-end;justify-content:center;background:rgba(10,18,14,.5);animation:skf .18s ease-out}
.sk-drawer{background:var(--k-surf);color:var(--k-ink);width:min(560px,100%);max-height:90vh;display:flex;flex-direction:column;border-radius:24px 24px 0 0;box-shadow:var(--p-sh-3,0 20px 60px rgba(0,0,0,.35));animation:sku .26s var(--ease-out,ease-out)}
.sk-dh{display:flex;gap:12px;align-items:flex-start;padding:18px 20px 12px;border-bottom:1px solid var(--k-line);position:relative}.sk-dh:before{content:"";position:absolute;inset-inline:0;top:0;height:5px;background:var(--ac);border-radius:24px 24px 0 0}
.sk-dh h3{margin:0;font-size:1.2rem;line-height:1.5;flex:1}.sk-x{width:44px;height:44px;border-radius:50%;border:0;background:var(--k-surf2);display:grid;place-items:center;flex:none}
.sk-db{overflow:auto;padding:16px 20px calc(20px + env(safe-area-inset-bottom,0px));display:grid;gap:16px}
.sk-meta{display:flex;gap:8px;flex-wrap:wrap}.sk-tag{display:inline-flex;gap:6px;align-items:center;padding:2px 12px;border-radius:99px;font-size:.8rem;font-weight:700;border:1px solid var(--k-line2);background:var(--k-surf2)}.sk-tag i{width:10px;height:10px;border-radius:50%;background:var(--ac)}
.sk-state{display:flex;gap:12px;align-items:center;padding:12px 14px;border-radius:14px;background:var(--k-surf2);border:1px solid var(--k-line)}.sk-state p{margin:0;font-size:.88rem}.sk-state .sk-ico{margin:0}
.sk-warnbox{display:flex;gap:10px;padding:10px 14px;border-radius:12px;background:var(--p-honey-soft,#FBEFD8);color:var(--k-ink);font-size:.86rem}.sk-warnbox .sk-i{color:var(--ink-warn,#92660B);margin-top:3px}
.sk-win{display:flex;gap:10px;padding:10px 14px;border-radius:12px;background:var(--p-sage-soft,#E6EFE6);font-size:.88rem;font-weight:700}.sk-win .sk-i{color:var(--k-ok);margin-top:3px}
.sk-sect{display:grid;gap:8px}.sk-sect>h4{margin:0;font-size:.86rem;color:var(--k-ink2);font-weight:800}
.sk-rel{display:grid;gap:6px}.sk-rb{display:flex;gap:10px;align-items:center;min-height:46px;padding:6px 12px;border-radius:12px;border:1px solid var(--k-line);background:var(--k-surf);text-align:start;width:100%}.sk-rb:hover{background:var(--k-surf2)}.sk-rb .sk-i{color:var(--k-ink2)}.sk-rb span{flex:1;font-size:.9rem;font-weight:600}.sk-rb small{color:var(--k-ink2);font-size:.76rem}.sk-rb.is-ok .sk-i:first-child{color:var(--k-ok)}
.sk-none{font-size:.84rem;color:var(--k-ink3)}
.sk-set{display:grid;gap:8px}.sk-set .sk-seg{display:grid;grid-template-columns:repeat(3,1fr);width:100%}.sk-set .sk-seg button{justify-content:center;padding-inline:6px;font-size:.86rem;flex-direction:column;gap:2px;min-height:58px;line-height:1.4}
.sk-hist ul{margin:0;padding:0;list-style:none;display:grid;gap:6px;border-inline-start:2px solid var(--k-line2);padding-inline-start:14px}.sk-hist li{font-size:.82rem;color:var(--k-ink2);position:relative}.sk-hist li:before{content:"";position:absolute;inset-inline-start:-20px;top:.55em;width:8px;height:8px;border-radius:50%;background:var(--k-ink3)}
@media(min-width:760px){.sk-layer{align-items:stretch;justify-content:flex-start;background:rgba(10,18,14,.16)}.sk-drawer{width:440px;max-height:none;height:100%;border-radius:0 24px 24px 0;animation-name:skd}.sk-dh:before{border-radius:0 24px 0 0}}
@keyframes sku{from{transform:translateY(28px);opacity:0}}@keyframes skd{from{transform:translateX(-32px);opacity:0}}@keyframes skf{from{opacity:0}}
/* ویرایشگر */
.sk-ed{display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}.sk-edl{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 8px;scrollbar-width:thin}.sk-edl h4{display:none}
.sk-eb{flex:none;min-height:48px;padding:6px 14px;border-radius:14px;border:1px solid var(--k-line2);background:var(--k-surf);display:flex;gap:10px;align-items:center;text-align:start;position:relative;--ac:var(--k-ink2)}
.sk-eb:before{content:"";width:6px;height:28px;border-radius:4px;background:var(--ac);flex:none}.sk-eb[aria-pressed=true]{border-color:var(--k-ink);box-shadow:0 0 0 1px var(--k-ink) inset;background:var(--k-surf2)}
.sk-eb b{font-size:.9rem;font-weight:700;white-space:nowrap}.sk-eb small{display:block;font-size:.74rem;color:var(--k-ink2);white-space:nowrap}.sk-eb .ch{width:9px;height:9px;border-radius:50%;background:var(--k-warn);position:absolute;top:8px;inset-inline-end:8px}
.sk-pane{padding:18px 20px;display:grid;gap:18px;align-content:start}.sk-pane>header{display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between}
.sk-pane h3{margin:0;font-size:1.15rem}.sk-edg{display:grid;gap:8px}.sk-edg>div{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}.sk-edg>div h4{margin:0;font-size:.95rem}
.sk-pk{display:grid;gap:10px}.sk-pk>div>small{display:flex;gap:8px;align-items:center;color:var(--k-ink2);font-size:.78rem;margin-bottom:4px;font-weight:700}.sk-pk>div>small:before{content:"";width:8px;height:14px;border-radius:3px;background:var(--ac)}.sk-pk>div>div{display:flex;gap:8px;flex-wrap:wrap}
.sk-opt{min-height:42px;padding:2px 14px;border-radius:99px;border:1.5px solid var(--k-line2);background:var(--k-surf);font-size:.88rem;font-weight:600;display:inline-flex;gap:8px;align-items:center}
.sk-opt[aria-pressed=true]{background:color-mix(in srgb,var(--ac) 20%,var(--k-surf));border-color:var(--ac);color:var(--k-ink)}.sk-opt[aria-pressed=true]:before{content:"";width:12px;height:12px;background:var(--ac);border-radius:50%}
.sk-opt[aria-disabled=true]{opacity:.45;cursor:not-allowed;border-style:dashed}
.sk-msg{min-height:1.6em;font-size:.84rem;font-weight:700;color:var(--ink-warn,#92660B)}
.sk-foot{position:sticky;bottom:0;z-index:5;display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:12px 16px calc(12px + env(safe-area-inset-bottom,0px));border-radius:18px 18px 0 0;background:var(--k-surf);border:1px solid var(--k-line);box-shadow:0 -8px 24px rgba(0,0,0,.08)}.sk-foot .sk-sub{margin-inline-end:auto;font-weight:700;color:var(--k-ink)}
@media(min-width:900px){.sk-ed{grid-template-columns:260px minmax(0,1fr);align-items:start}.sk-edl{flex-direction:column;overflow:visible;padding:0;position:sticky;top:12px;max-height:calc(100vh - 140px);overflow-y:auto}.sk-edl h4{display:flex;gap:8px;align-items:center;margin:10px 4px 2px;font-size:.78rem;color:var(--k-ink2)}.sk-edl h4:first-child{margin-top:0}.sk-eb{width:100%}}
@media(max-width:520px){.sk-hero{grid-template-columns:1fr;justify-items:start}.sk-find{margin-inline-start:0;width:100%}.sk-dr{grid-template-columns:1fr}.sk-dr .c{grid-column:1}}
@media(prefers-reduced-motion:reduce){.sk *,.sk-layer,.sk-layer *{animation:none!important;transition:none!important}}
`;
  var cssDone = false;
  function injectCss() { if (cssDone) return; cssDone = true; var s = document.createElement('style'); s.setAttribute('data-sk', ''); s.textContent = CSS; document.head.appendChild(s); }
  var areaVar = function (a, G) { return G && G.areas[a] && !/^(PracticalLife|Sensorial|Math|Language|Culture)$/.test(a) ? G.areas[a].color : 'var(--a-' + a + ')'; };
  var acStyle = function (a, G) { return '--ac:' + areaVar(a, G); };
  function notify(msg, type) { try { var H = window.HanaPanel; if (H && H.toast) return H.toast(msg, type); } catch (e) { /* */ } }
  function postJson(url, body) {
    return fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json(); }).catch(function () { return { success: false, message: 'اتصال برقرار نشد. اینترنت را بررسی و دوباره تلاش کنید.' }; });
  }
  var GRAPH = null;
  function indexGraph(r) { r.byKey = {}; r.nodes.forEach(function (n) { r.byKey[n.key] = n; }); return r; }
  function ring(p) { var c = 2 * Math.PI * 38, f = c * p / 100; return '<svg class="sk-ring" viewBox="0 0 96 96" role="img" aria-label="' + fa(p) + ' درصد تسلط"><circle cx="48" cy="48" r="38" fill="none" stroke="var(--k-line,#E5EAE6)" stroke-width="9"/><circle cx="48" cy="48" r="38" fill="none" stroke="var(--k-ok,#1F6B45)" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + f + ' ' + c + '" transform="rotate(-90 48 48)"/><text class="t" x="48" y="52" text-anchor="middle">' + fa(p) + '٪</text><text class="u" x="48" y="66" text-anchor="middle">تسلط</text></svg>'; }

  /* =====================================================================
   *  نقشهٔ یک کودک / نمای کلاس
   * ===================================================================== */
  function mount(el, o) {
    o = o || {}; injectCss();
    var base = o.base || '/api/skillmap';
    var api = o.api || function (a, b) { return postJson(base + '/' + a, b); };
    var growth = o.growthApi || function (a, b) { return postJson('/api/growth/' + a, b); };
    var isClass = o.mode === 'class';
    var S = { d: null, sel: null, st: 'all', lane: 'all', view: null, tab: 'kid', cls: null, sid: o.studentId, q: '', opener: null, histP: null };
    el.innerHTML = '';
    var root = document.createElement('div'); root.className = 'sk'; root.setAttribute('dir', 'rtl'); el.appendChild(root);
    var live = document.createElement('div'); live.className = 'sk-live'; live.setAttribute('aria-live', 'polite'); root.appendChild(live);
    var top = document.createElement('div'); top.className = 'sk-top'; root.appendChild(top);
    var body = document.createElement('div'); body.style.cssText = 'display:grid;gap:16px;min-width:0;grid-template-columns:minmax(0,1fr)'; root.appendChild(body);
    var say = function (t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); };
    var node = function (k) { return GRAPH.byKey[k]; };
    var stateOf = function (k) { var n = S.d && S.d.byKey[k]; return n ? n.state : 'Locked'; };
    var narrow = function () { return root.clientWidth < 820; };
    var curView = function () { return narrow() ? 'list' : (S.view || 'map'); };
    function chain(k, dir, acc) { acc = acc || {}; node(k)[dir].forEach(function (x) { if (!acc[x]) { acc[x] = 1; chain(x, dir, acc); } }); return acc; }

    function skel() { body.innerHTML = '<div class="sk-skel"></div><div class="sk-skel" style="height:140px"></div><div class="sk-skel" style="height:260px"></div>'; }
    function error(msg, retry) { body.innerHTML = '<div class="sk-card sk-empty"><div>' + esc(msg) + '</div><button class="sk-btn pri" type="button">تلاش دوباره</button></div>'; body.querySelector('button').onclick = retry; }
    function loadGraph() {
      if (GRAPH) return Promise.resolve(GRAPH);
      return api('getSkillGraph', {}).then(function (r) {
        if (!r || !r.success || !Array.isArray(r.nodes)) throw new Error((r && r.message) || 'خطا در بارگذاری نقشه');
        GRAPH = indexGraph(r); return GRAPH;
      });
    }
    function fetchStudent() {
      return loadGraph().then(function () { return api('getStudentSkillMap', { studentId: S.sid }); }).then(function (r) {
        if (!r || !r.success || !Array.isArray(r.nodes)) throw new Error((r && r.message) || 'پاسخ ناقص بود');
        return indexGraph(r);
      });
    }
    function loadStudent() {
      skel(); S.histP = null;
      return fetchStudent().then(function (r) { S.d = r; S.sel = null; paint(); }).catch(function (e) { error(e.message, loadStudent); });
    }
    function reloadSilently() { S.histP = null; return fetchStudent().then(function (r) { S.d = r; paint(); }); }

    /* ---------- اجزا ---------- */
    function iconBox(s) { return '<span class="sk-ico" aria-hidden="true">' + ico(ST[s].i, s === 'Ready' ? 18 : 17) + '</span>'; }
    function nodeHtml(n, list) {
      var s = stateOf(n.key), nd = S.d.byKey[n.key], miss = (nd && nd.missing) || [], g = GRAPH;
      var sub = ST[s].t + (nd && nd.stalled ? ' · <u>راکد</u>' : '');
      var need = list && (s === 'Locked' || s === 'Soon') && miss.length ? '<small class="need">نیاز: ' + esc(miss.map(function (k) { return node(k).label; }).join('، ')) + '</small>' : '';
      return '<button type="button" class="sk-n st-' + s + '" data-k="' + esc(n.key) + '" data-a="' + esc(n.area) + '" style="' + acStyle(n.area, g) + '" aria-label="' + esc(n.label + ' — ' + ST[s].t + (nd && nd.stalled ? ' — راکد' : '')) + '">' + iconBox(s) + '<span class="sk-nt"><b>' + esc(n.label) + '</b><small>' + sub + (list ? ' · ' + esc(lvName(n.level)) : '') + '</small>' + need + '</span></button>';
    }
    function areaCounts(a) { var c = { total: 0, m: 0, p: 0 }; GRAPH.nodes.forEach(function (n) { if (n.area === a) { c.total++; var s = stateOf(n.key); if (s === 'Mastered') c.m++; else if (s === 'Practicing') c.p++; } }); return c; }
    var barHtml = function (c) { return '<div class="sk-bar" aria-hidden="true"><i style="width:' + (c.m / c.total * 100) + '%"></i><i class="p" style="width:' + (c.p / c.total * 100) + '%"></i></div>'; };

    function heroHtml() {
      var d = S.d, sm = d.summary, g = GRAPH;
      var h = '<section class="sk-card sk-hero" aria-label="خلاصهٔ پیشرفت">' + ring(sm.percent) + '<div><h2>' + esc((d.student && d.student.name) || 'نقشهٔ مهارت') + '</h2><p class="sk-sub">مسیر رشد بر پایهٔ پیش‌نیازها — بدون نمره و رتبه</p><div class="sk-pills"><span class="sk-pill"><b>' + fa(sm.mastered) + '</b> از ' + fa(sm.total) + ' تسلط یافته</span><span class="sk-pill"><b>' + fa(sm.practicing) + '</b> در تمرین</span><span class="sk-pill"><b>' + fa(sm.ready) + '</b> آمادهٔ ارائه</span></div></div><div class="sk-areas">';
      Object.keys(g.areas).forEach(function (a) { var c = areaCounts(a); h += '<div class="sk-ar" style="' + acStyle(a, g) + '"><div><b>' + esc(g.areas[a].label) + '</b><span>' + fa(c.m) + ' از ' + fa(c.total) + '</span></div>' + barHtml(c) + '</div>'; });
      return h + '</div></section>';
    }
    function nextHtml() {
      var d = S.d, h;
      if (!d.next || !d.next.length) return '<div class="sk-card sk-done"><span aria-hidden="true">' + ico('check', 26) + '</span><div><b>همهٔ مهارت‌های قابل‌دسترس انجام شده‌اند.</b><p class="sk-sub">وقتی مهارت تازه‌ای آماده شود، اینجا پیشنهاد می‌شود.</p></div></div>';
      h = '<section class="sk-sec" aria-labelledby="skn"><header><h3 class="sk-h" id="skn">' + (d.canEdit ? 'ارائهٔ بعدیِ پیشنهادی' : 'قدم‌های بعدیِ فرزندتان') + '</h3><span class="sk-sub">مرتب‌شده بر پایهٔ اثر روی مهارت‌های بعدی</span></header><div class="sk-next">';
      d.next.forEach(function (x) {
        var n = node(x.key), canStart = d.canEdit && stateOf(x.key) === 'Ready';
        h += '<article class="sk-card sk-nx ' + esc(x.kind) + '" style="' + acStyle(n.area, GRAPH) + '"><span class="k">' + ico(x.kind === 'stalled' ? 'alert' : ST[x.kind] ? ST[x.kind].i : 'spark', 15) + esc(KIND[x.kind] || '') + '</span><b class="n">' + esc(n.label) + '</b><span class="why">' + esc(x.reason) + '</span>' +
          (d.canEdit ? '<span class="sk-tip">' + ico('bulb', 16) + '<span>' + esc(n.tip) + '</span></span>' : (x.homeTip ? '<span class="sk-tip">' + ico('home', 16) + '<span>امشب در خانه: ' + esc(x.homeTip) + '</span></span>' : '')) +
          '<div class="sk-acts">' + (canStart ? '<button type="button" class="sk-btn pri sm" data-quick="' + esc(x.key) + '">شروع تمرین</button>' : '') + '<button type="button" class="sk-btn sm" data-go="' + esc(x.key) + '">نمایش در نقشه</button></div></article>';
      });
      return h + '</div></section>';
    }
    function toolsHtml() {
      var sm = S.d.summary, cnt = { all: sm.total, Ready: sm.ready, Practicing: sm.practicing, Mastered: sm.mastered, Locked: sm.total - sm.ready - sm.practicing - sm.mastered };
      var h = '<div class="sk-tools"><div class="sk-chips" role="group" aria-label="فیلترِ وضعیت">';
      FILTERS.forEach(function (f) { h += '<button type="button" class="sk-chip" data-f="' + f[0] + '" aria-pressed="' + (S.st === f[0]) + '">' + (f[0] === 'all' ? '' : '<span class="sk-sw ' + f[0] + '" aria-hidden="true"></span>') + esc(f[1]) + ' <em>' + fa(cnt[f[0]]) + '</em></button>'; });
      h += '</div>';
      if (!narrow()) h += '<div class="sk-seg" role="group" aria-label="نوعِ نمایش"><button type="button" data-view="map" aria-pressed="' + (curView() === 'map') + '">' + ico('map', 17) + 'نقشه</button><button type="button" data-view="list" aria-pressed="' + (curView() === 'list') + '">' + ico('list', 17) + 'فهرست</button></div>';
      return h + '</div>';
    }
    function mapHtml() {
      var g = GRAPH, cols = g.maxLevel, areas = Object.keys(g.areas), h = '<div class="sk-mapwrap"><div class="sk-map" style="--cols:' + cols + '" role="group" aria-label="نقشهٔ مهارت‌ها؛ مرحله‌ها از راست به چپ"><svg class="sk-edges" aria-hidden="true"></svg>';
      for (var L = 1; L <= cols; L++) h += '<div class="sk-lh" style="grid-column:' + (L + 1) + '">' + esc(lvName(L)) + '</div>';
      areas.forEach(function (a, i) {
        var row = i + 2, c = areaCounts(a), st = acStyle(a, g);
        h += '<div class="sk-band" style="grid-row:' + row + ';' + st + '"></div>';
        h += '<button type="button" class="sk-lane" data-lane="' + esc(a) + '" aria-pressed="' + (S.lane === a) + '" style="grid-row:' + row + ';' + st + '" title="فقط این حوزه را برجسته کن"><b>' + esc(g.areas[a].label) + '</b><small>' + fa(c.m) + ' از ' + fa(c.total) + ' تسلط</small>' + barHtml(c) + '</button>';
        for (var l = 1; l <= cols; l++) {
          h += '<div class="sk-cell" style="grid-row:' + row + ';grid-column:' + (l + 1) + '">';
          g.nodes.filter(function (n) { return n.area === a && n.level === l; }).forEach(function (n) { h += nodeHtml(n, false); });
          h += '</div>';
        }
      });
      return h + '</div></div>';
    }
    function listHtml() {
      var g = GRAPH, h = '<div class="sk-list">';
      Object.keys(g.areas).forEach(function (a) {
        var c = areaCounts(a);
        h += '<section class="sk-asec" data-sec="' + esc(a) + '" style="' + acStyle(a, g) + '"><header><div><h3>' + esc(g.areas[a].label) + '</h3><span>' + fa(c.m) + ' از ' + fa(c.total) + '</span></div>' + barHtml(c) + '</header>';
        g.nodes.filter(function (n) { return n.area === a; }).sort(function (x, y) { return x.level - y.level; }).forEach(function (n) { h += nodeHtml(n, true); });
        h += '</section>';
      });
      return h + '<div class="sk-card sk-empty" id="skNone" hidden>هیچ مهارتی با این فیلتر نیست.<button type="button" class="sk-btn sm" data-f="all">نمایش همه</button></div></div>';
    }

    /* ---------- رنگ‌آمیزی ---------- */
    var ro = null, raf = 0;
    function paint() {
      if (isClass) paintTop();
      if (isClass && S.tab === 'class') return paintClass();
      var v = curView();
      body.innerHTML = heroHtml() + nextHtml() + toolsHtml() + (v === 'map' ? mapHtml() : listHtml());
      applyFilter(); mark(); observe();
    }
    function observe() {
      if (!window.ResizeObserver) { requestAnimationFrame(drawEdges); return; }
      if (!ro) ro = new ResizeObserver(function () {
        if (!root.isConnected) { ro.disconnect(); return; }
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(function () { if (S.d && !(isClass && S.tab === 'class') && (body.querySelector('.sk-map') ? 'map' : 'list') !== curView()) paint(); else drawEdges(); });
      });
      ro.disconnect(); ro.observe(root); var m = body.querySelector('.sk-map'); if (m) ro.observe(m);
    }
    function matches(s) { return S.st === 'all' || (S.st === 'Locked' ? (s === 'Locked' || s === 'Soon') : s === S.st); }
    function applyFilter() {
      var list = !!body.querySelector('.sk-list'), any = false;
      body.querySelectorAll('.sk-n').forEach(function (b) {
        var ok = matches(stateOf(b.dataset.k)); any = any || ok;
        b.classList.toggle(list ? 'hide' : 'dim', !ok); b.classList.toggle('laneoff', !list && S.lane !== 'all' && b.dataset.a !== S.lane);
      });
      body.querySelectorAll('.sk-asec').forEach(function (s) { s.hidden = !s.querySelector('.sk-n:not(.hide)'); });
      var none = body.querySelector('#skNone'); if (none) none.hidden = any;
    }
    function mark() {
      var map = body.querySelector('.sk-map'); if (!map) return;
      map.classList.toggle('has-sel', !!S.sel);
      var rq = S.sel ? chain(S.sel, 'req') : {}, un = S.sel ? chain(S.sel, 'unlocks') : {}, sf = {};
      if (S.sel) { node(S.sel).soft.forEach(function (x) { sf[x] = 1; }); GRAPH.nodes.forEach(function (n) { if (n.soft.indexOf(S.sel) > -1) sf[n.key] = 1; }); }
      body.querySelectorAll('.sk-n').forEach(function (b) { var k = b.dataset.k; b.classList.toggle('is-sel', k === S.sel); b.classList.toggle('is-req', !!rq[k]); b.classList.toggle('is-unl', !!un[k]); b.classList.toggle('is-soft', !!sf[k]); });
      drawEdges();
    }
    /* یال‌ها: از لبهٔ پیش‌نیاز تا لبهٔ مهارتِ وابسته؛ فقط «اصلی»ها همیشه دیده می‌شوند، «کمکی»ها هنگامِ انتخاب */
    function drawEdges() {
      var map = body.querySelector('.sk-map'), svg = map && map.querySelector('.sk-edges'); if (!svg || !S.d) return;
      var mr = map.getBoundingClientRect(), pos = {}, out = '';
      svg.setAttribute('width', mr.width); svg.setAttribute('height', mr.height); svg.setAttribute('viewBox', '0 0 ' + mr.width + ' ' + mr.height);
      map.querySelectorAll('.sk-n').forEach(function (b) { var r = b.getBoundingClientRect(); pos[b.dataset.k] = { l: r.left - mr.left, r: r.right - mr.left, t: r.top - mr.top, b: r.bottom - mr.top, cx: (r.left + r.right) / 2 - mr.left, cy: (r.top + r.bottom) / 2 - mr.top }; });
      var rq = S.sel ? chain(S.sel, 'req') : {}, un = S.sel ? chain(S.sel, 'unlocks') : {};
      var inCh = function (k) { return k === S.sel || rq[k] || un[k]; };
      GRAPH.nodes.forEach(function (n) {
        ['req', 'soft'].forEach(function (kind) {
          n[kind].forEach(function (r) {
            var a = pos[r], b = pos[n.key]; if (!a || !b) return;
            var soft = kind === 'soft', touch = S.sel && (n.key === S.sel || r === S.sel);
            if (soft && !touch) return;
            var on = soft ? touch : (S.sel && inCh(n.key) && inCh(r) && ((rq[r] || r === S.sel) && (rq[n.key] || n.key === S.sel) || (un[n.key] || n.key === S.sel) && (un[r] || r === S.sel)));
            var cls = 'sk-e' + (soft ? ' soft' : '') + (!soft && stateOf(r) === 'Mastered' ? ' walked' : '') + (on ? ' on' : ''), d, x1, y1, x2, y2;
            if (Math.abs(a.cx - b.cx) < 24) { x1 = x2 = a.cx; y1 = a.cy < b.cy ? a.b : a.t; y2 = a.cy < b.cy ? b.t : b.b; d = 'M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2; }
            else {
              var dir = a.cx > b.cx ? -1 : 1; x1 = dir < 0 ? a.l : a.r; x2 = dir < 0 ? b.r : b.l; y1 = a.cy; y2 = b.cy;
              var k = Math.max(30, Math.abs(x2 - x1) * 0.5);
              d = 'M' + x1 + ' ' + y1 + 'C' + (x1 + dir * k) + ' ' + y1 + ' ' + (x2 - dir * k) + ' ' + y2 + ' ' + x2 + ' ' + y2;
            }
            out += '<path class="' + cls + '" d="' + d + '"/><circle class="sk-edot' + (cls.indexOf('walked') > -1 ? ' walked' : '') + (on ? ' on' : '') + '" cx="' + x2 + '" cy="' + y2 + '" r="3.5"/>';
          });
        });
      });
      svg.innerHTML = out;
    }

    /* ---------- بالا: تب و فهرستِ کودکان (حالت کلاس) ---------- */
    function paintTop() {
      var c = S.cls; if (!c) { top.innerHTML = ''; return; }
      var h = '<div class="sk-tabrow"><div class="sk-seg" role="group" aria-label="بخش"><button type="button" data-tab="kid" aria-pressed="' + (S.tab === 'kid') + '">' + ico('target', 17) + 'نقشهٔ کودک</button><button type="button" data-tab="class" aria-pressed="' + (S.tab === 'class') + '">' + ico('users', 17) + 'نمای کلاس</button></div>';
      if (S.tab === 'kid' && c.students.length > 10) h += '<input class="sk-find" type="search" placeholder="جستجوی نام…" aria-label="جستجوی کودک" value="' + esc(S.q) + '">';
      h += '</div>';
      if (S.tab === 'kid') {
        var q = S.q.trim(), list = c.students.filter(function (s) { return !q || s.name.indexOf(q) > -1; });
        h += '<div class="sk-roster" role="group" aria-label="انتخابِ کودک">' + (list.length ? list.map(function (s) {
          return '<button type="button" class="sk-kid" data-sid="' + esc(s.id) + '" aria-pressed="' + (String(s.id) === String(S.sid)) + '"><span class="av" aria-hidden="true">' + esc(String(s.name).trim().charAt(0)) + '</span><span><b>' + esc(s.name) + '</b><small>' + fa(s.percent) + '٪ تسلط' + (s.ready ? ' · ' + fa(s.ready) + ' آماده' : '') + (s.stalled ? ' · <span class="w">' + ico('alert', 13) + '<span style="margin-inline-start:2px">' + fa(s.stalled) + ' راکد</span></span>' : '') + '</small></span></button>';
        }).join('') : '<span class="sk-none">کودکی با این نام پیدا نشد.</span>') + '</div>';
      }
      var had = document.activeElement && document.activeElement.classList.contains('sk-find');
      top.innerHTML = h;
      if (had) { var f = top.querySelector('.sk-find'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }
      var sel = top.querySelector('.sk-kid[aria-pressed=true]'); if (sel && sel.scrollIntoView && !had) try { sel.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { /* */ }
    }
    function paintClass() {
      var c = S.cls, g = GRAPH, n = c.students.length;
      var avg = n ? Math.round(c.students.reduce(function (t, s) { return t + s.percent; }, 0) / n) : 0, stalled = c.students.reduce(function (t, s) { return t + s.stalled; }, 0), ready = c.students.reduce(function (t, s) { return t + s.ready; }, 0);
      var h = '<div class="sk-tiles"><div class="sk-card sk-tile"><b>' + fa(n) + '</b><span>کودک در کلاس</span></div><div class="sk-card sk-tile"><b>' + fa(avg) + '٪</b><span>میانگینِ تسلطِ کلاس</span></div><div class="sk-card sk-tile"><b>' + fa(ready) + '</b><span>ارائهٔ آماده در کلاس</span></div><div class="sk-card sk-tile"><b>' + fa(stalled) + '</b><span>مهارتِ راکد (≥ ۲۱ روز)</span></div></div>';
      h += '<div class="sk-two"><section class="sk-card sk-pad"><h3 class="sk-h">گلوگاه‌های کلاس</h3><p class="sk-sub">مهارت‌هایی که بیشترِ کودکان هنوز به آن‌ها نرسیده‌اند و مسیرِ بعدی را بسته‌اند.</p>' +
        (c.bottlenecks && c.bottlenecks.length ? c.bottlenecks.map(function (b) { var nd = node(b.key); return '<div class="sk-bn" style="' + acStyle(nd.area, g) + '"><b>' + esc(nd.label) + '</b><small>' + fa(b.notMastered) + ' از ' + fa(n) + ' کودک هنوز تسلط نیافته‌اند · مسیرِ ' + fa(b.blocks) + ' مهارت را باز می‌کند</small></div>'; }).join('') : '<p class="sk-none">گلوگاهِ مشخصی وجود ندارد.</p>') + '</section>' +
        '<section class="sk-card sk-pad"><h3 class="sk-h">گروه‌های ارائهٔ پیشنهادی</h3><p class="sk-sub">چند کودک هم‌زمان آمادهٔ یک مهارت‌اند؛ یک ارائهٔ گروهیِ کوتاه کافی است.</p>' +
        (c.groups && c.groups.length ? c.groups.map(function (gr) { var nd = node(gr.key); return '<div class="sk-grp" style="' + acStyle(nd.area, g) + '"><b>' + esc(nd.label) + '</b><div>' + gr.students.map(function (s) { return '<button type="button" class="sk-name" data-sid="' + esc(s.id) + '" data-tabkid="1">' + esc(s.name) + '</button>'; }).join('') + '</div></div>'; }).join('') : '<p class="sk-none">فعلاً گروهی پیشنهاد نمی‌شود.</p>') + '</section></div>';
      h += '<section class="sk-card sk-dist" aria-label="وضعیتِ هر مهارت در کلاس"><h3 class="sk-h">وضعیتِ مهارت‌ها در کلاس</h3><div class="sk-sub" style="display:flex;gap:8px 12px;flex-wrap:wrap;align-items:center"><span class="sk-dbar" style="width:70px;height:12px;--ac:var(--k-ink2)"><i class="m" style="width:100%"></i></span> تسلط یافته<span class="sk-dbar" style="width:70px;height:12px;--ac:var(--k-ink2)"><i class="p" style="width:100%"></i></span> در حال تمرین<span class="sk-dbar" style="width:70px;height:12px;--ac:var(--k-ink2)"><i class="r" style="width:100%"></i></span> آمادهٔ ارائه</div>';
      Object.keys(g.areas).forEach(function (a) {
        h += '<div class="sk-dg" style="' + acStyle(a, g) + '"><h4>' + esc(g.areas[a].label) + '</h4>';
        g.nodes.filter(function (x) { return x.area === a; }).forEach(function (x) {
          var d = c.dist[x.key] || { Mastered: 0, Practicing: 0, Ready: 0, Soon: 0, Locked: 0 }, w = function (v) { return n ? v / n * 100 : 0; };
          h += '<div class="sk-dr"><span>' + esc(x.label) + '</span><span class="sk-dbar" role="img" aria-label="' + esc(x.label + ': ' + fa(d.Mastered) + ' تسلط، ' + fa(d.Practicing) + ' در تمرین، ' + fa(d.Ready) + ' آماده') + '"><i class="m" style="width:' + w(d.Mastered) + '%"></i><i class="p" style="width:' + w(d.Practicing) + '%"></i><i class="r" style="width:' + w(d.Ready) + '%"></i></span><span class="c">' + fa(d.Mastered) + ' تسلط · ' + fa(d.Practicing) + ' تمرین · ' + fa(d.Ready) + ' آماده</span></div>';
        });
        h += '</div>';
      });
      body.innerHTML = h + '</section>';
    }

    /* ---------- پنلِ جزئیات ---------- */
    function layer() { return document.getElementById('sk-layer'); }
    function relRows(arr, kind) {
      if (!arr.length) return '<span class="sk-none">' + (kind === 'req' ? 'پیش‌نیازی ندارد؛ نقطهٔ شروع است.' : 'مهارتِ بعدی‌ای به آن وابسته نیست.') + '</span>';
      return '<div class="sk-rel">' + arr.map(function (x) { var s = stateOf(x); return '<button type="button" class="sk-rb' + (s === 'Mastered' ? ' is-ok' : '') + '" data-open="' + esc(x) + '">' + ico(ST[s].i, 18) + '<span>' + esc(node(x).label) + '</span><small>' + ST[s].t + '</small>' + ico('arrow', 16) + '</button>'; }).join('') + '</div>';
    }
    function drawerHtml(k, ctx) {
      ctx = ctx || {};
      var n = node(k), nd = S.d.byKey[k], s = nd.state, d = S.d, g = GRAPH, miss = nd.missing || [];
      var h = '<div class="sk-dh"><h3 id="sktt">' + esc(n.label) + '</h3><button type="button" class="sk-x" data-close="1" aria-label="بستن">' + ico('x', 20) + '</button></div><div class="sk-db">' +
        '<div class="sk-meta"><span class="sk-tag"><i></i>' + esc(g.areas[n.area].label) + '</span><span class="sk-tag">' + esc(lvName(n.level)) + '</span></div>' +
        '<div class="sk-state">' + iconBox(s) + '<div><b>' + ST[s].t + '</b><p>' + (s === 'Locked' || s === 'Soon' ? (s === 'Soon' ? ST[s].d + ' ' : '') + 'هنوز باید تسلط یابد: ' + esc(miss.map(function (x) { return node(x).label; }).join('، ')) + '.' : ST[s].d) + '</p></div></div>';
      if (ctx.newly && ctx.newly.length) h += '<div class="sk-win" role="status">' + ico('spark', 18) + '<span>با این تغییر آماده شد: ' + esc(ctx.newly.map(function (x) { return node(x).label; }).join('، ')) + '</span></div>';
      if (nd.stalled) h += '<div class="sk-warnbox">' + ico('alert', 18) + '<span>' + fa(nd.practicingDays) + ' روز است در حال تمرین است و وضعیتش تغییر نکرده. شاید وقتِ ارائهٔ دوباره یا سادهتر کردنِ فعالیت باشد.</span></div>';
      if (d.canEdit) {
        h += '<div class="sk-set"><h4 class="sk-sect" style="margin:0;font-size:.86rem;color:var(--k-ink2);font-weight:800">ثبتِ وضعیت</h4><div class="sk-seg" role="radiogroup" aria-label="وضعیتِ ' + esc(n.label) + '">' +
          ['NotStarted', 'Practicing', 'Mastered'].map(function (v) { return '<button type="button" role="radio" aria-checked="' + (nd.status === v) + '" data-set="' + v + '"' + (ctx.busy ? ' disabled' : '') + '>' + ico(v === 'Mastered' ? 'check' : v === 'Practicing' ? 'half' : 'empty', 18) + STN[v] + '</button>'; }).join('') + '</div>' +
          (s === 'Locked' ? '<p class="sk-sub">پیش‌نیازها هنوز کامل نشده‌اند؛ می‌توانید ثبت کنید، ولی معمولاً بهتر است اول پیش‌نیازها تمام شوند.</p>' : '') + '</div>' +
          '<div class="sk-tip">' + ico('bulb', 16) + '<span><b>نکتهٔ ارائه:</b> ' + esc(n.tip) + '</span></div>';
      }
      h += '<div class="sk-sect"><h4>پیش‌نیازها</h4>' + relRows(n.req, 'req') + '</div>';
      if (n.soft.length) h += '<div class="sk-sect"><h4>کمک‌کننده (ارائه را تقویت می‌کند)</h4>' + relRows(n.soft, 'soft') + '</div>';
      h += '<div class="sk-sect"><h4>با تسلط بر این مهارت باز می‌شود</h4>' + relRows(n.unlocks, 'unl') + '</div><div class="sk-sect sk-hist" id="skh"></div></div>';
      return h;
    }
    function loadHist(k) {
      if (!S.histP) S.histP = api('getSkillHistory', { studentId: S.sid }).then(function (r) { return r && r.success ? r : null; });
      S.histP.then(function (r) {
        var host = document.querySelector('#sk-layer #skh'); if (!host || !r || S.openKey !== k) return;
        var ev = (r.events || []).filter(function (e) { return e.key === k; }).slice(0, 5), dm = r.daysToMaster && r.daysToMaster[k];
        if (!ev.length) return;
        host.innerHTML = '<h4>تاریخچه</h4>' + (dm != null ? '<p class="sk-sub">' + fa(dm) + ' روز از شروعِ تمرین تا تسلط</p>' : '') + '<ul>' + ev.map(function (e) { return '<li>' + esc(e.dateJ) + ' — ' + esc(STN[e.to] || e.to) + (e.by ? ' · ' + esc(e.by) : '') + '</li>'; }).join('') + '</ul>';
      });
    }
    function openDrawer(k, opener, keepOpener) {
      closeDrawer(true);
      S.openKey = k; S.sel = k; if (!keepOpener) S.opener = opener || S.opener; mark();
      var n = node(k), w = document.createElement('div'); w.id = 'sk-layer'; w.className = 'sk-layer'; w.setAttribute('dir', 'rtl');
      w.innerHTML = '<div class="sk-drawer" role="dialog" aria-modal="true" aria-labelledby="sktt" style="' + acStyle(n.area, GRAPH) + '">' + drawerHtml(k) + '</div>';
      document.body.appendChild(w);
      var down = null;
      w.addEventListener('mousedown', function (e) { down = e.target; });
      w.addEventListener('click', function (e) {
        if (e.target === w && down === w) return closeDrawer();
        var t = e.target.closest('[data-close],[data-open],[data-set]'); if (!t) return;
        if (t.dataset.close) return closeDrawer();
        if (t.dataset.open) return openDrawer(t.dataset.open, null, true);
        setStatus(k, t.dataset.set);
      });
      var x = w.querySelector('.sk-x'); if (x) x.focus(); loadHist(k);
    }
    function closeDrawer(keep) {
      var w = layer(); if (w) w.remove();
      if (keep) return;
      S.sel = null; S.openKey = null; mark();
      var op = S.opener; S.opener = null; if (op && document.contains(op)) op.focus();
    }
    function readySet() { var r = {}; S.d.nodes.forEach(function (n) { if (n.state === 'Ready') r[n.key] = 1; }); return r; }
    function setStatus(k, status, quick) {
      var before = readySet(), dr = layer();
      if (dr && !quick) { dr.querySelector('.sk-drawer').innerHTML = drawerHtml(k, { busy: true }); }
      return growth('updateSkillStatus', { studentId: S.sid, skillKey: k, status: status }).then(function (r) {
        if (!r || !r.success) { var m = (r && r.message) || 'ثبت نشد؛ دوباره تلاش کنید.'; notify(m, 'error'); say(m); if (layer() && !quick) { layer().querySelector('.sk-drawer').innerHTML = drawerHtml(k); loadHist(k); } return; }
        return reloadSilently().then(function () {
          var after = readySet(), newly = Object.keys(after).filter(function (x) { return !before[x]; });
          say('وضعیت ثبت شد' + (newly.length ? '؛ ' + fa(newly.length) + ' مهارتِ تازه آماده شد' : ''));
          notify(newly.length ? 'ثبت شد · ' + fa(newly.length) + ' مهارتِ تازه آمادهٔ ارائه شد' : 'وضعیت ثبت شد', 'success');
          var dd = layer();
          if (dd && !quick) { dd.querySelector('.sk-drawer').innerHTML = drawerHtml(k, { newly: newly }); loadHist(k); var cur = dd.querySelector('[aria-checked=true]'); if (cur) cur.focus(); }
        }).catch(function () { /* خطای بارگذاریِ دوباره: نقشه همان قبلی می‌ماند */ });
      });
    }
    var onKey = function (e) {
      if (!root.isConnected) { document.removeEventListener('keydown', onKey); closeDrawer(true); return; }
      var w = layer(); if (!w) return;
      if (e.key === 'Escape') { e.stopPropagation(); return closeDrawer(); }
      if (e.key === 'Tab') { var f = Array.prototype.filter.call(w.querySelectorAll('button:not([disabled])'), function (x) { return x.offsetParent !== null; }); if (!f.length) return; var a = f[0], z = f[f.length - 1]; if (!w.contains(document.activeElement)) { a.focus(); e.preventDefault(); } else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    };
    document.addEventListener('keydown', onKey, true);

    /* ---------- رویدادها ---------- */
    root.addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-quick]'))) { t.disabled = true; setStatus(t.dataset.quick, 'Practicing', true); return; }
      if ((t = e.target.closest('[data-tab]'))) { S.tab = t.dataset.tab; closeDrawer(true); paint(); return; }
      if ((t = e.target.closest('[data-view]'))) { S.view = t.dataset.view; S.sel = null; paint(); return; }
      if ((t = e.target.closest('[data-f]'))) { S.st = t.dataset.f; body.querySelectorAll('[data-f]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.f === S.st)); }); applyFilter(); return; }
      if ((t = e.target.closest('[data-lane]'))) { S.lane = S.lane === t.dataset.lane ? 'all' : t.dataset.lane; body.querySelectorAll('[data-lane]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lane === S.lane)); }); applyFilter(); return; }
      if ((t = e.target.closest('[data-go]'))) {
        S.st = 'all'; S.lane = 'all'; S.view = narrow() ? S.view : 'map'; paint();
        var b = body.querySelector('.sk-n[data-k="' + t.dataset.go + '"]'); S.sel = t.dataset.go; mark();
        if (b) { try { b.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'center', inline: 'center' }); } catch (x) { /* */ } b.focus({ preventScroll: true }); }
        say('در نقشه نشان داده شد'); return;
      }
      if ((t = e.target.closest('.sk-n'))) { openDrawer(t.dataset.k, t); return; }
      if ((t = e.target.closest('[data-sid]'))) {
        S.sid = t.dataset.sid; if (t.dataset.tabkid) S.tab = 'kid'; S.sel = null; paintTop(); loadStudent(); return;
      }
    });
    root.addEventListener('input', function (e) { if (e.target.classList.contains('sk-find')) { S.q = e.target.value; paintTop(); } });

    function startClass() {
      skel();
      loadGraph().then(function () { return api('getClassSkillMap', { classId: o.classId }); }).then(function (r) {
        if (!r || !r.success) throw new Error((r && r.message) || 'خطا در بارگذاری کلاس');
        if (!r.students.length) { top.innerHTML = ''; body.innerHTML = '<div class="sk-card sk-empty"><span aria-hidden="true">' + ico('seed', 36) + '</span><b>هنوز کودکی در این کلاس ثبت نشده است.</b><span>با افزودنِ کودک به کلاس، نقشهٔ مهارت اینجا ساخته می‌شود.</span></div>'; return; }
        S.cls = r; S.sid = r.students[0].id; paintTop(); loadStudent();
      }).catch(function (e) { error(e.message, startClass); });
    }
    if (isClass) startClass(); else loadStudent();
    return { reload: isClass ? startClass : loadStudent, destroy: function () { closeDrawer(true); if (ro) ro.disconnect(); document.removeEventListener('keydown', onKey, true); el.innerHTML = ''; } };
  }

  /* =====================================================================
   *  ویرایشِ پیش‌نیازها — فقط مدیر/مؤسس (سرور هم کنترل می‌کند)
   * ===================================================================== */
  function mountEditor(el, o) {
    o = o || {}; injectCss();
    var api = o.api || function (a, b) { return postJson((o.base || '/api/skillmap') + '/' + a, b); }, MAXREQ = 4;
    el.innerHTML = '';
    var root = document.createElement('div'); root.className = 'sk'; root.setAttribute('dir', 'rtl'); el.appendChild(root);
    var live = document.createElement('div'); live.className = 'sk-live'; live.setAttribute('aria-live', 'polite'); el.appendChild(live);
    var E = {}, O = {}, G = null, sel = null;
    var say = function (t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); };
    var clone = function (x) { var c = {}; Object.keys(x).forEach(function (k) { c[k] = { req: x[k].req.slice(), soft: x[k].soft.slice() }; }); return c; };
    var ids = function (X) { var s = {}; Object.keys(X).forEach(function (k) { X[k].req.forEach(function (r) { s[k + '>' + r + ':req'] = 1; }); X[k].soft.forEach(function (r) { s[k + '>' + r + ':soft'] = 1; }); }); return s; };
    function changes() { var a = ids(E), b = ids(O), n = 0; Object.keys(a).forEach(function (x) { if (!b[x]) n++; }); Object.keys(b).forEach(function (x) { if (!a[x]) n++; }); return n; }
    var changedKey = function (k) { var a = JSON.stringify([E[k].req.slice().sort(), E[k].soft.slice().sort()]), b = JSON.stringify([O[k].req.slice().sort(), O[k].soft.slice().sort()]); return a !== b; };
    function desc(k) { var s = {}, ch = true; s[k] = 1; while (ch) { ch = false; Object.keys(E).forEach(function (x) { if (!s[x] && E[x].req.some(function (r) { return s[r]; })) { s[x] = 1; ch = true; } }); } return s; }
    function levelOf(k, seen) { seen = seen || {}; if (seen[k]) return 1; seen[k] = 1; var m = 0; E[k].req.forEach(function (r) { m = Math.max(m, levelOf(r, Object.assign({}, seen))); }); return m + 1; }
    var lab = function (k) { return G.byKey[k].label; };

    function pickHtml(k, kind) {
      var dd = desc(k), cur = E[k][kind], h = '';
      Object.keys(G.areas).forEach(function (a) {
        var items = G.nodes.filter(function (n) { return n.area === a && n.key !== k; }); if (!items.length) return;
        h += '<div style="' + acStyle(a, G) + '"><small>' + esc(G.areas[a].label) + '</small><div>' + items.map(function (n) {
          var on = cur.indexOf(n.key) > -1, cyc = !on && kind === 'req' && dd[n.key], full = !on && kind === 'req' && !cyc && E[k].req.length >= MAXREQ;
          return '<button type="button" class="sk-opt" data-e="' + kind + ':' + k + ':' + esc(n.key) + '" aria-pressed="' + on + '"' + (cyc || full ? ' aria-disabled="true" title="' + (cyc ? 'این مهارت خودش به «' + esc(lab(k)) + '» وابسته است' : 'سقفِ ' + fa(MAXREQ) + ' پیش‌نیازِ اصلی پر شده') + '"' : '') + '>' + esc(n.label) + '</button>';
        }).join('') + '</div></div>';
      });
      return h;
    }
    function paneHtml(k) {
      var n = G.byKey[k], lv = levelOf(k);
      var unl = G.nodes.filter(function (x) { return E[x.key].req.indexOf(k) > -1; });
      return '<header><div><h3>' + esc(n.label) + '</h3><p class="sk-sub">' + esc(G.areas[n.area].label) + ' · در نقشه: ' + esc(lvName(lv)) + '</p></div></header>' +
        '<div class="sk-edg" style="' + acStyle(n.area, G) + '"><div><h4>پیش‌نیازِ اصلی</h4><span class="sk-sub">باید تسلط یافته باشد · ' + fa(E[k].req.length) + ' از ' + fa(MAXREQ) + '</span></div><div class="sk-pk" id="skpr">' + pickHtml(k, 'req') + '</div></div>' +
        '<div class="sk-edg"><div><h4>کمکی</h4><span class="sk-sub">فقط اولویتِ ارائهٔ بعدی را بالا می‌برد</span></div><div class="sk-pk" id="skps">' + pickHtml(k, 'soft') + '</div></div>' +
        '<div class="sk-msg" id="skm" role="status"></div>' +
        '<div class="sk-sect"><h4>این مهارت پیش‌نیازِ اصلیِ چه مهارت‌هایی است؟</h4>' + (unl.length ? '<div class="sk-meta">' + unl.map(function (x) { return '<span class="sk-name">' + esc(x.label) + '</span>'; }).join('') + '</div>' : '<span class="sk-none">هیچ‌کدام</span>') + '</div>';
    }
    function listHtml() {
      var h = '';
      Object.keys(G.areas).forEach(function (a) {
        h += '<h4 style="' + acStyle(a, G) + '">' + esc(G.areas[a].label) + '</h4>';
        G.nodes.filter(function (n) { return n.area === a; }).forEach(function (n) { h += '<button type="button" class="sk-eb" style="' + acStyle(a, G) + '" data-pick="' + esc(n.key) + '" aria-pressed="' + (sel === n.key) + '"><span><b>' + esc(n.label) + '</b><small>' + fa(E[n.key].req.length) + ' اصلی · ' + fa(E[n.key].soft.length) + ' کمکی</small></span>' + (changedKey(n.key) ? '<i class="ch" title="تغییر کرده"></i>' : '') + '</button>'; });
      });
      return h;
    }
    function footHtml() {
      var c = changes();
      return '<span class="sk-sub" id="skfc">' + (c ? fa(c) + ' تغییرِ ذخیره‌نشده' : 'تغییری انجام نشده') + '</span>' + (c ? '<button type="button" class="sk-btn" data-discard>' + ico('undo', 17) + 'لغو تغییرات</button>' : '') + (G.custom ? '<button type="button" class="sk-btn" data-reset>بازگشت به پیش‌فرض</button>' : '') + '<button type="button" class="sk-btn pri" data-save' + (c ? '' : ' disabled') + '>ذخیرهٔ تغییرات</button>';
    }
    function draw(focus) {
      var intro = '<div class="sk-card sk-pad"><h2 class="sk-h">ویرایشِ پیش‌نیازها</h2><p class="sk-sub">برای هر مهارت مشخص کنید کودک پیش از آن باید بر کدام مهارت‌ها تسلط یافته باشد. «اصلی» مسیر را قفل می‌کند و «کمکی» فقط ارائهٔ بعدی را تقویت می‌کند. تغییرات روی نقشهٔ همهٔ کودکان اثر می‌گذارد. ' + (G.custom ? '<b>سفارشی‌شده' + (G.updatedBy ? ' توسط ' + esc(G.updatedBy) : '') + '.</b>' : 'اکنون روی پیش‌فرض است.') + '</p></div>';
      root.innerHTML = intro + '<div class="sk-ed"><nav class="sk-edl" aria-label="فهرستِ مهارت‌ها">' + listHtml() + '</nav><section class="sk-card sk-pane" id="skpane" aria-live="off">' + paneHtml(sel) + '</section></div><div class="sk-foot" id="skfoot">' + footHtml() + '</div>';
      if (focus) { var f = root.querySelector(focus); if (f) f.focus(); }
    }
    function refresh(focus) {
      var pane = root.querySelector('#skpane'), msg = root.querySelector('#skm') ? root.querySelector('#skm').textContent : '';
      pane.innerHTML = paneHtml(sel); root.querySelector('.sk-edl').innerHTML = listHtml(); root.querySelector('#skfoot').innerHTML = footHtml();
      if (focus) { var f = root.querySelector(focus); if (f) f.focus(); }
      var m = root.querySelector('#skm'); if (m && msg) m.textContent = msg;
    }
    function load() {
      root.innerHTML = '<div class="sk-skel"></div><div class="sk-skel" style="height:240px"></div>';
      api('getSkillGraph', {}).then(function (r) {
        if (!r || !r.success || !Array.isArray(r.nodes)) throw new Error((r && r.message) || 'خطا در بارگذاری');
        G = indexGraph(r); E = {}; r.nodes.forEach(function (n) { E[n.key] = { req: n.req.slice(), soft: n.soft.slice() }; }); O = clone(E); if (!sel || !E[sel]) sel = r.nodes[0].key; draw();
      }).catch(function (e) { root.innerHTML = '<div class="sk-card sk-empty"><div>' + esc(e.message) + '</div><button class="sk-btn pri" type="button">تلاش دوباره</button></div>'; root.querySelector('button').onclick = load; });
    }
    function done(btn, r, okMsg) {
      if (!r || !r.success) { if (btn) btn.disabled = false; var m = (r && r.message) || 'انجام نشد؛ دوباره تلاش کنید.'; say(m); notify(m, 'error'); var mm = root.querySelector('#skm'); if (mm) mm.textContent = m; return; }
      window.SkillMap.invalidate(); say(okMsg); notify(okMsg, 'success'); load(); if (o.onSaved) o.onSaved(r);
    }
    root.addEventListener('click', function (e) {
      var t = e.target.closest('[data-pick]');
      if (t) { sel = t.dataset.pick; refresh('[data-pick="' + sel + '"]'); var p = root.querySelector('#skpane'); if (p && p.scrollIntoView && window.innerWidth < 900) try { p.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (x) { /* */ } return; }
      var c = e.target.closest('[data-e]');
      if (c) {
        var m = root.querySelector('#skm');
        if (c.getAttribute('aria-disabled') === 'true') { var tx = c.getAttribute('title') + '؛ انتخابش ممکن نیست.'; say(tx); if (m) m.textContent = tx; return; }
        var p2 = c.dataset.e.split(':'), kind = p2[0], k = p2[1], x = p2[2], d = E[k], i = d[kind].indexOf(x);
        if (i > -1) d[kind].splice(i, 1); else { d[kind].push(x); var oth = kind === 'req' ? 'soft' : 'req', j = d[oth].indexOf(x); if (j > -1) d[oth].splice(j, 1); }
        refresh('[data-e="' + c.dataset.e + '"]'); say(lab(x) + (i > -1 ? ' برداشته شد' : ' افزوده شد')); return;
      }
      var sv = e.target.closest('[data-save]'), rs = e.target.closest('[data-reset]'), dc = e.target.closest('[data-discard]');
      if (dc) { E = clone(O); refresh(); say('تغییرات لغو شد'); return; }
      if (sv) {
        sv.disabled = true; var edges = [];
        Object.keys(E).forEach(function (k) { E[k].req.forEach(function (r) { edges.push({ key: k, req: r, kind: 'req' }); }); E[k].soft.forEach(function (r) { edges.push({ key: k, req: r, kind: 'soft' }); }); });
        api('savePrereqs', { edges: edges }).then(function (r) { done(sv, r, 'پیش‌نیازها ذخیره شد'); });
      } else if (rs && confirm('همهٔ پیش‌نیازها به حالتِ پیش‌فرض برگردند؟ ویرایش‌های سفارشی از بین می‌روند.')) { rs.disabled = true; api('resetPrereqs', {}).then(function (r) { done(rs, r, 'به پیش‌فرض برگشت'); }); }
    });
    load();
    return { reload: load };
  }
  window.SkillMap = { mount: mount, mountEditor: mountEditor, invalidate: function () { GRAPH = null; } };

  /* ---------------- اتصال به پنلِ هانا: ROUTES.skillmap (Teacher / Manager / Founder / Parent) ---------------- */
  (function () {
    var H = window.HanaPanel; if (!H || !H.ROUTES) return;
    var STATE = H.STATE, esc2 = H.escapeHtml, kid = '', cls = '', tab = 'map';
    var wrap = function (mod) { return function (a, b) { return H.api(mod, a, b).catch(function (e) { return { success: false, message: (e && e.message) || 'خطا در ارتباط با سرور' }; }); }; };
    var opts = function (extra) { return Object.assign({ api: wrap('skillmap'), growthApi: wrap('growth') }, extra); };
    var inner = function (view) { view.innerHTML = '<div id="smHost"></div>'; return view.querySelector('#smHost'); };

    H.ROUTES.skillmap = function (view) {
      var role = STATE.session && STATE.session.role;
      var actAll = !!(STATE.actAsTeacher && STATE.myClass && STATE.myClass.classId === 'ALL'); // مؤسس/مدیر در نقشِ معلم + «همه‌ی کلاس‌ها» ← انتخابگرِ کلاس
      if (role === 'Teacher' && !actAll) { SkillMap.mount(inner(view), opts({ mode: 'class' })); return; }
      if (role === 'Parent') {
        view.innerHTML = '<div class="loading-block"><div class="spinner"></div> در حال بارگذاری…</div>';
        H.api('parent', 'getParentChildrenList', {}).then(function (res) {
          var kids = (res && res.success && res.children) || [];
          if (!kids.length) { view.innerHTML = H.emptyState('sprout', 'فرزندی متصل نیست', (res && res.message) || ''); return; }
          if (!kid || !kids.some(function (c) { return c.id === kid; })) kid = kids[0].id;
          view.innerHTML = (kids.length > 1 ? '<div class="sk" dir="rtl" style="margin-bottom:14px"><div class="sk-roster" role="group" aria-label="انتخابِ فرزند">' + kids.map(function (c) { return '<button type="button" class="sk-kid" data-kid="' + esc2(c.id) + '" aria-pressed="' + (c.id === kid) + '"><span class="av" aria-hidden="true">' + esc2(String(c.fullName).trim().charAt(0)) + '</span><b>' + esc2(c.fullName) + '</b></button>'; }).join('') + '</div></div>' : '') + '<div id="smHost"></div>';
          view.querySelectorAll('[data-kid]').forEach(function (b) { b.addEventListener('click', function () { kid = b.getAttribute('data-kid'); H.ROUTES.skillmap(view); }); });
          SkillMap.mount(view.querySelector('#smHost'), opts({ mode: 'student', studentId: kid }));
        }).catch(function (err) { view.innerHTML = H.emptyState('sprout', 'خطا در ارتباط با سرور', err.message || ''); });
        return;
      }
      if (role !== 'Manager' && role !== 'Founder' && !actAll) { view.innerHTML = H.emptyState('sprout', 'در دسترس نیست', 'این بخش برای نقشِ شما فعال نیست.'); return; }
      var classes = STATE.classes || []; if (!cls || !classes.some(function (c) { return String(c.id) === String(cls); })) cls = classes[0] ? classes[0].id : '';
      view.innerHTML = '<div class="sk" dir="rtl" style="margin-bottom:14px"><div class="sk-tabrow"><div class="sk-seg" role="group" aria-label="بخش"><button type="button" data-sm="map" aria-pressed="' + (tab === 'map') + '">نقشهٔ کلاس</button><button type="button" data-sm="edit" aria-pressed="' + (tab === 'edit') + '">' + '<svg class="sk-i" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC.pencil + '</svg>ویرایش پیش‌نیازها</button></div>' +
        (tab === 'map' ? '<label class="sk-sub" style="display:inline-flex;gap:8px;align-items:center;margin-inline-start:auto">کلاس <select id="smCls" class="sk-find" style="margin:0;width:auto;min-width:160px">' + H.classOptionsHtml(cls) + '</select></label>' : '') + '</div></div><div id="smHost"></div>';
      var host = view.querySelector('#smHost');
      if (tab === 'edit') SkillMap.mountEditor(host, opts({})); else if (cls) SkillMap.mount(host, opts({ mode: 'class', classId: cls })); else host.innerHTML = H.emptyState('sprout', 'کلاسی ثبت نشده', '');
      view.querySelectorAll('[data-sm]').forEach(function (b) { b.addEventListener('click', function () { tab = b.getAttribute('data-sm'); H.ROUTES.skillmap(view); }); });
      var sel = view.querySelector('#smCls'); if (sel) sel.addEventListener('change', function () { cls = sel.value; H.ROUTES.skillmap(view); });
    };
  })();
})();
