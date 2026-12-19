import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { columnName, escapeXml, rowsToXlsx, sheetName } from './toXlsx.ts'

function files(bytes: Uint8Array): Record<string, string> {
  return Object.fromEntries(
    Object.entries(unzipSync(bytes)).map(([path, content]) => [path, strFromU8(content)]),
  )
}

describe('rowsToXlsx', () => {
  const rows = [
    { Date: '2026-12-02', Description: 'Shop <Corner> & Co', Amount: -42.1, Cleared: true },
    { Date: '2026-12-03', Description: null, Amount: 2500, Cleared: false },
  ]
  const xlsx = files(rowsToXlsx(rows, ['Date', 'Description', 'Amount', 'Cleared'], 'December'))
  const sheet = xlsx['xl/worksheets/sheet1.xml'] ?? ''

  it('holds the parts a spreadsheet app needs', () => {
    expect(Object.keys(xlsx).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
    ])
    expect(xlsx['xl/workbook.xml']).toContain('<sheet name="December"')
  })

  it('writes the column names as the first row', () => {
    expect(sheet).toContain(
      '<row r="1"><c r="A1" t="inlineStr"><is><t xml:space="preserve">Date</t></is></c>',
    )
  })

  it('writes numbers as numbers, text as escaped text and booleans as booleans', () => {
    expect(sheet).toContain('<c r="C2"><v>-42.1</v></c>')
    expect(sheet).toContain('<c r="C3"><v>2500</v></c>')
    expect(sheet).toContain('<t xml:space="preserve">Shop &lt;Corner&gt; &amp; Co</t>')
    expect(sheet).toContain('<c r="D2" t="b"><v>1</v></c>')
  })

  it('leaves empty cells out', () => {
    expect(sheet).not.toContain('r="B3"')
  })
})

describe('xlsx helpers', () => {
  it('names columns like a spreadsheet', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA'])
  })

  it('drops characters XML cannot hold', () => {
    expect(escapeXml('a\u0001b"c')).toBe('ab&quot;c')
  })

  it('makes sheet names Excel accepts', () => {
    expect(sheetName('a/b:c')).toBe('a b c')
    expect(sheetName('x'.repeat(40))).toHaveLength(31)
    expect(sheetName('  ')).toBe('Sheet1')
  })
})
