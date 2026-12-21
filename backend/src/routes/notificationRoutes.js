const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { sendDailyBrief } = require('../controllers/notificationController');

const router = express.Router();

router.post('/daily-brief', authenticate, authorize('OWNER'), sendDailyBrief);

module.exports = router;
