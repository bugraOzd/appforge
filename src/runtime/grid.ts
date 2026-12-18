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
