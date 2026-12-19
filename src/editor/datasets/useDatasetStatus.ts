import { useEffect, useState } from 'react'
import { sourceKey } from '../../data/cache.ts'
import { MissingFileError } from '../../data/file.ts'
import type { DatasetSource, Row } from '../../schema/index.ts'
import { useEditorServices } from '../services.ts'

export type DatasetRows =
  | { state: 'loading' }
  | { state: 'loaded'; rows: readonly Row[] }
  | {
      state: 'failed'
      message: string
      /** The source is a file this browser does not have; uploading it again fixes it. */
      missingFile: boolean
    }

export type DatasetStatus =
  | { state: 'loading' }
  | { state: 'loaded'; rows: number; columns: number }
  | Extract<DatasetRows, { state: 'failed' }>

/**
 * Loads a dataset's rows with the editor's loader. `retry` loads again; the
 * shared cache forgets failed loads, so this really refetches.
 */
export function useDatasetRows(source: DatasetSource): {
  result: DatasetRows
  retry: () => void
} {
  const { loader } = useEditorServices()
  const [attempt, setAttempt] = useState(0)
  const key = `${sourceKey(source)}#${attempt}`
  const [loaded, setLoaded] = useState<{ key: string; result: DatasetRows } | null>(null)
  const sourceJson = JSON.stringify(source)

  useEffect(() => {
    let cancelled = false
    loader(JSON.parse(sourceJson) as DatasetSource).then(
      (rows) => {
        if (!cancelled) setLoaded({ key, result: { state: 'loaded', rows } })
      },
      (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        const missingFile = error instanceof MissingFileError
        if (!cancelled) setLoaded({ key, result: { state: 'failed', message, missingFile } })
      },
    )
    return () => {
      cancelled = true
    }
  }, [key, loader, sourceJson])

  return {
    result: loaded?.key === key ? loaded.result : { state: 'loading' },
    retry: () => setAttempt((count) => count + 1),
  }
}

/** Loads the dataset and says how it went, as a row and column count. */
export function useDatasetStatus(source: DatasetSource): {
  status: DatasetStatus
  retry: () => void
} {
  const { result, retry } = useDatasetRows(source)
  const status: DatasetStatus =
    result.state === 'loaded'
      ? {
          state: 'loaded',
          rows: result.rows.length,
          columns: Object.keys(result.rows[0] ?? {}).length,
        }
      : result
  return { status, retry }
}
