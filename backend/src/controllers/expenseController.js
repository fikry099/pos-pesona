const prisma = require('../config/prisma');
const { HttpError, respondWithError } = require('../utils/httpError');
const {
  buildFinancialTrend,
  getWitaDateRange,
  parseTrendDays,
} = require('../utils/financialTrend');

const expenseCategories = new Set(['OPERATIONAL', 'BUMBU_TAMBAHAN', 'GAJI', 'LAINNYA']);

const createExpense = async (req, res) => {
  try {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const amount = Number(req.body.amount);
    const category = req.body.category || 'OPERATIONAL';
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';

    if (!title || title.length > 120) {
      throw new HttpError(400, 'Judul pengeluaran wajib diisi dan maksimal 120 karakter.');
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new HttpError(400, 'Nominal pengeluaran harus lebih besar dari nol.');
    }
    if (!expenseCategories.has(category)) {
      throw new HttpError(400, 'Kategori pengeluaran tidak valid.');
    }
    if (note.length > 1000) throw new HttpError(400, 'Catatan maksimal 1000 karakter.');

    const expense = await prisma.expense.create({
      data: { title, amount, category, note: note || null },
    });

    return res.status(201).json({
      success: true,
      message: 'Pengeluaran berhasil dicatat.',
      data: expense,
    });
  } catch (error) {
    return respondWithError(res, error, 'createExpense');
  }
};

const getAllExpenses = async (req, res) => {
  try {
    const expenses = await prisma.expense.findMany({ orderBy: { date: 'desc' } });
    return res.json({
      success: true,
      message: 'Berhasil mengambil data pengeluaran.',
      data: expenses,
    });
  } catch (error) {
    return respondWithError(res, error, 'getAllExpenses');
  }
};

const getFinancialSummary = async (req, res) => {
  try {
    const [transactions, expenses] = await Promise.all([
      prisma.transaction.aggregate({
        _sum: { totalAmount: true, totalCogs: true },
        where: { paymentStatus: 'PAID', status: { not: 'CANCELLED' } },
      }),
      prisma.expense.aggregate({ _sum: { amount: true } }),
    ]);

    const totalRevenue = transactions._sum.totalAmount || 0;
    const totalCogs = transactions._sum.totalCogs || 0;
    const totalExpense = expenses._sum.amount || 0;

    return res.json({
      success: true,
      data: {
        totalRevenue,
        totalCogs,
        grossProfit: totalRevenue - totalCogs,
        totalExpense,
        netProfit: totalRevenue - totalCogs - totalExpense,
      },
    });
  } catch (error) {
    return respondWithError(res, error, 'getFinancialSummary');
  }
};

const getFinancialTrend = async (req, res) => {
  try {
    const days = parseTrendDays(req.query.days);
    const dateRange = getWitaDateRange(days);
    const [revenueRows, expenseRows] = await Promise.all([
      prisma.$queryRaw`
        SELECT
          DATE_FORMAT(DATE_ADD(\`createdAt\`, INTERVAL 8 HOUR), '%Y-%m-%d') AS \`date\`,
          SUM(\`totalAmount\`) AS \`revenue\`,
          SUM(\`totalCogs\`) AS \`cogs\`
        FROM \`Transaction\`
        WHERE \`createdAt\` >= ${dateRange.startAt}
          AND \`createdAt\` < ${dateRange.endAt}
          AND \`paymentStatus\` = 'PAID'
          AND \`status\` <> 'CANCELLED'
        GROUP BY \`date\`
        ORDER BY \`date\` ASC
      `,
      prisma.$queryRaw`
        SELECT
          DATE_FORMAT(DATE_ADD(\`date\`, INTERVAL 8 HOUR), '%Y-%m-%d') AS \`date\`,
          \`category\`,
          SUM(\`amount\`) AS \`amount\`
        FROM \`Expense\`
        WHERE \`date\` >= ${dateRange.startAt}
          AND \`date\` < ${dateRange.endAt}
        GROUP BY \`date\`, \`category\`
        ORDER BY \`date\` ASC
      `,
    ]);
    const { daily, expenseByCategory } = buildFinancialTrend(
      dateRange.dateKeys,
      revenueRows,
      expenseRows,
    );

    return res.json({
      success: true,
      data: {
        days,
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
        daily,
        expenseByCategory,
      },
    });
  } catch (error) {
    return respondWithError(res, error, 'getFinancialTrend');
  }
};

module.exports = {
  createExpense,
  getAllExpenses,
  getFinancialSummary,
  getFinancialTrend,
};
