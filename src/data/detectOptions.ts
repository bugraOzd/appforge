import Papa from 'papaparse'
import type { ParseOptions } from '../schema/index.ts'
import { DATE_PATTERN, parseNumber } from './cells.ts'
import { decode, detectEncoding, type Encoding } from './text.ts'

const DELIMITERS = [',', ';', '\t', '|'] as const
/** How many lines the guesses look at. */
const SAMPLE_LINES = 200
/** How far down a header row is looked for. */
const MAX_SKIP = 20

/** Every field in the result, `undefined` meaning "leave the default". */
type Guess = Omit<ParseOptions, 'encoding'>

/** The most common value; on a tie, the one seen first. */
function mostCommon(values: readonly number[]): number {
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  let best = 0
  let bestCount = 0
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value
      bestCount = count
    }
  }
  return best
}

/**
 * Finds the delimiter and the header line. For each candidate the sample is
 * split into rows (quotes respected) and the usual field count above one found; the
 * candidate whose rows most often share a field count above one wins, and
 * the header is the first row with that count.
 */
function detectLayout(text: string): { delimiter?: (typeof DELIMITERS)[number]; header: number } {
  let best: { delimiter: (typeof DELIMITERS)[number]; header: number; score: number } | null = null
  for (const delimiter of DELIMITERS) {
    const rows = Papa.parse<string[]>(text, { delimiter, preview: SAMPLE_LINES }).data
    const counts = rows.map((row) => row.length)
    // Rows of one field (titles, blank lines) cannot be rows of a table with columns.
    const fields = mostCommon(counts.filter((count) => count > 1))
    if (fields < 2) continue
    const score = counts.filter((count) => count === fields).length
    const header = counts.indexOf(fields)
    if (header <= MAX_SKIP && (best === null || score > best.score)) {
      best = { delimiter, header, score }
    }
  }
  return best === null ? { header: 0 } : { delimiter: best.delimiter, header: best.header }
}

/** Comma decimals when more cells read as `1.234,56` than as `1,234.56`. */
function detectDecimal(cells: readonly string[]): '.' | ',' | undefined {
  let comma = 0
  let dot = 0
  for (const cell of cells) {
    // Plain whole numbers read the same either way and decide nothing.
    if (/^[+-]?\d+$/.test(cell)) continue
    if (parseNumber(cell, ',') !== null) comma += 1
    if (parseNumber(cell, '.') !== null) dot += 1
  }
  return comma > dot ? ',' : undefined
}

/**
 * The order of date parts. A four-digit first part means year first. Else a
 * first part above 12 must be a day, and a second part above 12 means month
 * first. When nothing tells, dates written with dots are read day first, as
 * they are in most countries that write them so; others are left alone for
 * the user to choose.
 */
function detectDateOrder(cells: readonly string[]): ParseOptions['dateOrder'] {
  const dates = cells.flatMap((cell) => {
    const match = DATE_PATTERN.exec(cell)
    return match ? [match] : []
  })
  if (dates.length === 0) return undefined
  if (dates.every((match) => match[1]?.length === 4)) {
    // ISO dates (2026-12-18) already work as they are.
    return dates.every((match) => /^\d{4}-\d{2}-\d{2}/.test(match[0])) ? undefined : 'ymd'
  }
  if (dates.some((match) => Number(match[1]) > 12)) return 'dmy'
  if (dates.some((match) => Number(match[2]) > 12)) return 'mdy'
  return dates.every((match) => match[0].includes('.')) ? 'dmy' : undefined
}

/**
 * Guesses how to read a CSV text: its delimiter, the lines above its header,
 * its decimal mark and its date order. The result is a starting point the
 * user checks in a preview, not a promise. A decimal mark, date order or
 * skip count that matches the default is left out.
 */
export function detectOptions(text: string): Guess {
  const sample = text.replace(/^\uFEFF/, '')
  const { delimiter, header } = detectLayout(sample)
  const rows = Papa.parse<string[]>(sample, {
    delimiter: delimiter ?? ',',
    preview: SAMPLE_LINES,
  }).data.slice(header + 1)
  const cells = rows.flat().map((cell) => cell.trim())

  const guess: Guess = {}
  if (delimiter !== undefined) guess.delimiter = delimiter
  if (header > 0) guess.skipLines = header
  const decimal = detectDecimal(cells)
  if (decimal !== undefined) guess.decimal = decimal
  const dateOrder = detectDateOrder(cells)
  if (dateOrder !== undefined) guess.dateOrder = dateOrder
  return guess
}

/**
 * Guesses every parse option of a CSV file from its bytes: the encoding
 * (UTF-8, or `fallbackEncoding` when the bytes are not UTF-8), then the
 * rest from the decoded text.
 */
export function detectCsvOptions(
  bytes: ArrayBuffer | Uint8Array,
  fallbackEncoding: Encoding,
): ParseOptions {
  const encoding = detectEncoding(bytes, fallbackEncoding)
  const guess = detectOptions(decode(bytes, encoding))
  return encoding === 'utf-8' ? guess : { ...guess, encoding }
}
