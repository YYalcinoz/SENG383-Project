// The call to the Gemini API (AI_MODE=gemini). The SDK is loaded only here and only in
// gemini mode, so the mock mode, the tests and CI never load it or reach the internet.

// SDD: if the provider does not answer within 15 seconds, the summary is not available
const TIMEOUT_MS = 15_000;

// One client per API key, created on the first call
let cached = null;

function defaultCreateClient(apiKey) {
  // Loaded here and not at the top, see above
  const { GoogleGenAI } = require('@google/genai');
  return new GoogleGenAI({ apiKey });
}

function clientFor(apiKey, createClient) {
  if (createClient !== defaultCreateClient) return createClient(apiKey);
  if (!cached || cached.apiKey !== apiKey) cached = { apiKey, client: createClient(apiKey) };
  return cached.client;
}

class TimeoutError extends Error {
  constructor() {
    super('The AI provider did not answer in time');
    this.name = 'TimeoutError';
  }
}

// Sends the prompt and returns the model's text. Throws on a provider error, on a
// timeout and on an empty answer; the caller turns every failure into AiUnavailableError.
// temperature, topP and topK are not sent: the current Gemini models should run with
// their default values.
async function callGemini(
  { systemInstruction, contents },
  { apiKey, model },
  { createClient = defaultCreateClient, timeoutMs = TIMEOUT_MS } = {},
) {
  const client = clientFor(apiKey, createClient);
  const controller = new AbortController();
  let timer;
  // The abort signal stops the request; the race makes sure the answer never waits
  // longer than the timeout, even while the SDK is between retries
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError());
    }, timeoutMs);
  });

  try {
    const response = await Promise.race([
      client.models.generateContent({
        model,
        contents,
        config: { systemInstruction, abortSignal: controller.signal },
      }),
      timeout,
    ]);
    const text = typeof response?.text === 'string' ? response.text.trim() : '';
    if (!text) throw new Error('The AI provider returned an empty answer');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { callGemini, TIMEOUT_MS, TimeoutError };
