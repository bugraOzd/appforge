import { HTMLTable } from '@blueprintjs/core'
import { useMemo, useState } from 'react'
import { describeMeasure, type Measure } from '../../aggregate.ts'
import type { SortDirection } from '../../filter.ts'
import type { WidgetComponentProps } from '../../widgetTypes.ts'
import { formatMeasure } from '../chart/format.ts'
import { ConfigureHint } from '../ConfigureHint.tsx'
import { EmptyState } from '../EmptyState.tsx'
import type { PivotProps } from './index.ts'
import { pivotTable } from './pivotTable.ts'

function header(measure: Measure): string {
  return measure === 'count' ? 'Rows' : describeMeasure(measure)
}

/**
 * A summary table: one row per group with its row count and the summary of
 * each value column, a total row, and sortable columns. With its `selected`
 * output connected, a group's button writes the group key (again: `null`).
 */
export function PivotWidget({
  props,
  rows,
  unfilteredRowCount,
  outputs,
  write,
}: WidgetComponentProps<PivotProps>) {
  const [sort, setSort] = useState<{ column: number; direction: SortDirection } | null>(null)
  const table = useMemo(
    () => pivotTable(rows, props.groupBy, props.values, props.summary, sort),
    [rows, props.groupBy, props.values, props.summary, sort],
  )
  const selectable = 'selected' in outputs
  const current = outputs['selected']
  const selected = typeof current === 'string' ? current : null

  if (props.groupBy.field === '') return <ConfigureHint title="Choose a column to group by" />
  if (table.rows.length === 0) {
    const narrowed = rows.length < unfilteredRowCount
    return (
      <EmptyState
        icon="search"
        title={narrowed ? 'No data for this filter' : 'No data to show'}
        description={
          narrowed
            ? 'No rows match the current filter.'
            : `No rows have a value in "${props.groupBy.field}".`
        }
      />
    )
  }

  const groupLabel =
    props.groupBy.bucket === undefined
      ? props.groupBy.field
      : `${props.groupBy.bucket} of ${props.groupBy.field}`
  const headers = [groupLabel, ...table.measures.map(header)]
  const toggleSort = (column: number) =>
    setSort((previous) =>
      previous?.column === column && previous.direction === 'asc'
        ? { column, direction: 'desc' }
        : { column, direction: 'asc' },
    )

  return (
    <div className="af-table-scroll">
      <HTMLTable compact className="af-table af-pivot">
        <caption className="af-visually-hidden">{`${groupLabel}: ${table.rows.length} groups`}</caption>
        <thead>
          <tr>
            {headers.map((text, column) => (
              <th
                key={column}
                scope="col"
                aria-sort={
                  sort?.column === column
                    ? sort.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
              >
                <button type="button" className="af-sort-button" onClick={() => toggleSort(column)}>
                  {text}
                  <span aria-hidden="true">
                    {sort?.column === column ? (sort.direction === 'asc' ? ' ▲' : ' ▼') : ''}
                  </span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((group, index) => (
            <tr
              key={group.key}
              className={[
                index % 2 === 1 ? 'af-row-odd' : '',
                group.key === selected ? 'af-row-selected' : '',
              ].join(' ')}
            >
              <th scope="row">
                {selectable ? (
                  <button
                    type="button"
                    className="af-pivot-group"
                    aria-pressed={group.key === selected}
                    onClick={() => write('selected', group.key === selected ? null : group.key)}
                  >
                    {group.key}
                  </button>
                ) : (
                  group.key
                )}
              </th>
              {group.values.map((value, column) => (
                <td key={column}>{formatMeasure(value, table.measures[column] ?? 'count')}</td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            {table.totals.map((value, column) => (
              <td key={column}>{formatMeasure(value, table.measures[column] ?? 'count')}</td>
            ))}
          </tr>
        </tfoot>
      </HTMLTable>
    </div>
  )
}
