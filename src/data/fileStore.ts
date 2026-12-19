import { z } from 'zod'

/**
 * Files the user uploads or pastes in the editor. They stay in this browser:
 * the document only holds a file's id and name, so exports and autosave
 * never contain the file's rows.
 */
export interface StoredFile {
  name: string
  bytes: Uint8Array
  /** ISO time the file was stored. */
  addedAt: string
}

export interface FileStore {
  /** False when files last only until the page is closed (IndexedDB is unavailable). */
  isPersistent(): Promise<boolean>
  /** Stores a file and returns its new id. Rejects with a readable error when storage fails. */
  put(name: string, bytes: Uint8Array): Promise<string>
  /** The file, or null when this browser does not have it. */
  get(id: string): Promise<StoredFile | null>
  delete(id: string): Promise<void>
  /** The ids of every stored file. */
  list(): Promise<string[]>
}

const DB_NAME = 'appforge'
const STORE = 'files'

/**
 * Checks the type tag, not `instanceof`: an ArrayBuffer read back from
 * IndexedDB may come from another realm (another global object), where
 * `instanceof ArrayBuffer` is false.
 */
const arrayBufferSchema = z.custom<ArrayBuffer>(
  (value) => Object.prototype.toString.call(value) === '[object ArrayBuffer]',
)

/** What one IndexedDB record holds. Checked on every read: stored data may be old or damaged. */
const recordSchema = z.object({
  id: z.string(),
  name: z.string(),
  bytes: arrayBufferSchema,
  addedAt: z.string(),
})

const newId = () => globalThis.crypto.randomUUID()
const now = () => new Date().toISOString()

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** A store that forgets everything when the page closes. For tests, and when IndexedDB is unavailable. */
export function createMemoryFileStore(): FileStore {
  const files = new Map<string, StoredFile>()
  return {
    isPersistent: async () => false,
    put: async (name, bytes) => {
      const id = newId()
      files.set(id, { name, bytes: bytes.slice(), addedAt: now() })
      return id
    },
    get: async (id) => files.get(id) ?? null,
    delete: async (id) => {
      files.delete(id)
    },
    list: async () => [...files.keys()],
  }
}

/** Wraps one IndexedDB request in a promise. */
function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not be opened'))
    request.onblocked = () => reject(new Error('IndexedDB is blocked by another tab'))
  })
}

/**
 * Files in IndexedDB, which (unlike localStorage) holds binary data and
 * many megabytes. `put` rejects with a readable error; reads treat records
 * that do not match `recordSchema` as missing; `list` and `delete` never
 * throw, because they only tidy up.
 */
export function createIndexedDbFileStore(factory: IDBFactory): FileStore & {
  /** Resolves when the database is open; rejects when it cannot be used. */
  ready: () => Promise<unknown>
} {
  let opening: Promise<IDBDatabase> | null = null
  const database = () => {
    opening ??= openDatabase(factory).catch((error: unknown) => {
      opening = null
      throw error
    })
    return opening
  }
  const objectStore = async (mode: IDBTransactionMode) =>
    (await database()).transaction(STORE, mode).objectStore(STORE)

  return {
    ready: database,
    isPersistent: async () => true,
    put: async (name, bytes) => {
      const id = newId()
      try {
        // Store a copy of exactly these bytes, not the whole buffer a view may sit in.
        const record = { id, name, bytes: bytes.slice().buffer, addedAt: now() }
        await done((await objectStore('readwrite')).put(record))
        return id
      } catch (error) {
        throw new Error(
          `Could not keep the file in this browser (${reason(error)}). Its storage may be full.`,
          { cause: error },
        )
      }
    },
    get: async (id) => {
      let raw: unknown
      try {
        raw = await done((await objectStore('readonly')).get(id))
      } catch (error) {
        throw new Error(`Could not read the stored file (${reason(error)}).`, { cause: error })
      }
      const record = recordSchema.safeParse(raw)
      if (!record.success) return null
      const { name, bytes, addedAt } = record.data
      return { name, bytes: new Uint8Array(bytes), addedAt }
    },
    delete: async (id) => {
      try {
        await done((await objectStore('readwrite')).delete(id))
      } catch {
        // Tidying up only: a file that cannot be deleted now is tried again next start.
      }
    },
    list: async () => {
      try {
        const keys = await done((await objectStore('readonly')).getAllKeys())
        return keys.filter((key): key is string => typeof key === 'string')
      } catch {
        return []
      }
    },
  }
}

/**
 * The app's file store: IndexedDB when the browser allows it, otherwise
 * (private windows of some browsers, blocked storage) files kept in memory
 * for this session, which `isPersistent` reports so the editor can say so.
 */
export function createBrowserFileStore(
  factory: IDBFactory | undefined = globalThis.indexedDB,
): FileStore {
  const memory = createMemoryFileStore()
  if (factory === undefined) return memory
  const indexedDb = createIndexedDbFileStore(factory)
  const active: Promise<FileStore> = indexedDb.ready().then(
    () => indexedDb,
    () => memory,
  )
  return {
    isPersistent: async () => (await active).isPersistent(),
    put: async (name, bytes) => (await active).put(name, bytes),
    get: async (id) => (await active).get(id),
    delete: async (id) => (await active).delete(id),
    list: async () => (await active).list(),
  }
}

/**
 * Deletes stored files whose ids are not in `keep`, so data the user no
 * longer uses does not linger in the browser. Call it only with the ids of a
 * document that was actually opened: undo history does not survive a
 * reload, so nothing else can refer to the other files.
 */
export async function pruneFiles(store: FileStore, keep: ReadonlySet<string>): Promise<void> {
  const ids = await store.list()
  await Promise.all(ids.filter((id) => !keep.has(id)).map((id) => store.delete(id)))
}
