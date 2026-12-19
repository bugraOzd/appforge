import type { CSSProperties } from 'react'
import type { LayoutItem } from '../schema/index.ts'

/** Grid settings shared by the runtime and (from Phase 2) the editor canvas. */
export const GRID_COLUMNS = 12
export const ROW_HEIGHT = 48
export const GRID_GAP = 12

/** Places a layout item on the CSS grid. Layout coordinates start at 0. */
export function gridItemStyle(item: LayoutItem): CSSProperties {
  return {
    gridColumn: `${item.x + 1} / span ${item.w}`,
    gridRow: `${item.y + 1} / span ${item.h}`,
  }
}

/**
 * Items in reading order: top to bottom, then left to right. Rendering in
 * this order makes the Tab order follow what the user sees.
 */
export function inReadingOrder<T>(
  items: readonly T[],
  layoutOf: (item: T) => LayoutItem | undefined,
): T[] {
  // Items without a layout go last.
  const position = (item: T): [number, number] => {
    const layout = layoutOf(item)
    return layout ? [layout.y, layout.x] : [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]
  }
  return [...items].sort((a, b) => {
    const [ay, ax] = position(a)
    const [by, bx] = position(b)
    return ay - by || ax - bx
  })
}
