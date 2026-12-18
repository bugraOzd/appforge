import { describe, expect, it } from 'vitest'
import { fixtureDocument } from '../runtime/testFixtures.ts'
import { registry } from '../runtime/registry.ts'
import { validateDocument, type AppDocument } from '../schema/index.ts'
import {
  addWidget,
  createEditorStore,
  layoutChanged,
  modeChanged,
  nextWidgetId,
  widgetDeleted,
  widgetPropsChanged,
  widgetSelected,
} from './store.ts'

const emptyDocument: AppDocument = {
  version: 1,
  datasets: [{ id: 'earthquakes', source: '/data/earthquakes.csv' }],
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
    const store = createEditorStore(emptyDocument)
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
    const store = createEditorStore(emptyDocument)
    store.dispatch(addWidget('filter', { x: 4, y: 10 }))
    expect(store.getState().document.layout).toEqual([{ i: 'filter1', x: 4, y: 0, w: 3, h: 2 }])
  })

  it('skips ids already in use', () => {
    expect(nextWidgetId(fixtureDocument(), 'detail')).toBe('detail1')
    const store = createEditorStore(emptyDocument)
    store.dispatch(addWidget('detail'))
    expect(nextWidgetId(store.getState().document, 'detail')).toBe('detail2')
  })

  it('ignores unknown widget types', () => {
    const store = createEditorStore(emptyDocument)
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
})
