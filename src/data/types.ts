import type { DatasetSource, Row } from '../schema/index.ts'

/** Loads all rows of a dataset from its source, whatever kind of source it is. */
export type DatasetLoader = (source: DatasetSource) => Promise<Row[]>

/** Loads rows from one kind of source. */
export type SourceLoader<Type extends DatasetSource['type']> = (
  source: Extract<DatasetSource, { type: Type }>,
) => Promise<Row[]>
