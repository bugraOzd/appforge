import type { DatasetSource } from '../schema/index.ts'
import type { DatasetLoader } from './types.ts'

/** Sorts object keys at every depth, so field order never changes a key. */
function sorted(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, field]) => field !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, field]) => [key, sorted(field)]),
  )
}

/**
 * Same source, same key, whatever order its fields were written in. Every
 * field counts (parse options included), so a new source type needs no
 * change here.
 */
export function sourceKey(source: DatasetSource): string {
  return JSON.stringify(sorted(source))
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
