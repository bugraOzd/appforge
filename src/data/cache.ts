import type { DatasetSource } from '../schema/index.ts'
import type { DatasetLoader } from './types.ts'

/** Same source, same key, whatever order its fields were written in. */
export function sourceKey(source: DatasetSource): string {
  return JSON.stringify(
    source.type === 'csv' ? [source.type, source.url] : [source.type, source.url, source.query],
  )
}

/**
 * Wraps a loader so each source is fetched once and shared by every caller
 * (the editor's column pickers and each preview mount). A failed load is
 * forgotten, so the next call tries again.
 */
export function withCache(loader: DatasetLoader): DatasetLoader {
  const pending = new Map<string, ReturnType<DatasetLoader>>()
  return (source) => {
    const key = sourceKey(source)
    const cached = pending.get(key)
    if (cached) return cached
    const promise = loader(source)
    pending.set(key, promise)
    promise.catch(() => pending.delete(key))
    return promise
  }
}
