import { describe, expect, it } from 'vitest'
import { fixtureDocument } from '../runtime/testFixtures.ts'
import { HISTORY_LIMIT, MERGE_WINDOW_MS, redo, undo } from './history.ts'
import {
  addWidget,
  createEditorStore,
  documentReplaced,
  emptyDocument,
  layoutChanged,
  slotBound,
  widgetDeleted,
  widgetPropsChanged,
  widgetSelected,
} from './store.ts'

function setup() {
  return createEditorStore(fixtureDocument())
}

/** A props edit with a chosen time, to test merging without waiting. */
function propsEdit(id: string, props: Record<string, unknown>, at: number) {
  return {
    type: widgetPropsChanged.type,
    payload: { id, props },
    meta: { mergeKey: `props:${id}`, at },
  }
}

const ids = (store: ReturnType<typeof setup>) =>
  store.getState().document.widgets.map((widget) => widget.id)

describe('undo and redo', () => {
  it('undoes and redoes each kind of document change', () => {
    const store = setup()
    const original = store.getState().document
    const changes = [
      () => store.dispatch(addWidget('detail')),
      () => store.dispatch(layoutChanged([{ i: 'filter', x: 9, y: 0, w: 3, h: 2 }])),
      () => store.dispatch(widgetPropsChanged({ id: 'detail', props: { fields: ['mag'] } })),
      () =>
        store.dispatch(
          slotBound({ widgetId: 'detail', kind: 'reads', slot: 'row', variableId: null }),
        ),
      () => store.dispatch(widgetDeleted('table')),
      () => store.dispatch(documentReplaced(emptyDocument([]))),
    ]
    const snapshots = [original]
    for (const change of changes) {
      change()
      snapshots.push(store.getState().document)
    }
    expect(store.getState().history.past).toHaveLength(changes.length)

    for (let index = snapshots.length - 2; index >= 0; index--) {
      store.dispatch(undo())
      expect(store.getState().document).toBe(snapshots[index])
    }
    for (let index = 1; index < snapshots.length; index++) {
      store.dispatch(redo())
      expect(store.getState().document).toBe(snapshots[index])
    }
  })

  it('does nothing when there is nothing to undo or redo', () => {
    const store = setup()
    const before = store.getState()
    store.dispatch(undo())
    store.dispatch(redo())
    expect(store.getState()).toBe(before)
  })

  it('clears redo after a new change', () => {
    const store = setup()
    store.dispatch(widgetDeleted('table'))
    store.dispatch(undo())
    expect(store.getState().history.future).toHaveLength(1)
    store.dispatch(widgetDeleted('chart'))
    expect(store.getState().history.future).toEqual([])
    expect(ids(store)).toEqual(['filter', 'table', 'detail'])
  })

  it('records no step for actions that change nothing', () => {
    const store = setup()
    store.dispatch(widgetDeleted('not-there'))
    store.dispatch(widgetSelected('table'))
    expect(store.getState().history.past).toEqual([])
  })

  it(`keeps at most ${HISTORY_LIMIT} steps`, () => {
    const store = setup()
    for (let n = 0; n < HISTORY_LIMIT + 5; n++) {
      store.dispatch(layoutChanged([{ i: 'filter', x: 0, y: 0, w: 1 + (n % 3), h: 2 }]))
    }
    expect(store.getState().history.past).toHaveLength(HISTORY_LIMIT)
  })

  it('merges quick edits of one widget into one step', () => {
    const store = setup()
    store.dispatch(propsEdit('detail', { fields: ['p'] }, 1000))
    store.dispatch(propsEdit('detail', { fields: ['pl'] }, 1500))
    store.dispatch(propsEdit('detail', { fields: ['pla'] }, 1500 + MERGE_WINDOW_MS))
    expect(store.getState().history.past).toHaveLength(1)

    store.dispatch(undo())
    expect(store.getState().document.widgets.at(-1)?.props).toEqual({ fields: ['place', 'mag'] })
  })

  it('does not merge edits of different widgets or edits far apart', () => {
    const store = setup()
    store.dispatch(propsEdit('detail', { fields: ['p'] }, 1000))
    store.dispatch(propsEdit('filter', { dataset: 'earthquakes', field: 'mag' }, 1100))
    store.dispatch(
      propsEdit('filter', { dataset: 'earthquakes', field: 'place' }, 1100 + MERGE_WINDOW_MS + 1),
    )
    expect(store.getState().history.past).toHaveLength(3)
  })

  it('does not merge an edit into a step that was undone', () => {
    const store = setup()
    store.dispatch(propsEdit('detail', { fields: ['p'] }, 1000))
    store.dispatch(undo())
    store.dispatch(propsEdit('detail', { fields: ['q'] }, 1100))
    store.dispatch(undo())
    expect(store.getState().document.widgets.at(-1)?.props).toEqual({ fields: ['place', 'mag'] })
  })

  it('clears the selection when undo removes the selected widget', () => {
    const store = setup()
    store.dispatch(addWidget('detail'))
    expect(store.getState().editor.selectedWidgetId).toBe('detail1')
    store.dispatch(undo())
    expect(store.getState().editor.selectedWidgetId).toBeNull()
    store.dispatch(redo())
    expect(ids(store)).toContain('detail1')
  })
})
