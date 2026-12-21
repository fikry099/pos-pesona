// backend/src/routes/transactionRoutes.js
const express = require('express');
const router = express.Router();
const { authenticate, authorize, optionalAuthenticate } = require('../middleware/auth');
const {
  createTransaction,
  getAllTransactions,
  getPendingOrdersCount,
  getTransactionReceipt,
  getTransactionHistory,
  updateOrderStatus,
  approveOrder,
} = require('../controllers/transactionController');

// 1. Endpoint Checkout Transaksi (POS & Pre-Order Landing Page)
router.post('/checkout', optionalAuthenticate, createTransaction);

router.get('/pending-count', authenticate, authorize('KASIR'), getPendingOrdersCount);
router.get('/history', authenticate, authorize('KASIR'), getTransactionHistory);
router.get('/:id/receipt', authenticate, authorize('KASIR'), getTransactionReceipt);
router.get('/', authenticate, authorize('KASIR'), getAllTransactions);

router.patch('/:id/status', authenticate, authorize('KASIR'), updateOrderStatus);

router.patch('/:id/approve', authenticate, authorize('KASIR'), approveOrder);

module.exports = router;