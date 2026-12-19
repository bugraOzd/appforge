import { cellToText } from '../../runtime/filter.ts'
import type { Row } from '../../schema/index.ts'

/**
 * Rows where any of the columns contains every word of the query, ignoring
 * case. An empty query keeps every row.
 */
export function searchRows(
  rows: readonly Row[],
  columns: readonly string[],
  query: string,
): readonly Row[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return rows
  return rows.filter((row) => {
    const text = columns.map((column) => cellToText(row[column]).toLocaleLowerCase()).join('\n')
    return words.every((word) => text.includes(word))
  })
}
