import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AppDocument } from '../../../schema/index.ts'
import { AppRuntime } from '../../AppRuntime.tsx'
import { fixtureDocument, fixtureRows } from '../../testFixtures.ts'

const loader = vi.fn(async () => fixtureRows)

function withPivot(): AppDocument {
  const doc = fixtureDocument()
  doc.variables.push({ id: 'type', type: 'string', default: null })
  doc.widgets.push({
    id: 'pivot',
    type: 'pivot',
    props: {
      dataset: 'earthquakes',
      groupBy: { field: 'magType' },
      values: ['mag'],
      summary: 'max',
    },
    writes: { selected: 'type' },
  })
  doc.layout.push({ i: 'pivot', x: 0, y: 10, w: 6, h: 6 })
  doc.widgets[1]!.filters = [{ variable: 'type', field: 'magType', op: 'equals' }]
  return doc
}

function textRows(table: HTMLElement) {
  return within(table)
    .getAllByRole<HTMLTableRowElement>('row')
    .map((row) => [...row.cells].map((cell) => cell.textContent?.replace(/[▲▼]/g, '').trim()))
}

async function pivot() {
  const caption = await screen.findByText('magType: 3 groups')
  return caption.closest('table') as HTMLElement
}

describe('PivotWidget', () => {
  it('shows a row per group with its count, the summary and a total', async () => {
    render(<AppRuntime document={withPivot()} loader={loader} />)
    expect(textRows(await pivot())).toEqual([
      ['magType', 'Rows', 'Maximum of mag'],
      ['mb', '1', '4.2'],
      ['ml', '2', '3.36'],
      ['mww', '1', '5.5'],
      ['Total', '4', '5.5'],
    ])
  })

  it('sorts by a column header', async () => {
    render(<AppRuntime document={withPivot()} loader={loader} />)
    const table = await pivot()
    // Twice: ascending, then descending.
    const header = within(table).getByRole('button', { name: 'Maximum of mag' })
    fireEvent.click(header)
    fireEvent.click(header)
    expect(within(table).getByRole('columnheader', { name: 'Maximum of mag' })).toHaveAttribute(
      'aria-sort',
      'descending',
    )
    expect(
      textRows(table)
        .slice(1, 4)
        .map((row) => row[0]),
    ).toEqual(['mww', 'mb', 'ml'])
  })

  it('writes the chosen group, which filters other widgets; choosing it again clears it', async () => {
    render(<AppRuntime document={withPivot()} loader={loader} />)
    const table = await pivot()
    const ml = within(table).getByRole('button', { name: 'ml' })
    expect(ml).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(ml)
    expect(ml).toHaveAttribute('aria-pressed', 'true')
    const quakes = screen.getAllByRole('table').find((candidate) => candidate !== table)!
    expect(within(quakes).getAllByRole('row')).toHaveLength(3)

    fireEvent.click(ml)
    expect(within(quakes).getAllByRole('row')).toHaveLength(5)
  })
})
