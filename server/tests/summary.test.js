process.env.DB_PATH = ':memory:';

const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db/database');
const { jwtSecret } = require('../src/config');
const { run } = require('../src/db/helpers');
const { resetRateLimits } = require('../src/middleware/rateLimit');
const { getWeekRange, today } = require('../src/utils/week');

// These tests use the real AI module in mock mode (NODE_ENV=test), so the summary text
// is the fixed mock text. summaryAi.test.js replaces the AI module to check what is sent.

const users = {};
const tokenFor = (key) =>
  jwt.sign({ sub: String(users[key].id), role: users[key].role }, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '2h',
  });
const as = (key) => ({ Authorization: `Bearer ${tokenFor(key)}` });

async function addUser(key, role, parentKey = null) {
  const { lastID } = await run(
    'INSERT INTO users (name, email, password_hash, role, parent_id) VALUES (?, ?, ?, ?, ?)',
    [key, `${key.toLowerCase()}@test.com`, 'test-hash', role, parentKey ? users[parentKey].id : null]
  );
  users[key] = { id: lastID, role };
}

async function addTask(childKey, dueDate, title, developmentArea, status = 'todo', description = '') {
  const { lastID } = await run(
    `INSERT INTO tasks (child_id, assigner_id, title, description, development_area, due_date, status, done_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      users[childKey].id,
      users.Ayse.id,
      title,
      description,
      developmentArea,
      dueDate,
      status,
      status === 'done' ? '2026-11-20 10:00:00' : null,
    ]
  );
  return lastID;
}

async function addEvent(childKey, eventDate, title) {
  const { lastID } = await run(
    `INSERT INTO calendar_events (child_id, creator_id, title, event_date, start_time, event_type)
      VALUES (?, ?, ?, ?, '16:00', 'sports')`,
    [users[childKey].id, users.Ayse.id, title, eventDate]
  );
  return lastID;
}

async function addEntry(childKey, entryDate, title, developmentArea) {
  const { lastID } = await run(
    `INSERT INTO specialist_entries
      (child_id, author_id, entry_date, entry_type, development_area, title, observation_text)
      VALUES (?, ?, ?, 'observation', ?, ?, 'Read a short story aloud.')`,
    [users[childKey].id, users.Mehmet.id, entryDate, developmentArea, title]
  );
  return lastID;
}

const summaryUrl = (childKey, query = '') => `/api/children/${users[childKey].id}/summary/weekly${query}`;
const getSummary = (userKey, childKey, query) => request(app).get(summaryUrl(childKey, query)).set(as(userKey));

// Zeynep's week of 2026-11-16 (Mon) – 2026-11-22 (Sun)
const WEEK = '?weekStart=2026-11-16';
const ids = {};

const PARENT_TEXT =
  '(Mock summary) This week, 1 of 2 tasks were completed. There were 1 calendar event and 1 specialist entry.';
const SPECIALIST_TEXT = `${PARENT_TEXT} By development area: motor: 0/1 tasks done, 0 entries; language: 1/1 tasks done, 1 entry.`;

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
  await run('INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)', [
    users.Zeynep.id,
    users.Mehmet.id,
    'teacher',
  ]);

  // Inserted out of date order, so the tests also check the sorting
  ids.balance = await addTask('Zeynep', '2026-11-22', 'Balance exercise', 'motor'); // Sunday counts
  ids.read = await addTask('Zeynep', '2026-11-16', 'Read 10 pages', 'language', 'done', 'Any book'); // Monday counts
  ids.swim = await addEvent('Zeynep', '2026-11-18', 'Swimming class');
  ids.reading = await addEntry('Zeynep', '2026-11-18', 'Reading aloud', 'language');

  // Outside the week: the Sunday before and the Monday after
  await addTask('Zeynep', '2026-11-15', 'Too early', 'cognitive', 'done');
  await addEvent('Zeynep', '2026-11-23', 'Too late');
  await addEntry('Zeynep', '2026-11-23', 'Too late', 'motor');
  // Another child in the same week: never part of Zeynep's summary
  await addTask('Deniz', '2026-11-18', 'Deniz task', 'cognitive');
  await addEvent('Ali', '2026-11-18', 'Ali event');
  await addEntry('Ali', '2026-11-18', 'Ali entry', 'language');
});

beforeEach(async () => {
  await resetRateLimits();
  // Every test starts without stored summaries (HLX-119); the cache has its own tests
  await run('DELETE FROM ai_summaries');
});

afterAll((done) => {
  db.close(done);
});

describe('GET /api/children/:childId/summary/weekly', () => {
  test('the parent gets the summary of the week with the AI-generated flag and the sources (FR-M8-01, FR-M8-05)', async () => {
    const res = await getSummary('Ayse', 'Zeynep', WEEK);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      summary: {
        weekStart: '2026-11-16',
        weekEnd: '2026-11-22',
        text: PARENT_TEXT,
        aiGenerated: true,
        // Written now by the AI, not taken from the stored summaries (HLX-119)
        cached: false,
        generatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/),
        // By date; on the same day events, then tasks, then entries
        sources: [
          { type: 'task', id: ids.read, title: 'Read 10 pages', date: '2026-11-16' },
          { type: 'event', id: ids.swim, title: 'Swimming class', date: '2026-11-18' },
          { type: 'entry', id: ids.reading, title: 'Reading aloud', date: '2026-11-18' },
          { type: 'task', id: ids.balance, title: 'Balance exercise', date: '2026-11-22' },
        ],
        // Not rated yet
        myRating: null,
      },
    });
  });

  test('a linked specialist gets the specialist summary, grouped by development area (FR-M8-03)', async () => {
    const res = await getSummary('Mehmet', 'Zeynep', WEEK);

    expect(res.status).toBe(200);
    expect(res.body.summary.text).toBe(SPECIALIST_TEXT);
    expect(res.body.summary.sources).toHaveLength(4);
  });

  test.each(['2026-11-16', '2026-11-19', '2026-11-22'])('any day of the week (%s) gives the same week', async (day) => {
    const res = await getSummary('Ayse', 'Zeynep', `?weekStart=${day}`);

    expect(res.body.summary).toMatchObject({ weekStart: '2026-11-16', weekEnd: '2026-11-22', text: PARENT_TEXT });
  });

  test('a week without records returns a message and no summary (FR-M8-09)', async () => {
    const res = await getSummary('Ayse', 'Zeynep', '?weekStart=2026-11-02');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ summary: null, message: 'There are no records for this week' });
  });

  test("another child's records in the same week are not used", async () => {
    // Deniz has one task in this week, and none of Zeynep's records
    const res = await getSummary('Ayse', 'Deniz', WEEK);

    expect(res.body.summary.text).toBe(
      '(Mock summary) This week, 0 of 1 task was completed. There were 0 calendar events and 0 specialist entries.'
    );
    expect(res.body.summary.sources.map((s) => s.title)).toEqual(['Deniz task']);
  });

  test('without weekStart the current week is used', async () => {
    const id = await addEvent('Deniz', today(), 'Event today');

    const res = await getSummary('Ayse', 'Deniz');

    expect(res.body.summary.weekStart).toBe(getWeekRange().start);
    expect(res.body.summary.sources).toContainEqual({ type: 'event', id, title: 'Event today', date: today() });
  });

  test('never returns email addresses or password hashes', async () => {
    const text = JSON.stringify((await getSummary('Mehmet', 'Zeynep', WEEK)).body);

    expect(text).not.toMatch(/@test\.com|test-hash/);
  });

  test.each([
    ['a wrong format', '?weekStart=16-11-2026'],
    ['a day that does not exist', '?weekStart=2026-02-30'],
    ['an empty value', '?weekStart='],
    ['two values', '?weekStart=2026-11-16&weekStart=2026-11-23'],
    ['text', '?weekStart=last-week'],
  ])('%s is rejected with 400', async (_name, query) => {
    const res = await getSummary('Ayse', 'Zeynep', query);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'weekStart must be a date in YYYY-MM-DD format' });
  });

  describe('access (FR-M8-08)', () => {
    test.each([
      ['the child', 'Zeynep', 'Zeynep'],
      ["another family's parent", 'Fatma', 'Zeynep'],
      ['a specialist who is not linked', 'Elif', 'Zeynep'],
      ['a linked specialist, for another child of the family', 'Mehmet', 'Deniz'],
    ])('%s gets 403', async (_name, userKey, childKey) => {
      const res = await getSummary(userKey, childKey, WEEK);

      expect(res.status).toBe(403);
      expect(res.body.summary).toBeUndefined();
    });

    test('a specialist loses access as soon as the link is removed', async () => {
      await addUser('Can', 'specialist');
      await run('INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)', [
        users.Zeynep.id,
        users.Can.id,
        'psychologist',
      ]);
      expect((await getSummary('Can', 'Zeynep', WEEK)).status).toBe(200);

      await run('DELETE FROM specialist_links WHERE specialist_id = ?', [users.Can.id]);
      expect((await getSummary('Can', 'Zeynep', WEEK)).status).toBe(403);
    });

    test('without a token the answer is 401', async () => {
      expect((await request(app).get(summaryUrl('Zeynep', WEEK))).status).toBe(401);
    });

    test('the role is checked before the week, so a child gets 403 even with an invalid week', async () => {
      expect((await getSummary('Zeynep', 'Zeynep', '?weekStart=nope')).status).toBe(403);
    });
  });

  describe('rate limit', () => {
    test('a user can ask for 30 summaries in 15 minutes; the next one gets 429', async () => {
      for (let i = 0; i < 30; i++) {
        expect((await getSummary('Ayse', 'Zeynep', WEEK)).status).toBe(200);
      }

      const res = await getSummary('Ayse', 'Zeynep', WEEK);

      expect(res.status).toBe(429);
      expect(res.body).toEqual({ error: 'Too many summary requests, please try again in 15 minutes' });
      // The limit is per user: another user is not affected
      expect((await getSummary('Mehmet', 'Zeynep', WEEK)).status).toBe(200);
    });

    test('requests rejected by the access checks are not counted', async () => {
      for (let i = 0; i < 31; i++) {
        expect((await getSummary('Elif', 'Zeynep', WEEK)).status).toBe(403);
      }
      await run('INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)', [
        users.Zeynep.id,
        users.Elif.id,
        'teacher',
      ]);

      try {
        expect((await getSummary('Elif', 'Zeynep', WEEK)).status).toBe(200);
      } finally {
        await run('DELETE FROM specialist_links WHERE specialist_id = ?', [users.Elif.id]);
      }
    });
  });
});
