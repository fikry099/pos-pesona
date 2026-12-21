const { GoogleGenAI, Type } = require('@google/genai');

const MODEL = 'gemini-3.5-flash-lite';
const MAX_TOTAL_COST = 999_999_999_999;
let client;

const getClient = () => {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi.');
  }

  if (!client) client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
};

const generateText = async (prompt) => {
  const result = await getClient().models.generateContent({
    model: MODEL,
    contents: prompt,
    config: { temperature: 0.2 },
  });

  const text = result.text;
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Gemini tidak menghasilkan jawaban.');
  }

  return text.trim();
};

const parseRupiahAmount = (value) => {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 && value <= MAX_TOTAL_COST ? value : null;
  }
  if (typeof value !== 'string') return null;

  const match = value.trim().replace(/^rp\s*/i, '')
    .match(/^(\d+(?:[.,]\d+)*)\s*(rb|ribu|k|jt|juta)?$/i);
  if (!match) return null;

  const [, rawAmount, suffix] = match;
  const isGroupedNumber = /^\d{1,3}(?:[.,]\d{3})+$/.test(rawAmount);
  const normalizedAmount = isGroupedNumber
    ? rawAmount.replace(/[.,]/g, '')
    : rawAmount.replace(/\./g, '').replace(',', '.');
  const amount = Number(normalizedAmount);
  const multiplier = !suffix
    ? 1
    : ['rb', 'ribu', 'k'].includes(suffix.toLowerCase())
      ? 1000
      : 1000000;
  const totalCost = Math.round(amount * multiplier);

  return Number.isSafeInteger(totalCost)
    && totalCost >= 0
    && totalCost <= MAX_TOTAL_COST
    ? totalCost
    : null;
};

const purchaseUnits = new Set(['GRAM', 'KILOGRAM', 'MILLILITER', 'LITER', 'PIECE']);
const unitAliases = {
  G: 'GRAM',
  GR: 'GRAM',
  GRAM: 'GRAM',
  GRAMS: 'GRAM',
  KG: 'KILOGRAM',
  KILO: 'KILOGRAM',
  KILOGRAM: 'KILOGRAM',
  KILOGRAMS: 'KILOGRAM',
  ML: 'MILLILITER',
  MILLILITER: 'MILLILITER',
  MILLILITERS: 'MILLILITER',
  L: 'LITER',
  LT: 'LITER',
  LITER: 'LITER',
  LITERS: 'LITER',
  PCS: 'PIECE',
  PC: 'PIECE',
  BIJI: 'PIECE',
  PIECE: 'PIECE',
};

const normalizePreOrderCustomerName = (value) => {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim()
    .replace(/\s+/g, ' ')
    .replace(/^(?:(?:pak|bapak|bu|ibu|mas|mbak|kak)\.?\s+)+/i, '')
    .trim()
    .slice(0, 100);
  return cleaned || null;
};

const normalizeIngredientName = (value) => value
  .normalize('NFKC')
  .trim()
  .replace(/\s+/g, ' ')
  .toLocaleLowerCase('id-ID');

const findIngredientMatches = (name, ingredientList = []) => {
  if (typeof name !== 'string' || !name.trim()) return [];
  const normalizedName = normalizeIngredientName(name);
  const exactMatches = ingredientList.filter(
    (item) => normalizeIngredientName(item.name) === normalizedName,
  );
  return exactMatches.length
    ? exactMatches
    : ingredientList.filter(
      (item) => normalizeIngredientName(item.name).includes(normalizedName),
    );
};

const normalizeOwnerMessageIntent = (intent, ingredientList = []) => {
  if (!intent || !['QUERY', 'RECORD_PURCHASE', 'APPROVE_PREORDER'].includes(intent.action)) {
    throw new Error('Gemini mengembalikan action yang tidak valid.');
  }
  if (intent.action === 'QUERY') return { action: 'QUERY' };
  if (intent.action === 'APPROVE_PREORDER') {
    const invoiceNo = typeof intent.invoiceNo === 'string'
      ? intent.invoiceNo.trim().toUpperCase().slice(0, 80) || null
      : null;
    return {
      action: 'APPROVE_PREORDER',
      invoiceNo,
      customerName: normalizePreOrderCustomerName(intent.customerName),
    };
  }

  const providedName = typeof intent.ingredientName === 'string'
    ? intent.ingredientName.trim()
    : '';
  const ingredientMatches = findIngredientMatches(providedName, ingredientList);
  const ingredient = ingredientMatches.length === 1 ? ingredientMatches[0] : null;
  const rawUnit = typeof intent.unit === 'string' ? intent.unit.trim().toUpperCase() : '';
  const unit = unitAliases[rawUnit]
    || (purchaseUnits.has(rawUnit) ? rawUnit : rawUnit ? 'INVALID' : null);
  const quantity = typeof intent.quantity === 'number'
    && Number.isFinite(intent.quantity)
    && intent.quantity > 0
    ? intent.quantity
    : null;
  const note = typeof intent.note === 'string' ? intent.note.trim().slice(0, 191) : '';

  return {
    action: 'RECORD_PURCHASE',
    ingredientName: ingredient?.name || (providedName ? providedName.slice(0, 120) : null),
    ingredientId: ingredient?.id || null,
    ...(ingredientMatches.length > 1 && {
      ingredientCandidates: ingredientMatches.map(({ id, name }) => ({ id, name })),
    }),
    quantity,
    unit,
    totalCost: parseRupiahAmount(intent.totalCost),
    note: note || null,
  };
};

const parseOwnerMessageIntent = async (message, ingredientList) => {
  const result = await getClient().models.generateContent({
    model: MODEL,
    contents: [
      'Klasifikasikan pesan owner POS Pesona sebagai QUERY, RECORD_PURCHASE, atau APPROVE_PREORDER.',
      'RECORD_PURCHASE hanya untuk pesan yang jelas mencatat pembelian/pengeluaran bahan baku.',
      'APPROVE_PREORDER hanya jika owner secara jelas meminta menyetujui/ACC pre-order yang masih menunggu, misalnya "preorder atas nama Pak Andi disetujui ya" atau "ACC INV-20261221-ACAF2EC8". Pertanyaan apakah pesanan sudah disetujui adalah QUERY, bukan perintah approve.',
      'Untuk APPROVE_PREORDER, ekstrak invoiceNo persis seperti tertulis atau null jika tidak ada; ekstrak customerName dan hilangkan sapaan umum seperti Pak, Bu, Mas, atau Mbak. Jangan mengarang identitas.',
      'Isi null untuk field yang tidak relevan dengan action.',
      'Untuk QUERY, jangan mengubah atau menyimpan data.',
      'Cocokkan ingredientId hanya dari bahan aktif dengan nama yang cocok tepat atau alias/contains yang hanya menunjuk ke satu bahan. Jika ambigu atau tidak cocok, gunakan null.',
      'quantity harus angka positif atau null; unit gunakan salah satu enum yang tersedia atau null.',
      'totalCost harus angka rupiah bulat (contoh "100rb" menjadi 100000, "50k" menjadi 50000), atau null jika tidak jelas.',
      'Jangan mengarang nominal, jumlah, satuan, nama, atau ID.',
      `Daftar bahan aktif: ${JSON.stringify(ingredientList.map(({ id, name, baseUnit }) => ({
        id,
        name,
        baseUnit,
      })))}`,
      `Pesan owner: ${message}`,
    ].join('\n'),
    config: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, enum: ['QUERY', 'RECORD_PURCHASE', 'APPROVE_PREORDER'] },
          ingredientName: { type: Type.STRING, nullable: true },
          ingredientId: { type: Type.STRING, nullable: true },
          quantity: { type: Type.NUMBER, nullable: true },
          unit: {
            type: Type.STRING,
            enum: [...purchaseUnits],
            nullable: true,
          },
          totalCost: { type: Type.NUMBER, nullable: true },
          note: { type: Type.STRING, nullable: true },
          invoiceNo: { type: Type.STRING, nullable: true },
          customerName: { type: Type.STRING, nullable: true },
        },
        required: [
          'action',
          'ingredientName',
          'ingredientId',
          'quantity',
          'unit',
          'totalCost',
          'note',
          'invoiceNo',
          'customerName',
        ],
      },
    },
  });

  if (typeof result.text !== 'string' || !result.text.trim()) {
    throw new Error('Gemini tidak menghasilkan intent owner.');
  }

  let parsed;
  try {
    parsed = JSON.parse(result.text);
  } catch (error) {
    throw new Error('Gemini menghasilkan intent yang bukan JSON valid.', { cause: error });
  }
  return normalizeOwnerMessageIntent(parsed, ingredientList);
};

const parseOwnerPurchaseDetails = async (message, ingredientList, pendingPurchase) => {
  const result = await getClient().models.generateContent({
    model: MODEL,
    contents: [
      'Ekstrak detail pembelian bahan baku yang baru disebut owner pada pesan lanjutan untuk melengkapi draft.',
      'Pesan dapat singkat seperti "3 kg", "150rb", atau nama bahan. Ambil hanya informasi yang benar-benar tertulis di pesan ini; jangan menyalin nilai dari draft dan gunakan null untuk field yang tidak disebut.',
      'Untuk ingredientName, gunakan nama bahan dari daftar. ingredientId hanya boleh diisi jika nama cocok tepat atau hanya ada satu bahan aktif yang mengandung nama alias tersebut; jika ambigu atau tidak cocok, gunakan null.',
      'quantity harus angka positif atau null; unit harus salah satu enum yang tersedia atau null; totalCost harus angka rupiah bulat (contoh "150rb" menjadi 150000) atau null.',
      `Draft saat ini: ${JSON.stringify({
        ingredientName: pendingPurchase.ingredientName,
        quantity: pendingPurchase.quantity,
        unit: pendingPurchase.unit,
        totalCost: pendingPurchase.totalCost,
      })}`,
      `Daftar bahan aktif: ${JSON.stringify(ingredientList.map(({ id, name, baseUnit }) => ({
        id,
        name,
        baseUnit,
      })))}`,
      `Pesan lanjutan owner: ${message}`,
    ].join('\n'),
    config: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          ingredientName: { type: Type.STRING, nullable: true },
          ingredientId: { type: Type.STRING, nullable: true },
          quantity: { type: Type.NUMBER, nullable: true },
          unit: {
            type: Type.STRING,
            enum: [...purchaseUnits],
            nullable: true,
          },
          totalCost: { type: Type.NUMBER, nullable: true },
          note: { type: Type.STRING, nullable: true },
        },
        required: [
          'ingredientName',
          'ingredientId',
          'quantity',
          'unit',
          'totalCost',
          'note',
        ],
      },
    },
  });

  if (typeof result.text !== 'string' || !result.text.trim()) {
    throw new Error('Gemini tidak menghasilkan detail pembelian lanjutan.');
  }

  let parsed;
  try {
    parsed = JSON.parse(result.text);
  } catch (error) {
    throw new Error('Gemini menghasilkan detail pembelian yang bukan JSON valid.', { cause: error });
  }
  return normalizeOwnerMessageIntent({ ...parsed, action: 'RECORD_PURCHASE' }, ingredientList);
};

const limitWords = (text, maximum) => {
  const words = text.trim().split(/\s+/);
  return words.length > maximum ? words.slice(0, maximum).join(' ') : text.trim();
};

const generateDailyClosingBrief = async (data) => {
  const text = await generateText([
    'Buat ringkasan tutup warung harian dalam bahasa Indonesia yang ramah, rapi, dan mudah dibaca di WhatsApp.',
    'Sertakan omzet, jumlah transaksi selesai, menu terlaris, stok bahan baku yang menipis, dan saran restok jika tersedia.',
    'Gunakan hanya data yang diberikan, jangan mengarang nilai atau rekomendasi kuantitas.',
    'Maksimal 150 kata.',
    `Data laporan: ${JSON.stringify(data)}`,
  ].join('\n'));

  return limitWords(text, 150);
};

const buildPublicMenu = (menuList) => menuList.map((product) => ({
  name: product.name,
  category: product.category,
  description: product.description,
  price: product.price,
  availability: product.stock > 0 ? 'tersedia' : 'habis',
}));

const answerOwnerQuestion = async (question, contextData) => generateText([
  'Anda adalah asisten operasional POS Pesona yang menjawab pertanyaan OWNER.',
  'Jawab dalam bahasa Indonesia dengan ringkas, ramah, dan hanya berdasarkan konteks data aktual berikut.',
  'Format untuk WhatsApp: gunakan *tebal* dengan satu bintang, jangan gunakan **teks** atau heading #. Susun daftar dengan baris baru, pemisah ━━━━━━━━━━━━━━, dan emoji secukupnya.',
  'Jangan tampilkan tanggal atau waktu dalam format ISO mentah; gunakan waktu lokal Indonesia dengan format seperti 22 Des 2026, 02.38 WIB.',
  'Mode default adalah RINGKAS. Untuk pertanyaan umum seperti info hari ini, ringkasan, transaksi, omzet, atau orderan hari ini, jangan tampilkan daftar pesanan atau data pelanggan seperti nomor WhatsApp, alamat, invoice, dan rincian menu.',
  'Dalam mode RINGKAS, tampilkan omzet dari revenue, jumlah transaksi selesai dari completedTransactionCount, jumlah pre-order PENDING dan total nilainya (jumlahkan totalAmount hanya untuk orders berstatus PENDING), serta status stok secara singkat dari lowStockIngredients. Jangan tampilkan rincian pesanan.',
  'Akhiri jawaban mode RINGKAS dengan satu baris persis: Balas *detail preorder* untuk lihat rincian pesanan.',
  'Gunakan mode DETAIL hanya jika owner secara eksplisit meminta detail/daftar pre-order, misalnya "detail preorder", "daftar preorder", "siapa saja yang preorder", atau "rincian pesanan".',
  'Dalam mode DETAIL, tampilkan nama pelanggan, nomor WhatsApp, invoice, metode ambil atau delivery (serta alamat jika delivery), jadwal lokal, setiap menu dan jumlah pada baris terpisah, total tiap pesanan, dan total nilai keseluruhan di bagian bawah.',
  'Jika pendingApprovalCount bernilai 0, jelaskan bahwa tidak ada pesanan yang menunggu persetujuan hari ini; jangan menyamakan jumlah total pesanan dengan jumlah yang masih pending.',
  'Untuk omzet, stok, dan pengeluaran, tetap ringkas dan formatkan nominal rupiah seperti Rp110.000.',
  'Jangan mengarang angka. Jika data tidak tersedia, jelaskan bahwa informasinya tidak tersedia.',
  `Konteks database: ${JSON.stringify(contextData)}`,
  `Pertanyaan owner: ${question}`,
].join('\n'));

const answerCustomerQuestion = async (question, menuList) => {
  const financialQuestion = /\b(omzet|pendapatan|penghasilan|keuangan|transaksi|penjualan|laba|untung|profit|modal|hpp|cashflow|arus kas|pemasukan)\b/i;
  if (financialQuestion.test(question)) {
    return 'Maaf, saya hanya bisa membantu informasi menu, harga, dan ketersediaan.';
  }

  return generateText([
    'Anda adalah asisten menu untuk pelanggan POS Pesona.',
    'Jawab hanya tentang nama menu, deskripsi, harga, dan ketersediaan berdasarkan katalog berikut.',
    'Jangan pernah menyampaikan omzet, pendapatan, transaksi, biaya, keuntungan, atau informasi keuangan/operasional internal.',
    'Jika ditanya hal di luar katalog atau keuangan warung, jawab sopan bahwa Anda hanya dapat membantu informasi menu.',
    'Jangan mengarang harga, bahan, atau ketersediaan.',
    `Katalog publik: ${JSON.stringify(buildPublicMenu(menuList))}`,
    `Pertanyaan pelanggan: ${question}`,
  ].join('\n'));
};

module.exports = {
  generateDailyClosingBrief,
  answerOwnerQuestion,
  answerCustomerQuestion,
  parseOwnerMessageIntent,
  parseOwnerPurchaseDetails,
  normalizeOwnerMessageIntent,
  normalizePreOrderCustomerName,
  findIngredientMatches,
  parseRupiahAmount,
  limitWords,
  buildPublicMenu,
};
