import { expect, test } from '@playwright/test'

// Seed accounts (server/scripts/seed.js); all of them use password123.
// These tests use the Şahin family: Fatma is the parent of Ali, and nobody else is linked to
// him. There is no API to delete a task, so every task these tests create stays in the shared
// database (it is seeded again on every run). That is safe: no other test relies on Ali having
// no tasks, and every title is unique, so a test only ever finds its own task.
const PASSWORD = 'password123'
const PARENT = 'fatma@example.com'
const CHILD = 'ali@example.com'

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

// The token and the id of the logged-in user, for the requests that the screen cannot send
async function session(page) {
  const token = await page.evaluate(() => localStorage.getItem('helix.token'))
  const response = await page.request.get('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
  const { user } = await response.json()
  return { headers: { Authorization: `Bearer ${token}` }, userId: user.id }
}

async function openAliTasksAsParent(page) {
  await logIn(page, PARENT)
  await expect(page).toHaveURL(/\/parent$/)
  await childCard(page, 'Ali Şahin').getByRole('link', { name: 'Tasks' }).click()
  await expect(page).toHaveURL(/\/parent\/children\/\d+\/tasks$/)
  await expect(page.getByRole('heading', { name: 'Ali Şahin' })).toBeVisible()
  // The tasks are loaded after the child: wait until the list (or the empty message) is shown,
  // so a test that counts the tasks never counts them while they are still loading
  await expect(page.getByRole('list', { name: 'Tasks' }).or(page.getByText('No tasks have been assigned yet.'))).toBeVisible()
}

test('M4: the assign form shows what is missing and sends nothing (FR-M4-02)', async ({ page }) => {
  // Every POST to a tasks route is counted; the form must not send one in this test
  const posts = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/tasks')) posts.push(request.url())
  })

  await openAliTasksAsParent(page)
  const items = page.getByRole('list', { name: 'Tasks' }).getByRole('listitem')
  const before = await items.count()
  const submit = page.getByRole('button', { name: 'Assign task' })

  await test.step('an empty form asks for the title', async () => {
    await submit.click()
    await expect(page.getByRole('alert')).toHaveText('Title is required')
  })

  await test.step('a title but no development area asks for the area', async () => {
    await page.getByLabel('Title').fill(`Missing area (${Date.now()})`)
    await submit.click()
    await expect(page.getByRole('alert')).toHaveText('Choose a development area')
  })

  await test.step('a title and an area but no due date asks for the date', async () => {
    await page.getByLabel('Development area').selectOption('motor')
    await submit.click()
    await expect(page.getByRole('alert')).toHaveText('Due date is required')
  })

  await test.step('nothing was sent and the list is unchanged', async () => {
    expect(posts).toEqual([])
    await expect(items).toHaveCount(before)
    // The notice ("Task assigned: ...") stays empty; it has no size, so it is found by its class
    await expect(page.locator('.notice')).toHaveText('')
  })
})

test('M4: the parent assigns a task, Ali marks it as done, and marking it again changes nothing (FR-M4-01, FR-M4-05, FR-M4-06)', async ({
  browser,
}) => {
  const title = `Count to twenty (${Date.now()})`
  const parentContext = await browser.newContext()
  const childContext = await browser.newContext()
  const parent = await parentContext.newPage()
  const child = await childContext.newPage()

  try {
    await test.step('Fatma assigns a task to Ali', async () => {
      await openAliTasksAsParent(parent)
      await parent.getByLabel('Title').fill(title)
      await parent.getByLabel('Development area').selectOption('cognitive')
      await parent.getByLabel('Due date').fill(today())
      await parent.getByRole('button', { name: 'Assign task' }).click()

      await expect(parent.getByRole('status')).toHaveText(`Task assigned: ${title}`)
      const item = taskItem(parent, title)
      await expect(item).toContainText('To do')
      await expect(item).toContainText('Cognitive')
      await expect(item).toContainText('assigned by Fatma Şahin')
    })

    await test.step('the form is empty again after the task is assigned', async () => {
      await expect(parent.getByLabel('Title')).toHaveValue('')
      await expect(parent.getByLabel('Due date')).toHaveValue('')
    })

    await test.step('FR-M4-06: Fatma cannot mark the task as done, the API answers 403 and the task stays to do', async () => {
      const { headers } = await session(parent)
      const aliId = /\/children\/(\d+)\/tasks/.exec(parent.url())[1]
      const tasksUrl = `/api/children/${aliId}/tasks`
      const listed = async () => (await (await parent.request.get(tasksUrl, { headers })).json()).tasks.find((t) => t.title === title)

      const task = await listed()
      expect(task.status).toBe('todo')
      const response = await parent.request.patch(`${tasksUrl}/${task.id}/done`, { headers })
      expect(response.status()).toBe(403)
      const after = await listed()
      expect(after.status).toBe('todo')
      expect(after.doneAt).toBeFalsy()
    })

    await test.step('Ali marks the task as done on his own page', async () => {
      await logIn(child, CHILD)
      await expect(child).toHaveURL(/\/child$/)
      await child.getByRole('link', { name: 'My tasks' }).click()
      const item = taskItem(child, title)
      await expect(item).toContainText('To do')
      await item.getByRole('button', { name: 'Mark as done' }).click()
      await expect(child.getByRole('status')).toHaveText(`Marked as done: ${title}`)
      await expect(item).toContainText('Done')
    })

    await test.step('FR-M4-05: marking it done a second time (the screen has no button for it) is not an error and keeps the first time', async () => {
      const { headers, userId } = await session(child)
      const tasksUrl = `/api/children/${userId}/tasks`
      const listed = async () => (await (await child.request.get(tasksUrl, { headers })).json()).tasks.find((t) => t.title === title)

      const first = await listed()
      expect(first.status).toBe('done')
      expect(first.doneAt).toBeTruthy()

      // doneAt has a resolution of one second: wait, so a second PATCH that overwrote it would show
      await child.waitForTimeout(1100)
      const again = await child.request.patch(`${tasksUrl}/${first.id}/done`, { headers })
      expect(again.status()).toBe(200)
      expect((await again.json()).task.doneAt).toBe(first.doneAt)
      expect((await listed()).doneAt).toBe(first.doneAt)
    })

    await test.step('Fatma sees the task as done after a reload', async () => {
      await parent.reload()
      await expect(taskItem(parent, title).locator('.task-status')).toHaveText('Done')
    })
  } finally {
    await parentContext.close()
    await childContext.close()
  }
})

test('M4: a child cannot assign tasks, neither on the screen nor through the API (FR-M4-08)', async ({ page }) => {
  await logIn(page, CHILD)
  await expect(page).toHaveURL(/\/child$/)
  await page.getByRole('link', { name: 'My tasks' }).click()
  await expect(page).toHaveURL(/\/child\/tasks$/)

  await test.step('there is no assign form on the child page', async () => {
    await expect(page.getByRole('heading', { name: 'My tasks' })).toBeVisible()
    await expect(page.getByLabel('Title')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Assign task' })).toHaveCount(0)
  })

  await test.step('the API refuses a task from the child with 403 and stores nothing', async () => {
    const { headers, userId } = await session(page)
    const tasksUrl = `/api/children/${userId}/tasks`
    const title = `Child assigns (${Date.now()})`
    const count = async () => (await (await page.request.get(tasksUrl, { headers })).json()).tasks.length

    const before = await count()
    const response = await page.request.post(tasksUrl, {
      headers,
      data: { title, description: '', developmentArea: 'motor', dueDate: today() },
    })
    expect(response.status()).toBe(403)
    expect(await count()).toBe(before)
  })
})
