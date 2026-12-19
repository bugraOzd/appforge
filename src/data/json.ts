import type { CellValue, Row } from '../schema/index.ts'
import { resolveUrl, unreachable } from './csv.ts'
import type { SourceLoader } from './types.ts'

type JsonObject = Record<string, unknown>

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A plain JSON value as a cell: deeper objects and arrays become JSON text. */
function toCell(value: unknown): CellValue {
  if (value === null || value === undefined) return null
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }
  return JSON.stringify(value)
}

/**
 * Turns one JSON object into a flat row. Nested objects are flattened one
 * level into dotted keys (`address.city`), which covers most REST
 * responses; anything deeper, and arrays, are kept as JSON text so no data
 * is lost and every value is still a plain cell.
 */
export function toRow(item: JsonObject): Row {
  const row: Row = {}
  for (const [key, value] of Object.entries(item)) {
    if (isObject(value)) {
      for (const [inner, innerValue] of Object.entries(value)) {
        row[`${key}.${inner}`] = toCell(innerValue)
      }
    } else {
      row[key] = toCell(value)
    }
  }
  return row
}

/** Takes the rows out of a JSON response: the array at `path`, or the response itself. */
export function rowsFromJson(data: unknown, path?: string): Row[] {
  let value = data
  const keys = path === undefined ? [] : path.split('.')
  for (const [index, key] of keys.entries()) {
    if (!isObject(value) || !(key in value)) {
      const where = keys.slice(0, index + 1).join('.')
      throw new Error(`The JSON response has no "${where}".`)
    }
    value = value[key]
  }
  const what = path === undefined ? 'The JSON response' : `"${path}" in the JSON response`
  if (!Array.isArray(value)) {
    throw new Error(`${what} is not a list of rows. Set the path to the list, such as data.items.`)
  }
  return value.map((item, index) => {
    if (!isObject(item)) {
      throw new Error(`${what} must be a list of objects; item ${index + 1} is not an object.`)
    }
    return toRow(item)
  })
}

/** Loads rows from a URL that returns JSON. */
export function createJsonLoader(
  fetchFn: typeof fetch = (...args) => fetch(...args),
  baseUrl: string = import.meta.env.BASE_URL,
): SourceLoader<'json'> {
  return async (source) => {
    const url = resolveUrl(source.url, baseUrl)
    let response: Response
    try {
      response = await fetchFn(url, { headers: { Accept: 'application/json' } })
    } catch (error) {
      const failure = unreachable(url, error)
      throw new Error(
        `${failure.message} If the server is running, it may not allow requests from other sites (CORS).`,
        { cause: error },
      )
    }
    if (!response.ok) {
      throw new Error(`Could not load ${url}: HTTP ${response.status}`)
    }
    let data: unknown
    try {
      data = await response.json()
    } catch (error) {
      throw new Error(`${url} did not return valid JSON.`, { cause: error })
    }
    return rowsFromJson(data, source.path)
  }
}
