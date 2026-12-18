import { verticalCompactor } from 'react-grid-layout/core'
import type { LayoutItem } from '../schema/index.ts'
import { GRID_COLUMNS } from '../runtime/grid.ts'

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
