import { describe, expect, it } from 'vitest'
import { TABLE_ROW_HEIGHT, nextRowIndex, scrollTopToShow, visibleRange } from './virtualRows.ts'

describe('visibleRange', () => {
  it('renders the rows in view plus the overscan on each side', () => {
    // 600 px shows 20 rows of 30 px.
    expect(visibleRange(10_000, 0, 600, 10)).toEqual({ start: 0, end: 30 })
    expect(visibleRange(10_000, 100, 600, 10)).toEqual({ start: 90, end: 130 })
  })

  it('stays inside the rows', () => {
    expect(visibleRange(25, 0, 600, 10)).toEqual({ start: 0, end: 25 })
    expect(visibleRange(50, 45, 600, 10)).toEqual({ start: 35, end: 50 })
    expect(visibleRange(0, 0, 600, 10)).toEqual({ start: 0, end: 0 })
    // A scroll position left over from a longer, unfiltered list.
    expect(visibleRange(5, 400, 600, 10)).toEqual({ start: 0, end: 5 })
  })
})

describe('nextRowIndex', () => {
  it.each([
    ['ArrowDown', 5, 6],
    ['ArrowUp', 5, 4],
    ['PageDown', 5, 25],
    ['PageUp', 25, 5],
    ['Home', 50, 0],
    ['End', 0, 99],
    ['ArrowUp', 0, 0],
    ['PageDown', 90, 99],
  ])('%s from row %i goes to row %i', (key, from, to) => {
    expect(nextRowIndex(key, from, 100, 20)).toBe(to)
  })

  it('ignores other keys', () => {
    expect(nextRowIndex('a', 5, 100, 20)).toBeNull()
  })
})

describe('scrollTopToShow', () => {
  const row = TABLE_ROW_HEIGHT
  it('keeps the position when the row is in view', () => {
    expect(scrollTopToShow(5, 0, 600, 30)).toBe(0)
  })

  it('scrolls up to a row above the view', () => {
    expect(scrollTopToShow(2, 300, 600, 30)).toBe(2 * row)
  })

  it('scrolls down just enough, below the sticky header', () => {
    // Row 30 ends at 930 px; 600 px of view minus a 30 px header shows up to 570 px.
    expect(scrollTopToShow(30, 0, 600, 30)).toBe(31 * row - 600 + 30)
  })
})
