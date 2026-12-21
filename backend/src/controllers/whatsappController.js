const prisma = require('../config/prisma');
const { normalizeWhatsAppNumber, sendWhatsAppMessage } = require('../services/whatsappService');
const {
  answerOwnerQuestion,
  answerCustomerQuestion,
  parseOwnerMessageIntent,
} = require('../services/llmService');
const { getOwnerQuestionContext } = require('../services/posContextService');
const { recordOwnerPurchase } = require('../services/ownerPurchaseService');
const { respondWithError } = require('../utils/httpError');

const formatPurchaseConfirmation = (result) => {
  const amount = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(result.totalCost);
  const lines = [
    '✅ Belanja berhasil dicatat.',
    `Item: ${result.ingredientName || 'Bahan baku'}`,
    `Total: ${amount}`,
    `No. pembelian: ${result.purchaseNo}`,
  ];

  if (result.stock) {
    lines.push(
      `Stok ditambah: ${result.stock.purchaseQuantity} ${result.stock.purchaseUnit}`,
      `Stok terbaru ${result.stock.ingredientName}: ${result.stock.currentStock} ${result.stock.baseUnit}`,
    );
  } else {
    lines.push(`Stok tidak berubah: ${result.stockIssue || 'jumlah atau bahan belum teridentifikasi.'}`);
  }

  return lines.join('\n');
};

const createWebhookHandler = ({
  database = prisma,
  sendMessage = sendWhatsAppMessage,
  ownerQuestionAnswerer = answerOwnerQuestion,
  customerQuestionAnswerer = answerCustomerQuestion,
  ownerIntentParser = parseOwnerMessageIntent,
  ownerContextLoader = getOwnerQuestionContext,
  purchaseRecorder = recordOwnerPurchase,
} = {}) => async (req, res) => {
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
      const ownerMessage = message.trim();
      const ingredients = await database.ingredient.findMany({
        where: { isArchived: false },
        select: { id: true, name: true, baseUnit: true },
        orderBy: { name: 'asc' },
      });
      const intent = await ownerIntentParser(ownerMessage, ingredients);

      if (intent.action === 'RECORD_PURCHASE') {
        if (!Number.isSafeInteger(intent.totalCost) || intent.totalCost <= 0) {
          reply = 'Berapa total belanja dalam rupiah? Contoh: "Beli cabai 1 kg total 50rb". Belum ada data yang disimpan.';
        } else {
          const purchase = await purchaseRecorder(database, intent, ownerMessage);
          reply = formatPurchaseConfirmation(purchase);
        }
      } else {
        const contextData = await ownerContextLoader(database);
        reply = await ownerQuestionAnswerer(ownerMessage, contextData);
      }
    } else {
      const menuList = await database.product.findMany({
        where: { deletedAt: null },
        select: { name: true, category: true, description: true, price: true, stock: true },
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      });
      reply = await customerQuestionAnswerer(message.trim(), menuList);
    }

    await sendMessage(normalizedSender, reply);
    return res.json({ success: true });
  } catch (error) {
    return respondWithError(res, error, 'whatsappWebhook');
  }
};

const handleWebhook = createWebhookHandler();

module.exports = { handleWebhook, createWebhookHandler, formatPurchaseConfirmation };
