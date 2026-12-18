import { describe, expect, it } from 'vitest'
import type { Row } from '../schema/index.ts'
import { aggregate, measureSchema } from './aggregate.ts'

const rows: Row[] = [
  { time: '2026-11-18T22:15:24.904Z', magType: 'mb', mag: 4 },
  { time: '2026-11-18T23:39:21.280Z', magType: 'ml', mag: 3 },
  { time: '2026-11-19T00:10:00.000Z', magType: 'ml', mag: 2 },
  { time: '2026-11-02T05:00:00.000Z', magType: 'ml', mag: null },
  { time: null, magType: null, mag: 5 },
  { time: 'not a date', magType: 'mb', mag: 1 },
]

describe('aggregate', () => {
  it('counts rows per value', () => {
    expect(aggregate(rows, { field: 'magType' }, 'count')).toEqual([
      { key: 'mb', value: 2 },
      { key: 'ml', value: 3 },
    ])
  })

  it('buckets ISO timestamps by UTC day, sorted, skipping invalid dates', () => {
    expect(aggregate(rows, { field: 'time', bucket: 'day' }, 'count')).toEqual([
      { key: '2026-11-02', value: 1 },
      { key: '2026-11-18', value: 2 },
      { key: '2026-11-19', value: 1 },
    ])
  })

  it('averages numeric values and ignores empty cells', () => {
    expect(aggregate(rows, { field: 'magType' }, { avg: 'mag' })).toEqual([
      { key: 'mb', value: 2.5 },
      { key: 'ml', value: 2.5 },
    ])
  })

  it('returns null for a group without numeric values', () => {
    expect(aggregate(rows, { field: 'time', bucket: 'day' }, { avg: 'mag' })[0]).toEqual({
      key: '2026-11-02',
      value: null,
    })
  })

  it('returns an empty list for no rows', () => {
    expect(aggregate([], { field: 'magType' }, 'count')).toEqual([])
  })
})

describe('measureSchema', () => {
  it('accepts count and avg, and rejects anything else', () => {
    expect(measureSchema.safeParse('count').success).toBe(true)
    expect(measureSchema.safeParse({ avg: 'mag' }).success).toBe(true)
    expect(measureSchema.safeParse('sum').success).toBe(false)
    expect(measureSchema.safeParse({ avg: 'mag', extra: 1 }).success).toBe(false)
  })
})
