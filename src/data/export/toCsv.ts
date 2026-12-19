import Papa from 'papaparse'
import type { CellValue, Row } from '../../schema/index.ts'

function cellText(value: CellValue | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

/** Rows as comma-separated CSV with a header row, numbers written with a decimal point. */
export function rowsToCsv(rows: readonly Row[], columns: readonly string[]): string {
  return Papa.unparse(
    {
      fields: [...columns],
      data: rows.map((row) => columns.map((column) => cellText(row[column]))),
    },
    { newline: '\r\n' },
  )
}
