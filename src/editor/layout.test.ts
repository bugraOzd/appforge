import { describe, expect, it } from 'vitest'
import { fixtureDocument } from '../runtime/testFixtures.ts'
import type { LayoutItem } from '../schema/index.ts'
import { CANVAS_MIN_HEIGHT, dropAreaHeight, keyboardLayoutChange, type ArrowKey } from './layout.ts'
import { createEditorStore, layoutChanged } from './store.ts'

// Fixture layout:  filter (0,0 3x2)  chart (3,0 6x2)  detail (9,0 3x10)
//                  table  (0,2 9x8)
function press(id: string, key: ArrowKey, resize = false) {
  const store = createEditorStore(fixtureDocument(), { autosave: 'off' })
  const change = keyboardLayoutChange(store.getState().document.layout, id, key, resize)
  store.dispatch(layoutChanged(change))
  const at = (i: string): LayoutItem | undefined =>
    store.getState().document.layout.find((item) => item.i === i)
  return { change, at, store }
}

describe('keyboardLayoutChange', () => {
  it('moves a widget one column left or right', () => {
    expect(press('chart', 'ArrowRight').at('chart')).toMatchObject({ x: 4, y: 0 })
  })

  it('keeps the moved widget in place and pushes the widgets it overlaps below it', () => {
    const { at } = press('chart', 'ArrowLeft')
    expect(at('chart')).toMatchObject({ x: 2, y: 0 })
    expect(at('filter')?.y).toBeGreaterThanOrEqual(2)

    const grown = press('filter', 'ArrowRight', true)
    expect(grown.at('filter')).toMatchObject({ x: 0, y: 0, w: 4 })
    expect(grown.at('chart')?.y).toBeGreaterThanOrEqual(2)
  })

  it('does nothing at the edge of the grid', () => {
    expect(press('filter', 'ArrowLeft').change).toEqual([])
    expect(press('detail', 'ArrowRight').change).toEqual([])
    expect(press('filter', 'ArrowUp').change).toEqual([])
    expect(press('detail', 'ArrowDown').change).toEqual([])
  })

  it('swaps a widget with the one below it on Down', () => {
    const { at } = press('filter', 'ArrowDown')
    expect(at('table')).toMatchObject({ x: 0, y: 2 })
    expect(at('filter')).toMatchObject({ x: 0, y: 10 })
  })

  it('swaps a widget with the one above it on Up', () => {
    const { at } = press('table', 'ArrowUp')
    // The nearest widget above that shares a column; the leftmost on a tie.
    expect(at('filter')).toMatchObject({ y: 10 })
    expect(at('table')).toMatchObject({ y: 2 })
  })

  it('resizes with the resize flag and keeps at least one cell', () => {
    expect(press('filter', 'ArrowRight', true).at('filter')).toMatchObject({ w: 4, h: 2 })
    expect(press('filter', 'ArrowLeft', true).at('filter')).toMatchObject({ w: 2, h: 2 })
    expect(press('filter', 'ArrowDown', true).at('filter')).toMatchObject({ w: 3, h: 3 })
    expect(press('filter', 'ArrowUp', true).at('filter')).toMatchObject({ w: 3, h: 1 })
    expect(press('detail', 'ArrowRight', true).change).toEqual([])

    const store = createEditorStore(fixtureDocument(), { autosave: 'off' })
    const shrink = () =>
      keyboardLayoutChange(store.getState().document.layout, 'filter', 'ArrowUp', true)
    store.dispatch(layoutChanged(shrink()))
    expect(shrink()).toEqual([])
  })

  it('records one undo step per key press', () => {
    const { store } = press('chart', 'ArrowLeft')
    expect(store.getState().history.past).toHaveLength(1)
  })

  it('ignores unknown widgets', () => {
    expect(keyboardLayoutChange(fixtureDocument().layout, 'nope', 'ArrowLeft', false)).toEqual([])
  })
})

describe('dropAreaHeight', () => {
  it('keeps free rows below the widgets so drops there are accepted', () => {
    // The fixture's lowest widget ends at row 10; 6 more rows of 48px plus a 12px gap.
    expect(dropAreaHeight(fixtureDocument().layout, 6)).toBe(16 * 60)
  })

  it('is never shorter than the canvas', () => {
    expect(dropAreaHeight([], 6)).toBe(CANVAS_MIN_HEIGHT)
  })
})
