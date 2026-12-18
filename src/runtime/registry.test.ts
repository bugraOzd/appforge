import { describe, expect, it } from 'vitest'
import { registry } from './registry.ts'

describe('registry', () => {
  it.each(Object.entries(registry))('%s default props match its props schema', (_type, widget) => {
    expect(widget.propsSchema.safeParse(widget.defaultProps()).success).toBe(true)
  })
})
