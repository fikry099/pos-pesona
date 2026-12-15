// prisma/seed.js
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

async function main() {
  const ownerPassword = process.env.SEED_OWNER_PASSWORD;
  const cashierPassword = process.env.SEED_CASHIER_PASSWORD;
  if (!ownerPassword || !cashierPassword) {
    throw new Error('SEED_OWNER_PASSWORD dan SEED_CASHIER_PASSWORD wajib diatur sebelum menjalankan seed.');
  }

  console.log('Memulai proses seeding data awal...');

  // 1. Bersihkan Data Lama
  await prisma.transactionDetail.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.stockLog.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.product.deleteMany();
  await prisma.user.deleteMany();

  // 2. Seed Data User (Owner & Kasir)
  const owner = await prisma.user.create({
    data: {
      name: 'Owner Pesona',
      username: 'owner',
      password: await bcrypt.hash(ownerPassword, 12),
      role: 'OWNER',
    },
  });

  const kasir = await prisma.user.create({
    data: {
      name: 'Kasir Utama',
      username: 'kasir',
      password: await bcrypt.hash(cashierPassword, 12),
      role: 'KASIR',
    },
  });

  console.log('✅ User berhasil dibuat:', { owner: owner.username, kasir: kasir.username });

  // 3. Seed Menu Utama & Sub Menu (Minuman/Pendamping) Ayam Geprek Pesona
  const products = await prisma.product.createMany({
    data: [
      {
        name: 'Nasi Ayam + Es Teh',
        price: 15000,
        cogs: 11000, // HPP / Modal
        stock: 50,
        category: 'Paket Lengkap',
        description: 'Nasi, ayam geprek, sambal pilihan, dan es teh manis.',
        imageUrl: '/paket-lengkap.png',
      },
      {
        name: 'Ayam',
        price: 10000,
        cogs: 8500,
        stock: 40,
        category: 'A-la-carte',
        description: 'Ayam geprek crispy dengan sambal pilihan.',
        imageUrl: '/ayam-saja.png',
      },
      {
        name: 'Nasi Campur',
        price: 15000,
        cogs: 9000,
        stock: 30,
        category: 'Paket Campur',
        description: 'Nasi, ayam, sayur, dan mi dalam satu paket.',
        imageUrl: '/paket-campur.png',
      },
      {
        name: 'Es Teh Manis',
        price: 3000,
        cogs: 1000,
        stock: 100,
        category: 'Minuman',
        description: 'Es teh manis segar pelepas dahaga.',
        imageUrl: '/es-teh.png',
      },
      {
        name: 'Nasi Putih',
        price: 5000,
        cogs: 2500,
        stock: 60,
        category: 'Pendamping',
        description: 'Nasi putih pulen hangat porsi pas.',
        imageUrl: '/nasi.png',
      },
    ],
  });

  console.log(`✅ ${products.count} Produk (Menu Utama & Sub Menu) berhasil dibuat!`);
}

main()
  .catch((e) => {
    console.error('❌ Gagal melakukan seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });