// Runs before every test file (jest "setupFiles" in package.json). Every test uses a
// database in memory unless the file chooses another path itself, so `npm test` never opens
// or creates the developer's server/database.db, whatever DB_PATH says in the shell.
// The seed and reset tests run the scripts in a child process with their own DB_PATH.
process.env.DB_PATH = ':memory:';
