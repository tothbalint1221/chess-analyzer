import { expect, test, vi } from 'vitest'
import { ApiError, HttpApiClient } from './HttpApiClient'
import { favoriteKey } from './ProfileApiClient'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

test('posts the move as JSON to the session path', async () => {
  const fetchFn = vi.fn(async () =>
    jsonResponse({ correct: true, expected: 'e7e6', bot_move: 'd2d4', fen: 'fen', done: false }),
  )
  const client = new HttpApiClient('/api', fetchFn)

  const result = await client.playMove('abc', 'e7e6')

  expect(result.bot_move).toBe('d2d4')
  const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
  expect(url).toBe('/api/training/abc/move')
  expect(init.method).toBe('POST')
  expect(JSON.parse(init.body as string)).toEqual({ move: 'e7e6' })
})

test('throws ApiError with the server detail on an error status', async () => {
  const client = new HttpApiClient('/api', async () => jsonResponse({ detail: "No opening 'x'" }, 404))

  const error = await client.startTraining({ opening_id: 'x', line_id: 'y', color: 'white', depth: 1 }).catch((e) => e)

  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({ status: 404, detail: "No opening 'x'" })
})

test('sends a favorite key as one encoded path part and accepts an empty 204 answer', async () => {
  const fetchFn = vi.fn(async () => new Response(null, { status: 204 }))
  const client = new HttpApiClient('/api', fetchFn)

  await expect(client.addFavorite(favoriteKey('variation', 'french-defense', 'Advance/X'))).resolves.toBeUndefined()

  const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
  expect(url).toBe('/api/profile/favorites/variation%3Afrench-defense%3AAdvance%2FX')
  expect(init.method).toBe('PUT')
})
