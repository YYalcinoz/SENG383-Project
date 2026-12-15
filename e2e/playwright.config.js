import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

const dir = path.dirname(fileURLToPath(import.meta.url))

// The E2E tests run apart from the development setup: they have their own database file and
// their own ports. So they do not clash with a running `npm start` / `npm run dev`, and the tests
// never delete the development database (server/database.db).
const BACKEND_PORT = 3100
const FRONTEND_PORT = 5180
const DATA_DIR = path.join(dir, '.data')
const DB_PATH = path.join(DATA_DIR, 'e2e.db')
// Uploaded documents go here, not to server/uploads, so the E2E tests never add files to
// (and the seed never removes files from) the developer's own upload folder (M6)
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads')
fs.mkdirSync(DATA_DIR, { recursive: true })

export default defineConfig({
  testDir: './tests',
  // All tests share one seeded database that is NOT reset between tests, so they run one
  // at a time. Rule for every new test: a test that changes data must either undo its change
  // (e.g. link a specialist, then unlink them) or use data that no other test relies on.
  // The login tests rely on Ayşe, Zeynep and Mehmet being linked to Zeynep only; Fatma, Ali and Elif
  // are free for tests that change data. Flow 2 adds one task to Zeynep (there is no API to
  // delete it), so no test may rely on Zeynep having no tasks. The documents test uploads one
  // file for Deniz (documents cannot be deleted), so no test may rely on Deniz having a fixed
  // number of documents. Flow 3 adds one specialist entry to Deniz (entries cannot be deleted
  // either), so no test may rely on Deniz having a fixed number of entries. The schedule tests
  // add calendar events with unique titles to Zeynep (events cannot be deleted), so no test
  // may rely on Zeynep having a fixed number of events. The entries tests add entries with
  // unique titles to Zeynep, so no test may rely on Zeynep having a fixed number of entries;
  // one of them links Elif to Zeynep for a moment and unlinks her again (an afterEach does it
  // even when a step fails). The tasks tests (tasks.spec.js) add tasks to Ali (Fatma assigns
  // them) and a child cannot delete them, so no test may rely on Ali having no tasks or a
  // fixed number of tasks. The statistics tests (statistics.spec.js) read Deniz's tasks and rely on
  // the numbers of the seed (this week 3 of 5 done, next week 0 of 3), so no test may change
  // Deniz's tasks: assign one, mark one done or move one to another week. The one statistics
  // test that changes data uses Ali, and it reads Ali's numbers first, because other tests also
  // add tasks to Ali. The summary feedback test rates the summary of Deniz's next week as
  // Selin (a rating cannot be deleted), so no test may rely on Selin having no rating for that
  // week. There is
  // deliberately no reset endpoint: a test-only route that wipes the database would be
  // dangerous if it were ever enabled in production.
  workers: 1,
  fullyParallel: false,
  // A test.only left by mistake in CI must not skip all the other tests
  forbidOnly: !!process.env.CI,
  // No retries: a flaky test must be fixed, not hidden
  retries: 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    // The step-by-step trace and the screenshot of a failed test stay in the HTML report
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Every run starts with fresh seed data
      command: 'npm run seed && npm start',
      cwd: path.join(dir, '../server'),
      // AI_MODE is fixed to mock, so an AI_MODE=gemini in server/.env never makes the
      // E2E tests call the real Gemini API (FR-M8-07)
      env: { ...process.env, DB_PATH, UPLOAD_DIR, PORT: String(BACKEND_PORT), JWT_SECRET: 'e2e-only-secret', AI_MODE: 'mock' },
      url: `http://127.0.0.1:${BACKEND_PORT}/api/health`,
      // Never use a server that is already running: it may be connected to the wrong database
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npm run dev -- --port ${FRONTEND_PORT} --strictPort`,
      cwd: path.join(dir, '../client'),
      env: { ...process.env, API_URL: `http://127.0.0.1:${BACKEND_PORT}` },
      url: `http://localhost:${FRONTEND_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
