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
// Only this computer can reach the API by default. On another address, anyone on the same
// network could reach it, and log in to the demo accounts with their published password.
// HOST=0.0.0.0 opens it to the network on purpose, for example to try the app on a phone.
const HOST = process.env.HOST || '127.0.0.1';
const LOOPBACK = ['127.0.0.1', '::1', 'localhost'];

const server = app.listen(PORT, HOST, () => {
  const { address, port } = server.address();
  const shown = address.includes(':') ? `[${address}]` : address;
  console.log(`Server running on http://${shown}:${port}`);
  if (!LOOPBACK.includes(HOST)) {
    console.warn(`HOST is ${HOST}: other devices on the network can reach the API.`);
  }
});
