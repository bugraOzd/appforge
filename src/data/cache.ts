import type { DatasetLoader } from './types.ts'

/**
 * Wraps a loader so each source is fetched once and shared by every caller
 * (the editor's column pickers and each preview mount). A failed load is
 * forgotten, so the next call tries again.
 */
export function withCache(loader: DatasetLoader): DatasetLoader {
  const pending = new Map<string, ReturnType<DatasetLoader>>()
  return (source) => {
    const cached = pending.get(source)
    if (cached) return cached
    const promise = loader(source)
    pending.set(source, promise)
    promise.catch(() => pending.delete(source))
    return promise
  }
}
