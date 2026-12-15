const prisma = require('../config/prisma');
const { respondWithError } = require('../utils/httpError');
const {
  createStockForecast,
  FORECASTABLE_STATUSES,
  LOOKBACK_DAYS,
} = require('../utils/stockForecast');

const getStockPrediction = async (req, res) => {
  try {
    const now = new Date();
    const lookbackStart = new Date(now.getTime() - LOOKBACK_DAYS * 86_400_000);
    const [products, transactions] = await Promise.all([
      prisma.product.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          category: true,
          imageUrl: true,
          stock: true,
          createdAt: true,
        },
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      }),
      prisma.transaction.findMany({
        where: {
          createdAt: { gte: lookbackStart, lte: now },
          status: { in: [...FORECASTABLE_STATUSES] },
        },
        select: {
          createdAt: true,
          status: true,
          details: {
            select: {
              productId: true,
              qty: true,
            },
          },
        },
      }),
    ]);

    return res.json({
      success: true,
      message: 'Prediksi stok berhasil dihitung.',
      data: createStockForecast({ products, transactions, now }),
    });
  } catch (error) {
    return respondWithError(res, error, 'getStockPrediction');
  }
};

module.exports = { getStockPrediction };
