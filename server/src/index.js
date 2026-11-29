// Loads server/.env first, so the AI check below sees AI_MODE from it
require('./config');
const { assertAiConfig } = require('./ai');

// A wrong AI setting stops the server at once with a clear message (SDD, AI module),
// before the app opens the database
try {
  assertAiConfig();
} catch (err) {
  console.error(`Cannot start the server: ${err.message}`);
  process.exit(1);
}

const app = require('./app');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
