const prisma = require('../config/prisma');
const { generateDailyClosingBrief } = require('../services/llmService');
const { sendWhatsAppMessage, normalizeWhatsAppNumber } = require('../services/whatsappService');
const { getDailyBusinessContext } = require('../services/posContextService');
const { respondWithError } = require('../utils/httpError');

const sendDailyBrief = async (req, res) => {
  try {
    if (!process.env.OWNER_WHATSAPP) {
      throw new Error('OWNER_WHATSAPP belum dikonfigurasi.');
    }

    const contextData = await getDailyBusinessContext(prisma);
    const brief = await generateDailyClosingBrief(contextData);
    const ownerNumber = normalizeWhatsAppNumber(process.env.OWNER_WHATSAPP);
    await sendWhatsAppMessage(ownerNumber, brief);

    return res.json({ success: true, message: 'Ringkasan harian berhasil dikirim.' });
  } catch (error) {
    return respondWithError(res, error, 'sendDailyBrief');
  }
};

module.exports = { sendDailyBrief };
