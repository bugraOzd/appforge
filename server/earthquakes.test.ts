// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createYoga } from 'graphql-yoga'
import { describe, expect, it } from 'vitest'
import { createCsvLoader } from '../src/data/csv.ts'
import { createGraphqlLoader } from '../src/data/graphql.ts'
import { parseCsv } from '../src/data/parseCsv.ts'
import type { Row } from '../src/schema/index.ts'
import { ALL_FIELDS_QUERY, checkRows, createEarthquakeSchema } from './earthquakes.ts'
import { growRows } from './synthetic.ts'

const csvText = readFileSync(new URL('../public/data/earthquakes.csv', import.meta.url), 'utf8')
const sample = parseCsv(csvText)

/** Runs the server in-process: yoga.fetch handles a request without a network. */
function serve(rows: readonly Row[]) {
  const yoga = createYoga({ schema: createEarthquakeSchema(rows), logging: false })
  const fetchFn: typeof fetch = async (input, init) => yoga.fetch(new Request(input, init))
  const query = async (text: string) => {
    const response = await fetchFn('http://local/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: text }),
    })
    return (await response.json()) as {
      data?: { earthquakes: Row[] }
      errors?: { message: string }[]
    }
  }
  return { fetchFn, query }
}

describe('earthquake GraphQL server', () => {
  const server = serve(sample)

  it('serves every row of the snapshot in file order', async () => {
    const { data } = await server.query('{ earthquakes { id } }')
    expect(data?.earthquakes.map((row) => row['id'])).toEqual(sample.map((row) => row['id']))
  })

  it('filters by magnitude type and range, and limits', async () => {
    const { data } = await server.query(
      '{ earthquakes(filter: { magType: "mww", minMag: 5, maxMag: 6 }, limit: 3) { magType mag } }',
    )
    const expected = sample
      .filter(
        (row) => row['magType'] === 'mww' && Number(row['mag']) >= 5 && Number(row['mag']) <= 6,
      )
      .slice(0, 3)
      .map((row) => ({ magType: row['magType'], mag: row['mag'] }))
    expect(expected).toHaveLength(3)
    expect(data?.earthquakes).toEqual(expected)
  })

  it('reports bad requests as GraphQL errors', async () => {
    const unknown = await server.query('{ earthquakes { magnitude } }')
    expect(unknown.errors?.[0]?.message).toMatch(
      /^Cannot query field "magnitude" on type "Earthquake"\. Did you mean/,
    )
    const badType = await server.query('{ earthquakes(limit: "ten") { id } }')
    expect(badType.errors?.[0]?.message).toMatch(/^Int cannot represent non-integer value: "ten"/)
  })

  it('treats a negative limit as 0', async () => {
    const { data } = await server.query('{ earthquakes(limit: -1) { id } }')
    expect(data?.earthquakes).toEqual([])
  })

  it('gives the same rows as the CSV file, so the source does not matter', async () => {
    const source = {
      type: 'graphql' as const,
      url: 'http://local/graphql',
      query: ALL_FIELDS_QUERY,
    }
    const viaGraphql = await createGraphqlLoader(server.fetchFn, '/')(source)
    const viaCsv = await createCsvLoader(
      async () => new Response(csvText),
      '/',
    )({
      type: 'csv',
      url: '/data/earthquakes.csv',
    })
    expect(viaGraphql).toHaveLength(2394)
    expect(viaGraphql).toEqual(viaCsv)
  })
})

describe('checkRows', () => {
  it('names the first value that does not fit its column type', () => {
    expect(() => checkRows([{ time: 't', id: 'a', nst: 1.5 }])).toThrow(
      'Data row 1: column "nst" should be Int but is 1.5.',
    )
    expect(() => checkRows([{ id: 7 }])).toThrow(
      'Data row 1: column "id" should be String but is 7.',
    )
  })
})

describe('growRows', () => {
  it('repeats the sample with unique ids and earlier times', () => {
    const rows = growRows(sample, 5000)
    expect(rows).toHaveLength(5000)
    expect(new Set(rows.map((row) => row['id'])).size).toBe(5000)
    expect(rows.slice(0, sample.length)).toEqual(sample)
    const copy = rows[sample.length]!
    expect(copy['mag']).toBe(sample[0]!['mag'])
    expect(Date.parse(String(copy['time']))).toBeLessThan(Date.parse(String(sample[0]!['time'])))
    expect(() => checkRows(rows)).not.toThrow()
  })

  it('cuts the sample when fewer rows are asked for', () => {
    expect(growRows(sample, 10)).toEqual(sample.slice(0, 10))
  })
})
