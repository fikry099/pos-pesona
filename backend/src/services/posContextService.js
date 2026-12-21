const WITA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const getWitaDayBounds = (now = new Date()) => {
  const witaNow = new Date(now.getTime() + WITA_OFFSET_MS);
  const start = Date.UTC(
    witaNow.getUTCFullYear(),
    witaNow.getUTCMonth(),
    witaNow.getUTCDate(),
  ) - WITA_OFFSET_MS;

  return {
    start: new Date(start),
    end: new Date(start + DAY_MS),
  };
};

const buildDailyBusinessContext = ({ transactions, products, ingredients }) => {
  const menuSales = new Map();
  let revenue = 0;

  for (const transaction of transactions) {
    revenue += transaction.totalAmount;
    for (const detail of transaction.details) {
      const current = menuSales.get(detail.product.name) || { quantity: 0, revenue: 0 };
      current.quantity += detail.qty;
      current.revenue += detail.subtotal;
      menuSales.set(detail.product.name, current);
    }
  }

  const lowStockIngredients = ingredients
    .map((ingredient) => {
      const stock = Number(ingredient.stock);
      const minimumStock = Number(ingredient.minimumStock);
      return {
        name: ingredient.name,
        unit: ingredient.baseUnit,
        currentStock: stock,
        minimumStock,
        suggestedRestock: Math.max(minimumStock - stock, 0),
      };
    })
    .filter((ingredient) => ingredient.currentStock < ingredient.minimumStock);

  return {
    revenue,
    completedTransactionCount: transactions.length,
    bestSellingMenus: [...menuSales.entries()]
      .map(([name, totals]) => ({ name, ...totals }))
      .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name)),
    products: products.map(({ name, price, stock, category }) => ({
      name,
      price,
      stock,
      category,
      availability: stock > 0 ? 'tersedia' : 'habis',
    })),
    lowStockIngredients,
  };
};

const getDailyBusinessContext = async (prisma, now = new Date()) => {
  const { start, end } = getWitaDayBounds(now);
  const transactionWhere = {
    createdAt: { gte: start, lt: end },
    status: 'COMPLETED',
    paymentStatus: { not: 'CANCELLED' },
  };

  const [transactions, products, ingredients] = await Promise.all([
    prisma.transaction.findMany({
      where: transactionWhere,
      select: {
        totalAmount: true,
        details: {
          select: {
            qty: true,
            subtotal: true,
            product: { select: { name: true } },
          },
        },
      },
    }),
    prisma.product.findMany({
      where: { deletedAt: null },
      select: { name: true, price: true, stock: true, category: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    }),
    prisma.ingredient.findMany({
      where: { isArchived: false },
      select: { name: true, baseUnit: true, stock: true, minimumStock: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  return buildDailyBusinessContext({ transactions, products, ingredients });
};

module.exports = { getWitaDayBounds, buildDailyBusinessContext, getDailyBusinessContext };
