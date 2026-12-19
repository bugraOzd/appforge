import { describe, expect, it } from 'vitest'
import { extractTable, looksNumeric, type PdfTextItem } from './extractTable.ts'

const HEIGHT = 10
/** About the width of one character at 10 points. */
const CHAR = 5

/**
 * One line of text: each `[x, text]` becomes items the way PDFs often draw
 * them, one item per word.
 */
function line(page: number, y: number, ...cells: [number, string][]): PdfTextItem[] {
  return cells.flatMap(([x, text]) => {
    let cursor = x
    return text.split(' ').map((word) => {
      const item = { page, x: cursor, y, width: word.length * CHAR, height: HEIGHT, text: word }
      cursor += (word.length + 1) * CHAR
      return item
    })
  })
}

const DATE = 50
const TEXT = 120
const AMOUNT = 360

function transactionLines(page: number, top: number): PdfTextItem[] {
  return [
    ...line(page, top, [DATE, 'Date'], [TEXT, 'Description'], [AMOUNT, 'Amount']),
    ...line(page, top + 14, [DATE, '02.12.2026'], [TEXT, 'Grocery store'], [AMOUNT, '-42,10']),
    ...line(page, top + 28, [DATE, '03.12.2026'], [TEXT, 'Salary'], [AMOUNT, '2.500,00']),
  ]
}

describe('extractTable', () => {
  it('rebuilds rows and columns from words on lines', () => {
    expect(extractTable(transactionLines(1, 100))).toEqual([
      ['Date', 'Description', 'Amount'],
      ['02.12.2026', 'Grocery store', '-42,10'],
      ['03.12.2026', 'Salary', '2.500,00'],
    ])
  })

  it('reads items in page order whatever order the PDF drew them in', () => {
    const items = transactionLines(1, 100).reverse()
    expect(extractTable(items)[0]).toEqual(['Date', 'Description', 'Amount'])
  })

  it('treats slightly uneven baselines as one line', () => {
    const items = [
      ...line(1, 100, [DATE, 'Date'], [TEXT, 'Description']),
      ...line(1, 102, [AMOUNT, 'Amount']),
    ]
    expect(extractTable(items)).toEqual([['Date', 'Description', 'Amount']])
  })

  it('writes lines above the table as one-cell rows', () => {
    const items = [
      ...line(1, 40, [DATE, 'Account statement December 2026']),
      ...line(1, 60, [DATE, 'Account'], [TEXT, '0000 0000']),
      ...transactionLines(1, 100),
    ]
    const rows = extractTable(items)
    expect(rows.slice(0, 3)).toEqual([
      ['Account statement December 2026'],
      ['Account 0000 0000'],
      ['Date', 'Description', 'Amount'],
    ])
  })

  it('joins a wrapped description to the row above', () => {
    const items = [...transactionLines(1, 100), ...line(1, 142, [TEXT, 'Payment card 1234'])]
    // "Payment card 1234" ends in a number but the cell is words, so it still joins.
    const rows = extractTable(items)
    expect(rows).toHaveLength(3)
    expect(rows[2]).toEqual(['03.12.2026', 'Salary Payment card 1234', '2.500,00'])
  })

  it('keeps wrapped lines as rows when joining is off', () => {
    const items = [...transactionLines(1, 100), ...line(1, 142, [TEXT, 'continued'])]
    expect(extractTable(items, { joinWrappedLines: false })).toHaveLength(4)
  })

  it('does not join a line far below the row above, such as a footer', () => {
    const items = [...transactionLines(1, 100), ...line(1, 800, [TEXT, 'Page 1 of 1'])]
    expect(extractTable(items).at(-1)).toEqual(['', 'Page 1 of 1', ''])
  })

  it('does not join a line that holds an amount', () => {
    const items = [
      ...transactionLines(1, 100),
      ...line(1, 142, [TEXT, 'Total'], [AMOUNT, '2.457,90']),
    ]
    expect(extractTable(items).at(-1)).toEqual(['', 'Total', '2.457,90'])
  })

  it('drops the header repeated on later pages', () => {
    const rows = extractTable([...transactionLines(1, 100), ...transactionLines(2, 60)])
    expect(rows.filter((row) => row[0] === 'Date')).toHaveLength(1)
    expect(rows).toHaveLength(5)
  })

  it('drops a footer that is on every page', () => {
    const items = [
      ...transactionLines(1, 100),
      ...line(1, 800, [TEXT, 'Page 1 of 2']),
      ...transactionLines(2, 60),
      ...line(2, 800, [TEXT, 'Page 2 of 2']),
    ]
    expect(extractTable(items).flat()).not.toContain('Page 1 of 2')
    expect(extractTable(items)).toHaveLength(5)
  })

  it('keeps a one-cell line that is not on every page', () => {
    const items = [
      ...transactionLines(1, 100),
      ...line(1, 800, [TEXT, 'Carried forward']),
      ...transactionLines(2, 60),
    ]
    expect(extractTable(items).flat()).toContain('Carried forward')
  })

  it('reads only the chosen pages', () => {
    const items = [
      ...transactionLines(1, 100),
      ...transactionLines(2, 60),
      ...transactionLines(3, 60),
    ]
    expect(extractTable(items, { pages: { from: 2, to: 2 } })).toHaveLength(3)
  })

  it('splits cells only at gaps at least as wide as the column gap', () => {
    const items = line(1, 100, [DATE, 'Left'], [DATE + 4 * CHAR + 12, 'Right'])
    expect(extractTable(items, { minColumnGap: 8 })).toEqual([['Left', 'Right']])
    expect(extractTable(items, { minColumnGap: 20 })).toEqual([['Left Right']])
  })

  it('finds a column whose values start at different x positions', () => {
    // Right-aligned amounts: short numbers start further right than long ones.
    const items = [
      ...line(1, 100, [DATE, 'Date'], [AMOUNT, 'Amount']),
      ...line(1, 114, [DATE, '01.12.2026'], [AMOUNT + 15, '5,00']),
      ...line(1, 128, [DATE, '02.12.2026'], [AMOUNT, '1.250,00']),
    ]
    expect(extractTable(items).map((row) => row.length)).toEqual([2, 2, 2])
  })

  it('returns no rows for no text', () => {
    expect(extractTable([])).toEqual([])
    expect(extractTable(line(1, 100, [DATE, '   ']))).toEqual([])
  })
})

describe('looksNumeric', () => {
  it.each(['-42,10', '2.500,00', '(1,250.00)', '€ 12', '12 CR', '03.12.2026', '2026-12-03'])(
    'reads %s as a number or date',
    (text) => expect(looksNumeric(text)).toBe(true),
  )
  it.each(['Salary', 'Card 1234', 'A1', ''])('reads %s as words', (text) =>
    expect(looksNumeric(text)).toBe(false),
  )
})
