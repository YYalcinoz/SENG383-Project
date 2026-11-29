const express = require('express');
const { all } = require('../db/helpers');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireChildAccess } = require('../middleware/childAccess');
const { isValidDate, getWeekRange } = require('../utils/week');
const { DEVELOPMENT_AREAS } = require('./tasks');

// Mounted under /api/children/:childId/statistics, so :childId comes from the parent path
const router = express.Router({ mergeParams: true });

// FR-M7-02: the share of done tasks as a whole-number percentage, rounded to the
// nearest (1/3 → 33, 2/3 → 67). FR-M7-04: without tasks there is no rate (null), so
// the page shows "no tasks this week" instead of 0%.
const rateOf = (done, count) => (count === 0 ? null : Math.round((done * 100) / count));

const stats = (done, count) => ({ done, count, rate: rateOf(done, count) });

// FR-M7-01 … FR-M7-04, FR-M7-06: the task completion rate of one week (Monday–Sunday),
// in total and for each development area. A task belongs to the week of its due date
// and counts as done if its status is done now, even if it was finished later. M7 has
// no table of its own: the numbers are counted from tasks on every request (SDD).
// Only the parent and linked specialists may see statistics, not the child.
router.get('/weekly', authenticate, requireRole('parent', 'specialist'), requireChildAccess, async (req, res) => {
  const { weekStart } = req.query;
  // An array (?weekStart=a&weekStart=b) is not a valid date either
  if (weekStart !== undefined && !isValidDate(weekStart)) {
    return res.status(400).json({ error: 'weekStart must be a date in YYYY-MM-DD format' });
  }

  // Any day of the week is accepted and turned into its Monday; without it, this week
  // (FR-M7-05)
  const week = getWeekRange(weekStart);
  const rows = await all(
    `SELECT development_area AS area, COUNT(*) AS count, SUM(status = 'done') AS done
      FROM tasks
      WHERE child_id = ? AND due_date BETWEEN ? AND ?
      GROUP BY development_area`,
    [req.child.id, week.start, week.end]
  );

  // Every area is always listed, in the same order, so the page can show
  // "no tasks" for an area without a task (FR-M7-03, FR-M7-04)
  const byArea = DEVELOPMENT_AREAS.map((area) => {
    const row = rows.find((r) => r.area === area);
    return { area, ...stats(row ? row.done : 0, row ? row.count : 0) };
  });
  const done = byArea.reduce((sum, a) => sum + a.done, 0);
  const count = byArea.reduce((sum, a) => sum + a.count, 0);

  res.json({
    statistics: { weekStart: week.start, weekEnd: week.end, total: stats(done, count), byArea },
  });
});

module.exports = router;
