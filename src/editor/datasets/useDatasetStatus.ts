import { useEffect, useState } from 'react'
import { sourceKey } from '../../data/cache.ts'
import { MissingFileError } from '../../data/file.ts'
import type { DatasetSource } from '../../schema/index.ts'
import { useEditorServices } from '../services.ts'

export type DatasetStatus =
  | { state: 'loading' }
  | { state: 'loaded'; rows: number; columns: number }
  | {
      state: 'failed'
      message: string
      /** The source is a file this browser does not have; uploading it again fixes it. */
      missingFile: boolean
    }

/**
 * Loads the dataset with the editor's loader and says how it went. `retry`
 * loads again; the shared cache forgets failed loads, so this really refetches.
 */
export function useDatasetStatus(source: DatasetSource): {
  status: DatasetStatus
  retry: () => void
} {
  const { loader } = useEditorServices()
  const [attempt, setAttempt] = useState(0)
  const key = `${sourceKey(source)}#${attempt}`
  const [result, setResult] = useState<{ key: string; status: DatasetStatus } | null>(null)
  const sourceJson = JSON.stringify(source)

  useEffect(() => {
    let cancelled = false
    loader(JSON.parse(sourceJson) as DatasetSource).then(
      (rows) => {
        const columns = Object.keys(rows[0] ?? {}).length
        if (!cancelled) setResult({ key, status: { state: 'loaded', rows: rows.length, columns } })
      },
      (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        const missingFile = error instanceof MissingFileError
        if (!cancelled) setResult({ key, status: { state: 'failed', message, missingFile } })
      },
    )
    return () => {
      cancelled = true
    }
  }, [key, loader, sourceJson])

  return {
    status: result?.key === key ? result.status : { state: 'loading' },
    retry: () => setAttempt((count) => count + 1),
  }
}
