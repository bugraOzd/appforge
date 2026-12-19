import type { CellValue, Row } from '../schema/index.ts'

export type ColumnKind = 'number' | 'date' | 'boolean' | 'text' | 'mixed' | 'empty'

/** What a column holds, for a quick look at a dataset. */
export interface ColumnProfile {
  name: string
  kind: ColumnKind
  /** Cells that are missing, null or empty text. */
  empty: number
  /** Different filled values. */
  distinct: number
  /** Smallest and largest value, for number and date columns. */
  min?: CellValue
  max?: CellValue
}

/** ISO dates and date-times, as the CSV reader writes dates. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+Z?)?$/

function kindOf(value: Exclude<CellValue, null>): Exclude<ColumnKind, 'mixed' | 'empty'> {
  if (typeof value === 'number') return 'number'
  if (typeof value === 'boolean') return 'boolean'
  return ISO_DATE.test(value) ? 'date' : 'text'
}

function profileColumn(rows: readonly Row[], name: string): ColumnProfile {
  let empty = 0
  const values = new Set<string>()
  const kinds = new Set<Exclude<ColumnKind, 'mixed' | 'empty'>>()
  let min: number | string | undefined
  let max: number | string | undefined
  for (const row of rows) {
    const value = row[name]
    if (value === null || value === undefined || value === '') {
      empty += 1
      continue
    }
    values.add(`${typeof value}:${String(value)}`)
    const kind = kindOf(value)
    kinds.add(kind)
    if ((kind === 'number' || kind === 'date') && typeof value !== 'boolean') {
      if (min === undefined || value < min) min = value
      if (max === undefined || value > max) max = value
    }
  }
  const [only] = kinds
  const kind: ColumnKind = kinds.size === 0 ? 'empty' : kinds.size === 1 && only ? only : 'mixed'
  const profile: ColumnProfile = { name, kind, empty, distinct: values.size }
  if ((kind === 'number' || kind === 'date') && min !== undefined && max !== undefined) {
    profile.min = min
    profile.max = max
  }
  return profile
}

/** Profiles each column: what kind of values it holds, how many are empty or different. */
export function profileColumns(rows: readonly Row[], columns: readonly string[]): ColumnProfile[] {
  return columns.map((name) => profileColumn(rows, name))
}
