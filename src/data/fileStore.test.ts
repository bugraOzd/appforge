import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import {
  createBrowserFileStore,
  createIndexedDbFileStore,
  createMemoryFileStore,
  pruneFiles,
  type FileStore,
} from './fileStore.ts'

const bytes = (text: string) => new TextEncoder().encode(text)

describe.each([
  ['memory', () => createMemoryFileStore()],
  ['IndexedDB', () => createIndexedDbFileStore(new IDBFactory())],
] as const)('%s file store', (_, create: () => FileStore) => {
  it('keeps a file and gives it back by id', async () => {
    const store = create()
    const id = await store.put('a.csv', bytes('x,y\n1,2\n'))
    const file = await store.get(id)
    expect(file?.name).toBe('a.csv')
    expect(new TextDecoder().decode(file?.bytes)).toBe('x,y\n1,2\n')
    expect(file?.addedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('stores only the bytes of a view, not its whole buffer', async () => {
    const store = create()
    const view = bytes('skip-keep').subarray(5)
    const file = await store.get(await store.put('a.csv', view))
    expect(new TextDecoder().decode(file?.bytes)).toBe('keep')
  })

  it('returns null for an unknown id', async () => {
    expect(await create().get('nope')).toBeNull()
  })

  it('lists and deletes files', async () => {
    const store = create()
    const a = await store.put('a.csv', bytes('a'))
    const b = await store.put('b.csv', bytes('b'))
    expect((await store.list()).sort()).toEqual([a, b].sort())
    await store.delete(a)
    expect(await store.list()).toEqual([b])
    expect(await store.get(a)).toBeNull()
  })
})

describe('createIndexedDbFileStore', () => {
  it('keeps files across store instances on the same database', async () => {
    const factory = new IDBFactory()
    const id = await createIndexedDbFileStore(factory).put('a.csv', bytes('a'))
    expect((await createIndexedDbFileStore(factory).get(id))?.name).toBe('a.csv')
  })

  it('treats a damaged record as missing', async () => {
    const factory = new IDBFactory()
    const store = createIndexedDbFileStore(factory)
    await store.ready()
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = factory.open('appforge', 1)
      request.onsuccess = () => resolve(request.result)
    })
    await new Promise((resolve) => {
      const request = db
        .transaction('files', 'readwrite')
        .objectStore('files')
        .put({ id: 'bad', name: 7 })
      request.onsuccess = resolve
    })
    expect(await store.get('bad')).toBeNull()
  })
})

describe('createBrowserFileStore', () => {
  it('uses IndexedDB when it can be opened', async () => {
    const store = createBrowserFileStore(new IDBFactory())
    expect(await store.isPersistent()).toBe(true)
  })

  it('keeps files in memory when IndexedDB cannot be opened', async () => {
    const broken = {
      open: () => {
        throw new Error('blocked')
      },
    } as unknown as IDBFactory
    const store = createBrowserFileStore(broken)
    expect(await store.isPersistent()).toBe(false)
    const id = await store.put('a.csv', bytes('a'))
    expect((await store.get(id))?.name).toBe('a.csv')
  })

  it('keeps files in memory without IndexedDB', async () => {
    expect(await createBrowserFileStore(undefined).isPersistent()).toBe(false)
  })
})

describe('pruneFiles', () => {
  it('deletes the files that are not kept', async () => {
    const store = createMemoryFileStore()
    const keep = await store.put('keep.csv', bytes('a'))
    await store.put('old.csv', bytes('b'))
    await pruneFiles(store, new Set([keep]))
    expect(await store.list()).toEqual([keep])
  })
})
