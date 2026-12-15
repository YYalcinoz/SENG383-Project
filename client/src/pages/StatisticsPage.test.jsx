import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../App.jsx'
import { setToken } from '../api.js'
import { AuthProvider } from '../auth/AuthContext.jsx'
import { jsonResponse } from '../testUtils.js'
import { addDays, today, weekStartOf } from '../utils/week.js'

const PAGE = '/parent/children/2/statistics'
const API = '/api/children/2/statistics/weekly'
const ZEYNEP = { id: 2, name: 'Zeynep Yılmaz' }

const THIS_WEEK = weekStartOf(today())
const LAST_WEEK = addDays(THIS_WEEK, -7)
const NEXT_WEEK = addDays(THIS_WEEK, 7)

const AREAS = ['motor', 'language', 'cognitive', 'social-emotional', 'self-care']
const rate = (done, count) => (count === 0 ? null : Math.round((done * 100) / count))

// counts: { motor: [done, count], ... }; an area not given has 0 tasks. Like the backend, the
// five areas always come back in a fixed order.
function statistics(weekStart, counts = {}) {
  const byArea = AREAS.map((area) => {
    const [done, count] = counts[area] ?? [0, 0]
    return { area, done, count, rate: rate(done, count) }
  })
  const done = byArea.reduce((sum, a) => sum + a.done, 0)
  const count = byArea.reduce((sum, a) => sum + a.count, 0)
  return { weekStart, weekEnd: addDays(weekStart, 6), total: { done, count, rate: rate(done, count) }, byArea }
}

const BUSY_WEEK = statistics(THIS_WEEK, { motor: [1, 2], language: [3, 4], cognitive: [0, 3], 'self-care': [1, 1] })

// A fake backend. An unexpected request returns 599, so a test cannot pass silently.
function mockApi({ role = 'parent', children = [ZEYNEP], routes = {} } = {}) {
  const all = {
    'GET /api/auth/me': () => jsonResponse({ user: { id: 1, name: 'Ayşe Yılmaz', role } }),
    'GET /api/children': () => jsonResponse({ children }),
    [`GET ${API}`]: () => jsonResponse({ statistics: BUSY_WEEK }),
    ...routes,
  }
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
    const handler = all[`${options.method ?? 'GET'} ${url}`]
    return handler ? handler(options) : jsonResponse({ error: `Unexpected request: ${url}` }, 599)
  })
}

const requests = (fetchSpy) => fetchSpy.mock.calls.map(([url, options]) => `${options?.method ?? 'GET'} ${url}`)
const statRequests = (fetchSpy) => requests(fetchSpy).filter((r) => r.includes('/statistics/'))

function LocationProbe() {
  const { pathname, search } = useLocation()
  return <span data-testid="location">{pathname + search}</span>
}
function NavigateProbe() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate(`${PAGE}?week=${NEXT_WEEK}`)}>
      jump to next week
    </button>
  )
}
const currentAddress = () => screen.getByTestId('location').textContent

function renderAt(path, api) {
  setToken('good')
  const fetchSpy = mockApi(api)
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
        <LocationProbe />
        <NavigateProbe />
      </AuthProvider>
    </MemoryRouter>,
  )
  return { fetchSpy, view }
}

async function renderPage(path = PAGE, api) {
  const rendered = renderAt(path, api)
  await screen.findByRole('heading', { name: 'Zeynep Yılmaz' })
  await screen.findByRole('list', { name: 'Statistics by development area' })
  return rendered
}

const areaList = () => screen.getByRole('list', { name: 'Statistics by development area' })
const areaRows = () =>
  within(areaList())
    .getAllByRole('listitem')
    .map((li) => [li.querySelector('.stat-label').textContent, li.querySelector('.stat-value').textContent])
const weekHeading = () => screen.getByRole('heading', { level: 3, name: /–/ })

// To hold an answer by hand and let it go
function gate() {
  let release
  const promise = new Promise((resolve) => {
    release = resolve
  })
  return { promise, release }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
})

test('shows the total and every development area in the fixed order', async () => {
  await renderPage()

  expect(screen.getByRole('heading', { level: 1, name: 'Weekly statistics' })).toBeTruthy()
  expect(screen.getByText('All areas').parentElement.querySelector('.stat-value').textContent).toBe('5 / 10, 50%')
  expect(areaRows()).toEqual([
    ['Motor', '1 / 2, 50%'],
    ['Language', '3 / 4, 75%'],
    ['Cognitive', '0 / 3, 0%'],
    ['Social-emotional', 'No tasks this week'],
    ['Self-care', '1 / 1, 100%'],
  ])
})

test('an area with no tasks says so instead of showing 0%', async () => {
  await renderPage()
  const rows = within(areaList()).getAllByRole('listitem')
  expect(rows[3].textContent).toContain('No tasks this week')
  expect(rows[3].textContent).not.toContain('%')
})

test('the bars are decoration only and have the right widths; no bar without tasks', async () => {
  const { view } = await renderPage(PAGE, {
    routes: {
      [`GET ${API}`]: () => jsonResponse({ statistics: statistics(THIS_WEEK, { motor: [1, 2], language: [1, 1], cognitive: [0, 3], 'self-care': [1, 3] }) }),
    },
  })
  const bars = [...view.container.querySelectorAll('.stat-bar')]
  expect(bars.every((bar) => bar.getAttribute('aria-hidden') === 'true')).toBe(true)
  // the total + the area with 4 tasks; an area without tasks has no bar
  expect(bars.map((bar) => bar.firstChild.style.width)).toEqual(['33%', '50%', '100%', '0%', '33%'])
})

test('the first load sends no weekStart', async () => {
  const { fetchSpy } = await renderPage()
  expect(statRequests(fetchSpy)).toEqual([`GET ${API}`])
})

test('a valid ?week= is sent to the API and an invalid one is ignored', async () => {
  const good = await renderPage(`${PAGE}?week=${LAST_WEEK}`, {
    routes: { [`GET ${API}?weekStart=${LAST_WEEK}`]: () => jsonResponse({ statistics: statistics(LAST_WEEK, { motor: [1, 1] }) }) },
  })
  expect(statRequests(good.fetchSpy)).toEqual([`GET ${API}?weekStart=${LAST_WEEK}`])
  cleanup()
  vi.restoreAllMocks()

  const bad = await renderPage(`${PAGE}?week=2026-02-30`)
  expect(statRequests(bad.fetchSpy)).toEqual([`GET ${API}`])
})

test('previous week, next week and This week move through the weeks', async () => {
  const user = userEvent.setup()
  const { fetchSpy } = await renderPage(PAGE, {
    routes: {
      [`GET ${API}?weekStart=${LAST_WEEK}`]: () => jsonResponse({ statistics: statistics(LAST_WEEK, { motor: [1, 4], language: [1, 1] }) }),
      [`GET ${API}?weekStart=${THIS_WEEK}`]: () => jsonResponse({ statistics: BUSY_WEEK }),
      [`GET ${API}?weekStart=${NEXT_WEEK}`]: () => jsonResponse({ statistics: statistics(NEXT_WEEK) }),
    },
  })
  expect(screen.getByRole('button', { name: 'This week' }).disabled).toBe(true)

  await user.click(screen.getByRole('button', { name: '‹ Previous week' }))
  await screen.findByText('2 / 5, 40%', { selector: '.stat-value' })
  expect(currentAddress()).toBe(`${PAGE}?week=${LAST_WEEK}`)
  expect(screen.getByRole('button', { name: 'This week' }).disabled).toBe(false)

  await user.click(screen.getByRole('button', { name: 'This week' }))
  await waitFor(() => expect(currentAddress()).toBe(PAGE))
  await screen.findByText('5 / 10, 50%', { selector: '.stat-value' })

  await user.click(screen.getByRole('button', { name: 'Next week ›' }))
  await waitFor(() => expect(currentAddress()).toBe(`${PAGE}?week=${NEXT_WEEK}`))
  await screen.findAllByText('No tasks this week')

  expect(statRequests(fetchSpy)).toEqual([
    `GET ${API}`,
    `GET ${API}?weekStart=${LAST_WEEK}`,
    `GET ${API}`,
    `GET ${API}?weekStart=${NEXT_WEEK}`,
  ])
})

test('the previous week\'s numbers are not shown while the new week loads, and focus moves to the week heading', async () => {
  const user = userEvent.setup()
  const slow = gate()
  await renderPage(PAGE, {
    routes: {
      [`GET ${API}?weekStart=${LAST_WEEK}`]: async () => {
        await slow.promise
        return jsonResponse({ statistics: statistics(LAST_WEEK, { motor: [2, 5], language: [1, 1] }) })
      },
    },
  })

  await user.click(screen.getByRole('button', { name: '‹ Previous week' }))
  expect(screen.queryByText('5 / 10, 50%')).toBeNull()
  expect(screen.queryByRole('list', { name: 'Statistics by development area' })).toBeNull()

  await act(async () => slow.release())
  await screen.findByText('3 / 6, 50%', { selector: '.stat-value' })
  await waitFor(() => expect(document.activeElement).toBe(weekHeading()))
})

test('an answer for a week the user already left is ignored', async () => {
  const user = userEvent.setup()
  const slow = gate()
  await renderPage(PAGE, {
    routes: {
      [`GET ${API}?weekStart=${LAST_WEEK}`]: async () => {
        await slow.promise
        return jsonResponse({ statistics: statistics(LAST_WEEK, { motor: [2, 5], language: [1, 1] }) })
      },
      [`GET ${API}?weekStart=${NEXT_WEEK}`]: () => jsonResponse({ statistics: statistics(NEXT_WEEK, { language: [1, 3] }) }),
    },
  })
  await user.click(screen.getByRole('button', { name: '‹ Previous week' }))
  await user.click(screen.getByRole('button', { name: 'jump to next week' }))
  await screen.findAllByText('1 / 3, 33%', { selector: '.stat-value' })

  await act(async () => slow.release())
  expect(screen.queryByText('3 / 6, 50%')).toBeNull()
  expect(screen.getAllByText('1 / 3, 33%', { selector: '.stat-value' }).length).toBeGreaterThan(0)
})

test('the Back to home link goes to the home page of the role', async () => {
  await renderPage()
  expect(screen.getByRole('link', { name: 'Back to home' }).getAttribute('href')).toBe('/parent')
  cleanup()
  vi.restoreAllMocks()

  renderAt('/specialist/children/2/statistics', { role: 'specialist' })
  await screen.findByRole('list', { name: 'Statistics by development area' })
  expect(screen.getByRole('link', { name: 'Back to home' }).getAttribute('href')).toBe('/specialist')
})

test('a child cannot open the page and no statistics request is sent', async () => {
  const { fetchSpy } = renderAt(PAGE, { role: 'child' })
  await waitFor(() => expect(currentAddress()).toBe('/child'))
  expect(statRequests(fetchSpy)).toEqual([])
})

test('an invalid child id shows an error without any statistics request', async () => {
  const { fetchSpy } = renderAt('/parent/children/abc/statistics')
  expect((await screen.findByRole('alert')).textContent).toBeTruthy()
  expect(statRequests(fetchSpy)).toEqual([])
})

test('a child that is not in the list shows an error', async () => {
  renderAt('/parent/children/9/statistics', { routes: { 'GET /api/children/9/statistics/weekly': () => jsonResponse({ statistics: BUSY_WEEK }) } })
  expect((await screen.findByRole('alert')).textContent).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Back to home' })).toBeTruthy()
})

test('a 403 from the API shows the message from the server', async () => {
  renderAt(PAGE, { routes: { [`GET ${API}`]: () => jsonResponse({ error: 'Forbidden' }, 403) } })
  expect((await screen.findByRole('alert')).textContent).toBe('Forbidden')
  expect(screen.getByRole('link', { name: 'Back to home' })).toBeTruthy()
})

test('an unreachable server shows an error', async () => {
  renderAt(PAGE, { routes: { [`GET ${API}`]: () => Promise.reject(new TypeError('Failed to fetch')) } })
  expect(await screen.findByRole('alert')).toBeTruthy()
})

test.each([
  ['an empty object', {}],
  ['a total with done greater than count', { ...BUSY_WEEK, total: { done: 9, count: 2, rate: 100 } }],
  ['a missing byArea', { ...BUSY_WEEK, byArea: undefined }],
])('%s from the API is shown as an unexpected response', async (_name, body) => {
  renderAt(PAGE, { routes: { [`GET ${API}`]: () => jsonResponse({ statistics: body }) } })
  expect((await screen.findByRole('alert')).textContent).toBe('Unexpected response from the server')
})

test('an answer that is not wrapped in "statistics" is shown as an unexpected response', async () => {
  renderAt(PAGE, { routes: { [`GET ${API}`]: () => jsonResponse(BUSY_WEEK) } })
  expect((await screen.findByRole('alert')).textContent).toBe('Unexpected response from the server')
})

test('the child name is shown as text and never interpreted as HTML', async () => {
  const name = '<img src=x onerror=alert(1)>'
  const { view } = renderAt(PAGE, { children: [{ id: 2, name }] })
  expect(await screen.findByRole('heading', { level: 2, name })).toBeTruthy()
  expect(view.container.querySelector('img')).toBeNull()
})

test('every request the page sends is a GET', async () => {
  const user = userEvent.setup()
  const { fetchSpy } = await renderPage(PAGE, {
    routes: { [`GET ${API}?weekStart=${LAST_WEEK}`]: () => jsonResponse({ statistics: statistics(LAST_WEEK) }) },
  })
  await user.click(screen.getByRole('button', { name: '‹ Previous week' }))
  await screen.findAllByText('No tasks this week')
  expect(fetchSpy.mock.calls.every(([, options]) => (options?.method ?? 'GET') === 'GET')).toBe(true)
})
