// @vitest-environment node
// pdf.js runs here in Node, with its legacy build; the browser loads the same code lazily.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import { detectCsvOptions } from '../detectOptions.ts'
import { parseCsvBytes } from '../parseCsv.ts'
import { extractTable } from './extractTable.ts'
import { gridToCsv } from './gridToCsv.ts'
import { readPdfWith } from './readPdf.ts'
import { buildTestPdf, syntheticStatementPdf } from './testPdf.ts'

describe('readPdfWith', () => {
  it('reads text with its position, measured from the top of the page', async () => {
    const pdf = buildTestPdf([
      { page: 1, x: 50, y: 100, text: 'Hello' },
      { page: 2, x: 200, y: 300, text: 'World' },
    ])
    const { pageCount, items } = await readPdfWith(pdfjs, pdf)
    expect(pageCount).toBe(2)
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({ page: 1, x: 50, y: 100, height: 10, text: 'Hello' })
    expect(items[1]).toMatchObject({ page: 2, x: 200, y: 300, text: 'World' })
    expect(items[0]?.width).toBeGreaterThan(0)
  })

  it('leaves the caller bytes usable', async () => {
    const pdf = buildTestPdf([{ page: 1, x: 50, y: 100, text: 'Hello' }])
    await readPdfWith(pdfjs, pdf)
    expect(pdf.byteLength).toBeGreaterThan(0)
  })

  it('says when a PDF has no text', async () => {
    await expect(readPdfWith(pdfjs, buildTestPdf([], 1))).rejects.toThrow(/no text layer/)
  })

  it('says when a PDF needs a password', async () => {
    const locked = Object.assign(new Error('No password given'), { name: 'PasswordException' })
    // A stand-in for pdf.js: building an encrypted PDF in a test is not worth it.
    const stub = {
      getDocument: () => ({ promise: Promise.reject(locked), destroy: async () => {} }),
    } as unknown as Parameters<typeof readPdfWith>[0]
    await expect(readPdfWith(stub, new Uint8Array())).rejects.toThrow(/protected with a password/)
  })

  it('says when a file is not a PDF', async () => {
    const bytes = new TextEncoder().encode('Date,Amount\n01.12.2026,5')
    await expect(readPdfWith(pdfjs, bytes)).rejects.toThrow(/could not be read as a PDF/)
  })
})

describe('a synthetic bank statement', () => {
  it('converts to the rows the app reads', async () => {
    const { items } = await readPdfWith(pdfjs, syntheticStatementPdf())
    const bytes = new TextEncoder().encode(gridToCsv(extractTable(items)))
    const options = detectCsvOptions(bytes, 'windows-1252')
    expect(options).toMatchObject({ skipLines: 2, decimal: ',', dateOrder: 'dmy' })

    const rows = parseCsvBytes(bytes, options)
    expect(rows.slice(0, 5)).toEqual([
      { Date: '2026-12-01', Description: 'Opening balance', Amount: 1000 },
      { Date: '2026-12-02', Description: 'Grocery store', Amount: -42.1 },
      { Date: '2026-12-03', Description: 'Card payment Coffee shop, Main Street', Amount: -15.99 },
      { Date: '2026-12-15', Description: 'Salary', Amount: 2500 },
      { Date: '2026-12-20', Description: 'Rent', Amount: -900 },
    ])
  })
})
