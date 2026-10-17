/** QRِ لینکِ سامانه — به‌صورت محلی (بدونِ فراخوانیِ سرویسِ خارجیِ qrserver که در GAS بود) */
async function qrDataUri(link) {
  if (!link) return null;
  try {
    const QRCode = require('qrcode');
    return await QRCode.toDataURL(link, { margin: 1, width: 260, errorCorrectionLevel: 'M' });
  } catch (e) { return null; }
}
module.exports = { qrDataUri };
