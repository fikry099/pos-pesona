// src/routes/expenseRoutes.js
const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  createExpense,
  getAllExpenses,
  getFinancialTrend,
  getFinancialSummary
} = require('../controllers/expenseController');

router.use(authenticate, authorize('OWNER'));
router.post('/', createExpense);
router.get('/analytics/trend', getFinancialTrend);
router.get('/', getAllExpenses);
router.get('/summary', getFinancialSummary);

module.exports = router;