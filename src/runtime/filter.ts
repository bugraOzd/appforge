import type { CellValue, Row } from '../schema/index.ts'

export type SortDirection = 'asc' | 'desc'

/** Text form of a cell, used for filtering and display. */
export function cellToText(value: CellValue | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

/** Keeps rows whose `field` equals `value`. A `null` value means "no filter". */
export function applyFilter(
  rows: readonly Row[],
  field: string,
  value: string | null,
): readonly Row[] {
  if (value === null) return rows
  return rows.filter((row) => cellToText(row[field]) === value)
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

/** Sorted distinct non-empty values of a column, as text. */
export function distinctValues(rows: readonly Row[], field: string): string[] {
  const values = new Set<string>()
  for (const row of rows) {
    const text = cellToText(row[field])
    if (text !== '') values.add(text)
  }
  return [...values].sort(collator.compare)
}

/** Compares two cells. Numbers compare numerically; empty cells sort last. */
export function compareCells(a: CellValue | undefined, b: CellValue | undefined): number {
  const aEmpty = a === null || a === undefined
  const bEmpty = b === null || b === undefined
  if (aEmpty || bEmpty) return aEmpty === bEmpty ? 0 : aEmpty ? 1 : -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return collator.compare(String(a), String(b))
}

/** Returns a sorted copy. Empty cells stay last in both directions. */
export function sortRows(rows: readonly Row[], field: string, direction: SortDirection): Row[] {
  const sign = direction === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const aEmpty = a[field] === null || a[field] === undefined
    const bEmpty = b[field] === null || b[field] === undefined
    if (aEmpty || bEmpty) return compareCells(a[field], b[field])
    return sign * compareCells(a[field], b[field])
  })
}
