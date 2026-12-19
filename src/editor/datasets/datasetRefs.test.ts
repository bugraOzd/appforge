import { describe, expect, it } from 'vitest'
import { fixtureDocument } from '../../runtime/testFixtures.ts'
import { datasetIdFrom, datasetNameProblem, datasetUsers } from './datasetRefs.ts'

describe('datasetUsers', () => {
  it('lists the widgets that read a dataset', () => {
    const document = fixtureDocument()
    const readers = document.widgets
      .filter((widget) => widget.props['dataset'] === 'earthquakes')
      .map((widget) => widget.id)
    expect(readers.length).toBeGreaterThan(0)
    expect(datasetUsers(document, 'earthquakes')).toEqual(readers)
    expect(datasetUsers(document, 'other')).toEqual([])
  })
})

describe('datasetNameProblem', () => {
  it.each([
    ['', undefined, 'Enter a name.'],
    ['  ', undefined, 'Enter a name.'],
    ['earthquakes', undefined, 'A dataset called "earthquakes" already exists.'],
    ['earthquakes', 'earthquakes', null],
    ['bank', undefined, null],
  ])('checks %j (current %s)', (name, current, expected) => {
    expect(datasetNameProblem(fixtureDocument(), name, current)).toBe(expected)
  })
})

describe('datasetIdFrom', () => {
  it.each([
    ['Bank export 2026.csv', 'bank_export_2026'],
    ['https://api.example.com/v1/users?page=2', 'users'],
    ['https://example.com/data/items.json', 'items'],
    ['Pasted data', 'pasted_data'],
    ['...', 'data'],
    ['earthquakes.csv', 'earthquakes_2'],
  ])('makes an id from %j', (name, expected) => {
    expect(datasetIdFrom(name, fixtureDocument())).toBe(expected)
  })
})
