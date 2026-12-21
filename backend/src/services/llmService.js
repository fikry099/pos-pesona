const { GoogleGenAI } = require('@google/genai');

const MODEL = 'gemini-2.5-flash';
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
  limitWords,
  buildPublicMenu,
};
