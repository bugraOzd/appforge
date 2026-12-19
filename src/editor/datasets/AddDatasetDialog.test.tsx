import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import axe from 'axe-core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFileLoader } from '../../data/file.ts'
import { createMemoryFileStore } from '../../data/fileStore.ts'
import { AppRuntime } from '../../runtime/AppRuntime.tsx'
import { fixtureRows } from '../../runtime/testFixtures.ts'
import type { AppDocument, DatasetSource } from '../../schema/index.ts'
import { renderWithEditor } from '../testUtils.tsx'
import { DatasetsPanel } from './DatasetsPanel.tsx'

/** A synthetic bank-style export. Never real data. */
const bankCsv = [
  'Account statement',
  '',
  'Date;Description;Category;Amount',
  '01.12.2026;Grocery store;Food;-45,90',
  '13.12.2026;Salary;Income;2.500,00',
  '18.12.2026;Cafe;Food;-3,50',
].join('\n')

const dialog = () => screen.getByRole('dialog', { name: 'Add dataset' })
const addButton = () => within(dialog()).getByRole('button', { name: 'Add dataset' })

function openDialog(options: Parameters<typeof renderWithEditor>[1] = {}) {
  const fileStore = options.fileStore ?? createMemoryFileStore()
  const rendered = renderWithEditor(<DatasetsPanel />, { ...options, fileStore })
  fireEvent.click(screen.getByRole('button', { name: 'Add dataset' }))
  return { ...rendered, fileStore }
}

function upload(name: string, content: string) {
  const file = new File([content], name, { type: 'text/csv' })
  fireEvent.change(within(dialog()).getByLabelText('CSV file'), { target: { files: [file] } })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AddDatasetDialog', () => {
  it('previews an uploaded file with detected settings and adds it as a file dataset', async () => {
    const { store, fileStore } = openDialog()
    upload('Bank export.csv', bankCsv)

    expect(await within(dialog()).findByText('3 rows, 4 columns')).toBeInTheDocument()
    expect(within(dialog()).getByRole('combobox', { name: 'Separator' })).toHaveDisplayValue(
      'Semicolon ;',
    )
    expect(within(dialog()).getByRole('combobox', { name: 'Decimal mark' })).toHaveDisplayValue(
      'Comma: 1234,56',
    )
    expect(
      within(dialog()).getByRole('spinbutton', { name: 'Lines above the header' }),
    ).toHaveValue('2')
    const preview = within(dialog()).getByRole('region', { name: 'Preview' })
    expect(within(preview).getByText('2026-12-13')).toBeInTheDocument()
    expect(within(preview).getByText('2500')).toBeInTheDocument()
    expect(within(dialog()).getByLabelText('Dataset name')).toHaveValue('bank_export')

    fireEvent.click(addButton())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const added = store.getState().document.datasets[1]!
    expect(added.id).toBe('bank_export')
    const source = added.source as Extract<DatasetSource, { type: 'file' }>
    expect(source).toEqual({
      type: 'file',
      fileId: expect.any(String),
      name: 'Bank export.csv',
      options: { delimiter: ';', skipLines: 2, decimal: ',', dateOrder: 'dmy' },
    })
    const stored = await fileStore.get(source.fileId)
    expect(new TextDecoder().decode(stored?.bytes)).toBe(bankCsv)
    // The document names the file; it never holds its rows.
    expect(JSON.stringify(store.getState().document)).not.toContain('Grocery')
  })

  it('updates the preview when a setting changes', async () => {
    openDialog()
    upload('bank.csv', bankCsv)
    await within(dialog()).findByText('2026-12-13')
    fireEvent.change(within(dialog()).getByRole('combobox', { name: 'Dates' }), {
      target: { value: '0' },
    })
    expect(within(dialog()).getByText('13.12.2026')).toBeInTheDocument()
  })

  it('shows why a file cannot be read and does not let it be added', async () => {
    openDialog()
    upload('broken.csv', 'a,b\n1,2,3\n')
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'Could not parse CSV (data row 1)',
    )
    expect(addButton()).toBeDisabled()
  })

  it('adds pasted spreadsheet cells', async () => {
    const { store } = openDialog()
    fireEvent.click(within(dialog()).getByRole('tab', { name: 'Paste' }))
    fireEvent.change(within(dialog()).getByLabelText('Data'), {
      target: { value: 'name\tscore\nAda\t9.5\nGrace\t8\n' },
    })
    expect(await within(dialog()).findByText('2 rows, 2 columns')).toBeInTheDocument()
    expect(within(dialog()).queryByRole('combobox', { name: 'Text encoding' })).toBeNull()
    expect(within(dialog()).getByLabelText('Dataset name')).toHaveValue('pasted_data')

    fireEvent.change(within(dialog()).getByLabelText('Dataset name'), {
      target: { value: 'scores' },
    })
    fireEvent.click(addButton())
    await waitFor(() => expect(store.getState().document.datasets).toHaveLength(2))
    expect(store.getState().document.datasets[1]).toMatchObject({
      id: 'scores',
      source: { type: 'file', name: 'Pasted data', options: { delimiter: '\t' } },
    })
  })

  it('refuses a dataset name that is taken', async () => {
    openDialog()
    upload('earthquakes.csv', 'a,b\n1,2\n')
    await within(dialog()).findByText('1 rows, 2 columns')
    fireEvent.change(within(dialog()).getByLabelText('Dataset name'), {
      target: { value: 'earthquakes' },
    })
    expect(
      within(dialog()).getByText('A dataset called "earthquakes" already exists.'),
    ).toBeInTheDocument()
    expect(addButton()).toBeDisabled()
  })

  it('adds a CSV URL with the detected settings', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('day|n\n18.12.2026|1\n')),
    )
    const { store } = openDialog()
    fireEvent.click(within(dialog()).getByRole('tab', { name: 'CSV URL' }))
    fireEvent.change(within(dialog()).getByLabelText('CSV file URL'), {
      target: { value: 'https://example.com/exports/daily.csv' },
    })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Load preview' }))
    expect(await within(dialog()).findByText('2026-12-18')).toBeInTheDocument()

    fireEvent.click(addButton())
    await waitFor(() => expect(store.getState().document.datasets).toHaveLength(2))
    expect(store.getState().document.datasets[1]).toEqual({
      id: 'daily',
      source: {
        type: 'csv',
        url: 'https://example.com/exports/daily.csv',
        options: { delimiter: '|', dateOrder: 'dmy' },
      },
    })
  })

  it('says why a CSV URL could not be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('gone', { status: 404 })),
    )
    openDialog()
    fireEvent.click(within(dialog()).getByRole('tab', { name: 'CSV URL' }))
    fireEvent.change(within(dialog()).getByLabelText('CSV file URL'), {
      target: { value: 'https://example.com/a.csv' },
    })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Load preview' }))
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'Could not load https://example.com/a.csv: HTTP 404',
    )
  })

  it('adds a JSON URL with a path to its rows', async () => {
    const loader = vi.fn(async (source: DatasetSource) =>
      source.type === 'json' ? [{ id: 1, 'owner.name': 'Ada' }] : fixtureRows,
    )
    const { store } = openDialog({ loader })
    fireEvent.click(within(dialog()).getByRole('tab', { name: 'JSON URL' }))
    fireEvent.change(within(dialog()).getByRole('textbox', { name: 'JSON URL' }), {
      target: { value: 'https://api.example.com/v1/users?page=1' },
    })
    fireEvent.change(within(dialog()).getByLabelText('Path to the rows'), {
      target: { value: 'data.items' },
    })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Load preview' }))
    expect(await within(dialog()).findByText('owner.name')).toBeInTheDocument()
    expect(loader).toHaveBeenCalledWith({
      type: 'json',
      url: 'https://api.example.com/v1/users?page=1',
      path: 'data.items',
    })

    fireEvent.click(addButton())
    await waitFor(() => expect(store.getState().document.datasets).toHaveLength(2))
    expect(store.getState().document.datasets[1]).toEqual({
      id: 'users',
      source: {
        type: 'json',
        url: 'https://api.example.com/v1/users?page=1',
        path: 'data.items',
      },
    })
  })

  it('warns when files last only for this session', async () => {
    const fileStore = { ...createMemoryFileStore(), isPersistent: async () => false }
    openDialog({ fileStore })
    expect(
      await within(dialog()).findByText(/lasts only until you close the page/),
    ).toBeInTheDocument()
  })

  it('has no accessibility violations', async () => {
    openDialog()
    upload('bank.csv', bankCsv)
    await within(dialog()).findByText('3 rows, 4 columns')
    const result = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    })
    expect(
      result.violations.flatMap((violation) =>
        violation.nodes.map((node) => `${violation.id}: ${node.target.join(' ')}`),
      ),
    ).toEqual([])
  })
})

describe('an uploaded dataset in the app', () => {
  it('feeds a table through the file loader', async () => {
    const fileStore = createMemoryFileStore()
    const fileId = await fileStore.put('bank.csv', new TextEncoder().encode(bankCsv))
    const document: AppDocument = {
      version: 4,
      datasets: [
        {
          id: 'bank',
          source: {
            type: 'file',
            fileId,
            name: 'bank.csv',
            options: { delimiter: ';', skipLines: 2, decimal: ',', dateOrder: 'dmy' },
          },
        },
      ],
      variables: [],
      layout: [{ i: 't', x: 0, y: 0, w: 6, h: 6 }],
      widgets: [
        {
          id: 't',
          type: 'table',
          props: { dataset: 'bank', columns: ['Date', 'Description', 'Amount'] },
        },
      ],
    }
    const file = createFileLoader(fileStore)
    render(
      <AppRuntime
        document={document}
        loader={(source) =>
          source.type === 'file' ? file(source) : Promise.reject(new Error('unexpected'))
        }
      />,
    )
    expect(await screen.findByText('Salary')).toBeInTheDocument()
    expect(screen.getByText('2026-12-13')).toBeInTheDocument()
  })
})
