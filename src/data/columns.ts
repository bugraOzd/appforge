import type { Row } from '../schema/index.ts'

/**
 * All column names, in first-seen order: rows of a JSON source may differ in
 * their fields. `sample` limits how many rows are looked at, for previews.
 */
export function columnsOf(rows: readonly Row[], sample = rows.length): string[] {
  const columns = new Set<string>()
  for (const row of rows.slice(0, sample)) for (const key of Object.keys(row)) columns.add(key)
  return [...columns]
}
