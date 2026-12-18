/** Every body row has this height, so a row's position is index × height. */
export const TABLE_ROW_HEIGHT = 30

/** Rows rendered beyond each edge of the viewport, so fast scrolling shows no gaps. */
export const OVERSCAN_ROWS = 10

/** Used until the scroll area has been measured, and in test DOMs that have no layout. */
export const FALLBACK_VIEWPORT_HEIGHT = 600

/**
 * The rows to render: the ones in view plus an overscan margin, as a
 * half-open range [start, end) of row indexes.
 */
export function visibleRange(
  rowCount: number,
  firstVisibleRow: number,
  viewportHeight: number,
  overscan: number = OVERSCAN_ROWS,
): { start: number; end: number } {
  const rowsInView = Math.ceil(viewportHeight / TABLE_ROW_HEIGHT)
  const start = Math.max(0, Math.min(firstVisibleRow, rowCount) - overscan)
  const end = Math.min(rowCount, firstVisibleRow + rowsInView + overscan)
  return { start, end: Math.max(start, end) }
}

/** Where a keyboard key moves the active row, or null if the key does not move it. */
export function nextRowIndex(
  key: string,
  current: number,
  rowCount: number,
  pageSize: number,
): number | null {
  const last = rowCount - 1
  const clamp = (index: number) => Math.max(0, Math.min(last, index))
  switch (key) {
    case 'ArrowDown':
      return clamp(current + 1)
    case 'ArrowUp':
      return clamp(current - 1)
    case 'PageDown':
      return clamp(current + pageSize)
    case 'PageUp':
      return clamp(current - pageSize)
    case 'Home':
      return 0
    case 'End':
      return last
    default:
      return null
  }
}

/**
 * The scroll position that brings a row fully into view, or the current one
 * if it already is. `headerHeight` is the sticky header that covers the top.
 */
export function scrollTopToShow(
  index: number,
  scrollTop: number,
  viewportHeight: number,
  headerHeight: number,
): number {
  const top = index * TABLE_ROW_HEIGHT
  const bottom = top + TABLE_ROW_HEIGHT
  if (top < scrollTop) return top
  if (bottom > scrollTop + viewportHeight - headerHeight) {
    return bottom - viewportHeight + headerHeight
  }
  return scrollTop
}
