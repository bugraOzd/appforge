import { describe, expect, it } from 'vitest'
import { fixtureDocument } from '../runtime/testFixtures.ts'
import { emptyDocument } from './store.ts'
import {
  AUTOSAVE_KEY,
  loadSavedDocument,
  saveDocument,
  UNREADABLE_BACKUP_KEY,
  type StorageLike,
} from './persistence.ts'

const fallback = emptyDocument([{ id: 'sample', source: { type: 'csv', url: '/sample.csv' } }])

class MemoryStorage implements StorageLike {
  items = new Map<string, string>()
  failGet = false
  failSet: string | null = null

  getItem(key: string) {
    if (this.failGet) throw new DOMException('blocked', 'SecurityError')
    return this.items.get(key) ?? null
  }

  setItem(key: string, value: string) {
    if (this.failSet !== null) throw new DOMException('no', this.failSet)
    this.items.set(key, value)
  }
}

describe('autosave storage', () => {
  it('restores what it saved', () => {
    const storage = new MemoryStorage()
    const document = fixtureDocument()
    expect(saveDocument(storage, document, new Date('2026-12-19T10:00:00Z'))).toEqual({ ok: true })
    expect(JSON.parse(storage.items.get(AUTOSAVE_KEY)!).savedAt).toBe('2026-12-19T10:00:00.000Z')
    expect(loadSavedDocument(storage, fallback)).toEqual({ document, autosave: 'on', notice: null })
  })

  it('opens an autosave written by an earlier version of the app', () => {
    const storage = new MemoryStorage()
    const old = {
      ...fixtureDocument(),
      version: 1,
      datasets: [{ id: 'earthquakes', source: '/data/earthquakes.csv' }],
    }
    storage.items.set(AUTOSAVE_KEY, JSON.stringify({ savedAt: 'x', document: old }))
    expect(loadSavedDocument(storage, fallback)).toEqual({
      document: fixtureDocument(),
      autosave: 'on',
      notice: null,
    })
  })

  it('starts with the fallback on the first run', () => {
    expect(loadSavedDocument(new MemoryStorage(), fallback)).toEqual({
      document: fallback,
      autosave: 'on',
      notice: null,
    })
  })

  it('turns autosave off when storage is missing or blocked', () => {
    const blocked = new MemoryStorage()
    blocked.failGet = true
    for (const storage of [null, blocked]) {
      expect(loadSavedDocument(storage, fallback)).toEqual({
        document: fallback,
        autosave: 'off',
        notice: { kind: 'unavailable' },
      })
    }
  })

  it.each([
    ['not JSON', '{oops', 'The saved data is not valid JSON.'],
    [
      'the wrong shape',
      JSON.stringify({ hello: 'world' }),
      'The saved data is not in the format this app writes.',
    ],
    [
      'an invalid document',
      JSON.stringify({ savedAt: 'x', document: { ...fixtureDocument(), version: 99 } }),
      'Unsupported document version 99. This app supports versions 1 to 3.',
    ],
  ])('falls back and keeps a copy when the saved data is %s', (_case, raw, reason) => {
    const storage = new MemoryStorage()
    storage.items.set(AUTOSAVE_KEY, raw)
    const result = loadSavedDocument(storage, fallback)

    expect(result.document).toBe(fallback)
    expect(result.autosave).toBe('on')
    expect(result.notice).toEqual({
      kind: 'unreadable',
      problems: [expect.objectContaining({ message: reason })],
      backupKey: UNREADABLE_BACKUP_KEY,
    })
    expect(storage.items.get(UNREADABLE_BACKUP_KEY)).toBe(raw)
    expect(storage.items.get(AUTOSAVE_KEY)).toBe(raw)
  })

  it('turns autosave off when the unreadable data cannot be copied', () => {
    const storage = new MemoryStorage()
    storage.items.set(AUTOSAVE_KEY, '{oops')
    storage.failSet = 'QuotaExceededError'
    const result = loadSavedDocument(storage, fallback)
    expect(result.autosave).toBe('off')
    expect(result.notice).toMatchObject({ kind: 'unreadable', backupKey: null })
    expect(storage.items.get(AUTOSAVE_KEY)).toBe('{oops')
  })

  it('says why a save failed', () => {
    const storage = new MemoryStorage()
    storage.failSet = 'QuotaExceededError'
    expect(saveDocument(storage, fallback)).toEqual({ ok: false, reason: 'storage is full' })
    storage.failSet = 'SecurityError'
    expect(saveDocument(storage, fallback)).toEqual({ ok: false, reason: 'storage is unavailable' })
  })
})
