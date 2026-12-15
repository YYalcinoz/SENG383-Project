require('../config');

const path = require('path');

// The database path in one place: the connection and the seed use the same file
module.exports = process.env.DB_PATH || path.resolve(__dirname, '../../database.db');
