import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fixtureDocument } from '../runtime/testFixtures.ts'
import { documentToJson } from './fileTransfer.ts'
import { Editor } from './Editor.tsx'
import { renderWithEditor } from './testUtils.tsx'

function switchTo(mode: 'Edit' | 'Preview') {
  fireEvent.click(screen.getByRole('radio', { name: mode }))
}

describe('Editor', () => {
  it('shows palette, canvas and an empty property panel in edit mode', () => {
    renderWithEditor(<Editor />)
    expect(screen.getByRole('navigation', { name: 'Widget palette' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Canvas' })).toBeInTheDocument()
    expect(screen.getByText('No widget selected')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Edit' })).toHaveAttribute('aria-checked', 'true')
  })

  it('adds a widget and shows its properties', async () => {
    renderWithEditor(<Editor />)
    fireEvent.click(screen.getByRole('button', { name: 'Add Detail' }))
    const properties = screen.getByRole('complementary', { name: 'Properties' })
    expect(within(properties).getByRole('heading', { name: 'Detail' })).toBeInTheDocument()
    expect(within(properties).getByText('detail1')).toBeInTheDocument()
    expect(await within(properties).findByRole('checkbox', { name: 'place' })).not.toBeChecked()
  })

  it('previews the edited document and keeps the edits when switching back', async () => {
    renderWithEditor(<Editor />)
    fireEvent.click(screen.getByRole('group', { name: 'Table table' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'place' }))

    switchTo('Preview')
    const table = await screen.findByRole('table')
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent?.replace(/[▲▼]/g, '').trim()),
    ).toEqual(['mag', 'magType'])
    expect(screen.queryByRole('navigation', { name: 'Widget palette' })).not.toBeInTheDocument()

    switchTo('Edit')
    expect(
      within(screen.getByRole('group', { name: 'Table table' })).getByText('Columns: 2 columns'),
    ).toBeInTheDocument()
  })

  it('preview shows a deleted widget as gone', async () => {
    renderWithEditor(<Editor />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete detail' }))
    switchTo('Preview')
    await screen.findByRole('table')
    expect(screen.queryByText('Nothing selected')).not.toBeInTheDocument()
  })

  it('starts a new app after asking, keeping the datasets', async () => {
    const { store } = renderWithEditor(<Editor />)
    fireEvent.click(screen.getByRole('button', { name: 'New app' }))
    expect(await screen.findByText('Start a new app?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(store.getState().document.widgets).toHaveLength(4)

    fireEvent.click(screen.getByRole('button', { name: 'New app' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Start new app' }))
    expect(store.getState().document.widgets).toEqual([])
    expect(store.getState().document.variables).toEqual([])
    expect(store.getState().document.datasets).toHaveLength(1)
    expect(screen.getByText(/Drag a widget here/)).toBeInTheDocument()
  })

  it('lists problems in plain language and selects the widget they are about', async () => {
    const { store } = renderWithEditor(<Editor />)
    fireEvent.click(screen.getByRole('group', { name: 'Filter filter' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Dataset' }), { target: { value: '' } })
    fireEvent.click(screen.getByRole('region', { name: 'Canvas' }))
    expect(store.getState().editor.selectedWidgetId).toBeNull()

    expect(screen.getByText('1 problem in this app')).toBeInTheDocument()
    // The problems come first, then the keyboard hint every card has.
    expect(screen.getByRole('group', { name: 'Filter filter' })).toHaveAccessibleDescription(
      /^Filter "filter": no dataset is chosen\. Keyboard:/,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Filter "filter": no dataset is chosen.' }))
    expect(store.getState().editor.selectedWidgetId).toBe('filter')

    switchTo('Preview')
    expect(screen.getByText('This app document has problems')).toBeInTheDocument()
  })

  it('undoes and redoes with the buttons', () => {
    renderWithEditor(<Editor />)
    const undoButton = screen.getByRole('button', { name: 'Undo' })
    const redoButton = screen.getByRole('button', { name: 'Redo' })
    expect(undoButton).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Delete detail' }))
    expect(screen.queryByRole('group', { name: 'Detail detail' })).not.toBeInTheDocument()
    fireEvent.click(undoButton)
    expect(screen.getByRole('group', { name: 'Detail detail' })).toBeInTheDocument()
    expect(redoButton).toBeEnabled()
    fireEvent.click(redoButton)
    expect(screen.queryByRole('group', { name: 'Detail detail' })).not.toBeInTheDocument()
  })

  it('undoes and redoes with the keyboard, but leaves text fields alone', () => {
    const { store } = renderWithEditor(<Editor />)
    fireEvent.click(screen.getByRole('button', { name: 'Add Filter' }))
    expect(store.getState().document.widgets).toHaveLength(5)

    const field = document.createElement('input')
    document.body.append(field)
    fireEvent.keyDown(field, { key: 'z', ctrlKey: true })
    expect(store.getState().document.widgets).toHaveLength(5)
    field.remove()

    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    expect(store.getState().document.widgets).toHaveLength(4)
    fireEvent.keyDown(document.body, { key: 'z', metaKey: true, shiftKey: true })
    expect(store.getState().document.widgets).toHaveLength(5)
  })

  it('brings an app back after New app with Undo', async () => {
    const { store } = renderWithEditor(<Editor />)
    fireEvent.click(screen.getByRole('button', { name: 'New app' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Start new app' }))
    expect(store.getState().document.widgets).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(store.getState().document.widgets).toHaveLength(4)
  })

  describe('export and import', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    function chooseFile(name: string, text: string) {
      const input = screen.getByLabelText('App file to import')
      fireEvent.change(input, { target: { files: [new File([text], name)] } })
    }

    it('downloads the document as JSON', async () => {
      let exported: Blob | undefined
      URL.createObjectURL = vi.fn((blob: Blob) => {
        exported = blob
        return 'blob:app'
      })
      URL.revokeObjectURL = vi.fn()
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
      renderWithEditor(<Editor />)

      fireEvent.click(screen.getByRole('button', { name: 'Export' }))
      expect(click).toHaveBeenCalledTimes(1)
      expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('appforge-app.json')
      expect(JSON.parse(await exported!.text())).toEqual(fixtureDocument())
    })

    it('imports a valid file, and the import can be undone', async () => {
      const { store } = renderWithEditor(<Editor />)
      const imported = fixtureDocument()
      imported.widgets = imported.widgets.filter((widget) => widget.id === 'filter')
      imported.layout = imported.layout.filter((item) => item.i === 'filter')

      chooseFile('mine.json', documentToJson(imported))
      await waitFor(() => expect(store.getState().document.widgets).toHaveLength(1))
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
      expect(store.getState().document.widgets).toHaveLength(4)
    })

    it('lists the problems of an invalid file and keeps the current app', async () => {
      const { store } = renderWithEditor(<Editor />)
      const before = store.getState().document
      const broken = fixtureDocument()
      broken.widgets[3]!.reads = { row: 'gone' }

      chooseFile('broken.json', JSON.stringify(broken))
      expect(await screen.findByText("This file can't be imported")).toBeInTheDocument()
      expect(screen.getByText('broken.json')).toBeInTheDocument()
      expect(
        screen.getByText(
          'Detail "detail": the "Row" input uses the variable "gone", which does not exist.',
        ),
      ).toBeInTheDocument()
      expect(store.getState().document).toBe(before)

      fireEvent.click(screen.getByRole('button', { name: 'OK' }))
      chooseFile('notes.txt', 'hello')
      expect(await screen.findByText(/This file is not valid JSON/)).toBeInTheDocument()
    })
  })
})
