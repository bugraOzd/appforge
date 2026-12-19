import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AppDocument } from '../../../schema/index.ts'
import { AppRuntime } from '../../AppRuntime.tsx'
import { fixtureDocument, fixtureRows } from '../../testFixtures.ts'

const loader = vi.fn(async () => fixtureRows)

function withMetric(props: Record<string, unknown>, filtered = true): AppDocument {
  const doc = fixtureDocument()
  doc.widgets.push({
    id: 'metric',
    type: 'metric',
    props: { dataset: 'earthquakes', format: 'number', ...props },
    ...(filtered && { filters: [{ variable: 'magType', field: 'magType', op: 'equals' }] }),
  })
  doc.layout.push({ i: 'metric', x: 0, y: 10, w: 3, h: 3 })
  return doc
}

describe('MetricWidget', () => {
  it('shows a measure over the filtered rows and follows the filter', async () => {
    render(
      <AppRuntime
        document={withMetric({ measure: { sum: 'mag' }, decimals: 2 })}
        loader={loader}
      />,
    )
    const metric = await screen.findByRole('figure', { name: 'Sum of mag' })
    expect(within(metric).getByText('15.16')).toBeInTheDocument()
    expect(within(metric).getByText('4 rows')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('combobox', { name: 'magType' }), {
      target: { value: 'ml' },
    })
    expect(within(metric).getByText('5.46')).toBeInTheDocument()
    expect(within(metric).getByText('2 of 4 rows')).toBeInTheDocument()
  })

  it('uses its own label and format', async () => {
    render(
      <AppRuntime
        document={withMetric(
          { measure: 'count', label: 'Earthquakes', format: 'percent', decimals: 0 },
          false,
        )}
        loader={loader}
      />,
    )
    expect(await screen.findByRole('figure', { name: 'Earthquakes' })).toHaveTextContent(
      'Earthquakes400%4 rows',
    )
  })

  it('asks for a column, and says when the column has no numbers', async () => {
    const { unmount } = render(
      <AppRuntime document={withMetric({ measure: { avg: '' } })} loader={loader} />,
    )
    expect(await screen.findByText('Choose a column to measure')).toBeInTheDocument()
    unmount()

    render(<AppRuntime document={withMetric({ measure: { max: 'place' } })} loader={loader} />)
    expect(await screen.findByRole('figure', { name: 'Maximum of place' })).toHaveTextContent(
      'Maximum of place—No numbers in "place"',
    )
  })
})
