import { z } from 'zod'
import type { Row } from '../schema/index.ts'
import type { FilterSuggestion } from './widgetTypes.ts'
import { cellToText, compareCells } from './filter.ts'
import { columnProp, propHints } from './propHints.ts'

export const bucketSchema = z.enum(['day', 'week', 'month'])

export const groupBySchema = z
  .object({
    field: columnProp('Column'),
    bucket: bucketSchema.register(propHints, { label: 'Bucket' }).optional(),
  })
  .register(propHints, { label: 'Group by' })

/** The measures that take a numeric column, with their labels. */
const columnMeasures = { sum: 'Sum', avg: 'Average', min: 'Minimum', max: 'Maximum' } as const
export type ColumnMeasure = keyof typeof columnMeasures

const measureVariant = <S extends z.ZodRawShape>(shape: S, label: string) =>
  z.object(shape).strict().register(propHints, { label })

export const measureSchema = z.union([
  z.literal('count').register(propHints, { label: 'Count' }),
  measureVariant({ sum: columnProp('Column') }, columnMeasures.sum),
  measureVariant({ avg: columnProp('Column') }, columnMeasures.avg),
  measureVariant({ min: columnProp('Column') }, columnMeasures.min),
  measureVariant({ max: columnProp('Column') }, columnMeasures.max),
])

export type Bucket = z.infer<typeof bucketSchema>
export type GroupBy = z.infer<typeof groupBySchema>
export type Measure = z.infer<typeof measureSchema>

/** The kind of a measure and the column it reads (`null` for count). */
export function measureParts(measure: Measure): {
  kind: 'count' | ColumnMeasure
  field: string | null
} {
  if (measure === 'count') return { kind: 'count', field: null }
  if ('sum' in measure) return { kind: 'sum', field: measure.sum }
  if ('avg' in measure) return { kind: 'avg', field: measure.avg }
  if ('min' in measure) return { kind: 'min', field: measure.min }
  return { kind: 'max', field: measure.max }
}

/** A short description such as "Count" or "Sum of amount". */
export function describeMeasure(measure: Measure): string {
  const { kind, field } = measureParts(measure)
  return kind === 'count' ? 'Count' : `${columnMeasures[kind]} of ${field}`
}

/**
 * The filter that matches the rows of a group key written by a chart or
 * pivot. Without a bucket the key is the cell text. A day or month key
 * (2026-11-05, 2026-11) starts the ISO dates it groups, so "contains" finds
 * them; a week key (its Monday) has no such match, so none is proposed.
 */
export function groupKeyFilter(groupBy: GroupBy): FilterSuggestion | undefined {
  if (groupBy.field === '') return undefined
  if (groupBy.bucket === undefined) return { field: groupBy.field, op: 'equals' }
  return groupBy.bucket === 'week' ? undefined : { field: groupBy.field, op: 'contains' }
}

export interface Group {
  key: string
  /** `null` when a column measure has no numeric values in the group. */
  value: number | null
}

/**
 * The bucket key of a date, in UTC so the result does not depend on the
 * viewer's time zone (USGS times are UTC): `2026-11-18` for a day, the
 * Monday that starts the ISO week for a week, `2026-11` for a month.
 */
export function bucketKey(date: Date, bucket: Bucket): string {
  if (bucket === 'month') return date.toISOString().slice(0, 7)
  if (bucket === 'day') return date.toISOString().slice(0, 10)
  const daysSinceMonday = (date.getUTCDay() + 6) % 7
  const monday = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - daysSinceMonday),
  )
  return monday.toISOString().slice(0, 10)
}

function groupKey(row: Row, groupBy: GroupBy): string | null {
  const cell = row[groupBy.field]
  if (cell === null || cell === undefined) return null
  if (groupBy.bucket === undefined) return cellToText(cell)
  if (typeof cell === 'boolean') return null
  const date = new Date(cell)
  return Number.isNaN(date.getTime()) ? null : bucketKey(date, groupBy.bucket)
}

interface Accumulator {
  count: number
  sum: number
  numeric: number
  min: number
  max: number
}

const emptyAccumulator = (): Accumulator => ({
  count: 0,
  sum: 0,
  numeric: 0,
  min: Infinity,
  max: -Infinity,
})

function add(acc: Accumulator, row: Row, field: string | null): void {
  acc.count += 1
  if (field === null) return
  const value = row[field]
  if (typeof value !== 'number' || Number.isNaN(value)) return
  acc.sum += value
  acc.numeric += 1
  acc.min = Math.min(acc.min, value)
  acc.max = Math.max(acc.max, value)
}

function result(acc: Accumulator, kind: 'count' | ColumnMeasure): number | null {
  if (kind === 'count') return acc.count
  if (acc.numeric === 0) return null
  switch (kind) {
    case 'sum':
      return acc.sum
    case 'avg':
      return acc.sum / acc.numeric
    case 'min':
      return acc.min
    case 'max':
      return acc.max
  }
}

/**
 * Computes a measure over all rows. Column measures skip cells that are not
 * numbers and return `null` when there are none.
 */
export function measureRows(rows: readonly Row[], measure: Measure): number | null {
  const { kind, field } = measureParts(measure)
  const acc = emptyAccumulator()
  for (const row of rows) add(acc, row, field)
  return result(acc, kind)
}

/** Groups rows and computes the measure per group, sorted by group key. */
export function aggregate(rows: readonly Row[], groupBy: GroupBy, measure: Measure): Group[] {
  return aggregateMany(rows, groupBy, [measure]).map(({ key, values }) => ({
    key,
    value: values[0] ?? null,
  }))
}

export interface MultiGroup {
  key: string
  /** One value per measure, in the order given. */
  values: (number | null)[]
}

/** Groups rows once and computes several measures per group, sorted by group key. */
export function aggregateMany(
  rows: readonly Row[],
  groupBy: GroupBy,
  measures: readonly Measure[],
): MultiGroup[] {
  const parts = measures.map(measureParts)
  const groups = new Map<string, Accumulator[]>()
  for (const row of rows) {
    const key = groupKey(row, groupBy)
    if (key === null) continue
    let accs = groups.get(key)
    if (accs === undefined) {
      accs = parts.map(emptyAccumulator)
      groups.set(key, accs)
    }
    parts.forEach((part, index) => add(accs[index]!, row, part.field))
  }

  return [...groups.entries()]
    .sort(([a], [b]) => compareCells(a, b))
    .map(([key, accs]) => ({
      key,
      values: accs.map((acc, index) => result(acc, parts[index]!.kind)),
    }))
}
