import type { Row } from '../schema/index.ts'

/** Loads all rows of a dataset from its `source`. */
export type DatasetLoader = (source: string) => Promise<Row[]>
