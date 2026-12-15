const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config');

// The user id in a token: the login writes it as plain digits (String(user.id)). Only that
// form is accepted; Number() alone would also turn '1e1', '0x7', ' 7' or '7.0' into an id.
const USER_ID = /^[1-9]\d*$/;

function authenticate(req, res, next) {
  const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization || '');

  if (!match) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    // The algorithms list is required: we do not trust the token's own "alg" field
    const payload = jwt.verify(match[1], jwtSecret, { algorithms: ['HS256'] });
    const id = USER_ID.test(payload.sub) ? Number(payload.sub) : NaN;

    if (!Number.isSafeInteger(id)) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    req.user = { id, role: payload.role };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    // If authenticate is forgotten, stay on the safe side and return 401, not 500
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to do this' });
    }

    next();
  };
}

module.exports = { authenticate, requireRole };
