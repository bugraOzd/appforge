import { withCache } from './cache.ts'
import { createCsvLoader } from './csv.ts'
import { createFileLoader } from './file.ts'
import { createBrowserFileStore, type FileStore } from './fileStore.ts'
import { createGraphqlLoader } from './graphql.ts'
import type { DatasetLoader, SourceLoader } from './types.ts'

export interface SourceLoaders {
  csv: SourceLoader<'csv'>
  file: SourceLoader<'file'>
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
      case 'graphql':
        return loaders.graphql(source)
    }
  }
}

/**
 * The app's loader: CSV and GraphQL over the network and files from the
 * browser's file store, each source loaded once.
 */
export function createDefaultLoader(
  fileStore: FileStore = createBrowserFileStore(),
): DatasetLoader {
  return withCache(
    createDatasetLoader({
      csv: createCsvLoader(),
      file: createFileLoader(fileStore),
      graphql: createGraphqlLoader(),
    }),
  )
}
