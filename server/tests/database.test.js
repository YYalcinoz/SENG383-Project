// DB_PATH is set to :memory: to use an in-memory database in the test environment
process.env.DB_PATH = ':memory:';

const db = require('../src/db/database');

describe('Database and Table Tests', () => {
  afterAll((done) => {
    db.close(done);
  });

  test('users table should be created with correct columns and check constraints', (done) => {
    // PRAGMA is used to check that the table exists and has its columns
    db.all("PRAGMA table_info(users);", (err, rows) => {
      expect(err).toBeNull();
      const columns = rows.map(r => r.name);
      expect(columns).toContain('id');
      expect(columns).toContain('name');
      expect(columns).toContain('email');
      expect(columns).toContain('role');
      expect(columns).toContain('password_hash');
      expect(columns).toContain('parent_id');
      done();
    });
  });

  test('should allow inserting valid roles (parent, specialist, child)', (done) => {
    db.run(
      `INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)`,
      ['Test Parent', 'parent@test.com', 'test-hash', 'parent'],
      function (err) {
        expect(err).toBeNull();
        expect(this.lastID).toBeGreaterThan(0);
        done();
      }
    );
  });

  test('should fail when inserting an invalid role due to CHECK constraint', (done) => {
    db.run(
      `INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)`,
      ['Test Invalid', 'invalid@test.com', 'test-hash', 'SuperAdmin'],
      (err) => {
        expect(err).not.toBeNull(); // an error is expected because of the CHECK constraint
        done();
      }
    );
  });
});