/**
 * پورتِ کاملِ Payments.gs — تنظیماتِ درگاه/کارت + جریانِ «درخواستِ پرداخت» (ولی ثبت
 * می‌کند، مدیر/مؤسس تایید یا رد می‌کند) + اتصالِ واقعی به درگاهِ پی‌پینگ (PayPing REST v2).
 *
 * با تاییدِ درخواست، یک ردیفِ واقعی در Payments ساخته می‌شود که همان محاسباتِ مانده‌حساب آن
 * را می‌بینند. پرداختِ آنلاینِ پی‌پینگ بعد از Verify، بدونِ تاییدِ دستی خودکار ثبت می‌شود.
 *
 * ⚠️ واحدِ پول: مثلِ نسخه‌ی GAS، مبلغ بدونِ ضرب‌در‌ده به پی‌پینگ فرستاده می‌شود (تومان).
 * پیش از استفاده‌ی واقعی یک تراکنشِ آزمایشیِ کم‌مبلغ بزنید و با پنلِ پی‌پینگ مقایسه کنید.
 */
const db = require('../db');
const { newId } = require('../utils/crypto');
const { logAction } = require('../utils/log');
const { dateToClientStr, parseAnyDate, jstr, jlong } = require('../utils/jalali');
const {
  findStudentName, recordPayment, validateAllocations, deletePaymentCascade, reconcileAllocationsAfterAmountChange,
  computeStudentChargeAllocation
} = require('../utils/finance');
const { resolveParentStudentId } = require('../utils/parent');
const { getSetting, setSetting } = require('../utils/settings');
const { saveBase64Image, isUploadedImageRef } = require('../utils/upload');
const { originOf } = require('../utils/systemUrl');
const { sendPushToUser } = require('../utils/push');

const KEYS = {
  onlineUrl: 'PAYMENT_ONLINE_URL',
  cardNumber: 'PAYMENT_CARD_NUMBER',
  cardHolder: 'PAYMENT_CARD_HOLDER',
  bankName: 'PAYMENT_BANK_NAME',
  paypingApiToken: 'PAYMENT_PAYPING_API_TOKEN',
  zarinpalMerchant: 'PAYMENT_ZARINPAL_MERCHANT',
  zarinpalSandbox: 'PAYMENT_ZARINPAL_SANDBOX'
};
const METHOD_LABELS = { Online: 'پرداخت آنلاین', Zarinpal: 'پرداخت آنلاین (زرین‌پال)', CardToCard: 'کارت به کارت' };
const STATUS_LABELS = { Pending: 'در انتظار تایید', Approved: 'تاییدشده', Rejected: 'ردشده' };

function normalizeGatewayUrl(url) {
  url = String(url || '').trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = `https://${url.replace(/^\/+/, '')}`;
  return url;
}

/**
 * POST /api/payments/getPaymentSettings — هر نقشِ واردشده‌ای (ولی برای پرداخت به آن نیاز دارد).
 * توکنِ پی‌پینگ فقط به مدیر/مؤسس برمی‌گردد (در GAS برای همه برمی‌گشت)؛ بقیه فقط «فعال‌بودن» را می‌بینند.
 */
function getPaymentSettings(req, res) {
  const isAdmin = req.session && (req.session.role === 'Manager' || req.session.role === 'Founder');
  const token = getSetting(KEYS.paypingApiToken) || '';
  const out = {
    success: true,
    onlineUrl: normalizeGatewayUrl(getSetting(KEYS.onlineUrl) || ''),
    paypingEnabled: !!token,
    zarinpalEnabled: !!getSetting(KEYS.zarinpalMerchant),
    cardNumber: getSetting(KEYS.cardNumber) || '',
    cardHolder: getSetting(KEYS.cardHolder) || '',
    bankName: getSetting(KEYS.bankName) || ''
  };
  if (isAdmin) {
    // توکن/merchant «راز» هستند: فقط مؤسس کامل می‌بیند؛ مدیر فقط ۴ کاراکتر آخر برای تشخیصِ «تنظیم شده/نشده»
    const full = req.session.role === 'Founder';
    const mask = (v) => (!v ? '' : full ? v : `••••${String(v).slice(-4)}`);
    out.paypingApiToken = mask(token);
    out.secretsMasked = !full;
    out.zarinpalMerchant = mask(getSetting(KEYS.zarinpalMerchant) || '');
    out.zarinpalSandbox = getSetting(KEYS.zarinpalSandbox) === '1';
  }
  res.json(out);
}

/** POST /api/payments/savePaymentSettings — Manager/Founder */
function savePaymentSettings(req, res) {
  const form = req.body || {};
  const isFounder = req.session.role === 'Founder';
  const MASK = /^•{2,}/;
  // مقدارِ ماسک‌شده (که GET به مدیر می‌دهد) یعنی «بدونِ تغییر»؛ مدیر هم اجازه‌ی تغییرِ رازها را ندارد
  const keepOrNew = (incoming, key) => {
    const cur = getSetting(key) || '';
    if (!isFounder || incoming === undefined || MASK.test(String(incoming))) return cur;
    return String(incoming).trim();
  };
  const merchant = keepOrNew(form.zarinpalMerchant, KEYS.zarinpalMerchant);
  const cardNumberDigits = String(form.cardNumber || '').replace(/[\s-]/g, '');
  if (cardNumberDigits && !/^\d{13,19}$/.test(cardNumberDigits)) return res.json({ success: false, message: 'شماره‌ی کارت باید بین ۱۳ تا ۱۹ رقم باشد.' });
  if (merchant && !/^[0-9a-fA-F-]{36}$/.test(merchant)) return res.json({ success: false, message: 'مرچنت‌کدِ زرین‌پال باید یک شناسه‌ی ۳۶ کاراکتری (مثل xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx) باشد.' });
  const onlineUrl = normalizeGatewayUrl(form.onlineUrl);
  setSetting(KEYS.onlineUrl, onlineUrl);
  setSetting(KEYS.paypingApiToken, keepOrNew(form.paypingApiToken, KEYS.paypingApiToken));
  setSetting(KEYS.zarinpalMerchant, merchant);
  if (isFounder) setSetting(KEYS.zarinpalSandbox, form.zarinpalSandbox ? '1' : '');
  setSetting(KEYS.cardNumber, String(form.cardNumber || '').trim().slice(0, 30));
  setSetting(KEYS.cardHolder, String(form.cardHolder || '').trim().slice(0, 80));
  setSetting(KEYS.bankName, String(form.bankName || '').trim().slice(0, 60));
  logAction(req.session.userId, '', 'PAYMENT_SETTINGS_UPDATED', '');
  res.json({ success: true, message: 'تنظیمات پرداخت ذخیره شد.', onlineUrl });
}

/* ================= درگاه پی‌پینگ ================= */
const PAYPING_REQUEST_URL = 'https://api.payping.ir/v2/pay';
const PAYPING_VERIFY_URL = 'https://api.payping.ir/v2/pay/verify';
const PAYPING_GATEWAY_URL = 'https://api.payping.ir/v2/pay/gotoipg/';

function extractPaypingErrorMessage(body, rawText, httpCode) {
  try {
    if (Array.isArray(body) && body.length) return body.join('، ');
    if (body && typeof body === 'object') {
      if (body.message) return String(body.message);
      const parts = [];
      Object.keys(body).forEach((key) => {
        const val = body[key];
        if (Array.isArray(val)) parts.push(`${key}: ${val.join(' / ')}`);
        else if (val) parts.push(`${key}: ${val}`);
      });
      if (parts.length) return parts.join(' | ');
    }
  } catch (e) { /* ignore */ }
  if (rawText) return String(rawText).substring(0, 300);
  if (httpCode === 401) return 'توکن نامعتبر است یا هنوز در تنظیمات ذخیره نشده (خطای احراز هویت).';
  if (httpCode === 400) return 'درخواست نامعتبر (احتمالاً مبلغ یا فرمت ورودی مشکل دارد).';
  return 'پاسخ نامشخص از سرور پی‌پینگ.';
}

/** POST /api/payments/createPaypingPaymentRequest  { amount, studentId? } — Parent */
async function createPaypingPaymentRequest(req, res) {
  const form = req.body || {};
  const amount = Number(form.amount);
  if (!Number.isFinite(amount) || amount < 1000 || amount > 2000000000) return res.json({ success: false, message: 'مبلغ وارد شده معتبر نیست (حداقل ۱٬۰۰۰ تومان).' });
  const apiToken = getSetting(KEYS.paypingApiToken);
  if (!apiToken) return res.json({ success: false, message: 'اتصال درگاه پی‌پینگ هنوز توسط مدیریت تنظیم نشده است (توکن خالی است).' });

  try {
    const studentId = resolveParentStudentId(req.session, form.studentId);
    if (!studentId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست یا حساب شما به هیچ پرونده‌ی دانش‌آموزی متصل نیست.' });
    const studentName = findStudentName(studentId);
    if (!studentName) return res.json({ success: false, message: 'پرونده‌ی دانش‌آموز یافت نشد.' });

    const clientRefId = newId('PP-');
    const payload = {
      amount: Math.round(amount), returnUrl: `${originOf(req)}/payping/callback`,
      description: `پرداخت شهریه — ${studentName}`, payerName: studentName, clientRefId
    };
    const resp = await fetch(PAYPING_REQUEST_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiToken}` }, body: JSON.stringify(payload)
    });
    const rawText = await resp.text();
    let body = {};
    try { body = JSON.parse(rawText || '{}'); } catch (e) { body = {}; }
    if (!resp.ok || !body.code) {
      return res.json({ success: false, message: `پی‌پینگ (کد ${resp.status}): ${extractPaypingErrorMessage(body, rawText, resp.status)}` });
    }
    db.insert('PaypingPending', {
      Code: body.code, StudentID: studentId, StudentName: studentName, UserId: req.session.userId,
      Amount: Math.round(amount), ClientRefId: clientRefId, CreatedAt: new Date().toISOString(), Status: 'Pending'
    });
    res.json({ success: true, url: PAYPING_GATEWAY_URL + body.code });
  } catch (err) {
    res.json({ success: false, message: `خطا در اتصال به درگاه پی‌پینگ: ${err.message}` });
  }
}

/**
 * بازگشتِ کاربر از پی‌پینگ (GET /payping/callback?code=..&refid=..&clientrefid=..).
 * مبلغ را نزدِ پی‌پینگ Verify می‌کند و در صورتِ موفقیت، خودکار هم PaymentRequests (تاریخچه) و هم Payments می‌سازد.
 */
async function handlePaypingCallback(paypingCode, refId, clientRefId) {
  const result = { ok: false, title: 'پرداخت ناموفق', message: 'تراکنش تایید نشد.', amount: 0, studentName: '' };
  let rec = null; let locked = false; let recorded = false;
  const resetToPending = () => db.update('PaypingPending', (r) => String(r.Code) === String(rec.Code) && r.Status === 'Verifying', { Status: 'Pending' });
  try {
    // هر دو شناسه (در صورتِ ارسال) باید به «همان» تراکنش اشاره کنند؛ قبلاً یکی کافی بود و با شناسه‌ی ترکیبی می‌شد تراکنشِ دیگری را تایید کرد
    if (!paypingCode && !clientRefId) { result.message = 'شناسه‌ی تراکنش ارسال نشده است.'; return result; }
    const match = (r) => (!paypingCode || String(r.Code) === String(paypingCode)) && (!clientRefId || String(r.ClientRefId) === String(clientRefId));
    rec = db.find('PaypingPending', match);
    if (!rec) { result.message = 'این تراکنش در سامانه پیدا نشد یا قبلاً پردازش شده است.'; return result; }
    if (rec.Status !== 'Pending') { result.message = 'این تراکنش قبلاً پردازش شده است.'; return result; }
    const setStatus = (st) => db.update('PaypingPending', (r) => String(r.Code) === String(rec.Code), { Status: st });

    const amount = Number(rec.Amount) || 0;
    result.amount = amount; result.studentName = rec.StudentName;

    if (!refId) { setStatus('CancelledByUser'); result.message = 'پرداخت توسط شما لغو شد.'; return result; }

    // یک refId فقط یک‌بار قابل استفاده است (جلوگیری از جعلِ callback با refIdِ یک تراکنشِ ارزان‌تر/قبلی)
    if (db.find('PaymentRequests', (r) => r.Method === 'Online' && String(r.TrackingRef) === String(refId))) {
      setStatus('VerifyFailed'); result.message = 'این کد پیگیری قبلاً برای تراکنشِ دیگری ثبت شده است.'; return result;
    }
    // قفلِ هم‌زمانی: بدونِ این، دو callbackِ هم‌زمان (رفرش/دوبار کلیک/ریتریِ درگاه) هر دو قبل از پایانِ verify وضعیت را Pending می‌دیدند و پرداخت دوبار ثبت می‌شد
    setStatus('Verifying'); locked = true;

    const apiToken = getSetting(KEYS.paypingApiToken);
    const resp = await fetch(PAYPING_VERIFY_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiToken}` },
      body: JSON.stringify({ refId: String(refId), amount: Math.round(amount) })
    });
    if (!resp.ok) {
      if (resp.status >= 500) { resetToPending(); result.message = 'درگاه موقتاً پاسخ نداد؛ چند دقیقه بعد همین صفحه را دوباره باز کنید. اگر مبلغ کسر شده، تا ۷۲ ساعت برمی‌گردد.'; return result; }
      setStatus('VerifyFailed'); result.message = `تایید تراکنش نزد پی‌پینگ ناموفق بود (کد پاسخ: ${resp.status}).`; return result;
    }
    let vbody = {}; try { vbody = JSON.parse(await resp.text() || '{}'); } catch (e) { vbody = {}; }
    if (vbody && vbody.amount !== undefined && Number(vbody.amount) !== Math.round(amount)) {
      setStatus('VerifyFailed'); result.message = 'مبلغِ تاییدشده‌ی درگاه با مبلغِ درخواست یکی نیست.'; return result;
    }

    setStatus('Verified'); recorded = true;
    const paymentId = newId('PM-');
    const nowIso = new Date().toISOString();
    db.insert('Payments', {
      PaymentID: paymentId, StudentID: rec.StudentID, Amount: amount, Date: nowIso, Method: 'پرداخت آنلاین (پی‌پینگ)',
      Note: `کد پیگیری پی‌پینگ: ${refId}`, RecordedBy: 'پی‌پینگ (خودکار)', CreatedAt: nowIso
    });
    db.insert('PaymentRequests', {
      RequestID: newId('PR-'), StudentID: rec.StudentID, StudentName: rec.StudentName, Amount: amount, Method: 'Online',
      ReceiptImageUrl: '', TrackingRef: String(refId), Note: 'تایید خودکار توسط درگاه پی‌پینگ', Status: 'Approved',
      SubmittedAt: nowIso, ReviewedBy: 'پی‌پینگ (خودکار)', ReviewedAt: nowIso, ReviewNote: `کد پیگیری: ${refId}`, LinkedPaymentId: paymentId
    });
    logAction(rec.UserId, '', 'PAYPING_PAYMENT_VERIFIED', `${rec.StudentName} — ${amount} — ref:${refId}`);
    result.ok = true; result.title = 'پرداخت با موفقیت انجام شد ✅';
    result.message = `مبلغ ${amount.toLocaleString('en-US')} تومان بابتِ شهریه‌ی ${rec.StudentName} با موفقیت دریافت و در حسابِ دانش‌آموز ثبت شد. کد پیگیری: ${refId}`;
    return result;
  } catch (err) {
    if (rec && locked && !recorded) resetToPending(); // خطای شبکه قبل از verify: قفل را باز کن تا کاربر بتواند دوباره تلاش کند
    result.message = `خطای سیستمی هنگام تایید پرداخت: ${err.message}`;
    return result;
  }
}

function renderPaypingResultPage(result, appUrl) {
  const color = result.ok ? '#2F9E6E' : '#A63A2F'; const bg = result.ok ? '#E4F5EC' : '#FAE6E3'; const icon = result.ok ? '✅' : '❌';
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  return `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"><title>${esc(result.title)}</title>
<link rel="stylesheet" href="/css/fonts.css"><style>body{font-family:Vazirmatn,Tahoma,sans-serif;background:#F7F6F3;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px;}
.card{background:#fff;border-radius:20px;max-width:420px;width:100%;padding:32px 26px;text-align:center;box-shadow:0 10px 28px -12px rgba(43,42,51,0.16);}
.ico{width:64px;height:64px;border-radius:50%;background:${bg};color:${color};font-size:30px;display:flex;align-items:center;justify-content:center;margin:0 auto 16px;}
h1{font-size:16px;color:#2B2A33;margin:0 0 10px;}p{font-size:13.5px;color:#6B6975;line-height:1.9;margin:0 0 22px;}
a{display:inline-block;background:#12201A;color:#fff;text-decoration:none;padding:11px 26px;border-radius:999px;font-size:13px;font-weight:700;}</style></head>
<body><div class="card"><div class="ico">${icon}</div><h1>${esc(result.title)}</h1><p>${esc(result.message)}</p><a href="${esc(appUrl)}">بازگشت به پنل</a></div></body></html>`;
}

/* ================= درگاه زرین‌پال (API v4) ================= */
function zarinpalBases() {
  const sandbox = getSetting(KEYS.zarinpalSandbox) === '1';
  const host = sandbox ? 'https://sandbox.zarinpal.com' : (process.env.ZARINPAL_HOST || 'https://payment.zarinpal.com');
  return { sandbox, request: `${host}/pg/v4/payment/request.json`, verify: `${host}/pg/v4/payment/verify.json`, startPay: `${host}/pg/StartPay/` };
}
/** پیامِ خطای زرین‌پال: errors می‌تواند آبجکت یا آرایه باشد */
function zarinpalError(body, httpCode) {
  const e = body && body.errors;
  if (e && !Array.isArray(e) && (e.message || e.code)) return `${e.message || 'خطا'}${e.code ? ` (کد ${e.code})` : ''}`;
  if (Array.isArray(e) && e.length) return e.map((x) => x.message || x.code || x).join('، ');
  if (httpCode === 401 || httpCode === 403) return 'مرچنت‌کد نامعتبر است یا دامنه‌ی سایت در پنلِ زرین‌پال تایید نشده است.';
  return `پاسخ نامشخص از زرین‌پال (HTTP ${httpCode}).`;
}
async function zarinpalPost(url, payload) {
  const resp = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload) });
  let body = {};
  try { body = JSON.parse(await resp.text() || '{}'); } catch (e) { body = {}; }
  return { resp, body };
}

/**
 * POST /api/payments/createZarinpalPayment  { studentId?, allocations?: [{tuitionId, amount}], amount? } — Parent
 * یا اقساطِ مشخص (allocations) یا یک مبلغِ دلخواه (amount) — مبلغِ دلخواه به‌صورت FIFO روی قدیمی‌ترین سررسیدها می‌نشیند.
 */
async function createZarinpalPayment(req, res) {
  const form = req.body || {};
  const merchant = getSetting(KEYS.zarinpalMerchant);
  if (!merchant) return res.json({ success: false, message: 'درگاهِ زرین‌پال هنوز توسطِ مدیریت راه‌اندازی نشده است.' });
  const studentId = resolveParentStudentId(req.session, form.studentId);
  if (!studentId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست.' });
  const studentName = findStudentName(studentId);

  const v = validateAllocations(studentId, form.allocations);
  if (!v.ok) return res.json({ success: false, message: v.message });
  const amount = v.clean.length ? v.sum : Math.round(Number(form.amount) || 0);
  if (!amount || amount < 1000) return res.json({ success: false, message: 'حداقل مبلغِ پرداخت آنلاین ۱٬۰۰۰ تومان است.' });
  const alloc = computeStudentChargeAllocation(studentId);
  const remainingTotal = alloc.charges.reduce((s, c) => s + c.remaining, 0);
  if (!v.clean.length && amount > remainingTotal) return res.json({ success: false, message: 'مبلغ از کلِ مانده‌ی شهریه بیشتر است.' });

  try {
    const cfg = zarinpalBases();
    const txnId = newId('ZP-');
    const parent = db.find('Users', (u) => u.UserID === req.session.userId) || {};
    const payload = {
      merchant_id: merchant, amount: amount * 10, // زرین‌پال ریال می‌گیرد؛ واحدِ سامانه تومان است
      callback_url: `${originOf(req)}/zarinpal/callback`, description: `پرداخت شهریه — ${studentName}`,
      metadata: { order_id: txnId }
    };
    const stu = db.find('Students', (x) => x.StudentID === studentId);
    const mobile = String((stu && stu.ParentPhone) || '').replace(/\D/g, '');
    if (/^09\d{9}$/.test(mobile)) payload.metadata.mobile = mobile;
    const { resp, body } = await zarinpalPost(cfg.request, payload);
    const d = body && body.data;
    if (!resp.ok || !d || Number(d.code) !== 100 || !d.authority) return res.json({ success: false, message: `زرین‌پال: ${zarinpalError(body, resp.status)}` });

    db.insert('OnlinePayments', {
      TxnID: txnId, Gateway: 'Zarinpal', Authority: d.authority, StudentID: studentId, StudentName: studentName, UserID: req.session.userId, Amount: amount,
      ItemsJson: JSON.stringify(v.clean), Description: payload.description, Status: 'Pending', RefID: '', CardPan: '', Mobile: payload.metadata.mobile || '',
      PaymentID: '', ErrorMessage: '', CreatedAt: new Date().toISOString(), VerifiedAt: ''
    });
    logAction(req.session.userId, parent.Username || '', 'ZARINPAL_PAYMENT_STARTED', `${studentName} — ${amount}`);
    return res.json({ success: true, url: cfg.startPay + d.authority, txnId });
  } catch (err) {
    return res.json({ success: false, message: `خطا در اتصال به زرین‌پال: ${err.message}` });
  }
}

/** بازگشتِ کاربر از زرین‌پال (GET /zarinpal/callback?Authority=..&Status=OK|NOK) — مبلغ را Verify و پرداخت را ثبت می‌کند */
async function handleZarinpalCallback(query) {
  const result = { ok: false, title: 'پرداخت ناموفق', message: 'تراکنش تایید نشد.', amount: 0, studentName: '' };
  const authority = String((query && (query.Authority || query.authority)) || '');
  const status = String((query && (query.Status || query.status)) || '');
  let rec = null; let locked = false; let recorded = false;
  try {
    rec = db.find('OnlinePayments', (r) => r.Gateway === 'Zarinpal' && r.Authority === authority);
    if (!authority || !rec) { result.message = 'این تراکنش در سامانه پیدا نشد.'; return result; }
    result.amount = Number(rec.Amount) || 0; result.studentName = rec.StudentName;
    if (rec.Status === 'Verified') { result.ok = true; result.title = 'این پرداخت قبلاً ثبت شده است ✅'; result.message = `کد پیگیری: ${rec.RefID}`; return result; }
    if (rec.Status !== 'Pending') { result.message = 'این تراکنش قبلاً پردازش شده است.'; return result; }
    const setTxn = (patch) => db.update('OnlinePayments', (r) => r.TxnID === rec.TxnID, patch);

    if (status !== 'OK') { setTxn({ Status: 'Cancelled', ErrorMessage: 'انصرافِ کاربر یا ناموفق در بانک' }); result.message = 'پرداخت توسط شما لغو شد یا در بانک انجام نشد. مبلغی از حسابتان کسر نشده است.'; return result; }

    setTxn({ Status: 'Verifying' }); locked = true; // جلوگیری از Verify دوباره با رفرشِ صفحه
    const merchant = getSetting(KEYS.zarinpalMerchant);
    const cfg = zarinpalBases();
    const { resp, body } = await zarinpalPost(cfg.verify, { merchant_id: merchant, amount: rec.Amount * 10, authority });
    const d = body && body.data;
    const code = d ? Number(d.code) : NaN;
    if (!resp.ok && resp.status >= 500) { // خطای موقتِ درگاه ≠ ردِ پرداخت؛ قابل‌تلاش‌مجدد بماند
      setTxn({ Status: 'Pending', ErrorMessage: 'پاسخ موقتاً نامعتبر از درگاه' }); locked = false;
      result.message = 'درگاه موقتاً پاسخ نداد؛ چند دقیقه بعد همین صفحه را دوباره باز کنید. اگر مبلغ کسر شده، تا ۷۲ ساعت برمی‌گردد.'; return result;
    }
    if (!resp.ok || (code !== 100 && code !== 101)) {
      setTxn({ Status: 'VerifyFailed', ErrorMessage: zarinpalError(body, resp.status) });
      result.message = `تایید تراکنش نزد زرین‌پال ناموفق بود: ${zarinpalError(body, resp.status)}. اگر مبلغ از حسابتان کسر شده، تا ۷۲ ساعت به حسابتان برمی‌گردد.`;
      return result;
    }
    let items = []; try { items = JSON.parse(rec.ItemsJson || '[]'); } catch (e) { items = []; }
    const rp = recordPayment(rec.StudentID, {
      amount: rec.Amount, date: new Date(), method: 'پرداخت آنلاین (زرین‌پال)', note: `کد پیگیریِ زرین‌پال: ${d.ref_id}`, reference: String(d.ref_id || ''),
      gateway: 'Zarinpal', recordedBy: 'زرین‌پال (خودکار)', allocations: items
    });
    // اگر بینِ شروع و پایانِ پرداخت وضعیتِ اقساط عوض شده بود، بدونِ تخصیصِ صریح (FIFO) ثبت می‌کنیم — پول هرگز گم نمی‌شود
    const paid = rp.ok ? rp : recordPayment(rec.StudentID, { amount: rec.Amount, date: new Date(), method: 'پرداخت آنلاین (زرین‌پال)', note: `کد پیگیریِ زرین‌پال: ${d.ref_id}`, reference: String(d.ref_id || ''), gateway: 'Zarinpal', recordedBy: 'زرین‌پال (خودکار)' });
    recorded = true;
    const nowIso = new Date().toISOString();
    setTxn({ Status: 'Verified', RefID: String(d.ref_id || ''), CardPan: d.card_pan || '', PaymentID: paid.payment.PaymentID, VerifiedAt: nowIso });
    db.insert('PaymentRequests', {
      RequestID: newId('PR-'), StudentID: rec.StudentID, StudentName: rec.StudentName, Amount: rec.Amount, Method: 'Zarinpal', ReceiptImageUrl: '',
      TrackingRef: String(d.ref_id || ''), Note: 'تایید خودکار توسط درگاه زرین‌پال', Status: 'Approved', SubmittedAt: nowIso, ReviewedBy: 'زرین‌پال (خودکار)',
      ReviewedAt: nowIso, ReviewNote: `کد پیگیری: ${d.ref_id}`, LinkedPaymentId: paid.payment.PaymentID, PaidDate: nowIso, AllocationsJson: rec.ItemsJson || '[]'
    });
    logAction(rec.UserID, '', 'ZARINPAL_PAYMENT_VERIFIED', `${rec.StudentName} — ${rec.Amount} — ref:${d.ref_id}`);
    result.ok = true; result.title = 'پرداخت با موفقیت انجام شد ✅';
    result.message = `مبلغ ${Number(rec.Amount).toLocaleString('en-US')} تومان بابتِ شهریه‌ی ${rec.StudentName} دریافت و در حسابِ دانش‌آموز ثبت شد. کد پیگیری: ${d.ref_id}`;
    return result;
  } catch (err) {
    // قبلاً: خطای شبکه بعد از قفلِ Verifying، تراکنش را برای همیشه «قبلاً پردازش شده» می‌کرد و پولِ کسرشده هرگز ثبت نمی‌شد
    if (rec && locked && !recorded) db.update('OnlinePayments', (r) => r.TxnID === rec.TxnID && r.Status === 'Verifying', { Status: 'Pending', ErrorMessage: String(err.message).slice(0, 200) });
    result.message = `خطای سیستمی هنگام تایید پرداخت: ${err.message}`;
    return result;
  }
}

/** [{tuitionId,amount}] ذخیره‌شده در درخواست → با عنوانِ قسط برای نمایش */
function parseAllocLabels(row) {
  let items = []; try { items = JSON.parse(row.AllocationsJson || '[]'); } catch (e) { items = []; }
  return items.map((a) => { const t = db.find('Tuitions', (x) => x.TuitionID === a.tuitionId); return { tuitionId: a.tuitionId, amount: Number(a.amount) || 0, title: t ? t.Title : '—' }; });
}

function mapPaymentRequestRow(row) {
  return {
    id: row.RequestID, studentId: row.StudentID, studentName: row.StudentName, amount: Number(row.Amount) || 0,
    method: row.Method, methodLabel: METHOD_LABELS[row.Method] || row.Method,
    receiptUrl: (row.ReceiptImageUrl && !isUploadedImageRef(row.ReceiptImageUrl)) ? row.ReceiptImageUrl : '', hasReceiptImage: !!(row.ReceiptImageUrl && isUploadedImageRef(row.ReceiptImageUrl)), trackingRef: row.TrackingRef || '', note: row.Note || '',
    status: row.Status, statusLabel: STATUS_LABELS[row.Status] || row.Status,
    submittedAt: jstr(row.SubmittedAt), submittedAtJ: jstr(row.SubmittedAt), paidDateJ: row.PaidDate ? jstr(row.PaidDate) : '', allocations: parseAllocLabels(row), submittedAtRaw: row.SubmittedAt ? new Date(row.SubmittedAt).getTime() : 0,
    reviewedBy: row.ReviewedBy || '', reviewedAt: row.ReviewedAt ? jstr(row.ReviewedAt) : '',
    reviewNote: row.ReviewNote || '', linkedPaymentId: row.LinkedPaymentId || ''
  };
}

/**
 * POST /api/payments/submitTuitionPayment  { studentId?, amount, method: 'Online'|'CardToCard', trackingRef, note, receiptUrl }
 * — Parent. توجه: آپلودِ خودکارِ عکسِ رسید پیاده نشده؛ اگر ولی لینکِ رسید دارد می‌تواند در receiptUrl بفرستد.
 */
function submitTuitionPayment(req, res) {
  return submitTuitionPaymentAsync(req, res);
}
async function submitTuitionPaymentAsync(req, res) {
  const form = req.body || {};
  const amount = Math.round(Number(form.amount));
  if (!amount || amount <= 0) return res.json({ success: false, message: 'مبلغ وارد شده معتبر نیست.' });
  if (!['Online', 'CardToCard'].includes(form.method)) return res.json({ success: false, message: 'روش پرداخت نامعتبر است.' });
  if (form.method === 'CardToCard' && !form.trackingRef && !form.receiptUrl && !form.receiptBase64) {
    return res.json({ success: false, message: 'برای پرداخت کارت‌به‌کارت، کد پیگیری یا عکس رسید را وارد کنید.' });
  }

  const studentId = resolveParentStudentId(req.session, form.studentId);
  if (!studentId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست یا حساب شما به هیچ پرونده‌ی دانش‌آموزی متصل نیست.' });
  const studentName = findStudentName(studentId);
  if (!studentName) return res.json({ success: false, message: 'پرونده‌ی دانش‌آموز یافت نشد.' });

  let receiptUrl = form.receiptUrl || '';
  if (form.receiptBase64) {
    const up = await saveBase64Image({ base64Data: form.receiptBase64, mimeType: form.receiptMime, subfolder: 'receipts' });
    if (!up.success) return res.json({ success: false, message: up.message || 'خطا در آپلود رسید.' });
    receiptUrl = up.url;
  }
  const v = validateAllocations(studentId, form.allocations);
  if (!v.ok) return res.json({ success: false, message: v.message });
  if (v.sum > amount) return res.json({ success: false, message: 'جمعِ مبلغ اقساطِ انتخاب‌شده از مبلغِ پرداخت بیشتر است.' });
  if (form.paidDate && !parseAnyDate(form.paidDate)) return res.json({ success: false, message: 'تاریخِ واریز معتبر نیست.' });
  const requestId = newId('PR-');
  db.insert('PaymentRequests', {
    RequestID: requestId, StudentID: studentId, StudentName: studentName, Amount: amount, Method: form.method,
    ReceiptImageUrl: receiptUrl, TrackingRef: String(form.trackingRef || '').trim(), Note: String(form.note || '').trim(),
    Status: 'Pending', SubmittedAt: new Date().toISOString(), ReviewedBy: '', ReviewedAt: '', ReviewNote: '', LinkedPaymentId: '',
    PaidDate: form.paidDate ? parseAnyDate(form.paidDate).toISOString() : '', AllocationsJson: JSON.stringify(v.clean)
  });
  logAction(req.session.userId, '', 'PAYMENT_REQUEST_SUBMITTED', `${studentName} — ${amount} — ${form.method}`);
  // اعلانِ فوری به مؤسس و مدیران: یک درخواستِ پرداخت منتظرِ تأیید است
  try {
    db.filter('Users', (u) => (u.Role === 'Founder' || u.Role === 'Manager') && u.Status === 'Active').forEach((u) => {
      sendPushToUser(u.UserID, {
        title: 'درخواستِ پرداختِ جدید 💳',
        body: `${studentName} — ${Number(amount).toLocaleString('en-US')} تومان (${METHOD_LABELS[form.method] || form.method}) · منتظرِ تأییدِ شما`,
        tag: `hana-payreq-${requestId}`, url: '/panel.html#/finance', requireInteraction: true
      }).catch(() => {});
    });
  } catch (e) { /* اعلان نباید ثبتِ درخواست را خراب کند */ }
  res.json({ success: true, message: 'درخواست پرداخت شما ثبت شد و پس از تایید مدیریت در حساب شما اعمال می‌شود.' });
}

/** POST /api/payments/getMyPaymentRequests  { studentId? } — Parent */
function getMyPaymentRequests(req, res) {
  const studentId = resolveParentStudentId(req.session, (req.body || {}).studentId);
  if (!studentId) return res.json({ success: false, message: 'این فرزند به حساب شما متصل نیست یا حساب شما به هیچ پرونده‌ی دانش‌آموزی متصل نیست.', requests: [] });

  const out = db.filter('PaymentRequests', (r) => String(r.StudentID) === String(studentId)).map(mapPaymentRequestRow);
  out.sort((a, b) => b.submittedAtRaw - a.submittedAtRaw);
  res.json({ success: true, requests: out });
}

/** POST /api/payments/getPaymentRequestsForReview — Manager/Founder */
function getPaymentRequestsForReview(req, res) {
  const rows = db.all('PaymentRequests').map(mapPaymentRequestRow);
  const pending = rows.filter((r) => r.status === 'Pending').sort((a, b) => a.submittedAtRaw - b.submittedAtRaw);
  const reviewed = rows.filter((r) => r.status !== 'Pending').sort((a, b) => b.submittedAtRaw - a.submittedAtRaw).slice(0, 40);
  res.json({ success: true, pending, reviewed });
}

/**
 * POST /api/payments/reviewPaymentRequest  { requestId, decision: 'Approve'|'Reject', reviewNote }
 * Pending→Approved: یک ردیفِ پرداختِ واقعی ساخته می‌شود. Approved→Rejected: ردیفِ پرداختِ قبلی حذف می‌شود (برگشت).
 */
function reviewPaymentRequest(req, res) {
  const { requestId, decision, reviewNote } = req.body || {};
  if (!['Approve', 'Reject'].includes(decision)) return res.json({ success: false, message: 'تصمیم نامعتبر است.' });

  const reqRow = db.find('PaymentRequests', (r) => String(r.RequestID) === String(requestId));
  if (!reqRow) return res.json({ success: false, message: 'درخواست یافت نشد.' });

  const prevStatus = reqRow.Status;
  let linkedPaymentId = reqRow.LinkedPaymentId || '';
  const amount = Number(reqRow.Amount) || 0;
  const methodLabel = METHOD_LABELS[reqRow.Method] || reqRow.Method;
  const newStatus = decision === 'Approve' ? 'Approved' : 'Rejected';

  if (decision === 'Reject' && prevStatus === 'Approved' && linkedPaymentId) {
    deletePaymentCascade(linkedPaymentId);
    linkedPaymentId = '';
  } else if (decision === 'Approve') {
    const existingPayment = linkedPaymentId && db.find('Payments', (p) => p.PaymentID === linkedPaymentId);
    if (existingPayment) {
      db.update('Payments', (p) => p.PaymentID === linkedPaymentId, { Amount: amount });
      reconcileAllocationsAfterAmountChange(linkedPaymentId, amount);
    } else {
      const noteParts = [];
      if (reqRow.TrackingRef) noteParts.push(`کد پیگیری: ${reqRow.TrackingRef}`);
      if (reqRow.ReceiptImageUrl && !isUploadedImageRef(reqRow.ReceiptImageUrl)) noteParts.push(`رسید: ${reqRow.ReceiptImageUrl}`);
      else if (reqRow.ReceiptImageUrl) noteParts.push('رسید: (تصویرِ پیوست‌شده در درخواست)');
      noteParts.push(prevStatus === 'Pending' ? 'تاییدشده از درخواست آنلاین ولی' : 'تاییدِ دوباره توسط مدیریت');
      let items = []; try { items = JSON.parse(reqRow.AllocationsJson || '[]'); } catch (e) { items = []; }
      const base = { amount, date: reqRow.PaidDate || new Date(), method: methodLabel, note: noteParts.join(' — '), reference: reqRow.TrackingRef || '', requestId: reqRow.RequestID, recordedBy: req.session.fullName || '' };
      // اگر بین ثبتِ درخواست و تایید وضعیتِ اقساط عوض شده و تخصیص دیگر معتبر نیست، بدونِ تخصیصِ صریح (FIFO) ثبت می‌شود
      let rp = recordPayment(reqRow.StudentID, { ...base, allocations: items });
      if (!rp.ok) rp = recordPayment(reqRow.StudentID, base);
      if (!rp.ok) return res.json({ success: false, message: rp.message });
      linkedPaymentId = rp.payment.PaymentID;
    }
  }

  db.update('PaymentRequests', (r) => r.RequestID === requestId, {
    Status: newStatus, ReviewedBy: req.session.fullName || '', ReviewedAt: new Date().toISOString(),
    ReviewNote: String(reviewNote || '').trim(), LinkedPaymentId: linkedPaymentId
  });

  logAction(req.session.userId, '', `PAYMENT_REQUEST_${newStatus.toUpperCase()}`, `${requestId} — ${amount}${prevStatus !== 'Pending' ? ` (تغییر از ${prevStatus})` : ''}`);
  res.json({ success: true, message: decision === 'Approve' ? 'پرداخت تایید و در حساب دانش‌آموز ثبت شد.' : 'درخواست رد شد.' });
}

/** POST /api/payments/editPaymentRequest  { requestId, amount, trackingRef, note } */
function editPaymentRequest(req, res) {
  const { requestId, amount: rawAmount, trackingRef, note } = req.body || {};
  const amount = Number(rawAmount);
  if (!amount || amount <= 0) return res.json({ success: false, message: 'مبلغ وارد شده معتبر نیست.' });

  const reqRow = db.find('PaymentRequests', (r) => String(r.RequestID) === String(requestId));
  if (!reqRow) return res.json({ success: false, message: 'درخواست یافت نشد.' });

  db.update('PaymentRequests', (r) => r.RequestID === requestId, {
    Amount: Math.round(amount), TrackingRef: String(trackingRef || '').trim(), Note: String(note || '').trim()
  });
  if (reqRow.Status === 'Approved' && reqRow.LinkedPaymentId) {
    db.update('Payments', (p) => p.PaymentID === reqRow.LinkedPaymentId, { Amount: Math.round(amount) });
    reconcileAllocationsAfterAmountChange(reqRow.LinkedPaymentId, Math.round(amount));
  }
  logAction(req.session.userId, '', 'PAYMENT_REQUEST_EDITED', `${requestId} → ${amount}`);
  res.json({ success: true, message: 'درخواست پرداخت ویرایش شد.' });
}

/** POST /api/payments/deletePaymentRequest  { requestId } */
function deletePaymentRequest(req, res) {
  const { requestId } = req.body || {};
  const reqRow = db.find('PaymentRequests', (r) => String(r.RequestID) === String(requestId));
  if (!reqRow) return res.json({ success: false, message: 'درخواست یافت نشد.' });

  if (reqRow.LinkedPaymentId) deletePaymentCascade(reqRow.LinkedPaymentId);
  db.remove('PaymentRequests', (r) => r.RequestID === requestId);
  logAction(req.session.userId, '', 'PAYMENT_REQUEST_DELETED', requestId);
  res.json({ success: true, message: 'درخواست پرداخت حذف شد.' });
}

/** POST /api/payments/getPaymentRequestReceipt  { requestId } — Manager/Founder یا ولیِ همان دانش‌آموز */
function getPaymentRequestReceipt(req, res) {
  const { requestId } = req.body || {};
  const row = db.find('PaymentRequests', (r) => String(r.RequestID) === String(requestId));
  if (!row) return res.json({ success: false, message: 'درخواست یافت نشد.' });
  const role = req.session.role;
  if (role === 'Parent') {
    if (!require('../utils/parent').isParentOfStudent(req.session.userId, row.StudentID)) return res.json({ success: false, message: 'دسترسی مجاز نیست.' });
  } else if (role !== 'Manager' && role !== 'Founder') return res.json({ success: false, message: 'دسترسی مجاز نیست.' });
  res.json({ success: true, url: row.ReceiptImageUrl || '' });
}

/* ================= تراکنش‌های آنلاین (زرین‌پال + پی‌پینگ) — نمایشِ مدیریتی ================= */

const ONLINE_STATUS = {
  Pending: ['honey', 'در انتظارِ بازگشتِ کاربر'], Verifying: ['honey', 'در حالِ تاییدِ نهایی'],
  Verified: ['sage', 'موفق'], VerifyFailed: ['coral', 'ناموفق نزدِ درگاه'],
  Cancelled: ['gray', 'لغوشده / ناموفق در بانک'], CancelledByUser: ['gray', 'لغوِ کاربر']
};
function maskCard(p) { p = String(p || ''); return p ? p.replace(/^(\d{6})(\d{4,6})(\d{4})$/, '$1••••••$3') || p : ''; }

function mapZarinpal(r, studentById) {
  const s = studentById[r.StudentID] || {};
  return {
    id: r.TxnID, gateway: 'Zarinpal', gatewayLabel: 'زرین‌پال', studentId: r.StudentID, studentName: r.StudentName || s.FullName || '',
    imageUrl: s.ImageUrl || '', amount: Number(r.Amount) || 0, status: r.Status, statusInfo: ONLINE_STATUS[r.Status] || ['gray', r.Status],
    refId: r.RefID || '', cardPan: maskCard(r.CardPan), mobile: r.Mobile || '', errorMessage: r.ErrorMessage || '',
    createdAtJ: r.CreatedAt ? jstr(r.CreatedAt) : '', verifiedAtJ: r.VerifiedAt ? jstr(r.VerifiedAt) : '', ts: r.CreatedAt ? new Date(r.CreatedAt).getTime() : 0,
    linkedPaymentId: r.PaymentID || ''
  };
}
function mapPayping(r, studentById) {
  const s = studentById[r.StudentID] || {};
  const status = r.Status === 'CancelledByUser' ? 'CancelledByUser' : (r.Status === 'Verified' ? 'Verified' : (r.Status === 'VerifyFailed' ? 'VerifyFailed' : 'Pending'));
  return {
    id: r.Code, gateway: 'Payping', gatewayLabel: 'پی‌پینگ', studentId: r.StudentID, studentName: r.StudentName || s.FullName || '',
    imageUrl: s.ImageUrl || '', amount: Number(r.Amount) || 0, status, statusInfo: ONLINE_STATUS[status] || ['gray', status],
    refId: r.ClientRefId || '', cardPan: '', mobile: '', errorMessage: '',
    createdAtJ: r.CreatedAt ? jstr(r.CreatedAt) : '', verifiedAtJ: '', ts: r.CreatedAt ? new Date(r.CreatedAt).getTime() : 0, linkedPaymentId: ''
  };
}

/** POST /api/payments/getOnlineTransactions  { gateway?, status?, studentId?, q? } — Manager/Founder */
function getOnlineTransactions(req, res) {
  try {
    const q = req.body || {};
    const studentById = Object.fromEntries(db.all('Students').map((s) => [s.StudentID, s]));
    let rows = db.all('OnlinePayments').map((r) => mapZarinpal(r, studentById)).concat(db.all('PaypingPending').map((r) => mapPayping(r, studentById)));
    if (q.gateway && q.gateway !== 'all') rows = rows.filter((r) => r.gateway === q.gateway);
    if (q.status && q.status !== 'all') rows = rows.filter((r) => r.status === q.status);
    if (q.studentId) rows = rows.filter((r) => String(r.studentId) === String(q.studentId));
    const needle = String(q.q || '').trim().toLowerCase();
    if (needle) rows = rows.filter((r) => (r.studentName + ' ' + r.refId + ' ' + r.mobile).toLowerCase().indexOf(needle) > -1);
    rows.sort((a, b) => b.ts - a.ts);
    const summary = { total: rows.length, verified: 0, failed: 0, pending: 0, cancelled: 0, failedAmount: 0 };
    rows.forEach((r) => {
      if (r.status === 'Verified') summary.verified += 1;
      else if (r.status === 'VerifyFailed') { summary.failed += 1; summary.failedAmount += r.amount; }
      else if (r.status === 'Cancelled' || r.status === 'CancelledByUser') summary.cancelled += 1;
      else summary.pending += 1;
    });
    res.json({ success: true, items: rows, summary });
  } catch (err) {
    res.json({ success: false, message: `خطای سیستمی: ${err.message}`, items: [] });
  }
}

/** برای هشدارِ داشبورد: تعدادِ تراکنش‌هایی که نزدِ درگاه ناموفق بوده‌اند (ممکن است مبلغ کسر و ثبت نشده باشد) — ۷ روزِ اخیر */
function getRecentFailedOnlineCount() {
  const since = Date.now() - 7 * 86400000;
  const z = db.filter('OnlinePayments', (r) => r.Status === 'VerifyFailed' && new Date(r.CreatedAt).getTime() >= since).length;
  const p = db.filter('PaypingPending', (r) => r.Status === 'VerifyFailed' && new Date(r.CreatedAt).getTime() >= since).length;
  return z + p;
}

/** برایِ تبِ «دسترسی» یا پرونده‌ی مالیِ یک دانش‌آموز — تلاش‌های پرداختِ آنلاینِ همان دانش‌آموز */
function getStudentOnlineAttempts(studentId) {
  const studentById = Object.fromEntries(db.all('Students').map((s) => [s.StudentID, s]));
  return db.filter('OnlinePayments', (r) => String(r.StudentID) === String(studentId)).map((r) => mapZarinpal(r, studentById))
    .concat(db.filter('PaypingPending', (r) => String(r.StudentID) === String(studentId)).map((r) => mapPayping(r, studentById)))
    .sort((a, b) => b.ts - a.ts);
}

module.exports = {
  handlePaypingCallback, renderPaypingResultPage, getPaymentRequestReceipt, createZarinpalPayment, handleZarinpalCallback,
  getPaymentSettings, savePaymentSettings, createPaypingPaymentRequest,
  submitTuitionPayment, getMyPaymentRequests, getPaymentRequestsForReview,
  reviewPaymentRequest, editPaymentRequest, deletePaymentRequest,
  getOnlineTransactions, getRecentFailedOnlineCount, getStudentOnlineAttempts
};
