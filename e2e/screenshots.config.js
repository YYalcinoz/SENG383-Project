import config from './playwright.config.js'

// Takes the screenshots of every screen for the SDD ("6. User Interface"): `npm run screenshots`.
// It starts the same seeded backend and frontend as the end-to-end tests, but runs only the
// files in ./screenshots, so `npm test` never takes screenshots and this never runs the tests.
export default {
  ...config,
  testDir: './screenshots',
  reporter: [['list']],
}
