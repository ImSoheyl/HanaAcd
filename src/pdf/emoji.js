/**
 * ایموجی در PDF: فونتِ ایموجی روی سرورها معمولاً نصب نیست و نتیجه «مربعِ خالی» می‌شود.
 * پس ایموجی‌هایِ پشتیبانی‌شده با SVGِ درونی (Twemoji، CC-BY 4.0) جایگزین می‌شوند و بقیه حذف می‌شوند.
 */
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, 'emoji');
const map = new Map();
try {
  fs.readdirSync(DIR).filter((f) => f.endsWith('.svg')).forEach((f) => {
    const cps = f.replace('.svg', '').split('-').map((h) => String.fromCodePoint(parseInt(h, 16))).join('');
    map.set(cps, 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(DIR, f)).toString('base64'));
  });
} catch (e) { /* بدونِ پوشه: ایموجی‌ها حذف می‌شوند */ }
const keys = Array.from(map.keys()).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const KNOWN = keys.length ? new RegExp('(' + keys.join('|') + ')\\uFE0F?', 'gu') : null;
const ANY = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}\u{200D}]/gu;

function emojify(html) {
  let out = String(html || '');
  if (KNOWN) out = out.replace(KNOWN, (m, k) => `<img class="em" alt="" src="${map.get(k)}">`);
  return out.split(/(<img[^>]*>)/).map((p) => (p.startsWith('<img') ? p : p.replace(ANY, ''))).join('');
}
module.exports = { emojify };
