import type { Measure } from '../../aggregate.ts'

const countFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const decimalFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

/** Formats a chart value: counts as whole numbers, column measures to two decimals. */
export function formatMeasure(value: unknown, measure: Measure): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—'
  return (measure === 'count' ? countFormat : decimalFormat).format(value)
}
