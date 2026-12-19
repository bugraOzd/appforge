import Papa from 'papaparse'

/** Rows of cell text as CSV, quoting cells that hold commas, quotes or line breaks. */
export function gridToCsv(rows: readonly (readonly string[])[]): string {
  return Papa.unparse(
    rows.map((row) => [...row]),
    { newline: '\n' },
  )
}
