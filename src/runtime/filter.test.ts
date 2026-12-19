import { describe, expect, it } from 'vitest'
import type { Row } from '../schema/index.ts'
import { applyFilters, cellToText, distinctValues, foldText, sortRows } from './filter.ts'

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

describe('applyFilters', () => {
  it('returns all rows without active filters', () => {
    expect(applyFilters(rows, [])).toBe(rows)
    expect(
      applyFilters(rows, [
        { field: 'magType', op: 'equals', value: null },
        { field: '*', op: 'contains', value: '  ' },
        { field: 'magType', op: 'in', value: [] },
        { field: 'mag', op: 'between', value: { from: null, to: null } },
      ]),
    ).toBe(rows)
  })

  it('equals: compares the text form of the cell', () => {
    expect(ids(applyFilters(rows, [{ field: 'magType', op: 'equals', value: 'ml' }]))).toEqual([
      'a',
      'c',
    ])
    expect(ids(applyFilters(rows, [{ field: 'mag', op: 'equals', value: '10' }]))).toEqual(['b'])
    expect(applyFilters(rows, [{ field: 'magType', op: 'equals', value: 'mw' }])).toEqual([])
  })

  it('contains: needs every word, ignoring case and accents, in one column or any', () => {
    const shops: Row[] = [
      { id: 'x', name: 'MELEK GIDA ESKİŞEHİR', city: 'ESKİŞEHİR' },
      { id: 'y', name: 'Lion Tekel Eskisehir', city: 'Eskisehir' },
      { id: 'z', name: 'Taxi POS', city: 'İstanbul' },
    ]
    expect(
      ids(applyFilters(shops, [{ field: 'name', op: 'contains', value: 'eskişehir' }])),
    ).toEqual(['x', 'y'])
    expect(
      ids(applyFilters(shops, [{ field: '*', op: 'contains', value: 'pos istanbul' }])),
    ).toEqual(['z'])
    expect(ids(applyFilters(shops, [{ field: 'city', op: 'contains', value: 'gida' }]))).toEqual([])
  })

  it('in: keeps rows whose cell is one of the values', () => {
    expect(ids(applyFilters(rows, [{ field: 'magType', op: 'in', value: ['mb', 'zz'] }]))).toEqual([
      'b',
    ])
  })

  it('between numbers: inclusive, open ends allowed, non-numbers never match', () => {
    const between = (from: number | null, to: number | null) =>
      ids(applyFilters(rows, [{ field: 'mag', op: 'between', value: { from, to } }]))
    expect(between(2.5, 4)).toEqual(['a', 'd'])
    expect(between(4, null)).toEqual(['b', 'd'])
    expect(between(null, 3)).toEqual(['a'])
  })

  it('between dates: a date-only end covers its whole UTC day', () => {
    const events: Row[] = [
      { id: 'p', when: '2026-11-04T23:59:59Z' },
      { id: 'q', when: '2026-11-05' },
      { id: 'r', when: '2026-11-30T18:00:00Z' },
      { id: 's', when: '2026-12-01T00:00:00Z' },
      { id: 't', when: 'not a date' },
      { id: 'u', when: null },
    ]
    expect(
      ids(
        applyFilters(events, [
          { field: 'when', op: 'between', value: { from: '2026-11-05', to: '2026-11-30' } },
        ]),
      ),
    ).toEqual(['q', 'r'])
  })

  it('combines filters with AND', () => {
    expect(
      ids(
        applyFilters(rows, [
          { field: 'magType', op: 'equals', value: 'ml' },
          { field: 'mag', op: 'between', value: { from: 1, to: null } },
        ]),
      ),
    ).toEqual(['a'])
  })

  it('ignores a value of the wrong shape', () => {
    expect(applyFilters(rows, [{ field: 'mag', op: 'between', value: 'oops' }])).toBe(rows)
  })
})

describe('foldText', () => {
  it('lower-cases and drops accents, including Turkish dotted and dotless i', () => {
    expect(foldText('ESKİŞEHİR')).toBe('eskisehir')
    expect(foldText('ıŞÇĞÖÜ Café')).toBe('iscgou cafe')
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
