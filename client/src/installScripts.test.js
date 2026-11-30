// @vitest-environment node
import { expect, test } from 'vitest'
import lock from '../package-lock.json'
import pkg from '../package.json'

// npm 12 runs the install scripts of dependencies only when allowScripts in package.json
// allows them. The client needs none: fsevents (macOS only, through rollup) ships a
// prebuilt binary, and its script would only build it again with node-gyp. Like the
// server's test, this checks the policy against the lockfile, whatever npm version runs it.

const withInstallScript = Object.entries(lock.packages)
  .filter(([, entry]) => entry.hasInstallScript)
  .map(([key]) => key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length))

test('every dependency with an install script is denied in allowScripts, and nothing else is listed', () => {
  const policy = pkg.allowScripts ?? {}

  expect(Object.keys(policy).sort()).toEqual([...withInstallScript].sort())
  expect(Object.values(policy).every((allowed) => allowed === false)).toBe(true)
})
