// src/routes/productRoutes.js
const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { uploadProductImage } = require('../middleware/productUpload');
const {
  getAllProducts,
  getManageProducts,
  getProductById,
  createProduct,
  deleteProduct,
  updateProduct,
  updateStock
} = require('../controllers/productController');

router.get('/', getAllProducts);
router.get('/manage', authenticate, authorize('OWNER'), getManageProducts);
router.get('/:id', getProductById);
router.post('/', authenticate, authorize('OWNER'), uploadProductImage, createProduct);
router.delete('/:id', authenticate, authorize('OWNER'), deleteProduct);
router.patch('/:id', authenticate, authorize('OWNER'), uploadProductImage, updateProduct);
router.patch('/:id/stock', authenticate, authorize('KASIR', 'OWNER'), updateStock);

module.exports = router;