const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { getStockPrediction } = require('../controllers/stockPredictionController');

const router = express.Router();

router.get('/stock', authenticate, authorize('OWNER'), getStockPrediction);

module.exports = router;
