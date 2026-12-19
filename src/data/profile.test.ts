import { describe, expect, it } from 'vitest'
import type { Row } from '../schema/index.ts'
import { profileColumns } from './profile.ts'

const rows: Row[] = [
  { date: '2026-12-02', text: 'Shop', amount: -42.1, flag: true, mixed: 1 },
  { date: '2026-12-15', text: 'Salary', amount: 2500, flag: false, mixed: 'one' },
  { date: '2026-12-03', text: 'Shop', amount: null, flag: true, mixed: '' },
  { date: '2026-12-03T10:00:00Z', text: '', amount: 7 },
]

describe('profileColumns', () => {
  const [date, text, amount, flag, mixed, missing] = profileColumns(rows, [
    'date',
    'text',
    'amount',
    'flag',
    'mixed',
    'missing',
  ])

  it('finds the kind of each column', () => {
    expect([date, text, amount, flag, mixed, missing].map((profile) => profile?.kind)).toEqual([
      'date',
      'text',
      'number',
      'boolean',
      'mixed',
      'empty',
    ])
  })

  it('counts empty and different values', () => {
    expect(text).toMatchObject({ empty: 1, distinct: 2 })
    expect(amount).toMatchObject({ empty: 1, distinct: 3 })
    expect(flag).toMatchObject({ empty: 1, distinct: 2 })
    expect(missing).toMatchObject({ empty: 4, distinct: 0 })
  })

  it('gives the range of number and date columns only', () => {
    expect(amount).toMatchObject({ min: -42.1, max: 2500 })
    expect(date).toMatchObject({ min: '2026-12-02', max: '2026-12-15' })
    expect(text).not.toHaveProperty('min')
    expect(mixed).not.toHaveProperty('min')
  })

  it('tells the number 1 and the text "1" apart', () => {
    const [column] = profileColumns([{ a: 1 }, { a: '1' }], ['a'])
    expect(column).toMatchObject({ kind: 'mixed', distinct: 2 })
  })
})
