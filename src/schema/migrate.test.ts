import { describe, expect, it } from 'vitest'
import { migrate } from './migrate.ts'

describe('migrate', () => {
  it('passes a current (version 4) document through unchanged', () => {
    const doc = { version: 4, datasets: [] }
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
        version: 4,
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
      document: { version: 4, datasets: [{ id: 'a' }, 'odd'] },
    })
    expect(migrate({ version: 1 })).toEqual({ ok: true, document: { version: 4 } })
  })

  it('upgrades a version 2 document with every source kept as it was', () => {
    const datasets = [
      { id: 'a', source: { type: 'csv', url: '/a.csv' } },
      { id: 'b', source: { type: 'graphql', url: '/graphql', query: '{ rows { x } }' } },
    ]
    expect(migrate({ version: 2, datasets })).toEqual({
      ok: true,
      document: { version: 4, datasets },
    })
  })

  it('turns a version 3 filter slot and filterField into a filters entry', () => {
    const doc = {
      version: 3,
      widgets: [
        {
          id: 'table',
          type: 'table',
          props: { dataset: 'q', columns: [], filterField: 'magType' },
          reads: { filter: 'type' },
          writes: { selectedRow: 'row' },
        },
        { id: 'chart', type: 'chart', props: { dataset: 'q' }, reads: { filter: 'magType' } },
        { id: 'filter', type: 'filter', props: { field: 'magType' }, writes: { value: 'magType' } },
        'odd',
      ],
    }
    expect(migrate(doc)).toEqual({
      ok: true,
      document: {
        version: 4,
        widgets: [
          {
            id: 'table',
            type: 'table',
            props: { dataset: 'q', columns: [] },
            writes: { selectedRow: 'row' },
            filters: [{ variable: 'type', field: 'magType', op: 'equals' }],
          },
          {
            id: 'chart',
            type: 'chart',
            props: { dataset: 'q' },
            filters: [{ variable: 'magType', field: 'magType', op: 'equals' }],
          },
          {
            id: 'filter',
            type: 'filter',
            props: { field: 'magType' },
            writes: { value: 'magType' },
          },
          'odd',
        ],
      },
    })
    expect(doc.widgets[0]).toHaveProperty('reads.filter', 'type')
  })

  it.each([7, 0, '1'])('rejects the unknown version %j with a clear message', (version) => {
    expect(migrate({ version })).toEqual({
      ok: false,
      message: `Unsupported document version ${JSON.stringify(version)}. This app supports versions 1 to 4.`,
    })
  })

  it('rejects a document without a version', () => {
    expect(migrate({})).toEqual({ ok: false, message: 'The document has no "version" field.' })
  })

  it.each([null, [], 'text', 1])('rejects non-object input %j', (input) => {
    expect(migrate(input)).toEqual({ ok: false, message: 'The document must be a JSON object.' })
  })
})
