const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildTransactionHistoryWhere,
  parseTransactionHistoryQuery,
} = require('../src/controllers/transactionController');

test('transaction history pagination defaults to a bounded page', () => {
  assert.deepEqual(parseTransactionHistoryQuery({}), {
    page: 1,
    pageSize: 20,
    search: '',
    status: null,
    orderSource: null,
    paymentMethod: null,
    dateFrom: null,
    dateTo: null,
  });

  assert.equal(parseTransactionHistoryQuery({ page: '3', pageSize: '50' }).page, 3);
  assert.equal(parseTransactionHistoryQuery({ page: '3', pageSize: '50' }).pageSize, 50);
});

test('transaction history filters map a selected date range to WITA boundaries', () => {
  const filters = parseTransactionHistoryQuery({
    search: ' INV-2026 ',
    status: 'COMPLETED',
    orderSource: 'POS',
    paymentMethod: 'CASH',
    dateFrom: '2026-12-15',
    dateTo: '2026-12-15',
  });
  const where = buildTransactionHistoryWhere(filters);

  assert.equal(filters.search, 'INV-2026');
  assert.equal(where.status, 'COMPLETED');
  assert.equal(where.orderSource, 'POS');
  assert.equal(where.paymentMethod, 'CASH');
  assert.equal(where.OR[0].invoiceNo.startsWith, 'INV-2026');
  assert.deepEqual(where.createdAt, {
    gte: new Date('2026-12-14T16:00:00.000Z'),
    lt: new Date('2026-12-15T16:00:00.000Z'),
  });
  assert.equal(where.OR.length, 3);
});

test('transaction history rejects invalid pagination and filter values', () => {
  assert.throws(
    () => parseTransactionHistoryQuery({ page: '0' }),
    (error) => error.status === 400,
  );
  assert.throws(
    () => parseTransactionHistoryQuery({ pageSize: '101' }),
    (error) => error.status === 400,
  );
  assert.throws(
    () => parseTransactionHistoryQuery({ status: 'UNKNOWN' }),
    (error) => error.status === 400,
  );
  assert.throws(
    () => parseTransactionHistoryQuery({ dateFrom: '2026-02-30' }),
    (error) => error.status === 400,
  );
  assert.throws(
    () => parseTransactionHistoryQuery({ dateFrom: '2026-12-16', dateTo: '2026-12-15' }),
    (error) => error.status === 400,
  );
});
