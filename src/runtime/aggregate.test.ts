import { describe, expect, it } from 'vitest'
import type { Row } from '../schema/index.ts'
import {
  aggregate,
  aggregateMany,
  bucketKey,
  describeMeasure,
  measureRows,
  measureSchema,
} from './aggregate.ts'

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

  it('sums, and finds the minimum and maximum per group', () => {
    expect(aggregate(rows, { field: 'magType' }, { sum: 'mag' })).toEqual([
      { key: 'mb', value: 5 },
      { key: 'ml', value: 5 },
    ])
    expect(aggregate(rows, { field: 'magType' }, { min: 'mag' })).toEqual([
      { key: 'mb', value: 1 },
      { key: 'ml', value: 2 },
    ])
    expect(aggregate(rows, { field: 'magType' }, { max: 'mag' })).toEqual([
      { key: 'mb', value: 4 },
      { key: 'ml', value: 3 },
    ])
  })

  it('buckets by ISO week (keyed by its Monday) and by month', () => {
    expect(aggregate(rows, { field: 'time', bucket: 'week' }, 'count')).toEqual([
      { key: '2026-11-02', value: 1 },
      { key: '2026-11-16', value: 3 },
    ])
    expect(aggregate(rows, { field: 'time', bucket: 'month' }, 'count')).toEqual([
      { key: '2026-11', value: 4 },
    ])
  })

  it('returns an empty list for no rows', () => {
    expect(aggregate([], { field: 'magType' }, 'count')).toEqual([])
  })
})

describe('bucketKey', () => {
  it('uses UTC and starts weeks on Monday', () => {
    // 2026-11-22 is a Sunday; 2026-11-23 a Monday.
    expect(bucketKey(new Date('2026-11-22T23:30:00Z'), 'week')).toBe('2026-11-16')
    expect(bucketKey(new Date('2026-11-23T00:00:00Z'), 'week')).toBe('2026-11-23')
    expect(bucketKey(new Date('2027-01-01T12:00:00Z'), 'week')).toBe('2026-12-28')
    expect(bucketKey(new Date('2026-12-31T23:59:59Z'), 'month')).toBe('2026-12')
  })
})

describe('measureRows', () => {
  it('computes a measure over all rows', () => {
    expect(measureRows(rows, 'count')).toBe(6)
    expect(measureRows(rows, { sum: 'mag' })).toBe(15)
    expect(measureRows(rows, { avg: 'mag' })).toBe(3)
    expect(measureRows(rows, { min: 'mag' })).toBe(1)
    expect(measureRows(rows, { max: 'mag' })).toBe(5)
  })

  it('returns null for a column measure without numbers, and 0 for a count of nothing', () => {
    expect(measureRows([], { sum: 'mag' })).toBeNull()
    expect(measureRows([{ mag: 'x' }], { max: 'mag' })).toBeNull()
    expect(measureRows([], 'count')).toBe(0)
  })
})

describe('aggregateMany', () => {
  it('computes several measures per group in one pass', () => {
    expect(aggregateMany(rows, { field: 'magType' }, ['count', { sum: 'mag' }])).toEqual([
      { key: 'mb', values: [2, 5] },
      { key: 'ml', values: [3, 5] },
    ])
  })
})

describe('describeMeasure', () => {
  it('names the measure and its column', () => {
    expect(describeMeasure('count')).toBe('Count')
    expect(describeMeasure({ sum: 'amount' })).toBe('Sum of amount')
  })
})

describe('measureSchema', () => {
  it('accepts count and the column measures, and rejects anything else', () => {
    expect(measureSchema.safeParse('count').success).toBe(true)
    for (const kind of ['sum', 'avg', 'min', 'max']) {
      expect(measureSchema.safeParse({ [kind]: 'mag' }).success).toBe(true)
    }
    expect(measureSchema.safeParse({ median: 'mag' }).success).toBe(false)
    expect(measureSchema.safeParse('sum').success).toBe(false)
    expect(measureSchema.safeParse({ avg: 'mag', extra: 1 }).success).toBe(false)
  })
})
