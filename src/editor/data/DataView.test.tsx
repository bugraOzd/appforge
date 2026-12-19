import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fixtureDocument, fixtureRows } from '../../runtime/testFixtures.ts'
import type { AppDocument, DatasetSource, Row } from '../../schema/index.ts'
import { Editor } from '../Editor.tsx'
import { captureDownloads, renderWithEditor } from '../testUtils.tsx'

const bankRows: Row[] = [
  { Date: '2026-12-02', Description: 'Grocery store', Amount: -42.1 },
  { Date: '2026-12-15', Description: 'Salary', Amount: 2500 },
]

/** The fixture app with a second dataset, read from a stored file. */
function twoDatasets(): AppDocument {
  const document = fixtureDocument()
  document.datasets.push({
    id: 'bank',
    source: { type: 'file', fileId: 'f1', name: 'bank.csv' },
  })
  return document
}

const loader = async (source: DatasetSource) => (source.type === 'file' ? bankRows : fixtureRows)

function openData(options: Parameters<typeof renderWithEditor>[1] = {}) {
  const rendered = renderWithEditor(<Editor />, { document: twoDatasets(), loader, ...options })
  fireEvent.click(screen.getByRole('radio', { name: 'Data' }))
  return rendered
}

const data = () => screen.getByRole('main', { name: 'Data' })
const bodyRows = () => within(within(data()).getByRole('table')).getAllByRole('row').slice(1)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Data mode', () => {
  it('shows every row and column of the first dataset', async () => {
    openData()
    expect(await within(data()).findByText('4 rows, 4 columns')).toBeInTheDocument()
    const headers = within(data())
      .getAllByRole('columnheader')
      .map((th) => th.textContent)
    expect(headers).toEqual(['time', 'place', 'mag', 'magType'])
    expect(bodyRows()).toHaveLength(4)
    // Editing is out of reach: no palette, no canvas, no undo.
    expect(screen.queryByRole('region', { name: 'Datasets' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
  })

  it('switches to another dataset', async () => {
    openData()
    await within(data()).findByText('4 rows, 4 columns')
    fireEvent.change(within(data()).getByLabelText('Dataset'), { target: { value: 'bank' } })
    expect(await within(data()).findByText('2 rows, 3 columns')).toBeInTheDocument()
    expect(within(data()).getByText('Grocery store')).toBeInTheDocument()
  })

  it('searches across columns', async () => {
    openData()
    await within(data()).findByText('4 rows, 4 columns')
    fireEvent.change(within(data()).getByRole('searchbox', { name: 'Search rows' }), {
      target: { value: ', ca' },
    })
    expect(await within(data()).findByText('2 of 4 rows')).toBeInTheDocument()
    expect(bodyRows().map((row) => row.textContent)).toEqual([
      expect.stringContaining('Borrego Springs'),
      expect.stringContaining('Ridgecrest'),
    ])
  })

  it('sorts by a column', async () => {
    openData()
    await within(data()).findByText('4 rows, 4 columns')
    const mag = within(data()).getByRole('button', { name: 'mag' })
    fireEvent.click(mag)
    fireEvent.click(mag)
    expect(mag.closest('th')).toHaveAttribute('aria-sort', 'descending')
    expect(within(bodyRows()[0]!).getByText('5.5')).toBeInTheDocument()
  })

  it('moves through rows with the keyboard and highlights the chosen one', async () => {
    openData()
    await within(data()).findByText('4 rows, 4 columns')
    const [first] = bodyRows()
    fireEvent.keyDown(first!, { key: 'End' })
    await waitFor(() => expect(bodyRows()[3]).toHaveFocus())
    fireEvent.keyDown(bodyRows()[3]!, { key: 'Enter' })
    expect(bodyRows()[3]).toHaveAttribute('aria-selected', 'true')
  })

  it('downloads the matching rows', async () => {
    const downloads = captureDownloads()
    openData()
    await within(data()).findByText('4 rows, 4 columns')
    fireEvent.change(within(data()).getByRole('searchbox', { name: 'Search rows' }), {
      target: { value: 'anchorage' },
    })
    await within(data()).findByText('1 of 4 rows')
    fireEvent.click(within(data()).getByRole('button', { name: 'Download CSV' }))
    expect(downloads[0]?.name).toBe('earthquakes.csv')
    expect(await downloads[0]?.blob.text()).toBe(
      'time,place,mag,magType\r\n2026-11-19T01:02:03.000Z,"Anchorage, AK",2.1,ml',
    )
  })

  it('summarises each column', async () => {
    openData()
    await within(data()).findByText('4 rows, 4 columns')
    fireEvent.click(within(data()).getByRole('tab', { name: 'Column summary' }))
    const summary = await within(data()).findByRole('region', { name: 'Column summary' })
    const mag = within(summary).getByRole('rowheader', { name: 'mag' }).closest('tr')!
    expect(
      within(mag)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['Number', '0', '4', '2.1', '5.5'])
  })

  it('says when a dataset cannot be loaded', async () => {
    openData({ loader: async () => Promise.reject(new Error('Could not load the CSV')) })
    expect(await within(data()).findByRole('alert')).toHaveTextContent('Could not load the CSV')
    expect(within(data()).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('says when there are no datasets', () => {
    const document = fixtureDocument()
    document.datasets = []
    document.widgets = []
    document.layout = []
    renderWithEditor(<Editor />, { document })
    fireEvent.click(screen.getByRole('radio', { name: 'Data' }))
    expect(within(data()).getByText('No datasets yet')).toBeInTheDocument()
  })
})
