// backend/prisma/seedPreOrderDemo.js
require('dotenv').config();
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function makeInvoiceNo(date, uuid) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const suffix = uuid.replace(/-/g, '').slice(0, 8).toUpperCase();
  return `INV-${y}${m}${d}-${suffix}`;
}

function addHours(base, hours) {
  return new Date(base.getTime() + hours * 60 * 60 * 1000);
}

async function main() {
  console.log('Memulai seedPreOrderDemo (aman: tidak menghapus data lama)...');

  const products = await prisma.product.findMany({
    where: { deletedAt: null },
  });

  if (products.length === 0) {
    throw new Error('Tidak ada Product aktif. Pastikan seed.js sudah dijalankan.');
  }

  const byName = Object.fromEntries(products.map((p) => [p.name, p]));
  const pick = (name) => byName[name] || products[0];

  const now = new Date();

  const orders = [
    {
      customerName: 'Budi Santoso',
      customerPhone: '081234567890',
      orderType: 'TAKE_AWAY',
      shippingType: 'DELIVERY',
      shippingAddress: 'Jl. Ring Road Utara No. 12, Condongcatur, Sleman',
      pickupTime: addHours(now, 2),
      items: [
        { product: pick('Nasi Ayam + Es Teh'), qty: 2, variantPiece: 'Dada' },
        { product: pick('Nasi Putih'), qty: 1, variantPiece: 'Standard' },
      ],
    },
    {
      customerName: 'Siti Aminah',
      customerPhone: '085678901234',
      orderType: 'DINE_IN',
      shippingType: 'PICKUP',
      shippingAddress: 'Diambil di Toko',
      pickupTime: addHours(now, 3),
      items: [
        { product: pick('Nasi Campur'), qty: 2, variantPiece: 'Paha Atas' },
        { product: pick('Es Teh Manis'), qty: 2, variantPiece: 'Standard' },
      ],
    },
    {
      customerName: 'Andi Wijaya',
      customerPhone: '089876543210',
      orderType: 'TAKE_AWAY',
      shippingType: 'DELIVERY',
      shippingAddress: 'Perum Pesona Asri Blok B4, Mlati, Sleman',
      pickupTime: addHours(now, 5),
      items: [
        { product: pick('Ayam'), qty: 3, variantPiece: 'Paha Bawah' },
        { product: pick('Es Teh Manis'), qty: 3, variantPiece: 'Standard' },
      ],
    },
  ];

  let created = 0;
  for (const order of orders) {
    // Hindari duplikat jika dijalankan ulang dengan nama & status PENDING yang sama
    const existing = await prisma.transaction.findFirst({
      where: {
        orderSource: 'LANDING_PAGE',
        status: 'PENDING',
        customerName: order.customerName,
        customerPhone: order.customerPhone,
      },
    });
    if (existing) {
      console.log(`↷ Dilewati (sudah ada): ${order.customerName} (${existing.invoiceNo})`);
      continue;
    }

    const id = crypto.randomUUID();
    const invoiceNo = makeInvoiceNo(now, id);

    let totalAmount = 0;
    let totalCogs = 0;
    const detailsData = order.items.map((item) => {
      const subtotal = item.product.price * item.qty;
      totalAmount += subtotal;
      totalCogs += item.product.cogs * item.qty;
      return {
        productId: item.product.id,
        variantPiece: item.variantPiece,
        qty: item.qty,
        price: item.product.price,
        subtotal,
      };
    });

    await prisma.transaction.create({
      data: {
        id,
        invoiceNo,
        orderType: order.orderType,
        orderSource: 'LANDING_PAGE',
        shippingType: order.shippingType,
        shippingAddress: order.shippingAddress,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        pickupTime: order.pickupTime,
        totalAmount,
        totalCogs,
        paymentMethod: 'QRIS',
        paymentStatus: 'PENDING',
        status: 'PENDING',
        createdAt: now,
        updatedAt: now,
        details: {
          create: detailsData,
        },
      },
    });

    console.log(`✅ Pre-Order dibuat: ${invoiceNo} - ${order.customerName} (Rp ${totalAmount.toLocaleString('id-ID')})`);
    created++;
  }

  console.log(`🎉 Selesai! ${created} pre-order demo ditambahkan.`);
}

main()
  .catch((e) => {
    console.error('❌ Gagal menjalankan seedPreOrderDemo:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });