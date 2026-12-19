import { withCache } from './cache.ts'
import { createCsvLoader } from './csv.ts'
import { createFileLoader } from './file.ts'
import { createBrowserFileStore, type FileStore } from './fileStore.ts'
import { createGraphqlLoader } from './graphql.ts'
import { createJsonLoader } from './json.ts'
import type { DatasetLoader, SourceLoader } from './types.ts'

export interface SourceLoaders {
  csv: SourceLoader<'csv'>
  file: SourceLoader<'file'>
  json: SourceLoader<'json'>
  graphql: SourceLoader<'graphql'>
}

/** One loader for every source type: picks the right one by `source.type`. */
export function createDatasetLoader(loaders: SourceLoaders): DatasetLoader {
  return (source) => {
    switch (source.type) {
      case 'csv':
        return loaders.csv(source)
      case 'file':
        return loaders.file(source)
      case 'json':
        return loaders.json(source)
      case 'graphql':
        return loaders.graphql(source)
    }
  }
}

/**
 * The app's loader: CSV, JSON and GraphQL over the network and files from the
 * browser's file store, each source loaded once.
 */
export function createDefaultLoader(
  fileStore: FileStore = createBrowserFileStore(),
): DatasetLoader {
  return withCache(
    createDatasetLoader({
      csv: createCsvLoader(),
      file: createFileLoader(fileStore),
      json: createJsonLoader(),
      graphql: createGraphqlLoader(),
    }),
  )
}
