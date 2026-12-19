import { ANY_COLUMN, type FilterOp, type Widget } from '../../schema/index.ts'
import { matchVariant, type PropField } from '../properties/describeProps.ts'

function describeValue(field: PropField, value: unknown): string | null {
  switch (field.kind) {
    case 'columns': {
      const count = Array.isArray(value) ? value.length : 0
      return `${count} ${count === 1 ? 'column' : 'columns'}`
    }
    case 'group': {
      const object = (value ?? {}) as Record<string, unknown>
      const parts = field.fields
        .map((inner) => describeValue(inner, object[inner.key]))
        .filter((part) => part !== null)
      return parts.length > 0 ? parts.join(', ') : null
    }
    case 'variant': {
      const variant = field.variants[matchVariant(field.variants, value)]
      if (!variant) return null
      const object = (value ?? {}) as Record<string, unknown>
      const inner = variant.fields
        .map((part) => describeValue(part, object[part.key]))
        .filter((part) => part !== null)
      return [variant.label, ...inner].join(' ')
    }
    case 'number':
      return typeof value === 'number' ? String(value) : null
    default:
      return typeof value === 'string' && value !== '' ? value : null
  }
}

const opWords: Record<FilterOp, string> = {
  equals: '=',
  contains: 'contains',
  in: 'in',
  between: 'between',
}

/** Short lines describing a widget's settings and bindings, for its canvas card. */
export function summarizeWidget(widget: Widget, fields: readonly PropField[]): string[] {
  const lines = fields.flatMap((field) => {
    const text = describeValue(field, widget.props[field.key])
    return text === null ? [] : [`${field.label}: ${text}`]
  })
  for (const filter of widget.filters ?? []) {
    const column = filter.field === ANY_COLUMN ? 'any column' : filter.field || '?'
    lines.push(`Filter: ${column} ${opWords[filter.op]} ${filter.variable}`)
  }
  for (const variable of Object.values(widget.reads ?? {})) lines.push(`Reads ${variable}`)
  for (const variable of Object.values(widget.writes ?? {})) lines.push(`Writes ${variable}`)
  return lines
}
