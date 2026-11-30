import { expect, test } from '@playwright/test'

// Seed accounts (server/scripts/seed.js); all of them use password123.
// Flow 2 uses the Yılmaz family: Mehmet is linked to Zeynep as her teacher, and Ayşe is her
// parent. There is no API to delete a task, so the task this test creates stays in the
// shared database (the database is seeded again on every run). That is safe: no other test
// relies on Zeynep's tasks, and the title is unique, so the test only ever finds its own task.
const PASSWORD = 'password123'
const SPECIALIST = 'mehmet@example.com'
const CHILD = 'zeynep@example.com'
const PARENT = 'ayse@example.com'

async function logIn(page, email) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
}

// The card of one child on a home page (the article is labelled by the child's heading)
const childCard = (page, name) => page.getByRole('article', { name })

// The list item of one task, found by its title
const taskItem = (page, title) => page.getByRole('list', { name: 'Tasks' }).getByRole('listitem').filter({ hasText: title })

// Today in the local time zone as YYYY-MM-DD, the value a date input expects
function today() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

test('Flow 2: a specialist assigns a task, the child marks it as done, and the specialist sees it as done (FR-M2-07, FR-M4-01, FR-M4-05, FR-M4-06, FR-M4-07)', async ({
  browser,
}) => {
  const title = `Read a picture book aloud (${Date.now()})`
  // Separate browser sessions, as three people on three devices
  const specialistContext = await browser.newContext()
  const childContext = await browser.newContext()
  const parentContext = await browser.newContext()
  const specialist = await specialistContext.newPage()
  const child = await childContext.newPage()
  const parent = await parentContext.newPage()

  try {
    await test.step("FR-M2-07: Mehmet opens the tasks of Zeynep, the child linked to him", async () => {
      await logIn(specialist, SPECIALIST)
      await expect(specialist).toHaveURL(/\/specialist$/)
      await childCard(specialist, 'Zeynep Yılmaz (teacher)').getByRole('link', { name: 'Tasks' }).click()
      await expect(specialist).toHaveURL(/\/specialist\/children\/\d+\/tasks$/)
      await expect(specialist.getByRole('heading', { name: 'Zeynep Yılmaz' })).toBeVisible()
    })

    await test.step('FR-M4-01: Mehmet assigns a task with a development area and a due date', async () => {
      await specialist.getByLabel('Title').fill(title)
      await specialist.getByLabel('Description (optional)').fill('Ten minutes, any book she likes.')
      await specialist.getByLabel('Development area').selectOption('language')
      await specialist.getByLabel('Due date').fill(today())
      await specialist.getByRole('button', { name: 'Assign task' }).click()

      await expect(specialist.getByRole('status')).toHaveText(`Task assigned: ${title}`)
      const item = taskItem(specialist, title)
      await expect(item).toContainText('To do')
      await expect(item).toContainText('Language')
      await expect(item).toContainText('assigned by Mehmet Demir')
    })

    await test.step('FR-M4-05: Zeynep sees the task among her own tasks', async () => {
      await logIn(child, CHILD)
      await expect(child).toHaveURL(/\/child$/)
      await child.getByRole('link', { name: 'My tasks' }).click()
      await expect(child).toHaveURL(/\/child\/tasks$/)

      const item = taskItem(child, title)
      await expect(item).toContainText('To do')
      await expect(item).toContainText('Ten minutes, any book she likes.')
      await expect(item).toContainText('assigned by Mehmet Demir')
    })

    await test.step('FR-M4-06: Zeynep marks the task as done', async () => {
      const item = taskItem(child, title)
      await item.getByRole('button', { name: 'Mark as done' }).click()

      await expect(child.getByRole('status')).toHaveText(`Marked as done: ${title}`)
      await expect(item).toContainText('Done')
      // A done task cannot be marked again
      await expect(item.getByRole('button', { name: 'Mark as done' })).toHaveCount(0)
    })

    await test.step('the task stays done after Zeynep reloads her page', async () => {
      await child.reload()
      const item = taskItem(child, title)
      await expect(item).toContainText('Done')
      await expect(item.getByRole('button', { name: 'Mark as done' })).toHaveCount(0)
    })

    await test.step('FR-M4-07: Mehmet sees the task as done', async () => {
      await specialist.reload()
      const item = taskItem(specialist, title)
      await expect(item.locator('.task-status')).toHaveText('Done')
      await expect(item).toContainText('assigned by Mehmet Demir')
    })

    await test.step("FR-M4-07: Ayşe, Zeynep's parent, sees it as done too", async () => {
      await logIn(parent, PARENT)
      await expect(parent).toHaveURL(/\/parent$/)
      await childCard(parent, 'Zeynep Yılmaz').getByRole('link', { name: 'Tasks' }).click()
      await expect(taskItem(parent, title).locator('.task-status')).toHaveText('Done')
    })
  } finally {
    // Closed even when a step fails, so no browser session is left open
    await specialistContext.close()
    await childContext.close()
    await parentContext.close()
  }
})
