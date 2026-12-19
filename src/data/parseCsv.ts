import Papa from 'papaparse'
import { z } from 'zod'
import type { ParseOptions, Row } from '../schema/index.ts'
import { toCellValue } from './cells.ts'
import { decode } from './text.ts'

const rawRowsSchema = z.array(z.record(z.string(), z.string()))

/** Drops the first `count` lines, such as a title or account details above the header. */
export function skipLines(text: string, count: number): string {
  let start = 0
  for (let line = 0; line < count; line += 1) {
    const end = text.slice(start).search(/\r\n|\n|\r/)
    if (end === -1) return ''
    start += end + (text.startsWith('\r\n', start + end) ? 2 : 1)
  }
  return text.slice(start)
}

/**
 * Parses CSV text with a header row into typed rows, read with the given
 * options (see `parseOptionsSchema`). Without options it reads a plain
 * comma-separated file. Kept free of browser and Vite APIs so the local
 * GraphQL server and scripts can use it too.
 */
export function parseCsv(text: string, options: ParseOptions = {}): Row[] {
  const body = skipLines(text.replace(/^\uFEFF/, ''), options.skipLines ?? 0)
  const result = Papa.parse<unknown>(body, {
    header: true,
    skipEmptyLines: 'greedy',
    // An empty delimiter asks Papa Parse to detect it.
    delimiter: options.delimiter ?? '',
    transformHeader: (header) => header.trim(),
  })
  // A file with a single column has no delimiter to detect; that is not an error.
  const firstError = result.errors.find((error) => error.type !== 'Delimiter')
  if (firstError) {
    const where = firstError.row === undefined ? '' : ` (data row ${firstError.row + 1})`
    throw new Error(`Could not parse CSV${where}: ${firstError.message}`)
  }
  const cellOptions = { decimal: options.decimal, dateOrder: options.dateOrder }
  return rawRowsSchema
    .parse(result.data)
    .map((raw) =>
      Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, toCellValue(v, cellOptions)])),
    )
}

/** Decodes a CSV file's bytes with the options' encoding, then parses it. */
export function parseCsvBytes(bytes: ArrayBuffer | Uint8Array, options: ParseOptions = {}): Row[] {
  return parseCsv(decode(bytes, options.encoding), options)
}
