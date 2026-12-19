import { describe, expect, it } from 'vitest'
import { parseCsv, skipLines } from './parseCsv.ts'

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

/** A synthetic bank-style export: title lines, semicolons, comma decimals, day-first dates. */
const bankStyle = [
  'Account statement',
  'Period: 01.12.2026 - 18.12.2026',
  '',
  'Date;Description;Category;Amount;Balance',
  '01.12.2026;Grocery store;Food;-45,90;1.954,10',
  '03.12.2026 09:15;Salary;Income;2.500,00;4.454,10',
  '18.12.2026;"Cafe; corner";Food;-3,5;4.450,60',
].join('\r\n')

describe('parseCsv with options', () => {
  it('reads a semicolon file with title lines, comma decimals and day-first dates', () => {
    const rows = parseCsv(bankStyle, {
      delimiter: ';',
      skipLines: 3,
      decimal: ',',
      dateOrder: 'dmy',
    })
    expect(rows).toEqual([
      {
        Date: '2026-12-01',
        Description: 'Grocery store',
        Category: 'Food',
        Amount: -45.9,
        Balance: 1954.1,
      },
      {
        Date: '2026-12-03T09:15:00Z',
        Description: 'Salary',
        Category: 'Income',
        Amount: 2500,
        Balance: 4454.1,
      },
      {
        Date: '2026-12-18',
        Description: 'Cafe; corner',
        Category: 'Food',
        Amount: -3.5,
        Balance: 4450.6,
      },
    ])
  })

  it('detects the delimiter when none is given', () => {
    expect(parseCsv('a\tb\n1\t2\n')).toEqual([{ a: 1, b: 2 }])
    expect(parseCsv('a|b\n1|2\n')).toEqual([{ a: 1, b: 2 }])
  })

  it('reads a file with a single column', () => {
    expect(parseCsv('name\nAda\nGrace\n')).toEqual([{ name: 'Ada' }, { name: 'Grace' }])
  })

  it('removes a byte order mark and spaces around headers', () => {
    expect(parseCsv('\uFEFF id , name\n1,Ada\n')).toEqual([{ id: 1, name: 'Ada' }])
  })

  it('leaves dates as written without a date order', () => {
    expect(parseCsv('when\n18.12.2026\n')).toEqual([{ when: '18.12.2026' }])
  })
})

describe('skipLines', () => {
  it.each([
    ['a\nb\nc', 0, 'a\nb\nc'],
    ['a\nb\nc', 2, 'c'],
    ['a\r\nb\r\nc', 1, 'b\r\nc'],
    ['a\rb', 1, 'b'],
    ['a\nb', 5, ''],
  ])('skips lines of %j', (text, count, expected) => {
    expect(skipLines(text, count)).toBe(expected)
  })
})
