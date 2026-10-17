/**
 * مولدِ لایه‌ی تیره (public/css/hana-dark.css)
 *
 * پنل از قبل چندین فایلِ CSS با صدها رنگِ ثابتِ hex (مثلِ #fff و #E5EAE6) دارد که با
 * دست‌کاریِ متغیرها تغییر نمی‌کنند. به‌جای ویرایشِ دستیِ هزاران خط، این اسکریپت همه‌ی
 * قاعده‌های آن فایل‌ها را می‌خواند و برای هر قاعده‌ای که رنگِ روشنِ ثابت دارد، یک قاعده‌ی
 * معادلِ «html[data-theme="dark"] …» با رنگِ تیره‌ی متناظر می‌سازد (رنگمایه و برند حفظ
 * می‌شود؛ فقط روشنایی بازچینی می‌شود).
 *
 * اجرا:  npm run build:dark   (نیازمندِ devDependency «postcss»)
 * خروجی: public/css/hana-dark.css — قابلِ بازتولید؛ دستی ویرایش نشود.
 */
const fs = require('fs');
const path = require('path');
const postcss = require('postcss');

const CSS_DIR = path.join(__dirname, '..', 'public', 'css');
// فقط فایل‌هایی که پنل بارگذاری می‌کند (db-admin از قبل تیره است؛ فایل‌های لندینگ/چاپ شامل نیستند)
const SOURCES = [
  'main.css', 'panel.css', 'hana-panel-x.css', 'hana-nav.css', 'hana-sections.css',
  'hana-jdate.css', 'hana-people.css', 'hana-finance.css', 'hana-messages.css', 'hana-panel-legacy-x.css',
  'hana-dashboard.css', 'hana-ui.css'
];
const OUT = path.join(CSS_DIR, 'hana-dark.css');

/* ---------- ابزارهای رنگ ---------- */
function parseHex(h) {
  let s = h.replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  if (s.length === 8) s = s.slice(0, 6);
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0; const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}
function hslToRgb(h, s, l) {
  const f = (p, q, t) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map((x) => Math.round(x * 255));
}
const toHex = (rgb) => '#' + rgb.map((x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0')).join('');

/**
 * نگاشتِ روشنایی بر اساسِ نقشِ ویژگی:
 *  bg     : سطح‌ها — روشن → تیره (رنگمایه حفظ، اشباع کم)
 *  text   : متن — تیره → روشن؛ رنگ‌های برند (اشباعِ بالا) برایِ خوانایی روشن‌تر می‌شوند
 *  border : خطوط — روشن → خاکستریِ تیره
 */
function mapColor(rgb, role) {
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  if (role === 'bg') {
    if (l < 0.32) return rgb;                      // پس‌زمینه‌ی از قبل تیره (سایدبار، هیرو، دکمه‌ی پر) دست‌نخورده
    if (s > 0.45 && l < 0.7) return rgb;           // رنگِ پرِ برند (دکمه/نشان) — همان بماند
    // سطح‌ها: l: 1 → .14 ، .93 → .18 ، .85 → .22 ، .7 → .28
    const nl = Math.max(0.12, 0.14 + (1 - l) * 0.55);
    const ns = Math.min(s, 0.32) * (l > 0.85 ? 0.9 : 1);
    return hslToRgb(h, ns, Math.min(nl, 0.34));
  }
  if (role === 'border') {
    if (l < 0.4) return rgb;
    const nl = Math.max(0.2, 0.36 - (l - 0.6) * 0.5);
    return hslToRgb(h, Math.min(s, 0.2), Math.min(nl, 0.32));
  }
  // text
  if (l > 0.82) return rgb;                        // متنِ سفید روی سطحِ رنگی — بماند
  if (s > 0.28) {                                  // رنگِ برند به‌عنوانِ متن → روشن‌تر برای کنتراست روی سطحِ تیره
    return hslToRgb(h, Math.min(s, 0.62), Math.max(l, 0.66));
  }
  // خنثی: ink → روشن
  const nl = Math.min(0.94, 1.02 - l * 0.95);
  return hslToRgb(h, Math.min(s, 0.12), Math.max(nl, 0.58));
}

const HEX_RE = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
const RGBA_RE = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/g;

// توکن‌های برند که هم «متن/آیکون» و هم «پرِ دکمه» استفاده می‌شوند. در تیره، نسخه‌ی متن روشن‌تر است؛
// برای پس‌زمینه‌ها به نسخه‌ی «-fill» (همان رنگِ اصلی/سیر) ارجاع می‌دهیم تا متنِ سفیدِ روی دکمه خوانا بماند.
const FILL_TOKEN_RE = /var\(--((?:p|hs)-(?:sage|honey|coral|lilac|sky)(?:-2)?|primary-dark|primary|green|gold-dark|gold|coral|pink|lavender)\)/g;

function mapValue(val, role) {
  let changed = false;
  let out = val;
  if (role === 'bg') {
    out = out.replace(FILL_TOKEN_RE, (m, name) => { changed = true; return `var(--${name}-fill)`; });
  }
  out = out.replace(HEX_RE, (m) => {
    const nm = toHex(mapColor(parseHex(m), role));
    if (nm.toLowerCase() !== m.toLowerCase()) changed = true;
    return nm;
  });
  out = out.replace(RGBA_RE, (m, r, g, b, a) => {
    const rgb = [Number(r), Number(g), Number(b)];
    const [, s, l] = rgbToHsl(...rgb);
    // فقط سطح‌های روشنِ نیمه‌شفاف (مثلِ rgba(255,255,255,.72)) را تیره کن؛ سایه‌ها/لایه‌های تیره دست‌نخورده
    const alpha = a === undefined ? 1 : Number(a);
    if (alpha < 0.5) return m; // لایه‌های شفافِ سفید/تیره برای سطحِ تیره طراحی شده‌اند؛ دست‌نخورده
    if (role === 'bg' && l > 0.6) {
      const n = mapColor(rgb, 'bg'); changed = true;
      return a !== undefined ? `rgba(${n[0]}, ${n[1]}, ${n[2]}, ${a})` : `rgb(${n.join(', ')})`;
    }
    if (role === 'border' && l > 0.6 && s < 0.5) {
      const n = mapColor(rgb, 'border'); changed = true;
      return a !== undefined ? `rgba(${n[0]}, ${n[1]}, ${n[2]}, ${a})` : `rgb(${n.join(', ')})`;
    }
    return m;
  });
  return changed ? out : null;
}

const ROLE_BY_PROP = (prop) => {
  if (/^(background|background-color|background-image)$/.test(prop)) return 'bg';
  if (/^(color|fill|stroke|caret-color|text-decoration-color)$/.test(prop)) return 'text';
  if (/^(border|border-(top|bottom|left|right|inline|block)(-(start|end))?(-color)?|border-color|outline|outline-color|column-rule)$/.test(prop)) return 'border';
  return null;
};

/* ---------- اجرا ---------- */
const chunks = [];
let ruleCount = 0;
const seen = new Set();

// صفحه‌ی لندینگ/ورود و برگه‌های چاپ/PDF عمداً روشن می‌مانند (سند است، نه رابط)
const EXCLUDE_SELECTOR = /#landingView|#loginView|\.l-[a-z]|\.print-|\.pp-sheet|\.doc-sheet|\.paper\b/;
function selectorsFor(rule) {
  return rule.selectors
    .filter((s) => !EXCLUDE_SELECTOR.test(s))
    .map((s) => {
      const t = s.trim();
      if (/^:root$/.test(t)) return null; // متغیرها را لایه‌ی توکنِ دستی مدیریت می‌کند
      if (/^html\b/.test(t)) return t.replace(/^html/, 'html[data-theme="dark"]');
      if (/^body\b/.test(t)) return 'html[data-theme="dark"] ' + t;
      return 'html[data-theme="dark"] ' + t;
    }).filter(Boolean);
}

function processContainer(container, atRuleParams) {
  const emitted = [];
  container.each((node) => {
    if (node.type === 'rule') {
      if (node.parent && node.parent.type === 'atrule' && /keyframes/i.test(node.parent.name)) return;
      const decls = [];
      node.each((d) => {
        if (d.type !== 'decl' || d.prop.startsWith('--')) return;
        const role = ROLE_BY_PROP(d.prop);
        if (!role) return;
        const mv = mapValue(d.value, role);
        if (mv) decls.push(`  ${d.prop}: ${mv}${d.important ? ' !important' : ''};`);
      });
      if (decls.length) {
        const sels = selectorsFor(node);
        if (sels.length) emitted.push(`${sels.join(',\n')} {\n${decls.join('\n')}\n}`);
      }
    } else if (node.type === 'atrule' && /^(media|supports)$/i.test(node.name) && !/print/i.test(node.params)) {
      const inner = processContainer(node);
      if (inner.length) emitted.push(`@${node.name} ${node.params} {\n${inner.join('\n')}\n}`);
    }
  });
  return emitted;
}

SOURCES.forEach((file) => {
  const full = path.join(CSS_DIR, file);
  if (!fs.existsSync(full)) return;
  const root = postcss.parse(fs.readFileSync(full, 'utf8'));
  const out = processContainer(root);
  ruleCount += out.length;
  if (out.length) chunks.push(`/* ── ${file} ── */\n${out.join('\n')}`);
});

const header = `/* ==========================================================================
   hana-dark.css — تولیدشده‌ی خودکار توسطِ scripts/build-dark-theme.js  (دستی ویرایش نکنید)
   فقط وقتی فعال است که <html data-theme="dark"> باشد. ${ruleCount} قاعده.
   ========================================================================== */
`;
fs.writeFileSync(OUT, header + chunks.join('\n\n') + '\n', 'utf8');
console.log(`✅ ${path.relative(process.cwd(), OUT)} ساخته شد — ${ruleCount} قاعده، ${(fs.statSync(OUT).size / 1024).toFixed(0)} کیلوبایت`);
