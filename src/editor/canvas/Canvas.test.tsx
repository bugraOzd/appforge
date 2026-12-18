import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Palette } from '../palette/Palette.tsx'
import { renderWithEditor } from '../testUtils.tsx'
import { Canvas } from './Canvas.tsx'

function renderCanvas() {
  return renderWithEditor(
    <>
      <Palette />
      <Canvas />
    </>,
  )
}

const card = (name: string) => screen.getByRole('group', { name })

describe('Canvas and palette', () => {
  it('shows a summary card per widget', () => {
    renderCanvas()
    const table = card('Table table')
    expect(within(table).getByText('Columns: 3 columns')).toBeInTheDocument()
    expect(within(table).getByText('Reads magType')).toBeInTheDocument()
    expect(screen.getAllByRole('group', { name: /^(Filter|Table|Chart|Detail) / })).toHaveLength(4)
  })

  it('lists every registered widget in the palette', () => {
    renderCanvas()
    const palette = screen.getByRole('navigation', { name: 'Widget palette' })
    expect(
      within(palette)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Add', 'Add', 'Add', 'Add'])
    expect(within(palette).getByRole('button', { name: 'Add Chart' })).toBeInTheDocument()
  })

  it('adds a widget from the palette and selects it', () => {
    const { store } = renderCanvas()
    fireEvent.click(screen.getByRole('button', { name: 'Add Table' }))
    expect(card('Table table1')).toHaveAttribute('aria-current', 'true')
    expect(within(card('Table table1')).getByText('Dataset: earthquakes')).toBeInTheDocument()
    expect(store.getState().document.layout.at(-1)).toMatchObject({ i: 'table1', x: 0, w: 6, h: 6 })
  })

  it('selects a card by click or keyboard and clears the selection on empty canvas', () => {
    const { store } = renderCanvas()
    fireEvent.click(card('Detail detail'))
    expect(store.getState().editor.selectedWidgetId).toBe('detail')

    fireEvent.keyDown(card('Chart chart'), { key: 'Enter' })
    expect(card('Chart chart')).toHaveAttribute('aria-current', 'true')
    expect(card('Detail detail')).not.toHaveAttribute('aria-current')

    fireEvent.click(screen.getByRole('region', { name: 'Canvas' }))
    expect(store.getState().editor.selectedWidgetId).toBeNull()
  })

  it('deletes a widget with its button or the Delete key', () => {
    const { store } = renderCanvas()
    fireEvent.click(screen.getByRole('button', { name: 'Delete filter' }))
    expect(screen.queryByRole('group', { name: 'Filter filter' })).not.toBeInTheDocument()

    fireEvent.keyDown(card('Table table'), { key: 'Delete' })
    expect(screen.queryByRole('group', { name: 'Table table' })).not.toBeInTheDocument()
    expect(store.getState().document.widgets.map((widget) => widget.id)).toEqual([
      'chart',
      'detail',
    ])
  })

  it('shows a hint on an empty canvas', () => {
    renderCanvas()
    for (const name of ['filter', 'table', 'chart', 'detail']) {
      fireEvent.click(screen.getByRole('button', { name: `Delete ${name}` }))
    }
    expect(screen.getByText(/Drag a widget here/)).toBeInTheDocument()
  })
})
