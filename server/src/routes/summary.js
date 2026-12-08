const express = require('express');
const { all, get, run } = require('../db/helpers');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireChildAccess } = require('../middleware/childAccess');
const { summaryLimiter } = require('../middleware/rateLimit');
const { isValidDate, getWeekRange } = require('../utils/week');
const { generateSummary, summaryHash, AiUnavailableError } = require('../ai');
const { MAX_RECORDS } = require('../ai/prompts');

// Mounted under /api/children/:childId/summary, so :childId comes from the parent path
const router = express.Router({ mergeParams: true });

const NO_RECORDS_MESSAGE = 'There are no records for this week';

// Must match the CHECK constraint on ai_feedback.rating
const RATINGS = ['helpful', 'incorrect'];

// Records of the same day: events first, then tasks, then entries (then by id), so the
// AI and the source list always get them in the same order
const TYPE_ORDER = { event: 0, task: 1, entry: 2 };

// All of the child's tasks, calendar events and specialist entries of one week, sorted
// by date. Each module decides the week by its own date column (SDD: tasks due_date,
// events event_date, entries entry_date), the same as M7. The parent and every linked
// specialist may see all three modules, so these are exactly the records the user may
// see (FR-M8-02). Only the fields the AI module may receive are selected, plus the id,
// which stays in the route for the source list.
async function weekRecords(childId, week) {
  const params = [childId, week.start, week.end];
  const [tasks, events, entries] = await Promise.all([
    all(
      `SELECT id, due_date AS date, title, description, development_area AS developmentArea, status
        FROM tasks WHERE child_id = ? AND due_date BETWEEN ? AND ?`,
      params
    ),
    all(
      `SELECT id, event_date AS date, title
        FROM calendar_events WHERE child_id = ? AND event_date BETWEEN ? AND ?`,
      params
    ),
    all(
      `SELECT id, entry_date AS date, title, development_area AS developmentArea,
          entry_type AS entryType, observation_text AS text
        FROM specialist_entries WHERE child_id = ? AND entry_date BETWEEN ? AND ?`,
      params
    ),
  ]);

  return [
    // A task's description is its text; an empty description is not sent
    ...tasks.map(({ description, ...task }) => ({ type: 'task', ...task, text: description || undefined })),
    ...events.map((event) => ({ type: 'event', ...event })),
    ...entries.map((entry) => ({ type: 'entry', ...entry })),
  ].sort((a, b) => a.date.localeCompare(b.date) || TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.id - b.id);
}

// What the AI module receives: no ids, names or email addresses (FR-M8-02, SDD)
function toAiRecord({ type, date, title, developmentArea, status, entryType, text }) {
  const record = { type, date, title };
  if (developmentArea) record.developmentArea = developmentArea;
  if (status) record.status = status;
  if (entryType) record.entryType = entryType;
  if (text) record.text = text;
  return record;
}

// FR-M8-01 … FR-M8-05, FR-M8-08, FR-M8-09: the AI summary of one week (Monday–Sunday)
// for the parent or a linked specialist; the child gets 403 from requireRole. The
// limiter runs after the access checks, so only allowed requests count.
router.get(
  '/weekly',
  authenticate,
  requireRole('parent', 'specialist'),
  requireChildAccess,
  summaryLimiter,
  async (req, res) => {
    const { weekStart } = req.query;
    // An array (?weekStart=a&weekStart=b) is not a valid date either
    if (weekStart !== undefined && !isValidDate(weekStart)) {
      return res.status(400).json({ error: 'weekStart must be a date in YYYY-MM-DD format' });
    }

    // Any day of the week is accepted and turned into its Monday; without it, this week
    const week = getWeekRange(weekStart);
    const records = await weekRecords(req.child.id, week);

    // FR-M8-09: a week without records is a normal state, shown as a message; the AI
    // is never called for it
    if (records.length === 0) {
      return res.json({ summary: null, message: NO_RECORDS_MESSAGE });
    }

    // The user's own earlier rating of this week, so the page can show it; never the
    // rating of another user
    const feedback = await get('SELECT rating FROM ai_feedback WHERE child_id = ? AND user_id = ? AND week_start = ?', [
      req.child.id,
      req.user.id,
      week.start,
    ]);

    // FR-M8-03: the role chooses the prompt. All records are passed; the AI module
    // sends at most MAX_RECORDS of them and tells the AI how many were left out.
    const input = { role: req.user.role, week, records: records.map(toAiRecord) };
    const key = [req.child.id, week.start, req.user.role];

    // HLX-119: the stored summary is used while the hash of the input is the same, so the
    // AI is called again only when the records, the prompt or the model changed
    const inputHash = summaryHash(input);
    const stored = await get(
      `SELECT text, input_hash AS inputHash, strftime('%Y-%m-%dT%H:%M:%SZ', created_at) AS generatedAt
        FROM ai_summaries WHERE child_id = ? AND week_start = ? AND role = ?`,
      key
    );

    let text;
    let generatedAt;
    const cached = Boolean(stored) && stored.inputHash === inputHash;
    if (cached) {
      ({ text, generatedAt } = stored);
    } else {
      try {
        text = await generateSummary(input);
      } catch (err) {
        // The provider failed, timed out or answered nothing. Answered here, so the
        // error (and its cause from the provider) never reaches the global error
        // handler, which would log all of it; the AI module has already logged its kind.
        // Nothing is stored, so the next request tries the AI again.
        if (err instanceof AiUnavailableError) return res.status(502).json({ error: err.message });
        throw err;
      }

      // One row for each child, week and role: a new summary replaces the old one
      await run(
        `INSERT INTO ai_summaries (child_id, week_start, role, input_hash, text) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT (child_id, week_start, role)
          DO UPDATE SET input_hash = excluded.input_hash, text = excluded.text, created_at = CURRENT_TIMESTAMP`,
        [...key, inputHash, text]
      );
      ({ generatedAt } = await get(
        `SELECT strftime('%Y-%m-%dT%H:%M:%SZ', created_at) AS generatedAt
          FROM ai_summaries WHERE child_id = ? AND week_start = ? AND role = ?`,
        key
      ));
    }

    res.json({
      summary: {
        weekStart: week.start,
        weekEnd: week.end,
        text,
        aiGenerated: true,
        // Whether the stored summary was used, and when it was written (ISO 8601 UTC)
        cached,
        generatedAt,
        // FR-M8-05: built from the records that were sent, never from the AI's answer,
        // so the AI cannot add a source of its own. Only the records the AI module
        // actually sent are listed.
        sources: records.slice(0, MAX_RECORDS).map(({ type, id, title, date }) => ({ type, id, title, date })),
        myRating: feedback ? feedback.rating : null,
      },
    });
  }
);

// FR-M8-06, FR-M8-08: the parent or a linked specialist rates the summary of one week as
// helpful or incorrect. The summary text is not sent or stored (SDD): it would come from
// the client, so the server could not check it. Rating the same week again replaces the
// earlier rating. The rating belongs to the week, not to one text: when the summary is
// written again because the records changed (HLX-119), the rating stays.
router.post('/feedback', authenticate, requireRole('parent', 'specialist'), requireChildAccess, async (req, res) => {
  const { weekStart, rating } = req.body || {};

  // A missing weekStart is an error here: a rating always belongs to one week
  if (!isValidDate(weekStart)) {
    return res.status(400).json({ error: 'weekStart must be a date in YYYY-MM-DD format' });
  }
  if (!RATINGS.includes(rating)) {
    return res.status(400).json({ error: 'Rating must be helpful or incorrect' });
  }

  // Any day of the week is stored as its Monday, so one week is always one row
  const week = getWeekRange(weekStart);

  // FR-M8-09: a week without records has no summary, so there is nothing to rate. The
  // same function as the summary decides it, so the two can never disagree.
  if ((await weekRecords(req.child.id, week)).length === 0) {
    return res.status(400).json({ error: 'There is no summary for this week' });
  }

  // The user and the child come from the token and the URL, never from the body
  await run(
    `INSERT INTO ai_feedback (child_id, user_id, week_start, rating) VALUES (?, ?, ?, ?)
      ON CONFLICT (child_id, user_id, week_start)
      DO UPDATE SET rating = excluded.rating, created_at = CURRENT_TIMESTAMP`,
    [req.child.id, req.user.id, week.start, rating]
  );

  res.json({ feedback: { weekStart: week.start, rating } });
});

module.exports = router;
