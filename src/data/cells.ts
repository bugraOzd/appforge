import type { CellValue, ParseOptions } from '../schema/index.ts'

/** The options that change how one cell is read. */
export type CellOptions = Pick<ParseOptions, 'decimal' | 'dateOrder'>

const DOT_NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i
const DOT_GROUPED = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/
const COMMA_NUMBER = /^[+-]?(\d+(,\d*)?|,\d+)$/
const COMMA_GROUPED = /^[+-]?\d{1,3}([. ]\d{3})+(,\d+)?$/

/**
 * Reads a number written with the given decimal mark, or returns null.
 * Thousands separators are accepted only in strict groups of three
 * (`1.234.567,89`), so ids, IBANs and phone numbers stay text.
 */
export function parseNumber(text: string, decimal: '.' | ',' = '.'): number | null {
  if (decimal === '.') {
    if (DOT_NUMBER.test(text)) return Number(text)
    if (DOT_GROUPED.test(text)) return Number(text.replaceAll(',', ''))
    return null
  }
  if (COMMA_NUMBER.test(text) || COMMA_GROUPED.test(text)) {
    return Number(text.replace(/[. ]/g, '').replace(',', '.'))
  }
  return null
}

/** Three numbers and an optional time, such as `18.12.2026 14:05` or `2026/12/18`. */
export const DATE_PATTERN =
  /^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/

const pad = (value: number, width = 2) => String(value).padStart(width, '0')

/**
 * Reads a date whose parts are in the given order and returns it as ISO
 * text, or null when the text is not such a date. A two-digit year means
 * 20xx. A time without a zone is written as UTC, so the Chart's day buckets
 * (which are UTC days) never shift with the viewer's time zone.
 */
export function parseDate(text: string, order: 'ymd' | 'dmy' | 'mdy'): string | null {
  const match = DATE_PATTERN.exec(text)
  if (!match) return null
  const [a, b, c] = [match[1], match[2], match[3]].map(Number) as [number, number, number]
  const [rawYear, month, day] =
    order === 'ymd' ? [a, b, c] : order === 'dmy' ? [c, b, a] : [c, a, b]
  const yearDigits = (order === 'ymd' ? match[1] : match[3])?.length ?? 0
  if (yearDigits !== 2 && yearDigits !== 4) return null
  const year = yearDigits === 2 ? 2000 + rawYear : rawYear
  const [hours, minutes, seconds] = [match[4], match[5], match[6]].map((part) =>
    part === undefined ? undefined : Number(part),
  )

  const date = new Date(Date.UTC(year, month - 1, day, hours ?? 0, minutes ?? 0, seconds ?? 0))
  const valid =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    date.getUTCHours() === (hours ?? 0) &&
    date.getUTCMinutes() === (minutes ?? 0)
  if (!valid) return null

  const isoDate = `${pad(year, 4)}-${pad(month)}-${pad(day)}`
  if (hours === undefined) return isoDate
  return `${isoDate}T${pad(hours)}:${pad(minutes ?? 0)}:${pad(seconds ?? 0)}Z`
}

/**
 * Converts one raw CSV cell. Empty cells become null, numbers become numbers
 * so sorting and averages work, and, when a date order is given, dates
 * become ISO text. Everything else stays as written. Papa Parse's own
 * `dynamicTyping` is not used because it turns ISO timestamps into `Date`
 * objects, which are not plain JSON values.
 */
export function toCellValue(raw: string, options: CellOptions = {}): CellValue {
  const text = raw.trim()
  if (text === '') return null
  if (options.dateOrder !== undefined) {
    const date = parseDate(text, options.dateOrder)
    if (date !== null) return date
  }
  return parseNumber(text, options.decimal) ?? raw
}
