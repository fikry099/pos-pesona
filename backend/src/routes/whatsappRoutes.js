const express = require('express');
const { verifyFonnteWebhook } = require('../middleware/fonnteWebhookAuth');
const { handleWebhook } = require('../controllers/whatsappController');

const router = express.Router();

router.post('/webhook', verifyFonnteWebhook, handleWebhook);

module.exports = router;
