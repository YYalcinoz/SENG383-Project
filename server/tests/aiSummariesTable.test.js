process.env.DB_PATH = ':memory:';

const db = require('../src/db/database');
const { run, get } = require('../src/db/helpers');

// HLX-119: the stored AI summaries
describe('ai_summaries', () => {
  let childId, otherChildId;
  const HASH = 'a'.repeat(64);

  const insertUser = (email, role, parent = null) =>
    run('INSERT INTO users (name, email, password_hash, role, parent_id) VALUES (?, ?, ?, ?, ?)', [
      email,
      email,
      'test-hash',
      role,
      parent,
    ]);

  // A valid summary; each test changes only the field it is trying
  const addSummary = (changes = {}) => {
    const summary = {
      child_id: childId,
      week_start: '2026-11-16',
      role: 'parent',
      input_hash: HASH,
      text: 'A summary.',
      ...changes,
    };
    return run('INSERT INTO ai_summaries (child_id, week_start, role, input_hash, text) VALUES (?, ?, ?, ?, ?)', [
      summary.child_id,
      summary.week_start,
      summary.role,
      summary.input_hash,
      summary.text,
    ]);
  };

  beforeAll(async () => {
    const parentId = (await insertUser('p@test.com', 'parent')).lastID;
    childId = (await insertUser('c@test.com', 'child', parentId)).lastID;
    otherChildId = (await insertUser('d@test.com', 'child', parentId)).lastID;
  });

  beforeEach(async () => {
    await run('DELETE FROM ai_summaries');
  });

  afterAll((done) => {
    db.close(done);
  });

  test('stores a summary with its creation time', async () => {
    const { lastID } = await addSummary();
    const row = await get('SELECT * FROM ai_summaries WHERE id = ?', [lastID]);

    expect(row).toMatchObject({ child_id: childId, week_start: '2026-11-16', role: 'parent', input_hash: HASH, text: 'A summary.' });
    expect(row.created_at).toBeTruthy();
  });

  test.each(['parent', 'specialist'])('accepts the role "%s"', async (role) => {
    expect((await addSummary({ role })).changes).toBe(1);
  });

  test.each(['child', 'Parent', ''])('rejects the role "%s"', async (role) => {
    await expect(addSummary({ role })).rejects.toThrow(/CHECK/);
  });

  test.each(['child_id', 'week_start', 'role', 'input_hash', 'text'])('rejects a summary without %s', async (field) => {
    await expect(addSummary({ [field]: null })).rejects.toThrow(/NOT NULL/);
  });

  test.each([
    ['a Tuesday', '2026-11-17'],
    ['a Sunday', '2026-11-22'],
    ['another format', '16-11-2026'],
    ['a day that does not exist', '2026-02-30'],
  ])('rejects a week_start that is %s', async (_name, weekStart) => {
    await expect(addSummary({ week_start: weekStart })).rejects.toThrow(/CHECK/);
  });

  test.each([
    ['too short', 'a'.repeat(63)],
    ['too long', 'a'.repeat(65)],
    ['not hex', 'g'.repeat(64)],
    ['in upper case', 'A'.repeat(64)],
  ])('rejects an input_hash that is %s', async (_name, hash) => {
    await expect(addSummary({ input_hash: hash })).rejects.toThrow(/CHECK/);
  });

  test.each(['', '   \n'])('rejects an empty text (%j)', async (text) => {
    await expect(addSummary({ text })).rejects.toThrow(/CHECK/);
  });

  test('one child, week and role has only one summary', async () => {
    await addSummary();
    await expect(addSummary({ text: 'Another summary.' })).rejects.toThrow(/UNIQUE/);
  });

  test('another role, another week or another child is a separate summary', async () => {
    await addSummary();

    expect((await addSummary({ role: 'specialist' })).changes).toBe(1);
    expect((await addSummary({ week_start: '2026-11-23' })).changes).toBe(1);
    expect((await addSummary({ child_id: otherChildId })).changes).toBe(1);
  });
});
