const fs = require('fs');

// Windows does not allow deleting a file that is in use and gives one of these
// errors. EPERM can also come from a read-only file.
const FILE_IN_USE_CODES = ['EBUSY', 'EPERM'];

// Deletes the database file before the seed. Returns false if the file is in use;
// other errors are thrown so that unexpected errors are not hidden.
// removeFile is a parameter so the tests can imitate the Windows error.
function resetDatabase(dbPath, removeFile = fs.rmSync) {
  if (dbPath === ':memory:') {
    return true;
  }

  try {
    removeFile(dbPath, { force: true });
    return true;
  } catch (err) {
    if (FILE_IN_USE_CODES.includes(err.code)) {
      return false;
    }
    throw err;
  }
}

module.exports = { resetDatabase };
