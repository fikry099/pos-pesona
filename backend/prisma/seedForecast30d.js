// backend/prisma/seedForecast30d.js
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function daysAgo(days, hour = 12, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

async function main() {
  console.log('Memulai seedForecast30d (30 hari riwayat penjualan untuk semua menu)...');

  const kasir = await prisma.user.findFirst({ where: { role: 'KASIR' } });
  const products = await prisma.product.findMany({ where: { deletedAt: null } });

  if (!kasir || products.length === 0) {
    throw new Error('User KASIR atau Product aktif belum ada. Pastikan seed.js sudah dijalankan.');
  }

  const variants = ['Dada', 'Paha Atas', 'Paha Bawah', 'Sayap', 'Standard'];
  let createdTx = 0;

  for (let d = 29; d >= 0; d--) {
    const invoiceNo = `DEMO-30D-${String(d).padStart(2, '0')}`;
    const exists = await prisma.transaction.findUnique({ where: { invoiceNo } });
    if (exists) continue;

    // Setiap hari, semua produk aktif terjual dengan variasi qty agar pola ML realistis
    let totalAmount = 0;
    let totalCogs = 0;
    const detailsData = products.map((product, idx) => {
      // Variasi qty harian (weekend sedikit lebih ramai)
      const txDateCheck = daysAgo(d);
      const isWeekend = txDateCheck.getDay() === 0 || txDateCheck.getDay() === 6;
      const baseQty = 8 + ((d * 3 + idx * 5) % 10);
      const qty = isWeekend ? baseQty + 5 : baseQty;
      const subtotal = product.price * qty;

      totalAmount += subtotal;
      totalCogs += product.cogs * qty;

      return {
        productId: product.id,
        variantPiece: variants[idx % variants.length],
        qty,
        price: product.price,
        subtotal,
      };
    });

    const isQris = d % 3 === 0;
    const txDate = daysAgo(d, 12, (d * 5) % 50);

    await prisma.transaction.create({
      data: {
        invoiceNo,
        orderType: d % 2 === 0 ? 'DINE_IN' : 'TAKE_AWAY',
        orderSource: 'POS',
        shippingType: 'PICKUP',
        totalAmount,
        amountPaid: isQris ? totalAmount : Math.ceil(totalAmount / 10000) * 10000,
        changeAmount: isQris ? 0 : Math.ceil(totalAmount / 10000) * 10000 - totalAmount,
        totalCogs,
        paymentMethod: isQris ? 'QRIS' : 'CASH',
        paymentStatus: 'PAID',
        status: 'COMPLETED',
        cashierId: kasir.id,
        createdAt: txDate,
        updatedAt: txDate,
        details: {
          create: detailsData,
        },
      },
    });
    createdTx++;
  }

  console.log(`✅ ${createdTx} transaksi riwayat 30 hari berhasil dibuat untuk ${products.length} menu.`);
}

main()
  .catch((e) => {
    console.error('❌ Gagal menjalankan seedForecast30d:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });