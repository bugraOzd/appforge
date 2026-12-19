import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AppDocument } from '../../../schema/index.ts'
import { AppRuntime } from '../../AppRuntime.tsx'
import { fixtureDocument, fixtureRows } from '../../testFixtures.ts'

const loader = vi.fn(async () => fixtureRows)

function withSearch(): AppDocument {
  const doc = fixtureDocument()
  doc.variables.push({ id: 'search', type: 'string', default: null })
  doc.widgets.push({ id: 'search', type: 'search', props: {}, writes: { value: 'search' } })
  doc.layout.push({ i: 'search', x: 0, y: 10, w: 3, h: 2 })
  doc.widgets[1]!.filters = [{ variable: 'search', field: '*', op: 'contains' }]
  return doc
}

async function places() {
  const table = await screen.findByRole('table')
  return within(table)
    .getAllByRole<HTMLTableRowElement>('row')
    .slice(1)
    .map((row) => row.cells[0]?.textContent)
}

describe('SearchWidget', () => {
  it('filters the table by every word typed, after a short pause', async () => {
    render(<AppRuntime document={withSearch()} loader={loader} />)
    expect(await places()).toHaveLength(4)

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), {
      target: { value: 'ca ml' },
    })
    // Not yet: the variable is written once typing pauses.
    expect(await places()).toHaveLength(4)
    await waitFor(async () => expect(await places()).toEqual(['Borrego Springs, CA']))
  })

  it('clears with Escape, and an empty box filters nothing', async () => {
    render(<AppRuntime document={withSearch()} loader={loader} />)
    const box = await screen.findByRole('searchbox', { name: 'Search' })
    fireEvent.change(box, { target: { value: 'anchorage' } })
    await waitFor(async () => expect(await places()).toEqual(['Anchorage, AK']))

    fireEvent.keyDown(box, { key: 'Escape' })
    expect(box).toHaveValue('')
    expect(await places()).toHaveLength(4)
  })

  it('shows its own label', async () => {
    const doc = withSearch()
    doc.widgets.at(-1)!.props = { label: 'Find a place' }
    render(<AppRuntime document={doc} loader={loader} />)
    expect(await screen.findByRole('searchbox', { name: 'Find a place' })).toBeInTheDocument()
  })
})
