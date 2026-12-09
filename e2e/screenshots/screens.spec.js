import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

// Every screen of the SDD, with the demo accounts of the seed (password123): Selin is Deniz's
// parent and Burak is linked to Deniz as a psychologist. Desktop width and the light theme,
// so all images look alike. The files replace the ones in docs/img with the same names.
// SCREENSHOT_DIR saves them elsewhere and SCREENSHOT_SCHEME=dark takes them in the dark theme,
// for example for the final report: SCREENSHOT_DIR=/tmp/dark SCREENSHOT_SCHEME=dark npm run screenshots
const OUT = process.env.SCREENSHOT_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../docs/img')
const SCHEME = process.env.SCREENSHOT_SCHEME === 'dark' ? 'dark' : 'light'
const VIEW = { viewport: { width: 1280, height: 800 }, colorScheme: SCHEME, deviceScaleFactor: 1 }

// A real 1×1 PNG and a minimal PDF, so the documents screen is not empty
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')

async function open(browser, email) {
  const page = await (await browser.newContext(VIEW)).newPage()
  await page.goto('/login')
  if (email) {
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill('password123')
    await page.getByRole('button', { name: 'Log in', exact: true }).click()
    await expect(page).not.toHaveURL(/\/login$/)
  }
  return page
}

// Waits until no request is running and nothing says "Loading…", then saves the screen.
// The mouse is moved to a corner first, so no button is shown as hovered.
async function save(page, name) {
  await page.mouse.move(0, 0)
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('Loading…')).toHaveCount(0)
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true })
}

// Opens one module of Deniz from a home page
async function module(page, card, link) {
  await page.getByRole('article', { name: card }).getByRole('link', { name: link }).click()
}

test('screenshots of every screen', async ({ browser }) => {
  test.setTimeout(120_000)

  await save(await open(browser), 'login')

  const burak = await open(browser, 'burak@example.com')
  await save(burak, 'specialist-home')
  await module(burak, 'Deniz Kaya (psychologist)', 'Documents')
  await burak.getByLabel('File').setInputFiles({ name: 'speech-evaluation.pdf', mimeType: 'application/pdf', buffer: PDF })
  await burak.getByRole('button', { name: 'Upload', exact: true }).click()
  await expect(burak.getByRole('status').filter({ hasText: 'Document uploaded' })).toBeVisible()
  await burak.goto('/specialist')
  await module(burak, 'Deniz Kaya (psychologist)', 'Entries')
  await save(burak, 'entries')

  const selin = await open(browser, 'selin@example.com')
  await save(selin, 'parent-home')
  for (const [link, name] of [
    ['Specialists', 'linked-specialists'],
    ['Schedule', 'schedule'],
    ['Tasks', 'tasks'],
    ['Statistics', 'weekly-statistics'],
    ['AI summary', 'summary'],
  ]) {
    await selin.goto('/parent')
    await module(selin, 'Deniz Kaya', link)
    await save(selin, name)
  }
  await selin.goto('/parent')
  await module(selin, 'Deniz Kaya', 'Documents')
  await selin.getByLabel('File').setInputFiles({ name: 'drawing.png', mimeType: 'image/png', buffer: PNG })
  await selin.getByRole('button', { name: 'Upload', exact: true }).click()
  await expect(selin.getByRole('status').filter({ hasText: 'Document uploaded' })).toBeVisible()
  await selin.reload()
  await save(selin, 'documents')

  const deniz = await open(browser, 'deniz@example.com')
  await save(deniz, 'child-home')
  await deniz.getByRole('link', { name: 'My tasks' }).click()
  await save(deniz, 'my-tasks')
  await deniz.goto('/child')
  await deniz.getByRole('link', { name: 'My schedule' }).click()
  await save(deniz, 'my-schedule')
})
