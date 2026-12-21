const test = require('node:test');
const assert = require('node:assert/strict');
const { parseProductInput } = require('../src/controllers/productController');
const {
  calculatePaymentAmounts,
  parseCheckout,
} = require('../src/controllers/transactionController');
const { getImageExtension } = require('../src/middleware/productUpload');

test('product input normalizes menu data and validates stock', () => {
  const product = parseProductInput({
    name: '  Ayam Geprek  ',
    price: '15000',
    cogs: '9000',
    category: 'Makanan',
    stock: '0',
  });

  assert.equal(product.name, 'Ayam Geprek');
  assert.equal(product.price, 15000);
  assert.equal(product.stock, 0);
  assert.throws(() => parseProductInput({
    name: 'Menu',
    price: '',
    cogs: '0',
  }), (error) => error.status === 400);
  assert.throws(() => parseProductInput({
    name: 'Menu',
    price: '10000',
    cogs: '5000',
    stock: '-1',
  }), (error) => error.status === 400);
});

test('checkout rejects forged POS requests and invalid item quantities', () => {
  assert.throws(() => parseCheckout({
    orderSource: 'POS',
    items: [{ productId: 'product-1', qty: 1 }],
  }, null), (error) => error.status === 401);

  assert.throws(() => parseCheckout({
    orderSource: 'LANDING_PAGE',
    paymentMethod: 'QRIS',
    items: [{ productId: 'product-1', qty: 0 }],
  }, null), (error) => error.status === 400);
});

test('checkout accepts a valid public pre-order and ignores client pricing', () => {
  const order = parseCheckout({
    orderSource: 'LANDING_PAGE',
    orderType: 'TAKE_AWAY',
    shippingType: 'DELIVERY',
    paymentMethod: 'QRIS',
    customerName: 'Pelanggan',
    customerPhone: '+628123456789',
    shippingAddress: 'Jl. Pesona No. 1',
    pickupTime: new Date(Date.now() + 60_000).toISOString(),
    totalAmount: 1,
    items: [{ productId: 'product-1', qty: 2, price: 1 }],
  }, null);

  assert.equal(order.isPos, false);
  assert.equal(order.items[0].qty, 2);
  assert.equal(order.shippingAddress, 'Jl. Pesona No. 1');
  assert.equal(Object.hasOwn(order, 'totalAmount'), false);
});

test('cash payment requires enough whole rupiah and calculates change', () => {
  assert.deepEqual(calculatePaymentAmounts(27500, 'CASH', null), {
    amountPaid: null,
    changeAmount: null,
  });
  assert.deepEqual(calculatePaymentAmounts(27500, 'CASH', 50000), {
    amountPaid: 50000,
    changeAmount: 22500,
  });
  assert.deepEqual(calculatePaymentAmounts(27500, 'QRIS', null), {
    amountPaid: 27500,
    changeAmount: 0,
  });
  assert.throws(
    () => calculatePaymentAmounts(27500, 'CASH', 20000),
    (error) => error.status === 400,
  );
  assert.throws(
    () => calculatePaymentAmounts(27500, 'CASH', '50000'),
    (error) => error.status === 400,
  );
});

test('uploaded images must match supported file signatures', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
  const webp = Buffer.from('RIFF0000WEBP', 'ascii');

  assert.equal(getImageExtension(png), '.png');
  assert.equal(getImageExtension(jpeg), '.jpg');
  assert.equal(getImageExtension(webp), '.webp');
  assert.equal(getImageExtension(Buffer.from('<svg></svg>')), null);
});
