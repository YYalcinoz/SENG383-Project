import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../App.jsx'
import { getToken, setToken } from '../api.js'
import { AuthProvider } from '../auth/AuthContext.jsx'
import { jsonResponse } from '../testUtils.js'

const PARENT_MODULES = ['Specialists', 'Tasks', 'Schedule', 'Entries', 'Documents', 'Statistics', 'AI summary']
const SPECIALIST_MODULES = ['Tasks', 'Schedule', 'Entries', 'Documents', 'Statistics', 'AI summary']

// /me returns the user, /api/children returns the given answer. An unexpected request breaks the test.
// children: an array (a 200 answer) or () => Response / Promise (for errors and waiting)
function mockApi(role, { name = 'Test User', children = [] } = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    if (url === '/api/auth/me') return jsonResponse({ user: { id: 1, name, role } })
    if (url === '/api/children') {
      return typeof children === 'function' ? children() : jsonResponse({ children })
    }
    throw new Error(`Unexpected request: ${url}`)
  })
}

async function renderAs(role, path, options) {
  setToken('good')
  const fetchSpy = mockApi(role, options)
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { name: /^Welcome, / })
  return { ...view, fetchSpy }
}

// The module names on a child's card (whether a link or not, without "(coming soon)")
function modulesOf(childName) {
  const nav = screen.getByRole('navigation', { name: `${childName} modules` })
  return within(nav)
    .getAllByRole('listitem')
    .map((item) => item.firstChild.textContent.trim())
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
})

test('the parent home lists each of the parent\'s children with all parent modules', async () => {
  await renderAs('parent', '/parent', {
    children: [
      { id: 3, name: 'Ali' },
      { id: 2, name: 'Zeynep' },
    ],
  })

  const headings = await screen.findAllByRole('heading', { level: 3 })
  expect(headings.map((h) => h.textContent)).toEqual(['Ali', 'Zeynep'])
  expect(modulesOf('Ali')).toEqual(PARENT_MODULES)
  expect(modulesOf('Zeynep')).toEqual(PARENT_MODULES)
})

test('the specialist home shows each linked child with the specialist type and no "My children" module', async () => {
  await renderAs('specialist', '/specialist', {
    children: [{ id: 2, name: 'Zeynep', specialistType: 'teacher' }],
  })

  expect(await screen.findByRole('heading', { level: 3, name: 'Zeynep (teacher)' })).toBeTruthy()
  expect(modulesOf('Zeynep')).toEqual(SPECIALIST_MODULES)
})

test('the child home keeps its own modules and never asks for a list of children', async () => {
  const { fetchSpy } = await renderAs('child', '/child')

  const items = screen.getAllByRole('listitem').map((item) => item.firstChild.textContent.trim())
  expect(items).toEqual(['My tasks', 'My schedule'])
  expect(fetchSpy.mock.calls.map(([url]) => url)).toEqual(['/api/auth/me'])
})

test('the child home does not show entries, documents, statistics or the AI summary', async () => {
  await renderAs('child', '/child')

  for (const hidden of [/entries/i, /documents/i, /statistics/i, /ai summary/i]) {
    expect(screen.queryByText(hidden)).toBeNull()
  }
})

test.each([
  ['parent', '/parent', 'No children are registered to your account yet.'],
  ['specialist', '/specialist', /No children are linked to you yet/],
])('the %s home says so when there are no children', async (role, path, message) => {
  await renderAs(role, path, { children: [] })

  expect(await screen.findByText(message)).toBeTruthy()
  expect(screen.queryByRole('heading', { level: 3 })).toBeNull()
})

test('shows Loading while the children are being loaded', async () => {
  await renderAs('parent', '/parent', { children: () => new Promise(() => {}) })

  expect(screen.getByRole('status').textContent).toBe('Loading…')
})

test('shows the server error when the children cannot be loaded', async () => {
  await renderAs('specialist', '/specialist', {
    children: () => jsonResponse({ error: 'Internal server error' }, 500),
  })

  expect((await screen.findByRole('alert')).textContent).toBe('Internal server error')
  expect(screen.queryByRole('status')).toBeNull()
})

test('a 401 while loading the children logs the user out', async () => {
  await renderAs('parent', '/parent', {
    children: () => jsonResponse({ error: 'Invalid or expired token' }, 401),
  })

  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy()
  expect(getToken()).toBeNull()
})

// A specialist type outside the five known types is rejected (ChildList.test.jsx), so only the
// name can carry HTML
test('child names are shown as plain text and never interpreted as HTML', async () => {
  const name = '<img src=x onerror=alert(1)>'
  const { container } = await renderAs('specialist', '/specialist', {
    children: [{ id: 2, name, specialistType: 'coach' }],
  })

  expect(await screen.findByRole('heading', { level: 3, name: `${name} (coach)` })).toBeTruthy()
  expect(container.querySelector('img')).toBeNull()
})

test('the header shows the user name and a Log out button', async () => {
  await renderAs('specialist', '/specialist', { name: 'Mehmet Demir' })

  expect(screen.getByText('Mehmet Demir')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy()
})

test('a user name is shown as plain text and never interpreted as HTML', async () => {
  const name = '<img src=x onerror=alert(1)>'
  const { container } = await renderAs('parent', '/parent', { name })

  expect(container.querySelector('img')).toBeNull()
  expect(screen.getByRole('heading', { name: `Welcome, ${name}` })).toBeTruthy()
})

test.each([
  ['parent', '/parent', {
    Specialists: '/parent/children/2/specialists', Tasks: '/parent/children/2/tasks',
    Schedule: '/parent/children/2/schedule', Entries: '/parent/children/2/entries',
    Documents: '/parent/children/2/documents', Statistics: '/parent/children/2/statistics',
    'AI summary': '/parent/children/2/summary',
  }],
  ['specialist', '/specialist', {
    Tasks: '/specialist/children/2/tasks', Schedule: '/specialist/children/2/schedule',
    Entries: '/specialist/children/2/entries', Documents: '/specialist/children/2/documents',
    Statistics: '/specialist/children/2/statistics',
    'AI summary': '/specialist/children/2/summary',
  }],
])('the %s home links each finished module to its own page', async (role, path, expected) => {
  await renderAs(role, path, { children: [{ id: 2, name: 'Zeynep', specialistType: 'teacher' }] })
  const nav = await screen.findByRole('navigation', { name: 'Zeynep modules' })
  const links = within(nav).getAllByRole('link')
  expect(Object.fromEntries(links.map((l) => [l.textContent, l.getAttribute('href')]))).toEqual(expected)
})

