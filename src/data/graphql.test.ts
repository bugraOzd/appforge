import { describe, expect, it, vi } from 'vitest'
import { createGraphqlLoader, rowsFromResult } from './graphql.ts'

const source = {
  type: 'graphql' as const,
  url: 'http://localhost:4000/graphql',
  query: '{ earthquakes { id mag } }',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

describe('rowsFromResult', () => {
  it('takes the rows from the first field', () => {
    expect(rowsFromResult({ earthquakes: [{ id: 'a', mag: 1.5 }] })).toEqual([
      { id: 'a', mag: 1.5 },
    ])
  })

  it.each([[null], [{}]])('rejects a result without data: %j', (data) => {
    expect(() => rowsFromResult(data)).toThrow('The GraphQL query returned no data.')
  })

  it.each([[{ quakes: 5 }], [{ quakes: [{ nested: { a: 1 } }] }]])(
    'rejects a field that is not a list of flat rows: %j',
    (data) => {
      expect(() => rowsFromResult(data)).toThrow(
        'The GraphQL field "quakes" must be a list of flat objects',
      )
    },
  )
})

describe('createGraphqlLoader', () => {
  it('posts the query and returns the rows', async () => {
    const fetchFn = vi.fn(async () => json({ data: { earthquakes: [{ id: 'a', mag: 2 }] } }))
    const rows = await createGraphqlLoader(fetchFn, '/')(source)
    expect(rows).toEqual([{ id: 'a', mag: 2 }])
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('http://localhost:4000/graphql')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toMatchObject({
      query: expect.stringContaining('earthquakes'),
    })
  })

  it('says when the server cannot be reached', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(createGraphqlLoader(fetchFn, '/')(source)).rejects.toThrow(
      'Could not reach http://localhost:4000/graphql (',
    )
  })

  it('passes on the errors the server reports', async () => {
    const fetchFn = vi.fn(async () =>
      json({ errors: [{ message: 'Cannot query field "magnitude" on type "Earthquake".' }] }),
    )
    await expect(createGraphqlLoader(fetchFn, '/')(source)).rejects.toThrow(
      'The GraphQL server at http://localhost:4000/graphql reported: Cannot query field "magnitude" on type "Earthquake".',
    )
  })

  it('resolves a relative URL against the app base', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => json({ data: { rows: [] } }))
    await createGraphqlLoader(fetchFn, '/appforge/')({ ...source, url: '/graphql' })
    expect(fetchFn.mock.calls[0]?.[0]).toBe('/appforge/graphql')
  })
})
