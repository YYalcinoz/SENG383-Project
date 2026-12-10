import { expect, test } from '@playwright/test'

// M3 – Weekly schedule, end to end (HLX-120).
// Seed accounts (server/scripts/seed.js); all of them use password123. The tests use the Yılmaz
// family: Mehmet is linked to Zeynep as her teacher, Ayşe is her parent, and Elif is linked to
// no child. There is no API to delete a calendar event, so the events these tests add stay in
// the shared database (it is seeded again on every run). That is safe: no other test relies on
// Zeynep's events, and every title is unique, so a test only ever finds its own events.
const PASSWORD = 'password123'
const PARENT = 'ayse@example.com'
const CHILD = 'zeynep@example.com'
const SPECIALIST = 'mehmet@example.com'
const UNLINKED_SPECIALIST = 'elif@example.com'

async function logIn(page, email) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
}

// The card of one child on a home page (the article is labelled by the child's heading)
const childCard = (page, name) => page.getByRole('article', { name })

// Calls the API with the token the app stored at login, like the app itself would (as in
// specialist-link.spec.js), and returns the status code
async function apiStatus(page, path, { method = 'GET', body } = {}) {
  return page.evaluate(
    async ({ url, method, body }) => {
      const token = localStorage.getItem('helix.token')
      const headers = { Authorization: `Bearer ${token}` }
      const options = { method, headers }
      if (body) {
        headers['Content-Type'] = 'application/json'
        options.body = JSON.stringify(body)
      }
      const res = await fetch(url, options)
      return res.status
    },
    { url: path, method, body },
  )
}

// --- Dates, worked out like the pages do (client/src/utils/week.js) ---

const pad = (n) => String(n).padStart(2, '0')
const toIso = (date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
const fromIso = (dateString) => new Date(`${dateString}T00:00:00Z`)

// Today in the local time zone as YYYY-MM-DD, the value a date input expects
function today() {
  const now = new Date()
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function addDays(dateString, days) {
  const date = fromIso(dateString)
  date.setUTCDate(date.getUTCDate() + days)
  return toIso(date)
}

// The Monday of the week that contains the date
const mondayOf = (dateString) => addDays(dateString, -((fromIso(dateString).getUTCDay() + 6) % 7))

// '2026-12-10' → 'Thu 10 Dec', the heading of a day
const dayName = (dateString) =>
  fromIso(dateString).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

// '2026-12-10' → '10 Dec 2026'
const formatDate = (dateString) =>
  fromIso(dateString).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

// The heading of a week on the schedule page: '7 Dec 2026 – 13 Dec 2026'
const weekHeading = (monday) => `${formatDate(monday)} – ${formatDate(addDays(monday, 6))}`

// One day of a week (the list item is labelled by the day's heading), and one event in it
const dayItem = (page, dateString) => page.getByRole('listitem', { name: dayName(dateString), exact: true })
const eventItem = (page, dateString, title) => dayItem(page, dateString).getByRole('listitem').filter({ hasText: title })

// Fills the "Add an event" form and sends it
async function addEvent(page, { title, date, start, end = '', type }) {
  await page.getByLabel('Title').fill(title)
  await page.getByLabel('Date').fill(date)
  await page.getByLabel('Start time').fill(start)
  if (end) await page.getByLabel('End time (optional)').fill(end)
  await page.getByLabel('Event type').selectOption(type)
  await page.getByRole('button', { name: 'Add event' }).click()
}

test('a linked specialist adds an event, and the parent and the child see it in their week (FR-M3-01, FR-M3-02, FR-M3-03, FR-M3-04)', async ({
  browser,
}) => {
  const title = `Swimming class (${Date.now()})`
  const date = today()
  // Separate browser sessions, as three people on three devices
  const specialistContext = await browser.newContext()
  const parentContext = await browser.newContext()
  const childContext = await browser.newContext()
  const specialist = await specialistContext.newPage()
  const parent = await parentContext.newPage()
  const child = await childContext.newPage()

  try {
    await test.step("Mehmet opens the schedule of Zeynep, the child linked to him", async () => {
      await logIn(specialist, SPECIALIST)
      await expect(specialist).toHaveURL(/\/specialist$/)
      await childCard(specialist, 'Zeynep Yılmaz (teacher)').getByRole('link', { name: 'Schedule' }).click()
      await expect(specialist).toHaveURL(/\/specialist\/children\/\d+\/schedule$/)
      await expect(specialist.getByRole('heading', { name: 'Zeynep Yılmaz' })).toBeVisible()
      await expect(specialist.getByRole('heading', { name: weekHeading(mondayOf(date)) })).toBeVisible()
    })

    await test.step('FR-M3-02: an event without a title is not sent', async () => {
      await specialist.getByRole('button', { name: 'Add event' }).click()
      await expect(specialist.getByRole('alert')).toHaveText('Title is required')
    })

    await test.step('FR-M3-01: Mehmet adds an event for today with a time and a type', async () => {
      await addEvent(specialist, { title, date, start: '16:00', end: '17:00', type: 'sports' })

      await expect(specialist.getByRole('status')).toHaveText(`${title} was added on ${formatDate(date)} at 16:00.`)
      const item = eventItem(specialist, date, title)
      await expect(item).toContainText('16:00–17:00')
      await expect(item).toContainText('sports')
    })

    await test.step('FR-M3-03: Ayşe, Zeynep\'s parent, sees the event on the same day in her weekly view', async () => {
      await logIn(parent, PARENT)
      await expect(parent).toHaveURL(/\/parent$/)
      await childCard(parent, 'Zeynep Yılmaz').getByRole('link', { name: 'Schedule' }).click()
      await expect(parent).toHaveURL(/\/parent\/children\/\d+\/schedule$/)

      const item = eventItem(parent, date, title)
      await expect(item).toContainText('16:00–17:00')
      await expect(item).toContainText('sports')
    })

    await test.step('FR-M3-04: Zeynep sees the event in her own schedule for this week', async () => {
      await logIn(child, CHILD)
      await expect(child).toHaveURL(/\/child$/)
      await child.getByRole('link', { name: 'My schedule' }).click()
      await expect(child).toHaveURL(/\/child\/schedule$/)

      const thisWeek = child.getByRole('region', { name: 'This week' })
      await expect(eventItem(thisWeek, date, title)).toContainText('16:00–17:00')
    })
  } finally {
    // Closed even when a step fails, so no browser session is left open
    await specialistContext.close()
    await parentContext.close()
    await childContext.close()
  }
})

test('the shown week is kept in the address, and an event in another week opens that week', async ({ page }) => {
  const thisMonday = mondayOf(today())
  const nextMonday = addDays(thisMonday, 7)

  await logIn(page, PARENT)
  await childCard(page, 'Zeynep Yılmaz').getByRole('link', { name: 'Schedule' }).click()
  await expect(page.getByRole('heading', { name: weekHeading(thisMonday) })).toBeVisible()
  await expect(page.getByRole('button', { name: 'This week' })).toBeDisabled()

  await test.step('Next week shows the next week and puts it in the address', async () => {
    await page.getByRole('button', { name: 'Next week ›' }).click()
    await expect(page).toHaveURL(new RegExp(`/schedule\\?week=${nextMonday}$`))
    await expect(page.getByRole('heading', { name: weekHeading(nextMonday) })).toBeVisible()
    await expect(page.getByRole('button', { name: 'This week' })).toBeEnabled()
  })

  await test.step('a reload keeps the week', async () => {
    await page.reload()
    await expect(page.getByRole('heading', { name: weekHeading(nextMonday) })).toBeVisible()
  })

  await test.step('This week goes back to the current week', async () => {
    await page.getByRole('button', { name: 'This week' }).click()
    await expect(page).toHaveURL(/\/schedule$/)
    await expect(page.getByRole('heading', { name: weekHeading(thisMonday) })).toBeVisible()
  })

  await test.step('an event added ten days from now opens its own week, and stays there after a reload', async () => {
    const title = `Dentist (${Date.now()})`
    const date = addDays(today(), 10)
    const monday = mondayOf(date)

    await addEvent(page, { title, date, start: '11:00', type: 'health' })

    await expect(page).toHaveURL(new RegExp(`/schedule\\?week=${monday}$`))
    await expect(page.getByRole('heading', { name: weekHeading(monday) })).toBeVisible()
    await expect(eventItem(page, date, title)).toContainText('11:00')

    await page.reload()
    await expect(eventItem(page, date, title)).toContainText('11:00')
  })
})

test('the child can only see the schedule: no form, and the parent page sends her to her own home page', async ({
  page,
}) => {
  await logIn(page, CHILD)
  await page.getByRole('link', { name: 'My schedule' }).click()
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add event' })).toHaveCount(0)
  await expect(page.getByLabel('Title')).toHaveCount(0)

  // The role is checked before the page loads, so the child id in the address does not matter
  await page.goto('/parent/children/1/schedule')
  await expect(page).toHaveURL(/\/child$/)
})

test('a specialist who is not linked to the child cannot open her schedule (FR-M3-05)', async ({ browser }) => {
  const linkedContext = await browser.newContext()
  const unlinkedContext = await browser.newContext()
  const linked = await linkedContext.newPage()
  const unlinked = await unlinkedContext.newPage()

  try {
    // The address of Zeynep's schedule, as Mehmet's home page links to it
    await logIn(linked, SPECIALIST)
    const link = childCard(linked, 'Zeynep Yılmaz (teacher)').getByRole('link', { name: 'Schedule' })
    const scheduleUrl = await link.getAttribute('href')
    expect(scheduleUrl).toMatch(/^\/specialist\/children\/\d+\/schedule$/)

    await logIn(unlinked, UNLINKED_SPECIALIST)
    await expect(unlinked).toHaveURL(/\/specialist$/)
    await unlinked.goto(scheduleUrl)

    // Zeynep is not in Elif's list of children, so the page shows an error and neither the
    // week nor the form
    await expect(unlinked.getByRole('alert')).toHaveText('Child not found')
    await expect(unlinked.getByRole('heading', { name: 'Zeynep Yılmaz' })).toHaveCount(0)
    await expect(unlinked.getByRole('button', { name: 'Add event' })).toHaveCount(0)

    // That error comes from the page, which never asks the backend about a child that is not
    // in the list, so the backend is checked on its own: it must refuse Elif both reading the
    // schedule and adding an event
    const api = scheduleUrl.replace(/^\/specialist/, '/api')
    expect(await apiStatus(unlinked, api)).toBe(403)
    const event = { title: `Not allowed (${Date.now()})`, eventDate: today(), startTime: '10:00', eventType: 'other' }
    expect(await apiStatus(unlinked, api, { method: 'POST', body: event })).toBe(403)
    // And nothing was added: Mehmet does not see the event
    expect(await apiStatus(linked, api)).toBe(200)
    await linked.goto(scheduleUrl)
    await expect(linked.getByRole('heading', { name: 'Zeynep Yılmaz' })).toBeVisible()
    await expect(linked.getByText(event.title)).toHaveCount(0)
  } finally {
    await linkedContext.close()
    await unlinkedContext.close()
  }
})
