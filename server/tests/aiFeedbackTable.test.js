process.env.DB_PATH = ':memory:';

const db = require('../src/db/database');
const { run, get } = require('../src/db/helpers');

describe('ai_feedback', () => {
  let childId, parentId, specialistId;

  const insertUser = (email, role, parent = null) =>
    run('INSERT INTO users (name, email, password_hash, role, parent_id) VALUES (?, ?, ?, ?, ?)', [
      email,
      email,
      'test-hash',
      role,
      parent,
    ]);

  // A valid rating; each test changes only the field it is trying
  const addFeedback = (changes = {}) => {
    const feedback = {
      child_id: childId,
      user_id: parentId,
      week_start: '2026-11-16',
      rating: 'helpful',
      ...changes,
    };
    return run('INSERT INTO ai_feedback (child_id, user_id, week_start, rating) VALUES (?, ?, ?, ?)', [
      feedback.child_id,
      feedback.user_id,
      feedback.week_start,
      feedback.rating,
    ]);
  };

  beforeAll(async () => {
    parentId = (await insertUser('p@test.com', 'parent')).lastID;
    childId = (await insertUser('c@test.com', 'child', parentId)).lastID;
    specialistId = (await insertUser('s@test.com', 'specialist')).lastID;
  });

  beforeEach(async () => {
    await run('DELETE FROM ai_feedback');
  });

  afterAll((done) => {
    db.close(done);
  });

  test('stores a rating with its creation time', async () => {
    const { lastID } = await addFeedback();
    const row = await get('SELECT * FROM ai_feedback WHERE id = ?', [lastID]);

    expect(row).toMatchObject({ child_id: childId, user_id: parentId, week_start: '2026-11-16', rating: 'helpful' });
    expect(row.created_at).toBeTruthy();
  });

  test.each(['helpful', 'incorrect'])('accepts the rating "%s"', async (rating) => {
    expect((await addFeedback({ rating })).changes).toBe(1);
  });

  test.each(['Helpful', 'wrong', ''])('rejects the rating "%s"', async (rating) => {
    await expect(addFeedback({ rating })).rejects.toThrow(/CHECK/);
  });

  test.each(['child_id', 'user_id', 'week_start', 'rating'])('rejects a rating without %s', async (field) => {
    await expect(addFeedback({ [field]: null })).rejects.toThrow(/NOT NULL/);
  });

  test.each([
    ['a Tuesday', '2026-11-17'],
    ['a Sunday', '2026-11-22'],
    ['another format', '16-11-2026'],
    ['a day that does not exist', '2026-02-30'],
    ['a date with a time', '2026-11-16 00:00'],
  ])('rejects a week_start that is %s', async (_name, weekStart) => {
    await expect(addFeedback({ week_start: weekStart })).rejects.toThrow(/CHECK/);
  });

  test('accepts the Monday of another year', async () => {
    expect((await addFeedback({ week_start: '2027-01-04' })).changes).toBe(1);
  });

  test('one user can rate one week of one child only once', async () => {
    await addFeedback();
    await expect(addFeedback({ rating: 'incorrect' })).rejects.toThrow(/UNIQUE/);
  });

  test('another user, another week or another child is a separate rating', async () => {
    await addFeedback();
    const otherChildId = (await insertUser(`c${Date.now()}@test.com`, 'child', parentId)).lastID;

    expect((await addFeedback({ user_id: specialistId })).changes).toBe(1);
    expect((await addFeedback({ week_start: '2026-11-23' })).changes).toBe(1);
    expect((await addFeedback({ child_id: otherChildId })).changes).toBe(1);
  });
});
