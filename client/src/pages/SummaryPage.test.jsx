import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../App.jsx'
import { setToken } from '../api.js'
import { AuthProvider } from '../auth/AuthContext.jsx'
import { jsonResponse } from '../testUtils.js'

const PAGE = '/parent/children/2/summary'
const SPECIALIST_PAGE = '/specialist/children/2/summary'
const API = '/api/children/2/summary'
const weekUrl = (weekStart) => `${API}/weekly?weekStart=${weekStart}`
const ZEYNEP = { id: 2, name: 'Zeynep Yılmaz' }

const SOURCES = [
  { type: 'task', id: 12, title: 'Read 10 pages', date: '2026-11-17' },
  { type: 'event', id: 4, title: 'Swimming class', date: '2026-11-18' },
  { type: 'entry', id: 3, title: 'Reading aloud', date: '2026-11-18' },
]
const summaryOf = (weekStart, extra = {}) => ({
  summary: {
    weekStart,
    weekEnd: '',
    text: 'Zeynep finished one of two tasks this week.\nShe went to a swimming class.',
    aiGenerated: true,
    cached: false,
    generatedAt: '2026-12-08T09:55:00Z',
    sources: SOURCES,
    myRating: null,
    ...extra,
  },
})
const EMPTY_WEEK = { summary: null, message: 'There are no records for this week' }

// Sahte backend. Her anahtar bir isteğe karşılık gelir; beklenmeyen bir istek 599 döner,
// böylece test sessizce geçemez.
function mockApi({ role = 'parent', routes = {} } = {}) {
  const all = {
    'GET /api/auth/me': () => jsonResponse({ user: { id: 1, name: 'Test User', role } }),
    'GET /api/children': () => jsonResponse({ children: [ZEYNEP] }),
    [`GET ${weekUrl('2026-11-16')}`]: () => jsonResponse(summaryOf('2026-11-16')),
    ...routes,
  }
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
    const handler = all[`${options.method ?? 'GET'} ${url}`]
    return handler ? handler(options) : jsonResponse({ error: `Unexpected request: ${url}` }, 599)
  })
}

const requests = (fetchSpy) => fetchSpy.mock.calls.map(([url, options]) => `${options?.method ?? 'GET'} ${url}`)
const posted = (fetchSpy) =>
  fetchSpy.mock.calls.filter(([, options]) => options?.method === 'POST').map(([url, options]) => [url, JSON.parse(options.body)])

// Testte geçerli adresi gösterir
function LocationProbe() {
  const { pathname, search } = useLocation()
  return <span data-testid="location">{pathname + search}</span>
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
      </AuthProvider>
    </MemoryRouter>,
  )
  return { fetchSpy, view }
}

// Varsayılan olarak 16–22 Kasım haftası açılır
async function renderPage(path = `${PAGE}?week=2026-11-16`, api) {
  const rendered = renderAt(path, api)
  await screen.findByRole('heading', { name: 'Zeynep Yılmaz' })
  return rendered
}
const findSummary = () => screen.findByRole('article', { name: 'Summary of the week' })
const weekHeading = (range) => screen.getByRole('heading', { name: range })
const sourceLinks = () =>
  within(screen.getByRole('list', { name: 'Based on these records' }))
    .getAllByRole('link')
    .map((link) => [link.textContent, link.getAttribute('href')])
const ratingButton = (name) => screen.getByRole('button', { name })

// Bugünü sabitler: sadece Date sahte, zamanlayıcılar gerçek kalır (userEvent ve findBy… için)
const setToday = (year, month, day) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(year, month - 1, day, 10, 0))
}

// Cevabı biz istediğimiz anda bırakmak için: release() çağrılana kadar istek bekler
function gate(response) {
  let release
  const promise = new Promise((resolve) => {
    release = resolve
  })
  const handler = vi.fn(async () => {
    await promise
    return response()
  })
  return { handler, release }
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
})

// --- The summary (FR-M8-01, FR-M8-05) ---

test('the parent sees the summary with the AI-generated label, the note and links to its sources', async () => {
  await renderPage()
  const summary = await findSummary()

  expect(weekHeading('16 Nov 2026 – 22 Nov 2026')).toBeTruthy()
  expect(within(summary).getByText('AI-generated')).toBeTruthy()
  expect(summary.querySelector('.summary-text').textContent).toBe(
    'Zeynep finished one of two tasks this week.\nShe went to a swimming class.',
  )
  expect(within(summary).getByText(/It can be wrong and is not a diagnosis/)).toBeTruthy()
  // HLX-119: when the stored summary was written, in the local time zone
  expect(within(summary).getByText('Written on 8 Dec 2026 at 12:55')).toBeTruthy()
  expect(sourceLinks()).toEqual([
    ['Read 10 pages', '/parent/children/2/tasks'],
    // An event opens the schedule at its own week
    ['Swimming class', '/parent/children/2/schedule?week=2026-11-18'],
    ['Reading aloud', '/parent/children/2/entries'],
  ])
  expect(screen.getByRole('list', { name: 'Based on these records' }).textContent).toContain(
    'Calendar event · 18 Nov 2026',
  )
})

test("a linked specialist's source links go to the specialist pages", async () => {
  await renderPage(`${SPECIALIST_PAGE}?week=2026-11-16`, { role: 'specialist' })
  await findSummary()

  expect(sourceLinks().map(([, href]) => href)).toEqual([
    '/specialist/children/2/tasks',
    '/specialist/children/2/schedule?week=2026-11-18',
    '/specialist/children/2/entries',
  ])
})

test('a source link opens the page of that record', async () => {
  const user = userEvent.setup()
  await renderPage(`${PAGE}?week=2026-11-16`, {
    routes: { 'GET /api/children/2/schedule?weekStart=2026-11-18': () => jsonResponse({ weekStart: '2026-11-16', weekEnd: '2026-11-22', events: [] }) },
  })
  await findSummary()

  await user.click(screen.getByRole('link', { name: 'Swimming class' }))

  expect(await screen.findByRole('heading', { name: 'Weekly schedule' })).toBeTruthy()
  expect(currentAddress()).toBe('/parent/children/2/schedule?week=2026-11-18')
})

test('any day in the address asks for the summary of its week, from Monday', async () => {
  const { fetchSpy } = await renderPage(`${PAGE}?week=2026-11-19`)
  await findSummary()

  expect(requests(fetchSpy)).toContain(`GET ${weekUrl('2026-11-16')}`)
  expect(weekHeading('16 Nov 2026 – 22 Nov 2026')).toBeTruthy()
})

test('the summary text is shown as plain text, never as HTML', async () => {
  const { view } = await renderPage(`${PAGE}?week=2026-11-16`, {
    routes: {
      [`GET ${weekUrl('2026-11-16')}`]: () =>
        jsonResponse(
          summaryOf('2026-11-16', {
            text: '<img src=x onerror=alert(1)> <b>bold</b>',
            sources: [{ type: 'task', id: 1, title: '<script>alert(1)</script>', date: '2026-11-17' }],
          }),
        ),
    },
  })
  const summary = await findSummary()

  expect(view.container.querySelector('img')).toBeNull()
  expect(view.container.querySelector('script')).toBeNull()
  expect(summary.querySelector('b')).toBeNull()
  expect(summary.textContent).toContain('<img src=x onerror=alert(1)> <b>bold</b>')
  expect(sourceLinks()[0][0]).toBe('<script>alert(1)</script>')
})

test('a week without records shows the message, without a summary or feedback buttons (FR-M8-09)', async () => {
  await renderPage(`${PAGE}?week=2026-11-16`, {
    routes: { [`GET ${weekUrl('2026-11-16')}`]: () => jsonResponse(EMPTY_WEEK) },
  })

  expect(await screen.findByText('There are no records for this week')).toBeTruthy()
  expect(screen.queryByText('AI-generated')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Helpful' })).toBeNull()
  expect(screen.queryByRole('list', { name: 'Based on these records' })).toBeNull()
})

// --- Feedback (FR-M8-06) ---

test('an earlier rating of the user is shown as chosen', async () => {
  await renderPage(`${PAGE}?week=2026-11-16`, {
    routes: { [`GET ${weekUrl('2026-11-16')}`]: () => jsonResponse(summaryOf('2026-11-16', { myRating: 'incorrect' })) },
  })
  await findSummary()

  expect(ratingButton('Incorrect info').getAttribute('aria-pressed')).toBe('true')
  expect(ratingButton('Helpful').getAttribute('aria-pressed')).toBe('false')
})

test('rating sends the week and the rating, shows it as chosen and thanks the user', async () => {
  const user = userEvent.setup()
  const { fetchSpy } = await renderPage(`${PAGE}?week=2026-11-19`, {
    routes: {
      [`POST ${API}/feedback`]: async () => jsonResponse({ feedback: { weekStart: '2026-11-16', rating: 'helpful' } }),
    },
  })
  await findSummary()

  await user.click(ratingButton('Helpful'))

  expect(await screen.findByText('Thanks for your feedback')).toBeTruthy()
  expect(posted(fetchSpy)).toEqual([[`${API}/feedback`, { weekStart: '2026-11-16', rating: 'helpful' }]])
  expect(ratingButton('Helpful').getAttribute('aria-pressed')).toBe('true')
  expect(ratingButton('Incorrect info').getAttribute('aria-pressed')).toBe('false')
})

test('the user can change their mind', async () => {
  const user = userEvent.setup()
  await renderPage(`${PAGE}?week=2026-11-16`, {
    routes: {
      [`GET ${weekUrl('2026-11-16')}`]: () => jsonResponse(summaryOf('2026-11-16', { myRating: 'helpful' })),
      [`POST ${API}/feedback`]: async (options) =>
        jsonResponse({ feedback: { weekStart: '2026-11-16', rating: JSON.parse(options.body).rating } }),
    },
  })
  await findSummary()

  await user.click(ratingButton('Incorrect info'))

  await waitFor(() => expect(ratingButton('Incorrect info').getAttribute('aria-pressed')).toBe('true'))
  expect(ratingButton('Helpful').getAttribute('aria-pressed')).toBe('false')
})

test('a failed rating shows the error and keeps the earlier choice', async () => {
  const user = userEvent.setup()
  await renderPage(`${PAGE}?week=2026-11-16`, {
    routes: {
      [`GET ${weekUrl('2026-11-16')}`]: () => jsonResponse(summaryOf('2026-11-16', { myRating: 'helpful' })),
      [`POST ${API}/feedback`]: async () => jsonResponse({ error: 'There is no summary for this week' }, 400),
    },
  })
  await findSummary()

  await user.click(ratingButton('Incorrect info'))

  expect((await screen.findByRole('alert')).textContent).toBe('There is no summary for this week')
  expect(ratingButton('Helpful').getAttribute('aria-pressed')).toBe('true')
  expect(screen.queryByText('Thanks for your feedback')).toBeNull()
})

test('while a rating is sent, both buttons are disabled and a second click sends nothing', async () => {
  const user = userEvent.setup()
  const post = gate(() => jsonResponse({ feedback: { weekStart: '2026-11-16', rating: 'helpful' } }))
  await renderPage(`${PAGE}?week=2026-11-16`, { routes: { [`POST ${API}/feedback`]: post.handler } })
  await findSummary()

  await user.click(ratingButton('Helpful'))
  expect(ratingButton('Helpful').disabled).toBe(true)
  expect(ratingButton('Incorrect info').disabled).toBe(true)
  await user.click(ratingButton('Incorrect info'))

  await act(async () => post.release())
  expect(await screen.findByText('Thanks for your feedback')).toBeTruthy()
  expect(post.handler).toHaveBeenCalledTimes(1)
})

test('a rating that finishes after the user moved to another week shows nothing in the new week', async () => {
  const user = userEvent.setup()
  const post = gate(() => jsonResponse({ feedback: { weekStart: '2026-11-16', rating: 'helpful' } }))
  await renderPage(`${PAGE}?week=2026-11-16`, {
    routes: {
      [`POST ${API}/feedback`]: post.handler,
      [`GET ${weekUrl('2026-11-23')}`]: () => jsonResponse(summaryOf('2026-11-23', { text: 'Next week text.' })),
    },
  })
  await findSummary()

  await user.click(ratingButton('Helpful'))
  await user.click(screen.getByRole('button', { name: 'Next week ›' }))
  expect(await screen.findByText('Next week text.')).toBeTruthy()

  await act(async () => post.release())

  expect(post.handler).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Thanks for your feedback')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  // The new week was not rated, and its buttons can be used
  expect(ratingButton('Helpful').getAttribute('aria-pressed')).toBe('false')
  expect(ratingButton('Helpful').disabled).toBe(false)
})

test('a rating that fails after the user moved to another week shows no error there', async () => {
  const user = userEvent.setup()
  const post = gate(() => jsonResponse({ error: 'There is no summary for this week' }, 400))
  await renderPage(`${PAGE}?week=2026-11-16`, {
    routes: {
      [`POST ${API}/feedback`]: post.handler,
      [`GET ${weekUrl('2026-11-23')}`]: () => jsonResponse(summaryOf('2026-11-23', { text: 'Next week text.' })),
    },
  })
  await findSummary()

  await user.click(ratingButton('Helpful'))
  await user.click(screen.getByRole('button', { name: 'Next week ›' }))
  await screen.findByText('Next week text.')

  await act(async () => post.release())

  expect(screen.queryByRole('alert')).toBeNull()
})

// --- Choosing the week ---

test('the week buttons change the week in the address and move the focus to the week heading', async () => {
  const user = userEvent.setup()
  const { fetchSpy } = await renderPage(`${PAGE}?week=2026-11-16`, {
    routes: {
      [`GET ${weekUrl('2026-11-23')}`]: () => jsonResponse(EMPTY_WEEK),
      [`GET ${weekUrl('2026-11-09')}`]: () => jsonResponse(summaryOf('2026-11-09')),
    },
  })
  await findSummary()

  await user.click(screen.getByRole('button', { name: 'Next week ›' }))
  expect(await screen.findByText('There are no records for this week')).toBeTruthy()
  expect(currentAddress()).toBe(`${PAGE}?week=2026-11-23`)
  expect(document.activeElement).toBe(weekHeading('23 Nov 2026 – 29 Nov 2026'))

  await user.click(screen.getByRole('button', { name: '‹ Previous week' }))
  await user.click(screen.getByRole('button', { name: '‹ Previous week' }))
  await findSummary()
  expect(currentAddress()).toBe(`${PAGE}?week=2026-11-09`)
  expect(requests(fetchSpy)).toContain(`GET ${weekUrl('2026-11-09')}`)
})

test("while another week loads, the previous week's summary is never shown", async () => {
  const user = userEvent.setup()
  const next = gate(() => jsonResponse(summaryOf('2026-11-23', { text: 'Next week text.' })))
  await renderPage(`${PAGE}?week=2026-11-16`, { routes: { [`GET ${weekUrl('2026-11-23')}`]: next.handler } })
  await findSummary()

  await user.click(screen.getByRole('button', { name: 'Next week ›' }))

  expect(screen.getByText('Generating the summary…')).toBeTruthy()
  expect(screen.queryByText(/Zeynep finished one of two tasks/)).toBeNull()
  // The week buttons keep working while the summary is generated
  expect(screen.getByRole('button', { name: 'Next week ›' }).disabled).toBe(false)

  await act(async () => next.release())
  expect(await screen.findByText('Next week text.')).toBeTruthy()
})

test('without a week in the address the current week is shown, and This week is disabled', async () => {
  setToday(2026, 11, 18)
  const { fetchSpy } = await renderPage(PAGE)
  await findSummary()

  expect(requests(fetchSpy)).toContain(`GET ${weekUrl('2026-11-16')}`)
  expect(screen.getByRole('button', { name: 'This week' }).disabled).toBe(true)
})

test('an invalid week in the address is ignored and the current week is shown', async () => {
  setToday(2026, 11, 18)
  await renderPage(`${PAGE}?week=last-week`)
  await findSummary()

  expect(weekHeading('16 Nov 2026 – 22 Nov 2026')).toBeTruthy()
})

test('This week goes back to the current week, removes the week from the address and moves the focus', async () => {
  setToday(2026, 11, 18)
  const user = userEvent.setup()
  await renderPage(`${PAGE}?week=2026-11-30`, {
    routes: { [`GET ${weekUrl('2026-11-30')}`]: () => jsonResponse(EMPTY_WEEK) },
  })
  await screen.findByText('There are no records for this week')

  await user.click(screen.getByRole('button', { name: 'This week' }))

  await findSummary()
  expect(currentAddress()).toBe(PAGE)
  expect(document.activeElement).toBe(weekHeading('16 Nov 2026 – 22 Nov 2026'))
  expect(screen.getByRole('button', { name: 'This week' }).disabled).toBe(true)
})

// --- Errors ---

test.each([
  ['the AI is not available', 502, 'The AI summary is not available right now'],
  ['too many requests', 429, 'Too many summary requests, please try again in 15 minutes'],
])('when %s, the message and Try again are shown, and Try again asks again', async (_name, status, message) => {
  const user = userEvent.setup()
  let calls = 0
  const { fetchSpy } = await renderPage(`${PAGE}?week=2026-11-16`, {
    routes: {
      [`GET ${weekUrl('2026-11-16')}`]: () => {
        calls += 1
        return calls === 1 ? jsonResponse({ error: message }, status) : jsonResponse(summaryOf('2026-11-16'))
      },
    },
  })

  expect((await screen.findByRole('alert')).textContent).toBe(message)
  // The rest of the page keeps working
  expect(screen.getByRole('button', { name: 'Next week ›' }).disabled).toBe(false)

  await user.click(screen.getByRole('button', { name: 'Try again' }))

  await findSummary()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(requests(fetchSpy).filter((r) => r === `GET ${weekUrl('2026-11-16')}`)).toHaveLength(2)
})

test.each([
  ['a summary without the AI-generated flag', summaryOf('2026-11-16', { aiGenerated: false })],
  ['a summary without the time it was written', summaryOf('2026-11-16', { generatedAt: undefined })],
  ['a source of an unknown type', summaryOf('2026-11-16', { sources: [{ type: 'file', id: 1, title: 'x', date: '2026-11-17' }] })],
  ['an unknown rating', summaryOf('2026-11-16', { myRating: 'great' })],
  ['no summary and no message', { summary: null }],
])('shows an error for %s instead of crashing', async (_name, body) => {
  await renderPage(`${PAGE}?week=2026-11-16`, { routes: { [`GET ${weekUrl('2026-11-16')}`]: () => jsonResponse(body) } })

  expect((await screen.findByRole('alert')).textContent).toBe('Unexpected response from the server')
})

test('an invalid child id shows "Child not found" and asks for no summary', async () => {
  const { fetchSpy } = renderAt('/parent/children/abc/summary')

  expect((await screen.findByRole('alert')).textContent).toBe('Child not found')
  expect(screen.getByRole('link', { name: 'Back to home' })).toBeTruthy()
  expect(requests(fetchSpy).filter((r) => r.includes('/summary'))).toEqual([])
})

test('a child who opens the summary address is sent to their own home and no summary is asked for (FR-M8-08)', async () => {
  const { fetchSpy } = renderAt(PAGE, { role: 'child' })

  expect(await screen.findByRole('heading', { name: 'Child home' })).toBeTruthy()
  expect(currentAddress()).toBe('/child')
  expect(requests(fetchSpy).filter((r) => r.includes('/summary'))).toEqual([])
})

// --- Links from the home pages ---

test.each([
  ['parent', '/parent', PAGE],
  ['specialist', '/specialist', SPECIALIST_PAGE],
])('the AI summary item on the %s home page opens the summary page of that child', async (role, home, target) => {
  setToday(2026, 11, 18)
  const user = userEvent.setup()
  renderAt(home, { role })
  const modules = await screen.findByRole('navigation', { name: 'Zeynep Yılmaz modules' })

  await user.click(within(modules).getByRole('link', { name: 'AI summary' }))

  expect(await screen.findByRole('heading', { name: 'AI summary' })).toBeTruthy()
  expect(currentAddress()).toBe(target)
})

// --- Back and Forward (UI polish, HLX-123) ---
// The browser's Back and Forward buttons change the address without the week buttons, so the
// page is not told to forget its rating message; the message belongs to one child and week.

const router = {}
function NavigateProbe() {
  const navigate = useNavigate()
  useEffect(() => {
    router.navigate = navigate
  }, [navigate])
  return null
}

function renderWithHistory(routes) {
  setToken('good')
  mockApi({
    routes: {
      [`GET ${weekUrl('2026-11-23')}`]: () => jsonResponse(summaryOf('2026-11-23')),
      ...routes,
    },
  })
  render(
    <MemoryRouter initialEntries={[`${PAGE}?week=2026-11-16`]}>
      <AuthProvider>
        <NavigateProbe />
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
  return (path) => act(() => router.navigate(path))
}

test('the thanks for a rating is not shown under another week opened with Back or Forward', async () => {
  const user = userEvent.setup()
  const goTo = renderWithHistory({
    [`POST ${API}/feedback`]: async () => jsonResponse({ feedback: { weekStart: '2026-11-16', rating: 'helpful' } }),
  })
  await findSummary()
  await user.click(ratingButton('Helpful'))
  expect(await screen.findByText('Thanks for your feedback')).toBeTruthy()

  goTo(`${PAGE}?week=2026-11-23`)
  await screen.findByRole('heading', { name: '23 Nov 2026 – 29 Nov 2026' })
  await findSummary()

  expect(screen.queryByText('Thanks for your feedback')).toBeNull()
  expect(ratingButton('Helpful').disabled).toBe(false)
})

test('a rating that finishes while another week is open leaves the buttons usable when the user comes back', async () => {
  const user = userEvent.setup()
  let respond
  const goTo = renderWithHistory({
    [`POST ${API}/feedback`]: () => new Promise((resolve) => (respond = resolve)),
  })
  await findSummary()
  await user.click(ratingButton('Helpful'))
  expect(ratingButton('Helpful').disabled).toBe(true)

  goTo(`${PAGE}?week=2026-11-23`)
  await screen.findByRole('heading', { name: '23 Nov 2026 – 29 Nov 2026' })
  await findSummary()
  // The other week's buttons can be used while the first rating is still on its way
  expect(ratingButton('Helpful').disabled).toBe(false)
  await act(async () => respond(jsonResponse({ feedback: { weekStart: '2026-11-16', rating: 'helpful' } })))

  goTo(`${PAGE}?week=2026-11-16`)
  await screen.findByRole('heading', { name: '16 Nov 2026 – 22 Nov 2026' })
  await findSummary()
  expect(ratingButton('Helpful').disabled).toBe(false)
  expect(screen.queryByText('Thanks for your feedback')).toBeNull()
})
