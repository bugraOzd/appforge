import { describe, expect, it } from 'vitest'
import { createFileLoader, MissingFileError, referencedFileIds } from './file.ts'
import { createMemoryFileStore } from './fileStore.ts'

describe('createFileLoader', () => {
  it('parses a stored file with the source options', async () => {
    const store = createMemoryFileStore()
    // "Tarih;Tutar\n18.12.2026;-1.234,5\n" with a Windows-1254 "ı" in "Açıklama".
    const text = 'Title line\nTarih;A\xe7\xfdklama;Tutar\n18.12.2026;Market;-1.234,5\n'
    const fileId = await store.put(
      't.csv',
      Uint8Array.from(text, (c) => c.charCodeAt(0)),
    )
    const rows = await createFileLoader(store)({
      type: 'file',
      fileId,
      name: 't.csv',
      options: {
        delimiter: ';',
        skipLines: 1,
        decimal: ',',
        dateOrder: 'dmy',
        encoding: 'windows-1254',
      },
    })
    expect(rows).toEqual([{ Tarih: '2026-12-18', Açıklama: 'Market', Tutar: -1234.5 }])
  })

  it('says to upload the file again when this browser does not have it', async () => {
    const load = createFileLoader(createMemoryFileStore())
    const result = load({ type: 'file', fileId: 'gone', name: 'bank.csv' })
    await expect(result).rejects.toBeInstanceOf(MissingFileError)
    await expect(result).rejects.toThrow(
      'The file "bank.csv" is not in this browser. Upload it again.',
    )
  })
})

describe('referencedFileIds', () => {
  it('collects the ids of file sources only', () => {
    expect(
      referencedFileIds([
        { source: { type: 'csv', url: '/a.csv' } },
        { source: { type: 'file', fileId: 'f1', name: 'a.csv' } },
        { source: { type: 'file', fileId: 'f2', name: 'b.csv' } },
      ]),
    ).toEqual(new Set(['f1', 'f2']))
  })
})
