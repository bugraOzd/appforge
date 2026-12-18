import { describe, expect, it } from 'vitest'
import { GRID_COLUMNS } from './grid.ts'
import { registry } from './registry.ts'

describe('registry', () => {
  it.each(Object.entries(registry))('%s default props match its props schema', (_type, widget) => {
    expect(widget.propsSchema.safeParse(widget.defaultProps()).success).toBe(true)
  })

  it.each(Object.entries(registry))('%s default size fits the grid', (_type, widget) => {
    const { w, h } = widget.defaultSize
    expect(Number.isInteger(w) && w >= 1 && w <= GRID_COLUMNS).toBe(true)
    expect(Number.isInteger(h) && h >= 1).toBe(true)
  })
})
