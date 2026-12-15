require('dotenv').config();
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');
const {
  createStockForecast,
  getBusinessDateKey,
  LOOKBACK_DAYS,
} = require('../src/utils/stockForecast');

const DEMO_INVOICE_PREFIX = 'DEMO-FORECAST-';
const DEMO_CUSTOMER_NAME = 'DEMO - Prediksi Stok';

const addDays = (dateKey, quantity) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + quantity);
  return date.toISOString().slice(0, 10);
};

const getBaseDemand = (product) => {
  const category = String(product.category || '').toLowerCase();
  const name = String(product.name || '').toLowerCase();

  if (category.includes('minuman')) return 12;
  if (category.includes('paket')) return 14;
  if (name.includes('ayam')) return 11;
  if (category.includes('pendamping')) return 7;
  return 9;
};

const getDailyQuantity = (product, productIndex, dateKey, trendProgress) => {
  const weekday = new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
  const weekdayFactors = [0.82, 0.9, 0.96, 1, 1.04, 1.22, 1.16];
  const variation = ((Number(dateKey.slice(-2)) + productIndex * 3) % 5) - 2;
  const trendFactor = 0.92 + trendProgress * 0.16;
  return Math.max(
    1,
    Math.round(getBaseDemand(product) * weekdayFactors[weekday] * trendFactor + variation),
  );
};

const assertLocalDemoTarget = () => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Fixture prediksi tidak boleh dijalankan di NODE_ENV=production.');
  }
  if (process.env.FORECAST_DEMO_DATA !== 'true') {
    throw new Error('Set FORECAST_DEMO_DATA=true untuk mengizinkan penambahan data demo.');
  }

  let databaseUrl;
  try {
    databaseUrl = new URL(process.env.DATABASE_URL);
  } catch {
    throw new Error('DATABASE_URL tidak tersedia atau formatnya tidak valid.');
  }

  const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
  if (!localHosts.has(databaseUrl.hostname.toLowerCase())) {
    throw new Error('Fixture hanya boleh dijalankan pada database di komputer lokal.');
  }
};

const buildDemoData = (products, now) => {
  const todayKey = getBusinessDateKey(now);
  const forecastableProducts = products.filter(
    (product) => String(product.category || '').toLowerCase() !== 'component',
  );
  const transactions = [];
  const details = [];
  const forecastTransactions = [];

  for (let offset = LOOKBACK_DAYS - 1; offset >= 1; offset -= 1) {
    const dateKey = addDays(todayKey, -offset);
    const trendProgress = (LOOKBACK_DAYS - 1 - offset) / (LOOKBACK_DAYS - 1);
    const createdAt = new Date(`${dateKey}T04:00:00.000Z`);
    const eligibleProducts = forecastableProducts.filter(
      (product) => getBusinessDateKey(product.createdAt) <= dateKey,
    );

    if (eligibleProducts.length === 0) continue;

    const transactionId = crypto.randomUUID();
    const transactionItems = eligibleProducts.map((product) => ({
      productId: product.id,
      qty: getDailyQuantity(
        product,
        forecastableProducts.indexOf(product),
        dateKey,
        trendProgress,
      ),
      price: product.price,
      cogs: product.cogs,
    }));
    const totalAmount = transactionItems.reduce(
      (total, item) => total + item.qty * item.price,
      0,
    );
    const totalCogs = transactionItems.reduce(
      (total, item) => total + item.qty * item.cogs,
      0,
    );

    transactions.push({
      id: transactionId,
      invoiceNo: `${DEMO_INVOICE_PREFIX}${dateKey.replace(/-/g, '')}`,
      orderType: 'DINE_IN',
      orderSource: 'POS',
      shippingType: 'PICKUP',
      totalAmount,
      totalCogs,
      paymentMethod: 'CASH',
      paymentStatus: 'PAID',
      status: 'COMPLETED',
      customerName: DEMO_CUSTOMER_NAME,
      shippingAddress: 'Diambil di Toko',
      cashierId: null,
      createdAt,
    });

    for (const item of transactionItems) {
      details.push({
        id: crypto.randomUUID(),
        transactionId,
        productId: item.productId,
        variantPiece: 'Standard',
        qty: item.qty,
        price: item.price,
        subtotal: item.qty * item.price,
      });
    }

    forecastTransactions.push({
      createdAt,
      status: 'COMPLETED',
      details: transactionItems.map(({ productId, qty }) => ({ productId, qty })),
    });
  }

  return { transactions, details, forecastTransactions };
};

async function main() {
  assertLocalDemoTarget();
  const prisma = new PrismaClient();

  try {
    const products = await prisma.product.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        category: true,
        price: true,
        cogs: true,
        stock: true,
        imageUrl: true,
        createdAt: true,
      },
    });

    if (products.length === 0) {
      throw new Error('Belum ada menu. Tambahkan menu terlebih dahulu sebelum membuat riwayat demo.');
    }

    const existingDemoCount = await prisma.transaction.count({
      where: { invoiceNo: { startsWith: DEMO_INVOICE_PREFIX } },
    });
    if (existingDemoCount > 0) {
      console.log(
        `Fixture sudah tersedia (${existingDemoCount} transaksi); tidak ada data baru yang ditambahkan.`,
      );
      return;
    }

    const now = new Date();
    const { transactions, details, forecastTransactions } = buildDemoData(products, now);
    if (transactions.length === 0) {
      throw new Error('Tidak ada menu yang sudah tersedia pada rentang tanggal fixture.');
    }

    await prisma.$transaction(async (tx) => {
      await tx.transaction.createMany({ data: transactions });
      await tx.transactionDetail.createMany({ data: details });
    });

    const forecast = createStockForecast({ products, transactions: forecastTransactions, now });
    const predictedItems = forecast.items.filter(
      (item) => Number.isFinite(item.predictedDemandTomorrow),
    );
    const totalDemand = predictedItems.reduce(
      (total, item) => total + item.predictedDemandTomorrow,
      0,
    );
    const totalRestock = predictedItems.reduce(
      (total, item) => total + item.recommendedRestockQtyTomorrow,
      0,
    );

    console.log(
      `Added ${transactions.length} tagged demo transactions and ${details.length} menu sales.`,
    );
    console.log('Current menu stock was not changed; transaction reports will include these demo sales.');
    console.log(
      `Forecast for ${forecast.targetDate}: ${predictedItems.length}/${products.length} menus, `
      + `${totalDemand.toFixed(2)} estimated portions, ${totalRestock} restock portions.`,
    );
    for (const item of forecast.items) {
      const demand = item.predictedDemandTomorrow === null
        ? 'insufficient history'
        : `${item.predictedDemandTomorrow} portions; restock ${item.recommendedRestockQtyTomorrow}`;
      console.log(`- ${item.name}: ${demand}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(`Forecast demo fixture failed: ${error.message}`);
  process.exitCode = 1;
});
