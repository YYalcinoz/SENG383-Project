const bcrypt = require('bcryptjs');
const dbPath = require('../src/db/path');
const { resetDatabase } = require('./resetDatabase');

// The seed always builds everything from scratch. CREATE TABLE IF NOT EXISTS does not change
// old tables, so after a schema change an old file would break the app. The data is synthetic.
if (!resetDatabase(dbPath)) {
  console.error(
    'Cannot delete the database file, probably because the backend is still running. ' +
      'Stop the backend and run npm run seed again.'
  );
  process.exit(1);
}

// The uploaded files of the old database are removed too, so the folder matches the new,
// empty documents table (M6)
const { uploadDir } = require('../src/config');
const { clearUploads } = require('./clearUploads');
const uploads = clearUploads(uploadDir);
if (uploads.removed > 0) console.log(`Removed ${uploads.removed} uploaded files of the old database`);
if (uploads.kept > 0) console.log(`Kept ${uploads.kept} other entries in ${uploadDir} (not uploaded documents)`);

const db = require('../src/db/database');
const { run } = require('../src/db/helpers');
const { addDays, getWeekRange, today } = require('../src/utils/week');

// Only for the synthetic demo accounts
const passwordHash = bcrypt.hashSync('password123', 10);

// There are three families. The second family is there to test that a user cannot reach
// another family's child; the third (Selin, Deniz) is for the demo data.
//
// The E2E tests rely on these accounts, so the first two families and their links must not change:
// Ayşe sees only Zeynep, Mehmet sees only Zeynep; Fatma, Ali and Elif have no links at all
// (the Flow 1 E2E test links Elif to Ali and undoes it). That is why the demo data is added
// to a new family.
const families = [
  {
    parent: { name: 'Ayşe Yılmaz', email: 'ayse@example.com' },
    children: [{ name: 'Zeynep Yılmaz', email: 'zeynep@example.com' }],
  },
  {
    parent: { name: 'Fatma Şahin', email: 'fatma@example.com' },
    children: [{ name: 'Ali Şahin', email: 'ali@example.com' }],
  },
  {
    parent: { name: 'Selin Kaya', email: 'selin@example.com' },
    children: [{ name: 'Deniz Kaya', email: 'deniz@example.com' }],
  },
];

// Elif is linked to no child: so the parent's flow of linking a specialist (Flow 1)
// can be shown in the demo and in the E2E tests
const specialists = [
  { name: 'Mehmet Demir', email: 'mehmet@example.com' },
  { name: 'Elif Arslan', email: 'elif@example.com' },
  { name: 'Burak Öztürk', email: 'burak@example.com' },
];

// Mehmet is linked only to Zeynep. That he is not linked to Ali is used to test that a
// specialist who is not linked cannot see the child's data.
// Burak is linked only to the demo child Deniz.
const links = [
  { specialist: 'mehmet@example.com', child: 'zeynep@example.com', type: 'teacher' },
  { specialist: 'burak@example.com', child: 'deniz@example.com', type: 'psychologist' },
];

// --- Demo data (only for Deniz) ---
// Dates are relative to the Monday of the week the seed runs: day 0 is this Monday, day 7 next
// Monday. So this week and next week look full on whatever day the demo is given.
const SELIN = 'selin@example.com';
const BURAK = 'burak@example.com';

const demoEvents = [
  // This week
  { day: 0, start: '08:30', end: '15:30', title: 'School', type: 'school', by: SELIN },
  { day: 1, start: '16:00', end: '17:00', title: 'Swimming class', type: 'sports', by: SELIN },
  { day: 2, start: '14:00', end: '14:45', title: 'Session with Burak', type: 'support', by: BURAK },
  { day: 3, start: '10:30', end: null, title: 'Dentist check-up', type: 'health', by: SELIN },
  { day: 5, start: '11:00', end: '13:00', title: 'Visit to grandma', type: 'other', by: SELIN },
  // Gelecek hafta
  { day: 7, start: '08:30', end: '15:30', title: 'School', type: 'school', by: SELIN },
  { day: 8, start: '16:00', end: '17:00', title: 'Swimming class', type: 'sports', by: SELIN },
  { day: 9, start: '14:00', end: '14:45', title: 'Session with Burak', type: 'support', by: BURAK },
  { day: 11, start: '15:00', end: null, title: 'School play rehearsal', type: 'school', by: SELIN },
  { day: 12, start: '10:00', end: '12:00', title: 'Football match', type: 'sports', by: SELIN },
];

const demoTasks = [
  // This week: some of them done
  {
    day: 1,
    title: 'Read a picture book for 15 minutes',
    description: 'Read it aloud and tell what happened in the story.',
    area: 'language',
    by: SELIN,
    done: true,
  },
  { day: 2, title: 'Tie your shoelaces by yourself', description: '', area: 'self-care', by: SELIN, done: true },
  {
    day: 3,
    title: 'Name three feelings you had today',
    description: 'Write them down or tell them to your mum.',
    area: 'social-emotional',
    by: BURAK,
    done: false,
  },
  { day: 4, title: 'Sort the toy blocks by colour', description: '', area: 'cognitive', by: BURAK, done: true },
  { day: 5, title: 'Throw and catch a ball ten times', description: '', area: 'motor', by: SELIN, done: false },
  // Next week: all of them to do
  { day: 7, title: 'Tell about your weekend in five sentences', description: '', area: 'language', by: SELIN, done: false },
  { day: 8, title: 'Draw a picture of your family', description: '', area: 'motor', by: BURAK, done: false },
  { day: 10, title: 'Help to set the table for dinner', description: '', area: 'self-care', by: SELIN, done: false },
];

// Burak's entries about Deniz (M5). Dates are relative to the day the seed runs (daysAgo: how
// many days ago), because an entry records something that has happened and the API rejects a future date.
// One falls on today, so this week always has at least one entry, whatever day the seed runs (for the M8
// summary).
// The entry with edited: true counts as edited, to show the "Edited" label on the page.
const demoEntries = [
  {
    daysAgo: 0,
    type: 'session-note',
    area: 'social-emotional',
    title: 'Naming feelings',
    text:
      'We played a game with feeling cards. Deniz named happy, sad and angry without help.\n' +
      'He found "worried" hard to describe. We will practise it again next session.',
  },
  {
    daysAgo: 2,
    type: 'observation',
    area: 'language',
    title: 'Retelling a story',
    text: 'Deniz retold a short picture book in the right order, using full sentences.',
  },
  {
    daysAgo: 5,
    type: 'observation',
    area: 'motor',
    title: 'Ball games in the garden',
    text: 'He caught a large ball with both hands most of the time; catching a small ball is still difficult.',
  },
  {
    daysAgo: 8,
    type: 'evaluation',
    area: 'cognitive',
    title: 'Sorting and matching',
    text: 'Deniz sorted blocks by colour and by size. Sorting by two rules at once is the next step.',
    edited: true,
  },
  {
    daysAgo: 12,
    type: 'session-note',
    area: 'self-care',
    title: 'Morning routine plan',
    text: 'We made a picture plan for the morning routine with Selin: wash, dress, breakfast, pack the bag.',
  },
];

async function insertUser(user, role, parentId = null) {
  const { lastID } = await run(
    'INSERT INTO users (name, email, password_hash, role, parent_id) VALUES (?, ?, ?, ?, ?)',
    [user.name, user.email, passwordHash, role, parentId]
  );
  console.log(`Added ${role}: ${user.name}`);
  return lastID;
}

async function seed() {
  // email -> id; needed for the children's parent_id and the links
  const ids = {};

  // The parent is inserted first, because the child's parent_id points to the parent's id
  for (const { parent, children } of families) {
    ids[parent.email] = await insertUser(parent, 'parent');
    for (const child of children) {
      ids[child.email] = await insertUser(child, 'child', ids[parent.email]);
    }
  }

  for (const specialist of specialists) {
    ids[specialist.email] = await insertUser(specialist, 'specialist');
  }

  for (const link of links) {
    await run(
      'INSERT INTO specialist_links (child_id, specialist_id, specialist_type) VALUES (?, ?, ?)',
      [ids[link.child], ids[link.specialist], link.type]
    );
    console.log(`Linked ${link.specialist} to ${link.child} as ${link.type}`);
  }

  await seedDemoData(ids);
}

async function seedDemoData(ids) {
  const monday = getWeekRange().start;
  const childId = ids['deniz@example.com'];

  for (const event of demoEvents) {
    await run(
      `INSERT INTO calendar_events
        (child_id, creator_id, title, event_date, start_time, end_time, event_type)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [childId, ids[event.by], event.title, addDays(monday, event.day), event.start, event.end, event.type]
    );
  }
  console.log(`Added ${demoEvents.length} calendar events for Deniz Kaya`);

  for (const task of demoTasks) {
    const { lastID } = await run(
      `INSERT INTO tasks (child_id, assigner_id, title, description, development_area, due_date)
        VALUES (?, ?, ?, ?, ?, ?)`,
      [childId, ids[task.by], task.title, task.description, task.area, addDays(monday, task.day)]
    );
    if (task.done) {
      // The same as PATCH .../done in the API: done_at is the moment the task was done. The time the
      // seed runs is used, so a task never looks done in the future.
      await run("UPDATE tasks SET status = 'done', done_at = CURRENT_TIMESTAMP WHERE id = ?", [lastID]);
    }
  }
  console.log(`Added ${demoTasks.length} tasks for Deniz Kaya`);

  for (const entry of demoEntries) {
    const { lastID } = await run(
      `INSERT INTO specialist_entries
        (child_id, author_id, entry_date, entry_type, development_area, title, observation_text)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [childId, ids[BURAK], addDays(today(), -entry.daysAgo), entry.type, entry.area, entry.title, entry.text]
    );
    if (entry.edited) {
      // The same as PATCH in the API: is_edited and updated_at change together
      await run('UPDATE specialist_entries SET is_edited = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [lastID]);
    }
  }
  console.log(`Added ${demoEntries.length} specialist entries for Deniz Kaya`);
}

console.log('Seed process started...');

seed()
  .then(() => console.log('Seed process completed.'))
  .catch((err) => {
    console.error('Seed process failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
