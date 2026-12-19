import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AppDocument } from '../../../schema/index.ts'
import { AppRuntime } from '../../AppRuntime.tsx'
import { fixtureDocument, fixtureRows } from '../../testFixtures.ts'

const loader = vi.fn(async () => fixtureRows)

/** The chart counts per magType and writes the selected group; the table filters on it. */
function withSelectableChart(chartProps: Record<string, unknown> = {}): AppDocument {
  const doc = fixtureDocument()
  doc.variables.push({ id: 'picked', type: 'string', default: null })
  const chart = doc.widgets.find((widget) => widget.id === 'chart')!
  chart.props = {
    dataset: 'earthquakes',
    groupBy: { field: 'magType' },
    measure: 'count',
    ...chartProps,
  }
  chart.writes = { selected: 'picked' }
  delete chart.filters
  doc.widgets[1]!.filters = [{ variable: 'picked', field: 'magType', op: 'equals' }]
  return doc
}

async function tableRowCount() {
  const table = await screen.findByRole('table')
  return within(table).getAllByRole('row').length - 1
}

describe('ChartWidget', () => {
  it('writes the selected group, which filters other widgets, and All clears it', async () => {
    render(<AppRuntime document={withSelectableChart()} loader={loader} />)
    const pick = await screen.findByRole('combobox', { name: 'Selected magType' })
    expect(
      within(pick)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['All', 'mb', 'ml', 'mww'])
    fireEvent.change(pick, { target: { value: 'ml' } })
    expect(await tableRowCount()).toBe(2)
    fireEvent.change(pick, { target: { value: '' } })
    expect(await tableRowCount()).toBe(4)
  })

  it('has no selection list when its output is not connected', async () => {
    render(<AppRuntime document={fixtureDocument()} loader={loader} />)
    expect(await screen.findByRole('figure', { name: 'Count per day of time' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: /^Selected/ })).not.toBeInTheDocument()
  })

  it('draws a pie only of counts or sums', async () => {
    const { unmount } = render(
      <AppRuntime
        document={withSelectableChart({ chartType: 'pie', measure: { sum: 'mag' } })}
        loader={loader}
      />,
    )
    expect(
      await screen.findByRole('figure', { name: 'Sum of mag per magType' }),
    ).toBeInTheDocument()
    unmount()

    render(
      <AppRuntime
        document={withSelectableChart({ chartType: 'pie', measure: { avg: 'mag' } })}
        loader={loader}
      />,
    )
    expect(await screen.findByText('A pie chart needs a count or a sum')).toBeInTheDocument()
  })
})
