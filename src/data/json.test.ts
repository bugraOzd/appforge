import { describe, expect, it, vi } from 'vitest'
import { createJsonLoader, rowsFromJson, toRow } from './json.ts'

describe('toRow', () => {
  it('keeps plain values and flattens nested objects one level', () => {
    expect(
      toRow({
        id: 1,
        name: 'Ada',
        active: true,
        note: null,
        address: { city: 'London', geo: { lat: 51.5 } },
        tags: ['a', 'b'],
      }),
    ).toEqual({
      id: 1,
      name: 'Ada',
      active: true,
      note: null,
      'address.city': 'London',
      'address.geo': '{"lat":51.5}',
      tags: '["a","b"]',
    })
  })
})

describe('rowsFromJson', () => {
  it('reads a top-level array', () => {
    expect(rowsFromJson([{ a: 1 }, { a: 2 }])).toEqual([{ a: 1 }, { a: 2 }])
  })

  it('follows a dotted path to the array', () => {
    expect(rowsFromJson({ data: { items: [{ a: 1 }] } }, 'data.items')).toEqual([{ a: 1 }])
  })

  it.each([
    [{ data: {} }, 'data.items', 'The JSON response has no "data.items".'],
    [{ data: 5 }, 'data.items', 'The JSON response has no "data.items".'],
    [{ items: [] }, 'data', 'The JSON response has no "data".'],
    [
      { data: { a: 1 } },
      undefined,
      'The JSON response is not a list of rows. Set the path to the list, such as data.items.',
    ],
    [
      { data: 'x' },
      'data',
      '"data" in the JSON response is not a list of rows. Set the path to the list, such as data.items.',
    ],
    [
      [{ a: 1 }, 2],
      undefined,
      'The JSON response must be a list of objects; item 2 is not an object.',
    ],
  ])('explains %j with path %s', (data, path, message) => {
    expect(() => rowsFromJson(data, path)).toThrow(message)
  })
})

describe('createJsonLoader', () => {
  const source = { type: 'json' as const, url: '/api/items', path: 'items' }

  it('fetches the resolved URL and reads its rows', async () => {
    const fetchFn = vi.fn(async () => Response.json({ items: [{ id: 1, owner: { name: 'A' } }] }))
    const rows = await createJsonLoader(fetchFn, '/base/')(source)
    expect(fetchFn).toHaveBeenCalledWith('/base/api/items', {
      headers: { Accept: 'application/json' },
    })
    expect(rows).toEqual([{ id: 1, 'owner.name': 'A' }])
  })

  it('mentions CORS when the URL cannot be reached', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(createJsonLoader(fetchFn, '/')(source)).rejects.toThrow(
      'Could not reach /api/items (Failed to fetch). If the server is running, it may not allow requests from other sites (CORS).',
    )
  })

  it('throws on an HTTP error', async () => {
    const fetchFn = vi.fn(async () => new Response('no', { status: 500 }))
    await expect(createJsonLoader(fetchFn, '/')(source)).rejects.toThrow(
      'Could not load /api/items: HTTP 500',
    )
  })

  it('says when the response is not JSON', async () => {
    const fetchFn = vi.fn(async () => new Response('<html>'))
    await expect(createJsonLoader(fetchFn, '/')(source)).rejects.toThrow(
      '/api/items did not return valid JSON.',
    )
  })
})
