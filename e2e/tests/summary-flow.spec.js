import { expect, test } from '@playwright/test'

// Seed accounts (server/scripts/seed.js); all of them use password123.
// Flow 3 uses the Kaya family: Selin is Deniz's parent, and Burak is linked to Deniz as a
// psychologist. The seed gives Deniz demo records in the current week, so the summary is
// never empty. Entries cannot be deleted, so the entry this test adds stays in the shared
// database until the next run seeds it again. The title is unique, so the test only ever
// finds its own entry, and no other test relies on the number of Deniz's entries.
// The backend runs with AI_MODE=mock (playwright.config.js), so no AI provider is called.
const PASSWORD = 'password123'
const SPECIALIST = 'burak@example.com'
const PARENT = 'selin@example.com'

async function logIn(page, email) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
}

// The card of one child on a home page (the article is labelled by the child's heading)
const childCard = (page, name) => page.getByRole('article', { name })

// The summary itself, its text (the mock text always starts with "(Mock summary)"), and the
// list of the records it is based on
const summaryBox = (page) => page.getByRole('article', { name: 'Summary of the week' })
const summaryText = (page) => summaryBox(page).getByText('(Mock summary)')
const sourceList = (page) => page.getByRole('list', { name: 'Based on these records' })

// Today in the local time zone as YYYY-MM-DD, the value a date input expects. The backend
// runs on the same machine, so its current week is the week of this date.
function today() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

test('Flow 3: a specialist adds an entry, and the parent sees it in the AI-generated weekly summary with a link to it (FR-M5-01, FR-M8-01, FR-M8-03, FR-M8-05)', async ({
  browser,
}) => {
  const title = `Counted to twenty (${Date.now()})`
  // Separate browser sessions, as two people on two devices
  const specialistContext = await browser.newContext()
  const parentContext = await browser.newContext()
  const specialist = await specialistContext.newPage()
  const parent = await parentContext.newPage()

  try {
    await test.step('FR-M5-01: Burak adds an entry about Deniz for today', async () => {
      await logIn(specialist, SPECIALIST)
      await expect(specialist).toHaveURL(/\/specialist$/)
      await childCard(specialist, 'Deniz Kaya (psychologist)').getByRole('link', { name: 'Entries' }).click()
      await expect(specialist).toHaveURL(/\/specialist\/children\/\d+\/entries$/)

      const form = specialist.getByRole('form', { name: 'Add an entry' })
      await form.getByLabel('Date').fill(today())
      await form.getByLabel('Entry type').selectOption({ label: 'Observation' })
      await form.getByLabel('Development area').selectOption({ label: 'Cognitive' })
      await form.getByLabel('Title').fill(title)
      await form.getByLabel('Text').fill('Deniz counted the blocks to twenty without help.')
      await form.getByRole('button', { name: 'Add entry' }).click()

      await expect(specialist.getByRole('status')).toHaveText(`Entry added: ${title}`)
      await expect(
        specialist.getByRole('list', { name: 'Entries' }).getByRole('listitem').filter({ hasText: title }),
      ).toHaveCount(1)
    })

    let parentText = ''
    await test.step("FR-M8-01: Selin opens Deniz's weekly summary from her home page", async () => {
      await logIn(parent, PARENT)
      await expect(parent).toHaveURL(/\/parent$/)
      await childCard(parent, 'Deniz Kaya').getByRole('link', { name: 'AI summary' }).click()
      // The current week is shown when the page opens, so the address has no week yet
      await expect(parent).toHaveURL(/\/parent\/children\/\d+\/summary$/)
      await expect(summaryText(parent)).toBeVisible()
      parentText = await summaryText(parent).textContent()
    })

    await test.step('FR-M8-05: the summary is labelled "AI-generated" and lists the new entry as a source', async () => {
      await expect(summaryBox(parent).getByText('AI-generated', { exact: true })).toBeVisible()
      const source = sourceList(parent).getByRole('listitem').filter({ hasText: title })
      await expect(source).toHaveCount(1)
      await expect(source).toContainText('Specialist entry')
    })

    await test.step('FR-M8-05: the link of the source opens the entries page, where the entry is', async () => {
      await sourceList(parent).getByRole('link', { name: title }).click()
      await expect(parent).toHaveURL(/\/parent\/children\/\d+\/entries$/)
      const entry = parent.getByRole('list', { name: 'Entries' }).getByRole('listitem').filter({ hasText: title })
      await expect(entry).toContainText('by Burak Öztürk')
    })

    await test.step("FR-M8-03: Burak's summary of the same week is written for a specialist", async () => {
      await specialist.getByRole('link', { name: 'Back to home' }).click()
      await childCard(specialist, 'Deniz Kaya (psychologist)').getByRole('link', { name: 'AI summary' }).click()
      await expect(specialist).toHaveURL(/\/specialist\/children\/\d+\/summary$/)
      const text = summaryText(specialist)
      // Grouped by development area, which the parent's summary is not
      await expect(text).toContainText('By development area:')
      expect(parentText).not.toContain('By development area:')
      await expect(sourceList(specialist).getByRole('link', { name: title })).toBeVisible()
    })
  } finally {
    await specialistContext.close()
    await parentContext.close()
  }
})
