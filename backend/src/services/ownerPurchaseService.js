const crypto = require('crypto');
const { Prisma } = require('@prisma/client');
const {
  costDecimal,
  normalizePurchaseQuantity,
  quantityDecimal,
  roundQuantity,
} = require('../utils/ingredientInventory');
const { HttpError } = require('../utils/httpError');

const MAX_TOTAL_COST = 999_999_999_999;
const MAX_INGREDIENT_QUANTITY = 999_999_999.999;
const MAX_UNIT_COST = 9_999_999_999.9999;

const prepareStockAddition = (ingredient, intent) => {
  if (!intent.ingredientId) {
    return { stockAddition: null, stockIssue: 'Bahan belum cocok dengan daftar bahan aktif.' };
  }
  if (!ingredient || ingredient.isArchived) {
    return { stockAddition: null, stockIssue: 'Bahan tidak ditemukan atau sudah diarsipkan.' };
  }
  if (!Number.isFinite(intent.quantity) || intent.quantity <= 0) {
    return { stockAddition: null, stockIssue: 'Jumlah pembelian tidak disebutkan atau tidak valid.' };
  }

  const purchaseUnit = intent.unit || ingredient.baseUnit;
  let normalized;
  try {
    normalized = normalizePurchaseQuantity(intent.quantity, purchaseUnit, ingredient.baseUnit);
  } catch (error) {
    if (error instanceof HttpError) {
      return { stockAddition: null, stockIssue: error.message };
    }
    throw error;
  }

  const currentStock = Number(ingredient.stock);
  const unitCost = intent.totalCost / normalized.baseQuantity;
  const persistedUnitCost = Number(unitCost.toFixed(4));
  const nextStock = roundQuantity(currentStock + normalized.baseQuantity);
  if (
    !Number.isFinite(persistedUnitCost)
    || persistedUnitCost <= 0
    || persistedUnitCost > MAX_UNIT_COST
  ) {
    return { stockAddition: null, stockIssue: 'Harga per satuan dasar di luar batas yang didukung.' };
  }
  if (nextStock > MAX_INGREDIENT_QUANTITY) {
    return { stockAddition: null, stockIssue: 'Stok bahan akan melebihi batas yang didukung.' };
  }

  const previousUnitCost = ingredient.averageUnitCost === null
    ? null
    : Number(ingredient.averageUnitCost);
  const nextAverageUnitCost = previousUnitCost === null
    ? persistedUnitCost
    : ((currentStock * previousUnitCost) + intent.totalCost) / nextStock;
  const persistedAverageUnitCost = Number(nextAverageUnitCost.toFixed(4));
  if (
    !Number.isFinite(persistedAverageUnitCost)
    || persistedAverageUnitCost > MAX_UNIT_COST
  ) {
    return { stockAddition: null, stockIssue: 'Rata-rata biaya bahan di luar batas yang didukung.' };
  }

  return {
    stockIssue: null,
    stockAddition: {
      ingredient,
      purchaseUnit,
      ...normalized,
      nextStock,
      persistedUnitCost,
      persistedAverageUnitCost,
    },
  };
};

const recordOwnerPurchase = async (prisma, intent, originalMessage) => {
  if (
    !Number.isSafeInteger(intent.totalCost)
    || intent.totalCost <= 0
    || intent.totalCost > MAX_TOTAL_COST
  ) {
    throw new HttpError(400, 'Nominal belanja tidak valid.');
  }

  const rawNote = typeof intent.note === 'string' && intent.note.trim()
    ? intent.note.trim()
    : originalMessage.trim();
  const note = rawNote.slice(0, 2000);
  const ingredientName = typeof intent.ingredientName === 'string'
    ? intent.ingredientName.trim().slice(0, 120)
    : '';

  return prisma.$transaction(async (tx) => {
    const ingredient = intent.ingredientId
      ? await tx.ingredient.findUnique({ where: { id: intent.ingredientId } })
      : null;
    const { stockAddition, stockIssue } = prepareStockAddition(ingredient, intent);
    const title = `Belanja bahan baku ${ingredientName || 'via WhatsApp'}`.slice(0, 120);
    const expense = await tx.expense.create({
      data: {
        title,
        category: 'OPERATIONAL',
        amount: intent.totalCost,
        note: `Dicatat via WhatsApp: ${note}`.slice(0, 191),
      },
    });

    const purchaseNo = `PB-${Date.now()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const purchase = await tx.ingredientPurchase.create({
      data: {
        purchaseNo,
        note,
        totalCost: new Prisma.Decimal(intent.totalCost),
        ...(stockAddition && {
          items: {
            create: [{
              ingredientId: stockAddition.ingredient.id,
              quantity: quantityDecimal(stockAddition.quantity),
              purchaseUnit: stockAddition.purchaseUnit,
              baseQuantity: quantityDecimal(stockAddition.baseQuantity),
              totalCost: new Prisma.Decimal(intent.totalCost),
            }],
          },
        }),
      },
    });

    let stock = null;
    if (stockAddition) {
      const { ingredient: current, baseQuantity, nextStock } = stockAddition;
      const updated = await tx.ingredient.updateMany({
        where: {
          id: current.id,
          isArchived: false,
          stock: current.stock,
          averageUnitCost: current.averageUnitCost,
        },
        data: {
          stock: quantityDecimal(nextStock),
          averageUnitCost: costDecimal(stockAddition.persistedAverageUnitCost),
        },
      });
      if (updated.count !== 1) {
        throw new HttpError(409, 'Stok bahan berubah saat pembelian dicatat; transaksi dibatalkan.');
      }

      await tx.ingredientMovement.create({
        data: {
          ingredientId: current.id,
          type: 'PURCHASE',
          quantity: quantityDecimal(baseQuantity),
          unitCost: costDecimal(stockAddition.persistedUnitCost),
          purchaseId: purchase.id,
          note: `Pembelian ${purchaseNo} via WhatsApp`,
        },
      });

      const updatedIngredient = await tx.ingredient.findUnique({
        where: { id: current.id },
        select: { stock: true, baseUnit: true, name: true },
      });
      stock = {
        ingredientName: updatedIngredient.name,
        purchaseQuantity: stockAddition.quantity,
        purchaseUnit: stockAddition.purchaseUnit,
        addedQuantity: baseQuantity,
        baseUnit: updatedIngredient.baseUnit,
        currentStock: Number(updatedIngredient.stock),
      };
    }

    return {
      expenseId: expense.id,
      purchaseNo: purchase.purchaseNo,
      totalCost: intent.totalCost,
      ingredientName: ingredientName || stock?.ingredientName || null,
      stock,
      stockIssue,
    };
  });
};

module.exports = { prepareStockAddition, recordOwnerPurchase };
