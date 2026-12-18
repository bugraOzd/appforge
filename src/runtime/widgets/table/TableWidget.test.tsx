import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Row } from '../../../schema/index.ts'
import { AppRuntime } from '../../AppRuntime.tsx'
import { fixtureDocument } from '../../testFixtures.ts'

const manyRows: Row[] = Array.from({ length: 10_000 }, (_, index) => ({
  time: `2026-11-${String((index % 28) + 1).padStart(2, '0')}T00:00:00.000Z`,
  place: `Place ${index}`,
  mag: index % 7,
  magType: index % 2 === 0 ? 'ml' : 'mb',
}))

async function renderTable() {
  render(<AppRuntime document={fixtureDocument()} loader={async () => manyRows} />)
  const table = await screen.findByRole('table')
  const scroller = table.closest('.af-table-scroll') as HTMLElement
  const bodyRows = () => within(table).getAllByRole<HTMLTableRowElement>('row').slice(1)
  const places = () => bodyRows().map((row) => row.cells[0]?.textContent)
  return { table, scroller, bodyRows, places }
}

describe('TableWidget with many rows', () => {
  it('renders only a window of rows but tells assistive technology the full count', async () => {
    const { table, bodyRows } = await renderTable()
    // jsdom has no layout: a 600 px fallback viewport (20 rows) plus 10 rows of overscan.
    expect(bodyRows()).toHaveLength(30)
    expect(table).toHaveAttribute('aria-rowcount', '10001')
    expect(bodyRows()[0]).toHaveAttribute('aria-rowindex', '2')
    expect(within(table).getByText('10000 rows')).toBeInTheDocument()
  })

  it('moves the window when scrolled', async () => {
    const { scroller, bodyRows, places } = await renderTable()
    fireEvent.scroll(scroller, { target: { scrollTop: 3000 } })
    // Row 100 is at the top; rows 90 to 129 are rendered.
    expect(places()[0]).toBe('Place 90')
    expect(bodyRows()).toHaveLength(40)
    expect(bodyRows()[0]).toHaveAttribute('aria-rowindex', '92')
  })

  it('keeps one tab stop and moves it with the keyboard', async () => {
    const { bodyRows, places } = await renderTable()
    expect(bodyRows().filter((row) => row.tabIndex === 0)).toHaveLength(1)

    bodyRows()[0]!.focus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(document.activeElement).toHaveTextContent('Place 1')
    expect(document.activeElement).toHaveAttribute('tabindex', '0')

    fireEvent.keyDown(document.activeElement!, { key: 'End' })
    expect(document.activeElement).toHaveTextContent('Place 9999')
    expect(places()).toContain('Place 9999')

    fireEvent.keyDown(document.activeElement!, { key: 'Home' })
    expect(document.activeElement).toHaveTextContent('Place 0')
  })

  it('selects the focused row with Enter after moving to it', async () => {
    const { bodyRows } = await renderTable()
    bodyRows()[0]!.focus()
    fireEvent.keyDown(document.activeElement!, { key: 'PageDown' })
    const focused = document.activeElement as HTMLTableRowElement
    fireEvent.keyDown(focused, { key: 'Enter' })
    expect(focused).toHaveAttribute('aria-selected', 'true')
    const detail = screen.getByText('place', { selector: 'dt' }).closest('dl') as HTMLElement
    expect(within(detail).getByText(focused.cells[0]!.textContent!)).toBeInTheDocument()
  })

  it('sorts and filters all rows, not only the rendered ones', async () => {
    const { places, table } = await renderTable()
    const sortByPlace = () => fireEvent.click(within(table).getByRole('button', { name: /^place/ }))
    sortByPlace()
    sortByPlace()
    // Descending: the last of 10,000 rows, which was never rendered, comes first.
    expect(places().slice(0, 2)).toEqual(['Place 9999', 'Place 9998'])

    fireEvent.change(screen.getByRole('combobox', { name: 'magType' }), {
      target: { value: 'mb' },
    })
    expect(within(table).getByText('5000 rows')).toBeInTheDocument()
  })
})
