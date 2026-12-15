// Date helpers (M3, M7, M8). Dates are passed everywhere as YYYY-MM-DD text.
// Day arithmetic is done in UTC, so that the server's time zone or a daylight saving change
// cannot shift a day. Only "today" follows the server's local time (SDD, M3 API format).

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Is this a real calendar day: 2026-02-30 has the right format, but there is no such day
function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// Today's date in the server's local time. With UTC, last week would still be shown in Turkey
// between 00:00 and 03:00 on Monday.
function today(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// The week of the given day, Monday–Sunday: '2026-11-13' → { start: '2026-11-09', end: '2026-11-15' }.
// Without a date, this week. An invalid date is a programming error, so it throws;
// check a date from the user with isValidDate first.
function getWeekRange(dateString = today()) {
  if (!isValidDate(dateString)) {
    throw new RangeError(`Invalid date: ${dateString}`);
  }
  const dayOfWeek = new Date(`${dateString}T00:00:00Z`).getUTCDay(); // 0 = Pazar, 1 = Pazartesi
  const start = addDays(dateString, -((dayOfWeek + 6) % 7));
  return { start, end: addDays(start, 6) };
}

module.exports = { isValidDate, addDays, getWeekRange, today };
