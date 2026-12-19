import { describe, expect, it } from 'vitest'
import type { Row } from '../../schema/index.ts'
import { searchRows } from './search.ts'

const rows: Row[] = [
  { date: '2026-12-02', text: 'Grocery store', amount: -42.1 },
  { date: '2026-12-15', text: 'Salary', amount: 2500 },
  { date: '2026-12-20', text: 'Rent', amount: null },
]
const columns = ['date', 'text', 'amount']

describe('searchRows', () => {
  it('keeps every row for an empty query', () => {
    expect(searchRows(rows, columns, '  ')).toBe(rows)
  })

  it('matches text in any column, ignoring case', () => {
    expect(searchRows(rows, columns, 'grocery')).toEqual([rows[0]])
    expect(searchRows(rows, columns, '2500')).toEqual([rows[1]])
  })

  it('needs every word, in any column', () => {
    expect(searchRows(rows, columns, 'rent 12-20')).toEqual([rows[2]])
    expect(searchRows(rows, columns, 'rent salary')).toEqual([])
  })

  it('looks only at the given columns', () => {
    expect(searchRows(rows, ['text'], '2026')).toEqual([])
  })
})
