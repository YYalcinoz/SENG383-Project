process.env.DB_PATH = ':memory:';

// The AI module is replaced, so these tests see exactly what the route sends to it and
// can make it fail. The real module (mock mode) is used in summary.test.js.
jest.mock('../src/ai', () => {
  const actual = jest.requireActual('../src/ai');
  return { ...actual, generateSummary: jest.fn() };
});

const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db/database');
const { generateSummary, AiUnavailableError } = require('../src/ai');
const { MAX_RECORDS } = require('../src/ai/prompts');
const { jwtSecret } = require('../src/config');
const { run } = require('../src/db/helpers');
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

const getSummary = (userKey, weekStart) =>
  request(app).get(`/api/children/${users.Zeynep.id}/summary/weekly?weekStart=${weekStart}`).set(as(userKey));

beforeAll(async () => {
  await addUser('Ayse', 'parent');
  await addUser('Zeynep', 'child', 'Ayse');
  await addUser('Mehmet', 'specialist');
  await run('INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)', [
    users.Zeynep.id,
    users.Mehmet.id,
    'teacher',
  ]);

  // Week of 2026-11-16: one record of each kind; a task with and one without a description
  await run(
    `INSERT INTO tasks (child_id, assigner_id, title, description, development_area, due_date, status, done_at)
      VALUES (?, ?, 'Read 10 pages', 'Any book, out loud', 'language', '2026-11-17', 'done', '2026-11-17 18:00:00'),
             (?, ?, 'Balance exercise', '', 'motor', '2026-11-19', 'todo', NULL)`,
    [users.Zeynep.id, users.Ayse.id, users.Zeynep.id, users.Mehmet.id]
  );
  await run(
    `INSERT INTO calendar_events (child_id, creator_id, title, event_date, start_time, end_time, event_type)
      VALUES (?, ?, 'Swimming class', '2026-11-18', '16:00', '17:00', 'sports')`,
    [users.Zeynep.id, users.Ayse.id]
  );
  await run(
    `INSERT INTO specialist_entries
      (child_id, author_id, entry_date, entry_type, development_area, title, observation_text)
      VALUES (?, ?, '2026-11-18', 'session-note', 'language', 'Reading aloud', 'Read a short story aloud.')`,
    [users.Zeynep.id, users.Mehmet.id]
  );
});

beforeEach(async () => {
  await resetRateLimits();
  generateSummary.mockReset();
  generateSummary.mockResolvedValue('A summary.');
  // A stored summary would be used without calling the AI (HLX-119; summaryCache.test.js)
  await run('DELETE FROM ai_summaries');
});

afterAll((done) => {
  jest.restoreAllMocks();
  db.close(done);
});

test('only the allowed fields of the week\'s records are sent, sorted, with the role and the week (FR-M8-02, FR-M8-03)', async () => {
  const res = await getSummary('Mehmet', '2026-11-16');

  expect(res.status).toBe(200);
  expect(generateSummary).toHaveBeenCalledTimes(1);
  expect(generateSummary).toHaveBeenCalledWith({
    role: 'specialist',
    week: { start: '2026-11-16', end: '2026-11-22' },
    // No ids, names, emails, creators, times or event types; an empty description is not sent
    records: [
      {
        type: 'task',
        date: '2026-11-17',
        title: 'Read 10 pages',
        developmentArea: 'language',
        status: 'done',
        text: 'Any book, out loud',
      },
      { type: 'event', date: '2026-11-18', title: 'Swimming class' },
      {
        type: 'entry',
        date: '2026-11-18',
        title: 'Reading aloud',
        developmentArea: 'language',
        entryType: 'session-note',
        text: 'Read a short story aloud.',
      },
      { type: 'task', date: '2026-11-19', title: 'Balance exercise', developmentArea: 'motor', status: 'todo' },
    ],
  });
  expect(res.body.summary.text).toBe('A summary.');
});

test('the parent gets the parent prompt', async () => {
  await getSummary('Ayse', '2026-11-16');

  expect(generateSummary.mock.calls[0][0].role).toBe('parent');
});

test('a week without records never calls the AI (FR-M8-09)', async () => {
  const res = await getSummary('Ayse', '2026-11-02');

  expect(res.body).toEqual({ summary: null, message: 'There are no records for this week' });
  expect(generateSummary).not.toHaveBeenCalled();
});

test('the sources come from the records, not from the answer of the AI (FR-M8-05)', async () => {
  generateSummary.mockResolvedValue('See also task 999 "Secret plan" on 2026-11-20.');

  const res = await getSummary('Ayse', '2026-11-16');

  expect(res.body.summary.sources.map((s) => s.title)).toEqual([
    'Read 10 pages',
    'Swimming class',
    'Reading aloud',
    'Balance exercise',
  ]);
});

test(`with more than ${MAX_RECORDS} records, all go to the AI module, and the sources list only the ones it sends`, async () => {
  // A separate week with MAX_RECORDS + 1 events
  for (let i = 0; i <= MAX_RECORDS; i++) {
    await run(
      `INSERT INTO calendar_events (child_id, creator_id, title, event_date, start_time, event_type)
        VALUES (?, ?, ?, '2026-11-24', '09:00', 'other')`,
      [users.Zeynep.id, users.Ayse.id, `Event ${i}`]
    );
  }

  const res = await getSummary('Ayse', '2026-11-23');

  // The AI module cuts the list and tells the AI how many were left out
  expect(generateSummary.mock.calls[0][0].records).toHaveLength(MAX_RECORDS + 1);
  expect(res.body.summary.sources).toHaveLength(MAX_RECORDS);
  expect(res.body.summary.sources[0].title).toBe('Event 0');
  expect(res.body.summary.sources.at(-1).title).toBe(`Event ${MAX_RECORDS - 1}`);
});

test('when the AI is not available the answer is 502 with a fixed message, and the route logs nothing', async () => {
  const providerError = Object.assign(new Error('quota exceeded for key AIza-secret'), { status: 429 });
  generateSummary.mockRejectedValue(new AiUnavailableError(providerError));
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

  const res = await getSummary('Ayse', '2026-11-16');

  expect(res.status).toBe(502);
  expect(res.body).toEqual({ error: 'The AI summary is not available right now' });
  expect(res.text).not.toMatch(/quota|AIza/);
  // The real AI module logs the kind of error; the route must not log the cause again
  // (the global error handler would print the whole error with its cause)
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

test('any other error still goes to the global error handler as a JSON 500', async () => {
  generateSummary.mockRejectedValue(new TypeError('records must be a non-empty array'));
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

  const res = await getSummary('Ayse', '2026-11-16');

  expect(res.status).toBe(500);
  expect(res.body).toEqual({ error: 'Internal server error' });
  consoleError.mockRestore();
});
