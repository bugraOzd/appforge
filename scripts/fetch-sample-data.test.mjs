// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MIN_MAGNITUDE,
  buildQueryUrl,
  defaultWindow,
  toUsgsTime,
} from './fetch-sample-data.mjs'

describe('toUsgsTime', () => {
  it('formats a date as UTC ISO 8601 without milliseconds', () => {
    expect(toUsgsTime(new Date('2026-12-01T05:06:07.890Z'))).toBe('2026-12-01T05:06:07Z')
  })
})

describe('defaultWindow', () => {
  it('returns a 30-day window ending at the given time', () => {
    const now = new Date('2026-12-31T00:00:00Z')
    const { start, end } = defaultWindow(now)

    expect(end).toBe(now)
    expect(start.toISOString()).toBe('2026-12-01T00:00:00.000Z')
  })
})

describe('buildQueryUrl', () => {
  const start = new Date('2026-11-01T00:00:00Z')
  const end = new Date('2026-12-01T00:00:00Z')

  it('targets the USGS FDSN event query endpoint', () => {
    const url = buildQueryUrl({ start, end, minMagnitude: DEFAULT_MIN_MAGNITUDE })

    expect(url.origin + url.pathname).toBe('https://earthquake.usgs.gov/fdsnws/event/1/query')
  })

  it('requests earthquakes as CSV in the window, oldest first', () => {
    const params = buildQueryUrl({ start, end, minMagnitude: 2.5 }).searchParams

    expect(Object.fromEntries(params)).toEqual({
      format: 'csv',
      eventtype: 'earthquake',
      starttime: '2026-11-01T00:00:00Z',
      endtime: '2026-12-01T00:00:00Z',
      minmagnitude: '2.5',
      orderby: 'time-asc',
    })
  })

  it('rejects a window whose start is not before its end', () => {
    expect(() => buildQueryUrl({ start: end, end: start, minMagnitude: 2.5 })).toThrow(RangeError)
  })

  it('rejects values that are not dates', () => {
    expect(() => buildQueryUrl({ start: '2026-11-01', end, minMagnitude: 2.5 })).toThrow(TypeError)
  })
})
