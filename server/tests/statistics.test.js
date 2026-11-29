process.env.DB_PATH = ':memory:';

const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db/database');
const { jwtSecret } = require('../src/config');
const { run } = require('../src/db/helpers');
const { getWeekRange, today, addDays } = require('../src/utils/week');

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

// Inserts a task directly; status 'done' also sets done_at, as the CHECK constraint asks
async function addTask(childKey, dueDate, developmentArea, status = 'todo') {
  await run(
    `INSERT INTO tasks (child_id, assigner_id, title, development_area, due_date, status, done_at)
      VALUES (?, ?, 'Task', ?, ?, ?, ?)`,
    [
      users[childKey].id,
      users.Ayse.id,
      developmentArea,
      dueDate,
      status,
      status === 'done' ? '2026-12-01 10:00:00' : null,
    ]
  );
}

const statsUrl = (childKey, query = '') => `/api/children/${users[childKey].id}/statistics/weekly${query}`;
const getStats = (userKey, childKey, query) => request(app).get(statsUrl(childKey, query)).set(as(userKey));

const area = (name, done, count, rate) => ({ area: name, done, count, rate });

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

  // Zeynep's week of 2026-11-16 (Mon) – 2026-11-22 (Sun):
  //   language 2 of 3 done, motor 1 of 1, self-care 0 of 2, social-emotional 1 of 3,
  //   cognitive none → 4 of 9 in total
  await addTask('Zeynep', '2026-11-16', 'language', 'done'); // Monday counts
  await addTask('Zeynep', '2026-11-18', 'language', 'done');
  await addTask('Zeynep', '2026-11-22', 'language'); // Sunday counts
  await addTask('Zeynep', '2026-11-19', 'motor', 'done');
  await addTask('Zeynep', '2026-11-20', 'self-care');
  await addTask('Zeynep', '2026-11-20', 'self-care');
  await addTask('Zeynep', '2026-11-17', 'social-emotional', 'done');
  await addTask('Zeynep', '2026-11-17', 'social-emotional');
  await addTask('Zeynep', '2026-11-21', 'social-emotional');
  // Outside the week: the Sunday before and the Monday after
  await addTask('Zeynep', '2026-11-15', 'cognitive', 'done');
  await addTask('Zeynep', '2026-11-23', 'cognitive', 'done');
  // Other children in the same week: never counted for Zeynep
  await addTask('Deniz', '2026-11-18', 'cognitive', 'done');
  await addTask('Ali', '2026-11-18', 'motor');
});

afterAll((done) => {
  db.close(done);
});

const ZEYNEP_WEEK = {
  weekStart: '2026-11-16',
  weekEnd: '2026-11-22',
  total: { done: 4, count: 9, rate: 44 },
  byArea: [
    area('motor', 1, 1, 100),
    area('language', 2, 3, 67),
    area('cognitive', 0, 0, null),
    area('social-emotional', 1, 3, 33),
    area('self-care', 0, 2, 0),
  ],
};

describe('GET /api/children/:childId/statistics/weekly', () => {
  test('the parent sees the rate of the week in total and for every area, in a fixed order', async () => {
    const res = await getStats('Ayse', 'Zeynep', '?weekStart=2026-11-16');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ statistics: ZEYNEP_WEEK });
  });

  test('a linked specialist sees the same statistics', async () => {
    const res = await getStats('Mehmet', 'Zeynep', '?weekStart=2026-11-16');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ statistics: ZEYNEP_WEEK });
  });

  test.each(['2026-11-16', '2026-11-19', '2026-11-22'])('any day of the week (%s) gives the same week', async (day) => {
    const res = await getStats('Ayse', 'Zeynep', `?weekStart=${day}`);

    expect(res.body.statistics).toEqual(ZEYNEP_WEEK);
  });

  test('the rate is rounded to the nearest whole number (1/3 → 33, 2/3 → 67, 4/9 → 44)', async () => {
    const { statistics } = (await getStats('Ayse', 'Zeynep', '?weekStart=2026-11-16')).body;

    expect(statistics.byArea.find((a) => a.area === 'social-emotional').rate).toBe(33);
    expect(statistics.byArea.find((a) => a.area === 'language').rate).toBe(67);
    expect(statistics.total.rate).toBe(44);
  });

  test('a half is rounded up (1/2 → 50, 1/8 → 13)', async () => {
    await addUser('Half', 'child', 'Ayse');
    for (const status of ['done', 'todo']) await addTask('Half', '2026-11-02', 'motor', status);
    await addTask('Half', '2026-11-03', 'language', 'done');
    for (let i = 0; i < 7; i++) await addTask('Half', '2026-11-03', 'language');

    const { statistics } = (await getStats('Ayse', 'Half', '?weekStart=2026-11-02')).body;

    expect(statistics.byArea.find((a) => a.area === 'motor')).toEqual(area('motor', 1, 2, 50));
    expect(statistics.byArea.find((a) => a.area === 'language')).toEqual(area('language', 1, 8, 13));
    expect(statistics.total).toEqual({ done: 2, count: 10, rate: 20 });
  });

  test('a week without tasks has no rate (null), not 0% (FR-M7-04)', async () => {
    const res = await getStats('Ayse', 'Zeynep', '?weekStart=2026-12-07');

    expect(res.body.statistics).toEqual({
      weekStart: '2026-12-07',
      weekEnd: '2026-12-13',
      total: { done: 0, count: 0, rate: null },
      byArea: ['motor', 'language', 'cognitive', 'social-emotional', 'self-care'].map((name) =>
        area(name, 0, 0, null)
      ),
    });
  });

  test('the tasks of the Sunday before and the Monday after belong to the other weeks', async () => {
    const before = (await getStats('Ayse', 'Zeynep', '?weekStart=2026-11-09')).body.statistics;
    const after = (await getStats('Ayse', 'Zeynep', '?weekStart=2026-11-23')).body.statistics;

    expect(before.total).toEqual({ done: 1, count: 1, rate: 100 });
    expect(before.byArea.find((a) => a.area === 'cognitive')).toEqual(area('cognitive', 1, 1, 100));
    expect(after.total).toEqual({ done: 1, count: 1, rate: 100 });
  });

  test('a task finished in a later week counts as done in the week of its due date', async () => {
    // Every done task above was finished on 2026-12-01, after its week
    const { statistics } = (await getStats('Ayse', 'Zeynep', '?weekStart=2026-11-16')).body;

    expect(statistics.total.done).toBe(4);
  });

  test('without weekStart the current week is used (FR-M7-05)', async () => {
    await addUser('Now', 'child', 'Ayse');
    await addTask('Now', today(), 'cognitive', 'done');
    // A task in last week must not be counted
    await addTask('Now', addDays(getWeekRange().start, -1), 'cognitive');
    const week = getWeekRange(today());

    const res = await getStats('Ayse', 'Now');

    expect(res.status).toBe(200);
    expect(res.body.statistics.weekStart).toBe(week.start);
    expect(res.body.statistics.weekEnd).toBe(week.end);
    expect(res.body.statistics.total).toEqual({ done: 1, count: 1, rate: 100 });
  });

  test.each([
    ['a wrong format', '?weekStart=16-11-2026'],
    ['a day that does not exist', '?weekStart=2026-02-30'],
    ['an empty value', '?weekStart='],
    ['two values', '?weekStart=2026-11-16&weekStart=2026-11-23'],
    ['text', '?weekStart=last-week'],
  ])('%s is rejected with 400', async (_name, query) => {
    const res = await getStats('Ayse', 'Zeynep', query);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'weekStart must be a date in YYYY-MM-DD format' });
  });

  describe('access (FR-M7-06)', () => {
    test.each([
      ['the child', 'Zeynep', 'Zeynep'],
      ['another child', 'Deniz', 'Zeynep'],
      ["another family's parent", 'Fatma', 'Zeynep'],
      ['a specialist who is not linked', 'Elif', 'Zeynep'],
      ['a linked specialist, for another child of the family', 'Mehmet', 'Deniz'],
    ])('%s gets 403', async (_name, userKey, childKey) => {
      const res = await getStats(userKey, childKey, '?weekStart=2026-11-16');

      expect(res.status).toBe(403);
      expect(res.body.statistics).toBeUndefined();
    });

    test("another family's child gets 403, and the parent still sees only their own child's tasks", async () => {
      const res = await getStats('Ayse', 'Ali', '?weekStart=2026-11-16');

      expect(res.status).toBe(403);
    });

    test('a child id that does not exist gets the same 403', async () => {
      const res = await request(app).get('/api/children/99999/statistics/weekly').set(as('Ayse'));

      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'You do not have access to this child' });
    });

    test('a specialist loses access as soon as the link is removed', async () => {
      await addUser('Temp', 'specialist');
      const { lastID } = await run(
        'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)',
        [users.Zeynep.id, users.Temp.id, 'coach']
      );
      expect((await getStats('Temp', 'Zeynep', '?weekStart=2026-11-16')).status).toBe(200);

      await run('DELETE FROM specialist_links WHERE id = ?', [lastID]);

      expect((await getStats('Temp', 'Zeynep', '?weekStart=2026-11-16')).status).toBe(403);
    });

    test('without a token the answer is 401', async () => {
      const res = await request(app).get(statsUrl('Zeynep'));

      expect(res.status).toBe(401);
    });

    test('the role is checked before the week, so a child gets 403 even with an invalid week', async () => {
      const res = await getStats('Zeynep', 'Zeynep', '?weekStart=nonsense');

      expect(res.status).toBe(403);
    });
  });

  test('only GET /weekly exists: other paths and methods get the JSON 404', async () => {
    const other = await request(app).get(`/api/children/${users.Zeynep.id}/statistics`).set(as('Ayse'));
    const post = await request(app).post(statsUrl('Zeynep')).set(as('Ayse'));

    expect(other.status).toBe(404);
    expect(post.status).toBe(404);
    expect(post.body).toEqual({ error: 'Not found' });
  });
});
