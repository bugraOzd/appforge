import { describe, expect, it } from 'vitest'
import { OTHER_COLOR, pieSlices, SLICE_COLORS } from './pieSlices.ts'

describe('pieSlices', () => {
  it('keeps every positive group in group order, with colours in palette order', () => {
    expect(
      pieSlices([
        { key: 'a', value: 1 },
        { key: 'b', value: null },
        { key: 'c', value: 0 },
        { key: 'd', value: 5 },
      ]),
    ).toEqual([
      { key: 'a', value: 1, color: SLICE_COLORS[0], other: false },
      { key: 'd', value: 5, color: SLICE_COLORS[1], other: false },
    ])
  })

  it('folds the smallest groups into "Other" when they do not all fit', () => {
    const groups = Array.from({ length: 10 }, (_, index) => ({
      key: `g${index}`,
      value: index + 1,
    }))
    const slices = pieSlices(groups)
    expect(slices).toHaveLength(SLICE_COLORS.length)
    // The six largest (g4..g9) keep group order; g0..g3 fold into Other: 1+2+3+4.
    expect(slices.map((slice) => slice.key)).toEqual(['g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'Other'])
    expect(slices.at(-1)).toEqual({ key: 'Other', value: 10, color: OTHER_COLOR, other: true })
  })
})
