import { describe, expect, it, vi } from 'vitest'
import { createCsvLoader, resolveUrl } from './csv.ts'

const sample = 'time,mag\n2026-11-18T22:15:24.904Z,4.2\n2026-11-18T23:39:21.280Z,3.36\n'
const csv = (url: string) => ({ type: 'csv' as const, url })

describe('resolveUrl', () => {
  it.each([
    ['/data/q.csv', '/', '/data/q.csv'],
    ['/data/q.csv', '/appforge/', '/appforge/data/q.csv'],
    ['data/q.csv', '/appforge', '/appforge/data/q.csv'],
    ['https://example.com/q.csv', '/appforge/', 'https://example.com/q.csv'],
  ])('resolves %s against %s', (source, base, expected) => {
    expect(resolveUrl(source, base)).toBe(expected)
  })
})

describe('createCsvLoader', () => {
  it('fetches the resolved URL and parses it', async () => {
    const fetchFn = vi.fn(async () => new Response(sample))
    const rows = await createCsvLoader(fetchFn, '/base/')(csv('/data/q.csv'))
    expect(fetchFn).toHaveBeenCalledWith('/base/data/q.csv')
    expect(rows).toHaveLength(2)
  })

  it('decodes and parses with the source options', async () => {
    const bytes = Uint8Array.from([0x61, 0x3b, 0x62, 0x0a, 0xde, 0x3b, 0x31, 0x2c, 0x35, 0x0a])
    const fetchFn = vi.fn(async () => new Response(bytes))
    const rows = await createCsvLoader(
      fetchFn,
      '/',
    )({
      type: 'csv',
      url: '/data/q.csv',
      options: { delimiter: ';', decimal: ',', encoding: 'windows-1254' },
    })
    expect(rows).toEqual([{ a: 'Ş', b: 1.5 }])
  })

  it('throws on an HTTP error', async () => {
    const fetchFn = vi.fn(async () => new Response('missing', { status: 404 }))
    await expect(createCsvLoader(fetchFn, '/')(csv('/data/q.csv'))).rejects.toThrow(
      'Could not load /data/q.csv: HTTP 404',
    )
  })

  it('says which URL could not be reached', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(createCsvLoader(fetchFn, '/')(csv('/data/q.csv'))).rejects.toThrow(
      'Could not reach /data/q.csv (Failed to fetch).',
    )
  })
})
