import { describe, expect, it, vi } from 'vitest'
import { createDatasetLoader } from './loader.ts'

describe('createDatasetLoader', () => {
  it('picks the loader by source type', async () => {
    const csv = vi.fn(async () => [{ from: 'csv' }])
    const file = vi.fn(async () => [{ from: 'file' }])
    const graphql = vi.fn(async () => [{ from: 'graphql' }])
    const load = createDatasetLoader({ csv, file, graphql })

    await expect(load({ type: 'csv', url: '/a.csv' })).resolves.toEqual([{ from: 'csv' }])
    await expect(load({ type: 'graphql', url: '/graphql', query: '{ a { b } }' })).resolves.toEqual(
      [{ from: 'graphql' }],
    )
    await expect(load({ type: 'file', fileId: 'f1', name: 'a.csv' })).resolves.toEqual([
      { from: 'file' },
    ])
    expect(csv).toHaveBeenCalledTimes(1)
    expect(file).toHaveBeenCalledTimes(1)
    expect(graphql).toHaveBeenCalledTimes(1)
  })
})
