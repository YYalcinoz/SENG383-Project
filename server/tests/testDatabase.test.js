const dbPath = require('../src/db/path');

// tests/setup/memoryDatabase.js runs before this file; without it the server would use
// server/database.db, the developer's own database
test('a test file that does not choose a database uses one in memory', () => {
  expect(dbPath).toBe(':memory:');
});
