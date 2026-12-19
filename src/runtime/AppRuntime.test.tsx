import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AppDocument } from '../schema/index.ts'
import { AppRuntime } from './AppRuntime.tsx'
import { fixtureDocument, fixtureRows } from './testFixtures.ts'

const loader = vi.fn(async () => fixtureRows)

async function renderRuntime(document: AppDocument = fixtureDocument()) {
  render(<AppRuntime document={document} loader={loader} />)
  return screen.findByRole('table')
}

function bodyRows(table: HTMLElement) {
  return within(table).getAllByRole<HTMLTableRowElement>('row').slice(1)
}

function detail() {
  return screen.getByText('place', { selector: 'dt' }).closest('dl') as HTMLElement
}

describe('AppRuntime', () => {
  it('renders all rows when the filter is "All"', async () => {
    const table = await renderRuntime()
    expect(bodyRows(table)).toHaveLength(4)
    expect(screen.getByRole('combobox', { name: 'magType' })).toHaveValue('')
    expect(screen.getByText('Nothing selected')).toBeInTheDocument()
  })

  it('narrows the table when a filter value is chosen, and "All" resets it', async () => {
    const table = await renderRuntime()
    const select = screen.getByRole('combobox', { name: 'magType' })
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['All', 'mb', 'ml', 'mww'])

    fireEvent.change(select, { target: { value: 'ml' } })
    expect(bodyRows(table).map((row) => row.cells[0]?.textContent)).toEqual([
      'Borrego Springs, CA',
      'Anchorage, AK',
    ])

    fireEvent.change(select, { target: { value: '' } })
    expect(bodyRows(table)).toHaveLength(4)
  })

  it('shows the clicked row in the detail panel and highlights it', async () => {
    const table = await renderRuntime()
    const row = bodyRows(table)[1]!
    fireEvent.click(row)

    expect(row).toHaveAttribute('aria-selected', 'true')
    expect(within(detail()).getByText('Borrego Springs, CA')).toBeInTheDocument()
    expect(within(detail()).getByText('3.36')).toBeInTheDocument()
  })

  it('selects rows with the keyboard', async () => {
    const table = await renderRuntime()
    const row = bodyRows(table)[3]!
    row.focus()
    fireEvent.keyDown(row, { key: 'Enter' })
    expect(within(detail()).getByText('Ridgecrest, CA')).toBeInTheDocument()

    const other = bodyRows(table)[0]!
    fireEvent.keyDown(other, { key: ' ' })
    expect(within(detail()).getByText('Kintinku, Tanzania')).toBeInTheDocument()
  })

  it('propagates Filter to Table to Detail', async () => {
    const table = await renderRuntime()
    fireEvent.change(screen.getByRole('combobox', { name: 'magType' }), {
      target: { value: 'mww' },
    })
    const rows = bodyRows(table)
    expect(rows).toHaveLength(1)
    fireEvent.click(rows[0]!)
    expect(within(detail()).getByText('5.5')).toBeInTheDocument()
  })

  it('sorts by a column header and toggles the direction', async () => {
    const table = await renderRuntime()
    const magHeader = screen.getByRole('columnheader', { name: /mag$/ })
    const button = within(magHeader).getByRole('button')

    fireEvent.click(button)
    expect(magHeader).toHaveAttribute('aria-sort', 'ascending')
    expect(bodyRows(table).map((row) => row.cells[1]?.textContent)).toEqual([
      '2.1',
      '3.36',
      '4.2',
      '5.5',
    ])

    fireEvent.click(button)
    expect(magHeader).toHaveAttribute('aria-sort', 'descending')
    expect(bodyRows(table)[0]?.cells[1]).toHaveTextContent('5.5')
  })

  it('renders widgets in reading order, so Tab follows the layout', async () => {
    await renderRuntime()
    // The fixture lists widgets as filter, table, chart, detail; the table is below the others.
    expect(
      [...document.querySelectorAll('.af-widget')].map((element) =>
        element.getAttribute('data-widget-id'),
      ),
    ).toEqual(['filter', 'chart', 'detail', 'table'])
  })

  it('renders the chart with a descriptive label', async () => {
    await renderRuntime()
    expect(screen.getByRole('figure', { name: 'Count per day of time' })).toBeInTheDocument()
  })

  it('filters on the column a filter names, whatever the variable is called', async () => {
    const doc = fixtureDocument()
    doc.variables[0] = { id: 'choice', type: 'string', default: 'mb' }
    doc.widgets[0]!.writes = { value: 'choice' }
    doc.widgets[1]!.filters = [{ variable: 'choice', field: 'magType', op: 'equals' }]
    doc.widgets[2]!.filters = [{ variable: 'choice', field: 'magType', op: 'equals' }]
    const table = await renderRuntime(doc)
    expect(bodyRows(table)).toHaveLength(1)
    expect(screen.getByRole('combobox', { name: 'magType' })).toHaveValue('mb')
  })

  it('combines several filters, including list and range variables', async () => {
    const doc = fixtureDocument()
    doc.variables.push(
      { id: 'types', type: 'list', default: ['ml', 'mww'] },
      { id: 'strong', type: 'range', default: { from: 3, to: null } },
    )
    doc.widgets[1]!.filters = [
      { variable: 'magType', field: 'magType', op: 'equals' },
      { variable: 'types', field: 'magType', op: 'in' },
      { variable: 'strong', field: 'mag', op: 'between' },
    ]
    const table = await renderRuntime(doc)
    // ml or mww, magnitude 3 or more: Borrego Springs (3.36) and Ridgecrest (5.5).
    expect(bodyRows(table).map((row) => row.cells[0]?.textContent)).toEqual([
      'Borrego Springs, CA',
      'Ridgecrest, CA',
    ])

    fireEvent.change(screen.getByRole('combobox', { name: 'magType' }), {
      target: { value: 'ml' },
    })
    expect(bodyRows(table).map((row) => row.cells[0]?.textContent)).toEqual(['Borrego Springs, CA'])
  })

  it('asks for the missing setting when a widget is not configured yet', async () => {
    const doc = fixtureDocument()
    const props: Record<string, Record<string, unknown>> = {
      filter: { dataset: 'earthquakes', field: '' },
      table: { dataset: 'earthquakes', columns: [] },
      chart: { dataset: 'earthquakes', groupBy: { field: '' }, measure: 'count' },
      detail: { fields: [] },
    }
    doc.widgets = doc.widgets.map((widget) => ({ ...widget, props: props[widget.id]! }))
    render(<AppRuntime document={doc} loader={loader} />)

    for (const title of [
      'Choose a field to filter by',
      'Choose columns to show',
      'Choose a column to group by',
      'Choose fields to show',
    ]) {
      expect(await screen.findByText(title)).toBeInTheDocument()
    }
  })

  it('asks for the column to measure', async () => {
    const doc = fixtureDocument()
    doc.widgets[2]!.props = {
      dataset: 'earthquakes',
      groupBy: { field: 'magType' },
      measure: { avg: '' },
    }
    render(<AppRuntime document={doc} loader={loader} />)
    expect(await screen.findByText('Choose a column to measure')).toBeInTheDocument()
  })

  it('says when the filter leaves the chart without data', async () => {
    const doc = fixtureDocument()
    doc.variables[0]!.default = 'nothing-matches'
    render(<AppRuntime document={doc} loader={loader} />)
    expect(await screen.findByText('No data for this filter')).toBeInTheDocument()
  })

  it('shows every validation error instead of rendering an invalid document', () => {
    const doc = fixtureDocument()
    doc.widgets[1]!.filters = [{ variable: 'missing', field: 'magType', op: 'equals' }]
    doc.layout.pop()
    render(<AppRuntime document={doc} loader={loader} />)

    const alert = screen.getByText('This app document has problems').closest('.bp6-callout')
    expect(alert).not.toBeNull()
    const items = within(alert as HTMLElement).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'Table "table": filter 1 uses the variable "missing", which does not exist. widgets.1.filters.0.variable',
      'Detail "detail": it has no place on the canvas. widgets.3',
    ])
  })

  it('shows a dataset load error inside the widgets that use it', async () => {
    const failing = vi.fn(async () => {
      throw new Error('HTTP 500')
    })
    render(<AppRuntime document={fixtureDocument()} loader={failing} />)
    await waitFor(() => expect(screen.getAllByText('HTTP 500')).toHaveLength(3))
    expect(screen.getByText('Nothing selected')).toBeInTheDocument()
  })
})
