const WITA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const indonesiaDateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const formatIndonesiaDateTime = (value) => {
  if (value == null) return null;

  const date = value instanceof Date ? value : new Date(value);
  const parts = Object.fromEntries(
    indonesiaDateTimeFormatter.formatToParts(date).map(({ type, value: part }) => [
      type,
      part,
    ]),
  );
  return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}.${parts.minute} WIB`;
};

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

const buildPreOrderSummary = (preOrders) => {
  const orders = [...preOrders]
    .sort((a, b) => {
      const pendingPriority = (order) => (order.status === 'PENDING' ? 0 : 1);
      return pendingPriority(a) - pendingPriority(b)
        || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    })
    .map((order) => ({
      invoiceNo: order.invoiceNo,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      shippingType: order.shippingType,
      shippingAddress: order.shippingAddress,
      pickupTime: formatIndonesiaDateTime(order.pickupTime),
      createdAt: formatIndonesiaDateTime(order.createdAt),
      totalAmount: order.totalAmount,
      status: order.status,
      paymentStatus: order.paymentStatus,
      details: order.details.map((detail) => ({
        menu: detail.product.name,
        qty: detail.qty,
        variantPiece: detail.variantPiece,
        price: detail.price,
        subtotal: detail.subtotal,
      })),
    }));

  return {
    totalCount: orders.length,
    pendingApprovalCount: orders.filter((order) => order.status === 'PENDING').length,
    orders,
  };
};

const getDailyPreOrders = (prisma, start, end) => prisma.transaction.findMany({
  where: {
    orderSource: 'LANDING_PAGE',
    createdAt: { gte: start, lt: end },
  },
  select: {
    invoiceNo: true,
    customerName: true,
    customerPhone: true,
    shippingType: true,
    shippingAddress: true,
    pickupTime: true,
    totalAmount: true,
    status: true,
    paymentStatus: true,
    createdAt: true,
    details: {
      select: {
        qty: true,
        variantPiece: true,
        price: true,
        subtotal: true,
        product: { select: { name: true } },
      },
    },
  },
  orderBy: [{ createdAt: 'asc' }],
});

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

const getOwnerQuestionContext = async (prisma, now = new Date()) => {
  const { start, end } = getWitaDayBounds(now);
  const [businessContext, preOrders] = await Promise.all([
    getDailyBusinessContext(prisma, now),
    getDailyPreOrders(prisma, start, end),
  ]);

  return {
    ...businessContext,
    preOrdersToday: buildPreOrderSummary(preOrders),
  };
};

module.exports = {
  getWitaDayBounds,
  formatIndonesiaDateTime,
  buildDailyBusinessContext,
  buildPreOrderSummary,
  getDailyBusinessContext,
  getOwnerQuestionContext,
};
