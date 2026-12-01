process.env.DB_PATH = ':memory:';

const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db/database');
const { jwtSecret } = require('../src/config');
const { all, run } = require('../src/db/helpers');
const { resetRateLimits } = require('../src/middleware/rateLimit');

const users = {};
const as = (key) => ({
  Authorization: `Bearer ${jwt.sign({ sub: String(users[key].id), role: users[key].role }, jwtSecret, { algorithm: 'HS256' })}`,
});

async function addUser(key, role, parentKey = null) {
  const { lastID } = await run(
    'INSERT INTO users (name, email, password_hash, role, parent_id) VALUES (?, ?, ?, ?, ?)',
    [key, `${key.toLowerCase()}@test.com`, 'test-hash', role, parentKey ? users[parentKey].id : null]
  );
  users[key] = { id: lastID, role };
}

const link = (childKey, specialistKey) =>
  run('INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)', [
    users[childKey].id,
    users[specialistKey].id,
    'teacher',
  ]);

const feedbackUrl = (childKey) => `/api/children/${users[childKey].id}/summary/feedback`;
const rate = (userKey, childKey, body) => request(app).post(feedbackUrl(childKey)).set(as(userKey)).send(body);
const getSummary = (userKey, childKey, weekStart) =>
  request(app).get(`/api/children/${users[childKey].id}/summary/weekly?weekStart=${weekStart}`).set(as(userKey));

const rows = () => all('SELECT child_id, user_id, week_start, rating FROM ai_feedback ORDER BY id');

beforeAll(async () => {
  // Ayse has Zeynep and Deniz, Fatma has Ali. Mehmet is linked to Zeynep only;
  // Elif is not linked to anyone.
  await addUser('Ayse', 'parent');
  await addUser('Zeynep', 'child', 'Ayse');
  await addUser('Deniz', 'child', 'Ayse');
  await addUser('Fatma', 'parent');
  await addUser('Ali', 'child', 'Fatma');
  await addUser('Mehmet', 'specialist');
  await addUser('Elif', 'specialist');
  await link('Zeynep', 'Mehmet');

  // Zeynep has one task in the week of 2026-11-16 and nothing in the week of 2026-11-02
  await run(
    `INSERT INTO tasks (child_id, assigner_id, title, development_area, due_date)
      VALUES (?, ?, 'Read 10 pages', 'language', '2026-11-18')`,
    [users.Zeynep.id, users.Ayse.id]
  );
});

beforeEach(async () => {
  await resetRateLimits();
  await run('DELETE FROM ai_feedback');
});

afterAll((done) => {
  db.close(done);
});

describe('POST /api/children/:childId/summary/feedback (FR-M8-06)', () => {
  test('the parent rates a week as helpful', async () => {
    const res = await rate('Ayse', 'Zeynep', { weekStart: '2026-11-16', rating: 'helpful' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ feedback: { weekStart: '2026-11-16', rating: 'helpful' } });
    expect(await rows()).toEqual([
      { child_id: users.Zeynep.id, user_id: users.Ayse.id, week_start: '2026-11-16', rating: 'helpful' },
    ]);
  });

  test('a linked specialist rates a week as incorrect', async () => {
    const res = await rate('Mehmet', 'Zeynep', { weekStart: '2026-11-16', rating: 'incorrect' });

    expect(res.status).toBe(200);
    expect(res.body.feedback.rating).toBe('incorrect');
  });

  test('any day of the week is stored as its Monday, so the same week is always one row', async () => {
    const res = await rate('Ayse', 'Zeynep', { weekStart: '2026-11-20', rating: 'helpful' });
    await rate('Ayse', 'Zeynep', { weekStart: '2026-11-22', rating: 'incorrect' });

    expect(res.body.feedback.weekStart).toBe('2026-11-16');
    expect(await rows()).toEqual([
      { child_id: users.Zeynep.id, user_id: users.Ayse.id, week_start: '2026-11-16', rating: 'incorrect' },
    ]);
  });

  test('rating the same week again replaces the earlier rating', async () => {
    await rate('Ayse', 'Zeynep', { weekStart: '2026-11-16', rating: 'helpful' });

    const res = await rate('Ayse', 'Zeynep', { weekStart: '2026-11-16', rating: 'incorrect' });

    expect(res.status).toBe(200);
    expect((await rows()).map((r) => r.rating)).toEqual(['incorrect']);
  });

  test('the parent and the specialist each keep their own rating', async () => {
    await rate('Ayse', 'Zeynep', { weekStart: '2026-11-16', rating: 'helpful' });
    await rate('Mehmet', 'Zeynep', { weekStart: '2026-11-16', rating: 'incorrect' });

    expect((await rows()).map((r) => [r.user_id, r.rating])).toEqual([
      [users.Ayse.id, 'helpful'],
      [users.Mehmet.id, 'incorrect'],
    ]);
  });

  test('the user and the child come from the token and the URL, not from the body', async () => {
    await rate('Ayse', 'Zeynep', {
      weekStart: '2026-11-16',
      rating: 'helpful',
      userId: users.Mehmet.id,
      childId: users.Ali.id,
      summary: 'A text the client made up',
    });

    expect(await rows()).toEqual([
      { child_id: users.Zeynep.id, user_id: users.Ayse.id, week_start: '2026-11-16', rating: 'helpful' },
    ]);
  });

  test.each([
    ['without weekStart', { rating: 'helpful' }, 'weekStart must be a date in YYYY-MM-DD format'],
    ['with a wrong date format', { weekStart: '16-11-2026', rating: 'helpful' }, 'weekStart must be a date in YYYY-MM-DD format'],
    ['with a day that does not exist', { weekStart: '2026-02-30', rating: 'helpful' }, 'weekStart must be a date in YYYY-MM-DD format'],
    ['with a date that is not text', { weekStart: 20261116, rating: 'helpful' }, 'weekStart must be a date in YYYY-MM-DD format'],
    ['without a rating', { weekStart: '2026-11-16' }, 'Rating must be helpful or incorrect'],
    ['with an unknown rating', { weekStart: '2026-11-16', rating: 'great' }, 'Rating must be helpful or incorrect'],
    ['with a rating in capitals', { weekStart: '2026-11-16', rating: 'Helpful' }, 'Rating must be helpful or incorrect'],
  ])('a request %s is rejected with 400 and nothing is stored', async (_name, body, message) => {
    const res = await rate('Ayse', 'Zeynep', body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: message });
    expect(await rows()).toEqual([]);
  });

  test('a request without a body is rejected with 400', async () => {
    const res = await request(app).post(feedbackUrl('Zeynep')).set(as('Ayse'));

    expect(res.status).toBe(400);
  });

  test('a week without records has no summary, so it cannot be rated (FR-M8-09)', async () => {
    const res = await rate('Ayse', 'Zeynep', { weekStart: '2026-11-02', rating: 'helpful' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'There is no summary for this week' });
    expect(await rows()).toEqual([]);
  });

  describe('access (FR-M8-08)', () => {
    test.each([
      ['the child', 'Zeynep', 'Zeynep'],
      ["another family's parent", 'Fatma', 'Zeynep'],
      ['a specialist who is not linked', 'Elif', 'Zeynep'],
      ['a linked specialist, for another child of the family', 'Mehmet', 'Deniz'],
    ])('%s gets 403 and nothing is stored', async (_name, userKey, childKey) => {
      const res = await rate(userKey, childKey, { weekStart: '2026-11-16', rating: 'helpful' });

      expect(res.status).toBe(403);
      expect(await rows()).toEqual([]);
    });

    test('a specialist loses access as soon as the link is removed', async () => {
      await addUser('Can', 'specialist');
      await link('Zeynep', 'Can');
      expect((await rate('Can', 'Zeynep', { weekStart: '2026-11-16', rating: 'helpful' })).status).toBe(200);

      await run('DELETE FROM specialist_links WHERE specialist_id = ?', [users.Can.id]);
      expect((await rate('Can', 'Zeynep', { weekStart: '2026-11-16', rating: 'incorrect' })).status).toBe(403);
    });

    test('without a token the answer is 401', async () => {
      const res = await request(app).post(feedbackUrl('Zeynep')).send({ weekStart: '2026-11-16', rating: 'helpful' });

      expect(res.status).toBe(401);
    });
  });
});

describe('myRating in the weekly summary', () => {
  test('is null before the user rates the week, and the rating afterwards', async () => {
    expect((await getSummary('Ayse', 'Zeynep', '2026-11-16')).body.summary.myRating).toBeNull();

    await rate('Ayse', 'Zeynep', { weekStart: '2026-11-16', rating: 'incorrect' });

    expect((await getSummary('Ayse', 'Zeynep', '2026-11-18')).body.summary.myRating).toBe('incorrect');
  });

  test("never shows another user's rating", async () => {
    await rate('Mehmet', 'Zeynep', { weekStart: '2026-11-16', rating: 'helpful' });

    expect((await getSummary('Ayse', 'Zeynep', '2026-11-16')).body.summary.myRating).toBeNull();
    expect((await getSummary('Mehmet', 'Zeynep', '2026-11-16')).body.summary.myRating).toBe('helpful');
  });

  test("never shows the rating of another week", async () => {
    await rate('Ayse', 'Zeynep', { weekStart: '2026-11-16', rating: 'helpful' });
    await run(
      `INSERT INTO tasks (child_id, assigner_id, title, development_area, due_date)
        VALUES (?, ?, 'Next week task', 'motor', '2026-11-25')`,
      [users.Zeynep.id, users.Ayse.id]
    );

    expect((await getSummary('Ayse', 'Zeynep', '2026-11-23')).body.summary.myRating).toBeNull();
  });

  test("never shows the rating of another child, even of the same parent and week", async () => {
    // Deniz's id is larger than Zeynep's, so a wrong child filter (>= instead of =)
    // would show Ayse's rating of Deniz's week in Zeynep's summary
    await run(
      `INSERT INTO tasks (child_id, assigner_id, title, development_area, due_date)
        VALUES (?, ?, 'Deniz task', 'motor', '2026-11-18')`,
      [users.Deniz.id, users.Ayse.id]
    );
    await rate('Ayse', 'Deniz', { weekStart: '2026-11-16', rating: 'incorrect' });

    expect((await getSummary('Ayse', 'Zeynep', '2026-11-16')).body.summary.myRating).toBeNull();
    expect((await getSummary('Ayse', 'Deniz', '2026-11-16')).body.summary.myRating).toBe('incorrect');
  });
});

// Last in the file, because it drops the table
test('a database error returns a JSON 500 without details', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await run('DROP TABLE ai_feedback');

  const res = await rate('Ayse', 'Zeynep', { weekStart: '2026-11-16', rating: 'helpful' });

  expect(res.status).toBe(500);
  expect(res.body).toEqual({ error: 'Internal server error' });
  jest.restoreAllMocks();
});
