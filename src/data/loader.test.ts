import { describe, expect, it, vi } from 'vitest'
import { createDatasetLoader } from './loader.ts'

describe('createDatasetLoader', () => {
  it('picks the loader by source type', async () => {
    const csv = vi.fn(async () => [{ from: 'csv' }])
    const graphql = vi.fn(async () => [{ from: 'graphql' }])
    const load = createDatasetLoader({ csv, graphql })

    await expect(load({ type: 'csv', url: '/a.csv' })).resolves.toEqual([{ from: 'csv' }])
    await expect(load({ type: 'graphql', url: '/graphql', query: '{ a { b } }' })).resolves.toEqual(
      [{ from: 'graphql' }],
    )
    expect(csv).toHaveBeenCalledTimes(1)
    expect(graphql).toHaveBeenCalledTimes(1)
  })
})
