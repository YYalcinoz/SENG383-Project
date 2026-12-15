const sqlite3 = require('sqlite3').verbose();
const dbPath = require('./path');

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    // If the database cannot be opened, stop instead of going on: otherwise the server looks
    // healthy, but requests that use the database wait forever without an answer
    console.error(`Cannot open the database at ${dbPath}: ${err.message}`);
    process.exit(1);
  }
  console.log('Successfully connected to the SQLite database.');
});

// Tablolar (roller: parent, specialist, child)
db.serialize(() => {
  // SQLite does not enforce foreign keys by default; they must be turned on for every connection
  db.run('PRAGMA foreign_keys = ON');

  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('parent', 'specialist', 'child')),
    parent_id INTEGER REFERENCES users(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS specialist_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES users(id),
    specialist_id INTEGER NOT NULL REFERENCES users(id),
    specialist_type TEXT NOT NULL CHECK(specialist_type IN (
      'teacher', 'psychologist', 'doctor', 'special education teacher', 'coach'
    )),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (child_id, specialist_id)
  )`);

  // M3: the weekly schedule. Dates are stored as YYYY-MM-DD and times as HH:MM; the format is
  // also checked in the database, because the weekly view and M8 compare dates as text
  // (event_date BETWEEN ...), and that only works when all dates have the same format.
  // date()/time() return NULL for an invalid date or time, and IS does not treat NULL as
  // equal. SQLite accepts "24:00" as a valid time, so < '24:00' is checked as well.
  db.run(`CREATE TABLE IF NOT EXISTS calendar_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES users(id),
    creator_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL CHECK(length(trim(title)) > 0),
    event_date TEXT NOT NULL CHECK(date(event_date) IS event_date),
    start_time TEXT NOT NULL CHECK(time(start_time) IS (start_time || ':00') AND start_time < '24:00'),
    end_time TEXT CHECK(end_time IS NULL OR (
      time(end_time) IS (end_time || ':00') AND end_time < '24:00' AND end_time > start_time
    )),
    event_type TEXT NOT NULL CHECK(event_type IN ('school', 'support', 'health', 'sports', 'other')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  // M4: tasks. due_date is stored as YYYY-MM-DD with the same rule as calendar_events.event_date,
  // and the format is checked in the database (the weekly count of M7 compares dates as
  // text). description may be left empty, so its default is ''. done_at is set only when the
  // child finishes the task: with status 'done' done_at is set, with 'todo' it is empty (the last
  // CHECK), and done_at must have the same format as CURRENT_TIMESTAMP (UTC).
  db.run(`CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES users(id),
    assigner_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL CHECK(length(trim(title)) > 0),
    description TEXT NOT NULL DEFAULT '',
    development_area TEXT NOT NULL CHECK(development_area IN (
      'motor', 'language', 'cognitive', 'social-emotional', 'self-care'
    )),
    due_date TEXT NOT NULL CHECK(date(due_date) IS due_date),
    status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo', 'done')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    done_at TEXT CHECK(done_at IS NULL OR datetime(done_at) IS done_at),
    CHECK((status = 'done') = (done_at IS NOT NULL))
  )`);

  // M5: specialist entries. entry_date is the date of the observation (chosen by the specialist) and,
  // like the other dates, is stored as YYYY-MM-DD; M8 selects the week's entries by this column.
  // created_at is when the entry was saved. is_edited and updated_at change together: 0 and empty
  // for an entry that was not edited, 1 and set for an edited entry (FR-M5-05, the last CHECK);
  // updated_at has the same format as CURRENT_TIMESTAMP (UTC). development_area uses the same list as tasks.
  db.run(`CREATE TABLE IF NOT EXISTS specialist_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES users(id),
    author_id INTEGER NOT NULL REFERENCES users(id),
    entry_date TEXT NOT NULL CHECK(date(entry_date) IS entry_date),
    entry_type TEXT NOT NULL CHECK(entry_type IN ('observation', 'session-note', 'evaluation')),
    development_area TEXT NOT NULL CHECK(development_area IN (
      'motor', 'language', 'cognitive', 'social-emotional', 'self-care'
    )),
    title TEXT NOT NULL CHECK(length(trim(title)) > 0),
    observation_text TEXT NOT NULL CHECK(length(trim(observation_text)) > 0),
    is_edited INTEGER NOT NULL DEFAULT 0 CHECK(is_edited IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT CHECK(updated_at IS NULL OR datetime(updated_at) IS updated_at),
    CHECK((is_edited = 1) = (updated_at IS NOT NULL))
  )`);

  // M6: documents. The file itself is on disk under stored_name, a random name made by
  // the server, so the name the user chose (original_name) is only shown, never used as
  // a path. mime_type is the type found in the file's content, not the one the browser
  // sent; the limits match routes/documents.js.
  db.run(`CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES users(id),
    uploader_id INTEGER NOT NULL REFERENCES users(id),
    original_name TEXT NOT NULL CHECK(length(original_name) BETWEEN 1 AND 255),
    stored_name TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL CHECK(mime_type IN ('application/pdf', 'image/png', 'image/jpeg')),
    size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 10485760),
    uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  // M8: feedback on the AI summary (FR-M8-06). The summary itself is not stored here, only who rated
  // which week of which child and how. week_start is always the Monday of that week (the API
  // converts it with getWeekRange, and the CHECK enforces it; strftime('%w') is '1' for Monday),
  // so the same week always lands on the same row. Thanks to UNIQUE a person rates a week once;
  // rating again updates the row, and created_at becomes the time of the last rating.
  db.run(`CREATE TABLE IF NOT EXISTS ai_feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES users(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    week_start TEXT NOT NULL CHECK(date(week_start) IS week_start AND strftime('%w', week_start) = '1'),
    rating TEXT NOT NULL CHECK(rating IN ('helpful', 'incorrect')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(child_id, user_id, week_start)
  )`);

  // HLX-119: the last AI summary of one week of one child for each role (the parent and the
  // specialist summaries use different prompts). input_hash is the SHA-256 of what was sent
  // to the AI (summaryHash in src/ai); when the records, the prompt or the model change, the
  // hash changes and a new summary replaces this one. Every linked specialist shares the
  // specialist summary, as they see the same records.
  db.run(`CREATE TABLE IF NOT EXISTS ai_summaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    child_id INTEGER NOT NULL REFERENCES users(id),
    week_start TEXT NOT NULL CHECK(date(week_start) IS week_start AND strftime('%w', week_start) = '1'),
    role TEXT NOT NULL CHECK(role IN ('parent', 'specialist')),
    input_hash TEXT NOT NULL CHECK(length(input_hash) = 64 AND input_hash NOT GLOB '*[^0-9a-f]*'),
    text TEXT NOT NULL CHECK(length(trim(text, char(32, 9, 10, 13))) > 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(child_id, week_start, role)
  )`);
});

module.exports = db;
