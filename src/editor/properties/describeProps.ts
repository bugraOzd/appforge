import { z } from 'zod'
import { propHints } from '../../runtime/propHints.ts'
import { humanize } from '../../schema/index.ts'

interface FieldBase {
  key: string
  label: string
  optional: boolean
}

export interface ChoiceOption {
  value: string
  label: string
}

export interface Variant {
  label: string
  /** Used to tell which variant a value belongs to. */
  schema: z.ZodType
  /** Fields of an object variant; empty for a literal variant. */
  fields: PropField[]
  /** The value of a literal variant. */
  literal?: string
}

/** One editable field of a widget's props, derived from its zod schema. */
export type PropField =
  | (FieldBase & { kind: 'text' | 'dataset' | 'column' | 'columns' })
  | (FieldBase & { kind: 'choice'; options: ChoiceOption[] })
  | (FieldBase & { kind: 'number'; min: number | null; max: number | null })
  | (FieldBase & { kind: 'group'; fields: PropField[] })
  | (FieldBase & { kind: 'variant'; variants: Variant[] })

function literalValues(schema: z.ZodType): string[] | null {
  if (schema instanceof z.ZodLiteral) {
    const values = [...schema.values]
    return values.every((value) => typeof value === 'string') ? (values as string[]) : null
  }
  if (schema instanceof z.ZodEnum) return schema.options.map(String)
  return null
}

/**
 * A number schema's bound, or `null` when there is none: zod reports an
 * unbounded number as ±Infinity and a bare `.int()` as the safe-integer limits.
 */
function bound(value: number | null): number | null {
  return value !== null && Math.abs(value) < Number.MAX_SAFE_INTEGER ? value : null
}

function describeObject(schema: z.ZodObject, path: string): PropField[] {
  return Object.entries(schema.shape as Record<string, z.ZodType>).map(([key, field]) =>
    describeField(key, field, path ? `${path}.${key}` : key),
  )
}

function describeVariant(option: z.ZodType, path: string): Variant {
  const hint = propHints.get(option)
  const literal = literalValues(option)
  if (literal?.length === 1 && literal[0] !== undefined) {
    return { label: hint?.label ?? literal[0], schema: option, fields: [], literal: literal[0] }
  }
  if (option instanceof z.ZodObject) {
    return {
      label: hint?.label ?? Object.keys(option.shape).map(humanize).join(', '),
      schema: option,
      fields: describeObject(option, path),
    }
  }
  throw new Error(`Unsupported union member at "${path}"`)
}

/**
 * Describes one field. Throws on schema kinds the property panel cannot edit,
 * so a widget with an unsupported prop fails its test instead of silently
 * showing no control.
 */
function describeField(key: string, schema: z.ZodType, path: string): PropField {
  const optional = schema instanceof z.ZodOptional
  // A field with a default is never empty: a missing value reads as the default.
  const inner: z.ZodType =
    schema instanceof z.ZodOptional || schema instanceof z.ZodDefault
      ? (schema.unwrap() as z.ZodType)
      : schema
  const hint = propHints.get(schema) ?? propHints.get(inner)
  const base = { key, label: hint?.label ?? humanize(key), optional }

  if (inner instanceof z.ZodString) {
    const kind = hint?.control ?? 'text'
    return { ...base, kind }
  }
  if (inner instanceof z.ZodNumber) {
    return { ...base, kind: 'number', min: bound(inner.minValue), max: bound(inner.maxValue) }
  }
  if (inner instanceof z.ZodArray) {
    const element = inner.element as z.ZodType
    if (element instanceof z.ZodString && propHints.get(element)?.control === 'column') {
      return { ...base, kind: 'columns' }
    }
    throw new Error(`Unsupported list at "${path}": only lists of columns can be edited`)
  }
  const literal = literalValues(inner)
  if (literal) {
    return { ...base, kind: 'choice', options: literal.map((value) => ({ value, label: value })) }
  }
  if (inner instanceof z.ZodObject)
    return { ...base, kind: 'group', fields: describeObject(inner, path) }
  if (inner instanceof z.ZodUnion) {
    const options = inner.options as readonly z.ZodType[]
    return {
      ...base,
      kind: 'variant',
      variants: options.map((option) => describeVariant(option, path)),
    }
  }
  throw new Error(`Unsupported prop type "${inner.def.type}" at "${path}"`)
}

/** Describes the editable fields of a widget props schema (a zod object). */
export function describeProps(schema: z.ZodType): PropField[] {
  if (!(schema instanceof z.ZodObject)) throw new Error('Widget props schema must be an object')
  return describeObject(schema, '')
}

/** The value a field starts with when it is first shown, e.g. after switching a variant. */
export function defaultValueFor(field: PropField): unknown {
  if (field.optional) return undefined
  switch (field.kind) {
    case 'columns':
      return []
    case 'number':
      return field.min ?? 0
    case 'choice':
      return field.options[0]?.value
    case 'group':
      return defaultObject(field.fields)
    case 'variant':
      return field.variants[0] ? defaultVariantValue(field.variants[0]) : undefined
    default:
      return ''
  }
}

export function defaultVariantValue(variant: Variant): unknown {
  return variant.literal ?? defaultObject(variant.fields)
}

function defaultObject(fields: readonly PropField[]): Record<string, unknown> {
  const value: Record<string, unknown> = {}
  for (const field of fields) {
    const fieldValue = defaultValueFor(field)
    if (fieldValue !== undefined) value[field.key] = fieldValue
  }
  return value
}

/** Index of the variant that `value` belongs to, or -1. */
export function matchVariant(variants: readonly Variant[], value: unknown): number {
  return variants.findIndex((variant) => variant.schema.safeParse(value).success)
}

/** Returns a copy of `object` with `key` set, or removed when `value` is undefined. */
export function setKey(object: unknown, key: string, value: unknown): Record<string, unknown> {
  const next: Record<string, unknown> =
    typeof object === 'object' && object !== null ? { ...(object as Record<string, unknown>) } : {}
  if (value === undefined) delete next[key]
  else next[key] = value
  return next
}
