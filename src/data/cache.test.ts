import { describe, expect, it, vi } from 'vitest'
import type { DatasetSource } from '../schema/index.ts'
import { withCache } from './cache.ts'

const csv = (url: string): DatasetSource => ({ type: 'csv', url })

describe('withCache', () => {
  it('loads each source once', async () => {
    const loader = vi.fn(async () => [{ ok: true }])
    const cached = withCache(loader)
    const [a, b] = await Promise.all([cached(csv('/a.csv')), cached(csv('/a.csv'))])
    await cached(csv('/b.csv'))
    expect(a).toBe(b)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('tells sources of different types or queries apart', async () => {
    const loader = vi.fn(async () => [])
    const cached = withCache(loader)
    await cached(csv('/graphql'))
    await cached({ type: 'graphql', url: '/graphql', query: '{ a { b } }' })
    await cached({ type: 'graphql', url: '/graphql', query: '{ a { c } }' })
    await cached({ query: '{ a { c } }', url: '/graphql', type: 'graphql' })
    expect(loader).toHaveBeenCalledTimes(3)
  })

  it('tells sources with different parse options apart, in any field order', async () => {
    const loader = vi.fn(async () => [])
    const cached = withCache(loader)
    await cached({ type: 'csv', url: '/a.csv' })
    await cached({ type: 'csv', url: '/a.csv', options: { delimiter: ';', decimal: ',' } })
    await cached({ options: { decimal: ',', delimiter: ';' }, url: '/a.csv', type: 'csv' })
    await cached({ type: 'csv', url: '/a.csv', options: { delimiter: ';' } })
    expect(loader).toHaveBeenCalledTimes(3)
  })

  it('retries a source after a failed load', async () => {
    const loader = vi
      .fn<(source: DatasetSource) => Promise<{ ok: boolean }[]>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([{ ok: true }])
    const cached = withCache(loader)
    await expect(cached(csv('/a.csv'))).rejects.toThrow('offline')
    await expect(cached(csv('/a.csv'))).resolves.toEqual([{ ok: true }])
    expect(loader).toHaveBeenCalledTimes(2)
  })
})
