import { z } from 'zod'
import { describe, expect, it } from 'vitest'
import type { AppDocument } from './document.ts'
import { humanize } from './plain.ts'
import { validateDocument } from './validate.ts'
import type { WidgetContracts } from './widgetContract.ts'

const contracts: WidgetContracts = {
  filter: {
    label: 'Filter',
    propsSchema: z.object({ dataset: z.string(), field: z.string() }),
    reads: {},
    writes: { value: 'string' },
  },
  table: {
    label: 'Table',
    propsSchema: z.object({ dataset: z.string(), columns: z.array(z.string()) }),
    reads: {},
    writes: { selectedRow: 'row' },
    filterable: true,
  },
  detail: {
    label: 'Detail',
    propsSchema: z.object({ fields: z.array(z.string()) }),
    reads: { row: 'row' },
    writes: {},
  },
}

function validDocument(): AppDocument {
  return {
    version: 4,
    datasets: [{ id: 'earthquakes', source: { type: 'csv', url: '/data/earthquakes.csv' } }],
    variables: [
      { id: 'magType', type: 'string', default: null },
      { id: 'selectedQuake', type: 'row', default: null },
      { id: 'types', type: 'list', default: ['ml'] },
      { id: 'magRange', type: 'range', default: { from: 2, to: null } },
    ],
    layout: [
      { i: 'w1', x: 0, y: 0, w: 3, h: 4 },
      { i: 'w2', x: 3, y: 0, w: 6, h: 6 },
      { i: 'w3', x: 9, y: 0, w: 3, h: 6 },
    ],
    widgets: [
      {
        id: 'w1',
        type: 'filter',
        props: { dataset: 'earthquakes', field: 'magType' },
        writes: { value: 'magType' },
      },
      {
        id: 'w2',
        type: 'table',
        props: { dataset: 'earthquakes', columns: ['time', 'mag'] },
        writes: { selectedRow: 'selectedQuake' },
        filters: [
          { variable: 'magType', field: 'magType', op: 'equals' },
          { variable: 'types', field: 'type', op: 'in' },
          { variable: 'magRange', field: 'mag', op: 'between' },
          { variable: 'magType', field: '*', op: 'contains' },
        ],
      },
      { id: 'w3', type: 'detail', props: { fields: ['mag'] }, reads: { row: 'selectedQuake' } },
    ],
  }
}

function errorsFor(input: unknown) {
  const result = validateDocument(input, contracts)
  if (result.ok) throw new Error('Expected the document to be invalid')
  return result.errors
}

describe('humanize', () => {
  it('turns camelCase keys into words', () => {
    expect(humanize('filterField')).toBe('Filter field')
    expect(humanize('dataset')).toBe('Dataset')
  })
})

describe('validateDocument', () => {
  it('accepts a valid document', () => {
    const doc = validDocument()
    expect(validateDocument(doc, contracts)).toEqual({ ok: true, document: doc })
  })

  it('rejects an unsupported version', () => {
    expect(errorsFor({ ...validDocument(), version: 5 })).toEqual([
      {
        path: 'version',
        message: 'Unsupported document version 5. This app supports versions 1 to 4.',
      },
    ])
  })

  it('reports structural errors with their paths', () => {
    const doc = validDocument() as unknown as Record<string, unknown>
    delete doc['datasets']
    const errors = errorsFor({ ...doc, layout: [{ i: 'w1', x: -1, y: 0, w: 0, h: 1 }] })
    expect(errors.map((e) => e.path)).toEqual(['datasets', 'layout.0.x', 'layout.0.w'])
  })

  it('rejects a variable default that does not match its type', () => {
    const doc = validDocument()
    doc.variables[0] = { id: 'magType', type: 'string', default: { mag: 1 } }
    expect(errorsFor(doc)).toEqual([
      {
        path: 'variables.0.default',
        message: 'Variable 1: the default value does not match the variable type "string".',
      },
    ])
  })

  it('rejects list and range defaults of the wrong shape', () => {
    const doc = validDocument()
    doc.variables[2] = { id: 'types', type: 'list', default: 'ml' }
    doc.variables[3] = { id: 'magRange', type: 'range', default: ['a'] }
    expect(errorsFor(doc).map((error) => error.path)).toEqual([
      'variables.2.default',
      'variables.3.default',
    ])
  })

  it('reports filters with a missing or mismatched variable, an empty column or a misused *', () => {
    const doc = validDocument()
    doc.widgets[1]!.filters = [
      { variable: 'nope', field: 'mag', op: 'equals' },
      { variable: 'magType', field: 'mag', op: 'between' },
      { variable: 'types', field: '', op: 'in' },
      { variable: 'magType', field: '*', op: 'equals' },
    ]
    expect(errorsFor(doc)).toEqual([
      {
        path: 'widgets.1.filters.0.variable',
        message: 'Table "w2": filter 1 uses the variable "nope", which does not exist.',
        widgetId: 'w2',
      },
      {
        path: 'widgets.1.filters.1.variable',
        message:
          'Table "w2": filter 2 ("between") needs a variable that holds a range, but "magType" holds text.',
        widgetId: 'w2',
      },
      {
        path: 'widgets.1.filters.2.field',
        message: 'Table "w2": filter 3 has no column chosen.',
        widgetId: 'w2',
      },
      {
        path: 'widgets.1.filters.3.field',
        message: 'Table "w2": filter 4 can only search every column with "contains".',
        widgetId: 'w2',
      },
    ])
  })

  it('rejects filters on a widget that cannot filter', () => {
    const doc = validDocument()
    doc.widgets[2]!.filters = [{ variable: 'magType', field: 'mag', op: 'equals' }]
    expect(errorsFor(doc)).toEqual([
      {
        path: 'widgets.2.filters',
        message: 'Detail "w3": this kind of widget cannot have filters.',
        widgetId: 'w3',
      },
    ])
  })

  it('reports duplicate ids', () => {
    const doc = validDocument()
    doc.widgets.push({ ...doc.widgets[2]!, props: { fields: [] } })
    doc.variables.push({ id: 'magType', type: 'string', default: null })
    doc.datasets.push({ id: 'earthquakes', source: { type: 'csv', url: '/other.csv' } })
    doc.layout.push({ i: 'w1', x: 0, y: 10, w: 1, h: 1 })
    expect(errorsFor(doc)).toEqual(
      expect.arrayContaining([
        { path: 'datasets', message: 'Two datasets share the id "earthquakes".' },
        { path: 'variables', message: 'Two variables share the name "magType".' },
        { path: 'widgets', message: 'Two widgets share the id "w3".' },
        { path: 'layout', message: 'The widget "w1" has more than one place on the canvas.' },
      ]),
    )
  })

  it('reports dangling dataset, variable and layout references', () => {
    const doc = validDocument()
    doc.widgets[1] = {
      ...doc.widgets[1]!,
      props: { dataset: 'missing', columns: [] },
    }
    doc.widgets[2] = { ...doc.widgets[2]!, reads: { row: 'nope' } }
    doc.layout.push({ i: 'ghost', x: 0, y: 10, w: 1, h: 1 })
    expect(errorsFor(doc)).toEqual([
      {
        path: 'widgets.1.props.dataset',
        message: 'Table "w2": the dataset "missing" does not exist.',
        widgetId: 'w2',
      },
      {
        path: 'widgets.2.reads.row',
        message: 'Detail "w3": the "Row" input uses the variable "nope", which does not exist.',
        widgetId: 'w3',
      },
      {
        path: 'layout.3.i',
        message: 'A canvas position refers to the widget "ghost", which does not exist.',
      },
    ])
  })

  it('reports a widget without a layout entry', () => {
    const doc = validDocument()
    doc.layout = doc.layout.filter((item) => item.i !== 'w3')
    expect(errorsFor(doc)).toEqual([
      {
        path: 'widgets.2',
        message: 'Detail "w3": it has no place on the canvas.',
        widgetId: 'w3',
      },
    ])
  })

  it('reports unknown widget types and slots', () => {
    const doc = validDocument()
    doc.widgets[0] = { ...doc.widgets[0]!, type: 'map' }
    doc.widgets[2] = { ...doc.widgets[2]!, reads: { selection: 'selectedQuake' } }
    expect(errorsFor(doc)).toEqual([
      {
        path: 'widgets.0.type',
        message: 'Widget "w1": the widget type "map" is not known.',
        widgetId: 'w1',
      },
      {
        path: 'widgets.2.reads.selection',
        message: 'Detail "w3": there is no input called "selection".',
        widgetId: 'w3',
      },
    ])
  })

  it('does not treat inherited object keys as widget types or slots', () => {
    const doc = validDocument()
    doc.widgets[0] = { ...doc.widgets[0]!, type: 'toString' }
    doc.widgets[2] = { ...doc.widgets[2]!, reads: { constructor: 'selectedQuake' } }
    expect(errorsFor(doc).map((e) => e.path)).toEqual([
      'widgets.0.type',
      'widgets.2.reads.constructor',
    ])
  })

  it('reports a slot bound to a variable of the wrong type', () => {
    const doc = validDocument()
    doc.widgets[2] = { ...doc.widgets[2]!, reads: { row: 'magType' } }
    expect(errorsFor(doc)).toEqual([
      {
        path: 'widgets.2.reads.row',
        message:
          'Detail "w3": the "Row" input needs a variable that holds a row, but "magType" holds text.',
        widgetId: 'w3',
      },
    ])
  })

  it('validates widget props with the contract props schema', () => {
    const doc = validDocument()
    doc.widgets[1] = { ...doc.widgets[1]!, props: { dataset: 'earthquakes', columns: 'time' } }
    expect(errorsFor(doc)).toEqual([
      {
        path: 'widgets.1.props.columns',
        message: 'Table "w2": the setting "Columns" should be a list.',
        widgetId: 'w2',
      },
    ])
  })

  it('describes missing settings, bad choices and unknown entries in plain language', () => {
    const doc = validDocument()
    doc.widgets[1] = { ...doc.widgets[1]!, props: { dataset: '', columns: [] } }
    doc.widgets[0] = { ...doc.widgets[0]!, props: { dataset: 'earthquakes' } }
    const strict: WidgetContracts = {
      ...contracts,
      detail: {
        label: 'Detail',
        propsSchema: z
          .object({ fields: z.array(z.string()), mode: z.enum(['list', 'grid']) })
          .strict(),
        reads: { row: 'row' },
        writes: {},
      },
    }
    doc.widgets[2] = { ...doc.widgets[2]!, props: { fields: ['mag'], mode: 'cards', extra: 1 } }
    const result = validateDocument(doc, strict)
    if (result.ok) throw new Error('Expected errors')
    expect(result.errors.map((error) => error.message)).toEqual([
      'Filter "w1": the setting "Field" is missing.',
      'Table "w2": no dataset is chosen.',
      'Detail "w3": the setting "Mode" must be one of "list", "grid".',
      'Detail "w3": unknown entry "extra" in the settings.',
    ])
  })

  it('describes envelope problems by collection and position', () => {
    const doc = validDocument() as unknown as Record<string, unknown>
    doc['datasets'] = [{ id: 'earthquakes' }]
    expect(errorsFor(doc)).toEqual([
      { path: 'datasets.0.source', message: 'Dataset 1: "source" is missing.' },
    ])
  })

  it('returns all reference errors together', () => {
    const doc = validDocument()
    doc.widgets[0] = { ...doc.widgets[0]!, writes: { value: 'missing' } }
    doc.widgets[2] = { ...doc.widgets[2]!, reads: { row: 'alsoMissing' } }
    doc.layout = doc.layout.filter((item) => item.i !== 'w2')
    expect(errorsFor(doc)).toHaveLength(3)
  })

  it('accepts a GraphQL source', () => {
    const doc = validDocument()
    doc.datasets[0]!.source = { type: 'graphql', url: '/graphql', query: '{ quakes { id } }' }
    expect(validateDocument(doc, contracts).ok).toBe(true)
  })

  it.each([
    { type: 'csv', url: '/a.csv', options: { delimiter: ';', decimal: ',', skipLines: 2 } },
    { type: 'csv', url: '/a.csv', options: { encoding: 'windows-1254', dateOrder: 'dmy' } },
    { type: 'csv', url: '/a.csv', options: { delimiter: '\t' } },
    { type: 'file', fileId: 'f1', name: 'transactions.csv' },
    { type: 'json', url: 'https://example.com/items.json' },
    { type: 'json', url: '/items.json', path: 'data.items' },
    { type: 'file', fileId: 'f1', name: 'Pasted data', options: { delimiter: '\t' } },
  ])('accepts the source %j', (source) => {
    const doc = { ...validDocument(), datasets: [{ id: 'earthquakes', source }] }
    expect(validateDocument(doc, contracts).ok).toBe(true)
  })

  it.each([
    [
      { type: 'ftp', url: 'x' },
      'source.type',
      '"source.type" must be one of "csv", "file", "json", "graphql".',
    ],
    [{ type: 'graphql', url: 'x' }, 'source.query', '"source.query" is missing.'],
    [{ type: 'csv', url: '' }, 'source.url', '"source.url" must not be empty.'],
    [{ type: 'csv', url: 'x', query: 'q' }, 'source', 'unknown entry "query" in "source".'],
    [{ type: 'file', name: 'a.csv' }, 'source.fileId', '"source.fileId" is missing.'],
    [
      { type: 'csv', url: 'x', options: { skipLines: -1 } },
      'source.options.skipLines',
      '"source.options.skipLines" must be at least 0.',
    ],
    [
      { type: 'csv', url: 'x', options: { colour: 'red' } },
      'source.options',
      'unknown entry "colour" in "source.options".',
    ],
  ])('explains a bad source %j', (source, path, message) => {
    const doc = { ...validDocument(), datasets: [{ id: 'earthquakes', source }] }
    expect(errorsFor(doc)).toEqual([
      { path: `datasets.0.${path}`, message: `Dataset 1: ${message}` },
    ])
  })

  it('upgrades a version 1 document before checking it', () => {
    const doc = {
      ...validDocument(),
      version: 1,
      datasets: [{ id: 'earthquakes', source: '/q.csv' }],
    }
    const result = validateDocument(doc, contracts)
    expect(result.ok && result.document.datasets).toEqual([
      { id: 'earthquakes', source: { type: 'csv', url: '/q.csv' } },
    ])
  })
})
