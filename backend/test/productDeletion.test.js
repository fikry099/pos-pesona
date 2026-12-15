const test = require('node:test');
const assert = require('node:assert/strict');
const prisma = require('../src/config/prisma');
const { deleteProduct } = require('../src/controllers/productController');

const createResponse = () => ({
  statusCode: 200,
  body: null,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const stubProductMethod = (t, methodName, implementation) => {
  const productDelegate = prisma.product;
  const original = productDelegate[methodName];
  productDelegate[methodName] = implementation;
  t.after(() => {
    if (original === undefined) {
      delete productDelegate[methodName];
    } else {
      productDelegate[methodName] = original;
    }
  });
};

test('deleting a menu archives it and preserves its history', async (t) => {
  let updateQuery;
  stubProductMethod(t, 'updateMany', async (query) => {
    updateQuery = query;
    return { count: 1 };
  });
  const response = createResponse();

  await deleteProduct({ params: { id: 'product-1' } }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.match(response.body.message, /Riwayat transaksi tetap tersimpan/);
  assert.deepEqual(updateQuery.where, {
    id: 'product-1',
    deletedAt: null,
  });
  assert.ok(updateQuery.data.deletedAt instanceof Date);
});

test('deleting an unknown menu returns not found', async (t) => {
  stubProductMethod(t, 'updateMany', async () => ({ count: 0 }));
  stubProductMethod(t, 'findUnique', async () => null);
  const response = createResponse();

  await deleteProduct({ params: { id: 'missing-product' } }, response);

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, 'Produk tidak ditemukan.');
});
