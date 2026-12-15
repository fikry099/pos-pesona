const multer = require('multer');
const path = require('path');

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    if (!allowedTypes.has(file.mimetype)) {
      return callback(new Error('Foto harus berformat JPG, PNG, atau WebP.'));
    }

    return callback(null, true);
  },
});

const uploadProductImage = (req, res, next) => {
  upload.single('image')(req, res, (error) => {
    if (!error) return next();

    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ success: false, message: 'Ukuran foto maksimal 5 MB.' });
    }

    if (error instanceof multer.MulterError) {
      return res.status(400).json({ success: false, message: 'Unggahan foto tidak valid.' });
    }

    return res.status(415).json({
      success: false,
      message: error.message || 'Foto harus berformat JPG, PNG, atau WebP.',
    });
  });
};

const getImageExtension = (buffer) => {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) return '.png';

  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }

  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) return '.webp';

  return null;
};

const uploadsDirectory = path.resolve(__dirname, '../../uploads/products');

module.exports = { getImageExtension, uploadProductImage, uploadsDirectory };
