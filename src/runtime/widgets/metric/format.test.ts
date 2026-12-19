import { describe, expect, it } from 'vitest'
import { formatMetric } from './format.ts'

describe('formatMetric', () => {
  it('shows whole numbers without decimals and others with up to two', () => {
    expect(formatMetric(1234, 'number', undefined)).toBe('1,234')
    expect(formatMetric(1234.5678, 'number', undefined)).toBe('1,234.57')
  })

  it('uses a fixed number of decimals when set', () => {
    expect(formatMetric(3, 'number', 2)).toBe('3.00')
    expect(formatMetric(2.6, 'number', 0)).toBe('3')
  })

  it('formats percentages and currencies', () => {
    expect(formatMetric(0.256, 'percent', 1)).toBe('25.6%')
    expect(formatMetric(48210.5, { currency: 'usd' }, 2)).toBe('$48,210.50')
    expect(formatMetric(100, { currency: 'TRY' }, 0)).toMatch(/^TRY\s?100$/)
  })

  it('falls back to a plain number for an unknown or unfinished currency code', () => {
    expect(formatMetric(100, { currency: 'T' }, 0)).toBe('100')
    expect(formatMetric(100, { currency: '' }, 0)).toBe('100')
  })

  it('shows a dash when there is no value', () => {
    expect(formatMetric(null, 'number', undefined)).toBe('—')
  })
})
