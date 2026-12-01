const fs = require('fs');
const path = require('path');
const { STORED_NAME } = require('../src/utils/uploads');

// Before the seed, removes the uploaded files of the old database: the seed starts from
// an empty database, so no row would point to them any more. Only files with the name
// of an uploaded document (a UUID) are removed. Anything else in the folder, such as a
// file someone put there or a folder, is kept, in case UPLOAD_DIR points to a folder
// that is used for other files too. Symbolic links are never followed or removed.
// Returns how many files were removed and how many entries were kept.
function clearUploads(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    // No folder yet: nothing has been uploaded
    if (err.code === 'ENOENT') return { removed: 0, kept: 0 };
    throw err;
  }

  let removed = 0;
  let kept = 0;
  for (const entry of entries) {
    if (entry.isFile() && STORED_NAME.test(entry.name)) {
      fs.rmSync(path.join(dir, entry.name));
      removed++;
    } else {
      kept++;
    }
  }
  return { removed, kept };
}

module.exports = { clearUploads };
