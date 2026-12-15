const { HttpError } = require('./httpError');

const SUPPORTED_TREND_DAYS = new Set([7, 30, 90]);

const getWitaDateKey = (date) => new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Makassar',
}).format(date);

const shiftDateKey = (dateKey, offset) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};

const parseTrendDays = (value) => {
  if (value === undefined || value === '') return 7;
  if (typeof value !== 'string' || !/^\d+$/.test(value) || !SUPPORTED_TREND_DAYS.has(Number(value))) {
    throw new HttpError(400, 'Rentang grafik harus 7, 30, atau 90 hari.');
  }
  return Number(value);
};

const getWitaDateRange = (days, now = new Date()) => {
  const today = getWitaDateKey(now);
  const startDate = shiftDateKey(today, 1 - days);
  const endDateExclusive = shiftDateKey(today, 1);
  const dateKeys = Array.from({ length: days }, (_, index) => shiftDateKey(startDate, index));

  return {
    startDate,
    endDate: today,
    dateKeys,
    startAt: new Date(`${startDate}T00:00:00+08:00`),
    endAt: new Date(`${endDateExclusive}T00:00:00+08:00`),
  };
};

const buildFinancialTrend = (dateKeys, revenueRows, expenseRows) => {
  const dailyByDate = new Map(dateKeys.map((date) => [
    date,
    { date, revenue: 0, cogs: 0, expenses: 0, netProfit: 0 },
  ]));
  const categoryTotals = new Map();

  for (const row of revenueRows) {
    const day = dailyByDate.get(row.date);
    if (!day) continue;
    day.revenue = Number(row.revenue) || 0;
    day.cogs = Number(row.cogs) || 0;
  }

  for (const row of expenseRows) {
    const day = dailyByDate.get(row.date);
    if (!day) continue;
    const amount = Number(row.amount) || 0;
    day.expenses += amount;
    categoryTotals.set(row.category, (categoryTotals.get(row.category) || 0) + amount);
  }

  const daily = [...dailyByDate.values()].map((day) => ({
    ...day,
    netProfit: day.revenue - day.cogs - day.expenses,
  }));
  const totalCogs = daily.reduce((total, day) => total + day.cogs, 0);
  const expenseByCategory = [
    ...(totalCogs > 0 ? [{ category: 'HPP', amount: totalCogs }] : []),
    ...[...categoryTotals.entries()].map(([category, amount]) => ({ category, amount })),
  ].sort((left, right) => right.amount - left.amount);

  return { daily, expenseByCategory };
};

module.exports = {
  buildFinancialTrend,
  getWitaDateRange,
  parseTrendDays,
};
