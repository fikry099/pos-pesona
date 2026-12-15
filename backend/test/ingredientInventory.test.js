const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildRequiredIngredientQuantities,
  consumeRecipeIngredients,
  normalizePurchaseQuantity,
} = require('../src/utils/ingredientInventory');

const chicken = {
  id: 'ingredient-chicken',
  name: 'Ayam',
  baseUnit: 'GRAM',
  averageUnitCost: 35,
  isArchived: false,
};

test('purchase units convert to ingredient base units and reject mismatched families', () => {
  assert.deepEqual(normalizePurchaseQuantity(2.5, 'KILOGRAM', 'GRAM'), {
    quantity: 2.5,
    baseQuantity: 2500,
  });
  assert.deepEqual(normalizePurchaseQuantity(1.25, 'LITER', 'MILLILITER'), {
    quantity: 1.25,
    baseQuantity: 1250,
  });
  assert.throws(
    () => normalizePurchaseQuantity(2, 'LITER', 'GRAM'),
    (error) => error.status === 400,
  );
  assert.throws(
    () => normalizePurchaseQuantity(0, 'PIECE', 'PIECE'),
    (error) => error.status === 400,
  );
});

test('recipe requirements aggregate ingredient quantities across ordered menus', () => {
  const recipes = [
    {
      productId: 'menu-1',
      isActive: true,
      ingredients: [{ quantity: 125, ingredient: chicken }],
    },
    {
      productId: 'menu-2',
      isActive: true,
      ingredients: [{ quantity: 250, ingredient: chicken }],
    },
    {
      productId: 'menu-disabled',
      isActive: false,
      ingredients: [{ quantity: 1000, ingredient: chicken }],
    },
  ];

  const required = buildRequiredIngredientQuantities([
    { productId: 'menu-1', qty: 2 },
    { productId: 'menu-2', qty: 1 },
    { productId: 'menu-disabled', qty: 1 },
  ], recipes);

  assert.equal(required.length, 1);
  assert.equal(required[0].ingredient.id, chicken.id);
  assert.equal(required[0].quantity, 500);
});

test('recipe consumption decrements stock and writes a linked movement', async () => {
  const updateQueries = [];
  const movements = [];
  const tx = {
    menuRecipe: {
      findMany: async () => [{
        productId: 'menu-1',
        isActive: true,
        ingredients: [{ quantity: 125, ingredient: chicken }],
      }],
    },
    ingredient: {
      updateMany: async (query) => {
        updateQueries.push(query);
        return { count: 1 };
      },
    },
    ingredientMovement: {
      create: async ({ data }) => movements.push(data),
    },
  };

  await consumeRecipeIngredients(tx, {
    id: 'transaction-1',
    invoiceNo: 'INV-1',
    details: [{ productId: 'menu-1', qty: 2 }],
  });

  assert.equal(updateQueries.length, 1);
  assert.equal(Number(updateQueries[0].where.stock.gte), 250);
  assert.equal(Number(updateQueries[0].data.stock.decrement), 250);
  assert.equal(movements.length, 1);
  assert.equal(movements[0].transactionId, 'transaction-1');
  assert.equal(movements[0].type, 'RECIPE_CONSUMPTION');
});

test('recipe consumption refuses to make ingredient stock negative', async () => {
  let movementCreated = false;
  const tx = {
    menuRecipe: {
      findMany: async () => [{
        productId: 'menu-1',
        isActive: true,
        ingredients: [{ quantity: 125, ingredient: chicken }],
      }],
    },
    ingredient: {
      updateMany: async () => ({ count: 0 }),
      findUnique: async () => ({
        name: 'Ayam',
        stock: 100,
        isArchived: false,
      }),
    },
    ingredientMovement: {
      create: async () => { movementCreated = true; },
    },
  };

  await assert.rejects(
    consumeRecipeIngredients(tx, {
      id: 'transaction-1',
      invoiceNo: 'INV-1',
      details: [{ productId: 'menu-1', qty: 1 }],
    }),
    (error) => error.status === 409 && /tidak cukup/.test(error.message),
  );
  assert.equal(movementCreated, false);
});
