import { withCache } from './cache.ts'
import { createCsvLoader } from './csv.ts'
import { createGraphqlLoader } from './graphql.ts'
import type { DatasetLoader, SourceLoader } from './types.ts'

export interface SourceLoaders {
  csv: SourceLoader<'csv'>
  graphql: SourceLoader<'graphql'>
}

/** One loader for every source type: picks the right one by `source.type`. */
export function createDatasetLoader(loaders: SourceLoaders): DatasetLoader {
  return (source) => {
    switch (source.type) {
      case 'csv':
        return loaders.csv(source)
      case 'graphql':
        return loaders.graphql(source)
    }
  }
}

/** The app's loader: CSV and GraphQL over the network, each source fetched once. */
export function createDefaultLoader(): DatasetLoader {
  return withCache(createDatasetLoader({ csv: createCsvLoader(), graphql: createGraphqlLoader() }))
}
