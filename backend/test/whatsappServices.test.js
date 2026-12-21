const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeWhatsAppNumber } = require('../src/services/whatsappService');
const {
  buildDailyBusinessContext,
  getDailyBusinessContext,
  getWitaDayBounds,
} = require('../src/services/posContextService');
const {
  buildPublicMenu,
  limitWords,
  answerCustomerQuestion,
} = require('../src/services/llmService');
const { verifyFonnteWebhook } = require('../src/middleware/fonnteWebhookAuth');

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

  await getDailyBusinessContext(prisma, new Date('2026-12-21T16:00:00.000Z'));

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
