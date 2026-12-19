import { fireEvent, screen, within } from '@testing-library/react'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { fixtureDocument } from '../../runtime/testFixtures.ts'
import { emptyDocument, widgetSelected, type EditorStore } from '../store.ts'
import { renderWithEditor } from '../testUtils.tsx'
import { PropertyPanel } from './PropertyPanel.tsx'

function select(store: EditorStore, id: string) {
  act(() => {
    store.dispatch(widgetSelected(id))
  })
}

function filtersOf(store: EditorStore, id: string) {
  return store.getState().document.widgets.find((widget) => widget.id === id)?.filters
}

function optionLabels(select: HTMLElement) {
  return within(select)
    .getAllByRole('option')
    .map((option) => option.textContent)
}

const filtersGroup = () => screen.getByRole('group', { name: 'Filters' })

describe('FiltersSection', () => {
  it('shows the current filters of a data widget', async () => {
    const { store } = renderWithEditor(<PropertyPanel />)
    select(store, 'table')
    const filter = within(filtersGroup()).getByRole('group', { name: 'Filter 1' })
    expect(within(filter).getByRole('combobox', { name: 'Variable' })).toHaveValue('magType')
    expect(within(filter).getByRole('combobox', { name: 'Match' })).toHaveValue('equals')
    expect(await within(filter).findByRole('combobox', { name: 'Column' })).toHaveValue('magType')
  })

  it('is not shown for widgets that cannot filter', () => {
    const { store } = renderWithEditor(<PropertyPanel />)
    select(store, 'detail')
    expect(screen.queryByRole('group', { name: 'Filters' })).not.toBeInTheDocument()
  })

  it('removes a filter, then adds one with the column proposed by the writing widget', () => {
    const { store } = renderWithEditor(<PropertyPanel />)
    select(store, 'chart')
    fireEvent.click(within(filtersGroup()).getByRole('button', { name: 'Remove filter' }))
    expect(filtersOf(store, 'chart')).toBeUndefined()
    expect(within(filtersGroup()).getByText('No filters: every row is used.')).toBeInTheDocument()

    fireEvent.click(within(filtersGroup()).getByRole('button', { name: 'Add filter' }))
    expect(filtersOf(store, 'chart')).toEqual([
      { variable: 'magType', field: 'magType', op: 'equals' },
    ])
  })

  it('offers operators that fit the variable type, and "Any column" only for contains', async () => {
    const document = fixtureDocument()
    document.variables.push(
      { id: 'range', type: 'range', default: null },
      { id: 'kinds', type: 'list', default: null },
    )
    const { store } = renderWithEditor(<PropertyPanel />, { document })
    select(store, 'table')
    const filter = within(filtersGroup()).getByRole('group', { name: 'Filter 1' })
    const match = within(filter).getByRole('combobox', { name: 'Match' })
    expect(optionLabels(match)).toEqual(['is', 'contains'])
    // Rows are not filterable values, so selectedQuake is not offered.
    expect(optionLabels(within(filter).getByRole('combobox', { name: 'Variable' }))).toEqual([
      'magType',
      'range',
      'kinds',
    ])

    const column = await within(filter).findByRole('combobox', { name: 'Column' })
    expect(optionLabels(column)).not.toContain('Any column')
    fireEvent.change(match, { target: { value: 'contains' } })
    fireEvent.change(column, { target: { value: '*' } })
    expect(filtersOf(store, 'table')).toEqual([{ variable: 'magType', field: '*', op: 'contains' }])

    // Back to "is": "any column" no longer applies, so the column is cleared.
    fireEvent.change(match, { target: { value: 'equals' } })
    expect(filtersOf(store, 'table')).toEqual([{ variable: 'magType', field: '', op: 'equals' }])

    // A range variable switches the operator to "is between".
    fireEvent.change(within(filter).getByRole('combobox', { name: 'Variable' }), {
      target: { value: 'range' },
    })
    expect(filtersOf(store, 'table')).toEqual([{ variable: 'range', field: '', op: 'between' }])
    expect(optionLabels(match)).toEqual(['is between'])
  })

  it('warns when the dataset has no such column', async () => {
    const document = fixtureDocument()
    document.widgets[1]!.filters = [{ variable: 'magType', field: 'region', op: 'equals' }]
    const { store } = renderWithEditor(<PropertyPanel />, { document })
    select(store, 'table')
    expect(
      await screen.findByText(
        /This dataset has no column "region", so the filter will match no rows/,
      ),
    ).toBeInTheDocument()
  })

  it('explains how to get a variable when there is none to filter on', () => {
    const document = emptyDocument(fixtureDocument().datasets)
    document.widgets = [
      { id: 'table', type: 'table', props: { dataset: 'earthquakes', columns: [] } },
    ]
    document.layout = [{ i: 'table', x: 0, y: 0, w: 6, h: 6 }]
    const { store } = renderWithEditor(<PropertyPanel />, { document })
    select(store, 'table')
    expect(
      within(filtersGroup()).getByText(/first connect the output of a Filter/),
    ).toBeInTheDocument()
    expect(within(filtersGroup()).queryByRole('button', { name: 'Add filter' })).toBeNull()
  })
})
