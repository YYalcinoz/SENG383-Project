// The names of uploaded files on disk (M6). A file is always stored under a name made by
// crypto.randomUUID(), never under the name the user gave it (see routes/documents.js).

const STORED_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

module.exports = { STORED_NAME };
