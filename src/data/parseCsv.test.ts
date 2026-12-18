import { describe, expect, it } from 'vitest'
import { parseCsv, toCellValue } from './parseCsv.ts'

const sample = [
  'time,mag,magType,place,nst',
  '2026-11-18T22:15:24.904Z,4.2,mb,"44 km N of Kintinku, Tanzania",18',
  '2026-11-18T23:39:21.280Z,3.36,ml,"18 km ENE of Borrego Springs, CA",',
  '',
].join('\n')

describe('parseCsv', () => {
  it('parses rows with typed numbers and quoted commas', () => {
    const rows = parseCsv(sample)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual({
      time: '2026-11-18T22:15:24.904Z',
      mag: 4.2,
      magType: 'mb',
      place: '44 km N of Kintinku, Tanzania',
      nst: 18,
    })
  })

  it('turns empty cells into null', () => {
    expect(parseCsv(sample)[1]?.['nst']).toBeNull()
  })

  it('throws a readable error for malformed CSV', () => {
    expect(() => parseCsv('a,b\n1,2,3\n')).toThrow(/Could not parse CSV \(data row 1\)/)
  })
})

describe('toCellValue', () => {
  it.each([
    ['4.2', 4.2],
    ['-10', -10],
    ['.5', 0.5],
    ['1e3', 1000],
    ['', null],
    ['mb', 'mb'],
    ['2026-11-18T22:15:24.904Z', '2026-11-18T22:15:24.904Z'],
    ['us6000udh5', 'us6000udh5'],
  ])('converts %j to %j', (raw, expected) => {
    expect(toCellValue(raw)).toBe(expected)
  })
})
