import { describe, expect, it } from 'vitest'
import { formatMeasure } from './format.ts'

describe('formatMeasure', () => {
  it('formats counts as whole numbers and column measures to two decimals', () => {
    expect(formatMeasure(1234, 'count')).toBe('1,234')
    expect(formatMeasure(3.14159, { avg: 'mag' })).toBe('3.14')
    expect(formatMeasure(4, { avg: 'mag' })).toBe('4')
    expect(formatMeasure(1234.5, { sum: 'amount' })).toBe('1,234.5')
  })

  it('shows a dash for missing values', () => {
    expect(formatMeasure(null, { avg: 'mag' })).toBe('—')
    expect(formatMeasure(undefined, 'count')).toBe('—')
  })
})
