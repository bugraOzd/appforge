import { z } from 'zod'
import { describe, expect, it } from 'vitest'
import type { AppDocument } from './document.ts'
import { validateDocument } from './validate.ts'
import type { WidgetContracts } from './widgetContract.ts'

const contracts: WidgetContracts = {
  filter: {
    propsSchema: z.object({ dataset: z.string(), field: z.string() }),
    reads: {},
    writes: { value: 'string' },
  },
  table: {
    propsSchema: z.object({ dataset: z.string(), columns: z.array(z.string()) }),
    reads: { filter: 'string' },
    writes: { selectedRow: 'row' },
  },
  detail: {
    propsSchema: z.object({ fields: z.array(z.string()) }),
    reads: { row: 'row' },
    writes: {},
  },
}

function validDocument(): AppDocument {
  return {
    version: 1,
    datasets: [{ id: 'earthquakes', source: '/data/earthquakes.csv' }],
    variables: [
      { id: 'magType', type: 'string', default: null },
      { id: 'selectedQuake', type: 'row', default: null },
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
        reads: { filter: 'magType' },
        writes: { selectedRow: 'selectedQuake' },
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

describe('validateDocument', () => {
  it('accepts a valid document', () => {
    const doc = validDocument()
    expect(validateDocument(doc, contracts)).toEqual({ ok: true, document: doc })
  })

  it('rejects an unsupported version', () => {
    expect(errorsFor({ ...validDocument(), version: 2 })).toEqual([
      { path: 'version', message: 'Unsupported document version 2. This app supports version 1.' },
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
        message: 'Default value does not match variable type "string"',
      },
    ])
  })

  it('reports duplicate ids', () => {
    const doc = validDocument()
    doc.widgets.push({ ...doc.widgets[2]!, props: { fields: [] } })
    doc.variables.push({ id: 'magType', type: 'string', default: null })
    doc.datasets.push({ id: 'earthquakes', source: '/other.csv' })
    doc.layout.push({ i: 'w1', x: 0, y: 10, w: 1, h: 1 })
    expect(errorsFor(doc)).toEqual(
      expect.arrayContaining([
        { path: 'datasets', message: 'Duplicate dataset id "earthquakes"' },
        { path: 'variables', message: 'Duplicate variable id "magType"' },
        { path: 'widgets', message: 'Duplicate widget id "w3"' },
        { path: 'layout', message: 'Duplicate layout id "w1"' },
      ]),
    )
  })

  it('reports dangling dataset, variable and layout references', () => {
    const doc = validDocument()
    doc.widgets[1] = {
      ...doc.widgets[1]!,
      props: { dataset: 'missing', columns: [] },
      reads: { filter: 'nope' },
    }
    doc.layout.push({ i: 'ghost', x: 0, y: 10, w: 1, h: 1 })
    expect(errorsFor(doc)).toEqual([
      { path: 'widgets.1.props.dataset', message: 'Dataset "missing" does not exist' },
      { path: 'widgets.1.reads.filter', message: 'Variable "nope" does not exist' },
      { path: 'layout.3.i', message: 'Layout entry refers to missing widget "ghost"' },
    ])
  })

  it('reports a widget without a layout entry', () => {
    const doc = validDocument()
    doc.layout = doc.layout.filter((item) => item.i !== 'w3')
    expect(errorsFor(doc)).toEqual([
      { path: 'widgets.2', message: 'Widget "w3" has no layout entry' },
    ])
  })

  it('reports unknown widget types and slots', () => {
    const doc = validDocument()
    doc.widgets[0] = { ...doc.widgets[0]!, type: 'map' }
    doc.widgets[2] = { ...doc.widgets[2]!, reads: { selection: 'selectedQuake' } }
    expect(errorsFor(doc)).toEqual([
      { path: 'widgets.0.type', message: 'Unknown widget type "map"' },
      {
        path: 'widgets.2.reads.selection',
        message: 'Widget type "detail" has no reads slot "selection"',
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
        message: 'Slot "row" needs a row variable, but "magType" is a string variable',
      },
    ])
  })

  it('validates widget props with the contract props schema', () => {
    const doc = validDocument()
    doc.widgets[1] = { ...doc.widgets[1]!, props: { dataset: 'earthquakes', columns: 'time' } }
    const errors = errorsFor(doc)
    expect(errors).toHaveLength(1)
    expect(errors[0]?.path).toBe('widgets.1.props.columns')
  })

  it('returns all reference errors together', () => {
    const doc = validDocument()
    doc.widgets[0] = { ...doc.widgets[0]!, writes: { value: 'missing' } }
    doc.widgets[2] = { ...doc.widgets[2]!, reads: { row: 'alsoMissing' } }
    doc.layout = doc.layout.filter((item) => item.i !== 'w2')
    expect(errorsFor(doc)).toHaveLength(3)
  })
})
