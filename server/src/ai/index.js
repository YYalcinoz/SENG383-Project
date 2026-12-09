// The AI module (M8). Every AI call goes through generateSummary; routes never call the
// SDK directly. See SDD, "AI module (M8)".

const crypto = require('crypto');
const { readAiConfig } = require('./config');
const { buildPrompt } = require('./prompts');
const { mockSummary } = require('./mock');
const { callGemini } = require('./gemini');

const ROLES = ['parent', 'specialist'];
const RECORD_TYPES = ['task', 'event', 'entry'];

// The summary cannot be made right now (provider error, timeout, empty answer). The
// route answers 502 with a fixed message; the details stay on the server.
class AiUnavailableError extends Error {
  constructor(cause) {
    super('The AI summary is not available right now', { cause });
    this.name = 'AiUnavailableError';
  }
}

// Called once when the server starts (src/index.js): a wrong AI_MODE, or gemini without
// a key or a model, stops the server with a clear message instead of failing later.
function assertAiConfig(env = process.env) {
  readAiConfig(env);
}

// A wrong argument is a mistake in the calling route, not a user error, so it throws
// a TypeError (500). A week with no records must not reach this function (FR-M8-09).
function checkInput({ role, week, records }) {
  if (!ROLES.includes(role)) throw new TypeError(`role must be one of: ${ROLES.join(', ')}`);
  if (!week || typeof week.start !== 'string' || typeof week.end !== 'string') {
    throw new TypeError('week must be { start, end }');
  }
  if (!Array.isArray(records) || records.length === 0) {
    throw new TypeError('records must be a non-empty array; skip the AI when the week has no records');
  }
  for (const record of records) {
    if (!record || !RECORD_TYPES.includes(record.type) || typeof record.title !== 'string') {
      throw new TypeError('every record needs a type (task, event or entry) and a title');
    }
  }
}

// FR-M8-01, FR-M8-03: returns the summary of one week as plain text.
//   role:    'parent' or 'specialist' (chooses the prompt)
//   week:    { start, end } from getWeekRange
//   records: [{ type, date, title, developmentArea?, status?, entryType?, text? }],
//            only the records the user may see (FR-M8-02), without ids, names or emails
// The second argument is for tests only.
async function generateSummary(input, { config = readAiConfig(), createClient, timeoutMs } = {}) {
  checkInput(input);

  if (config.mode === 'mock') return mockSummary(input);

  try {
    return await callGemini(buildPrompt(input), config, { createClient, timeoutMs });
  } catch (err) {
    // Only the kind of error is logged, never the prompt, the records or the answer
    const status = err?.status ?? err?.code;
    console.error(`AI summary failed: ${err?.name ?? 'Error'}${status ? ` (${status})` : ''}`);
    throw new AiUnavailableError(err);
  }
}

// HLX-119: a SHA-256 hash (64 hex characters) of everything that decides the summary: the
// prompt that would be sent (the role, the week and the records, cut at MAX_RECORDS), and
// the mode and the model. The route stores it with the summary and calls the AI again only
// when it changes. Because the prompt itself is hashed, a change of the prompt text also
// makes new summaries; because the mode and the model are hashed, a mock summary is never
// shown after switching to gemini, and a new model writes its own summaries.
function summaryHash(input, { config = readAiConfig() } = {}) {
  checkInput(input);
  const data = JSON.stringify({ mode: config.mode, model: config.model ?? null, prompt: buildPrompt(input) });
  return crypto.createHash('sha256').update(data).digest('hex');
}

module.exports = { generateSummary, summaryHash, assertAiConfig, AiUnavailableError };
