import { verticalCompactor } from 'react-grid-layout/core'
import type { LayoutItem } from '../schema/index.ts'
import { GRID_COLUMNS, GRID_GAP, ROW_HEIGHT } from '../runtime/grid.ts'

/** Keeps only the fields the document stores; react-grid-layout adds more. */
export function toLayoutItem(item: LayoutItem): LayoutItem {
  const w = Math.min(Math.max(1, Math.round(item.w)), GRID_COLUMNS)
  return {
    i: item.i,
    x: Math.min(Math.max(0, Math.round(item.x)), GRID_COLUMNS - w),
    y: Math.max(0, Math.round(item.y)),
    w,
    h: Math.max(1, Math.round(item.h)),
  }
}

/**
 * Compacts the layout upward the same way the canvas does, so the document
 * always matches what the editor shows and the runtime renders it identically.
 * Keeps the input order.
 */
export function compactLayout(layout: readonly LayoutItem[]): LayoutItem[] {
  const compacted = new Map(
    verticalCompactor.compact(layout.map(toLayoutItem), GRID_COLUMNS).map((item) => [item.i, item]),
  )
  return layout.map((item) => toLayoutItem(compacted.get(item.i) ?? item))
}

/** The first free row below every item. */
export function bottomOf(layout: readonly LayoutItem[]): number {
  return layout.reduce((max, item) => Math.max(max, item.y + item.h), 0)
}

/** The canvas is never shorter than this, in pixels. */
export const CANVAS_MIN_HEIGHT = 480

/**
 * The height of the canvas grid in pixels: the widgets plus `roomRows` free
 * rows below them, and at least the canvas minimum. react-grid-layout only
 * accepts drops over its own element, which is otherwise exactly as tall as
 * the widgets, so the empty space below them would refuse drops.
 */
export function dropAreaHeight(layout: readonly LayoutItem[], roomRows: number): number {
  return Math.max(CANVAS_MIN_HEIGHT, (bottomOf(layout) + roomRows) * (ROW_HEIGHT + GRID_GAP))
}

export type ArrowKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'

export function isArrowKey(key: string): key is ArrowKey {
  return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown'
}

function sharesColumns(a: LayoutItem, b: LayoutItem): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w
}

function overlaps(a: LayoutItem, b: LayoutItem): boolean {
  return sharesColumns(a, b) && a.y < b.y + b.h && b.y < a.y + a.h
}

/**
 * The nearest item directly below `item` (sharing at least one column),
 * or null if there is none.
 */
function nearestBelow(layout: readonly LayoutItem[], item: LayoutItem): LayoutItem | null {
  let best: LayoutItem | null = null
  for (const other of layout) {
    if (other.i === item.i || other.y <= item.y || !sharesColumns(item, other)) continue
    if (!best || other.y < best.y || (other.y === best.y && other.x < best.x)) best = other
  }
  return best
}

/** The nearest item directly above `item` (sharing at least one column), or null. */
function nearestAbove(layout: readonly LayoutItem[], item: LayoutItem): LayoutItem | null {
  let best: LayoutItem | null = null
  for (const other of layout) {
    if (other.i === item.i || other.y >= item.y || !sharesColumns(item, other)) continue
    if (!best || other.y > best.y || (other.y === best.y && other.x < best.x)) best = other
  }
  return best
}

/**
 * The layout items to change when a keyboard user presses an arrow key on a
 * widget: the input for `layoutChanged`, which compacts the result.
 *
 * - Left and Right move the widget one column.
 * - Down swaps the widget with the nearest one below it, and Up with the
 *   nearest one above. A one-row move would not work: the canvas compacts
 *   widgets upward, so the widget would float straight back.
 * - With `resize`, Left and Right change the width and Up and Down the height
 *   by one cell.
 *
 * Returns an empty list when the key changes nothing (for example at an edge).
 */
export function keyboardLayoutChange(
  layout: readonly LayoutItem[],
  id: string,
  key: ArrowKey,
  resize: boolean,
): LayoutItem[] {
  const item = layout.find((candidate) => candidate.i === id)
  if (!item) return []
  // The widget the user moved keeps its new place: widgets it now overlaps
  // are pushed below it, and compaction settles them from there.
  const changed = (next: LayoutItem): LayoutItem[] => {
    const fitted = toLayoutItem(next)
    if (fitted.x === item.x && fitted.y === item.y && fitted.w === item.w && fitted.h === item.h) {
      return []
    }
    const pushed = layout
      .filter((other) => other.i !== item.i && overlaps(fitted, other))
      .map((other) => ({ ...other, y: fitted.y + fitted.h }))
    return [fitted, ...pushed]
  }

  if (resize) {
    switch (key) {
      case 'ArrowLeft':
        return changed({ ...item, w: item.w - 1 })
      case 'ArrowRight':
        return item.x + item.w < GRID_COLUMNS ? changed({ ...item, w: item.w + 1 }) : []
      case 'ArrowUp':
        return changed({ ...item, h: item.h - 1 })
      case 'ArrowDown':
        return changed({ ...item, h: item.h + 1 })
    }
  }

  switch (key) {
    case 'ArrowLeft':
      return changed({ ...item, x: item.x - 1 })
    case 'ArrowRight':
      return changed({ ...item, x: item.x + 1 })
    case 'ArrowDown': {
      // Put the widget under its neighbour; compaction lifts the neighbour
      // into the space the widget left.
      const below = nearestBelow(layout, item)
      return below ? changed({ ...item, y: below.y + below.h }) : []
    }
    case 'ArrowUp': {
      // Moving up is the neighbour above moving down past this widget.
      const above = nearestAbove(layout, item)
      return above ? [{ ...above, y: item.y + item.h }] : []
    }
  }
}
