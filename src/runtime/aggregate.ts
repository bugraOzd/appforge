import { z } from 'zod'
import type { Row } from '../schema/index.ts'
import { cellToText, compareCells } from './filter.ts'
import { columnProp, propHints } from './propHints.ts'

export const groupBySchema = z
  .object({
    field: columnProp('Column'),
    bucket: z.literal('day').register(propHints, { label: 'Bucket' }).optional(),
  })
  .register(propHints, { label: 'Group by' })

export const measureSchema = z.union([
  z.literal('count').register(propHints, { label: 'Count' }),
  z
    .object({ avg: columnProp('Column') })
    .strict()
    .register(propHints, { label: 'Average' }),
])

export type GroupBy = z.infer<typeof groupBySchema>
export type Measure = z.infer<typeof measureSchema>

export interface Group {
  key: string
  /** `null` when an average has no numeric values in the group. */
  value: number | null
}

function groupKey(row: Row, groupBy: GroupBy): string | null {
  const cell = row[groupBy.field]
  if (cell === null || cell === undefined) return null
  if (groupBy.bucket !== 'day') return cellToText(cell)
  if (typeof cell === 'boolean') return null
  const date = new Date(cell)
  // Buckets by UTC day: USGS times are UTC, and the result must not depend on
  // the viewer's time zone.
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
}

/** Groups rows and computes the measure per group, sorted by group key. */
export function aggregate(rows: readonly Row[], groupBy: GroupBy, measure: Measure): Group[] {
  const groups = new Map<string, { count: number; sum: number; numeric: number }>()
  for (const row of rows) {
    const key = groupKey(row, groupBy)
    if (key === null) continue
    const group = groups.get(key) ?? { count: 0, sum: 0, numeric: 0 }
    group.count += 1
    if (measure !== 'count') {
      const value = row[measure.avg]
      if (typeof value === 'number') {
        group.sum += value
        group.numeric += 1
      }
    }
    groups.set(key, group)
  }

  return [...groups.entries()]
    .sort(([a], [b]) => compareCells(a, b))
    .map(([key, group]) => ({
      key,
      value:
        measure === 'count' ? group.count : group.numeric === 0 ? null : group.sum / group.numeric,
    }))
}
