import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import axe from 'axe-core'
import { strFromU8, unzipSync } from 'fflate'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryFileStore } from '../../data/fileStore.ts'
import type { PdfTextItem } from '../../data/pdf/extractTable.ts'
import type { PdfReader } from '../../data/pdf/readPdf.ts'
import type { DatasetSource } from '../../schema/index.ts'
import { captureDownloads, renderWithEditor } from '../testUtils.tsx'
import { DatasetsPanel } from './DatasetsPanel.tsx'

/** One line of a synthetic statement: a date, a description and an amount. */
function line(page: number, y: number, cells: readonly string[]): PdfTextItem[] {
  return cells.map((text, index) => ({
    page,
    x: [50, 130, 400][index] ?? 0,
    y,
    width: text.length * 5,
    height: 10,
    text,
  }))
}

/** What pdf.js would read from a two-page synthetic statement. No real data. */
const statement: PdfTextItem[] = [
  ...line(1, 60, ['Example Bank']),
  ...line(1, 100, ['Date', 'Description', 'Amount']),
  ...line(1, 115, ['02.12.2026', 'Grocery store', '-42,10']),
  ...line(1, 130, ['03.12.2026', 'Card payment', '-15,99']),
  ...line(2, 60, ['Date', 'Description', 'Amount']),
  ...line(2, 75, ['15.12.2026', 'Salary', '2.500,00']),
]

const reader: PdfReader = async () => ({ pageCount: 2, items: statement })

const dialog = () => screen.getByRole('dialog', { name: 'Add dataset' })

function openPdfTab(readPdf: PdfReader = reader) {
  const fileStore = createMemoryFileStore()
  const rendered = renderWithEditor(<DatasetsPanel />, { fileStore, readPdf })
  fireEvent.click(screen.getByRole('button', { name: 'Add dataset' }))
  fireEvent.click(within(dialog()).getByRole('tab', { name: 'From PDF' }))
  return { ...rendered, fileStore }
}

function choosePdf(name = 'Statement.pdf') {
  const file = new File(['%PDF-1.4'], name, { type: 'application/pdf' })
  fireEvent.change(within(dialog()).getByLabelText('PDF file'), { target: { files: [file] } })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('the From PDF tab', () => {
  it('says the PDF stays on this device', () => {
    openPdfTab()
    expect(within(dialog()).getByText(/read on this device and never uploaded/)).toBeVisible()
  })

  it('converts a PDF and adds its table as a file dataset', async () => {
    const { store, fileStore } = openPdfTab()
    choosePdf()

    expect(await within(dialog()).findByText('3 rows, 3 columns')).toBeInTheDocument()
    const preview = within(dialog()).getByRole('region', { name: 'Preview' })
    expect(within(preview).getByText('2026-12-15')).toBeInTheDocument()
    expect(within(preview).getByText('2500')).toBeInTheDocument()
    expect(within(dialog()).getByLabelText('Dataset name')).toHaveValue('statement')

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Add dataset' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const source = store.getState().document.datasets[1]?.source as Extract<
      DatasetSource,
      { type: 'file' }
    >
    expect(source).toMatchObject({ type: 'file', name: 'Statement.csv' })
    expect(source.options).toMatchObject({ skipLines: 1, decimal: ',', dateOrder: 'dmy' })
    const stored = await fileStore.get(source.fileId)
    expect(new TextDecoder().decode(stored?.bytes)).toContain('15.12.2026,Salary,"2.500,00"')
  })

  it('converts again when a setting changes', async () => {
    openPdfTab()
    choosePdf()
    await within(dialog()).findByText('3 rows, 3 columns')

    const to = within(dialog()).getByRole('spinbutton', { name: 'To page' })
    fireEvent.change(to, { target: { value: '1' } })
    expect(await within(dialog()).findByText('2 rows, 3 columns')).toBeInTheDocument()
  })

  it('downloads the table as CSV and Excel', async () => {
    const downloads = captureDownloads()
    openPdfTab()
    choosePdf()
    await within(dialog()).findByText('3 rows, 3 columns')

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Download CSV' }))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Download Excel' }))

    expect(downloads.map((download) => download.name)).toEqual(['Statement.csv', 'Statement.xlsx'])
    // The download holds the rows as read: ISO dates and plain numbers.
    expect(await downloads[0]?.blob.text()).toBe(
      'Date,Description,Amount\r\n2026-12-02,Grocery store,-42.1\r\n2026-12-03,Card payment,-15.99\r\n2026-12-15,Salary,2500',
    )
    const xlsx = unzipSync(new Uint8Array(await downloads[1]!.blob.arrayBuffer()))
    expect(strFromU8(xlsx['xl/worksheets/sheet1.xml']!)).toContain('<v>2500</v>')
  })

  it('says why a PDF cannot be converted', async () => {
    openPdfTab(async () => {
      throw new Error('This PDF has no text layer; it is probably scanned.')
    })
    choosePdf()
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(/no text layer/)
    expect(within(dialog()).getByRole('button', { name: 'Add dataset' })).toBeDisabled()
  })

  it('has no accessibility violations with its settings shown', async () => {
    openPdfTab()
    choosePdf()
    await within(dialog()).findByText('3 rows, 3 columns')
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
