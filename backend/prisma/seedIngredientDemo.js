require('dotenv').config();
const { Prisma, PrismaClient } = require('@prisma/client');

const DEMO_PURCHASE_NO = 'DEMO-BBM-INITIAL-01';
const DEMO_INVOICE_NO = 'DEMO-NOTA-BAHAN-001';
const DEMO_NOTE = 'Data contoh untuk demo modul bahan baku; bukan bukti pembelian aktual.';
const prisma = new PrismaClient();

const ingredientFixtures = [
  { name: 'Ayam mentah', baseUnit: 'GRAM', minimumStock: 2000, purchaseUnit: 'KILOGRAM', quantity: 10, totalCost: 400000 },
  { name: 'Tepung bumbu', baseUnit: 'GRAM', minimumStock: 1000, purchaseUnit: 'KILOGRAM', quantity: 5, totalCost: 80000 },
  { name: 'Minyak goreng', baseUnit: 'MILLILITER', minimumStock: 1500, purchaseUnit: 'LITER', quantity: 5, totalCost: 90000 },
  { name: 'Beras', baseUnit: 'GRAM', minimumStock: 3000, purchaseUnit: 'KILOGRAM', quantity: 10, totalCost: 150000 },
  { name: 'Teh hitam', baseUnit: 'GRAM', minimumStock: 100, purchaseUnit: 'GRAM', quantity: 500, totalCost: 50000 },
  { name: 'Gula pasir', baseUnit: 'GRAM', minimumStock: 1000, purchaseUnit: 'KILOGRAM', quantity: 5, totalCost: 85000 },
  { name: 'Air mineral', baseUnit: 'MILLILITER', minimumStock: 5000, purchaseUnit: 'LITER', quantity: 19, totalCost: 20000 },
  { name: 'Sambal geprek', baseUnit: 'GRAM', minimumStock: 500, purchaseUnit: 'KILOGRAM', quantity: 3, totalCost: 120000 },
  { name: 'Sayuran campur', baseUnit: 'GRAM', minimumStock: 1000, purchaseUnit: 'KILOGRAM', quantity: 5, totalCost: 75000 },
  { name: 'Mi', baseUnit: 'GRAM', minimumStock: 1000, purchaseUnit: 'KILOGRAM', quantity: 5, totalCost: 60000 },
  { name: 'Es batu', baseUnit: 'GRAM', minimumStock: 1000, purchaseUnit: 'KILOGRAM', quantity: 5, totalCost: 15000 },
];

const recipeFixtures = [
  {
    productName: 'Ayam',
    ingredients: [
      ['Ayam mentah', 180],
      ['Tepung bumbu', 45],
      ['Minyak goreng', 20],
      ['Sambal geprek', 25],
    ],
  },
  { productName: 'Nasi Putih', ingredients: [['Beras', 100]] },
  {
    productName: 'Es Teh Manis',
    ingredients: [
      ['Teh hitam', 3],
      ['Gula pasir', 20],
      ['Air mineral', 180],
      ['Es batu', 100],
    ],
  },
  {
    productName: 'Nasi Campur',
    ingredients: [
      ['Ayam mentah', 150],
      ['Beras', 100],
      ['Sayuran campur', 60],
      ['Mi', 50],
      ['Sambal geprek', 15],
      ['Minyak goreng', 10],
    ],
  },
  {
    productName: 'Nasi Ayam + Es Teh',
    ingredients: [
      ['Ayam mentah', 180],
      ['Tepung bumbu', 45],
      ['Minyak goreng', 20],
      ['Sambal geprek', 25],
      ['Beras', 100],
      ['Teh hitam', 3],
      ['Gula pasir', 20],
      ['Air mineral', 180],
      ['Es batu', 100],
    ],
  },
];

const assertLocalDemoTarget = () => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Data demo bahan baku tidak boleh dibuat di NODE_ENV=production.');
  }
  if (process.env.INGREDIENT_DEMO_DATA !== 'true') {
    throw new Error('Set INGREDIENT_DEMO_DATA=true untuk mengizinkan penambahan data demo.');
  }

  let databaseUrl;
  try {
    databaseUrl = new URL(process.env.DATABASE_URL);
  } catch {
    throw new Error('DATABASE_URL tidak tersedia atau formatnya tidak valid.');
  }

  const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
  if (!localHosts.has(databaseUrl.hostname.toLowerCase())) {
    throw new Error('Data demo hanya boleh dibuat pada database di komputer lokal.');
  }
  if (databaseUrl.pathname.replace(/^\//, '') !== 'pos_pesona') {
    throw new Error('Data demo hanya diizinkan untuk database lokal pos_pesona.');
  }
};

const getBaseQuantity = (fixture) => {
  const factor = ['KILOGRAM', 'LITER'].includes(fixture.purchaseUnit) ? 1000 : 1;
  return fixture.quantity * factor;
};

async function main() {
  assertLocalDemoTarget();

  const productNames = recipeFixtures.map((recipe) => recipe.productName);
  const products = await prisma.product.findMany({
    where: { name: { in: productNames }, deletedAt: null },
    select: { id: true, name: true },
  });
  const productsByName = new Map(products.map((product) => [product.name, product]));
  const missingProducts = productNames.filter((name) => !productsByName.has(name));
  if (missingProducts.length > 0) {
    throw new Error(`Menu berikut belum tersedia: ${missingProducts.join(', ')}.`);
  }

  const result = await prisma.$transaction(async (tx) => {
    const existingDemoPurchase = await tx.ingredientPurchase.findUnique({
      where: { purchaseNo: DEMO_PURCHASE_NO },
      select: { id: true },
    });
    if (existingDemoPurchase) return { alreadySeeded: true };

    const [ingredientCount, purchaseCount, recipeCount] = await Promise.all([
      tx.ingredient.count(),
      tx.ingredientPurchase.count(),
      tx.menuRecipe.count(),
    ]);
    if (ingredientCount || purchaseCount || recipeCount) {
      throw new Error(
        'Data bahan atau resep sudah ada. Fixture demo tidak dijalankan agar stok dan resep aktual tidak tercampur.',
      );
    }

    const ingredientsByName = new Map();
    for (const fixture of ingredientFixtures) {
      const ingredient = await tx.ingredient.create({
        data: {
          name: fixture.name,
          baseUnit: fixture.baseUnit,
          minimumStock: new Prisma.Decimal(fixture.minimumStock),
        },
      });
      ingredientsByName.set(fixture.name, ingredient);
    }

    const totalCost = ingredientFixtures.reduce((total, fixture) => total + fixture.totalCost, 0);
    const purchase = await tx.ingredientPurchase.create({
      data: {
        purchaseNo: DEMO_PURCHASE_NO,
        supplierName: 'Pemasok Contoh',
        invoiceNo: DEMO_INVOICE_NO,
        note: DEMO_NOTE,
        receivedAt: new Date(),
        totalCost: new Prisma.Decimal(totalCost),
        items: {
          create: ingredientFixtures.map((fixture) => ({
            ingredientId: ingredientsByName.get(fixture.name).id,
            quantity: new Prisma.Decimal(fixture.quantity),
            purchaseUnit: fixture.purchaseUnit,
            baseQuantity: new Prisma.Decimal(getBaseQuantity(fixture)),
            totalCost: new Prisma.Decimal(fixture.totalCost),
          })),
        },
      },
      select: { id: true },
    });

    for (const fixture of ingredientFixtures) {
      const ingredient = ingredientsByName.get(fixture.name);
      const baseQuantity = getBaseQuantity(fixture);
      const unitCost = new Prisma.Decimal(fixture.totalCost)
        .dividedBy(baseQuantity)
        .toDecimalPlaces(4);
      await tx.ingredient.update({
        where: { id: ingredient.id },
        data: {
          stock: new Prisma.Decimal(baseQuantity),
          averageUnitCost: unitCost,
        },
      });
      await tx.ingredientMovement.create({
        data: {
          ingredientId: ingredient.id,
          type: 'PURCHASE',
          quantity: new Prisma.Decimal(baseQuantity),
          unitCost,
          purchaseId: purchase.id,
          note: DEMO_NOTE,
        },
      });
    }

    for (const recipeFixture of recipeFixtures) {
      const product = productsByName.get(recipeFixture.productName);
      await tx.menuRecipe.create({
        data: {
          productId: product.id,
          isActive: false,
          ingredients: {
            create: recipeFixture.ingredients.map(([name, quantity]) => ({
              ingredientId: ingredientsByName.get(name).id,
              quantity: new Prisma.Decimal(quantity),
            })),
          },
        },
      });
    }

    return {
      alreadySeeded: false,
      ingredientCount: ingredientFixtures.length,
      recipeCount: recipeFixtures.length,
      purchaseNo: DEMO_PURCHASE_NO,
      totalCost,
    };
  });

  if (result.alreadySeeded) {
    console.log(`Fixture bahan demo sudah ada (${DEMO_PURCHASE_NO}); tidak ada perubahan.`);
    return;
  }

  console.log(
    `Menambahkan ${result.ingredientCount} bahan, ${result.recipeCount} resep nonaktif, `
    + `dan 1 pembelian contoh senilai Rp ${result.totalCost.toLocaleString('id-ID')}.`,
  );
  console.log('Resep disimpan nonaktif. Verifikasi takaran dengan dapur sebelum mengaktifkan pemakaian otomatis.');
}

main()
  .catch((error) => {
    console.error(`Fixture bahan demo gagal: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
