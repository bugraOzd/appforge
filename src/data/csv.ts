import Papa from 'papaparse'
import { z } from 'zod'
import type { CellValue, Row } from '../schema/index.ts'
import type { DatasetLoader } from './types.ts'

const NUMBER_PATTERN = /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i

/**
 * Converts one raw CSV cell. Numeric cells become numbers so sorting and
 * averages work, and empty cells become null. Papa Parse's own
 * `dynamicTyping` is not used because it also turns ISO timestamps into
 * `Date` objects, which are not plain JSON values.
 */
export function toCellValue(raw: string): CellValue {
  if (raw === '') return null
  return NUMBER_PATTERN.test(raw) ? Number(raw) : raw
}

const rawRowsSchema = z.array(z.record(z.string(), z.string()))

/** Parses CSV text with a header row into typed rows. */
export function parseCsv(text: string): Row[] {
  const result = Papa.parse<unknown>(text, { header: true, skipEmptyLines: true })
  const firstError = result.errors[0]
  if (firstError) {
    const where = firstError.row === undefined ? '' : ` (data row ${firstError.row + 1})`
    throw new Error(`Could not parse CSV${where}: ${firstError.message}`)
  }
  return rawRowsSchema
    .parse(result.data)
    .map((raw) => Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, toCellValue(v)])))
}

/**
 * Resolves a dataset source against the app's base URL. A source that starts
 * with `/` is relative to the app root, so it keeps working when the app is
 * served from a sub-path such as GitHub Pages.
 */
export function resolveSource(source: string, baseUrl: string): string {
  if (/^[a-z][a-z\d+.-]*:/i.test(source)) return source
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return source.startsWith('/') ? `${base}${source.slice(1)}` : `${base}${source}`
}

export function createCsvLoader(
  fetchFn: typeof fetch = (...args) => fetch(...args),
  baseUrl: string = import.meta.env.BASE_URL,
): DatasetLoader {
  return async (source) => {
    const url = resolveSource(source, baseUrl)
    const response = await fetchFn(url)
    if (!response.ok) {
      throw new Error(`Could not load ${url}: HTTP ${response.status}`)
    }
    return parseCsv(await response.text())
  }
}
