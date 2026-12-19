import { describe, expect, it } from 'vitest'
import type { Row } from '../../../schema/index.ts'
import { pivotMeasures, pivotTable } from './pivotTable.ts'

const rows: Row[] = [
  { shop: 'Bakery', amount: 190, day: '2026-11-07' },
  { shop: 'Grocer', amount: 535, day: '2026-11-06' },
  { shop: 'Grocer', amount: 140, day: '2026-11-07' },
  { shop: 'Bakery', amount: 60, day: '2026-12-01' },
  { shop: 'Taxi', amount: null, day: '2026-12-02' },
]

describe('pivotMeasures', () => {
  it('counts rows first, then summarises each value column', () => {
    expect(pivotMeasures(['amount', 'tip'], 'avg')).toEqual([
      'count',
      { avg: 'amount' },
      { avg: 'tip' },
    ])
  })
})

describe('pivotTable', () => {
  it('summarises each group and totals over all rows', () => {
    const table = pivotTable(rows, { field: 'shop' }, ['amount'], 'sum', null)
    expect(table.rows).toEqual([
      { key: 'Bakery', values: [2, 250] },
      { key: 'Grocer', values: [2, 675] },
      { key: 'Taxi', values: [1, null] },
    ])
    expect(table.totals).toEqual([5, 925])
  })

  it('totals an average over all rows, not as an average of averages', () => {
    const table = pivotTable(rows, { field: 'shop' }, ['amount'], 'avg', null)
    expect(table.totals).toEqual([5, 231.25])
  })

  it('groups dates by bucket', () => {
    const table = pivotTable(rows, { field: 'day', bucket: 'month' }, ['amount'], 'max', null)
    expect(table.rows).toEqual([
      { key: '2026-11', values: [3, 535] },
      { key: '2026-12', values: [2, 60] },
    ])
  })

  it('sorts by any column, keeping empty values last', () => {
    const byAmount = pivotTable(rows, { field: 'shop' }, ['amount'], 'sum', {
      column: 2,
      direction: 'desc',
    })
    expect(byAmount.rows.map((row) => row.key)).toEqual(['Grocer', 'Bakery', 'Taxi'])
    const byName = pivotTable(rows, { field: 'shop' }, ['amount'], 'sum', {
      column: 0,
      direction: 'desc',
    })
    expect(byName.rows.map((row) => row.key)).toEqual(['Taxi', 'Grocer', 'Bakery'])
  })
})
