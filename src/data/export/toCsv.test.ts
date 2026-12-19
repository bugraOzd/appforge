import { describe, expect, it } from 'vitest'
import { parseCsv } from '../parseCsv.ts'
import { rowsToCsv } from './toCsv.ts'

describe('rowsToCsv', () => {
  it('writes rows that read back the same', () => {
    const rows = [
      { Date: '2026-12-02', Description: 'Shop "Corner", Main St', Amount: -42.1 },
      { Date: '2026-12-03', Description: 'Salary', Amount: 2500 },
    ]
    expect(parseCsv(rowsToCsv(rows, ['Date', 'Description', 'Amount']))).toEqual(rows)
  })

  it('writes only the given columns, in their order, with empty cells for missing values', () => {
    const csv = rowsToCsv([{ a: 1, b: null, c: 'x' }], ['c', 'b'])
    expect(csv).toBe('c,b\r\nx,')
  })
})
