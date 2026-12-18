// Downloads the sample earthquake snapshot from the USGS FDSN event web service
// and writes it to public/data/earthquakes.csv.
// Service docs: https://earthquake.usgs.gov/fdsnws/event/1/
//
// Usage: npm run fetch-data
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const USGS_QUERY_ENDPOINT = 'https://earthquake.usgs.gov/fdsnws/event/1/query'
export const DEFAULT_DAYS = 30
export const DEFAULT_MIN_MAGNITUDE = 2.5
export const MAX_SNAPSHOT_BYTES = 1024 * 1024

const OUTPUT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../public/data/earthquakes.csv',
)

/** ISO 8601 in UTC without milliseconds, e.g. 2026-11-19T00:00:00Z. */
export function toUsgsTime(date) {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

/**
 * Builds the USGS query URL for earthquakes in [start, end] at or above minMagnitude,
 * oldest first, as CSV.
 */
export function buildQueryUrl({ start, end, minMagnitude }) {
  if (!(start instanceof Date) || !(end instanceof Date)) {
    throw new TypeError('start and end must be Date objects')
  }
  if (start >= end) {
    throw new RangeError('start must be before end')
  }
  const url = new URL(USGS_QUERY_ENDPOINT)
  url.searchParams.set('format', 'csv')
  url.searchParams.set('eventtype', 'earthquake')
  url.searchParams.set('starttime', toUsgsTime(start))
  url.searchParams.set('endtime', toUsgsTime(end))
  url.searchParams.set('minmagnitude', String(minMagnitude))
  url.searchParams.set('orderby', 'time-asc')
  return url
}

/** Window of `days` days ending at `now`. */
export function defaultWindow(now = new Date(), days = DEFAULT_DAYS) {
  const start = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
  return { start, end: now }
}

async function main() {
  const url = buildQueryUrl({ ...defaultWindow(), minMagnitude: DEFAULT_MIN_MAGNITUDE })
  console.log(`Fetching ${url}`)

  const response = await fetch(url, { headers: { 'User-Agent': 'appforge-sample-data-script' } })
  if (!response.ok) {
    throw new Error(`USGS request failed: HTTP ${response.status} ${response.statusText}`)
  }
  const csv = await response.text()
  const bytes = Buffer.byteLength(csv, 'utf8')
  const rows = csv.trimEnd().split('\n').length - 1

  if (rows < 1) {
    throw new Error('USGS returned no rows; refusing to overwrite the snapshot')
  }
  if (bytes > MAX_SNAPSHOT_BYTES) {
    throw new Error(
      `Snapshot is ${bytes} bytes, over the ${MAX_SNAPSHOT_BYTES} byte limit. Raise the minimum magnitude.`,
    )
  }

  await mkdir(dirname(OUTPUT_PATH), { recursive: true })
  await writeFile(OUTPUT_PATH, csv)
  console.log(`Wrote ${rows} rows (${(bytes / 1024).toFixed(1)} KiB) to ${OUTPUT_PATH}`)
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (invokedDirectly) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
