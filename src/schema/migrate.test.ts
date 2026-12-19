import { describe, expect, it } from 'vitest'
import { migrate } from './migrate.ts'

describe('migrate', () => {
  it('passes a current (version 3) document through unchanged', () => {
    const doc = { version: 3, datasets: [] }
    expect(migrate(doc)).toEqual({ ok: true, document: doc })
  })

  it('turns version 1 CSV path sources into typed CSV sources', () => {
    const doc = {
      version: 1,
      datasets: [{ id: 'quakes', source: '/data/earthquakes.csv' }],
      widgets: [],
    }
    expect(migrate(doc)).toEqual({
      ok: true,
      document: {
        version: 3,
        datasets: [{ id: 'quakes', source: { type: 'csv', url: '/data/earthquakes.csv' } }],
        widgets: [],
      },
    })
    expect(doc.datasets[0]!.source).toBe('/data/earthquakes.csv')
  })

  it('leaves malformed version 1 parts for validation to report', () => {
    const doc = { version: 1, datasets: [{ id: 'a' }, 'odd'] }
    expect(migrate(doc)).toEqual({
      ok: true,
      document: { version: 3, datasets: [{ id: 'a' }, 'odd'] },
    })
    expect(migrate({ version: 1 })).toEqual({ ok: true, document: { version: 3 } })
  })

  it('upgrades a version 2 document with every source kept as it was', () => {
    const datasets = [
      { id: 'a', source: { type: 'csv', url: '/a.csv' } },
      { id: 'b', source: { type: 'graphql', url: '/graphql', query: '{ rows { x } }' } },
    ]
    expect(migrate({ version: 2, datasets })).toEqual({
      ok: true,
      document: { version: 3, datasets },
    })
  })

  it.each([7, 0, '1'])('rejects the unknown version %j with a clear message', (version) => {
    expect(migrate({ version })).toEqual({
      ok: false,
      message: `Unsupported document version ${JSON.stringify(version)}. This app supports versions 1 to 3.`,
    })
  })

  it('rejects a document without a version', () => {
    expect(migrate({})).toEqual({ ok: false, message: 'The document has no "version" field.' })
  })

  it.each([null, [], 'text', 1])('rejects non-object input %j', (input) => {
    expect(migrate(input)).toEqual({ ok: false, message: 'The document must be a JSON object.' })
  })
})
