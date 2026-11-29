// AI settings (M8), read from server/.env. See SDD, "AI module (M8)".

const AI_MODES = ['mock', 'gemini'];

// Returns { mode, apiKey, model } or throws an Error that says what is wrong. The
// message never contains the API key.
//
// - In tests (NODE_ENV=test) the mode is always mock, whatever .env says, so tests and
//   CI never call the external API (FR-M8-07).
// - Without AI_MODE the mode is mock.
// - Any other value than mock or gemini is an error, so a typo does not silently fall
//   back to the mock.
// - gemini needs GEMINI_API_KEY and GEMINI_MODEL. The model name is not written in the
//   code, because Gemini model names change often.
function readAiConfig(env = process.env) {
  if (env.NODE_ENV === 'test') return { mode: 'mock' };

  const mode = env.AI_MODE === undefined || env.AI_MODE === '' ? 'mock' : env.AI_MODE;
  if (!AI_MODES.includes(mode)) {
    throw new Error(`AI_MODE must be "mock" or "gemini", not "${mode}" (see server/.env.example)`);
  }
  if (mode === 'mock') return { mode };

  if (!env.GEMINI_API_KEY) {
    throw new Error('AI_MODE=gemini needs GEMINI_API_KEY in server/.env (see server/.env.example)');
  }
  if (!env.GEMINI_MODEL) {
    throw new Error('AI_MODE=gemini needs GEMINI_MODEL in server/.env (see server/.env.example)');
  }
  return { mode, apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL };
}

module.exports = { AI_MODES, readAiConfig };
