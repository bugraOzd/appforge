import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { registry } from '../../runtime/registry.ts'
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
    expect(within(table).getByText('Filter: magType = magType')).toBeInTheDocument()
    expect(screen.getAllByRole('group', { name: /^(Filter|Table|Chart|Detail) / })).toHaveLength(4)
  })

  it('lists every registered widget in the palette', () => {
    renderCanvas()
    const palette = screen.getByRole('navigation', { name: 'Widget palette' })
    expect(
      within(palette)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(Object.keys(registry).map(() => 'Add'))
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

  it('stretches the grid below the widgets, where drops would otherwise be refused', () => {
    const { container } = renderCanvas()
    const grid = container.querySelector<HTMLElement>('.react-grid-layout')
    // Widgets end at row 10; the tallest default widget is 6 rows; 60px per row.
    expect(grid?.style.minHeight).toBe(`${16 * 60}px`)
  })

  it('shows a hint on an empty canvas', () => {
    renderCanvas()
    for (const name of ['filter', 'table', 'chart', 'detail']) {
      fireEvent.click(screen.getByRole('button', { name: `Delete ${name}` }))
    }
    expect(screen.getByText(/Drag a widget here/)).toBeInTheDocument()
  })

  it('lists cards in reading order, so Tab follows the layout', () => {
    renderCanvas()
    expect(
      screen
        .getAllByRole('group', { name: /^(Filter|Table|Chart|Detail) / })
        .map((element) => element.getAttribute('data-widget-id')),
    ).toEqual(['filter', 'chart', 'detail', 'table'])
  })

  it('moves a card with the arrow keys, keeps focus on it and announces the result', () => {
    const { store } = renderCanvas()
    card('Chart chart').focus()
    fireEvent.keyDown(card('Chart chart'), { key: 'ArrowRight' })
    expect(store.getState().document.layout.find((item) => item.i === 'chart')).toMatchObject({
      x: 4,
      y: 0,
    })
    expect(card('Chart chart')).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('Chart chart moved to column 5, row 1.')

    fireEvent.keyDown(card('Filter filter'), { key: 'ArrowUp' })
    expect(screen.getByRole('status')).toHaveTextContent(
      'Filter filter cannot move further that way.',
    )
  })

  it('resizes a card with Shift and the arrow keys', () => {
    const { store } = renderCanvas()
    fireEvent.keyDown(card('Filter filter'), { key: 'ArrowDown', shiftKey: true })
    expect(store.getState().document.layout.find((item) => item.i === 'filter')).toMatchObject({
      w: 3,
      h: 3,
    })
    expect(screen.getByRole('status')).toHaveTextContent(
      'Filter filter is now 3 columns wide and 3 rows high.',
    )
  })

  it('ignores arrow keys with Ctrl, Alt or Meta and keys from inside a card', () => {
    const { store } = renderCanvas()
    const before = store.getState().document.layout
    fireEvent.keyDown(card('Chart chart'), { key: 'ArrowRight', ctrlKey: true })
    fireEvent.keyDown(within(card('Chart chart')).getByRole('button'), { key: 'ArrowRight' })
    expect(store.getState().document.layout).toBe(before)
  })

  it('explains the keyboard controls on every card', () => {
    renderCanvas()
    expect(card('Table table')).toHaveAccessibleDescription(/arrow keys to move it/)
  })

  it('moves focus to the next card after a delete, and to the canvas after the last', () => {
    renderCanvas()
    card('Chart chart').focus()
    fireEvent.keyDown(card('Chart chart'), { key: 'Delete' })
    expect(card('Detail detail')).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: 'Delete table' }))
    expect(card('Detail detail')).toHaveFocus()

    fireEvent.keyDown(card('Detail detail'), { key: 'Delete' })
    expect(card('Filter filter')).toHaveFocus()
    fireEvent.keyDown(card('Filter filter'), { key: 'Delete' })
    expect(screen.getByRole('region', { name: 'Canvas' })).toHaveFocus()
  })
})
