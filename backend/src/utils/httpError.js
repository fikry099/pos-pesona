class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const respondWithError = (res, error, context) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ success: false, message: error.message });
  }

  if (error.code === 'P2025') {
    return res.status(404).json({ success: false, message: 'Data tidak ditemukan.' });
  }

  if (error.code === 'P2002') {
    return res.status(409).json({ success: false, message: 'Data tersebut sudah terdaftar.' });
  }

  console.error(`[${context}]`, error);
  return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server.' });
};

module.exports = { HttpError, respondWithError };
