const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeWhatsAppNumber } = require('../src/services/whatsappService');
const {
  buildDailyBusinessContext,
  buildPreOrderSummary,
  formatIndonesiaDateTime,
  getDailyBusinessContext,
  getOwnerQuestionContext,
  getWitaDayBounds,
} = require('../src/services/posContextService');
const {
  buildPublicMenu,
  limitWords,
  answerCustomerQuestion,
  normalizeOwnerMessageIntent,
  parseRupiahAmount,
} = require('../src/services/llmService');
const { verifyFonnteWebhook } = require('../src/middleware/fonnteWebhookAuth');
const { recordOwnerPurchase } = require('../src/services/ownerPurchaseService');
const {
  createWebhookHandler,
  findPendingPreOrders,
} = require('../src/controllers/whatsappController');

test('normalizes local Indonesian WhatsApp numbers before sending', () => {
  assert.equal(normalizeWhatsAppNumber('0812 3456-7890'), '6281234567890');
  assert.equal(normalizeWhatsAppNumber('+62 812-3456-7890'), '6281234567890');
  assert.throws(() => normalizeWhatsAppNumber('not-a-phone'), /tidak valid/);
});

test('uses WITA midnight boundaries independent of the server timezone', () => {
  const beforeMidnight = getWitaDayBounds(new Date('2026-12-21T15:59:59.000Z'));
  const atMidnight = getWitaDayBounds(new Date('2026-12-21T16:00:00.000Z'));

  assert.equal(beforeMidnight.start.toISOString(), '2026-12-20T16:00:00.000Z');
  assert.equal(beforeMidnight.end.toISOString(), '2026-12-21T16:00:00.000Z');
  assert.equal(atMidnight.start.toISOString(), '2026-12-21T16:00:00.000Z');
});

test('formats context date-times as readable Indonesia WIB timestamps', () => {
  assert.equal(
    formatIndonesiaDateTime(new Date('2026-12-21T19:38:29.902Z')),
    '22 Des 2026, 02.38 WIB',
  );
  assert.equal(formatIndonesiaDateTime(null), null);
});

test('aggregates completed sales and suggests ingredient restock below its minimum', () => {
  const context = buildDailyBusinessContext({
    transactions: [{
      totalAmount: 25000,
      details: [
        { qty: 2, subtotal: 20000, product: { name: 'Ayam Geprek' } },
        { qty: 1, subtotal: 5000, product: { name: 'Es Teh' } },
      ],
    }],
    products: [{ name: 'Ayam Geprek', price: 10000, stock: 4, category: 'Makanan' }],
    ingredients: [
      { name: 'Cabai', baseUnit: 'GRAM', stock: 50, minimumStock: 100 },
      { name: 'Garam', baseUnit: 'GRAM', stock: 100, minimumStock: 100 },
    ],
  });

  assert.equal(context.revenue, 25000);
  assert.equal(context.completedTransactionCount, 1);
  assert.deepEqual(context.bestSellingMenus[0], {
    name: 'Ayam Geprek',
    quantity: 2,
    revenue: 20000,
  });
  assert.deepEqual(context.lowStockIngredients, [{
    name: 'Cabai',
    unit: 'GRAM',
    currentStock: 50,
    minimumStock: 100,
    suggestedRestock: 50,
  }]);
});

test('queries only completed, non-cancelled transactions in the WITA business day', async () => {
  const calls = {};
  const prisma = {
    transaction: {
      findMany: async (args) => {
        calls.transactions = args;
        return [];
      },
    },
    product: {
      findMany: async (args) => {
        calls.products = args;
        return [];
      },
    },
    ingredient: {
      findMany: async (args) => {
        calls.ingredients = args;
        return [];
      },
    },
  };

  const context = await getDailyBusinessContext(
    prisma,
    new Date('2026-12-21T16:00:00.000Z'),
  );

  assert.deepEqual(calls.transactions.where, {
    createdAt: {
      gte: new Date('2026-12-21T16:00:00.000Z'),
      lt: new Date('2026-12-22T16:00:00.000Z'),
    },
    status: 'COMPLETED',
    paymentStatus: { not: 'CANCELLED' },
  });
  assert.deepEqual(calls.products.where, { deletedAt: null });
  assert.deepEqual(calls.ingredients.where, { isArchived: false });
  assert.equal(Object.hasOwn(context, 'preOrdersToday'), false);
});

test('owner question context queries today web pre-orders and includes their details', async () => {
  const calls = [];
  const preOrder = {
    invoiceNo: 'INV-20261221-PEND0001',
    customerName: 'Budi',
    customerPhone: '6281111111111',
    shippingType: 'DELIVERY',
    shippingAddress: 'Jl. Mawar 1',
    pickupTime: new Date('2026-12-21T12:00:00.000Z'),
    totalAmount: 20000,
    status: 'PENDING',
    paymentStatus: 'PENDING',
    createdAt: new Date('2026-12-21T10:00:00.000Z'),
    details: [{
      qty: 1,
      variantPiece: null,
      price: 20000,
      subtotal: 20000,
      product: { name: 'Ayam Geprek' },
    }],
  };
  const prisma = {
    transaction: {
      findMany: async (args) => {
        calls.push(args);
        return args.where.orderSource ? [preOrder] : [];
      },
    },
    product: { findMany: async () => [] },
    ingredient: { findMany: async () => [] },
  };

  const context = await getOwnerQuestionContext(
    prisma,
    new Date('2026-12-21T16:00:00.000Z'),
  );

  assert.deepEqual(calls[1].where, {
    orderSource: 'LANDING_PAGE',
    createdAt: {
      gte: new Date('2026-12-21T16:00:00.000Z'),
      lt: new Date('2026-12-22T16:00:00.000Z'),
    },
  });
  assert.equal(calls[1].select.customerPhone, true);
  assert.equal(calls[1].select.details.select.product.select.name, true);
  assert.equal(context.preOrdersToday.pendingApprovalCount, 1);
  assert.equal(context.preOrdersToday.orders[0].invoiceNo, preOrder.invoiceNo);
  assert.equal(context.preOrdersToday.orders[0].details[0].menu, 'Ayam Geprek');
  assert.equal(context.preOrdersToday.orders[0].pickupTime, '21 Des 2026, 19.00 WIB');
  assert.equal(context.preOrdersToday.orders[0].createdAt, '21 Des 2026, 17.00 WIB');
});

test('summarizes today web pre-orders and prioritizes those awaiting approval', () => {
  const summary = buildPreOrderSummary([
    {
      invoiceNo: 'INV-20261221-PAID0001',
      customerName: 'Siti',
      customerPhone: '6281234567890',
      shippingType: 'PICKUP',
      shippingAddress: 'Diambil di Toko',
      pickupTime: new Date('2026-12-21T11:00:00.000Z'),
      totalAmount: 30000,
      status: 'APPROVED',
      paymentStatus: 'PAID',
      createdAt: new Date('2026-12-21T09:00:00.000Z'),
      details: [{
        qty: 2,
        variantPiece: 'Dada',
        price: 15000,
        subtotal: 30000,
        product: { name: 'Nasi Ayam' },
      }],
    },
    {
      invoiceNo: 'INV-20261221-PEND0001',
      customerName: 'Budi',
      customerPhone: '6281111111111',
      shippingType: 'DELIVERY',
      shippingAddress: 'Jl. Mawar 1',
      pickupTime: new Date('2026-12-21T12:00:00.000Z'),
      totalAmount: 20000,
      status: 'PENDING',
      paymentStatus: 'PENDING',
      createdAt: new Date('2026-12-21T10:00:00.000Z'),
      details: [{
        qty: 1,
        variantPiece: null,
        price: 20000,
        subtotal: 20000,
        product: { name: 'Ayam Geprek' },
      }],
    },
  ]);

  assert.equal(summary.totalCount, 2);
  assert.equal(summary.pendingApprovalCount, 1);
  assert.equal(summary.orders[0].invoiceNo, 'INV-20261221-PEND0001');
  assert.equal(summary.orders[0].pickupTime, '21 Des 2026, 19.00 WIB');
  assert.equal(summary.orders[0].createdAt, '21 Des 2026, 17.00 WIB');
  assert.deepEqual(summary.orders[0].details, [{
    menu: 'Ayam Geprek',
    qty: 1,
    variantPiece: null,
    price: 20000,
    subtotal: 20000,
  }]);
  assert.equal(summary.orders[1].paymentStatus, 'PAID');
});

test('customer menu context excludes financial and inventory internals', () => {
  assert.deepEqual(buildPublicMenu([{
    name: 'Ayam Geprek',
    category: 'Makanan',
    description: 'Pedas',
    price: 12000,
    stock: 3,
    cogs: 4000,
    revenue: 90000,
  }]), [{
    name: 'Ayam Geprek',
    category: 'Makanan',
    description: 'Pedas',
    price: 12000,
    availability: 'tersedia',
  }]);
});

test('customer finance questions are refused without calling Gemini', async () => {
  const answer = await answerCustomerQuestion('Berapa omzet hari ini?', []);
  assert.equal(answer, 'Maaf, saya hanya bisa membantu informasi menu, harga, dan ketersediaan.');
});

test('normalizes purchase intent amounts such as 100rb and 50k', () => {
  const ingredients = [{ id: 'cabai-id', name: 'Cabai', baseUnit: 'GRAM' }];

  assert.equal(parseRupiahAmount('100rb'), 100000);
  assert.equal(parseRupiahAmount('50k'), 50000);
  assert.equal(parseRupiahAmount('Rp 1.250.000'), 1250000);
  assert.equal(parseRupiahAmount('tidak jelas'), null);
  assert.deepEqual(normalizeOwnerMessageIntent({
    action: 'RECORD_PURCHASE',
    ingredientName: 'cabai',
    ingredientId: 'untrusted-id',
    quantity: 1,
    unit: 'kg',
    totalCost: '50k',
    note: '',
  }, ingredients), {
    action: 'RECORD_PURCHASE',
    ingredientName: 'Cabai',
    ingredientId: 'cabai-id',
    quantity: 1,
    unit: 'KILOGRAM',
    totalCost: 50000,
    note: null,
  });

  assert.deepEqual(normalizeOwnerMessageIntent({
    action: 'RECORD_PURCHASE',
    ingredientName: 'ayam',
    ingredientId: null,
    quantity: 3,
    unit: 'kg',
    totalCost: 150000,
    note: null,
  }, [{ id: 'ayam-id', name: 'Ayam mentah', baseUnit: 'GRAM' }]), {
    action: 'RECORD_PURCHASE',
    ingredientName: 'Ayam mentah',
    ingredientId: 'ayam-id',
    quantity: 3,
    unit: 'KILOGRAM',
    totalCost: 150000,
    note: null,
  });

  const ambiguous = normalizeOwnerMessageIntent({
    action: 'RECORD_PURCHASE',
    ingredientName: 'ayam',
    ingredientId: 'untrusted-id',
    quantity: 3,
    unit: 'kg',
    totalCost: 150000,
    note: null,
  }, [
    { id: 'ayam-id', name: 'Ayam mentah', baseUnit: 'GRAM' },
    { id: 'ayam-fillet-id', name: 'Ayam fillet', baseUnit: 'GRAM' },
  ]);
  assert.equal(ambiguous.ingredientId, null);
  assert.deepEqual(ambiguous.ingredientCandidates.map(({ name }) => name), [
    'Ayam mentah',
    'Ayam fillet',
  ]);
});

test('normalizes pre-order approval intent and removes common customer greetings', () => {
  assert.deepEqual(normalizeOwnerMessageIntent({
    action: 'APPROVE_PREORDER',
    invoiceNo: ' inv-20261221-acaf2ec8 ',
    customerName: 'Pak Andi Wijaya',
  }), {
    action: 'APPROVE_PREORDER',
    invoiceNo: 'INV-20261221-ACAF2EC8',
    customerName: 'Andi Wijaya',
  });
  assert.deepEqual(normalizeOwnerMessageIntent({
    action: 'APPROVE_PREORDER',
    invoiceNo: null,
    customerName: 'Bu Siti Aminah',
  }), {
    action: 'APPROVE_PREORDER',
    invoiceNo: null,
    customerName: 'Siti Aminah',
  });
});

test('records purchase expense and converted ingredient stock atomically', async () => {
  const calls = {};
  const ingredient = {
    id: 'cabai-id',
    name: 'Cabai',
    baseUnit: 'GRAM',
    stock: 100,
    averageUnitCost: null,
    isArchived: false,
  };
  const tx = {
    ingredient: {
      findUnique: async ({ select }) => {
        if (select) return {
          name: ingredient.name,
          baseUnit: ingredient.baseUnit,
          stock: ingredient.stock,
        };
        return ingredient;
      },
      updateMany: async ({ data }) => {
        calls.ingredientUpdate = data;
        ingredient.stock = Number(data.stock);
        ingredient.averageUnitCost = Number(data.averageUnitCost);
        return { count: 1 };
      },
    },
    expense: {
      create: async ({ data }) => {
        calls.expense = data;
        return { id: 'expense-id' };
      },
    },
    ingredientPurchase: {
      create: async ({ data }) => {
        calls.purchase = data;
        return { id: 'purchase-id', purchaseNo: data.purchaseNo };
      },
    },
    ingredientMovement: {
      create: async ({ data }) => {
        calls.movement = data;
        return { id: 'movement-id' };
      },
    },
  };
  const prisma = { $transaction: async (callback) => callback(tx) };

  const result = await recordOwnerPurchase(prisma, {
    action: 'RECORD_PURCHASE',
    ingredientId: 'cabai-id',
    ingredientName: 'Cabai',
    quantity: 1,
    unit: 'KILOGRAM',
    totalCost: 50000,
    note: null,
  }, 'Beli cabai 1 kg harga 50rb');

  assert.equal(calls.expense.amount, 50000);
  assert.equal(Number(calls.purchase.items.create[0].baseQuantity), 1000);
  assert.equal(calls.movement.type, 'PURCHASE');
  assert.equal(Number(calls.movement.quantity), 1000);
  assert.equal(result.stock.currentStock, 1100);
  assert.equal(result.stock.baseUnit, 'GRAM');
});

test('records clear purchase cost without changing stock when quantity is missing', async () => {
  const calls = {};
  const tx = {
    ingredient: {
      findUnique: async () => ({
        id: 'ayam-id',
        name: 'Ayam',
        baseUnit: 'GRAM',
        stock: 1000,
        averageUnitCost: 20,
        isArchived: false,
      }),
    },
    expense: {
      create: async ({ data }) => {
        calls.expense = data;
        return { id: 'expense-id' };
      },
    },
    ingredientPurchase: {
      create: async ({ data }) => {
        calls.purchase = data;
        return { id: 'purchase-id', purchaseNo: data.purchaseNo };
      },
    },
  };
  const prisma = { $transaction: async (callback) => callback(tx) };

  const result = await recordOwnerPurchase(prisma, {
    action: 'RECORD_PURCHASE',
    ingredientId: 'ayam-id',
    ingredientName: 'Ayam',
    quantity: null,
    unit: null,
    totalCost: 100000,
    note: null,
  }, 'Saya belanja ayam totalnya 100rb');

  assert.equal(calls.expense.amount, 100000);
  assert.equal(calls.purchase.totalCost.toString(), '100000');
  assert.equal(Object.prototype.hasOwnProperty.call(calls.purchase, 'items'), false);
  assert.equal(result.stock, null);
  assert.match(result.stockIssue, /Jumlah pembelian tidak disebutkan/);
});

test('customer webhook cannot invoke owner parsing or purchase writes', async () => {
  const previousOwner = process.env.OWNER_WHATSAPP;
  process.env.OWNER_WHATSAPP = '6281111111111';
  let purchaseRecorderCalled = false;
  let ownerParserCalled = false;
  let dailyContextLoaderCalled = false;
  let approvalTransactionCalled = false;
  let messageSent;
  const handler = createWebhookHandler({
    database: {
      product: { findMany: async () => [{ name: 'Ayam', price: 10000, stock: 2 }] },
      ingredient: { findMany: async () => { throw new Error('customer accessed ingredients'); } },
      transaction: { findMany: async () => { throw new Error('customer accessed transactions'); } },
      $transaction: async () => {
        approvalTransactionCalled = true;
        throw new Error('customer attempted transaction write');
      },
    },
    customerQuestionAnswerer: async () => 'Menu Ayam tersedia.',
    ownerIntentParser: async () => {
      ownerParserCalled = true;
      return {
        action: 'APPROVE_PREORDER',
        invoiceNo: 'INV-20261221-ACAF2EC8',
        customerName: 'Andi Wijaya',
      };
    },
    purchaseRecorder: async () => { purchaseRecorderCalled = true; },
    ownerContextLoader: async () => { dailyContextLoaderCalled = true; },
    sendMessage: async (target, message) => { messageSent = { target, message }; },
  });
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await handler({
    body: { sender: '6282222222222', message: 'Saya beli stok ayam 10 kg 500rb' },
  }, response);

  if (previousOwner === undefined) delete process.env.OWNER_WHATSAPP;
  else process.env.OWNER_WHATSAPP = previousOwner;

  assert.equal(ownerParserCalled, false);
  assert.equal(purchaseRecorderCalled, false);
  assert.equal(dailyContextLoaderCalled, false);
  assert.equal(approvalTransactionCalled, false);
  assert.deepEqual(messageSent, { target: '6282222222222', message: 'Menu Ayam tersedia.' });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { success: true });
});

test('owner query receives daily pre-order context while customer flow remains separate', async () => {
  const previousOwner = process.env.OWNER_WHATSAPP;
  process.env.OWNER_WHATSAPP = '6281111111111';
  const contextData = {
    preOrdersToday: {
      totalCount: 1,
      pendingApprovalCount: 1,
      orders: [{ invoiceNo: 'INV-1', status: 'PENDING' }],
    },
  };
  let answerContext;
  const handler = createWebhookHandler({
    database: { ingredient: { findMany: async () => [] } },
    ownerIntentParser: async () => ({ action: 'QUERY' }),
    ownerContextLoader: async () => contextData,
    ownerQuestionAnswerer: async (_question, context) => {
      answerContext = context;
      return 'Ada satu pesanan menunggu persetujuan.';
    },
    sendMessage: async () => {},
  });
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  try {
    await handler({
      body: { sender: '6281111111111', message: 'Pesanan preorder hari ini apakah ada?' },
    }, response);
  } finally {
    if (previousOwner === undefined) delete process.env.OWNER_WHATSAPP;
    else process.env.OWNER_WHATSAPP = previousOwner;
  }

  assert.equal(answerContext, contextData);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { success: true });
});

test('owner approves a single pending pre-order by exact invoice atomically', async () => {
  const previousOwner = process.env.OWNER_WHATSAPP;
  process.env.OWNER_WHATSAPP = '6281111111111';
  const order = {
    id: 'order-andi',
    invoiceNo: 'INV-20261221-ACAF2EC8',
    customerName: 'Andi Wijaya',
    totalAmount: 39000,
  };
  const calls = {};
  let findUniqueCount = 0;
  const tx = {
    transaction: {
      findUnique: async () => {
        findUniqueCount += 1;
        return findUniqueCount === 1
          ? { id: order.id, orderSource: 'LANDING_PAGE', status: 'PENDING' }
          : { ...order, status: 'APPROVED', paymentStatus: 'PAID' };
      },
      updateMany: async (args) => {
        calls.update = args;
        return { count: 1 };
      },
    },
  };
  const handler = createWebhookHandler({
    database: {
      ingredient: { findMany: async () => [] },
      transaction: {
        findMany: async (args) => {
          calls.search = args;
          return [order];
        },
      },
      $transaction: async (callback) => callback(tx),
    },
    ownerIntentParser: async () => ({
      action: 'APPROVE_PREORDER',
      invoiceNo: order.invoiceNo,
      customerName: 'Nama yang tidak cocok',
    }),
    sendMessage: async (target, message) => {
      calls.message = { target, message };
    },
  });
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  try {
    await handler({
      body: { sender: '6281111111111', message: `ACC ${order.invoiceNo}` },
    }, response);
  } finally {
    if (previousOwner === undefined) delete process.env.OWNER_WHATSAPP;
    else process.env.OWNER_WHATSAPP = previousOwner;
  }

  assert.deepEqual(calls.search.where, {
    orderSource: 'LANDING_PAGE',
    status: 'PENDING',
    invoiceNo: order.invoiceNo,
  });
  assert.deepEqual(calls.update, {
    where: { id: order.id, orderSource: 'LANDING_PAGE', status: 'PENDING' },
    data: { status: 'APPROVED', paymentStatus: 'PAID' },
  });
  assert.equal(calls.message.target, '6281111111111');
  assert.match(calls.message.message, /Andi Wijaya/);
  assert.match(calls.message.message, new RegExp(order.invoiceNo));
  assert.match(calls.message.message, /Rp\s?39\.000/);
  assert.deepEqual(response.body, { success: true });
});

test('matches pending pre-orders by customer name without case sensitivity', async () => {
  const pendingOrders = [
    { id: 'order-1', invoiceNo: 'INV-1', customerName: 'Andi Wijaya' },
    { id: 'order-2', invoiceNo: 'INV-2', customerName: 'Siti Aminah' },
  ];
  let query;
  const matches = await findPendingPreOrders({
    transaction: {
      findMany: async (args) => {
        query = args;
        return pendingOrders;
      },
    },
  }, {
    invoiceNo: null,
    customerName: 'andi',
  });

  assert.deepEqual(query.where, { orderSource: 'LANDING_PAGE', status: 'PENDING' });
  assert.deepEqual(matches.map((order) => order.invoiceNo), ['INV-1']);
});

test('owner name approval asks for invoice when multiple pending pre-orders match', async () => {
  const previousOwner = process.env.OWNER_WHATSAPP;
  process.env.OWNER_WHATSAPP = '6281111111111';
  let writeAttempted = false;
  let messageSent;
  const orders = [
    { id: 'order-1', invoiceNo: 'INV-20261221-AAAA1111', customerName: 'Andi Wijaya', totalAmount: 39000 },
    { id: 'order-2', invoiceNo: 'INV-20261221-BBBB2222', customerName: 'Andi Pratama', totalAmount: 25000 },
  ];
  const handler = createWebhookHandler({
    database: {
      ingredient: { findMany: async () => [] },
      transaction: { findMany: async () => orders },
      $transaction: async () => {
        writeAttempted = true;
        throw new Error('ambiguous orders must not be approved');
      },
    },
    ownerIntentParser: async () => ({
      action: 'APPROVE_PREORDER',
      invoiceNo: null,
      customerName: 'Andi',
    }),
    sendMessage: async (_target, message) => { messageSent = message; },
  });
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  try {
    await handler({
      body: { sender: '6281111111111', message: 'Preorder atas nama Andi disetujui ya' },
    }, response);
  } finally {
    if (previousOwner === undefined) delete process.env.OWNER_WHATSAPP;
    else process.env.OWNER_WHATSAPP = previousOwner;
  }

  assert.equal(writeAttempted, false);
  assert.match(messageSent, /INV-20261221-AAAA1111/);
  assert.match(messageSent, /INV-20261221-BBBB2222/);
  assert.match(messageSent, /ACC <nomor invoice>/);
  assert.deepEqual(response.body, { success: true });
});

test('owner approval for an unknown or no-longer-pending pre-order makes no changes', async () => {
  const previousOwner = process.env.OWNER_WHATSAPP;
  process.env.OWNER_WHATSAPP = '6281111111111';
  let writeAttempted = false;
  let messageSent;
  const handler = createWebhookHandler({
    database: {
      ingredient: { findMany: async () => [] },
      transaction: { findMany: async () => [] },
      $transaction: async () => { writeAttempted = true; },
    },
    ownerIntentParser: async () => ({
      action: 'APPROVE_PREORDER',
      invoiceNo: 'INV-20261221-UNKNOWN1',
      customerName: null,
    }),
    sendMessage: async (_target, message) => { messageSent = message; },
  });
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  try {
    await handler({
      body: { sender: '6281111111111', message: 'ACC INV-20261221-UNKNOWN1' },
    }, response);
  } finally {
    if (previousOwner === undefined) delete process.env.OWNER_WHATSAPP;
    else process.env.OWNER_WHATSAPP = previousOwner;
  }

  assert.equal(writeAttempted, false);
  assert.match(messageSent, /tidak ditemukan atau sudah tidak berstatus PENDING/);
  assert.deepEqual(response.body, { success: true });
});

test('owner purchase missing weight asks for details and saves only after the reply completes the draft', async () => {
  const previousOwner = process.env.OWNER_WHATSAPP;
  const ownerNumber = '6281111111122';
  process.env.OWNER_WHATSAPP = ownerNumber;
  const ingredients = [{
    id: 'ayam-id',
    name: 'Ayam mentah',
    baseUnit: 'GRAM',
  }];
  const calls = { ownerParse: 0, purchaseParse: 0, purchases: [], messages: [] };
  const handler = createWebhookHandler({
    database: { ingredient: { findMany: async () => ingredients } },
    ownerIntentParser: async () => {
      calls.ownerParse += 1;
      return {
        action: 'RECORD_PURCHASE',
        ingredientName: 'ayam',
        ingredientId: null,
        quantity: null,
        unit: null,
        totalCost: 100000,
        note: null,
      };
    },
    ownerPurchaseDetailsParser: async (message, activeIngredients, draft) => {
      calls.purchaseParse += 1;
      assert.equal(message, '3 kg');
      assert.deepEqual(activeIngredients, ingredients);
      assert.equal(draft.quantity, null);
      return {
        action: 'RECORD_PURCHASE',
        ingredientName: null,
        ingredientId: null,
        quantity: 3,
        unit: 'KILOGRAM',
        totalCost: null,
        note: null,
      };
    },
    purchaseRecorder: async (_database, intent, originalMessage) => {
      calls.purchases.push({ intent, originalMessage });
      return {
        totalCost: intent.totalCost,
        purchaseNo: 'PB-TEST-1',
        ingredientName: intent.ingredientName,
        stock: {
          purchaseQuantity: intent.quantity,
          purchaseUnit: intent.unit,
          currentStock: 4000,
          baseUnit: 'GRAM',
          ingredientName: intent.ingredientName,
        },
      };
    },
    sendMessage: async (target, message) => {
      calls.messages.push({ target, message });
    },
  });
  const makeResponse = () => ({
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  });

  try {
    await handler({
      body: { sender: ownerNumber, message: 'Saya belanja ayam totalnya 100rb' },
    }, makeResponse());

    assert.equal(calls.purchases.length, 0);
    assert.match(calls.messages[0].message, /Jumlah\/berat/);
    assert.match(calls.messages[0].message, /satuan/i);
    assert.match(calls.messages[0].message, /batal/);

    const response = makeResponse();
    await handler({
      body: { sender: ownerNumber, message: '3 kg' },
    }, response);

    assert.equal(calls.ownerParse, 1);
    assert.equal(calls.purchaseParse, 1);
    assert.equal(calls.purchases.length, 1);
    assert.equal(calls.purchases[0].intent.ingredientId, 'ayam-id');
    assert.equal(calls.purchases[0].intent.ingredientName, 'Ayam mentah');
    assert.equal(calls.purchases[0].intent.quantity, 3);
    assert.equal(calls.purchases[0].intent.unit, 'KILOGRAM');
    assert.equal(calls.purchases[0].intent.totalCost, 100000);
    assert.match(calls.purchases[0].originalMessage, /3 kg/);
    assert.match(calls.messages[1].message, /Belanja berhasil dicatat/);
    assert.equal(response.body.success, true);
  } finally {
    if (previousOwner === undefined) delete process.env.OWNER_WHATSAPP;
    else process.env.OWNER_WHATSAPP = previousOwner;
  }
});

test('owner can cancel a pending purchase draft without writing to the database', async () => {
  const previousOwner = process.env.OWNER_WHATSAPP;
  const ownerNumber = '6281111111133';
  process.env.OWNER_WHATSAPP = ownerNumber;
  let ownerParserCalls = 0;
  let purchaseRecorderCalled = false;
  let purchaseDetailsParserCalled = false;
  const messages = [];
  const handler = createWebhookHandler({
    database: {
      ingredient: {
        findMany: async () => [{ id: 'oil-id', name: 'Minyak Goreng', baseUnit: 'MILLILITER' }],
      },
    },
    ownerIntentParser: async () => {
      ownerParserCalls += 1;
      return ownerParserCalls === 1
        ? {
          action: 'RECORD_PURCHASE',
          ingredientName: 'minyak goreng',
          ingredientId: null,
          quantity: 2,
          unit: 'LITER',
          totalCost: null,
          note: null,
        }
        : { action: 'QUERY' };
    },
    ownerPurchaseDetailsParser: async () => {
      purchaseDetailsParserCalled = true;
      return {};
    },
    ownerContextLoader: async () => ({}),
    ownerQuestionAnswerer: async () => 'Pesan baru diproses sebagai pertanyaan.',
    purchaseRecorder: async () => { purchaseRecorderCalled = true; },
    sendMessage: async (_target, message) => { messages.push(message); },
  });
  const makeResponse = () => ({
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  });

  try {
    await handler({
      body: { sender: ownerNumber, message: 'Beli minyak goreng 2 liter' },
    }, makeResponse());
    assert.match(messages[0], /Total harga/);

    const response = makeResponse();
    await handler({
      body: { sender: ownerNumber, message: 'batal' },
    }, response);

    assert.equal(purchaseRecorderCalled, false);
    assert.equal(purchaseDetailsParserCalled, false);
    assert.match(messages[1], /dibatalkan/);
    assert.match(messages[1], /Tidak ada data yang disimpan/);
    assert.equal(response.body.success, true);

    await handler({
      body: { sender: ownerNumber, message: 'Berapa omzet hari ini?' },
    }, makeResponse());
    assert.equal(ownerParserCalls, 2);
    assert.equal(messages[2], 'Pesan baru diproses sebagai pertanyaan.');
  } finally {
    if (previousOwner === undefined) delete process.env.OWNER_WHATSAPP;
    else process.env.OWNER_WHATSAPP = previousOwner;
  }
});

test('owner purchase drafts expire after ten minutes', async () => {
  const previousOwner = process.env.OWNER_WHATSAPP;
  const ownerNumber = '6281111111155';
  process.env.OWNER_WHATSAPP = ownerNumber;
  let now = 1_000_000;
  let ownerParserCalls = 0;
  let detailsParserCalls = 0;
  let purchaseRecorderCalled = false;
  const messages = [];
  const handler = createWebhookHandler({
    database: { ingredient: { findMany: async () => [] } },
    ownerIntentParser: async () => {
      ownerParserCalls += 1;
      return ownerParserCalls === 1
        ? {
          action: 'RECORD_PURCHASE',
          ingredientName: 'Cabai',
          ingredientId: null,
          quantity: null,
          unit: null,
          totalCost: 50000,
          note: null,
        }
        : { action: 'QUERY' };
    },
    ownerPurchaseDetailsParser: async () => {
      detailsParserCalls += 1;
      return {};
    },
    ownerContextLoader: async () => ({}),
    ownerQuestionAnswerer: async () => 'Jawaban query baru.',
    purchaseRecorder: async () => { purchaseRecorderCalled = true; },
    sendMessage: async (_target, message) => { messages.push(message); },
    clock: () => now,
  });
  const makeResponse = () => ({
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  });

  try {
    await handler({
      body: { sender: ownerNumber, message: 'Saya beli cabai total 50rb' },
    }, makeResponse());
    now += 10 * 60 * 1000;
    await handler({
      body: { sender: ownerNumber, message: '3 kg' },
    }, makeResponse());
  } finally {
    if (previousOwner === undefined) delete process.env.OWNER_WHATSAPP;
    else process.env.OWNER_WHATSAPP = previousOwner;
  }

  assert.equal(ownerParserCalls, 2);
  assert.equal(detailsParserCalls, 0);
  assert.equal(purchaseRecorderCalled, false);
  assert.equal(messages[1], 'Jawaban query baru.');
});

test('ambiguous ingredient aliases ask owner to choose without recording a purchase', async () => {
  const previousOwner = process.env.OWNER_WHATSAPP;
  const ownerNumber = '6281111111144';
  process.env.OWNER_WHATSAPP = ownerNumber;
  let purchaseRecorderCalled = false;
  let messageSent;
  const handler = createWebhookHandler({
    database: {
      ingredient: {
        findMany: async () => [
          { id: 'chicken-a', name: 'Ayam Mentah', baseUnit: 'GRAM' },
          { id: 'chicken-b', name: 'Ayam Fillet', baseUnit: 'GRAM' },
        ],
      },
    },
    ownerIntentParser: async () => ({
      action: 'RECORD_PURCHASE',
      ingredientName: 'ayam',
      ingredientId: null,
      quantity: 2,
      unit: 'KILOGRAM',
      totalCost: 100000,
      note: null,
    }),
    purchaseRecorder: async () => { purchaseRecorderCalled = true; },
    sendMessage: async (_target, message) => { messageSent = message; },
  });
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  try {
    await handler({
      body: { sender: ownerNumber, message: 'Beli ayam 2 kg total 100rb' },
    }, response);
  } finally {
    if (previousOwner === undefined) delete process.env.OWNER_WHATSAPP;
    else process.env.OWNER_WHATSAPP = previousOwner;
  }

  assert.equal(purchaseRecorderCalled, false);
  assert.match(messageSent, /Ayam Mentah/);
  assert.match(messageSent, /Ayam Fillet/);
  assert.match(messageSent, /Nama bahan masih ambigu/);
});

test('Fonnte webhook requires a matching shared secret', () => {
  const previousSecret = process.env.FONNTE_WEBHOOK_SECRET;
  process.env.FONNTE_WEBHOOK_SECRET = 'test-secret';

  const createResponse = () => ({
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  });
  let nextCalled = false;
  const unauthorizedResponse = createResponse();
  verifyFonnteWebhook({
    get: () => undefined,
    query: { secret: 'wrong-secret' },
  }, unauthorizedResponse, () => { nextCalled = true; });

  const authorizedResponse = createResponse();
  verifyFonnteWebhook({
    get: () => 'test-secret',
    query: {},
  }, authorizedResponse, () => { nextCalled = true; });

  if (previousSecret === undefined) delete process.env.FONNTE_WEBHOOK_SECRET;
  else process.env.FONNTE_WEBHOOK_SECRET = previousSecret;

  assert.equal(unauthorizedResponse.statusCode, 401);
  assert.equal(nextCalled, true);
  assert.equal(authorizedResponse.statusCode, null);
});

test('caps daily brief to the requested word limit', () => {
  assert.equal(limitWords('satu dua tiga empat', 3), 'satu dua tiga');
});
