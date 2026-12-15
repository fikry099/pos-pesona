const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildFinancialTrend,
  getWitaDateRange,
  parseTrendDays,
} = require('../src/utils/financialTrend');

test('financial trend range defaults to seven days and accepts supported windows only', () => {
  assert.equal(parseTrendDays(undefined), 7);
  assert.equal(parseTrendDays('30'), 30);
  assert.equal(parseTrendDays('90'), 90);
  assert.throws(() => parseTrendDays('14'), (error) => error.status === 400);
  assert.throws(() => parseTrendDays(['7']), (error) => error.status === 400);
});

test('financial trend date boundaries follow WITA and include the current business day', () => {
  const range = getWitaDateRange(7, new Date('2026-12-15T04:30:00.000Z'));

  assert.equal(range.startDate, '2026-12-09');
  assert.equal(range.endDate, '2026-12-15');
  assert.equal(range.dateKeys.length, 7);
  assert.equal(range.startAt.toISOString(), '2026-12-08T16:00:00.000Z');
  assert.equal(range.endAt.toISOString(), '2026-12-15T16:00:00.000Z');
});

test('financial trend fills missing dates and combines HPP with categorized expenses', () => {
  const { daily, expenseByCategory } = buildFinancialTrend(
    ['2026-12-14', '2026-12-15'],
    [{ date: '2026-12-14', revenue: 100000, cogs: 40000 }],
    [
      { date: '2026-12-14', category: 'OPERATIONAL', amount: 10000 },
      { date: '2026-12-15', category: 'GAJI', amount: 20000 },
      { date: '2026-12-16', category: 'LAINNYA', amount: 50000 },
    ],
  );

  assert.deepEqual(daily, [
    { date: '2026-12-14', revenue: 100000, cogs: 40000, expenses: 10000, netProfit: 50000 },
    { date: '2026-12-15', revenue: 0, cogs: 0, expenses: 20000, netProfit: -20000 },
  ]);
  assert.deepEqual(expenseByCategory, [
    { category: 'HPP', amount: 40000 },
    { category: 'GAJI', amount: 20000 },
    { category: 'OPERATIONAL', amount: 10000 },
  ]);
});
