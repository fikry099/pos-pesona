// src/index.js
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET harus diatur dengan minimal 32 karakter sebelum server dijalankan.');
}

// Import Routes
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const expenseRoutes = require('./routes/expenseRoutes');
const predictionRoutes = require('./routes/predictionRoutes');
const ingredientRoutes = require('./routes/ingredientRoutes');
const whatsappRoutes = require('./routes/whatsappRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

// Middlewares
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin tidak diizinkan.'));
  },
}));
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads'), {
  dotfiles: 'deny',
  index: false,
  maxAge: '1d',
}));

// Main Routes Prefix
app.use('/api/products', productRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/predictions', predictionRoutes);
app.use('/api/ingredients', ingredientRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/auth', authRoutes);

// Health Check
app.get('/', (req, res) => {
  res.json({
    message: '🚀 API POS Ayam Geprek Pesona Berhasil Jalan!',
    status: 'Server Aktif'
  });
});

app.use((req, res) => {
  return res.status(404).json({ success: false, message: 'Endpoint tidak ditemukan.' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  console.error('[unhandled request error]', error);
  return res.status(error.status || 500).json({
    success: false,
    message: error.status ? error.message : 'Terjadi kesalahan pada server.',
  });
});

// Jalankan Server
app.listen(PORT, () => {
  console.log(`=================================`);
  console.log(`🟢 Server POS running on http://localhost:${PORT}`);
  console.log(`=================================`);
});