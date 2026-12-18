import { describe, expect, it } from 'vitest'
import { migrate } from './migrate.ts'

describe('migrate', () => {
  it('passes a current (version 2) document through unchanged', () => {
    const doc = { version: 2, datasets: [] }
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
        version: 2,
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
      document: { version: 2, datasets: [{ id: 'a' }, 'odd'] },
    })
    expect(migrate({ version: 1 })).toEqual({ ok: true, document: { version: 2 } })
  })

  it.each([7, 0, '1'])('rejects the unknown version %j with a clear message', (version) => {
    expect(migrate({ version })).toEqual({
      ok: false,
      message: `Unsupported document version ${JSON.stringify(version)}. This app supports versions 1 to 2.`,
    })
  })

  it('rejects a document without a version', () => {
    expect(migrate({})).toEqual({ ok: false, message: 'The document has no "version" field.' })
  })

  it.each([null, [], 'text', 1])('rejects non-object input %j', (input) => {
    expect(migrate(input)).toEqual({ ok: false, message: 'The document must be a JSON object.' })
  })
})
