import type { ParseOptions, Row } from '../../schema/index.ts'

/** Drops fields that are unset, so a source's options hold only real choices. */
export function cleanOptions(options: ParseOptions): ParseOptions | undefined {
  const entries = Object.entries(options).filter(([, value]) => value !== undefined)
  return entries.length === 0 ? undefined : (Object.fromEntries(entries) as ParseOptions)
}

/** All column names, in first-seen order: rows of a JSON source may differ in their fields. */
export function columnsOf(rows: readonly Row[]): string[] {
  const columns = new Set<string>()
  for (const row of rows.slice(0, 100)) for (const key of Object.keys(row)) columns.add(key)
  return [...columns]
}
