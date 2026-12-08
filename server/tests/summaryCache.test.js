process.env.DB_PATH = ':memory:';

// HLX-119: the weekly summary is stored and used again while the records stay the same.
// The AI module is replaced, so the tests count how often the route calls the AI and can
// make it fail; summaryHash is the real one.
jest.mock('../src/ai', () => {
  const actual = jest.requireActual('../src/ai');
  return { ...actual, generateSummary: jest.fn() };
});

const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db/database');
const { generateSummary, AiUnavailableError } = require('../src/ai');
const { jwtSecret } = require('../src/config');
const { all, get, run } = require('../src/db/helpers');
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

const link = (specialistKey, childKey) =>
  run('INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)', [
    users[childKey].id,
    users[specialistKey].id,
    'teacher',
  ]);

const getSummary = (userKey, weekStart, childKey = 'Zeynep') =>
  request(app).get(`/api/children/${users[childKey].id}/summary/weekly?weekStart=${weekStart}`).set(as(userKey));

const rate = (userKey, weekStart, rating) =>
  request(app)
    .post(`/api/children/${users.Zeynep.id}/summary/feedback`)
    .set(as(userKey))
    .send({ weekStart, rating });

// One task, one event and one entry in the week of the given Monday (Tuesday to Thursday),
// so every test can use a week of its own
async function addWeek(monday, childKey = 'Zeynep') {
  const day = (n) => new Date(Date.parse(`${monday}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const child = users[childKey].id;
  const task = await run(
    `INSERT INTO tasks (child_id, assigner_id, title, description, development_area, due_date, status)
      VALUES (?, ?, 'Read 10 pages', 'Any book', 'language', ?, 'todo')`,
    [child, users.Ayse.id, day(1)]
  );
  const event = await run(
    `INSERT INTO calendar_events (child_id, creator_id, title, event_date, start_time, event_type)
      VALUES (?, ?, 'Swimming class', ?, '16:00', 'sports')`,
    [child, users.Ayse.id, day(2)]
  );
  const entry = await run(
    `INSERT INTO specialist_entries
      (child_id, author_id, entry_date, entry_type, development_area, title, observation_text)
      VALUES (?, ?, ?, 'observation', 'language', 'Reading aloud', 'Read a short story aloud.')`,
    [child, users.Mehmet.id, day(3)]
  );
  return { task: task.lastID, event: event.lastID, entry: entry.lastID, day };
}

const storedRows = () => all('SELECT child_id, week_start, role, text FROM ai_summaries ORDER BY role');

beforeAll(async () => {
  await addUser('Ayse', 'parent');
  await addUser('Zeynep', 'child', 'Ayse');
  await addUser('Deniz', 'child', 'Ayse');
  await addUser('Mehmet', 'specialist');
  await addUser('Elif', 'specialist');
  await link('Mehmet', 'Zeynep');
  await link('Elif', 'Zeynep');
  await link('Mehmet', 'Deniz');
});

beforeEach(async () => {
  await resetRateLimits();
  await run('DELETE FROM ai_summaries');
  generateSummary.mockReset();
  generateSummary.mockResolvedValue('First summary.');
});

afterAll((done) => {
  jest.restoreAllMocks();
  db.close(done);
});

test('the second request for the same week uses the stored summary and does not call the AI', async () => {
  await addWeek('2026-11-02');

  const first = await getSummary('Ayse', '2026-11-02');
  generateSummary.mockResolvedValue('A different answer.');
  const second = await getSummary('Ayse', '2026-11-04');

  expect(first.status).toBe(200);
  expect(second.status).toBe(200);
  expect(generateSummary).toHaveBeenCalledTimes(1);
  expect(first.body.summary).toMatchObject({ text: 'First summary.', cached: false });
  expect(second.body.summary).toMatchObject({ text: 'First summary.', cached: true });
  expect(second.body.summary.generatedAt).toBe(first.body.summary.generatedAt);
  expect(first.body.summary.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  // The sources are built from the records every time, so they are the same
  expect(second.body.summary.sources).toEqual(first.body.summary.sources);
  expect(await storedRows()).toEqual([
    { child_id: users.Zeynep.id, week_start: '2026-11-02', role: 'parent', text: 'First summary.' },
  ]);
});

describe('a change of the records of the week writes a new summary', () => {
  test.each([
    ['a task is marked done', '2026-11-09', (ids) => run("UPDATE tasks SET status = 'done', done_at = CURRENT_TIMESTAMP WHERE id = ?", [ids.task])],
    ['a task is deleted', '2026-11-16', (ids) => run('DELETE FROM tasks WHERE id = ?', [ids.task])],
    [
      'an event is added',
      '2026-11-23',
      (ids) =>
        run(
          `INSERT INTO calendar_events (child_id, creator_id, title, event_date, start_time, event_type)
            VALUES (?, ?, 'Dentist', ?, '11:00', 'health')`,
          [users.Zeynep.id, users.Ayse.id, ids.day(4)]
        ),
    ],
    ['an event is renamed', '2026-11-30', (ids) => run("UPDATE calendar_events SET title = 'Swimming' WHERE id = ?", [ids.event])],
    [
      'an entry is edited',
      '2026-12-07',
      (ids) =>
        run("UPDATE specialist_entries SET observation_text = 'Changed.', is_edited = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [
          ids.entry,
        ]),
    ],
  ])('%s', async (_name, monday, change) => {
    const ids = await addWeek(monday);
    await getSummary('Ayse', monday);

    await change(ids);
    generateSummary.mockResolvedValue('Second summary.');
    const changed = await getSummary('Ayse', monday);
    const again = await getSummary('Ayse', monday);

    expect(generateSummary).toHaveBeenCalledTimes(2);
    expect(changed.body.summary).toMatchObject({ text: 'Second summary.', cached: false });
    expect(again.body.summary).toMatchObject({ text: 'Second summary.', cached: true });
    // The new summary replaces the old one: still one row for the week
    expect(await storedRows()).toEqual([
      { child_id: users.Zeynep.id, week_start: monday, role: 'parent', text: 'Second summary.' },
    ]);
  });
});

test("a record of another week or of another child does not change the week's summary", async () => {
  await addWeek('2026-12-14');
  await getSummary('Ayse', '2026-12-14');

  await run(
    `INSERT INTO calendar_events (child_id, creator_id, title, event_date, start_time, event_type)
      VALUES (?, ?, 'Next week', '2026-12-21', '10:00', 'other'), (?, ?, 'Deniz event', '2026-12-16', '10:00', 'other')`,
    [users.Zeynep.id, users.Ayse.id, users.Deniz.id, users.Ayse.id]
  );
  const res = await getSummary('Ayse', '2026-12-14');

  expect(generateSummary).toHaveBeenCalledTimes(1);
  expect(res.body.summary.cached).toBe(true);
});

test('the parent and the specialist summaries are stored apart, and linked specialists share one', async () => {
  await addWeek('2026-12-28');
  generateSummary.mockImplementation(async ({ role }) => `Summary for the ${role}.`);

  const parent = await getSummary('Ayse', '2026-12-28');
  const mehmet = await getSummary('Mehmet', '2026-12-28');
  const elif = await getSummary('Elif', '2026-12-28');
  const parentAgain = await getSummary('Ayse', '2026-12-28');

  expect(generateSummary.mock.calls.map(([input]) => input.role)).toEqual(['parent', 'specialist']);
  expect(parent.body.summary).toMatchObject({ text: 'Summary for the parent.', cached: false });
  expect(mehmet.body.summary).toMatchObject({ text: 'Summary for the specialist.', cached: false });
  expect(elif.body.summary).toMatchObject({ text: 'Summary for the specialist.', cached: true });
  expect(parentAgain.body.summary).toMatchObject({ text: 'Summary for the parent.', cached: true });
  expect((await storedRows()).map((row) => row.role)).toEqual(['parent', 'specialist']);
});

test("one child's stored summary is never used for another child", async () => {
  await addWeek('2027-01-04');
  await addWeek('2027-01-04', 'Deniz');

  await getSummary('Mehmet', '2027-01-04');
  const deniz = await getSummary('Mehmet', '2027-01-04', 'Deniz');

  expect(generateSummary).toHaveBeenCalledTimes(2);
  expect(deniz.body.summary.cached).toBe(false);
});

test('a failed AI call stores nothing, and the next request calls the AI again', async () => {
  await addWeek('2027-01-11');
  generateSummary.mockRejectedValueOnce(new AiUnavailableError(new Error('timeout')));
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

  const failed = await getSummary('Ayse', '2027-01-11');
  expect(failed.status).toBe(502);
  expect(await storedRows()).toEqual([]);

  const next = await getSummary('Ayse', '2027-01-11');
  expect(next.status).toBe(200);
  expect(next.body.summary).toMatchObject({ text: 'First summary.', cached: false });
  expect(generateSummary).toHaveBeenCalledTimes(2);
  consoleError.mockRestore();
});

test('when the records changed and the AI fails, the old summary is not shown and stays stored', async () => {
  const ids = await addWeek('2027-01-18');
  await getSummary('Ayse', '2027-01-18');
  await run('DELETE FROM tasks WHERE id = ?', [ids.task]);
  generateSummary.mockRejectedValueOnce(new AiUnavailableError(new Error('timeout')));
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

  const res = await getSummary('Ayse', '2027-01-18');

  // The old text would describe a task that is not there any more
  expect(res.status).toBe(502);
  expect(await storedRows()).toEqual([
    { child_id: users.Zeynep.id, week_start: '2027-01-18', role: 'parent', text: 'First summary.' },
  ]);
  consoleError.mockRestore();
});

test("a stored summary still shows the user's own rating, which stays when the summary is written again", async () => {
  const ids = await addWeek('2027-01-25');
  await getSummary('Ayse', '2027-01-25');
  expect((await rate('Ayse', '2027-01-25', 'helpful')).status).toBe(200);

  const cached = await getSummary('Ayse', '2027-01-25');
  const specialist = await getSummary('Mehmet', '2027-01-25');
  await run('DELETE FROM tasks WHERE id = ?', [ids.task]);
  const rewritten = await getSummary('Ayse', '2027-01-25');

  expect(cached.body.summary).toMatchObject({ cached: true, myRating: 'helpful' });
  // Another user's rating is never shown
  expect(specialist.body.summary.myRating).toBeNull();
  // The rating belongs to the week, not to one text (SDD)
  expect(rewritten.body.summary).toMatchObject({ cached: false, myRating: 'helpful' });
});

test('a week without records never reads or writes a stored summary', async () => {
  const res = await getSummary('Ayse', '2027-02-01');

  expect(res.body).toEqual({ summary: null, message: 'There are no records for this week' });
  expect(generateSummary).not.toHaveBeenCalled();
  expect(await get('SELECT COUNT(*) AS count FROM ai_summaries')).toEqual({ count: 0 });
});
