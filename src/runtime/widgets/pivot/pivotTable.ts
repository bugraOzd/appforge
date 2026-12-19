import { aggregateMany, measureRows, type GroupBy, type Measure } from '../../aggregate.ts'
import { compareCells, type SortDirection } from '../../filter.ts'
import type { Row } from '../../../schema/index.ts'
import type { PivotSummary } from './index.ts'

export interface PivotTable {
  /** The measures behind the value columns: the count first, then one per value column. */
  measures: Measure[]
  rows: { key: string; values: (number | null)[] }[]
  /** The measures over all rows, not a sum of the group values (an average stays an average). */
  totals: (number | null)[]
}

/** The measures of a pivot: the row count, then the summary of each value column. */
export function pivotMeasures(values: readonly string[], summary: PivotSummary): Measure[] {
  return [
    'count',
    ...values.map((field): Measure => {
      switch (summary) {
        case 'sum':
          return { sum: field }
        case 'avg':
          return { avg: field }
        case 'min':
          return { min: field }
        case 'max':
          return { max: field }
      }
    }),
  ]
}

/**
 * Groups rows and computes the count and the summary of each value column
 * per group, plus totals. `sort` orders by a column (0 is the group key).
 */
export function pivotTable(
  rows: readonly Row[],
  groupBy: GroupBy,
  values: readonly string[],
  summary: PivotSummary,
  sort: { column: number; direction: SortDirection } | null,
): PivotTable {
  const measures = pivotMeasures(values, summary)
  const groups = aggregateMany(rows, groupBy, measures)
  if (sort !== null) {
    const sign = sort.direction === 'asc' ? 1 : -1
    const cell = (group: (typeof groups)[number]) =>
      sort.column === 0 ? group.key : (group.values[sort.column - 1] ?? null)
    groups.sort((a, b) => {
      const x = cell(a)
      const y = cell(b)
      // Empty values stay last in both directions, as in the Table.
      if (x === null || y === null) return compareCells(x, y)
      return sign * compareCells(x, y)
    })
  }
  return {
    measures,
    rows: groups,
    totals: measures.map((measure) => measureRows(rows, measure)),
  }
}
