import type { DatasetSource } from '../schema/index.ts'
import type { FileStore } from './fileStore.ts'
import { parseCsv } from './parseCsv.ts'
import { decode } from './text.ts'
import type { SourceLoader } from './types.ts'

/** A `file` source whose file is not in this browser, e.g. a document exported from another one. */
export class MissingFileError extends Error {
  constructor(name: string) {
    super(`The file "${name}" is not in this browser. Upload it again.`)
    this.name = 'MissingFileError'
  }
}

/** Loads an uploaded or pasted CSV file from the browser's file store. */
export function createFileLoader(store: FileStore): SourceLoader<'file'> {
  return async (source) => {
    const file = await store.get(source.fileId)
    if (file === null) throw new MissingFileError(source.name)
    const options = source.options ?? {}
    return parseCsv(decode(file.bytes, options.encoding), options)
  }
}

/** The stored files a document's datasets refer to. */
export function referencedFileIds(datasets: readonly { source: DatasetSource }[]): Set<string> {
  return new Set(datasets.flatMap(({ source }) => (source.type === 'file' ? [source.fileId] : [])))
}
