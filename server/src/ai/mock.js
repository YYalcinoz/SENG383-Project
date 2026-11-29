// The mock summary (FR-M8-07). It is built only from counts, so the same records always
// give the same text and tests can check it. It starts with "(Mock summary)", so nobody
// takes it for an answer of the real AI.

const AREAS = ['motor', 'language', 'cognitive', 'social-emotional', 'self-care'];

// count(1, 'task') → '1 task', count(2, 'entry', 'entries') → '2 entries'
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function mockSummary({ role, records }) {
  const tasks = records.filter((r) => r.type === 'task');
  const done = tasks.filter((r) => r.status === 'done').length;
  const events = records.filter((r) => r.type === 'event').length;
  const entries = records.filter((r) => r.type === 'entry').length;

  const sentences = [
    '(Mock summary)',
    tasks.length === 0
      ? 'No tasks were due this week.'
      : `This week, ${done} of ${count(tasks.length, 'task')} ${tasks.length === 1 ? 'was' : 'were'} completed.`,
    `There were ${count(events, 'calendar event')} and ${count(entries, 'specialist entry', 'specialist entries')}.`,
  ];

  // The specialist prompt groups by development area (FR-M8-03), so the mock does too
  if (role === 'specialist') {
    const parts = AREAS.flatMap((area) => {
      const areaTasks = tasks.filter((r) => r.developmentArea === area);
      const areaEntries = records.filter((r) => r.type === 'entry' && r.developmentArea === area).length;
      if (areaTasks.length === 0 && areaEntries === 0) return [];
      const areaDone = areaTasks.filter((r) => r.status === 'done').length;
      return [`${area}: ${areaDone}/${areaTasks.length} tasks done, ${count(areaEntries, 'entry', 'entries')}`];
    });
    sentences.push(parts.length > 0 ? `By development area: ${parts.join('; ')}.` : 'No development area has records.');
  }

  return sentences.join(' ');
}

module.exports = { mockSummary };
