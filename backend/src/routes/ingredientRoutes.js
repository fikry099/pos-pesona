const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const {
  archiveIngredient,
  createAdjustment,
  createIngredient,
  createPurchase,
  getIngredients,
  getMovements,
  getPurchases,
  getRecipes,
  saveRecipe,
  updateIngredient,
} = require('../controllers/ingredientController');

const router = express.Router();
router.use(authenticate, authorize('OWNER'));

router.get('/', getIngredients);
router.post('/', createIngredient);
router.patch('/:id', updateIngredient);
router.delete('/:id', archiveIngredient);
router.post('/:id/adjustments', createAdjustment);
router.get('/purchases', getPurchases);
router.post('/purchases', createPurchase);
router.get('/movements', getMovements);
router.get('/recipes', getRecipes);
router.put('/recipes/:productId', saveRecipe);

module.exports = router;
