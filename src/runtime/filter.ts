import {
  ANY_COLUMN,
  rangeValueSchema,
  type CellValue,
  type FilterOp,
  type RangeValue,
  type Row,
  type VariableValue,
} from '../schema/index.ts'

export type SortDirection = 'asc' | 'desc'

/** Text form of a cell, used for filtering and display. */
export function cellToText(value: CellValue | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

/**
 * Lower-cases text and drops accents, so a search for "eskisehir" finds
 * "ESKİŞEHİR" and "Eskişehir". The dotless ı has no decomposition, so it is
 * mapped to i by hand.
 */
export function foldText(text: string): string {
  return text.toLocaleLowerCase('en').normalize('NFKD').replace(/\p{M}/gu, '').replace(/ı/g, 'i')
}

/** The words of a search query, folded; empty for a blank query. */
function queryWords(query: string): string[] {
  return foldText(query).split(/\s+/).filter(Boolean)
}

/** Whether the given columns of a row together contain every word. */
function rowContains(row: Row, columns: readonly string[], words: readonly string[]): boolean {
  const text = foldText(columns.map((column) => cellToText(row[column])).join('\n'))
  return words.every((word) => text.includes(word))
}

/**
 * Rows where the given columns together contain every word of the query,
 * ignoring case and accents. An empty query keeps every row.
 */
export function searchRows(
  rows: readonly Row[],
  columns: readonly string[],
  query: string,
): readonly Row[] {
  const words = queryWords(query)
  if (words.length === 0) return rows
  return rows.filter((row) => rowContains(row, columns, words))
}

/** One of a widget's filters with the current value of its variable. */
export interface ActiveFilter {
  field: string
  op: FilterOp
  value: VariableValue
}

const DAY_MS = 24 * 60 * 60 * 1000

function rangeOf(value: VariableValue): RangeValue | null {
  const parsed = rangeValueSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

/**
 * Whether the filter narrows anything: `null`, an empty text or list, and a
 * range open at both ends all mean "no filter". A value of the wrong shape
 * (which validation prevents) also filters nothing.
 */
function isActive({ op, value }: ActiveFilter): boolean {
  switch (op) {
    case 'equals':
      return typeof value === 'string'
    case 'contains':
      return typeof value === 'string' && value.trim() !== ''
    case 'in':
      return Array.isArray(value) && value.length > 0
    case 'between': {
      const range = rangeOf(value)
      return range !== null && (range.from !== null || range.to !== null)
    }
  }
}

/** A date bound in milliseconds; a date without a time covers its whole UTC day. */
function dateBound(bound: string | number | null, end: 'from' | 'to'): number | null {
  if (typeof bound !== 'string') return null
  const time = Date.parse(bound)
  if (Number.isNaN(time)) return null
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(bound)
  return end === 'to' && dateOnly ? time + DAY_MS - 1 : time
}

/**
 * Number ranges compare number cells. Otherwise the bounds are ISO dates and
 * the cell is read as a date. Empty or unreadable cells never match.
 */
function inRange(cell: CellValue | undefined, { from, to }: RangeValue): boolean {
  if (typeof from === 'number' || typeof to === 'number') {
    if (typeof cell !== 'number') return false
    return (typeof from !== 'number' || cell >= from) && (typeof to !== 'number' || cell <= to)
  }
  if (typeof cell !== 'string') return false
  const time = Date.parse(cell)
  if (Number.isNaN(time)) return false
  const start = dateBound(from, 'from')
  const end = dateBound(to, 'to')
  return (start === null || time >= start) && (end === null || time <= end)
}

/** Turns an active filter into a row test, doing per-filter work once. */
function predicate({ field, op, value }: ActiveFilter): (row: Row) => boolean {
  switch (op) {
    case 'equals':
      return (row) => cellToText(row[field]) === value
    case 'contains': {
      const words = queryWords(String(value))
      return (row) => rowContains(row, field === ANY_COLUMN ? Object.keys(row) : [field], words)
    }
    case 'in': {
      const allowed = new Set(Array.isArray(value) ? value : [])
      return (row) => allowed.has(cellToText(row[field]))
    }
    case 'between': {
      const range = rangeOf(value)
      return (row) => range !== null && inRange(row[field], range)
    }
  }
}

/** Keeps the rows that match every active filter (filters combine with AND). */
export function applyFilters(
  rows: readonly Row[],
  filters: readonly ActiveFilter[],
): readonly Row[] {
  const tests = filters.filter(isActive).map(predicate)
  if (tests.length === 0) return rows
  return rows.filter((row) => tests.every((test) => test(row)))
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
