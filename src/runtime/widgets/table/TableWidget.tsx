import { HTMLTable } from '@blueprintjs/core'
import { useMemo, useState, type KeyboardEvent } from 'react'
import type { Row, VariableValue } from '../../../schema/index.ts'
import { cellToText, sortRows, type SortDirection } from '../../filter.ts'
import type { WidgetComponentProps } from '../../widgetTypes.ts'
import { ConfigureHint } from '../ConfigureHint.tsx'
import { filterBySlot } from '../filterInput.ts'
import type { TableProps } from './index.ts'

function sameRow(row: Row, selected: VariableValue | undefined): boolean {
  if (selected === null || selected === undefined || typeof selected !== 'object') return false
  if (row === selected) return true
  const keys = Object.keys(row)
  return (
    keys.length === Object.keys(selected).length && keys.every((key) => row[key] === selected[key])
  )
}

export function TableWidget({
  props,
  rows,
  inputs,
  outputs,
  reads,
  write,
}: WidgetComponentProps<TableProps>) {
  const [sort, setSort] = useState<{ field: string; direction: SortDirection } | null>(null)

  const visibleRows = useMemo(() => {
    const filtered = filterBySlot(rows, inputs, reads, props.filterField)
    return sort ? sortRows(filtered, sort.field, sort.direction) : filtered
  }, [rows, inputs, reads, props.filterField, sort])

  const toggleSort = (field: string) =>
    setSort((current) =>
      current?.field === field && current.direction === 'asc'
        ? { field, direction: 'desc' }
        : { field, direction: 'asc' },
    )

  const onRowKeyDown = (event: KeyboardEvent, row: Row) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      write('selectedRow', row)
    }
  }

  if (props.columns.length === 0) return <ConfigureHint title="Choose columns to show" />

  return (
    <div className="af-table-scroll">
      <HTMLTable compact interactive striped className="af-table">
        <caption className="af-visually-hidden">{`${visibleRows.length} rows`}</caption>
        <thead>
          <tr>
            {props.columns.map((column) => (
              <th
                key={column}
                scope="col"
                aria-sort={
                  sort?.field === column
                    ? sort.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                }
              >
                <button type="button" className="af-sort-button" onClick={() => toggleSort(column)}>
                  {column}
                  <span aria-hidden="true">
                    {sort?.field === column ? (sort.direction === 'asc' ? ' ▲' : ' ▼') : ''}
                  </span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleRows.map((row, index) => {
            const selected = sameRow(row, outputs['selectedRow'])
            return (
              <tr
                key={index}
                tabIndex={0}
                aria-selected={selected}
                className={selected ? 'af-row-selected' : undefined}
                onClick={() => write('selectedRow', row)}
                onKeyDown={(event) => onRowKeyDown(event, row)}
              >
                {props.columns.map((column) => (
                  <td key={column}>{cellToText(row[column])}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </HTMLTable>
    </div>
  )
}
