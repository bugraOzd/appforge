import { describe, expect, it } from 'vitest'
import { fixtureDocument } from '../runtime/testFixtures.ts'
import { undo } from './history.ts'
import { registry } from '../runtime/registry.ts'
import { validateDocument, type AppDocument } from '../schema/index.ts'
import {
  addWidget,
  createEditorStore,
  datasetAdded,
  datasetRemoved,
  datasetRenamed,
  documentReplaced,
  emptyDocument,
  slotBound,
  suggestVariableName,
  variableCreated,
  variableDeleted,
  filterAdded,
  filterChanged,
  filterRemoved,
  suggestFilter,
  variableNameProblem,
  layoutChanged,
  modeChanged,
  nextWidgetId,
  widgetDeleted,
  widgetPropsChanged,
  widgetSelected,
} from './store.ts'

const emptyFixture: AppDocument = {
  version: 4,
  datasets: [{ id: 'earthquakes', source: { type: 'csv', url: '/data/earthquakes.csv' } }],
  variables: [],
  layout: [],
  widgets: [],
}

function expectValid(document: AppDocument) {
  const result = validateDocument(document, registry)
  expect(result.ok ? [] : result.errors).toEqual([])
}

describe('editor store', () => {
  it('keeps an already compact layout as it is', () => {
    const store = createEditorStore(fixtureDocument())
    expect(store.getState().document.layout).toEqual(fixtureDocument().layout)
  })

  it('adds widgets with unique ids, default size and the first dataset, and selects them', () => {
    const store = createEditorStore(emptyFixture)
    const first = store.dispatch(addWidget('table'))
    const second = store.dispatch(addWidget('table'))
    const { document, editor } = store.getState()

    expect([first, second]).toEqual(['table1', 'table2'])
    expect(editor.selectedWidgetId).toBe('table2')
    expect(document.widgets[0]).toEqual({
      id: 'table1',
      type: 'table',
      props: { dataset: 'earthquakes', columns: [] },
    })
    expect(document.layout).toEqual([
      { i: 'table1', x: 0, y: 0, w: 6, h: 6 },
      { i: 'table2', x: 0, y: 6, w: 6, h: 6 },
    ])
    expectValid(document)
  })

  it('places a dropped widget at its cell, compacted upward', () => {
    const store = createEditorStore(emptyFixture)
    store.dispatch(addWidget('filter', { x: 4, y: 10 }))
    expect(store.getState().document.layout).toEqual([{ i: 'filter1', x: 4, y: 0, w: 3, h: 2 }])
  })

  it('skips ids already in use', () => {
    expect(nextWidgetId(fixtureDocument(), 'detail')).toBe('detail1')
    const store = createEditorStore(emptyFixture)
    store.dispatch(addWidget('detail'))
    expect(nextWidgetId(store.getState().document, 'detail')).toBe('detail2')
  })

  it('ignores unknown widget types', () => {
    const store = createEditorStore(emptyFixture)
    store.dispatch(addWidget('map'))
    expect(store.getState().document.widgets).toEqual([])
  })

  it('stores layout changes without react-grid-layout extras and ignores unknown items', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(
      layoutChanged([
        { i: 'table', x: 0, y: 13, w: 12, h: 6, moved: false, static: false } as never,
        { i: 'ghost', x: 0, y: 0, w: 1, h: 1 },
      ]),
    )
    const { layout } = store.getState().document
    expect(layout.find((item) => item.i === 'table')).toEqual({
      i: 'table',
      x: 0,
      // Compacted upward to sit right below the 10-row Detail widget.
      y: 10,
      w: 12,
      h: 6,
    })
    expect(layout.map((item) => item.i)).not.toContain('ghost')
    expectValid(store.getState().document)
  })

  it('clamps items that would leave the grid', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(layoutChanged([{ i: 'filter', x: 11, y: 0, w: 3, h: 2 }]))
    const filter = store.getState().document.layout.find((item) => item.i === 'filter')
    expect(filter).toMatchObject({ x: 9, w: 3 })
  })

  it('updates widget props', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(widgetPropsChanged({ id: 'detail', props: { fields: ['place', 'mag'] } }))
    const detail = store.getState().document.widgets.find((widget) => widget.id === 'detail')
    expect(detail?.props).toEqual({ fields: ['place', 'mag'] })
  })

  it('deletes a widget with its layout entry and clears the selection', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(widgetSelected('table'))
    store.dispatch(widgetDeleted('table'))
    const { document, editor } = store.getState()
    expect(document.widgets.map((widget) => widget.id)).not.toContain('table')
    expect(document.layout.map((item) => item.i)).not.toContain('table')
    expect(document.variables).toEqual(fixtureDocument().variables)
    expect(editor.selectedWidgetId).toBeNull()
    expectValid(document)
  })

  it('keeps the selection when another widget is deleted', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(widgetSelected('detail'))
    store.dispatch(widgetDeleted('table'))
    expect(store.getState().editor.selectedWidgetId).toBe('detail')
  })

  it('switches between edit and preview', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(modeChanged('preview'))
    expect(store.getState().editor.mode).toBe('preview')
  })

  it('creates a variable and binds it to a slot in one action', () => {
    const store = createEditorStore(emptyDocument(fixtureDocument().datasets))
    store.dispatch(addWidget('filter'))
    store.dispatch(
      variableCreated({
        id: 'magType',
        type: 'string',
        bindTo: { widgetId: 'filter1', kind: 'writes', slot: 'value' },
      }),
    )
    const { document } = store.getState()
    expect(document.variables).toEqual([{ id: 'magType', type: 'string', default: null }])
    expect(document.widgets[0]?.writes).toEqual({ value: 'magType' })
    expectValid(document)
  })

  it('ignores a variable whose name is taken', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(variableCreated({ id: 'magType', type: 'row' }))
    expect(store.getState().document.variables).toEqual(fixtureDocument().variables)
  })

  it('binds and disconnects slots, dropping empty binding maps', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(slotBound({ widgetId: 'detail', kind: 'reads', slot: 'row', variableId: null }))
    expect(store.getState().document.widgets.find((w) => w.id === 'detail')).not.toHaveProperty(
      'reads',
    )
    store.dispatch(
      slotBound({ widgetId: 'detail', kind: 'reads', slot: 'row', variableId: 'selectedQuake' }),
    )
    expect(store.getState().document.widgets.find((w) => w.id === 'detail')?.reads).toEqual({
      row: 'selectedQuake',
    })
  })

  it('deletes a variable together with every binding to it', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(variableDeleted('magType'))
    const { document } = store.getState()
    expect(document.variables.map((variable) => variable.id)).toEqual(['selectedQuake'])
    const byId = Object.fromEntries(document.widgets.map((widget) => [widget.id, widget]))
    expect(byId.filter).not.toHaveProperty('writes')
    expect(byId.chart).not.toHaveProperty('filters')
    expect(byId.table).not.toHaveProperty('filters')
    expect(byId.table?.writes).toEqual({ selectedRow: 'selectedQuake' })
    expectValid(document)
  })

  it('adds, changes and removes filters, dropping an empty list', () => {
    const store = createEditorStore(fixtureDocument())
    const filters = () => store.getState().document.widgets.find((w) => w.id === 'chart')?.filters
    store.dispatch(
      filterAdded({
        widgetId: 'chart',
        filter: { variable: 'magType', field: '*', op: 'contains' },
      }),
    )
    expect(filters()).toHaveLength(2)
    store.dispatch(
      filterChanged({
        widgetId: 'chart',
        index: 1,
        filter: { variable: 'magType', field: 'place', op: 'contains' },
      }),
    )
    store.dispatch(
      filterChanged({
        widgetId: 'chart',
        index: 5,
        filter: { variable: 'x', field: 'y', op: 'in' },
      }),
    )
    expect(filters()?.[1]).toEqual({ variable: 'magType', field: 'place', op: 'contains' })
    store.dispatch(filterRemoved({ widgetId: 'chart', index: 0 }))
    store.dispatch(filterRemoved({ widgetId: 'chart', index: 0 }))
    expect(store.getState().document.widgets.find((w) => w.id === 'chart')).not.toHaveProperty(
      'filters',
    )
  })

  it('replaces the document and clears the selection', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(widgetSelected('table'))
    store.dispatch(documentReplaced(emptyDocument(fixtureDocument().datasets)))
    expect(store.getState().document).toEqual({
      version: 4,
      datasets: [{ id: 'earthquakes', source: { type: 'csv', url: '/data/earthquakes.csv' } }],
      variables: [],
      layout: [],
      widgets: [],
    })
    expect(store.getState().editor.selectedWidgetId).toBeNull()
  })
})

describe('suggestFilter', () => {
  it('asks the widget that writes the variable for the column and operator', () => {
    expect(suggestFilter(fixtureDocument(), 'magType')).toEqual({
      variable: 'magType',
      field: 'magType',
      op: 'equals',
    })
  })

  it('proposes "any column contains" for a Search box', () => {
    const document = fixtureDocument()
    document.variables.push({ id: 'search', type: 'string', default: null })
    document.widgets.push({ id: 'search', type: 'search', props: {}, writes: { value: 'search' } })
    expect(suggestFilter(document, 'search')).toEqual({
      variable: 'search',
      field: '*',
      op: 'contains',
    })
  })

  it('proposes the grouped column for a chart selection, as text for day and month buckets', () => {
    const document = fixtureDocument()
    document.variables.push({ id: 'picked', type: 'string', default: null })
    const chart = document.widgets.find((widget) => widget.id === 'chart')!
    chart.writes = { selected: 'picked' }
    expect(suggestFilter(document, 'picked')).toEqual({
      variable: 'picked',
      field: 'time',
      op: 'contains',
    })
    chart.props = { ...chart.props, groupBy: { field: 'magType' } }
    expect(suggestFilter(document, 'picked')).toMatchObject({ field: 'magType', op: 'equals' })
    chart.props = { ...chart.props, groupBy: { field: 'time', bucket: 'week' } }
    expect(suggestFilter(document, 'picked')).toMatchObject({ field: '', op: 'equals' })
  })

  it('falls back to the default operator of the variable type and no column', () => {
    const document = fixtureDocument()
    document.variables.push(
      { id: 'kinds', type: 'list', default: null },
      { id: 'span', type: 'range', default: null },
    )
    expect(suggestFilter(document, 'kinds')).toEqual({ variable: 'kinds', field: '', op: 'in' })
    expect(suggestFilter(document, 'span')).toEqual({ variable: 'span', field: '', op: 'between' })
  })
})

describe('variable names', () => {
  const widget = (type: string, props: Record<string, unknown>) => ({ id: 'w', type, props })

  it('suggests the filter field for a filter value, then the slot name', () => {
    const empty = emptyDocument([])
    expect(
      suggestVariableName(empty, widget('filter', { dataset: 'd', field: 'magType' }), 'value'),
    ).toBe('magType')
    expect(suggestVariableName(empty, widget('filter', { dataset: 'd', field: '' }), 'value')).toBe(
      'value',
    )
    expect(
      suggestVariableName(empty, widget('table', { dataset: 'd', columns: [] }), 'selectedRow'),
    ).toBe('selectedRow')
  })

  it('adds a number when the suggestion is taken', () => {
    const document = fixtureDocument()
    expect(
      suggestVariableName(document, widget('filter', { dataset: 'd', field: 'magType' }), 'value'),
    ).toBe('magType2')
  })

  it('explains why a name cannot be used', () => {
    const document = fixtureDocument()
    expect(variableNameProblem(document, '  ')).toBe('Enter a name.')
    expect(variableNameProblem(document, ' magType ')).toBe(
      'A variable called "magType" already exists.',
    )
    expect(variableNameProblem(document, 'depthBand')).toBeNull()
  })
})

describe('dataset actions', () => {
  const bank = { id: 'bank', source: { type: 'file' as const, fileId: 'f1', name: 'bank.csv' } }

  it('adds a dataset, refuses a taken or empty id, and undoes', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(datasetAdded(bank))
    store.dispatch(datasetAdded({ ...bank, source: { type: 'csv', url: '/other.csv' } }))
    store.dispatch(datasetAdded({ ...bank, id: ' ' }))
    expect(store.getState().document.datasets.map((dataset) => dataset.id)).toEqual([
      'earthquakes',
      'bank',
    ])
    expectValid(store.getState().document)
    store.dispatch(undo())
    expect(store.getState().document.datasets).toHaveLength(1)
  })

  it('renames a dataset and the widgets that read it, in one undo step', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(datasetRenamed({ from: 'earthquakes', to: 'quakes' }))
    const { document } = store.getState()
    expect(document.datasets[0]!.id).toBe('quakes')
    expect(document.widgets.map((widget) => widget.props['dataset'])).toEqual(
      fixtureDocument().widgets.map((widget) =>
        widget.props['dataset'] === 'earthquakes' ? 'quakes' : widget.props['dataset'],
      ),
    )
    expectValid(document)
    store.dispatch(undo())
    expect(store.getState().document).toEqual(fixtureDocument())
  })

  it('refuses to rename onto a taken or empty id', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(datasetAdded(bank))
    const before = store.getState().document
    store.dispatch(datasetRenamed({ from: 'earthquakes', to: 'bank' }))
    store.dispatch(datasetRenamed({ from: 'earthquakes', to: '' }))
    expect(store.getState().document).toBe(before)
  })

  it('removes an unused dataset but not one a widget reads', () => {
    const store = createEditorStore(fixtureDocument())
    store.dispatch(datasetAdded(bank))
    store.dispatch(datasetRemoved('earthquakes'))
    store.dispatch(datasetRemoved('bank'))
    expect(store.getState().document.datasets.map((dataset) => dataset.id)).toEqual(['earthquakes'])
  })
})
