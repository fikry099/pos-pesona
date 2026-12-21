const prisma = require('../config/prisma');
const { normalizeWhatsAppNumber, sendWhatsAppMessage } = require('../services/whatsappService');
const {
  answerOwnerQuestion,
  answerCustomerQuestion,
  parseOwnerMessageIntent,
  parseOwnerPurchaseDetails,
  findIngredientMatches,
} = require('../services/llmService');
const { getOwnerQuestionContext } = require('../services/posContextService');
const { recordOwnerPurchase } = require('../services/ownerPurchaseService');
const { HttpError, respondWithError } = require('../utils/httpError');
const { normalizePurchaseQuantity } = require('../utils/ingredientInventory');

const PENDING_OWNER_ACTION_TTL_MS = 10 * 60 * 1000;
const MAX_PURCHASE_TOTAL_COST = 999_999_999_999;
const pendingOwnerActions = new Map();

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

const pruneExpiredPendingOwnerActions = (now = Date.now()) => {
  for (const [sender, action] of pendingOwnerActions) {
    if (action.expiresAt <= now) pendingOwnerActions.delete(sender);
  }
};

const getPendingOwnerAction = (sender, now = Date.now()) => {
  const action = pendingOwnerActions.get(sender);
  if (!action) return null;
  if (action.expiresAt <= now) {
    pendingOwnerActions.delete(sender);
    return null;
  }
  return action;
};

const storePendingOwnerAction = (sender, action, now = Date.now()) => {
  pendingOwnerActions.set(sender, {
    ...action,
    expiresAt: now + PENDING_OWNER_ACTION_TTL_MS,
  });
};

const isCancellationMessage = (message) => /\b(?:batal|cancel)\b/i.test(message);

const isValidPurchaseQuantity = (quantity) => (
  typeof quantity === 'number' && Number.isFinite(quantity) && quantity > 0
);

const isValidPurchaseTotal = (totalCost) => (
  Number.isSafeInteger(totalCost)
  && totalCost > 0
  && totalCost <= MAX_PURCHASE_TOTAL_COST
);

const resolvePurchaseIngredient = (intent, ingredients) => {
  const matches = findIngredientMatches(intent.ingredientName, ingredients);
  const ingredient = matches.length === 1 ? matches[0] : null;
  return {
    ...intent,
    ingredientName: ingredient?.name || intent.ingredientName || null,
    ingredientId: ingredient?.id || null,
    ingredientCandidates: matches.length > 1
      ? matches.map(({ id, name }) => ({ id, name }))
      : [],
  };
};

const mergeMissingPurchaseFields = (draft, extracted, ingredients) => {
  const current = resolvePurchaseIngredient(draft, ingredients);
  const merged = { ...current };

  if (!current.ingredientId && extracted.ingredientName) {
    merged.ingredientName = extracted.ingredientName;
  }
  if (!isValidPurchaseQuantity(current.quantity) && isValidPurchaseQuantity(extracted.quantity)) {
    merged.quantity = extracted.quantity;
  }
  if ((!current.unit || current.unit === 'INVALID') && extracted.unit) {
    merged.unit = extracted.unit;
  }
  if (!isValidPurchaseTotal(current.totalCost) && isValidPurchaseTotal(extracted.totalCost)) {
    merged.totalCost = extracted.totalCost;
  }
  if (!current.note && extracted.note) merged.note = extracted.note;

  return resolvePurchaseIngredient(merged, ingredients);
};

const inspectPurchaseDraft = (intent, ingredients) => {
  const resolvedIntent = resolvePurchaseIngredient(intent, ingredients);
  const missing = [];
  let unitIssue = null;
  let quantityIssue = null;

  if (!resolvedIntent.ingredientId) missing.push('ingredientName');
  if (!isValidPurchaseQuantity(resolvedIntent.quantity)) missing.push('quantity');
  if (!isValidPurchaseTotal(resolvedIntent.totalCost)) missing.push('totalCost');

  if (!resolvedIntent.unit || resolvedIntent.unit === 'INVALID') {
    missing.push('unit');
  } else if (resolvedIntent.ingredientId && isValidPurchaseQuantity(resolvedIntent.quantity)) {
    const ingredient = ingredients.find(({ id }) => id === resolvedIntent.ingredientId);
    try {
      normalizePurchaseQuantity(
        resolvedIntent.quantity,
        resolvedIntent.unit,
        ingredient.baseUnit,
      );
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      if (/satuan/i.test(error.message)) {
        unitIssue = error.message;
        resolvedIntent.unit = null;
        missing.push('unit');
      } else {
        quantityIssue = error.message;
        resolvedIntent.quantity = null;
        missing.push('quantity');
      }
    }
  }

  return { intent: resolvedIntent, missing, unitIssue, quantityIssue };
};

const buildPurchaseClarification = (state, ingredients) => {
  const { intent, missing, unitIssue, quantityIssue } = state;
  const lines = ['Saya belum menyimpan belanja ini. Agar stok bisa ditambahkan, mohon lengkapi:'];

  if (missing.includes('ingredientName')) {
    const matches = findIngredientMatches(intent.ingredientName, ingredients);
    if (matches.length > 1) {
      lines.push(`• Nama bahan masih ambigu. Pilih yang lebih spesifik: ${matches.map(({ name }) => name).join(', ')}.`);
    } else {
      lines.push(`• Nama bahan baku yang cocok dengan daftar${intent.ingredientName ? ` (belum cocok: "${intent.ingredientName}")` : ''}.`);
    }
  }
  if (missing.includes('quantity')) {
    lines.push(`• Jumlah/berat${quantityIssue ? ` (${quantityIssue})` : ''}, contoh: 3 kg atau 500 gram.`);
  }
  if (missing.includes('unit')) {
    lines.push(`• Satuan${unitIssue ? ` (${unitIssue})` : ''}, gunakan kg, gram, liter, ml, atau pcs.`);
  }
  if (missing.includes('totalCost')) {
    lines.push('• Total harga, contoh: 150rb.');
  }

  lines.push('Balas dengan detail yang kurang, atau ketik "batal" untuk membatalkan.');
  return lines.join('\n');
};

const createWebhookHandler = ({
  database = prisma,
  sendMessage = sendWhatsAppMessage,
  ownerQuestionAnswerer = answerOwnerQuestion,
  customerQuestionAnswerer = answerCustomerQuestion,
  ownerIntentParser = parseOwnerMessageIntent,
  ownerPurchaseDetailsParser = parseOwnerPurchaseDetails,
  ownerContextLoader = getOwnerQuestionContext,
  purchaseRecorder = recordOwnerPurchase,
  clock = Date.now,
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
    pruneExpiredPendingOwnerActions(clock());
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
      const pendingAction = getPendingOwnerAction(normalizedSender, clock());

      const continueOrCompletePurchase = async (intent, originalMessage) => {
        const state = inspectPurchaseDraft(intent, ingredients);
        if (state.missing.length > 0) {
          storePendingOwnerAction(normalizedSender, {
            type: 'RECORD_PURCHASE',
            intent: state.intent,
            originalMessage,
          }, clock());
          return buildPurchaseClarification(state, ingredients);
        }

        pendingOwnerActions.delete(normalizedSender);
        const purchase = await purchaseRecorder(database, state.intent, originalMessage);
        return formatPurchaseConfirmation(purchase);
      };

      if (pendingAction?.type === 'RECORD_PURCHASE') {
        if (isCancellationMessage(ownerMessage)) {
          pendingOwnerActions.delete(normalizedSender);
          reply = 'Draft belanja dibatalkan. Tidak ada data yang disimpan.';
        } else {
          const extracted = await ownerPurchaseDetailsParser(
            ownerMessage,
            ingredients,
            pendingAction.intent,
          );
          const mergedIntent = mergeMissingPurchaseFields(
            pendingAction.intent,
            extracted,
            ingredients,
          );
          const originalMessage = `${pendingAction.originalMessage}\n${ownerMessage}`;
          reply = await continueOrCompletePurchase(mergedIntent, originalMessage);
        }
      } else {
        const intent = await ownerIntentParser(ownerMessage, ingredients);

        if (intent.action === 'RECORD_PURCHASE') {
          reply = await continueOrCompletePurchase(intent, ownerMessage);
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
