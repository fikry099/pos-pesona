const { Prisma } = require('@prisma/client');
const { HttpError } = require('./httpError');

const PURCHASE_UNIT_DEFINITIONS = {
  GRAM: { baseUnit: 'GRAM', factor: 1 },
  KILOGRAM: { baseUnit: 'GRAM', factor: 1000 },
  MILLILITER: { baseUnit: 'MILLILITER', factor: 1 },
  LITER: { baseUnit: 'MILLILITER', factor: 1000 },
  PIECE: { baseUnit: 'PIECE', factor: 1 },
};

const roundQuantity = (value) => Math.round((value + Number.EPSILON) * 1000) / 1000;
const quantityDecimal = (value) => new Prisma.Decimal(roundQuantity(value).toFixed(3));
const costDecimal = (value) => new Prisma.Decimal(value.toFixed(4));

const parseQuantity = (value, { allowZero = false } = {}) => {
  const quantity = Number(value);
  if (
    !Number.isFinite(quantity)
    || quantity < (allowZero ? 0 : Number.EPSILON)
    || quantity > 999_999_999
    || Math.abs(quantity - roundQuantity(quantity)) > 1e-8
  ) {
    throw new HttpError(400, 'Jumlah harus berupa angka valid dengan maksimal 3 angka desimal.');
  }
  return roundQuantity(quantity);
};

const normalizePurchaseQuantity = (quantity, purchaseUnit, baseUnit) => {
  const definition = PURCHASE_UNIT_DEFINITIONS[purchaseUnit];
  if (!definition || definition.baseUnit !== baseUnit) {
    throw new HttpError(400, 'Satuan pembelian tidak sesuai dengan satuan dasar bahan.');
  }

  const parsedQuantity = parseQuantity(quantity);
  const baseQuantity = roundQuantity(parsedQuantity * definition.factor);
  if (baseQuantity > 999_999_999.999) {
    throw new HttpError(400, 'Jumlah setelah konversi melebihi batas yang didukung.');
  }
  return {
    quantity: parsedQuantity,
    baseQuantity,
  };
};

const buildRequiredIngredientQuantities = (details, recipes) => {
  const recipeByProductId = new Map(recipes.map((recipe) => [recipe.productId, recipe]));
  const required = new Map();

  for (const detail of details) {
    const recipe = recipeByProductId.get(detail.productId);
    if (!recipe?.isActive) continue;

    for (const line of recipe.ingredients) {
      const ingredient = line.ingredient;
      if (ingredient.isArchived) {
        throw new HttpError(409, `Bahan "${ingredient.name}" pada resep sudah diarsipkan.`);
      }
      const current = required.get(ingredient.id) || {
        ingredient,
        quantity: 0,
      };
      current.quantity += Number(line.quantity) * detail.qty;
      if (!Number.isFinite(current.quantity) || current.quantity > 999_999_999.999) {
        throw new HttpError(400, `Jumlah resep bahan "${ingredient.name}" melebihi batas.`);
      }
      required.set(ingredient.id, current);
    }
  }

  return [...required.values()]
    .map((item) => ({ ...item, quantity: roundQuantity(item.quantity) }))
    .sort((left, right) => left.ingredient.id.localeCompare(right.ingredient.id));
};

const consumeRecipeIngredients = async (tx, transaction) => {
  const productIds = [...new Set(transaction.details.map((detail) => detail.productId))];
  const recipes = await tx.menuRecipe.findMany({
    where: { productId: { in: productIds }, isActive: true },
    include: {
      ingredients: {
        include: {
          ingredient: {
            select: {
              id: true,
              name: true,
              baseUnit: true,
              averageUnitCost: true,
              isArchived: true,
            },
          },
        },
      },
    },
  });
  const required = buildRequiredIngredientQuantities(transaction.details, recipes);

  for (const { ingredient, quantity } of required) {
    const result = await tx.ingredient.updateMany({
      where: {
        id: ingredient.id,
        isArchived: false,
        stock: { gte: quantityDecimal(quantity) },
      },
      data: { stock: { decrement: quantityDecimal(quantity) } },
    });

    if (result.count !== 1) {
      const current = await tx.ingredient.findUnique({
        where: { id: ingredient.id },
        select: { name: true, stock: true, isArchived: true },
      });
      if (!current || current.isArchived) {
        throw new HttpError(409, `Bahan "${ingredient.name}" tidak tersedia untuk pemakaian resep.`);
      }
      throw new HttpError(
        409,
        `Stok bahan "${current.name}" tidak cukup (tersedia ${current.stock} ${ingredient.baseUnit}).`,
      );
    }

    await tx.ingredientMovement.create({
      data: {
        ingredientId: ingredient.id,
        type: 'RECIPE_CONSUMPTION',
        quantity: quantityDecimal(quantity),
        unitCost: ingredient.averageUnitCost,
        transactionId: transaction.id,
        note: `Pemakaian resep ${transaction.invoiceNo}`,
      },
    });
  }
};

module.exports = {
  buildRequiredIngredientQuantities,
  consumeRecipeIngredients,
  costDecimal,
  normalizePurchaseQuantity,
  parseQuantity,
  quantityDecimal,
  roundQuantity,
};
