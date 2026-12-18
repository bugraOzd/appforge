import { describe, expect, it, vi } from 'vitest'
import type { Dataset } from '../schema/index.ts'
import { createRuntimeStore, initializeVariables, loadDataset, setVariable } from './store.ts'

const dataset: Dataset = { id: 'quakes', source: { type: 'csv', url: '/data/q.csv' } }

describe('runtime store', () => {
  it('initializes variables from defaults and updates them', () => {
    const store = createRuntimeStore(vi.fn())
    store.dispatch(
      initializeVariables([
        { id: 'magType', type: 'string', default: 'ml' },
        { id: 'selected', type: 'row', default: null },
      ]),
    )
    store.dispatch(setVariable({ id: 'selected', value: { mag: 3 } }))
    expect(store.getState().variables).toEqual({ magType: 'ml', selected: { mag: 3 } })
  })

  it('loads a dataset once with the injected loader', async () => {
    const loader = vi.fn(async () => [{ mag: 1 }])
    const store = createRuntimeStore(loader)
    await Promise.all([store.dispatch(loadDataset(dataset)), store.dispatch(loadDataset(dataset))])
    expect(loader).toHaveBeenCalledOnce()
    expect(loader).toHaveBeenCalledWith(dataset.source)
    expect(store.getState().datasets['quakes']).toEqual({ status: 'ready', rows: [{ mag: 1 }] })
  })

  it('stores the error message when loading fails', async () => {
    const store = createRuntimeStore(async () => {
      throw new Error('HTTP 404')
    })
    await store.dispatch(loadDataset(dataset))
    expect(store.getState().datasets['quakes']).toEqual({ status: 'error', error: 'HTTP 404' })
  })
})
