import type { DatasetSource } from '../../schema/index.ts'

/** The bundled earthquake snapshot. */
export const SAMPLE_CSV_URL = '/data/earthquakes.csv'

/** Where `npm run server` serves the same data. */
export const LOCAL_GRAPHQL_URL = 'http://localhost:4000/graphql'

/** Asks the local server for every column of the earthquake data. */
export const SAMPLE_GRAPHQL_QUERY = `{
  earthquakes {
    time latitude longitude depth mag magType nst gap dmin rms net id
    updated place type horizontalError depthError magError magNst status
    locationSource magSource
  }
}`

/**
 * The source a dataset gets when the user switches its type: the bundled
 * sample, or the local server that serves the same rows over GraphQL.
 */
export function defaultSource(type: DatasetSource['type']): DatasetSource {
  return type === 'csv'
    ? { type: 'csv', url: SAMPLE_CSV_URL }
    : { type: 'graphql', url: LOCAL_GRAPHQL_URL, query: SAMPLE_GRAPHQL_QUERY }
}
