const LOOKBACK_DAYS = 90;
const HORIZON_DAYS = 1;
const MIN_REGRESSION_HISTORY_DAYS = 56;
const MIN_REGRESSION_SALES_DAYS = 8;
const MIN_BASELINE_HISTORY_DAYS = 14;
const MIN_BASELINE_SALES_DAYS = 3;
const BUSINESS_TIME_ZONE = 'Asia/Makassar';
const FORECASTABLE_STATUSES = new Set(['APPROVED', 'PROCESSING', 'COMPLETED']);
const dateFormatter = new Intl.DateTimeFormat('en', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const getBusinessDateKey = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const parts = Object.fromEntries(
    dateFormatter.formatToParts(date).map(({ type, value: partValue }) => [type, partValue]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
};

const addDays = (dateKey, quantity) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + quantity);
  return date.toISOString().slice(0, 10);
};

const daysBetween = (startDateKey, endDateKey) => {
  const start = new Date(`${startDateKey}T00:00:00.000Z`);
  const end = new Date(`${endDateKey}T00:00:00.000Z`);
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
};

const buildFeatures = (values, index, dateKey, scale) => {
  const weekDay = new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
  const features = [
    1,
    index / (LOOKBACK_DAYS - 1),
    (values[index - 7] || 0) / scale,
  ];

  for (let day = 1; day <= 6; day += 1) {
    features.push(weekDay === day ? 1 : 0);
  }

  return features;
};

const solveLinearSystem = (matrix, vector) => {
  const size = vector.length;
  const rows = matrix.map((row, index) => [...row, vector[index]]);

  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    }

    if (Math.abs(rows[pivot][column]) < 1e-10) return null;
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];

    const divisor = rows[column][column];
    for (let entry = column; entry <= size; entry += 1) {
      rows[column][entry] /= divisor;
    }

    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = rows[row][column];
      for (let entry = column; entry <= size; entry += 1) {
        rows[row][entry] -= factor * rows[column][entry];
      }
    }
  }

  return rows.map((row) => row[size]);
};

const trainRidgeRegression = (values, dates, scale) => {
  const featureCount = 9;
  const matrix = Array.from({ length: featureCount }, () => Array(featureCount).fill(0));
  const vector = Array(featureCount).fill(0);
  let samples = 0;

  for (let index = 7; index < values.length; index += 1) {
    const features = buildFeatures(values, index, dates[index], scale);
    const target = values[index] / scale;
    for (let row = 0; row < featureCount; row += 1) {
      vector[row] += features[row] * target;
      for (let column = 0; column < featureCount; column += 1) {
        matrix[row][column] += features[row] * features[column];
      }
    }
    samples += 1;
  }

  if (samples < featureCount) return null;

  for (let index = 1; index < featureCount; index += 1) {
    matrix[index][index] += 0.1;
  }

  const weights = solveLinearSystem(matrix, vector);
  return weights && weights.every(Number.isFinite) ? weights : null;
};

const roundDemand = (value) => Math.round(value * 100) / 100;

const forecastProduct = (product, salesByDate, todayKey) => {
  const windowStart = addDays(todayKey, -(LOOKBACK_DAYS - 1));
  const productCreatedKey = product.createdAt ? getBusinessDateKey(product.createdAt) : windowStart;
  const startKey = productCreatedKey && productCreatedKey > windowStart ? productCreatedKey : windowStart;
  const historyDays = Math.max(0, daysBetween(startKey, todayKey) + 1);
  const dates = Array.from({ length: historyDays }, (_, index) => addDays(startKey, index));
  const values = dates.map((date) => salesByDate.get(date) || 0);
  const salesDays = values.filter((quantity) => quantity > 0).length;
  const historyTotal = values.reduce((total, quantity) => total + quantity, 0);
  const scale = Math.max(historyTotal / Math.max(historyDays, 1), 1);

  let model = 'INSUFFICIENT_HISTORY';
  let weights = null;
  let baseline = null;

  if (historyDays >= MIN_REGRESSION_HISTORY_DAYS && salesDays >= MIN_REGRESSION_SALES_DAYS) {
    weights = trainRidgeRegression(values, dates, scale);
    if (weights) model = 'RIDGE_REGRESSION';
  }

  if (
    model === 'INSUFFICIENT_HISTORY' &&
    historyDays >= MIN_BASELINE_HISTORY_DAYS &&
    salesDays >= MIN_BASELINE_SALES_DAYS
  ) {
    const recentValues = values.slice(-MIN_BASELINE_HISTORY_DAYS);
    baseline = recentValues.reduce((total, quantity) => total + quantity, 0) / recentValues.length;
    model = 'MOVING_AVERAGE';
  }

  const forecastDate = addDays(todayKey, HORIZON_DAYS);
  let predictedDemandTomorrow = null;
  if (model !== 'INSUFFICIENT_HISTORY') {
    const predicted = weights
      ? buildFeatures(values, values.length, forecastDate, scale)
        .reduce((total, feature, featureIndex) => total + feature * weights[featureIndex], 0) * scale
      : baseline;
    predictedDemandTomorrow = roundDemand(Math.max(0, predicted));
  }

  const currentStock = Number(product.stock);
  const projectedStockTomorrow = predictedDemandTomorrow === null
    ? null
    : roundDemand(Math.max(0, currentStock - predictedDemandTomorrow));
  const recommendedRestockQtyTomorrow = predictedDemandTomorrow === null
    ? null
    : Math.max(0, Math.ceil(predictedDemandTomorrow - currentStock));

  return {
    productId: product.id,
    name: product.name,
    category: product.category,
    imageUrl: product.imageUrl,
    currentStock,
    historyDays,
    salesDays,
    model,
    predictedDemandTomorrow,
    projectedStockTomorrow,
    recommendedRestockQtyTomorrow,
  };
};

const createStockForecast = ({ products, transactions, now = new Date() }) => {
  const todayKey = getBusinessDateKey(now);
  const windowStart = addDays(todayKey, -(LOOKBACK_DAYS - 1));
  const salesByProduct = new Map(products.map((product) => [product.id, new Map()]));

  for (const transaction of transactions) {
    if (!FORECASTABLE_STATUSES.has(transaction.status)) continue;
    const dateKey = getBusinessDateKey(transaction.createdAt);
    if (!dateKey || dateKey < windowStart || dateKey > todayKey) continue;

    for (const detail of transaction.details) {
      const salesByDate = salesByProduct.get(detail.productId);
      const quantity = Number(detail.qty);
      if (!salesByDate || !Number.isSafeInteger(quantity) || quantity <= 0) continue;
      salesByDate.set(dateKey, (salesByDate.get(dateKey) || 0) + quantity);
    }
  }

  return {
    generatedAt: now.toISOString(),
    timeZone: BUSINESS_TIME_ZONE,
    lookbackDays: LOOKBACK_DAYS,
    horizonDays: HORIZON_DAYS,
    targetDate: addDays(todayKey, HORIZON_DAYS),
    items: products.map((product) => forecastProduct(
      product,
      salesByProduct.get(product.id),
      todayKey,
    )),
  };
};

module.exports = {
  BUSINESS_TIME_ZONE,
  FORECASTABLE_STATUSES,
  HORIZON_DAYS,
  LOOKBACK_DAYS,
  createStockForecast,
  getBusinessDateKey,
};
