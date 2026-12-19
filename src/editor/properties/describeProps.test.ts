import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { columnProp } from '../../runtime/propHints.ts'
import { registry } from '../../runtime/registry.ts'
import {
  defaultValueFor,
  describeProps,
  matchVariant,
  setKey,
  type PropField,
} from './describeProps.ts'

function field(fields: PropField[], key: string): PropField {
  const found = fields.find((candidate) => candidate.key === key)
  if (!found) throw new Error(`No field ${key}`)
  return found
}

describe('describeProps', () => {
  it.each(Object.entries(registry))('describes the %s widget', (_type, widget) => {
    const fields = describeProps(widget.propsSchema)
    expect(fields.length).toBeGreaterThan(0)
    // The default value of every field parses again with the widget schema.
    const defaults = Object.fromEntries(fields.map((f) => [f.key, defaultValueFor(f)]))
    expect(widget.propsSchema.safeParse(defaults).success).toBe(true)
  })

  it('describes the table fields from hints', () => {
    const fields = describeProps(registry.table!.propsSchema)
    expect(
      fields.map(({ key, kind, label, optional }) => ({ key, kind, label, optional })),
    ).toEqual([
      { key: 'dataset', kind: 'dataset', label: 'Dataset', optional: false },
      { key: 'columns', kind: 'columns', label: 'Columns', optional: false },
    ])
  })

  it('describes the chart group, optional choice and measure variants', () => {
    const fields = describeProps(registry.chart!.propsSchema)
    const groupBy = field(fields, 'groupBy')
    expect(groupBy).toMatchObject({ kind: 'group', label: 'Group by' })
    if (groupBy.kind !== 'group') throw new Error('expected a group')
    expect(field(groupBy.fields, 'field')).toMatchObject({ kind: 'column', label: 'Column' })
    expect(field(groupBy.fields, 'bucket')).toMatchObject({
      kind: 'choice',
      label: 'Bucket',
      optional: true,
      options: [
        { value: 'day', label: 'day' },
        { value: 'week', label: 'week' },
        { value: 'month', label: 'month' },
      ],
    })

    const measure = field(fields, 'measure')
    if (measure.kind !== 'variant') throw new Error('expected a variant')
    expect(measure.variants.map((variant) => variant.label)).toEqual([
      'Count',
      'Sum',
      'Average',
      'Minimum',
      'Maximum',
    ])
    expect(matchVariant(measure.variants, 'count')).toBe(0)
    expect(matchVariant(measure.variants, { sum: 'mag' })).toBe(1)
    expect(matchVariant(measure.variants, { avg: 'mag' })).toBe(2)
    expect(matchVariant(measure.variants, 42)).toBe(-1)
    expect(defaultValueFor(measure)).toBe('count')
  })

  it('throws on props it cannot edit', () => {
    expect(() => describeProps(z.object({ on: z.boolean() }))).toThrow(
      'Unsupported prop type "boolean" at "on"',
    )
    expect(() => describeProps(z.object({ tags: z.array(z.string()) }))).toThrow(
      'Unsupported list at "tags"',
    )
    expect(() => describeProps(z.string())).toThrow('must be an object')
  })

  it('describes numbers with their bounds', () => {
    const fields = describeProps(
      z.object({ decimals: z.number().int().min(0).max(6).optional(), size: z.number() }),
    )
    expect(fields).toEqual([
      { key: 'decimals', label: 'Decimals', optional: true, kind: 'number', min: 0, max: 6 },
      { key: 'size', label: 'Size', optional: false, kind: 'number', min: null, max: null },
    ])
    expect(fields.map(defaultValueFor)).toEqual([undefined, 0])
  })

  it('gives defaults per kind', () => {
    const fields = describeProps(
      z.object({ name: z.string(), cols: z.array(columnProp()), note: z.string().optional() }),
    )
    expect(fields.map(defaultValueFor)).toEqual(['', [], undefined])
  })
})

describe('helpers', () => {
  it('sets and removes keys without mutating', () => {
    const original = { a: 1, b: 2 }
    expect(setKey(original, 'c', 3)).toEqual({ a: 1, b: 2, c: 3 })
    expect(setKey(original, 'a', undefined)).toEqual({ b: 2 })
    expect(original).toEqual({ a: 1, b: 2 })
  })
})
