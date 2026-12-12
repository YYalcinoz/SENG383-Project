import { expect, test } from '@playwright/test'

// M8 – Role-based AI summary, end to end (HLX-122): the feedback, the empty week and who may
// see a summary. Flow 3 (summary-flow.spec.js) already covers opening a summary, the
// "AI-generated" label, a source link and the two prompts.
//
// Seed accounts (server/scripts/seed.js); all of them use password123. The feedback test uses
// the Kaya family and the NEXT week of Deniz: the seed always gives Deniz demo events in this
// week and the next one, so that summary is never empty, and Flow 3 only uses this week. A
// rating cannot be deleted, so Selin's rating of that week stays in the shared database until
// the next run seeds it again; no other test relies on it. The empty week is a week of Zeynep
// in January 2025, where no test adds records. The backend runs with AI_MODE=mock.
const PASSWORD = 'password123'
const PARENT = 'selin@example.com'
const SPECIALIST = 'burak@example.com'
const UNLINKED_SPECIALIST = 'elif@example.com'
const OTHER_PARENT = 'ayse@example.com'
const OTHER_CHILD = 'zeynep@example.com'
const EMPTY_WEEK = '2025-01-06'

async function logIn(page, email) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
}

// The card of one child on a home page (the article is labelled by the child's heading)
const childCard = (page, name) => page.getByRole('article', { name })

// The summary, its text (the mock text always starts with "(Mock summary)") and the time it
// was written, the list of its sources, and the two feedback buttons
const summaryBox = (page) => page.getByRole('article', { name: 'Summary of the week' })
const summaryText = (page) => summaryBox(page).getByText('(Mock summary)')
const writtenOn = (page) => summaryBox(page).getByText(/^Written on /)
const sourceList = (page) => page.getByRole('list', { name: 'Based on these records' })
const helpful = (page) => page.getByRole('button', { name: 'Helpful' })
const incorrect = (page) => page.getByRole('button', { name: 'Incorrect info' })

// Logs in through the API and returns the headers with the user's token
async function authHeaders(request, email) {
  const res = await request.post('/api/auth/login', { data: { email, password: PASSWORD } })
  expect(res.status()).toBe(200)
  const { token } = await res.json()
  return { Authorization: `Bearer ${token}` }
}

// The id of a child, from the parent's list of children
async function childId(request, parentEmail, name) {
  const res = await request.get('/api/children', { headers: await authHeaders(request, parentEmail) })
  const { children } = await res.json()
  return children.find((child) => child.name === name).id
}

// Opens the next week of Deniz's summary, from the user's home page
async function openNextWeek(page, email, cardName) {
  await logIn(page, email)
  await childCard(page, cardName).getByRole('link', { name: 'AI summary' }).click()
  await expect(summaryText(page)).toBeVisible()
  const weekHeading = page.getByRole('region', { name: 'Week' }).getByRole('heading', { level: 3 })
  const thisWeek = await weekHeading.textContent()
  await page.getByRole('button', { name: 'Next week ›' }).click()
  await expect(page).toHaveURL(/\/summary\?week=\d{4}-\d{2}-\d{2}$/)
  // The address changes a moment before the page shows the new week, and until then this
  // week's summary is still on the screen; so wait for the heading of the next week first
  await expect(weekHeading).not.toHaveText(thisWeek)
  await expect(summaryText(page)).toBeVisible()
}

test('a parent rates the summary of a week, the rating stays, and it is only hers (FR-M8-06)', async ({
  browser,
}) => {
  const parentContext = await browser.newContext()
  const specialistContext = await browser.newContext()
  const parent = await parentContext.newPage()
  const specialist = await specialistContext.newPage()

  try {
    let text = ''
    let written = ''

    await test.step("Selin opens the summary of Deniz's next week, which has no rating yet", async () => {
      await openNextWeek(parent, PARENT, 'Deniz Kaya')
      text = await summaryText(parent).textContent()
      written = await writtenOn(parent).textContent()
      await expect(helpful(parent)).toHaveAttribute('aria-pressed', 'false')
      await expect(incorrect(parent)).toHaveAttribute('aria-pressed', 'false')
    })

    await test.step('she rates it "Helpful"', async () => {
      await helpful(parent).click()
      await expect(parent.getByRole('status').filter({ hasText: 'Thanks for your feedback' })).toBeVisible()
      await expect(helpful(parent)).toHaveAttribute('aria-pressed', 'true')
      await expect(incorrect(parent)).toHaveAttribute('aria-pressed', 'false')
    })

    await test.step('after a reload the rating is still there, and the stored summary is used again (HLX-119)', async () => {
      // The mock text is always the same and "Written on" is shown to the minute, so only the
      // API's "cached" tells that the AI was not called again
      const answer = parent.waitForResponse((res) => res.url().includes('/summary/weekly'))
      await parent.reload()
      expect((await (await answer).json()).summary.cached).toBe(true)

      await expect(summaryText(parent)).toBeVisible()
      await expect(helpful(parent)).toHaveAttribute('aria-pressed', 'true')
      // And the page shows the stored summary: the same text and the same time
      expect(await summaryText(parent).textContent()).toBe(text)
      await expect(writtenOn(parent)).toHaveText(written)
    })

    await test.step('she changes the rating to "Incorrect info"', async () => {
      await incorrect(parent).click()
      await expect(incorrect(parent)).toHaveAttribute('aria-pressed', 'true')
      await expect(helpful(parent)).toHaveAttribute('aria-pressed', 'false')

      await parent.reload()
      await expect(incorrect(parent)).toHaveAttribute('aria-pressed', 'true')
      await expect(helpful(parent)).toHaveAttribute('aria-pressed', 'false')
    })

    await test.step("Burak opens the same week and sees no rating: Selin's rating is only hers", async () => {
      await openNextWeek(specialist, SPECIALIST, 'Deniz Kaya (psychologist)')
      await expect(helpful(specialist)).toHaveAttribute('aria-pressed', 'false')
      await expect(incorrect(specialist)).toHaveAttribute('aria-pressed', 'false')
    })
  } finally {
    // Closed even when a step fails, so no browser session is left open
    await parentContext.close()
    await specialistContext.close()
  }
})

test('a week without records shows a message instead of a summary, and cannot be rated (FR-M8-09)', async ({
  page,
  request,
}) => {
  const zeynep = await childId(request, OTHER_PARENT, 'Zeynep Yılmaz')

  await test.step('the page shows the message, and no summary, sources or feedback buttons', async () => {
    await logIn(page, OTHER_PARENT)
    await expect(page).toHaveURL(/\/parent$/)
    await page.goto(`/parent/children/${zeynep}/summary?week=${EMPTY_WEEK}`)

    await expect(page.getByRole('heading', { name: '6 Jan 2025 – 12 Jan 2025' })).toBeVisible()
    await expect(page.getByText('There are no records for this week')).toBeVisible()
    await expect(summaryBox(page)).toHaveCount(0)
    await expect(sourceList(page)).toHaveCount(0)
    await expect(helpful(page)).toHaveCount(0)
    await expect(incorrect(page)).toHaveCount(0)
  })

  await test.step('the backend refuses a rating for that week', async () => {
    const res = await request.post(`/api/children/${zeynep}/summary/feedback`, {
      headers: await authHeaders(request, OTHER_PARENT),
      data: { weekStart: EMPTY_WEEK, rating: 'helpful' },
    })
    expect(res.status()).toBe(400)
    expect(await res.json()).toEqual({ error: 'There is no summary for this week' })
  })
})

test('the child and a specialist who is not linked cannot see a summary (FR-M8-08)', async ({ page, request }) => {
  const zeynep = await childId(request, OTHER_PARENT, 'Zeynep Yılmaz')
  const deniz = await childId(request, PARENT, 'Deniz Kaya')

  await test.step('the child has no summary page: no link, and the parent page sends her home', async () => {
    await logIn(page, OTHER_CHILD)
    await expect(page).toHaveURL(/\/child$/)
    await expect(page.getByRole('link', { name: 'My schedule' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'AI summary' })).toHaveCount(0)

    await page.goto(`/parent/children/${zeynep}/summary`)
    await expect(page).toHaveURL(/\/child$/)
  })

  // The page would not even ask the backend, so the backend is checked on its own
  await test.step('the backend refuses the summary to the child', async () => {
    const res = await request.get(`/api/children/${zeynep}/summary/weekly`, {
      headers: await authHeaders(request, OTHER_CHILD),
    })
    expect(res.status()).toBe(403)
  })

  await test.step('the backend refuses the summary to a specialist who is not linked to the child', async () => {
    const res = await request.get(`/api/children/${deniz}/summary/weekly`, {
      headers: await authHeaders(request, UNLINKED_SPECIALIST),
    })
    expect(res.status()).toBe(403)
  })
})
