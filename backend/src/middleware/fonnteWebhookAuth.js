const crypto = require('crypto');

const verifyFonnteWebhook = (req, res, next) => {
  const expectedSecret = process.env.FONNTE_WEBHOOK_SECRET;
  if (!expectedSecret) {
    return res.status(503).json({
      success: false,
      message: 'Webhook Fonnte belum dikonfigurasi.',
    });
  }

  const receivedSecret = req.get('x-fonnte-secret') || req.query.secret;
  if (typeof receivedSecret !== 'string') {
    return res.status(401).json({ success: false, message: 'Webhook tidak terautentikasi.' });
  }

  const expected = Buffer.from(expectedSecret);
  const received = Buffer.from(receivedSecret);
  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
    return res.status(401).json({ success: false, message: 'Webhook tidak terautentikasi.' });
  }

  return next();
};

module.exports = { verifyFonnteWebhook };
