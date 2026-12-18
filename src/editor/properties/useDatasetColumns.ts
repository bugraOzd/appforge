import { useEffect, useState } from 'react'
import type { Dataset, DatasetSource } from '../../schema/index.ts'
import { useEditorServices } from '../services.ts'

/**
 * Column names of the given datasets, in file order, for the column pickers.
 * `null` while loading or if a dataset cannot be loaded; the panel then falls
 * back to free text.
 */
export function useDatasetColumns(datasets: readonly Dataset[]): string[] | null {
  const { loader } = useEditorServices()
  const sources = datasets.map((dataset) => dataset.source)
  const key = JSON.stringify(sources)
  const [result, setResult] = useState<{ key: string; columns: string[] | null } | null>(null)

  useEffect(() => {
    let cancelled = false
    const keySources = JSON.parse(key) as DatasetSource[]
    Promise.all(keySources.map((source) => loader(source))).then(
      (rowLists) => {
        const columns = new Set<string>()
        for (const rows of rowLists)
          for (const name of Object.keys(rows[0] ?? {})) columns.add(name)
        if (!cancelled) setResult({ key, columns: [...columns] })
      },
      () => {
        if (!cancelled) setResult({ key, columns: null })
      },
    )
    return () => {
      cancelled = true
    }
  }, [key, loader])

  return result?.key === key ? result.columns : null
}
