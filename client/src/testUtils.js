// Fetch helpers shared by the tests

export const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

// For a fetch mock: makes a new Response for every request (a Response's body can be read
// only once). /api/children, which the parent and specialist home pages ask for, returns an
// empty list; every other request gets the given answer.
// Usage: vi.spyOn(globalThis, 'fetch').mockImplementation(respondWith({ user }))
export const respondWith = (body, status = 200) => async (url) =>
  url === '/api/children' ? jsonResponse({ children: [] }) : jsonResponse(body, status)
