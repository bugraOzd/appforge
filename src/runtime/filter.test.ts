import { describe, expect, it } from 'vitest'
import type { Row } from '../schema/index.ts'
import { applyFilter, cellToText, distinctValues, sortRows } from './filter.ts'

const rows: Row[] = [
  { id: 'a', magType: 'ml', mag: 2.5 },
  { id: 'b', magType: 'mb', mag: 10 },
  { id: 'c', magType: 'ml', mag: null },
  { id: 'd', magType: null, mag: 4 },
]

const ids = (list: readonly Row[]) => list.map((row) => row['id'])

describe('cellToText', () => {
  it('formats cells', () => {
    expect([cellToText(1.5), cellToText('x'), cellToText(null), cellToText(undefined)]).toEqual([
      '1.5',
      'x',
      '',
      '',
    ])
  })
})

describe('applyFilter', () => {
  it('returns all rows when the value is null', () => {
    expect(applyFilter(rows, 'magType', null)).toBe(rows)
  })

  it('keeps rows whose field matches', () => {
    expect(ids(applyFilter(rows, 'magType', 'ml'))).toEqual(['a', 'c'])
  })

  it('compares numbers by their text form', () => {
    expect(ids(applyFilter(rows, 'mag', '10'))).toEqual(['b'])
  })

  it('returns nothing when no row matches', () => {
    expect(applyFilter(rows, 'magType', 'mw')).toEqual([])
  })
})

describe('distinctValues', () => {
  it('returns sorted unique values without empties', () => {
    expect(distinctValues(rows, 'magType')).toEqual(['mb', 'ml'])
  })

  it('sorts numeric text naturally', () => {
    expect(distinctValues(rows, 'mag')).toEqual(['2.5', '4', '10'])
  })
})

describe('sortRows', () => {
  it('sorts numbers numerically with empties last', () => {
    expect(ids(sortRows(rows, 'mag', 'asc'))).toEqual(['a', 'd', 'b', 'c'])
    expect(ids(sortRows(rows, 'mag', 'desc'))).toEqual(['b', 'd', 'a', 'c'])
  })

  it('sorts text and does not mutate the input', () => {
    const copy = [...rows]
    expect(ids(sortRows(rows, 'magType', 'asc'))).toEqual(['b', 'a', 'c', 'd'])
    expect(rows).toEqual(copy)
  })
})
