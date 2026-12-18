import { HTMLTable } from '@blueprintjs/core'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Row, VariableValue } from '../../../schema/index.ts'
import { cellToText, sortRows, type SortDirection } from '../../filter.ts'
import type { WidgetComponentProps } from '../../widgetTypes.ts'
import { ConfigureHint } from '../ConfigureHint.tsx'
import { filterBySlot } from '../filterInput.ts'
import type { TableProps } from './index.ts'
import { useScrollViewport } from './useScrollViewport.ts'
import { TABLE_ROW_HEIGHT, nextRowIndex, scrollTopToShow, visibleRange } from './virtualRows.ts'

function sameRow(row: Row, selected: VariableValue | undefined): boolean {
  if (selected === null || selected === undefined || typeof selected !== 'object') return false
  if (row === selected) return true
  const keys = Object.keys(row)
  return (
    keys.length === Object.keys(selected).length && keys.every((key) => row[key] === selected[key])
  )
}

/**
 * A sortable table that renders only the rows in view (virtualization), so
 * tens of thousands of rows stay responsive. Keyboard users move between
 * rows with the arrow keys, Page Up/Down, Home and End, and select with Enter
 * or Space; the table body is a single tab stop.
 */
export function TableWidget({
  props,
  rows,
  inputs,
  outputs,
  reads,
  write,
}: WidgetComponentProps<TableProps>) {
  const [sort, setSort] = useState<{ field: string; direction: SortDirection } | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLTableSectionElement>(null)
  // Set when a key moved the active row; it is focused once it has rendered.
  const focusRequestRef = useRef<number | null>(null)
  const viewport = useScrollViewport(scrollRef)

  const visibleRows = useMemo(() => {
    const filtered = filterBySlot(rows, inputs, reads, props.filterField)
    return sort ? sortRows(filtered, sort.field, sort.direction) : filtered
  }, [rows, inputs, reads, props.filterField, sort])

  const active = Math.min(activeIndex, Math.max(visibleRows.length - 1, 0))
  const { start, end } = visibleRange(visibleRows.length, viewport.firstVisibleRow, viewport.height)
  // The active row is the tab stop; if it is scrolled out of the rendered
  // window, the first rendered row takes its place so the table stays reachable.
  const tabStop = active >= start && active < end ? active : start

  useEffect(() => {
    const index = focusRequestRef.current
    if (index === null) return
    const row = scrollRef.current?.querySelector<HTMLElement>(`tr[data-index="${index}"]`)
    if (!row) return
    focusRequestRef.current = null
    row.focus({ preventScroll: true })
  })

  const toggleSort = (field: string) =>
    setSort((current) =>
      current?.field === field && current.direction === 'asc'
        ? { field, direction: 'desc' }
        : { field, direction: 'asc' },
    )

  const moveTo = (index: number) => {
    const container = scrollRef.current
    if (container) {
      const headerHeight = headerRef.current?.offsetHeight ?? 0
      const height = container.clientHeight || viewport.height
      const top = scrollTopToShow(index, container.scrollTop, height, headerHeight)
      if (top !== container.scrollTop) viewport.scrollTo(top)
    }
    focusRequestRef.current = index
    setActiveIndex(index)
  }

  const onRowKeyDown = (event: KeyboardEvent, index: number, row: Row) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      write('selectedRow', row)
      return
    }
    const pageSize = Math.max(1, Math.floor(viewport.height / TABLE_ROW_HEIGHT) - 1)
    const next = nextRowIndex(event.key, index, visibleRows.length, pageSize)
    if (next === null) return
    event.preventDefault()
    moveTo(next)
  }

  if (props.columns.length === 0) return <ConfigureHint title="Choose columns to show" />

  const spacer = (rowCount: number, key: string) =>
    rowCount > 0 ? (
      <tr key={key} aria-hidden="true" className="af-table-spacer">
        <td colSpan={props.columns.length} style={{ height: rowCount * TABLE_ROW_HEIGHT }} />
      </tr>
    ) : null

  return (
    <div className="af-table-scroll" ref={scrollRef} onScroll={viewport.onScroll}>
      <HTMLTable compact interactive className="af-table" aria-rowcount={visibleRows.length + 1}>
        <caption className="af-visually-hidden">{`${visibleRows.length} rows`}</caption>
        <thead ref={headerRef}>
          <tr aria-rowindex={1}>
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
          {spacer(start, 'before')}
          {visibleRows.slice(start, end).map((row, offset) => {
            const index = start + offset
            const selected = sameRow(row, outputs['selectedRow'])
            const classes = [index % 2 === 1 ? 'af-row-odd' : '', selected ? 'af-row-selected' : '']
            return (
              <tr
                key={index}
                data-index={index}
                aria-rowindex={index + 2}
                tabIndex={index === tabStop ? 0 : -1}
                aria-selected={selected}
                className={classes.join(' ').trim() || undefined}
                style={{ height: TABLE_ROW_HEIGHT }}
                onFocus={() => setActiveIndex(index)}
                onClick={() => {
                  setActiveIndex(index)
                  write('selectedRow', row)
                }}
                onKeyDown={(event) => onRowKeyDown(event, index, row)}
              >
                {props.columns.map((column) => {
                  const text = cellToText(row[column])
                  return (
                    <td key={column} title={text}>
                      {text}
                    </td>
                  )
                })}
              </tr>
            )
          })}
          {spacer(visibleRows.length - end, 'after')}
        </tbody>
      </HTMLTable>
    </div>
  )
}
