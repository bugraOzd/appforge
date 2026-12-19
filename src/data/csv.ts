import { parseCsv } from './parseCsv.ts'
import { decode } from './text.ts'
import type { SourceLoader } from './types.ts'

/**
 * Resolves a source URL against the app's base URL. A URL that starts with
 * `/` is relative to the app root, so it keeps working when the app is
 * served from a sub-path such as GitHub Pages. Absolute URLs are kept.
 */
export function resolveUrl(url: string, baseUrl: string): string {
  if (/^[a-z][a-z\d+.-]*:/i.test(url)) return url
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return url.startsWith('/') ? `${base}${url.slice(1)}` : `${base}${url}`
}

/** Describes a failed fetch in a sentence, e.g. when a server is not running. */
export function unreachable(url: string, error: unknown): Error {
  const reason = error instanceof Error ? error.message : String(error)
  return new Error(`Could not reach ${url} (${reason}).`)
}

export function createCsvLoader(
  fetchFn: typeof fetch = (...args) => fetch(...args),
  baseUrl: string = import.meta.env.BASE_URL,
): SourceLoader<'csv'> {
  return async (source) => {
    const url = resolveUrl(source.url, baseUrl)
    let response: Response
    try {
      response = await fetchFn(url)
    } catch (error) {
      throw unreachable(url, error)
    }
    if (!response.ok) {
      throw new Error(`Could not load ${url}: HTTP ${response.status}`)
    }
    const options = source.options ?? {}
    return parseCsv(decode(await response.arrayBuffer(), options.encoding), options)
  }
}
