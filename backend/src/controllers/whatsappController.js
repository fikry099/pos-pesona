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

const normalizeNameForSearch = (name) => name
  .normalize('NFKC')
  .trim()
  .replace(/\s+/g, ' ')
  .toLocaleLowerCase('id-ID');

const findPendingPreOrders = async (database, intent) => {
  const where = {
    orderSource: 'LANDING_PAGE',
    status: 'PENDING',
  };
  if (intent.invoiceNo) where.invoiceNo = intent.invoiceNo;

  const candidates = await database.transaction.findMany({
    where,
    select: {
      id: true,
      invoiceNo: true,
      customerName: true,
      totalAmount: true,
    },
    orderBy: { createdAt: 'asc' },
  });

  if (intent.invoiceNo) return candidates;
  if (!intent.customerName) return [];

  const searchName = normalizeNameForSearch(intent.customerName);
  return candidates.filter((candidate) => (
    typeof candidate.customerName === 'string'
    && normalizeNameForSearch(candidate.customerName).includes(searchName)
  ));
};

const approvePendingPreOrder = async (database, id) => database.$transaction(async (tx) => {
  const current = await tx.transaction.findUnique({ where: { id } });
  if (!current || current.orderSource !== 'LANDING_PAGE' || current.status !== 'PENDING') {
    return null;
  }

  const result = await tx.transaction.updateMany({
    where: { id, orderSource: 'LANDING_PAGE', status: 'PENDING' },
    data: { status: 'APPROVED', paymentStatus: 'PAID' },
  });
  if (result.count !== 1) return null;

  return tx.transaction.findUnique({ where: { id } });
});

const formatPreOrderApproval = (order) => {
  const total = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(order.totalAmount);

  return [
    '✅ Pre-order berhasil disetujui.',
    `Pelanggan: ${order.customerName || '-'}`,
    `Invoice: ${order.invoiceNo}`,
    `Total: ${total}`,
  ].join('\n');
};

const formatAmbiguousPreOrders = (customerName, orders) => [
  `Ada beberapa pre-order pending atas nama yang cocok dengan "${customerName}". Pilih dengan nomor invoice:`,
  ...orders.slice(0, 5).map((order) => `• ${order.customerName || '-'} — ${order.invoiceNo}`),
  ...(orders.length > 5 ? [`dan ${orders.length - 5} pesanan lainnya`] : []),
  'Kirim: ACC <nomor invoice>',
].join('\n');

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
      } else if (intent.action === 'APPROVE_PREORDER') {
        if (!intent.invoiceNo && !intent.customerName) {
          reply = 'Sebutkan nomor invoice atau nama pelanggan yang ingin disetujui. Contoh: "ACC INV-20261221-ACAF2EC8".';
        } else {
          const matches = await findPendingPreOrders(database, intent);
          if (matches.length === 0) {
            reply = 'Pre-order tidak ditemukan atau sudah tidak berstatus PENDING.';
          } else if (matches.length > 1) {
            reply = formatAmbiguousPreOrders(intent.customerName || 'tersebut', matches);
          } else {
            const approvedOrder = await approvePendingPreOrder(database, matches[0].id);
            reply = approvedOrder
              ? formatPreOrderApproval(approvedOrder)
              : 'Pre-order sudah berubah status atau tidak lagi PENDING. Tidak ada perubahan yang dilakukan.';
          }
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

module.exports = {
  handleWebhook,
  createWebhookHandler,
  formatPurchaseConfirmation,
  findPendingPreOrders,
};
