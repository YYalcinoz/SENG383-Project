const crypto = require('crypto');
const path = require('path');

// Reads server/.env if there is one; does not overwrite environment variables that are already set
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });

// We do not put a fixed secret in the repository. Without .env the app still runs;
// the only difference is that old tokens become invalid when the server restarts.
const jwtSecret = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

if (!process.env.JWT_SECRET && process.env.NODE_ENV !== 'test') {
  console.warn('JWT_SECRET is not set: using a random secret, so logins end when the server restarts.');
}

// M6: uploaded documents are stored in this folder under random names (see
// routes/documents.js). It is in .gitignore; tests point it to a temporary folder.
const uploadDir = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.resolve(__dirname, '../uploads');

module.exports = { jwtSecret, uploadDir };
