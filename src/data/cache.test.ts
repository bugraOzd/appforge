import { describe, expect, it, vi } from 'vitest'
import { withCache } from './cache.ts'

describe('withCache', () => {
  it('loads each source once', async () => {
    const loader = vi.fn((source: string) => Promise.resolve([{ source }]))
    const cached = withCache(loader)
    const [a, b] = await Promise.all([cached('/a.csv'), cached('/a.csv')])
    await cached('/b.csv')
    expect(a).toBe(b)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('retries a source after a failed load', async () => {
    const loader = vi
      .fn<(source: string) => Promise<{ ok: boolean }[]>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([{ ok: true }])
    const cached = withCache(loader)
    await expect(cached('/a.csv')).rejects.toThrow('offline')
    await expect(cached('/a.csv')).resolves.toEqual([{ ok: true }])
    expect(loader).toHaveBeenCalledTimes(2)
  })
})
