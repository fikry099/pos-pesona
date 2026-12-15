const crypto = require('crypto');
const { Prisma } = require('@prisma/client');
const prisma = require('../config/prisma');
const { HttpError, respondWithError } = require('../utils/httpError');
const {
  costDecimal,
  normalizePurchaseQuantity,
  parseQuantity,
  quantityDecimal,
  roundQuantity,
} = require('../utils/ingredientInventory');

const ingredientUnits = new Set(['GRAM', 'MILLILITER', 'PIECE']);
const purchaseUnits = new Set(['GRAM', 'KILOGRAM', 'MILLILITER', 'LITER', 'PIECE']);
const MAX_INGREDIENT_QUANTITY = 999_999_999.999;
const MAX_TOTAL_COST = 999_999_999_999;
const MAX_UNIT_COST = 9_999_999_999.9999;

const parseName = (value) => {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 120) {
    throw new HttpError(400, 'Nama bahan wajib diisi dan maksimal 120 karakter.');
  }
  return name;
};

const parseMinimumStock = (value) => {
  if (value === undefined || value === null || value === '') return 0;
  return parseQuantity(value, { allowZero: true });
};

const parseDate = (value) => {
  if (value === undefined || value === '') return new Date();
  if (typeof value !== 'string') throw new HttpError(400, 'Tanggal pembelian tidak valid.');

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00+08:00`);
    const utcDate = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || utcDate.toISOString().slice(0, 10) !== value) {
      throw new HttpError(400, 'Tanggal pembelian tidak valid.');
    }
    return date;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new HttpError(400, 'Tanggal pembelian tidak valid.');
  return date;
};

const parsePurchaseItems = (items) => {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    throw new HttpError(400, 'Pembelian harus berisi 1 sampai 50 jenis bahan.');
  }

  const seenIngredientIds = new Set();
  return items.map((item) => {
    if (!item || typeof item.ingredientId !== 'string' || !item.ingredientId.trim()) {
      throw new HttpError(400, 'Bahan pembelian tidak valid.');
    }

    const ingredientId = item.ingredientId.trim();
    if (seenIngredientIds.has(ingredientId)) {
      throw new HttpError(400, 'Bahan yang sama hanya boleh dicantumkan satu kali per pembelian.');
    }
    seenIngredientIds.add(ingredientId);

    const purchaseUnit = item.purchaseUnit;
    if (!purchaseUnits.has(purchaseUnit)) {
      throw new HttpError(400, 'Satuan pembelian tidak valid.');
    }

    const totalCost = Number(item.totalCost);
    if (!Number.isSafeInteger(totalCost) || totalCost < 0 || totalCost > 999_999_999_999) {
      throw new HttpError(400, 'Total harga bahan harus berupa rupiah yang valid.');
    }

    return {
      ingredientId,
      purchaseUnit,
      quantity: parseQuantity(item.quantity),
      totalCost,
    };
  });
};

const serializeIngredient = (ingredient) => ({
  ...ingredient,
  stock: Number(ingredient.stock),
  minimumStock: Number(ingredient.minimumStock),
  averageUnitCost: ingredient.averageUnitCost === null
    ? null
    : Number(ingredient.averageUnitCost),
});

const serializeRecipe = (recipe) => {
  const items = recipe.ingredients.map((line) => ({
    id: line.id,
    ingredientId: line.ingredientId,
    quantity: Number(line.quantity),
    ingredient: serializeIngredient(line.ingredient),
  }));
  const canEstimateCost = items.length > 0
    && items.every((line) => line.ingredient.averageUnitCost !== null);

  return {
    id: recipe.id,
    productId: recipe.productId,
    isActive: recipe.isActive,
    items,
    estimatedCostPerServing: canEstimateCost
      ? roundQuantity(items.reduce(
        (total, line) => total + (line.quantity * line.ingredient.averageUnitCost),
        0,
      ))
      : null,
  };
};

const getIngredients = async (req, res) => {
  try {
    const ingredients = await prisma.ingredient.findMany({
      where: { isArchived: false },
      orderBy: { name: 'asc' },
    });
    return res.json({ success: true, data: ingredients.map(serializeIngredient) });
  } catch (error) {
    return respondWithError(res, error, 'getIngredients');
  }
};

const createIngredient = async (req, res) => {
  try {
    const baseUnit = req.body.baseUnit;
    if (!ingredientUnits.has(baseUnit)) throw new HttpError(400, 'Satuan dasar bahan tidak valid.');

    const ingredient = await prisma.ingredient.create({
      data: {
        name: parseName(req.body.name),
        baseUnit,
        minimumStock: quantityDecimal(parseMinimumStock(req.body.minimumStock)),
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Bahan baku berhasil ditambahkan.',
      data: serializeIngredient(ingredient),
    });
  } catch (error) {
    return respondWithError(res, error, 'createIngredient');
  }
};

const updateIngredient = async (req, res) => {
  try {
    const data = {};
    if (Object.prototype.hasOwnProperty.call(req.body, 'name')) {
      data.name = parseName(req.body.name);
    }
    if (Object.prototype.hasOwnProperty.call(req.body, 'minimumStock')) {
      data.minimumStock = quantityDecimal(parseMinimumStock(req.body.minimumStock));
    }
    if (Object.keys(data).length === 0) {
      throw new HttpError(400, 'Tidak ada perubahan bahan yang dikirim.');
    }

    const result = await prisma.ingredient.updateMany({
      where: { id: req.params.id, isArchived: false },
      data,
    });
    if (result.count === 0) {
      const current = await prisma.ingredient.findUnique({
        where: { id: req.params.id },
        select: { id: true },
      });
      if (!current) throw new HttpError(404, 'Bahan baku tidak ditemukan.');
      throw new HttpError(409, 'Bahan baku sudah diarsipkan.');
    }

    const ingredient = await prisma.ingredient.findUnique({ where: { id: req.params.id } });
    return res.json({
      success: true,
      message: 'Bahan baku berhasil diperbarui.',
      data: serializeIngredient(ingredient),
    });
  } catch (error) {
    return respondWithError(res, error, 'updateIngredient');
  }
};

const archiveIngredient = async (req, res) => {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const ingredient = await tx.ingredient.findUnique({
        where: { id: req.params.id },
        select: { id: true, isArchived: true },
      });
      if (!ingredient) throw new HttpError(404, 'Bahan baku tidak ditemukan.');
      if (ingredient.isArchived) throw new HttpError(409, 'Bahan baku sudah diarsipkan.');

      const activeRecipe = await tx.menuRecipeIngredient.findFirst({
        where: { ingredientId: ingredient.id, recipe: { isActive: true } },
        select: { id: true },
      });
      if (activeRecipe) {
        throw new HttpError(409, 'Nonaktifkan atau ubah resep aktif sebelum mengarsipkan bahan ini.');
      }

      return tx.ingredient.update({
        where: { id: ingredient.id },
        data: { isArchived: true },
      });
    });

    return res.json({
      success: true,
      message: 'Bahan baku berhasil diarsipkan. Riwayat mutasi tetap tersimpan.',
      data: serializeIngredient(result),
    });
  } catch (error) {
    return respondWithError(res, error, 'archiveIngredient');
  }
};

const createPurchase = async (req, res) => {
  try {
    const items = parsePurchaseItems(req.body.items);
    const supplierName = typeof req.body.supplierName === 'string'
      ? req.body.supplierName.trim()
      : '';
    const invoiceNo = typeof req.body.invoiceNo === 'string' ? req.body.invoiceNo.trim() : '';
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    if (supplierName.length > 150) throw new HttpError(400, 'Nama pemasok maksimal 150 karakter.');
    if (invoiceNo.length > 100) throw new HttpError(400, 'Nomor nota maksimal 100 karakter.');
    if (note.length > 2000) throw new HttpError(400, 'Catatan maksimal 2000 karakter.');
    const receivedAt = parseDate(req.body.receivedAt);
    const totalCost = items.reduce((total, item) => total + item.totalCost, 0);
    if (totalCost > MAX_TOTAL_COST) {
      throw new HttpError(400, 'Total pembelian melebihi batas nilai yang didukung.');
    }

    const purchase = await prisma.$transaction(async (tx) => {
      const ingredientIds = items.map((item) => item.ingredientId);
      const ingredients = await tx.ingredient.findMany({
        where: { id: { in: ingredientIds }, isArchived: false },
      });
      if (ingredients.length !== ingredientIds.length) {
        throw new HttpError(404, 'Salah satu bahan tidak ditemukan atau sudah diarsipkan.');
      }
      const ingredientsById = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]));
      for (const item of items) {
        const ingredient = ingredientsById.get(item.ingredientId);
        Object.assign(
          item,
          normalizePurchaseQuantity(item.quantity, item.purchaseUnit, ingredient.baseUnit),
        );
      }

      const created = await tx.ingredientPurchase.create({
        data: {
          purchaseNo: `PB-${Date.now()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
          supplierName: supplierName || null,
          invoiceNo: invoiceNo || null,
          note: note || null,
          receivedAt,
          totalCost: new Prisma.Decimal(totalCost),
          items: {
            create: items.map((item) => ({
              ingredientId: item.ingredientId,
              quantity: quantityDecimal(item.quantity),
              purchaseUnit: item.purchaseUnit,
              baseQuantity: quantityDecimal(item.baseQuantity),
              totalCost: new Prisma.Decimal(item.totalCost),
            })),
          },
        },
      });

      for (const item of items) {
        const ingredient = ingredientsById.get(item.ingredientId);
        const currentStock = Number(ingredient.stock);
        const unitCost = item.totalCost / item.baseQuantity;
        const persistedUnitCost = Number(unitCost.toFixed(4));
        if (persistedUnitCost > MAX_UNIT_COST) {
          throw new HttpError(400, 'Harga per satuan dasar bahan melebihi batas yang didukung.');
        }
        const nextStock = roundQuantity(currentStock + item.baseQuantity);
        if (nextStock > MAX_INGREDIENT_QUANTITY) {
          throw new HttpError(409, `Stok bahan "${ingredient.name}" akan melebihi batas yang didukung.`);
        }
        const previousUnitCost = ingredient.averageUnitCost === null
          ? null
          : Number(ingredient.averageUnitCost);
        const nextAverageUnitCost = previousUnitCost === null
          ? persistedUnitCost
          : ((currentStock * previousUnitCost) + item.totalCost) / nextStock;
        const persistedAverageUnitCost = Number(nextAverageUnitCost.toFixed(4));
        if (persistedAverageUnitCost > MAX_UNIT_COST) {
          throw new HttpError(400, 'Rata-rata biaya bahan melebihi batas yang didukung.');
        }

        const updated = await tx.ingredient.updateMany({
          where: {
            id: ingredient.id,
            isArchived: false,
            stock: ingredient.stock,
            averageUnitCost: ingredient.averageUnitCost,
          },
          data: {
            stock: quantityDecimal(nextStock),
            averageUnitCost: costDecimal(persistedAverageUnitCost),
          },
        });
        if (updated.count !== 1) {
          throw new HttpError(409, `Stok bahan "${ingredient.name}" berubah saat pembelian dicatat. Muat ulang data, lalu coba lagi.`);
        }
        await tx.ingredientMovement.create({
          data: {
            ingredientId: ingredient.id,
            type: 'PURCHASE',
            quantity: quantityDecimal(item.baseQuantity),
            unitCost: costDecimal(persistedUnitCost),
            purchaseId: created.id,
            note: `Pembelian ${created.purchaseNo}`,
          },
        });
      }

      return tx.ingredientPurchase.findUnique({
        where: { id: created.id },
        include: {
          items: {
            include: {
              ingredient: { select: { id: true, name: true, baseUnit: true } },
            },
          },
        },
      });
    });

    return res.status(201).json({
      success: true,
      message: 'Pembelian dicatat dan stok bahan berhasil ditambahkan.',
      data: {
        ...purchase,
        totalCost: Number(purchase.totalCost),
        items: purchase.items.map((item) => ({
          ...item,
          quantity: Number(item.quantity),
          baseQuantity: Number(item.baseQuantity),
          totalCost: Number(item.totalCost),
        })),
      },
    });
  } catch (error) {
    return respondWithError(res, error, 'createPurchase');
  }
};

const getPurchases = async (req, res) => {
  try {
    const purchases = await prisma.ingredientPurchase.findMany({
      take: 50,
      orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
      include: {
        items: {
          include: {
            ingredient: { select: { id: true, name: true, baseUnit: true } },
          },
        },
      },
    });
    return res.json({
      success: true,
      data: purchases.map((purchase) => ({
        ...purchase,
        totalCost: Number(purchase.totalCost),
        items: purchase.items.map((item) => ({
          ...item,
          quantity: Number(item.quantity),
          baseQuantity: Number(item.baseQuantity),
          totalCost: Number(item.totalCost),
        })),
      })),
    });
  } catch (error) {
    return respondWithError(res, error, 'getPurchases');
  }
};

const createAdjustment = async (req, res) => {
  try {
    const quantity = parseQuantity(req.body.quantity);
    const type = req.body.type;
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    if (!['IN', 'OUT'].includes(type)) throw new HttpError(400, 'Jenis penyesuaian tidak valid.');
    if (!note || note.length > 191) {
      throw new HttpError(400, 'Alasan penyesuaian wajib diisi dan maksimal 191 karakter.');
    }

    const ingredient = await prisma.$transaction(async (tx) => {
      const result = await tx.ingredient.updateMany({
        where: {
          id: req.params.id,
          isArchived: false,
          ...(type === 'OUT' && { stock: { gte: quantityDecimal(quantity) } }),
          ...(type === 'IN' && {
            stock: { lte: quantityDecimal(MAX_INGREDIENT_QUANTITY - quantity) },
          }),
        },
        data: {
          stock: { [type === 'IN' ? 'increment' : 'decrement']: quantityDecimal(quantity) },
        },
      });

      if (result.count !== 1) {
        const current = await tx.ingredient.findUnique({
          where: { id: req.params.id },
          select: { name: true, stock: true, isArchived: true },
        });
        if (!current || current.isArchived) throw new HttpError(404, 'Bahan baku tidak ditemukan.');
        if (type === 'IN') {
          throw new HttpError(409, `Stok bahan "${current.name}" akan melebihi batas yang didukung.`);
        }
        throw new HttpError(409, `Stok bahan "${current.name}" tidak mencukupi.`);
      }

      await tx.ingredientMovement.create({
        data: {
          ingredientId: req.params.id,
          type: type === 'IN' ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
          quantity: quantityDecimal(quantity),
          note,
        },
      });
      return tx.ingredient.findUnique({ where: { id: req.params.id } });
    });

    return res.json({
      success: true,
      message: 'Penyesuaian stok bahan berhasil dicatat.',
      data: serializeIngredient(ingredient),
    });
  } catch (error) {
    return respondWithError(res, error, 'createAdjustment');
  }
};

const getMovements = async (req, res) => {
  try {
    const movements = await prisma.ingredientMovement.findMany({
      take: 100,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        ingredient: { select: { id: true, name: true, baseUnit: true } },
        purchase: { select: { purchaseNo: true } },
        transaction: { select: { invoiceNo: true } },
      },
    });
    return res.json({
      success: true,
      data: movements.map((movement) => ({
        ...movement,
        quantity: Number(movement.quantity),
        unitCost: movement.unitCost === null ? null : Number(movement.unitCost),
      })),
    });
  } catch (error) {
    return respondWithError(res, error, 'getIngredientMovements');
  }
};

const getRecipes = async (req, res) => {
  try {
    const [products, ingredients, recipes] = await Promise.all([
      prisma.product.findMany({
        where: { deletedAt: null },
        select: { id: true, name: true, category: true },
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      }),
      prisma.ingredient.findMany({
        where: { isArchived: false },
        orderBy: { name: 'asc' },
      }),
      prisma.menuRecipe.findMany({
        where: { product: { deletedAt: null } },
        include: {
          ingredients: {
            include: { ingredient: true },
            orderBy: { ingredient: { name: 'asc' } },
          },
        },
      }),
    ]);

    const recipeByProductId = new Map(recipes.map((recipe) => [recipe.productId, recipe]));
    return res.json({
      success: true,
      data: {
        ingredients: ingredients.map(serializeIngredient),
        products: products.map((product) => {
          const recipe = recipeByProductId.get(product.id);
          return {
            ...product,
            recipe: recipe ? serializeRecipe(recipe) : null,
          };
        }),
      },
    });
  } catch (error) {
    return respondWithError(res, error, 'getRecipes');
  }
};

const saveRecipe = async (req, res) => {
  try {
    const { items, isActive } = req.body;
    if (!Array.isArray(items) || items.length > 50) {
      throw new HttpError(400, 'Resep harus berisi maksimal 50 jenis bahan.');
    }
    if (typeof isActive !== 'boolean') throw new HttpError(400, 'Status aktif resep tidak valid.');
    if (isActive && items.length === 0) {
      throw new HttpError(400, 'Resep harus memiliki bahan sebelum diaktifkan.');
    }

    const seenIngredientIds = new Set();
    const recipeItems = items.map((item) => {
      if (!item || typeof item.ingredientId !== 'string' || !item.ingredientId.trim()) {
        throw new HttpError(400, 'Bahan resep tidak valid.');
      }
      const ingredientId = item.ingredientId.trim();
      if (seenIngredientIds.has(ingredientId)) {
        throw new HttpError(400, 'Bahan yang sama hanya boleh dicantumkan satu kali per resep.');
      }
      seenIngredientIds.add(ingredientId);
      return {
        ingredientId,
        quantity: quantityDecimal(parseQuantity(item.quantity)),
      };
    });

    const saved = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: req.params.productId, deletedAt: null },
        select: { id: true },
      });
      if (!product) throw new HttpError(404, 'Menu tidak ditemukan.');

      if (recipeItems.length > 0) {
        const ingredients = await tx.ingredient.findMany({
          where: {
            id: { in: recipeItems.map((item) => item.ingredientId) },
            isArchived: false,
          },
          select: { id: true },
        });
        if (ingredients.length !== recipeItems.length) {
          throw new HttpError(404, 'Salah satu bahan tidak ditemukan atau sudah diarsipkan.');
        }
      }

      const recipe = await tx.menuRecipe.upsert({
        where: { productId: product.id },
        create: { productId: product.id, isActive },
        update: { isActive },
      });
      await tx.menuRecipeIngredient.deleteMany({ where: { recipeId: recipe.id } });
      if (recipeItems.length > 0) {
        await tx.menuRecipeIngredient.createMany({
          data: recipeItems.map((item) => ({ ...item, recipeId: recipe.id })),
        });
      }

      return tx.menuRecipe.findUnique({
        where: { id: recipe.id },
        include: {
          ingredients: {
            include: { ingredient: true },
            orderBy: { ingredient: { name: 'asc' } },
          },
        },
      });
    });

    return res.json({
      success: true,
      message: saved.isActive ? 'Resep disimpan dan pemakaian otomatis diaktifkan.' : 'Resep berhasil disimpan.',
      data: serializeRecipe(saved),
    });
  } catch (error) {
    return respondWithError(res, error, 'saveRecipe');
  }
};

module.exports = {
  archiveIngredient,
  createAdjustment,
  createIngredient,
  createPurchase,
  getIngredients,
  getMovements,
  getPurchases,
  getRecipes,
  saveRecipe,
  updateIngredient,
};
