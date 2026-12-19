import { z } from 'zod'
import { propHints } from '../../propHints.ts'

/** How a Metric shows its number: plain, as a percentage (0.25 is 25%), or as money. */
export const metricFormatSchema = z.union([
  z.literal('number').register(propHints, { label: 'Number' }),
  z.literal('percent').register(propHints, { label: 'Percent' }),
  z
    .object({ currency: z.string().register(propHints, { label: 'Currency code' }) })
    .strict()
    .register(propHints, { label: 'Currency' }),
])

export type MetricFormat = z.infer<typeof metricFormatSchema>

/**
 * Number options for a format. A currency code that `Intl` does not know
 * (such as one still being typed) falls back to a plain number.
 */
function formatOptions(format: MetricFormat): Intl.NumberFormatOptions {
  if (format === 'number') return {}
  if (format === 'percent') return { style: 'percent' }
  const currency = format.currency.trim().toUpperCase()
  try {
    new Intl.NumberFormat('en-US', { style: 'currency', currency })
    return { style: 'currency', currency }
  } catch {
    return {}
  }
}

/**
 * Formats a Metric value. Without `decimals`, whole numbers (such as counts)
 * show none and other values up to two.
 */
export function formatMetric(
  value: number | null,
  format: MetricFormat,
  decimals: number | undefined,
): string {
  if (value === null || Number.isNaN(value)) return '—'
  const digits =
    decimals === undefined
      ? { minimumFractionDigits: 0, maximumFractionDigits: 2 }
      : { minimumFractionDigits: decimals, maximumFractionDigits: decimals }
  return new Intl.NumberFormat('en-US', { ...formatOptions(format), ...digits }).format(value)
}
