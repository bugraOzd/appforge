import { fireEvent, screen, within } from '@testing-library/react'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { fixtureDocument } from '../../runtime/testFixtures.ts'
import type { AppDocument, DatasetSource } from '../../schema/index.ts'
import { widgetSelected, type EditorStore } from '../store.ts'
import { renderWithEditor } from '../testUtils.tsx'
import { PropertyPanel } from './PropertyPanel.tsx'

function select(store: EditorStore, id: string) {
  act(() => {
    store.dispatch(widgetSelected(id))
  })
}

function propsOf(store: EditorStore, id: string) {
  return store.getState().document.widgets.find((widget) => widget.id === id)?.props
}

describe('PropertyPanel', () => {
  it('shows an empty state when nothing is selected', () => {
    renderWithEditor(<PropertyPanel />)
    expect(screen.getByText('No widget selected')).toBeInTheDocument()
  })

  it('edits table columns and keeps their order', async () => {
    const { store } = renderWithEditor(<PropertyPanel />)
    select(store, 'table')
    expect(screen.getByRole('heading', { name: 'Table' })).toBeInTheDocument()

    const columns = await screen.findByRole('group', { name: 'Columns' })
    expect(
      within(columns)
        .getAllByRole<HTMLInputElement>('checkbox')
        .map((box) => [box.closest('label')?.textContent, box.checked]),
    ).toEqual([
      ['time', false],
      ['place', true],
      ['mag', true],
      ['magType', true],
    ])

    fireEvent.click(within(columns).getByRole('checkbox', { name: 'mag' }))
    fireEvent.click(within(columns).getByRole('checkbox', { name: 'time' }))
    expect(propsOf(store, 'table')?.columns).toEqual(['place', 'magType', 'time'])
  })

  it('sets and clears an optional column', async () => {
    const { store } = renderWithEditor(<PropertyPanel />)
    select(store, 'table')
    const filterField = await screen.findByRole('combobox', { name: 'Filter field' })

    fireEvent.change(filterField, { target: { value: 'magType' } })
    expect(propsOf(store, 'table')?.filterField).toBe('magType')

    fireEvent.change(filterField, { target: { value: '' } })
    expect(propsOf(store, 'table')).not.toHaveProperty('filterField')
  })

  it('switches the chart measure to an average of a column and clears the bucket', async () => {
    const { store } = renderWithEditor(<PropertyPanel />)
    select(store, 'chart')

    const measure = screen.getByRole('group', { name: 'Measure' })
    fireEvent.change(within(measure).getByRole('combobox', { name: 'Type' }), {
      target: { value: '2' },
    })
    expect(propsOf(store, 'chart')?.measure).toEqual({ avg: '' })

    const column = await within(measure).findByRole('combobox', { name: 'Column' })
    fireEvent.change(column, { target: { value: 'mag' } })
    expect(propsOf(store, 'chart')?.measure).toEqual({ avg: 'mag' })

    const groupBy = screen.getByRole('group', { name: 'Group by' })
    fireEvent.change(within(groupBy).getByRole('combobox', { name: 'Bucket' }), {
      target: { value: '' },
    })
    expect(propsOf(store, 'chart')?.groupBy).toEqual({ field: 'time' })
  })

  it("changes the dataset and lists that dataset's columns", async () => {
    const document: AppDocument = {
      ...fixtureDocument(),
      datasets: [
        { id: 'earthquakes', source: { type: 'csv', url: '/data/earthquakes.csv' } },
        { id: 'stations', source: { type: 'csv', url: '/data/stations.csv' } },
      ],
    }
    const loader = async (source: DatasetSource) =>
      source.type === 'csv' && source.url === '/data/stations.csv'
        ? [{ code: 'ABC', elevation: 12 }]
        : [{ time: 't', mag: 1 }]
    const { store } = renderWithEditor(<PropertyPanel />, { document, loader })
    select(store, 'filter')

    await screen.findByRole('option', { name: 'mag' })
    fireEvent.change(screen.getByRole('combobox', { name: 'Dataset' }), {
      target: { value: 'stations' },
    })
    expect(propsOf(store, 'filter')?.dataset).toBe('stations')
    expect(await screen.findByRole('option', { name: 'elevation' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'mag' })).not.toBeInTheDocument()
  })

  it('falls back to text inputs when the dataset cannot be loaded', async () => {
    const { store } = renderWithEditor(<PropertyPanel />, {
      loader: () => Promise.reject(new Error('offline')),
    })
    select(store, 'detail')
    const input = await screen.findByRole('textbox', { name: 'Fields (comma separated)' })
    expect(input).toHaveValue('place, mag')
    fireEvent.change(input, { target: { value: 'place, depth' } })
    expect(propsOf(store, 'detail')?.fields).toEqual(['place', 'depth'])
  })

  it('deletes the selected widget', () => {
    const { store } = renderWithEditor(<PropertyPanel />)
    select(store, 'detail')
    fireEvent.click(screen.getByRole('button', { name: 'Delete widget' }))
    expect(propsOf(store, 'detail')).toBeUndefined()
    expect(screen.getByText('No widget selected')).toBeInTheDocument()
  })
})
