import { z } from 'zod'
import { registry } from '../runtime/registry.ts'
import { validateDocument, type AppDocument, type ValidationError } from '../schema/index.ts'

/**
 * Autosave to the browser's localStorage. All storage access in the app goes
 * through this module: every read and write is in try/catch, because storage
 * can be switched off, blocked or full, and saved data is validated on load.
 */

export const AUTOSAVE_KEY = 'appforge:autosave'
/** Where saved data that cannot be read is copied, unchanged, before autosave reuses its key. */
export const UNREADABLE_BACKUP_KEY = 'appforge:autosave:unreadable'

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

/** The page's localStorage, or null if the browser refuses access to it. */
export function getStorage(): StorageLike | null {
  try {
    // Merely reading window.localStorage throws a SecurityError when storage is blocked.
    return window.localStorage ?? null
  } catch {
    return null
  }
}

/** What is stored: the document (which carries its own version) and when it was saved. */
const autosaveSchema = z.object({ savedAt: z.string(), document: z.unknown() })

export type StartupNotice =
  | { kind: 'unavailable' }
  | {
      kind: 'unreadable'
      problems: ValidationError[]
      /** Where the unreadable data was copied, or null if copying failed (autosave is then off). */
      backupKey: string | null
    }

export interface LoadResult {
  document: AppDocument
  autosave: 'on' | 'off'
  notice: StartupNotice | null
}

type ReadResult = { ok: true; document: AppDocument } | { ok: false; problems: ValidationError[] }

function readSaved(raw: string): ReadResult {
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return { ok: false, problems: [{ path: '', message: 'The saved data is not valid JSON.' }] }
  }
  const saved = autosaveSchema.safeParse(json)
  if (!saved.success) {
    return {
      ok: false,
      problems: [{ path: '', message: 'The saved data is not in the format this app writes.' }],
    }
  }
  const result = validateDocument(saved.data.document, registry)
  return result.ok
    ? { ok: true, document: result.document }
    : { ok: false, problems: result.errors }
}

/**
 * Loads the autosaved document. Never throws: if there is nothing usable,
 * it returns `fallback` (the sample app) and says why.
 */
export function loadSavedDocument(storage: StorageLike | null, fallback: AppDocument): LoadResult {
  if (storage === null)
    return { document: fallback, autosave: 'off', notice: { kind: 'unavailable' } }

  let raw: string | null
  try {
    raw = storage.getItem(AUTOSAVE_KEY)
  } catch {
    return { document: fallback, autosave: 'off', notice: { kind: 'unavailable' } }
  }
  if (raw === null) return { document: fallback, autosave: 'on', notice: null }

  const read = readSaved(raw)
  if (read.ok) return { document: read.document, autosave: 'on', notice: null }

  try {
    storage.setItem(UNREADABLE_BACKUP_KEY, raw)
  } catch {
    // The copy failed, so autosave must not overwrite the original either.
    return {
      document: fallback,
      autosave: 'off',
      notice: { kind: 'unreadable', problems: read.problems, backupKey: null },
    }
  }
  return {
    document: fallback,
    autosave: 'on',
    notice: { kind: 'unreadable', problems: read.problems, backupKey: UNREADABLE_BACKUP_KEY },
  }
}

export type SaveResult = { ok: true } | { ok: false; reason: string }

function isQuotaError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  )
}

/** Saves the document. Never throws; says why when it could not save. */
export function saveDocument(
  storage: StorageLike,
  document: AppDocument,
  now: Date = new Date(),
): SaveResult {
  try {
    storage.setItem(AUTOSAVE_KEY, JSON.stringify({ savedAt: now.toISOString(), document }))
    return { ok: true }
  } catch (error) {
    return { ok: false, reason: isQuotaError(error) ? 'storage is full' : 'storage is unavailable' }
  }
}
