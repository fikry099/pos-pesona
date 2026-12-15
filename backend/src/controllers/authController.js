const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { HttpError, respondWithError } = require('../utils/httpError');

const login = async (req, res) => {
  try {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      throw new HttpError(400, 'Username dan password wajib diisi.');
    }

    const user = await prisma.user.findUnique({ where: { username } });
    const isBcryptHash = user && /^\$2[aby]\$\d\d\$/.test(user.password);
    const passwordMatches = user && (
      isBcryptHash
        ? await bcrypt.compare(password, user.password)
        : password === user.password
    );

    if (!passwordMatches) {
      throw new HttpError(401, 'Username atau password salah.');
    }

    if (!isBcryptHash) {
      const hashedPassword = await bcrypt.hash(password, 12);
      await prisma.user.update({
        where: { id: user.id },
        data: { password: hashedPassword },
      });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
      throw new HttpError(503, 'Autentikasi belum dikonfigurasi dengan aman di server.');
    }

    const token = jwt.sign(
      { id: user.id, role: user.role },
      secret,
      { expiresIn: '1d' },
    );

    return res.json({
      success: true,
      message: 'Login berhasil.',
      data: {
        token,
        user: {
          id: user.id,
          name: user.name,
          username: user.username,
          role: user.role,
        },
      },
    });
  } catch (error) {
    return respondWithError(res, error, 'login');
  }
};

module.exports = { login };
