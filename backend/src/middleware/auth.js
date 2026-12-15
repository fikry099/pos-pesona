const jwt = require('jsonwebtoken');

const authenticate = (req, res, next) => {
  const authorization = req.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null;

  if (!token) {
    return res.status(401).json({ success: false, message: 'Silakan login untuk melanjutkan.' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.id, role: payload.role };
    return next();
  } catch {
    return res.status(401).json({ success: false, message: 'Sesi tidak valid atau telah berakhir.' });
  }
};

const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'Anda tidak memiliki akses.' });
  }

  return next();
};

const optionalAuthenticate = (req, res, next) => {
  const authorization = req.get('authorization');
  if (!authorization) return next();
  return authenticate(req, res, next);
};

module.exports = { authenticate, authorize, optionalAuthenticate };
