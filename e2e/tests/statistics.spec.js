import { expect, test } from '@playwright/test'

// Seed accounts (server/scripts/seed.js); all of them use password123.
// Weekly statistics (M7) are read for two families:
// - The Kaya family has demo tasks that the seed makes relative to the Monday of the week it
//   runs: this week 5 tasks (3 done), next week 3 tasks (none done), the week before none.
//   Selin is Deniz's parent and Burak is linked to him as a psychologist. These tests only
//   READ Deniz's statistics and rely on exactly those numbers, so no test may change Deniz's
//   tasks (assign one, mark one done).
// - The Şahin family (Fatma is the parent of Ali) is the free family for the one test that
//   changes data. Other tests also add tasks to Ali, so that test never expects fixed numbers:
//   it reads the numbers first and checks how they change.
const PASSWORD = 'password123'
const SELIN = 'selin@example.com'
const BURAK = 'burak@example.com'
const DENIZ = 'deniz@example.com'
const FATMA = 'fatma@example.com'
const ALI = 'ali@example.com'

async function logIn(page, email) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
}

// The card of one child on a home page (the article is labelled by the child's heading)
const childCard = (page, name) => page.getByRole('article', { name })

async function openStatistics(page, cardName) {
  await childCard(page, cardName).getByRole('link', { name: 'Statistics' }).click()
  await expect(page).toHaveURL(/\/(parent|specialist)\/children\/\d+\/statistics(\?week=\d{4}-\d{2}-\d{2})?$/)
  await expect(page.getByRole('heading', { name: 'Weekly statistics' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Statistics by development area' })).toBeVisible()
}

// The text of the total row and of the row of one area, for example "3 / 5, 60%"
const total = (page) => page.locator('.week > .stat-row .stat-value')
const area = (page, label) =>
  page.getByRole('list', { name: 'Statistics by development area' }).getByRole('listitem').filter({ hasText: label }).locator('.stat-value')

// "3 / 5, 60%" -> { done: 3, count: 5 }; "No tasks this week" -> { done: 0, count: 0 }
async function numbers(locator) {
  const text = (await locator.textContent()).trim()
  if (text === 'No tasks this week') return { done: 0, count: 0 }
  const match = /^(\d+) \/ (\d+), \d+%$/.exec(text)
  expect(match, `unexpected statistics text: "${text}"`).not.toBeNull()
  return { done: Number(match[1]), count: Number(match[2]) }
}

// The token and the id of the logged-in user, for the requests that the screen cannot send
async function session(page) {
  const token = await page.evaluate(() => localStorage.getItem('helix.token'))
  const response = await page.request.get('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
  const { user } = await response.json()
  return { headers: { Authorization: `Bearer ${token}` }, userId: user.id }
}

// Today in the local time zone as YYYY-MM-DD
function today() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

test("M7: Selin sees Deniz's weekly statistics with the numbers of the seed (FR-M7-01, FR-M7-02, FR-M7-03, FR-M7-04)", async ({ page }) => {
  await logIn(page, SELIN)
  await expect(page).toHaveURL(/\/parent$/)
  await openStatistics(page, 'Deniz Kaya')
  await expect(page.getByRole('heading', { name: 'Deniz Kaya' })).toBeVisible()

  await test.step('FR-M7-02: the total of this week', async () => {
    await expect(total(page)).toHaveText('3 / 5, 60%')
  })

  await test.step('FR-M7-03: all five areas, in the fixed order, each with its own numbers', async () => {
    const rows = page.getByRole('list', { name: 'Statistics by development area' }).getByRole('listitem')
    await expect(rows).toHaveCount(5)
    await expect(rows.nth(0)).toContainText('Motor')
    await expect(rows.nth(0)).toContainText('0 / 1, 0%')
    await expect(rows.nth(1)).toContainText('Language')
    await expect(rows.nth(1)).toContainText('1 / 1, 100%')
    await expect(rows.nth(2)).toContainText('Cognitive')
    await expect(rows.nth(2)).toContainText('1 / 1, 100%')
    await expect(rows.nth(3)).toContainText('Social-emotional')
    await expect(rows.nth(3)).toContainText('0 / 1, 0%')
    await expect(rows.nth(4)).toContainText('Self-care')
    await expect(rows.nth(4)).toContainText('1 / 1, 100%')
  })

  await test.step('FR-M7-05: the page opens on the current week, so "This week" is disabled', async () => {
    await expect(page).toHaveURL(/\/statistics$/)
    await expect(page.getByRole('button', { name: 'This week' })).toBeDisabled()
  })

  await test.step('the bars only repeat the text and are hidden from screen readers', async () => {
    const bars = page.locator('.stat-bar')
    await expect(bars).toHaveCount(6)
    for (const bar of await bars.all()) await expect(bar).toHaveAttribute('aria-hidden', 'true')
    await expect(bars.first().locator('span')).toHaveCSS('width', /\d/)
  })
})

test("M7: Burak, linked to Deniz, sees the same numbers (FR-M7-01)", async ({ page }) => {
  await logIn(page, BURAK)
  await expect(page).toHaveURL(/\/specialist$/)
  await openStatistics(page, 'Deniz Kaya (psychologist)')
  await expect(page).toHaveURL(/\/specialist\/children\/\d+\/statistics$/)
  await expect(total(page)).toHaveText('3 / 5, 60%')
  await expect(area(page, 'Language')).toHaveText('1 / 1, 100%')
})

test('M7: Previous week, Next week and This week change the week in the address and the numbers (FR-M7-04, FR-M7-05)', async ({ page }) => {
  await logIn(page, SELIN)
  await openStatistics(page, 'Deniz Kaya')
  await expect(total(page)).toHaveText('3 / 5, 60%')

  await test.step('Next week: three tasks and none done, two areas without tasks', async () => {
    await page.getByRole('button', { name: 'Next week ›' }).click()
    await expect(page).toHaveURL(/\/statistics\?week=\d{4}-\d{2}-\d{2}$/)
    await expect(total(page)).toHaveText('0 / 3, 0%')
    await expect(area(page, 'Motor')).toHaveText('0 / 1, 0%')
    await expect(area(page, 'Cognitive')).toHaveText('No tasks this week')
    await expect(area(page, 'Social-emotional')).toHaveText('No tasks this week')
    await expect(page.getByRole('button', { name: 'This week' })).toBeEnabled()
  })

  await test.step('the shown week is kept when the page is reloaded', async () => {
    await page.reload()
    await expect(total(page)).toHaveText('0 / 3, 0%')
  })

  await test.step('This week: back to the current week, without a week in the address', async () => {
    await page.getByRole('button', { name: 'This week' }).click()
    await expect(page).toHaveURL(/\/statistics$/)
    await expect(total(page)).toHaveText('3 / 5, 60%')
    await expect(page.getByRole('button', { name: 'This week' })).toBeDisabled()
  })

  await test.step('Previous week: no tasks at all, so no percentage and no bars', async () => {
    await page.getByRole('button', { name: '‹ Previous week' }).click()
    await expect(page).toHaveURL(/\/statistics\?week=\d{4}-\d{2}-\d{2}$/)
    await expect(total(page)).toHaveText('No tasks this week')
    await expect(page.locator('.stat-bar')).toHaveCount(0)
    for (const label of ['Motor', 'Language', 'Cognitive', 'Social-emotional', 'Self-care']) {
      await expect(area(page, label)).toHaveText('No tasks this week')
    }
  })
})

test('M7: a child cannot open the statistics page, and no statistics are requested (FR-M7-01)', async ({ page }) => {
  // Only requests to the API count: the page address and the source files also contain "statistics"
  const statisticsRequests = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/api/') && pathname.includes('/statistics')) statisticsRequests.push(pathname)
  })

  await logIn(page, DENIZ)
  await expect(page).toHaveURL(/\/child$/)
  const { userId, headers } = await session(page)

  // The server refuses a child too, even for the child's own numbers (not only the page redirect)
  const direct = await page.request.get(`/api/children/${userId}/statistics/weekly`, { headers })
  expect(direct.status()).toBe(403)

  await page.goto(`/parent/children/${userId}/statistics`)
  await expect(page).toHaveURL(/\/child$/)
  await page.goto(`/specialist/children/${userId}/statistics`)
  await expect(page).toHaveURL(/\/child$/)
  expect(statisticsRequests).toEqual([])
  await expect(page.getByRole('heading', { name: 'Weekly statistics' })).toHaveCount(0)
})

// The text the page shows for a week: "3 / 5, 60%" (the rate is rounded like on the server)
const text = ({ done, count }) => `${done} / ${count}, ${Math.round((done * 100) / count)}%`

test("M7: a task that Ali marks as done changes the numbers of Ali's week (FR-M7-02, FR-M7-03)", async ({ browser }) => {
  const title = `Stack five blocks (${Date.now()})`
  const parentContext = await browser.newContext()
  const childContext = await browser.newContext()
  const parent = await parentContext.newPage()
  const child = await childContext.newPage()

  try {
    await logIn(parent, FATMA)
    await expect(parent).toHaveURL(/\/parent$/)
    await openStatistics(parent, 'Ali Şahin')
    const aliId = /\/children\/(\d+)\/statistics/.exec(parent.url())[1]
    // Other tests also add tasks to Ali, so the numbers are read first and only the change is checked
    const before = { total: await numbers(total(parent)), area: await numbers(area(parent, 'Self-care')) }

    await test.step('Fatma assigns a task due today: the count grows by one and done stays the same', async () => {
      const { headers } = await session(parent)
      const response = await parent.request.post(`/api/children/${aliId}/tasks`, {
        headers,
        data: { title, description: '', developmentArea: 'self-care', dueDate: today() },
      })
      expect(response.status()).toBe(201)

      await parent.reload()
      const expected = { done: before.total.done, count: before.total.count + 1 }
      await expect(total(parent)).toHaveText(text(expected))
      const expectedArea = { done: before.area.done, count: before.area.count + 1 }
      await expect(area(parent, 'Self-care')).toHaveText(text(expectedArea))
    })

    await test.step('Ali marks the task as done on his page', async () => {
      await logIn(child, ALI)
      await expect(child).toHaveURL(/\/child$/)
      await child.getByRole('link', { name: 'My tasks' }).click()
      const item = child.getByRole('list', { name: 'Tasks' }).getByRole('listitem').filter({ hasText: title })
      await item.getByRole('button', { name: 'Mark as done' }).click()
      await expect(item).toContainText('Done')
    })

    await test.step('Fatma reloads: done and count both grew by one, in total and in Self-care', async () => {
      await parent.reload()
      await expect(total(parent)).toHaveText(text({ done: before.total.done + 1, count: before.total.count + 1 }))
      await expect(area(parent, 'Self-care')).toHaveText(text({ done: before.area.done + 1, count: before.area.count + 1 }))
    })
  } finally {
    await parentContext.close()
    await childContext.close()
  }
})
