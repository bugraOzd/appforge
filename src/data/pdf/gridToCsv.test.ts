import { describe, expect, it } from 'vitest'
import { parseCsv } from '../parseCsv.ts'
import { gridToCsv } from './gridToCsv.ts'

describe('gridToCsv', () => {
  it('writes rows as CSV that reads back to the same cells', () => {
    const csv = gridToCsv([
      ['Date', 'Description', 'Amount'],
      ['02.12.2026', 'Shop "Corner", Main St', '-42,10'],
    ])
    expect(csv).toBe('Date,Description,Amount\n02.12.2026,"Shop ""Corner"", Main St","-42,10"')
    expect(parseCsv(csv, { decimal: ',' })).toEqual([
      { Date: '02.12.2026', Description: 'Shop "Corner", Main St', Amount: -42.1 },
    ])
  })
})
