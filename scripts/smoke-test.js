/**
 * تستِ دودِ سراسری — سرور را روی دیتابیسِ موقت بالا می‌آورد، داده‌ی نمونه می‌سازد و همه‌ی مسیرهای
 * مهم (ثبت‌نام، مالی، اقساط، قرارداد، PDFها، رضایت‌نامه، پرداخت، آپلود…) را صدا می‌زند.
 *   اجرا:  node scripts/smoke-test.js
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3600 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'hana-'));
let passed = 0; let failed = 0; const failures = [];

function nid(base9) { // کد ملیِ معتبر از ۹ رقم
  let sum = 0; for (let i = 0; i < 9; i += 1) sum += Number(base9[i]) * (10 - i);
  const r = sum % 11; return base9 + (r < 2 ? r : 11 - r);
}
async function call(p, body, token) {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) });
  let j; try { j = await r.json(); } catch (e) { j = { success: false, message: `HTTP ${r.status} غیر-JSON` }; }
  j.__status = r.status; return j;
}
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  ✓ ${name}`); } else { failed += 1; failures.push(name); console.log(`  ✗ ${name}  ${extra ? JSON.stringify(extra).slice(0, 300) : ''}`); }
}
// حساب‌های جدید MustChangePassword دارند و سرور تا تغییرِ رمز فقط /api/auth/* را باز می‌گذارد؛ تست هم مثلِ کاربرِ واقعی رمز را عوض می‌کند.
const changedPw = {};
async function login(u, p) {
  const pw = changedPw[u] || p;
  let r = await call('/api/auth/login', { username: u, password: pw });
  if (r.success && r.mustChangePassword) {
    const np = `${p}-Changed1`;
    await call('/api/auth/change-password', { oldPassword: pw, newPassword: np }, r.token);
    changedPw[u] = np;
    r = await call('/api/auth/login', { username: u, password: np });
  }
  return r.token;
}

(async () => {
  const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, FOUNDER_INITIAL_PASSWORD: 'Preschool@1404' }, cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 40; i += 1) { try { const h = await fetch(`${BASE}/api/health`); if (h.ok) break; } catch (e) { /* */ } await new Promise((r) => setTimeout(r, 250)); }

  try {
    console.log('— ورود و ساختِ داده');
    const F = await login('founder', 'Preschool@1404'); check('ورود مؤسس', !!F);
    const cls = await call('/api/classes/addClass', { name: 'کلاس آزمایشی', capacity: 12 }, F); check('ساخت کلاس', cls.success, cls);
    const T = nid('123456789'); const S = nid('222333444'); const P = nid('555666777'); const S2 = nid('987654321'); 
    const tch = await call('/api/manager/addTeacher', { fullName: 'معلم تست', nationalId: T, phone: '09120000000', classId: cls.id }, F); check('ثبت معلم', tch.success, tch);
    const st = await call('/api/manager/addStudent', { fullName: 'کوچولوی تست', nationalId: S, parentNationalId: P, parentName: 'ولی تست', parentPhone: '09121111111', classId: cls.id, tuitionAmount: 12000000, tuitionTitle: 'شهریه ۱۴۰۵', installmentCount: 4, installmentStartDate: '1405/07/01' }, F);
    check('ثبت دانش‌آموز (اقساط ۴تایی)', st.success, st);
    { // رگرسیون: خنثی‌سازیِ PDF نباید قالبِ واقعی را خراب کند (فونتِ base64، استایل، تصاویرِ data:)
      const raw = st.contracts && st.contracts.contract && st.contracts.contract.html || '';
      const cl = require('../src/pdf/engine')._neutralizeForPdf(raw);
      check('خنثی‌سازیِ PDF قراردادِ واقعی را حفظ می‌کند', raw.length > 1000 && cl.length / raw.length > 0.97 && /<style/i.test(cl) && (!/@font-face/i.test(raw) || /@font-face/i.test(cl)) && /charset/i.test(cl) === /charset/i.test(raw), { raw: raw.length, clean: cl.length });
    }
    check('addStudent قرارداد برمی‌گرداند', st.contracts && st.contracts.contract && st.contracts.contract.html && st.contracts.contract.html.includes('قرارداد'), Object.keys(st));
    const ct = st.contracts && st.contracts.contract;
    if (ct) { fs.writeFileSync(path.join(DATA, 'contract.html'), ct.html); if (ct.base64) fs.writeFileSync(path.join(DATA, 'contract.pdf'), Buffer.from(ct.base64, 'base64')); console.log('    engine:', ct.base64 ? 'PDF واقعی' : 'HTML چاپی'); }
    check('جدول اقساط در قرارداد', ct && /اقساط/.test(ct.html));
    const sl0 = await call('/api/manager/getStudentsList', {}, F); const sid = (sl0.students.find((x) => x.fullName === 'کوچولوی تست') || {}).id; check('studentId از لیست', !!sid, sl0.students && sl0.students[0]);
    const S2r = await call('/api/manager/addStudent', { fullName: 'دومی', nationalId: S2, parentNationalId: P, parentName: 'ولی تست', parentPhone: '09121111111', classId: cls.id, tuitionAmount: 3000000 }, F); check('ثبت فرزند دوم برای همان ولی', S2r.success, S2r);

    console.log('— لیست‌ها');
    const sl = await call('/api/manager/getStudentsList', {}, F); check('لیست دانش‌آموزان', sl.success && sl.students && sl.students.length === 2, sl);
    const tl = await call('/api/manager/getTeachersList', {}, F); check('لیست معلمان', tl.success && tl.teachers && tl.teachers.length === 1, tl);
    const cl = await call('/api/classes/getClassesListFull', {}, F); check('لیست کلاس‌ها', cl.success, cl);
    const cd = await call('/api/classes/getClassDetail', { classId: cls.id }, F); check('جزئیات کلاس', cd.success, cd);
    const dash = await call('/api/manager/getDashboardStats', {}, F); check('داشبورد', dash.success, dash);

    console.log('— مالی');
    const fo = await call('/api/finance/getFinanceOverview', {}, F);
    check('نمای کلی مالی', fo.success && fo.summary.totalCharged === 15000000, fo.summary);
    const pay = await call('/api/finance/addPayment', { studentId: sid, amount: 4000000, method: 'نقدی', date: '1405/07/02' }, F); check('ثبت پرداخت', pay.success, pay);
    const det = await call('/api/finance/getStudentFinanceDetail', { studentId: sid }, F);
    check('جزئیات مالی: مانده = ۸٬۰۰۰٬۰۰۰', det.success && Number(det.balance) === 8000000, det && { balance: det.balance, keys: Object.keys(det) });
    const ex = await call('/api/finance/addExpense', { title: 'خرید لوازم', amount: 500000, date: '1405/07/03', category: 'لوازم' }, F); check('ثبت هزینه', ex.success, ex);
    const sal = await call('/api/finance/getTeachersForSalaryForm', {}, F); check('فرم حقوق', sal.success, sal);
    const inc = await call('/api/finance/addOtherIncome', { title: 'فروش', amount: 200000, date: '1405/07/03' }, F); check('سایر درآمد', inc.success, inc);
    const acc = await call('/api/finance/getAccountingReport', {}, F); check('گزارش حسابداری', acc.success, acc);
    const od = await call('/api/installments/getOverdueDuesOverview', {}, F); check('معوقات', od.success, od);
    const ins = await call('/api/installments/getStudentInstallmentScheduleForManager', { studentId: sid }, F); check('جدول اقساط', ins.success, ins);

    console.log('— PDFهای مالی و قرارداد');
    const fp = await call('/api/finance/generateFinanceOverviewPdf', {}, F); check('PDF گزارش کلی', fp.success && fp.html && fp.html.includes('گزارش'), fp.message);
    const sp = await call('/api/finance/generateStudentStatementPdf', { studentId: sid }, F); check('PDF صورت‌حساب', sp.success && sp.html, sp.message);
    if (fp.html) fs.writeFileSync(path.join(DATA, 'finance.html'), fp.html);
    if (sp.html) fs.writeFileSync(path.join(DATA, 'statement.html'), sp.html);
    if (fp.base64) fs.writeFileSync(path.join(DATA, 'finance.pdf'), Buffer.from(fp.base64, 'base64'));
    if (sp.base64) fs.writeFileSync(path.join(DATA, 'statement.pdf'), Buffer.from(sp.base64, 'base64'));
    const gp = await call('/api/contracts/generateStudentContractsPdf', { studentId: sid }, F); check('صدور مجدد قرارداد', gp.success && gp.contract, gp.message);
    const co = await call('/api/contracts/getContractsOverview', {}, F); check('نمای قراردادها', co.success && co.summary.pending === 2, co.summary);

    console.log('— ولی: قرارداد و مالی');
    const PT = await login(P, st.credentials.password); check('ورود ولی', !!PT);
    // رگرسیونِ ممیزی: والد نباید بتواند اطلاعیه بسازد، پیش‌نویس‌های مدیریت را ببیند یا snapshotِ جعلی restore کند
    const pa = await call('/api/messages/sendAnnouncement', { form: { scope: 'All', body: 'جعلی' } }, PT);
    check('والد نمی‌تواند اطلاعیه‌ی سراسری بفرستد', pa.__status === 403, pa);
    const pm = await call('/api/messages/getAnnouncementsForManagement', {}, PT);
    check('والد صفِ اطلاعیه‌های مدیریت را نمی‌بیند', pm.__status === 403, pm);
    const pr = await call('/api/messages/restoreAnnouncement', { snapshot: { AnnouncementID: 'AN-forged', AuthorUserID: 'x', Scope: 'All', Status: 'Published', Body: 'x' } }, PT);
    check('restoreِ جعلی رد می‌شود', pr.__status === 403 || pr.success === false, pr);
    const ms = await call('/api/contracts/getMyContractsStatus', { studentId: sid }, PT); check('وضعیت قرارداد ولی', ms.success && ms.contractSigned === false, ms);
    const sg0 = await call('/api/contracts/signMyChildContracts', { studentId: sid }, PT); check('امضا بدون امضای ثبت‌شده رد می‌شود', !sg0.success && sg0.needsSignatureSetup, sg0);
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNkYPhfz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
    const sgs = await call('/api/signatures/saveMySignature', { base64Data: png, mimeType: 'image/png' }, PT); check('ذخیره امضای ولی', sgs.success, sgs);
    const sg1 = await call('/api/contracts/signMyChildContracts', { studentId: sid }, PT); check('امضای قرارداد', sg1.success && sg1.contract, sg1.message);
    if (sg1.contract && sg1.contract.base64) fs.writeFileSync(path.join(DATA, 'contract-signed.pdf'), Buffer.from(sg1.contract.base64, 'base64'));
    const ms2 = await call('/api/contracts/getMyContractsStatus', { studentId: sid }, PT); check('قرارداد امضاشده', ms2.contractSigned === true, ms2);
    const dl = await call('/api/contracts/downloadMyChildContractsPdf', { studentId: sid }, PT); check('دانلود قرارداد ولی', dl.success, dl.message);
    const co2 = await call('/api/contracts/getContractsOverview', {}, F); check('نمای قراردادها پس از امضا', co2.summary.fullySigned === 1, co2.summary);
    const mf = await call('/api/finance/getMyChildrenFinanceSummary', {}, PT); check('خلاصه مالی ولی', mf.success, mf);
    const mc = await call('/api/finance/getMyChildFinance', { studentId: sid }, PT); check('مالی فرزند', mc.success, mc);
    const mi = await call('/api/installments/getMyInstallmentSchedule', { studentId: sid }, PT); check('اقساط فرزند', mi.success, mi);
    const ps = await call('/api/payments/getPaymentSettings', {}, PT); check('تنظیمات پرداخت (بدون توکن برای ولی)', ps.success && ps.paypingApiToken === undefined, ps);
    const sv = await call('/api/payments/savePaymentSettings', { cardNumber: '6037991234567890', cardHolder: 'مؤسسه', bankName: 'ملی', paypingApiToken: 'tok' }, F); check('ذخیره تنظیمات پرداخت', sv.success, sv);
    const sub = await call('/api/payments/submitTuitionPayment', { studentId: sid, amount: 2000000, method: 'CardToCard', trackingRef: '123', receiptBase64: png, receiptMime: 'image/png' }, PT); check('ثبت درخواست پرداخت با رسید', sub.success, sub);
    const rq = await call('/api/payments/getPaymentRequestsForReview', {}, F); check('صف تایید', rq.success && (rq.pending || []).length >= 1, rq);
    const rid = rq.pending && rq.pending[0] && rq.pending[0].id;
    const rc = await call('/api/payments/getPaymentRequestReceipt', { requestId: rid }, F); check('رسید', rc.success && /^(data:|\/uploads\/)/.test(rc.url || ''), rc);
    const rv = await call('/api/payments/reviewPaymentRequest', { requestId: rid, decision: 'Approve' }, F); check('تایید درخواست', rv.success, rv);
    const det2 = await call('/api/finance/getStudentFinanceDetail', { studentId: sid }, F); check('مانده پس از تایید = ۶٬۰۰۰٬۰۰۰', Number(det2.balance) === 6000000, det2.balance);
    const pp = await call('/api/payments/createPaypingPaymentRequest', { studentId: sid, amount: 1000 }, PT); check('پی‌پینگ با توکنِ نامعتبر پیام خطا می‌دهد (نه کرش)', pp.success === false && !!pp.message, pp);
    const cbr = await fetch(`${BASE}/payping/callback?code=none&refid=1`); check('callback پی‌پینگ صفحه‌ی HTML', cbr.status === 200 && (await cbr.text()).includes('بازگشت'));

    console.log('— رضایت‌نامه');
    const cf = await call('/api/consentForms/createConsentForm', { title: 'اردو', bodyText: 'اجازه‌ی شرکت در اردو', scopeType: 'Class', scopeId: cls.id }, F); check('ساخت رضایت‌نامه', cf.success, cf);
    const lf = await call('/api/consentForms/listConsentForms', {}, F); const fid = lf.forms && lf.forms[0] && lf.forms[0].id; check('لیست رضایت‌نامه‌ها', !!fid, lf);
    const cs = await call('/api/consentForms/signConsentForm', { formId: fid, studentId: sid, parentNote: 'موافقم' }, PT); check('امضای رضایت‌نامه + PDF', cs.success && cs.pdf && cs.pdf.html, cs.message);
    const cp = await call('/api/consentForms/generateConsentSigningStatusPdf', { formId: fid }, F); check('PDF وضعیت امضاها', cp.success && cp.html, cp.message);
    if (cp.base64) fs.writeFileSync(path.join(DATA, 'consent-status.pdf'), Buffer.from(cp.base64, 'base64'));
    if (cs.pdf && cs.pdf.base64) fs.writeFileSync(path.join(DATA, 'consent.pdf'), Buffer.from(cs.pdf.base64, 'base64'));

    console.log('— معلم: گزارش رشد و PDF');
    const TT = await login(T, tch.credentials.password); check('ورود معلم', !!TT);
    await call('/api/systemSettings/saveSystemSettings', { dailyReportsEnabled: true, growthReportsEnabled: true }, F);
    const gr = await call('/api/growthReport/saveGrowthReport', { studentId: sid, form: { periodLabel: 'پاییز ۱۴۰۵', reportText: '<p>کودکی فعال و علاقه‌مند و پرانرژی در کلاس است.</p>', submit: true } }, TT);
    check('ثبت کارنامه', gr.success, gr);
    const rev = await call('/api/growthReport/getGrowthReportsForReview', {}, F); const rid2 = rev.pending && rev.pending[0] && rev.pending[0].id;
    check('صف بازبینی کارنامه', !!rid2, rev);
    if (rid2) {
      const rr = await call('/api/growthReport/reviewGrowthReport', { reportId: rid2, decision: 'Approve' }, F); check('تایید کارنامه', rr.success, rr);
      const gp2 = await call('/api/growthReport/generateGrowthReportPdfDirect', { reportId: rid2 }, PT); check('PDF کارنامه', gp2.success && gp2.html, gp2.message);
      if (gp2.base64) fs.writeFileSync(path.join(DATA, 'growth.pdf'), Buffer.from(gp2.base64, 'base64'));
      if (gp2.html) fs.writeFileSync(path.join(DATA, 'growth.html'), gp2.html);
    }

    console.log('— آپلودها و ابزارها');
    const up1 = await call('/api/uploads/uploadOwnProfilePhoto', { base64Data: png, mimeType: 'image/png' }, PT); check('عکس پروفایل خود', up1.success, up1);
    const up2 = await call('/api/uploads/uploadChildProfilePhoto', { studentId: sid, base64Data: png, mimeType: 'image/png' }, PT); check('عکس فرزند', up2.success, up2);
    const up3 = await call('/api/uploads/uploadChildProfilePhoto', { studentId: 'X-nope', base64Data: png, mimeType: 'image/png' }, PT); check('عکس فرزندِ دیگران رد می‌شود', !up3.success);
    const up4 = await call('/api/uploads/uploadNewsImage', { base64Data: png, mimeType: 'image/png' }, F); check('عکس خبر', up4.success, up4);
    const up5 = await call('/api/uploads/uploadNewsImage', { base64Data: png, mimeType: 'image/png' }, PT); check('عکس خبر برای ولی ممنوع', !up5.success);
    const ag = await call('/api/manager/getAttendanceForDateGrouped', { dateStr: '2026-09-20' }, F); check('حضور و غیاب گروهی', ag.success, ag);
    const dg = await call('/api/founder/findBrokenParentLinks', {}, F); check('اتصال‌های خراب', dg.success && dg.count === 0, dg);
    const dpa = await call('/api/founder/diagnoseParentAccount', { username: P }, F); check('عیب‌یابی ولی', dpa.success && dpa.lines.length > 5, dpa);
    const mt = await call('/api/founder/runMaintenance', {}, F); check('نگهداری', mt.success, mt);
    const mani = await fetch(`${BASE}/manifest.webmanifest`); check('مانیفست PWA', mani.ok);
    const noauth = await call('/api/finance/getFinanceOverview', {}); check('بدون توکن → ۴۰۱', noauth.__status === 401);
    const wrong = await call('/api/finance/getFinanceOverview', {}, PT); check('ولی به مالیِ مدیر دسترسی ندارد', wrong.__status === 403);
  } catch (e) {
    failed += 1; failures.push(`استثنا: ${e.stack}`); console.log('✗ استثنا', e.stack);
  }
  srv.kill();
  console.log(`\nنتیجه: ${passed} موفق، ${failed} ناموفق`);
  if (/TypeError|ReferenceError|unhandled|خطای پیش/i.test(log)) console.log('⚠️ لاگ سرور:\n', log.split('\n').slice(-25).join('\n'));
  console.log(`فایل‌های خروجی: ${DATA}`);
  process.exit(failed ? 1 : 0);
})();
