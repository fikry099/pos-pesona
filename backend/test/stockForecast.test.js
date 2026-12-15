const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createStockForecast,
  getBusinessDateKey,
} = require('../src/utils/stockForecast');

const shiftDay = (dateKey, quantity) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + quantity);
  return date.toISOString().slice(0, 10);
};

const transactionAtNoonWita = (dateKey, status, qty) => ({
  createdAt: new Date(`${dateKey}T04:00:00.000Z`),
  status,
  details: [{ productId: 'product-1', qty }],
});

const product = {
  id: 'product-1',
  name: 'Ayam Geprek',
  category: 'Menu',
  imageUrl: null,
  stock: 1,
  createdAt: new Date('2024-01-01T00:00:00.000Z'),
};

test('business date grouping uses WITA rather than UTC', () => {
  assert.equal(getBusinessDateKey(new Date('2025-01-01T17:00:00.000Z')), '2025-01-02');
});

test('regression learns confirmed daily menu demand and ignores pending or cancelled orders', () => {
  const now = new Date('2025-03-31T12:00:00.000Z');
  const todayKey = '2025-03-31';
  const transactions = [];

  for (let offset = 89; offset >= 0; offset -= 1) {
    const status = ['APPROVED', 'PROCESSING', 'COMPLETED'][offset % 3];
    transactions.push(transactionAtNoonWita(shiftDay(todayKey, -offset), status, 2));
  }

  transactions.push(
    transactionAtNoonWita(todayKey, 'PENDING', 50),
    transactionAtNoonWita(todayKey, 'CANCELLED', 50),
  );

  const result = createStockForecast({ products: [product], transactions, now });
  const [prediction] = result.items;

  assert.equal(result.horizonDays, 1);
  assert.equal(result.targetDate, '2025-04-01');
  assert.equal(prediction.model, 'RIDGE_REGRESSION');
  assert.equal(prediction.salesDays, 90);
  assert.ok(Math.abs(prediction.predictedDemandTomorrow - 2) < 0.2);
  assert.equal(prediction.projectedStockTomorrow, 0);
  assert.ok(prediction.recommendedRestockQtyTomorrow > 0);
  assert.equal(
    prediction.recommendedRestockQtyTomorrow,
    Math.max(0, Math.ceil(prediction.predictedDemandTomorrow - product.stock)),
  );
});

test('short history uses a labeled moving-average fallback', () => {
  const now = new Date('2025-03-31T12:00:00.000Z');
  const transactions = [
    transactionAtNoonWita('2025-03-20', 'COMPLETED', 2),
    transactionAtNoonWita('2025-03-25', 'COMPLETED', 2),
    transactionAtNoonWita('2025-03-30', 'COMPLETED', 2),
  ];

  const result = createStockForecast({ products: [product], transactions, now });
  const [prediction] = result.items;

  assert.equal(prediction.model, 'MOVING_AVERAGE');
  assert.ok(Math.abs(prediction.predictedDemandTomorrow - (6 / 14)) < 0.01);
});

test('no sales history returns an explicit insufficient-history result', () => {
  const result = createStockForecast({
    products: [product],
    transactions: [],
    now: new Date('2025-03-31T12:00:00.000Z'),
  });
  const [prediction] = result.items;

  assert.equal(prediction.model, 'INSUFFICIENT_HISTORY');
  assert.equal(prediction.predictedDemandTomorrow, null);
  assert.equal(prediction.projectedStockTomorrow, null);
  assert.equal(prediction.recommendedRestockQtyTomorrow, null);
});
