const crypto = require('crypto');
const prisma = require('../config/prisma');
const { HttpError, respondWithError } = require('../utils/httpError');
const { consumeRecipeIngredients } = require('../utils/ingredientInventory');

const paymentMethods = new Set(['CASH', 'QRIS']);
const orderTypes = new Set(['DINE_IN', 'TAKE_AWAY']);
const orderSources = new Set(['POS', 'LANDING_PAGE', 'GRAB_FOOD', 'SHOPEE_FOOD', 'GO_FOOD']);
const transactionStatuses = new Set(['PENDING', 'APPROVED', 'PROCESSING', 'COMPLETED', 'CANCELLED']);
const orderVariants = new Set(['Dada', 'Paha Atas', 'Paha Bawah', 'Sayap', 'Standard', 'Standar']);
const allowedTransitions = {
  PENDING: new Set(['CANCELLED']),
  APPROVED: new Set(['PROCESSING', 'COMPLETED', 'CANCELLED']),
  PROCESSING: new Set(['COMPLETED', 'CANCELLED']),
  COMPLETED: new Set(),
  CANCELLED: new Set(),
};

const generateInvoiceNo = () => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `INV-${date}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
};

const calculatePaymentAmounts = (totalAmount, paymentMethod, amountPaid) => {
  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    throw new HttpError(400, 'Total transaksi tidak valid untuk pembayaran.');
  }

  if (paymentMethod === 'QRIS') {
    return { amountPaid: totalAmount, changeAmount: 0 };
  }

  if (amountPaid === undefined || amountPaid === null) {
    return { amountPaid: null, changeAmount: null };
  }

  if (
    !Number.isSafeInteger(amountPaid)
    || amountPaid < totalAmount
  ) {
    throw new HttpError(400, 'Uang tunai yang diterima harus berupa angka bulat dan minimal sama dengan total transaksi.');
  }

  return {
    amountPaid,
    changeAmount: amountPaid - totalAmount,
  };
};

const parsePositiveIntegerQuery = (value, field, defaultValue, maximum) => {
  if (value === undefined || value === '') return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new HttpError(400, `${field} harus berupa bilangan bulat positif.`);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new HttpError(400, `${field} harus berada antara 1 dan ${maximum}.`);
  }
  return parsed;
};

const parseDateQuery = (value, field) => {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `${field} harus menggunakan format YYYY-MM-DD.`);
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `${field} bukan tanggal yang valid.`);
  }
  return value;
};

const parseTransactionHistoryQuery = (query = {}) => {
  const page = parsePositiveIntegerQuery(query.page, 'Nomor halaman', 1, 100_000);
  const pageSize = parsePositiveIntegerQuery(query.pageSize, 'Ukuran halaman', 20, 100);
  const status = query.status || null;
  const orderSource = query.orderSource || null;
  const paymentMethod = query.paymentMethod || null;

  if (status && (typeof status !== 'string' || !transactionStatuses.has(status))) {
    throw new HttpError(400, 'Filter status transaksi tidak valid.');
  }
  if (orderSource && (typeof orderSource !== 'string' || !orderSources.has(orderSource))) {
    throw new HttpError(400, 'Filter sumber transaksi tidak valid.');
  }
  if (paymentMethod && (typeof paymentMethod !== 'string' || !paymentMethods.has(paymentMethod))) {
    throw new HttpError(400, 'Filter metode pembayaran tidak valid.');
  }

  const search = query.search === undefined ? '' : query.search;
  if (typeof search !== 'string' || search.trim().length > 100) {
    throw new HttpError(400, 'Pencarian maksimal 100 karakter.');
  }

  const dateFrom = parseDateQuery(query.dateFrom, 'Tanggal mulai');
  const dateTo = parseDateQuery(query.dateTo, 'Tanggal akhir');
  if (dateFrom && dateTo && dateFrom > dateTo) {
    throw new HttpError(400, 'Tanggal mulai tidak boleh melewati tanggal akhir.');
  }

  return {
    page,
    pageSize,
    search: search.trim(),
    status,
    orderSource,
    paymentMethod,
    dateFrom,
    dateTo,
  };
};

const buildTransactionHistoryWhere = ({
  search,
  status,
  orderSource,
  paymentMethod,
  dateFrom,
  dateTo,
}) => {
  const where = {};
  if (status) where.status = status;
  if (orderSource) where.orderSource = orderSource;
  if (paymentMethod) where.paymentMethod = paymentMethod;

  if (search) {
    where.OR = [
      { invoiceNo: { startsWith: search } },
      { customerName: { contains: search } },
      { customerPhone: { contains: search } },
    ];
  }

  if (dateFrom || dateTo) {
    const createdAt = {};
    if (dateFrom) createdAt.gte = new Date(`${dateFrom}T00:00:00+08:00`);
    if (dateTo) {
      const endExclusive = new Date(`${dateTo}T00:00:00+08:00`);
      endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
      createdAt.lt = endExclusive;
    }
    where.createdAt = createdAt;
  }

  return where;
};

const parseCheckout = (body, user) => {
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
    throw new HttpError(400, 'Keranjang harus berisi 1 sampai 100 item.');
  }

  const items = body.items.map((item) => {
    if (
      !item ||
      typeof item.productId !== 'string' ||
      !item.productId.trim() ||
      !Number.isSafeInteger(Number(item.qty)) ||
      Number(item.qty) <= 0 ||
      Number(item.qty) > 1000
    ) {
      throw new HttpError(400, 'Data item pesanan tidak valid.');
    }

    const variantPiece = typeof item.variantPiece === 'string' ? item.variantPiece.trim() : 'Standard';
    if (!orderVariants.has(variantPiece)) throw new HttpError(400, 'Pilihan varian tidak valid.');

    return {
      productId: item.productId.trim(),
      qty: Number(item.qty),
      variantPiece: variantPiece || 'Standard',
    };
  });

  const isPos = body.orderSource === 'POS';
  if (isPos && !user) {
    throw new HttpError(401, 'Login kasir diperlukan untuk transaksi POS.');
  }
  if (isPos && user.role !== 'KASIR') {
    throw new HttpError(403, 'Transaksi POS hanya dapat dibuat oleh kasir.');
  }
  if (!isPos && body.orderSource !== 'LANDING_PAGE') {
    throw new HttpError(400, 'Sumber transaksi tidak valid.');
  }

  const orderType = body.orderType || 'DINE_IN';
  const paymentMethod = body.paymentMethod || (isPos ? 'CASH' : 'QRIS');
  if (!orderTypes.has(orderType) || !paymentMethods.has(paymentMethod)) {
    throw new HttpError(400, 'Tipe pesanan atau metode pembayaran tidak valid.');
  }

  const shippingType = isPos
    ? 'PICKUP'
    : body.shippingType || (orderType === 'TAKE_AWAY' ? 'DELIVERY' : 'PICKUP');
  if (!['DELIVERY', 'PICKUP'].includes(shippingType)) {
    throw new HttpError(400, 'Jenis pengiriman tidak valid.');
  }

  let customerName = null;
  let customerPhone = null;
  let shippingAddress = null;
  let pickupTime = null;
  if (!isPos) {
    if (paymentMethod !== 'QRIS') {
      throw new HttpError(400, 'Pre-order saat ini hanya mendukung pembayaran QRIS.');
    }
    customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    shippingAddress = typeof body.shippingAddress === 'string' ? body.shippingAddress.trim() : '';
    pickupTime = new Date(body.pickupTime);

    if (!customerName || customerName.length > 100) {
      throw new HttpError(400, 'Nama pemesan wajib diisi dan maksimal 100 karakter.');
    }
    if (!/^[+0-9][0-9\s()+.-]{7,24}$/.test(customerPhone)) {
      throw new HttpError(400, 'Nomor WhatsApp tidak valid.');
    }
    if (shippingType === 'DELIVERY' && (!shippingAddress || shippingAddress.length > 1000)) {
      throw new HttpError(400, 'Alamat pengiriman wajib diisi dan maksimal 1000 karakter.');
    }
    if (!body.pickupTime || Number.isNaN(pickupTime.getTime())) {
      throw new HttpError(400, 'Waktu pengambilan atau pengantaran tidak valid.');
    }
    if (pickupTime.getTime() <= Date.now()) {
      throw new HttpError(400, 'Waktu pengambilan atau pengantaran harus di masa mendatang.');
    }
  }

  return {
    items,
    isPos,
    orderType,
    paymentMethod,
    shippingType,
    customerName,
    customerPhone,
    shippingAddress: shippingType === 'DELIVERY' ? shippingAddress : 'Diambil di Toko',
    pickupTime,
    cashierId: isPos ? user.id : null,
  };
};

const aggregateItems = (items) => items.reduce((totals, item) => {
  totals.set(item.productId, (totals.get(item.productId) || 0) + item.qty);
  return totals;
}, new Map());

const createTransaction = async (req, res) => {
  try {
    const order = parseCheckout(req.body, req.user);
    const quantities = aggregateItems(order.items);

    const transaction = await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: { id: { in: [...quantities.keys()] }, deletedAt: null },
      });
      const productsById = new Map(products.map((product) => [product.id, product]));

      for (const productId of quantities.keys()) {
        if (!productsById.has(productId)) throw new HttpError(404, 'Salah satu menu tidak ditemukan.');
      }

      for (const [productId, quantity] of quantities) {
        const result = await tx.product.updateMany({
          where: { id: productId, deletedAt: null, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } },
        });

        if (result.count !== 1) {
          const current = await tx.product.findUnique({
            where: { id: productId },
            select: { name: true, stock: true, deletedAt: true },
          });
          if (!current || current.deletedAt) {
            throw new HttpError(404, 'Salah satu menu tidak ditemukan.');
          }
          throw new HttpError(409, `Stok menu "${current.name}" tidak mencukupi (sisa ${current.stock}).`);
        }

        await tx.stockLog.create({
          data: {
            productId,
            type: 'OUT',
            qty: quantity,
            note: `Penjualan ${order.isPos ? 'POS' : 'LANDING_PAGE'}`,
          },
        });
      }

      const totalAmount = order.items.reduce(
        (total, item) => total + productsById.get(item.productId).price * item.qty,
        0,
      );
      const totalCogs = order.items.reduce(
        (total, item) => total + productsById.get(item.productId).cogs * item.qty,
        0,
      );
      const paymentAmounts = order.isPos
        ? calculatePaymentAmounts(totalAmount, order.paymentMethod, req.body.amountPaid)
        : { amountPaid: null, changeAmount: null };

      const created = await tx.transaction.create({
        data: {
          invoiceNo: generateInvoiceNo(),
          orderType: order.orderType,
          orderSource: order.isPos ? 'POS' : 'LANDING_PAGE',
          shippingType: order.shippingType,
          shippingAddress: order.shippingAddress,
          totalAmount,
          amountPaid: paymentAmounts.amountPaid,
          changeAmount: paymentAmounts.changeAmount,
          totalCogs,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.isPos ? 'PAID' : 'PENDING',
          status: order.isPos ? 'COMPLETED' : 'PENDING',
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          pickupTime: order.pickupTime,
          cashierId: order.cashierId,
          details: {
            create: order.items.map((item) => {
              const product = productsById.get(item.productId);
              return {
                productId: item.productId,
                variantPiece: item.variantPiece,
                qty: item.qty,
                price: product.price,
                subtotal: product.price * item.qty,
              };
            }),
          },
        },
        include: {
          cashier: { select: { name: true } },
          details: {
            include: {
              product: {
                select: { id: true, name: true, price: true, category: true, imageUrl: true },
              },
            },
          },
        },
      });

      if (order.isPos) {
        await consumeRecipeIngredients(tx, created);
        return tx.transaction.update({
          where: { id: created.id },
          data: { ingredientsConsumedAt: new Date() },
          include: {
            cashier: { select: { name: true } },
            details: {
              include: {
                product: {
                  select: { id: true, name: true, price: true, category: true, imageUrl: true },
                },
              },
            },
          },
        });
      }

      return created;
    });

    return res.status(201).json({
      success: true,
      message: 'Transaksi berhasil diproses.',
      data: transaction,
    });
  } catch (error) {
    return respondWithError(res, error, 'createTransaction');
  }
};

const getAllTransactions = async (req, res) => {
  try {
    const transactions = await prisma.transaction.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        details: {
          include: {
            product: {
              select: { id: true, name: true, price: true, category: true, imageUrl: true },
            },
          },
        },
        cashier: { select: { id: true, name: true, username: true } },
      },
    });

    return res.json({
      success: true,
      message: 'Berhasil mengambil riwayat transaksi.',
      data: transactions,
    });
  } catch (error) {
    return respondWithError(res, error, 'getAllTransactions');
  }
};

const getPendingOrdersCount = async (req, res) => {
  try {
    const count = await prisma.transaction.count({
      where: { orderSource: 'LANDING_PAGE', status: 'PENDING' },
    });
    return res.json({ success: true, data: { count } });
  } catch (error) {
    return respondWithError(res, error, 'getPendingOrdersCount');
  }
};

const getTransactionHistory = async (req, res) => {
  try {
    const filters = parseTransactionHistoryQuery(req.query);
    const where = buildTransactionHistoryWhere(filters);
    const findMany = (page) => prisma.transaction.findMany({
      where,
      skip: (page - 1) * filters.pageSize,
      take: filters.pageSize,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        invoiceNo: true,
        createdAt: true,
        orderSource: true,
        paymentMethod: true,
        status: true,
        totalAmount: true,
        customerName: true,
      },
    });

    const [totalItems, requestedPageTransactions] = await Promise.all([
      prisma.transaction.count({ where }),
      findMany(filters.page),
    ]);
    const totalPages = Math.ceil(totalItems / filters.pageSize);
    const page = totalPages === 0 ? 1 : Math.min(filters.page, totalPages);
    const transactions = page === filters.page
      ? requestedPageTransactions
      : await findMany(page);

    return res.json({
      success: true,
      message: 'Berhasil mengambil riwayat transaksi.',
      data: transactions,
      pagination: {
        page,
        pageSize: filters.pageSize,
        totalItems,
        totalPages,
        hasPreviousPage: page > 1,
        hasNextPage: page < totalPages,
      },
    });
  } catch (error) {
    return respondWithError(res, error, 'getTransactionHistory');
  }
};

const getTransactionReceipt = async (req, res) => {
  try {
    const transaction = await prisma.transaction.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        invoiceNo: true,
        createdAt: true,
        orderType: true,
        orderSource: true,
        paymentMethod: true,
        paymentStatus: true,
        status: true,
        totalAmount: true,
        amountPaid: true,
        changeAmount: true,
        customerName: true,
        cashier: { select: { name: true } },
        details: {
          select: {
            id: true,
            variantPiece: true,
            qty: true,
            price: true,
            subtotal: true,
            product: { select: { name: true } },
          },
        },
      },
    });

    if (!transaction) throw new HttpError(404, 'Transaksi tidak ditemukan.');
    return res.json({
      success: true,
      message: 'Berhasil mengambil data nota.',
      data: transaction,
    });
  } catch (error) {
    return respondWithError(res, error, 'getTransactionReceipt');
  }
};

const restoreReservedStock = async (tx, transaction) => {
  const quantities = new Map();
  for (const detail of transaction.details) {
    quantities.set(detail.productId, (quantities.get(detail.productId) || 0) + detail.qty);
  }

  for (const [productId, quantity] of quantities) {
    await tx.product.update({
      where: { id: productId },
      data: { stock: { increment: quantity } },
    });
    await tx.stockLog.create({
      data: {
        productId,
        type: 'IN',
        qty: quantity,
        note: `Pembatalan pesanan ${transaction.invoiceNo}`,
      },
    });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!Object.prototype.hasOwnProperty.call(allowedTransitions, status)) {
      throw new HttpError(400, 'Status pesanan tidak valid.');
    }

    const transaction = await prisma.$transaction(async (tx) => {
      const current = await tx.transaction.findUnique({
        where: { id: req.params.id },
        include: { details: { select: { productId: true, qty: true } } },
      });
      if (!current) throw new HttpError(404, 'Pesanan tidak ditemukan.');
      if (!allowedTransitions[current.status].has(status)) {
        throw new HttpError(409, `Status tidak dapat diubah dari ${current.status} ke ${status}.`);
      }

      const result = await tx.transaction.updateMany({
        where: { id: current.id, status: current.status },
        data: {
          status,
          ...(status === 'CANCELLED' && { paymentStatus: 'CANCELLED' }),
        },
      });
      if (result.count !== 1) {
        throw new HttpError(409, 'Status pesanan berubah oleh proses lain. Muat ulang data, lalu coba lagi.');
      }

      if (['PROCESSING', 'COMPLETED'].includes(status) && !current.ingredientsConsumedAt) {
        await consumeRecipeIngredients(tx, current);
        await tx.transaction.update({
          where: { id: current.id },
          data: { ingredientsConsumedAt: new Date() },
        });
      }

      if (status === 'CANCELLED') await restoreReservedStock(tx, current);
      return tx.transaction.findUnique({ where: { id: current.id } });
    });

    return res.json({ success: true, message: 'Status pesanan berhasil diperbarui.', data: transaction });
  } catch (error) {
    return respondWithError(res, error, 'updateOrderStatus');
  }
};

const approveOrder = async (req, res) => {
  try {
    const transaction = await prisma.$transaction(async (tx) => {
      const current = await tx.transaction.findUnique({ where: { id: req.params.id } });
      if (!current) throw new HttpError(404, 'Pesanan tidak ditemukan.');
      if (current.orderSource !== 'LANDING_PAGE' || current.status !== 'PENDING') {
        throw new HttpError(409, 'Hanya pre-order yang masih menunggu yang dapat disetujui.');
      }

      const result = await tx.transaction.updateMany({
        where: { id: current.id, orderSource: 'LANDING_PAGE', status: 'PENDING' },
        data: { status: 'APPROVED', paymentStatus: 'PAID' },
      });
      if (result.count !== 1) {
        throw new HttpError(409, 'Status pesanan berubah oleh proses lain. Muat ulang data, lalu coba lagi.');
      }

      return tx.transaction.findUnique({ where: { id: current.id } });
    });

    return res.json({ success: true, message: 'Pesanan berhasil disetujui.', data: transaction });
  } catch (error) {
    return respondWithError(res, error, 'approveOrder');
  }
};

module.exports = {
  approveOrder,
  createTransaction,
  getAllTransactions,
  getPendingOrdersCount,
  getTransactionReceipt,
  getTransactionHistory,
  parseTransactionHistoryQuery,
  buildTransactionHistoryWhere,
  calculatePaymentAmounts,
  parseCheckout,
  updateOrderStatus,
};
