import type { CellValue, Row } from '../src/schema/index.ts'

const DAY_MS = 24 * 60 * 60 * 1000

function shiftTime(value: CellValue | undefined, offsetMs: number): CellValue {
  if (value === undefined) return null
  if (typeof value !== 'string') return value
  const time = Date.parse(value)
  return Number.isNaN(time) ? value : new Date(time - offsetMs).toISOString()
}

/**
 * Makes `count` rows by repeating the sample: each copy is moved further back
 * in time (by the sample's time span plus a day) and gets unique ids. This is
 * synthetic data for performance tests, not real earthquakes.
 */
export function growRows(rows: readonly Row[], count: number): Row[] {
  if (rows.length === 0 || count <= rows.length) return rows.slice(0, count)
  const times = rows.map((row) => Date.parse(String(row['time']))).filter((t) => !Number.isNaN(t))
  const spanMs = times.length > 0 ? Math.max(...times) - Math.min(...times) + DAY_MS : DAY_MS

  const result: Row[] = []
  for (let copy = 0; result.length < count; copy += 1) {
    for (const row of rows) {
      if (result.length === count) break
      if (copy === 0) {
        result.push(row)
        continue
      }
      const offset = copy * spanMs
      result.push({
        ...row,
        id: `${String(row['id'])}-copy${copy}`,
        time: shiftTime(row['time'], offset),
        updated: shiftTime(row['updated'], offset),
      })
    }
  }
  return result
}
