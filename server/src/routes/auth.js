const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config');
const { get } = require('../db/helpers');
const { authenticate } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// So that bcrypt also runs when the user does not exist: otherwise the response time
// would reveal which emails are registered
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 10);

router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body || {};

  // An email of only spaces is missing too. The password is not trimmed: it may start or
  // end with a space on purpose.
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  // Emails are stored in lower case; logging in with " Ayse@Example.com " works too
  const normalizedEmail = email.trim().toLowerCase();
  const user = await get('SELECT id, name, role, password_hash FROM users WHERE email = ?', [
    normalizedEmail,
  ]);
  const passwordMatches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

  if (!user || !passwordMatches) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const token = jwt.sign({ sub: String(user.id), role: user.role }, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '2h',
  });

  res.json({ token, user: { id: user.id, name: user.name, role: user.role } });
});

router.get('/me', authenticate, async (req, res) => {
  const user = await get('SELECT id, name, role FROM users WHERE id = ?', [req.user.id]);

  if (!user) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  res.json({ user });
});

module.exports = router;
