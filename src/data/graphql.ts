import { Client, fetchExchange } from '@urql/core'
import { z } from 'zod'
import { rowSchema, type Row } from '../schema/index.ts'
import { resolveUrl, unreachable } from './csv.ts'
import type { SourceLoader } from './types.ts'

const resultSchema = z.record(z.string(), z.unknown())
const rowsSchema = z.array(rowSchema)

/** Takes the rows from a result: the first field must be a list of flat objects. */
export function rowsFromResult(data: unknown): Row[] {
  const fields = resultSchema.safeParse(data)
  const [name, value] = (fields.success ? Object.entries(fields.data)[0] : undefined) ?? []
  if (name === undefined) throw new Error('The GraphQL query returned no data.')
  const rows = rowsSchema.safeParse(value)
  if (!rows.success) {
    throw new Error(
      `The GraphQL field "${name}" must be a list of flat objects (one per row) whose values are text, numbers, true/false or null.`,
    )
  }
  return rows.data
}

/**
 * Loads rows with a GraphQL query, using urql's core client. The React
 * bindings are not needed: loading runs in a Redux thunk, not in a component.
 * Results are not cached here; `withCache` already shares each load.
 */
export function createGraphqlLoader(
  fetchFn: typeof fetch = (...args) => fetch(...args),
  baseUrl: string = import.meta.env.BASE_URL,
): SourceLoader<'graphql'> {
  const clients = new Map<string, Client>()
  const clientFor = (url: string) => {
    let client = clients.get(url)
    if (!client) {
      client = new Client({
        url,
        fetch: fetchFn,
        exchanges: [fetchExchange],
        requestPolicy: 'network-only',
        // Always POST: queries listing many columns can get long for a URL.
        preferGetMethod: false,
      })
      clients.set(url, client)
    }
    return client
  }

  return async (source) => {
    const url = resolveUrl(source.url, baseUrl)
    const result = await clientFor(url).query(source.query, {}).toPromise()
    if (result.error) {
      const { networkError, graphQLErrors } = result.error
      if (networkError) throw unreachable(url, networkError)
      throw new Error(
        `The GraphQL server at ${url} reported: ${graphQLErrors.map((e) => e.message).join(' ')}`,
      )
    }
    return rowsFromResult(result.data)
  }
}
