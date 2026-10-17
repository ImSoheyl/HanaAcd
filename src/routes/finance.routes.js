const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/finance.controller');
const center = require('../controllers/financeCenter.controller');

// نقشه‌ی مهاجرت: Finance.gs  →  اکثرِ مسیرها Manager/Founder، دو مسیرِ ولی (getMyChild*) فقط Parent

const router = express.Router();
router.use(requireAuth, requireRole('Founder', 'Manager', 'Parent'));
const adminOnly = requireRole('Founder', 'Manager');
const parentOnly = requireRole('Parent');

router.post('/addTuitionCharge', adminOnly, ctrl.addTuitionCharge);
router.post('/updateTuitionCharge', adminOnly, ctrl.updateTuitionCharge);
router.post('/deleteTuitionCharge', adminOnly, ctrl.deleteTuitionCharge);
router.post('/addPayment', adminOnly, ctrl.addPayment);
router.post('/updatePayment', adminOnly, ctrl.updatePayment);
router.post('/deletePayment', adminOnly, ctrl.deletePayment);
router.post('/getFinanceOverview', adminOnly, ctrl.getFinanceOverview);
router.post('/getStudentFinanceDetail', adminOnly, ctrl.getStudentFinanceDetail);
router.post('/addExpense', adminOnly, ctrl.addExpense);
router.post('/updateExpense', adminOnly, ctrl.updateExpense);
router.post('/deleteExpense', adminOnly, ctrl.deleteExpense);
router.post('/getExpensesList', adminOnly, ctrl.getExpensesList);
router.post('/addSalaryPayment', adminOnly, ctrl.addSalaryPayment);
router.post('/updateSalaryPayment', adminOnly, ctrl.updateSalaryPayment);
router.post('/deleteSalaryPayment', adminOnly, ctrl.deleteSalaryPayment);
router.post('/getSalariesList', adminOnly, ctrl.getSalariesList);
router.post('/getTeachersForSalaryForm', adminOnly, ctrl.getTeachersForSalaryForm);
router.post('/addOtherIncome', adminOnly, ctrl.addOtherIncome);
router.post('/updateOtherIncome', adminOnly, ctrl.updateOtherIncome);
router.post('/deleteOtherIncome', adminOnly, ctrl.deleteOtherIncome);
router.post('/getIncomeList', adminOnly, ctrl.getIncomeList);
router.post('/getAccountingReport', adminOnly, ctrl.getAccountingReport);

router.post('/getPayrollBoard', adminOnly, ctrl.getPayrollBoard);
router.post('/getDuesBoard', adminOnly, center.getDuesBoard);
router.post('/getTuitionBoard', adminOnly, center.getTuitionBoard);
router.post('/getStudentLedger', adminOnly, center.getStudentLedger);
router.post('/getFinanceDashboard', adminOnly, center.getFinanceDashboard);

router.post('/generateFinanceOverviewPdf', adminOnly, ctrl.generateFinanceOverviewPdf);
router.post('/generateStudentStatementPdf', adminOnly, ctrl.generateStudentStatementPdf);
router.post('/generateSalaryPayslipPdf', adminOnly, ctrl.generateSalaryPayslipPdf);

router.post('/getMyChildrenFinanceSummary', parentOnly, ctrl.getMyChildrenFinanceSummary);
router.post('/getMyChildFinance', parentOnly, ctrl.getMyChildFinance);

module.exports = router;
