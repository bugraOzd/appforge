import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createFileLoader } from '../../data/file.ts'
import { createMemoryFileStore } from '../../data/fileStore.ts'
import { fixtureDocument, fixtureRows } from '../../runtime/testFixtures.ts'
import type { DatasetSource } from '../../schema/index.ts'
import { Editor } from '../Editor.tsx'
import { undo } from '../history.ts'
import { renderWithEditor } from '../testUtils.tsx'
import { DatasetsPanel } from './DatasetsPanel.tsx'
import { LOCAL_GRAPHQL_URL, SAMPLE_GRAPHQL_QUERY } from './sourceDefaults.ts'

const panel = () => screen.getByRole('region', { name: 'Datasets' })

describe('DatasetsPanel', () => {
  it('shows where each dataset comes from and how many rows it has', async () => {
    renderWithEditor(<DatasetsPanel />)
    expect(within(panel()).getByRole('radio', { name: 'CSV' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(within(panel()).getByLabelText('File URL')).toHaveValue('/data/earthquakes.csv')
    expect(await within(panel()).findByText('4 rows, 4 columns')).toBeInTheDocument()
  })

  it('switches to the local GraphQL server, and Undo switches back', async () => {
    const { store } = renderWithEditor(<DatasetsPanel />)
    fireEvent.click(within(panel()).getByRole('radio', { name: 'GraphQL' }))

    expect(store.getState().document.datasets[0]!.source).toEqual({
      type: 'graphql',
      url: LOCAL_GRAPHQL_URL,
      query: SAMPLE_GRAPHQL_QUERY,
    })
    expect(within(panel()).getByLabelText('Endpoint URL')).toHaveValue(LOCAL_GRAPHQL_URL)
    expect(within(panel()).getByLabelText('Query')).toHaveValue(SAMPLE_GRAPHQL_QUERY)

    store.dispatch(undo())
    expect(store.getState().document.datasets[0]!.source.type).toBe('csv')
    expect(await within(panel()).findByLabelText('File URL')).toHaveValue('/data/earthquakes.csv')
  })

  it('applies a URL when the field is left or Enter is pressed, never on each key', () => {
    const { store } = renderWithEditor(<DatasetsPanel />)
    const field = within(panel()).getByLabelText('File URL')

    fireEvent.change(field, { target: { value: '/data/other.csv' } })
    expect(store.getState().document.datasets[0]!.source).toMatchObject({
      url: '/data/earthquakes.csv',
    })
    fireEvent.blur(field)
    expect(store.getState().document.datasets[0]!.source).toMatchObject({ url: '/data/other.csv' })

    fireEvent.change(field, { target: { value: ' /data/third.csv ' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(store.getState().document.datasets[0]!.source).toMatchObject({ url: '/data/third.csv' })
  })

  it('does not apply an empty URL or query', () => {
    const { store } = renderWithEditor(<DatasetsPanel />)
    fireEvent.click(within(panel()).getByRole('radio', { name: 'GraphQL' }))
    const before = store.getState().document

    fireEvent.change(within(panel()).getByLabelText('Endpoint URL'), { target: { value: ' ' } })
    fireEvent.blur(within(panel()).getByLabelText('Endpoint URL'))
    fireEvent.change(within(panel()).getByLabelText('Query'), { target: { value: '' } })
    fireEvent.blur(within(panel()).getByLabelText('Query'))

    expect(within(panel()).getByText('Enter a URL.')).toBeInTheDocument()
    expect(within(panel()).getByText('Enter a query.')).toBeInTheDocument()
    expect(store.getState().document).toBe(before)
  })

  it('shows why a dataset cannot be loaded and can try again', async () => {
    const loader = vi
      .fn<(source: DatasetSource) => Promise<typeof fixtureRows>>()
      .mockRejectedValueOnce(new Error('Could not reach http://localhost:4000/graphql (offline).'))
      .mockResolvedValueOnce(fixtureRows)
    renderWithEditor(<DatasetsPanel />, { loader })

    expect(
      await within(panel()).findByText('Could not reach http://localhost:4000/graphql (offline).'),
    ).toBeInTheDocument()
    fireEvent.click(within(panel()).getByRole('button', { name: 'Try again' }))
    expect(await within(panel()).findByText('4 rows, 4 columns')).toBeInTheDocument()
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('says how to start the local server when it cannot be reached', async () => {
    const loader = vi.fn(async (source: DatasetSource) => {
      if (source.type !== 'graphql') return fixtureRows
      throw new Error(`Could not reach ${source.url} (Failed to fetch).`)
    })
    renderWithEditor(<DatasetsPanel />, { loader })
    fireEvent.click(within(panel()).getByRole('radio', { name: 'GraphQL' }))
    expect(
      await within(panel()).findByText(
        'Could not reach http://localhost:4000/graphql (Failed to fetch). Is the local server running? Start it with npm run server.',
      ),
    ).toBeInTheDocument()
  })
})

describe('the same document with either source', () => {
  it('previews the same app after switching the dataset to GraphQL', async () => {
    // A stand-in for the two loaders: each answers only for its own kind of source.
    const loader = vi.fn(async (source: DatasetSource) => {
      if (source.type === 'csv' && source.url === '/data/earthquakes.csv') return fixtureRows
      if (source.type === 'graphql' && source.url === LOCAL_GRAPHQL_URL) return fixtureRows
      throw new Error('unexpected source')
    })
    renderWithEditor(<Editor />, { loader })

    fireEvent.click(within(panel()).getByRole('radio', { name: 'GraphQL' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Preview' }))

    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(5)
    fireEvent.change(screen.getByRole('combobox', { name: 'magType' }), {
      target: { value: 'ml' },
    })
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    fireEvent.click(within(table).getByText('2.1'))
    const detail = screen.getByText('place', { selector: 'dt' }).closest('dl') as HTMLElement
    expect(within(detail).getByText('Anchorage, AK')).toBeInTheDocument()
    expect(loader).toHaveBeenCalledWith(expect.objectContaining({ type: 'graphql' }))
  })

  it('renames a dataset, and the widgets that read it follow', () => {
    const { store } = renderWithEditor(<DatasetsPanel />)
    const name = within(panel()).getByLabelText('Name')
    fireEvent.change(name, { target: { value: 'quakes' } })
    fireEvent.blur(name)
    const { document } = store.getState()
    expect(document.datasets[0]!.id).toBe('quakes')
    expect(document.widgets.filter((widget) => 'dataset' in widget.props)).not.toHaveLength(0)
    for (const widget of document.widgets) {
      if ('dataset' in widget.props) expect(widget.props['dataset']).toBe('quakes')
    }
  })

  it('does not rename onto a taken name, and says why', () => {
    const document = fixtureDocument()
    document.datasets.push({ id: 'bank', source: { type: 'csv', url: '/bank.csv' } })
    const { store } = renderWithEditor(<DatasetsPanel />, { document })
    const [first] = within(panel()).getAllByLabelText('Name')
    fireEvent.change(first!, { target: { value: 'bank' } })
    fireEvent.keyDown(first!, { key: 'Enter' })
    expect(within(panel()).getByText('A dataset called "bank" already exists.')).toBeInTheDocument()
    expect(store.getState().document.datasets[0]!.id).toBe('earthquakes')
  })

  it('removes an unused dataset but explains why one in use stays', () => {
    const document = fixtureDocument()
    document.datasets.push({ id: 'bank', source: { type: 'csv', url: '/bank.csv' } })
    const { store } = renderWithEditor(<DatasetsPanel />, { document })

    fireEvent.click(within(panel()).getByRole('button', { name: 'Remove dataset earthquakes' }))
    expect(within(panel()).getByRole('alert')).toHaveTextContent(/read this dataset/)
    expect(store.getState().document.datasets).toHaveLength(2)

    fireEvent.click(within(panel()).getByRole('button', { name: 'Remove dataset bank' }))
    expect(store.getState().document.datasets.map((dataset) => dataset.id)).toEqual(['earthquakes'])
  })

  it('changes the reading settings of a CSV dataset', () => {
    const { store } = renderWithEditor(<DatasetsPanel />)
    fireEvent.change(within(panel()).getByRole('combobox', { name: 'Separator' }), {
      target: { value: '2' },
    })
    expect(store.getState().document.datasets[0]!.source).toEqual({
      type: 'csv',
      url: '/data/earthquakes.csv',
      options: { delimiter: ';' },
    })
    fireEvent.change(within(panel()).getByRole('combobox', { name: 'Separator' }), {
      target: { value: '0' },
    })
    expect(store.getState().document.datasets[0]!.source).toEqual({
      type: 'csv',
      url: '/data/earthquakes.csv',
    })
  })

  it('edits the URL and path of a JSON dataset', () => {
    const document = fixtureDocument()
    document.datasets[0]!.source = { type: 'json', url: '/api/items', path: 'data' }
    const { store } = renderWithEditor(<DatasetsPanel />, { document })
    expect(within(panel()).getByLabelText('JSON URL')).toHaveValue('/api/items')
    const path = within(panel()).getByLabelText('Path to the rows')
    fireEvent.change(path, { target: { value: '' } })
    fireEvent.blur(path)
    expect(store.getState().document.datasets[0]!.source).toEqual({
      type: 'json',
      url: '/api/items',
    })
  })

  it('asks for a missing file again, and loads it once uploaded', async () => {
    const fileStore = createMemoryFileStore()
    const loader = createFileLoader(fileStore)
    const document = fixtureDocument()
    document.datasets[0]!.source = { type: 'file', fileId: 'gone', name: 'bank.csv' }
    const { store } = renderWithEditor(<DatasetsPanel />, {
      document,
      fileStore,
      loader: (source) =>
        source.type === 'file' ? loader(source) : Promise.reject(new Error('unexpected')),
    })

    expect(
      await within(panel()).findByText(
        'The file "bank.csv" is not in this browser. Upload it again.',
      ),
    ).toBeInTheDocument()
    expect(within(panel()).queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(within(panel()).getByRole('button', { name: 'Upload again' })).toBeInTheDocument()

    const file = new File(['a,b\n1,2\n'], 'bank-new.csv', { type: 'text/csv' })
    fireEvent.change(within(panel()).getByLabelText('Upload again: bank.csv'), {
      target: { files: [file] },
    })
    expect(await within(panel()).findByText('1 rows, 2 columns')).toBeInTheDocument()
    expect(store.getState().document.datasets[0]!.source).toMatchObject({
      type: 'file',
      name: 'bank-new.csv',
    })
    expect(within(panel()).getByText('bank-new.csv')).toBeInTheDocument()
    expect(within(panel()).getByRole('button', { name: 'Replace file' })).toBeInTheDocument()
  })
})
