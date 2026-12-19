import { fireEvent, screen, within } from '@testing-library/react'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { addWidget, widgetSelected, type EditorStore } from '../store.ts'
import { renderWithEditor } from '../testUtils.tsx'
import { PropertyPanel } from './PropertyPanel.tsx'

function select(store: EditorStore, id: string) {
  act(() => {
    store.dispatch(widgetSelected(id))
  })
}

function widgetOf(store: EditorStore, id: string) {
  return store.getState().document.widgets.find((widget) => widget.id === id)
}

function optionLabels(select: HTMLElement) {
  return within(select)
    .getAllByRole('option')
    .map((option) => option.textContent)
}

describe('BindingsSection', () => {
  it('lists only variables of the slot type', () => {
    const { store } = renderWithEditor(<PropertyPanel />)
    select(store, 'table')
    const connections = screen.getByRole('region', { name: 'Connections' })
    expect(
      optionLabels(within(connections).getByRole('combobox', { name: 'Selected row' })),
    ).toEqual(['Not connected', 'selectedQuake (row)', 'New variable…'])
  })

  it('disconnects and reconnects a slot', () => {
    const { store } = renderWithEditor(<PropertyPanel />)
    select(store, 'detail')
    const row = screen.getByRole('combobox', { name: 'Row' })
    fireEvent.change(row, { target: { value: '' } })
    expect(widgetOf(store, 'detail')).not.toHaveProperty('reads')
    fireEvent.change(row, { target: { value: 'selectedQuake' } })
    expect(widgetOf(store, 'detail')?.reads).toEqual({ row: 'selectedQuake' })
  })

  it('creates a variable named after the filter field and connects it', async () => {
    const { store } = renderWithEditor(<PropertyPanel />)
    act(() => {
      store.dispatch(addWidget('filter'))
    })
    const field = await screen.findByRole('combobox', { name: 'Field' })
    fireEvent.change(field, { target: { value: 'place' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Value' }), {
      target: { value: '\u0000new' },
    })
    const name = screen.getByRole('textbox', { name: 'New text variable for "Value"' })
    expect(name).toHaveValue('place')
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))

    const { document } = store.getState()
    expect(document.variables.at(-1)).toEqual({ id: 'place', type: 'string', default: null })
    expect(widgetOf(store, 'filter1')?.writes).toEqual({ value: 'place' })
    expect(screen.getByRole('combobox', { name: 'Value' })).toHaveValue('place')
  })

  it('refuses an empty or taken name, and can cancel', () => {
    const { store } = renderWithEditor(<PropertyPanel />)
    select(store, 'table')
    fireEvent.change(screen.getByRole('combobox', { name: 'Selected row' }), {
      target: { value: '\u0000new' },
    })
    const name = screen.getByRole('textbox', { name: 'New row variable for "Selected row"' })
    expect(name).toHaveValue('selectedRow')

    fireEvent.change(name, { target: { value: 'selectedQuake' } })
    expect(
      screen.getByText('A variable called "selectedQuake" already exists.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled()

    fireEvent.change(name, { target: { value: ' ' } })
    expect(screen.getByText('Enter a name.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('combobox', { name: 'Selected row' })).toHaveValue('selectedQuake')
    expect(store.getState().document.variables).toHaveLength(2)
  })
})
