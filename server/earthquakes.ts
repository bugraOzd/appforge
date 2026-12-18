import { createSchema } from 'graphql-yoga'
import type { CellValue, Row } from '../src/schema/index.ts'

type ScalarType = 'String' | 'Float' | 'Int'

/**
 * The columns of the USGS CSV and their GraphQL types, in file order. The
 * schema is generated from this list, so the typed API and the CSV stay in step.
 */
export const EARTHQUAKE_FIELDS: ReadonlyArray<readonly [name: string, type: ScalarType]> = [
  ['time', 'String'],
  ['latitude', 'Float'],
  ['longitude', 'Float'],
  ['depth', 'Float'],
  ['mag', 'Float'],
  ['magType', 'String'],
  ['nst', 'Int'],
  ['gap', 'Float'],
  ['dmin', 'Float'],
  ['rms', 'Float'],
  ['net', 'String'],
  ['id', 'String'],
  ['updated', 'String'],
  ['place', 'String'],
  ['type', 'String'],
  ['horizontalError', 'Float'],
  ['depthError', 'Float'],
  ['magError', 'Float'],
  ['magNst', 'Int'],
  ['status', 'String'],
  ['locationSource', 'String'],
  ['magSource', 'String'],
]

/** A query that asks for every column, e.g. for a dataset source. */
export const ALL_FIELDS_QUERY = `{ earthquakes { ${EARTHQUAKE_FIELDS.map(([name]) => name).join(' ')} } }`

function fits(value: CellValue | undefined, type: ScalarType): boolean {
  if (value === null || value === undefined) return true
  if (type === 'String') return typeof value === 'string'
  if (type === 'Int') return Number.isInteger(value)
  return typeof value === 'number'
}

/**
 * Throws if a row does not match the declared types, so a wrong or changed
 * CSV fails at startup with a clear message instead of in the middle of a query.
 */
export function checkRows(rows: readonly Row[]): void {
  rows.forEach((row, index) => {
    for (const [name, type] of EARTHQUAKE_FIELDS) {
      if (!fits(row[name], type)) {
        throw new Error(
          `Data row ${index + 1}: column "${name}" should be ${type} but is ${JSON.stringify(row[name])}.`,
        )
      }
    }
  })
}

interface EarthquakeFilter {
  magType?: string | null
  type?: string | null
  minMag?: number | null
  maxMag?: number | null
}

/** Keeps the rows that match every filter field that is set. */
export function filterEarthquakes(rows: readonly Row[], filter: EarthquakeFilter = {}): Row[] {
  const { magType, type, minMag, maxMag } = filter
  return rows.filter((row) => {
    const mag = row['mag']
    if (magType != null && row['magType'] !== magType) return false
    if (type != null && row['type'] !== type) return false
    if (minMag != null && (typeof mag !== 'number' || mag < minMag)) return false
    if (maxMag != null && (typeof mag !== 'number' || mag > maxMag)) return false
    return true
  })
}

export function createEarthquakeSchema(rows: readonly Row[]) {
  checkRows(rows)
  const fields = EARTHQUAKE_FIELDS.map(([name, type]) => `  ${name}: ${type}`).join('\n')
  return createSchema({
    typeDefs: /* GraphQL */ `
      "One earthquake from the USGS catalog. Fields match the CSV columns."
      type Earthquake {
      ${fields}
      }

      "Every field that is set must match. Magnitudes are inclusive."
      input EarthquakeFilter {
        magType: String
        type: String
        minMag: Float
        maxMag: Float
      }

      type Query {
        "Earthquakes in file order, optionally filtered. Returns at most limit rows; a negative limit counts as 0."
        earthquakes(filter: EarthquakeFilter, limit: Int): [Earthquake!]!
      }
    `,
    resolvers: {
      Query: {
        earthquakes: (
          _parent: unknown,
          args: { filter?: EarthquakeFilter | null; limit?: number | null },
        ) => {
          const matches = filterEarthquakes(rows, args.filter ?? {})
          return args.limit == null ? matches : matches.slice(0, Math.max(0, args.limit))
        },
      },
    },
  })
}
