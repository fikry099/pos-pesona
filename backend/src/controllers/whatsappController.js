const prisma = require('../config/prisma');
const { normalizeWhatsAppNumber, sendWhatsAppMessage } = require('../services/whatsappService');
const { answerOwnerQuestion, answerCustomerQuestion } = require('../services/llmService');
const { getDailyBusinessContext } = require('../services/posContextService');
const { respondWithError } = require('../utils/httpError');

const handleWebhook = async (req, res) => {
  try {
    const { sender, message } = req.body || {};
    if (
      typeof sender !== 'string' ||
      typeof message !== 'string' ||
      !message.trim() ||
      message.length > 2000
    ) {
      return res.status(400).json({ success: false, message: 'Payload webhook tidak valid.' });
    }

    const normalizedSender = normalizeWhatsAppNumber(sender);
    const ownerNumber = process.env.OWNER_WHATSAPP
      ? normalizeWhatsAppNumber(process.env.OWNER_WHATSAPP)
      : null;
    let reply;

    if (ownerNumber && normalizedSender === ownerNumber) {
      const contextData = await getDailyBusinessContext(prisma);
      reply = await answerOwnerQuestion(message.trim(), contextData);
    } else {
      const menuList = await prisma.product.findMany({
        where: { deletedAt: null },
        select: { name: true, category: true, description: true, price: true, stock: true },
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      });
      reply = await answerCustomerQuestion(message.trim(), menuList);
    }

    await sendWhatsAppMessage(normalizedSender, reply);
    return res.json({ success: true });
  } catch (error) {
    return respondWithError(res, error, 'whatsappWebhook');
  }
};

module.exports = { handleWebhook };
