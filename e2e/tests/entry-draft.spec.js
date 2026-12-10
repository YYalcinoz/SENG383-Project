import { expect, test } from '@playwright/test'

// An entry the specialist was writing survives an expired session (the token is valid for
// 2 hours). Seed accounts (server/scripts/seed.js); all of them use password123. The test uses
// Burak, who is linked to Deniz as a psychologist. Entries cannot be deleted, so the entry this
// test adds stays in the shared database until the next run seeds it again; the title is
// unique, and no other test relies on the number of Deniz's entries.
const PASSWORD = 'password123'
const SPECIALIST = 'burak@example.com'

async function logIn(page, email) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
}

const addForm = (page) => page.getByRole('form', { name: 'Add an entry' })
const keptNote = (page) => addForm(page).getByText('Your unsaved text was kept. Check it and save it again.')

// Today in the local time zone as YYYY-MM-DD, the value a date input expects
function today() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

async function fillEntry(page, { title, text }) {
  const form = addForm(page)
  await form.getByLabel('Date').fill(today())
  await form.getByLabel('Entry type').selectOption('session-note')
  await form.getByLabel('Development area').selectOption('social-emotional')
  await form.getByLabel('Title').fill(title)
  await form.getByLabel('Text').fill(text)
}

test('an entry written while the session expires is filled in again after the new login', async ({ page }) => {
  const title = `Waited for his turn (${Date.now()})`
  const text = 'Deniz waited for his turn in a board game three times without help. '.repeat(20).trim()

  await page.goto('/login')
  await logIn(page, SPECIALIST)
  await page.getByRole('article', { name: 'Deniz Kaya (psychologist)' }).getByRole('link', { name: 'Entries' }).click()
  await expect(page).toHaveURL(/\/specialist\/children\/\d+\/entries$/)
  const entriesUrl = page.url()

  await test.step('Burak writes a long entry, and in the meantime his session expires', async () => {
    await fillEntry(page, { title, text })
    // The server no longer accepts the token, as two hours after the login
    await page.evaluate(() => localStorage.setItem('helix.token', 'expired'))
    await addForm(page).getByRole('button', { name: 'Add entry' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  await test.step('after logging in again he is back on the page, and nothing he wrote is lost', async () => {
    await logIn(page, SPECIALIST)
    await expect(page).toHaveURL(entriesUrl)
    const form = addForm(page)
    await expect(form.getByLabel('Date')).toHaveValue(today())
    await expect(form.getByLabel('Entry type')).toHaveValue('session-note')
    await expect(form.getByLabel('Development area')).toHaveValue('social-emotional')
    await expect(form.getByLabel('Title')).toHaveValue(title)
    await expect(form.getByLabel('Text')).toHaveValue(text)
    await expect(keptNote(page)).toBeVisible()
  })

  await test.step('he saves it, and the kept text is gone', async () => {
    await addForm(page).getByRole('button', { name: 'Add entry' }).click()
    await expect(page.getByRole('status')).toHaveText(`Entry added: ${title}`)
    await expect(addForm(page).getByLabel('Title')).toHaveValue('')
    await expect(keptNote(page)).toHaveCount(0)
    expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([])
  })
})

test('logging out on purpose keeps nothing that was typed', async ({ page }) => {
  await page.goto('/login')
  await logIn(page, SPECIALIST)
  await page.getByRole('article', { name: 'Deniz Kaya (psychologist)' }).getByRole('link', { name: 'Entries' }).click()
  const entriesUrl = page.url()

  await fillEntry(page, { title: 'Not to be kept', text: 'Typed, then the user logged out.' })
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([])

  await logIn(page, SPECIALIST)
  await expect(page).not.toHaveURL(/\/login$/)
  await page.goto(entriesUrl)
  await expect(addForm(page).getByLabel('Title')).toHaveValue('')
  await expect(keptNote(page)).toHaveCount(0)
})
