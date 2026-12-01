import fs from 'node:fs'
import { expect, test } from '@playwright/test'

// Seed accounts (server/scripts/seed.js); all of them use password123.
// The documents test uses the Kaya family: Selin is Deniz's parent, and Burak is linked to
// Deniz as a psychologist. Documents cannot be deleted, so the file this test uploads stays
// in the shared database until the next run seeds it again. The file name is unique, so the
// test only ever finds its own file, and no other test relies on Deniz's documents.
const PASSWORD = 'password123'
const PARENT = 'selin@example.com'
const SPECIALIST = 'burak@example.com'

// A real 1×1 PNG: the server checks the content of a file, not only its name
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

async function logIn(page, email) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
}

// The card of one child on a home page (the article is labelled by the child's heading)
const childCard = (page, name) => page.getByRole('article', { name })

// The list item of one document, found by its name
const documentItem = (page, name) =>
  page.getByRole('list', { name: 'Documents' }).getByRole('listitem').filter({ hasText: name })

test('Documents: a parent uploads a file, opens and downloads it, and the linked specialist sees it (FR-M6-01, FR-M6-02, FR-M6-03, FR-M6-04)', async ({
  browser,
}) => {
  const name = `drawing-${Date.now()}.png`
  // Separate browser sessions, as two people on two devices
  const parentContext = await browser.newContext()
  const specialistContext = await browser.newContext()
  const parent = await parentContext.newPage()
  const specialist = await specialistContext.newPage()

  try {
    await test.step("Selin opens Deniz's documents from her home page", async () => {
      await logIn(parent, PARENT)
      await expect(parent).toHaveURL(/\/parent$/)
      await childCard(parent, 'Deniz Kaya').getByRole('link', { name: 'Documents' }).click()
      await expect(parent).toHaveURL(/\/parent\/children\/\d+\/documents$/)
      await expect(parent.getByRole('heading', { name: 'Deniz Kaya' })).toBeVisible()
    })

    await test.step('FR-M6-02: a file that only has a PDF name is rejected', async () => {
      await parent.getByLabel('File').setInputFiles({
        name: `fake-${Date.now()}.pdf`,
        mimeType: 'application/pdf',
        buffer: Buffer.from('<html><script>alert(1)</script></html>'),
      })
      await parent.getByRole('button', { name: 'Upload', exact: true }).click()
      await expect(parent.getByRole('alert')).toHaveText('Only PDF, PNG and JPEG files can be uploaded')
      await expect(documentItem(parent, 'fake-')).toHaveCount(0)
    })

    await test.step('FR-M6-01, FR-M6-03: Selin uploads a PNG and it is listed', async () => {
      await parent.getByLabel('File').setInputFiles({ name, mimeType: 'image/png', buffer: PNG })
      await parent.getByRole('button', { name: 'Upload', exact: true }).click()
      // The list may show its own loading status, so the notice is found by its text
      await expect(parent.getByRole('status').filter({ hasText: 'Document uploaded' })).toHaveText(
        `Document uploaded: ${name}`,
      )
      await expect(documentItem(parent, name)).toContainText('PNG image')
      await expect(documentItem(parent, name)).toContainText('uploaded by Selin Kaya')
    })

    await test.step('The document is still listed after a reload (it was saved, not only shown)', async () => {
      await parent.reload()
      await expect(documentItem(parent, name)).toHaveCount(1)
    })

    await test.step('FR-M6-04: Selin downloads it under its name, with the same content', async () => {
      const downloadPromise = parent.waitForEvent('download')
      await parent.getByRole('button', { name: `Download ${name}` }).click()
      const download = await downloadPromise
      expect(download.suggestedFilename()).toBe(name)
      expect(fs.readFileSync(await download.path()).equals(PNG)).toBe(true)
    })

    await test.step('FR-M6-04: Selin opens it in a new tab that cannot reach the page', async () => {
      const tabPromise = parentContext.waitForEvent('page')
      await parent.getByRole('button', { name: `Open ${name} in a new tab` }).click()
      const tab = await tabPromise
      await expect(tab).toHaveURL(/^blob:/)
      expect(await tab.evaluate(() => document.contentType)).toBe('image/png')
      expect(await tab.evaluate(() => window.opener)).toBeNull()
      await tab.close()
    })

    await test.step('FR-M6-03: Burak, linked to Deniz, sees the document', async () => {
      await logIn(specialist, SPECIALIST)
      await expect(specialist).toHaveURL(/\/specialist$/)
      await childCard(specialist, 'Deniz Kaya (psychologist)').getByRole('link', { name: 'Documents' }).click()
      await expect(specialist).toHaveURL(/\/specialist\/children\/\d+\/documents$/)
      await expect(documentItem(specialist, name)).toContainText('uploaded by Selin Kaya')
    })
  } finally {
    await parentContext.close()
    await specialistContext.close()
  }
})
