import type { RangeValue, VariableValue } from '../../../schema/index.ts'
import { rangeValueSchema } from '../../../schema/index.ts'

export type RangeKind = 'number' | 'date'

/** The two inputs' text. */
export interface RangeText {
  from: string
  to: string
}

const EMPTY: RangeText = { from: '', to: '' }

function endToText(end: RangeValue['from']): string {
  return end === null ? '' : String(end)
}

/** The inputs' text for a variable value; anything but a range shows empty inputs. */
export function rangeToText(value: VariableValue | undefined): RangeText {
  const parsed = rangeValueSchema.safeParse(value)
  return parsed.success
    ? { from: endToText(parsed.data.from), to: endToText(parsed.data.to) }
    : EMPTY
}

function textToEnd(text: string, kind: RangeKind): RangeValue['from'] {
  const trimmed = text.trim()
  if (trimmed === '') return null
  if (kind === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null
  const number = Number(trimmed)
  return Number.isFinite(number) ? number : null
}

/**
 * The variable value for the inputs' text: a range, or `null` when both ends
 * are empty or unreadable (no filter).
 */
export function textToRange(text: RangeText, kind: RangeKind): RangeValue | null {
  const from = textToEnd(text.from, kind)
  const to = textToEnd(text.to, kind)
  return from === null && to === null ? null : { from, to }
}
