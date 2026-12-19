import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AppDocument } from '../../../schema/index.ts'
import { AppRuntime } from '../../AppRuntime.tsx'
import { fixtureDocument, fixtureRows } from '../../testFixtures.ts'

const loader = vi.fn(async () => fixtureRows)

function withRange(field: string, kind: 'number' | 'date'): AppDocument {
  const doc = fixtureDocument()
  doc.variables.push({ id: 'span', type: 'range', default: null })
  doc.widgets.push({
    id: 'range',
    type: 'range',
    props: { dataset: 'earthquakes', field, kind },
    writes: { value: 'span' },
  })
  doc.layout.push({ i: 'range', x: 0, y: 10, w: 3, h: 3 })
  // A filter with no column would be a validation error, so only add one with a column.
  if (field !== '') doc.widgets[1]!.filters = [{ variable: 'span', field, op: 'between' }]
  return doc
}

async function places() {
  const table = await screen.findByRole('table')
  return within(table)
    .getAllByRole<HTMLTableRowElement>('row')
    .slice(1)
    .map((row) => row.cells[0]?.textContent)
}

describe('RangeWidget', () => {
  it('filters numbers, hints the column bounds, and clears', async () => {
    render(<AppRuntime document={withRange('mag', 'number')} loader={loader} />)
    const range = await screen.findByRole('group', { name: 'mag' })
    const from = within(range).getByRole('spinbutton', { name: 'From' })
    const to = within(range).getByRole('spinbutton', { name: 'To' })
    expect(from).toHaveAttribute('placeholder', '2.1')
    expect(to).toHaveAttribute('placeholder', '5.5')

    fireEvent.change(from, { target: { value: '3' } })
    expect(await places()).toEqual(['Kintinku, Tanzania', 'Borrego Springs, CA', 'Ridgecrest, CA'])
    fireEvent.change(to, { target: { value: '4.5' } })
    expect(await places()).toEqual(['Kintinku, Tanzania', 'Borrego Springs, CA'])

    fireEvent.click(within(range).getByRole('button', { name: 'Clear' }))
    expect(from).toHaveValue(null)
    expect(await places()).toHaveLength(4)
  })

  it('filters dates, each end covering its whole day', async () => {
    const { container } = render(
      <AppRuntime document={withRange('time', 'date')} loader={loader} />,
    )
    const range = await screen.findByRole('group', { name: 'time' })
    // Date inputs have no ARIA role of their own.
    const [from, to] = container.querySelectorAll<HTMLInputElement>('input[type="date"]')
    expect(from).toHaveAttribute('placeholder', '2026-11-18')
    expect(within(range).getByText('To')).toBeInTheDocument()

    fireEvent.change(from!, { target: { value: '2026-11-19' } })
    fireEvent.change(to!, { target: { value: '2026-11-19' } })
    expect(await places()).toEqual(['Anchorage, AK'])
  })

  it('asks for a column first', async () => {
    render(<AppRuntime document={withRange('', 'number')} loader={loader} />)
    expect(await screen.findByText('Choose a column for the range')).toBeInTheDocument()
  })
})
