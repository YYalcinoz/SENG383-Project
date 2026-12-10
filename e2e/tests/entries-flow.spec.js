import { expect, test } from '@playwright/test'

// M5 – Specialist entries, end to end (HLX-121).
// Seed accounts (server/scripts/seed.js); all of them use password123. The tests use the Yılmaz
// family: Mehmet is linked to Zeynep as her teacher and Ayşe is her parent. Entries cannot be
// deleted, so the entries these tests add stay in the shared database (it is seeded again on
// every run). That is safe: no other test relies on Zeynep's entries, and every title is unique,
// so a test only ever finds its own entries.
//
// To show that a specialist cannot edit another specialist's entry, one test links Elif to
// Zeynep for a moment (the seed links only one specialist to each child). The afterEach below
// unlinks her even when a step fails, as in specialist-link.spec.js, because Flow 1 relies on
// Elif having no links.
const PASSWORD = 'password123'
const PARENT = 'ayse@example.com'
const CHILD = 'zeynep@example.com'
const SPECIALIST = 'mehmet@example.com'
const OTHER_SPECIALIST = 'elif@example.com'

async function logIn(page, email) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
}

// The card of one child on a home page (the article is labelled by the child's heading)
const childCard = (page, name) => page.getByRole('article', { name })

// The list item of one entry, found by its title
const entryItem = (page, title) => page.getByRole('list', { name: 'Entries' }).getByRole('listitem').filter({ hasText: title })

// --- Dates ---

const pad = (n) => String(n).padStart(2, '0')

// Today (or another day) in the local time zone as YYYY-MM-DD, the value a date input expects
function localDate(daysFromToday = 0) {
  const date = new Date()
  date.setDate(date.getDate() + daysFromToday)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// '2026-12-10' → '10 Dec 2026', as the entries page shows a date
const formatDate = (dateString) =>
  new Date(`${dateString}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })

// --- The API, called directly ---

// Logs in through the API and returns the headers with the user's token
async function authHeaders(request, email) {
  const res = await request.post('/api/auth/login', { data: { email, password: PASSWORD } })
  expect(res.status()).toBe(200)
  const { token } = await res.json()
  return { Authorization: `Bearer ${token}` }
}

// Zeynep's id, from her parent's list of children
async function zeynepId(request) {
  const res = await request.get('/api/children', { headers: await authHeaders(request, PARENT) })
  const { children } = await res.json()
  return children.find((child) => child.name === 'Zeynep Yılmaz').id
}

// Fills the "Add an entry" form and sends it
async function addEntry(page, { date, type, area, title, text }) {
  const form = page.getByRole('form', { name: 'Add an entry' })
  await form.getByLabel('Date').fill(date)
  await form.getByLabel('Entry type').selectOption(type)
  await form.getByLabel('Development area').selectOption(area)
  await form.getByLabel('Title').fill(title)
  await form.getByLabel('Text').fill(text)
  await form.getByRole('button', { name: 'Add entry' }).click()
}

let elifLinkedTo = null

test.afterEach(async ({ request }) => {
  if (!elifLinkedTo) return
  // Safety net for the shared database: unlink Elif if a failed step left her linked
  const headers = await authHeaders(request, PARENT)
  const base = `/api/children/${elifLinkedTo}/specialists`
  const { specialists } = await (await request.get(base, { headers })).json()
  const elif = specialists.find((s) => s.name === 'Elif Arslan')
  if (elif) await request.delete(`${base}/${elif.id}`, { headers })
  elifLinkedTo = null
})

test('a specialist adds and edits an entry, and the parent sees it as edited (FR-M5-01, FR-M5-02, FR-M5-03, FR-M5-04, FR-M5-05)', async ({
  browser,
}) => {
  const title = `Reading aloud (${Date.now()})`
  const date = localDate()
  const specialistContext = await browser.newContext()
  const parentContext = await browser.newContext()
  const specialist = await specialistContext.newPage()
  const parent = await parentContext.newPage()

  try {
    await test.step("Mehmet opens the entries of Zeynep, the child linked to him", async () => {
      await logIn(specialist, SPECIALIST)
      await expect(specialist).toHaveURL(/\/specialist$/)
      await childCard(specialist, 'Zeynep Yılmaz (teacher)').getByRole('link', { name: 'Entries' }).click()
      await expect(specialist).toHaveURL(/\/specialist\/children\/\d+\/entries$/)
      await expect(specialist.getByRole('heading', { name: 'Zeynep Yılmaz' })).toBeVisible()
    })

    await test.step('FR-M5-02: an empty form is not sent', async () => {
      await specialist.getByRole('button', { name: 'Add entry' }).click()
      await expect(specialist.getByRole('alert')).toHaveText('Date is required')
    })

    await test.step('FR-M5-01: Mehmet adds an observation for today', async () => {
      await addEntry(specialist, {
        date,
        type: 'observation',
        area: 'language',
        title,
        text: 'Zeynep read a short story aloud.',
      })

      await expect(specialist.getByRole('status')).toHaveText(`Entry added: ${title}`)
      const item = entryItem(specialist, title)
      await expect(item).toContainText(`Observation · Language · ${formatDate(date)} · by Mehmet Demir`)
      await expect(item).toContainText('Zeynep read a short story aloud.')
      await expect(item.getByText('Edited', { exact: true })).toHaveCount(0)
    })

    await test.step('FR-M5-04, FR-M5-05: Mehmet edits his entry, and it is shown as edited', async () => {
      await specialist.getByRole('button', { name: `Edit ${title}` }).click()
      const form = specialist.getByRole('form', { name: `Edit ${title}` })
      await form.getByLabel('Text').fill('Zeynep read a short story aloud, with expression.')
      await form.getByRole('button', { name: 'Save' }).click()

      await expect(specialist.getByRole('status')).toHaveText(`Entry saved: ${title}`)
      const item = entryItem(specialist, title)
      await expect(item).toContainText('Zeynep read a short story aloud, with expression.')
      await expect(item.getByText('Edited', { exact: true })).toBeVisible()
    })

    await test.step('the edit stays after a reload', async () => {
      await specialist.reload()
      const item = entryItem(specialist, title)
      await expect(item).toContainText('Zeynep read a short story aloud, with expression.')
      await expect(item.getByText('Edited', { exact: true })).toBeVisible()
    })

    await test.step("FR-M5-03: Ayşe, Zeynep's parent, sees the edited entry but can neither edit nor add", async () => {
      await logIn(parent, PARENT)
      await expect(parent).toHaveURL(/\/parent$/)
      await childCard(parent, 'Zeynep Yılmaz').getByRole('link', { name: 'Entries' }).click()
      await expect(parent).toHaveURL(/\/parent\/children\/\d+\/entries$/)

      const item = entryItem(parent, title)
      await expect(item).toContainText('Zeynep read a short story aloud, with expression.')
      await expect(item).toContainText('by Mehmet Demir')
      await expect(item.getByText('Edited', { exact: true })).toBeVisible()
      await expect(item.getByRole('button', { name: `Edit ${title}` })).toHaveCount(0)
      await expect(parent.getByRole('form', { name: 'Add an entry' })).toHaveCount(0)
    })
  } finally {
    // Closed even when a step fails, so no browser session is left open
    await specialistContext.close()
    await parentContext.close()
  }
})

test('an entry with a date in the future is rejected by the backend, and the form keeps what was typed', async ({
  page,
}) => {
  const title = `Planned visit (${Date.now()})`

  await logIn(page, SPECIALIST)
  await childCard(page, 'Zeynep Yılmaz (teacher)').getByRole('link', { name: 'Entries' }).click()
  await expect(page.getByRole('heading', { name: 'Zeynep Yılmaz' })).toBeVisible()

  // The date field only stops the calendar from offering future days; a typed date is sent,
  // so the error below comes from the backend
  await addEntry(page, { date: localDate(1), type: 'evaluation', area: 'social-emotional', title, text: 'Not yet.' })

  await expect(page.getByRole('alert')).toHaveText('Date cannot be in the future')
  const form = page.getByRole('form', { name: 'Add an entry' })
  await expect(form.getByLabel('Title')).toHaveValue(title)
  await expect(form.getByLabel('Text')).toHaveValue('Not yet.')
  await expect(entryItem(page, title)).toHaveCount(0)
  // No "Entry added" notice either
  await expect(page.getByText(`Entry added: ${title}`)).toHaveCount(0)
})

test("a specialist cannot edit another specialist's entry about the same child (FR-M5-04)", async ({
  page,
  request,
}) => {
  const title = `Counting to twenty (${Date.now()})`
  const childId = await zeynepId(request)

  // Mehmet's entry, added through the API
  const mehmet = await authHeaders(request, SPECIALIST)
  const created = await request.post(`/api/children/${childId}/entries`, {
    headers: mehmet,
    data: {
      entryDate: localDate(),
      entryType: 'observation',
      developmentArea: 'cognitive',
      title,
      observationText: 'Zeynep counted to twenty without help.',
    },
  })
  expect(created.status()).toBe(201)
  const { entry } = await created.json()

  // Ayşe links Elif to Zeynep for this test; the afterEach unlinks her
  const ayse = await authHeaders(request, PARENT)
  elifLinkedTo = childId
  const linked = await request.post(`/api/children/${childId}/specialists`, {
    headers: ayse,
    data: { email: OTHER_SPECIALIST, specialistType: 'coach' },
  })
  expect(linked.status()).toBe(201)

  await test.step("Elif sees Mehmet's entry, without an Edit button", async () => {
    await logIn(page, OTHER_SPECIALIST)
    await childCard(page, 'Zeynep Yılmaz (coach)').getByRole('link', { name: 'Entries' }).click()
    await expect(page).toHaveURL(new RegExp(`/specialist/children/${childId}/entries$`))

    const item = entryItem(page, title)
    await expect(item).toContainText('by Mehmet Demir')
    await expect(item.getByRole('button', { name: `Edit ${title}` })).toHaveCount(0)
  })

  await test.step('the backend refuses her edit too, and the entry is unchanged', async () => {
    const elif = await authHeaders(request, OTHER_SPECIALIST)
    const res = await request.patch(`/api/children/${childId}/entries/${entry.id}`, {
      headers: elif,
      data: {
        entryDate: localDate(),
        entryType: 'observation',
        developmentArea: 'cognitive',
        title,
        observationText: 'Changed by Elif.',
      },
    })
    expect(res.status()).toBe(403)
    expect(await res.json()).toEqual({ error: 'You can only edit your own entries' })

    await page.reload()
    const item = entryItem(page, title)
    await expect(item).toContainText('Zeynep counted to twenty without help.')
    await expect(item.getByText('Edited', { exact: true })).toHaveCount(0)
  })
})

test('the parent cannot add an entry, and the child cannot see the entries', async ({ page, request }) => {
  const childId = await zeynepId(request)
  const entry = {
    entryDate: localDate(),
    entryType: 'observation',
    developmentArea: 'motor',
    title: `Not allowed (${Date.now()})`,
    observationText: 'Only a specialist adds entries.',
  }

  await test.step('the backend refuses an entry from the parent', async () => {
    const res = await request.post(`/api/children/${childId}/entries`, {
      headers: await authHeaders(request, PARENT),
      data: entry,
    })
    expect(res.status()).toBe(403)
  })

  await test.step('the backend refuses to show the entries to the child', async () => {
    const res = await request.get(`/api/children/${childId}/entries`, {
      headers: await authHeaders(request, CHILD),
    })
    expect(res.status()).toBe(403)
  })

  await test.step('the child has no entries page: no link, and the parent page sends her home', async () => {
    await logIn(page, CHILD)
    await expect(page).toHaveURL(/\/child$/)
    await expect(page.getByRole('link', { name: 'My schedule' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Entries' })).toHaveCount(0)

    await page.goto(`/parent/children/${childId}/entries`)
    await expect(page).toHaveURL(/\/child$/)
  })
})
