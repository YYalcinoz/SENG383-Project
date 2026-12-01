const express = require('express');
const { all } = require('../db/helpers');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireChildAccess } = require('../middleware/childAccess');
const { summaryLimiter } = require('../middleware/rateLimit');
const { isValidDate, getWeekRange } = require('../utils/week');
const { generateSummary, AiUnavailableError } = require('../ai');
const { MAX_RECORDS } = require('../ai/prompts');

// Mounted under /api/children/:childId/summary, so :childId comes from the parent path
const router = express.Router({ mergeParams: true });

const NO_RECORDS_MESSAGE = 'There are no records for this week';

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

    let text;
    try {
      // FR-M8-03: the role chooses the prompt. All records are passed; the AI module
      // sends at most MAX_RECORDS of them and tells the AI how many were left out.
      text = await generateSummary({ role: req.user.role, week, records: records.map(toAiRecord) });
    } catch (err) {
      // The provider failed, timed out or answered nothing. Answered here, so the
      // error (and its cause from the provider) never reaches the global error
      // handler, which would log all of it; the AI module has already logged its kind.
      if (err instanceof AiUnavailableError) return res.status(502).json({ error: err.message });
      throw err;
    }

    res.json({
      summary: {
        weekStart: week.start,
        weekEnd: week.end,
        text,
        aiGenerated: true,
        // FR-M8-05: built from the records that were sent, never from the AI's answer,
        // so the AI cannot add a source of its own. Only the records the AI module
        // actually sent are listed.
        sources: records.slice(0, MAX_RECORDS).map(({ type, id, title, date }) => ({ type, id, title, date })),
      },
    });
  }
);

module.exports = router;
