import { describe, expect, it } from 'vitest'
import type { LayoutItem } from '../schema/index.ts'
import { inReadingOrder } from './grid.ts'

describe('inReadingOrder', () => {
  it('sorts top to bottom, then left to right, and puts items without a layout last', () => {
    const layout = new Map<string, LayoutItem>([
      ['table', { i: 'table', x: 0, y: 2, w: 9, h: 8 }],
      ['detail', { i: 'detail', x: 9, y: 0, w: 3, h: 10 }],
      ['filter', { i: 'filter', x: 0, y: 0, w: 3, h: 2 }],
      ['chart', { i: 'chart', x: 3, y: 0, w: 6, h: 2 }],
    ])
    const ids = ['orphan', 'table', 'detail', 'filter', 'chart']
    expect(inReadingOrder(ids, (id) => layout.get(id))).toEqual([
      'filter',
      'chart',
      'detail',
      'table',
      'orphan',
    ])
    expect(ids[0]).toBe('orphan')
  })
})
