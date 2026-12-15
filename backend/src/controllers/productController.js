const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const prisma = require('../config/prisma');
const { HttpError, respondWithError } = require('../utils/httpError');
const { getImageExtension, uploadsDirectory } = require('../middleware/productUpload');

const publicProductFields = {
  id: true,
  name: true,
  price: true,
  stock: true,
  category: true,
  description: true,
  imageUrl: true,
  createdAt: true,
  updatedAt: true,
};

const parseProductInput = (body, { partial = false } = {}) => {
  const data = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

  if (!partial || has('name')) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 120) {
      throw new HttpError(400, 'Nama menu wajib diisi dan maksimal 120 karakter.');
    }
    data.name = name;
  }

  for (const field of ['price', 'cogs']) {
    if (partial && !has(field)) continue;
    if (body[field] === undefined || body[field] === null || body[field] === '') {
      throw new HttpError(400, `${field === 'price' ? 'Harga jual' : 'HPP'} wajib diisi.`);
    }
    const value = Number(body[field]);
    if (!Number.isSafeInteger(value) || value < (field === 'price' ? 1 : 0)) {
      throw new HttpError(400, `${field === 'price' ? 'Harga jual' : 'HPP'} harus berupa angka yang valid.`);
    }
    data[field] = value;
  }

  if (!partial || has('stock')) {
    if (partial && has('stock')) {
      throw new HttpError(400, 'Perubahan stok harus menggunakan endpoint perubahan stok.');
    }
    if (has('stock') && (body.stock === null || body.stock === '')) {
      throw new HttpError(400, 'Stok harus berupa bilangan bulat nol atau lebih.');
    }
    const stock = Number(has('stock') ? body.stock : 0);
    if (!Number.isSafeInteger(stock) || stock < 0) {
      throw new HttpError(400, 'Stok harus berupa bilangan bulat nol atau lebih.');
    }
    data.stock = stock;
  }

  if (has('category')) {
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    if (category.length > 80) throw new HttpError(400, 'Kategori maksimal 80 karakter.');
    data.category = category || null;
  }

  if (has('description')) {
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (description.length > 2000) throw new HttpError(400, 'Deskripsi maksimal 2000 karakter.');
    data.description = description || null;
  }

  return data;
};

const persistImage = async (file) => {
  if (!file) return null;

  const extension = getImageExtension(file.buffer);
  if (!extension) throw new HttpError(415, 'Isi file bukan gambar JPG, PNG, atau WebP yang valid.');

  await fs.mkdir(uploadsDirectory, { recursive: true });
  const filename = `${crypto.randomUUID()}${extension}`;
  await fs.writeFile(path.join(uploadsDirectory, filename), file.buffer, { flag: 'wx' });
  return `/uploads/products/${filename}`;
};

const removeManagedImage = async (imageUrl) => {
  if (!imageUrl || !imageUrl.startsWith('/uploads/products/')) return;

  const filename = path.basename(imageUrl);
  try {
    await fs.unlink(path.join(uploadsDirectory, filename));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('[product image cleanup]', error);
    }
  }
};

const getAllProducts = async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: { deletedAt: null },
      select: publicProductFields,
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    return res.json({ success: true, message: 'Berhasil mengambil daftar produk.', data: products });
  } catch (error) {
    return respondWithError(res, error, 'getAllProducts');
  }
};

const getManageProducts = async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: { deletedAt: null },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    return res.json({ success: true, data: products });
  } catch (error) {
    return respondWithError(res, error, 'getManageProducts');
  }
};

const getProductById = async (req, res) => {
  try {
    const product = await prisma.product.findFirst({
      where: { id: req.params.id, deletedAt: null },
      select: publicProductFields,
    });

    if (!product) throw new HttpError(404, 'Produk tidak ditemukan.');
    return res.json({ success: true, data: product });
  } catch (error) {
    return respondWithError(res, error, 'getProductById');
  }
};

const createProduct = async (req, res) => {
  let imageUrl;
  try {
    const data = parseProductInput(req.body);
    imageUrl = await persistImage(req.file);
    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({ data: { ...data, imageUrl } });
      if (created.stock > 0) {
        await tx.stockLog.create({
          data: {
            productId: created.id,
            type: 'IN',
            qty: created.stock,
            note: 'Stok awal produk',
          },
        });
      }
      return created;
    });

    return res.status(201).json({
      success: true,
      message: 'Produk berhasil ditambahkan.',
      data: product,
    });
  } catch (error) {
    if (imageUrl) await removeManagedImage(imageUrl);
    return respondWithError(res, error, 'createProduct');
  }
};

const updateProduct = async (req, res) => {
  let newImageUrl;
  try {
    const data = parseProductInput(req.body, { partial: true });
    if (Object.keys(data).length === 0 && !req.file) {
      throw new HttpError(400, 'Tidak ada perubahan produk yang dikirim.');
    }

    const currentProduct = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!currentProduct || currentProduct.deletedAt) {
      throw new HttpError(404, 'Produk tidak ditemukan.');
    }

    newImageUrl = await persistImage(req.file);
    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: { ...data, ...(newImageUrl && { imageUrl: newImageUrl }) },
    });

    if (newImageUrl) await removeManagedImage(currentProduct.imageUrl);
    return res.json({ success: true, message: 'Produk berhasil diperbarui.', data: product });
  } catch (error) {
    if (newImageUrl) await removeManagedImage(newImageUrl);
    return respondWithError(res, error, 'updateProduct');
  }
};

const deleteProduct = async (req, res) => {
  try {
    const result = await prisma.product.updateMany({
      where: { id: req.params.id, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    if (result.count === 0) {
      const product = await prisma.product.findUnique({
        where: { id: req.params.id },
        select: { id: true },
      });
      if (!product) throw new HttpError(404, 'Produk tidak ditemukan.');
      throw new HttpError(409, 'Produk sudah dihapus dari katalog.');
    }

    return res.json({
      success: true,
      message: 'Produk berhasil dihapus dari katalog. Riwayat transaksi tetap tersimpan.',
    });
  } catch (error) {
    return respondWithError(res, error, 'deleteProduct');
  }
};

const updateStock = async (req, res) => {
  try {
    const quantity = Number(req.body.quantity);
    const type = req.body.type || 'IN';
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';

    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      throw new HttpError(400, 'Jumlah perubahan stok harus bilangan bulat lebih dari nol.');
    }
    if (!['IN', 'OUT'].includes(type)) {
      throw new HttpError(400, 'Jenis perubahan stok tidak valid.');
    }
    if (note.length > 191) throw new HttpError(400, 'Catatan maksimal 191 karakter.');

    const product = await prisma.$transaction(async (tx) => {
      const where = { id: req.params.id, deletedAt: null };
      if (type === 'OUT') where.stock = { gte: quantity };

      const result = await tx.product.updateMany({
        where,
        data: { stock: { [type === 'IN' ? 'increment' : 'decrement']: quantity } },
      });

      if (result.count === 0) {
        const exists = await tx.product.findUnique({
          where: { id: req.params.id },
          select: { id: true, deletedAt: true },
        });
        if (!exists || exists.deletedAt) throw new HttpError(404, 'Produk tidak ditemukan.');
        throw new HttpError(409, 'Stok tidak mencukupi untuk perubahan ini.');
      }

      await tx.stockLog.create({
        data: {
          productId: req.params.id,
          type,
          qty: quantity,
          note: note || 'Perubahan stok manual',
        },
      });

      return tx.product.findUnique({
        where: { id: req.params.id },
        select: publicProductFields,
      });
    });

    return res.json({ success: true, message: 'Stok berhasil diperbarui.', data: product });
  } catch (error) {
    return respondWithError(res, error, 'updateStock');
  }
};

module.exports = {
  createProduct,
  deleteProduct,
  getAllProducts,
  getManageProducts,
  getProductById,
  parseProductInput,
  updateProduct,
  updateStock,
};
