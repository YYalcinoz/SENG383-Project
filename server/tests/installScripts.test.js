// npm 12 runs the install scripts of dependencies only when allowScripts in package.json
// allows them, and skips the others without an error. If sqlite3's script is skipped,
// its native binding is never built: `npm install` still succeeds, but the server cannot
// start. CI uses an older npm that ignores allowScripts, so these tests check the policy
// itself against the lockfile, whatever npm version runs them.

const pkg = require('../package.json');
const lock = require('../package-lock.json');

// The packages in the lockfile that have an install script, as { name, version }
const withInstallScript = Object.entries(lock.packages)
  .filter(([, entry]) => entry.hasInstallScript)
  .map(([key, entry]) => ({ name: key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length), version: entry.version }));

// allowScripts keys are "name" or "name@version"; a scoped name starts with @
const nameOf = (key) => {
  const at = key.indexOf('@', 1);
  return at === -1 ? key : key.slice(0, at);
};

const policy = pkg.allowScripts ?? {};

test('every dependency with an install script has a decision in allowScripts', () => {
  // A new dependency with an install script must be reviewed and then approved or
  // denied with `npm install-scripts approve|deny <name>` (npm 12)
  const missing = withInstallScript
    .map((p) => p.name)
    .filter((name) => !Object.keys(policy).some((key) => nameOf(key) === name));

  expect(missing).toEqual([]);
});

test('there are no entries for packages that no longer have an install script', () => {
  const names = withInstallScript.map((p) => p.name);
  const stale = Object.keys(policy).filter((key) => !names.includes(nameOf(key)));

  expect(stale).toEqual([]);
});

test('sqlite3 may run its install script, pinned to the version in the lockfile', () => {
  // When sqlite3 is updated, its approval must be updated too
  // (`npm install-scripts approve sqlite3`), or npm 12 would skip the build again
  const sqlite3 = withInstallScript.find((p) => p.name === 'sqlite3');

  expect(sqlite3).toBeDefined();
  expect(policy[`sqlite3@${sqlite3.version}`]).toBe(true);
  expect(policy.sqlite3).toBeUndefined();
});

test('every approval is pinned to the reviewed version, and the other scripts are denied', () => {
  // An approval names the exact version that was reviewed; a denial names the package
  const expected = Object.fromEntries(
    Object.entries(policy).map(([key, allowed]) => {
      const { name, version } = withInstallScript.find((p) => p.name === nameOf(key)) ?? { name: nameOf(key) };
      return [allowed ? `${name}@${version}` : name, allowed];
    })
  );

  expect(policy).toEqual(expected);
  expect(Object.values(policy).filter(Boolean)).toHaveLength(1);
});

test("sqlite3's native binding is installed and works", (done) => {
  // Fails with "Could not locate the bindings file" when the install script was skipped
  const sqlite3 = require('sqlite3');
  const db = new sqlite3.Database(':memory:');

  db.get('SELECT sqlite_version() AS version', (err, row) => {
    expect(err).toBeNull();
    expect(row.version).toMatch(/^3\.\d+\.\d+$/);
    db.close(done);
  });
});
