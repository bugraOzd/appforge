import type { z } from 'zod'
import { appDocumentSchema, type AppDocument, type VariableType } from './document.ts'
import { migrate } from './migrate.ts'
import type { WidgetContracts } from './widgetContract.ts'

export interface ValidationError {
  /** Dotted location in the document, e.g. `widgets.1.reads.filter`. Empty for the root. */
  path: string
  message: string
}

export type ValidationResult =
  { ok: true; document: AppDocument } | { ok: false; errors: ValidationError[] }

function formatPath(path: readonly PropertyKey[]): string {
  return path.map(String).join('.')
}

function issuesToErrors(issues: readonly z.core.$ZodIssue[], prefix: readonly PropertyKey[] = []) {
  return issues.map((issue) => ({
    path: formatPath([...prefix, ...issue.path]),
    message: issue.message,
  }))
}

function findDuplicates(ids: readonly string[]): Set<string> {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) duplicates.add(id)
    seen.add(id)
  }
  return duplicates
}

/**
 * Migrates, parses and cross-checks a document. Returns every error found,
 * not just the first, so the UI can show a complete list.
 */
export function validateDocument(input: unknown, contracts: WidgetContracts): ValidationResult {
  const migrated = migrate(input)
  if (!migrated.ok) {
    return { ok: false, errors: [{ path: 'version', message: migrated.message }] }
  }

  const parsed = appDocumentSchema.safeParse(migrated.document)
  if (!parsed.success) {
    return { ok: false, errors: issuesToErrors(parsed.error.issues) }
  }

  const doc = parsed.data
  const errors: ValidationError[] = []

  const reportDuplicates = (ids: string[], collection: string, label: string) => {
    for (const id of findDuplicates(ids)) {
      errors.push({ path: collection, message: `Duplicate ${label} id "${id}"` })
    }
  }
  reportDuplicates(
    doc.datasets.map((d) => d.id),
    'datasets',
    'dataset',
  )
  reportDuplicates(
    doc.variables.map((v) => v.id),
    'variables',
    'variable',
  )
  reportDuplicates(
    doc.widgets.map((w) => w.id),
    'widgets',
    'widget',
  )
  reportDuplicates(
    doc.layout.map((l) => l.i),
    'layout',
    'layout',
  )

  const datasetIds = new Set(doc.datasets.map((d) => d.id))
  const variableTypes = new Map<string, VariableType>(doc.variables.map((v) => [v.id, v.type]))
  const widgetIds = new Set(doc.widgets.map((w) => w.id))
  const layoutIds = new Set(doc.layout.map((l) => l.i))

  doc.widgets.forEach((widget, index) => {
    const base = `widgets.${index}`
    const contract = Object.hasOwn(contracts, widget.type) ? contracts[widget.type] : undefined
    if (!contract) {
      errors.push({ path: `${base}.type`, message: `Unknown widget type "${widget.type}"` })
      return
    }

    const props = contract.propsSchema.safeParse(widget.props)
    if (!props.success) {
      errors.push(...issuesToErrors(props.error.issues, ['widgets', index, 'props']))
    }

    const dataset = widget.props['dataset']
    if (typeof dataset === 'string' && !datasetIds.has(dataset)) {
      errors.push({ path: `${base}.props.dataset`, message: `Dataset "${dataset}" does not exist` })
    }

    const checkBindings = (kind: 'reads' | 'writes') => {
      const slots = contract[kind]
      for (const [slot, variableId] of Object.entries(widget[kind] ?? {})) {
        const path = `${base}.${kind}.${slot}`
        const slotType = Object.hasOwn(slots, slot) ? slots[slot] : undefined
        if (!slotType) {
          errors.push({
            path,
            message: `Widget type "${widget.type}" has no ${kind} slot "${slot}"`,
          })
          continue
        }
        const variableType = variableTypes.get(variableId)
        if (!variableType) {
          errors.push({ path, message: `Variable "${variableId}" does not exist` })
        } else if (variableType !== slotType) {
          errors.push({
            path,
            message: `Slot "${slot}" needs a ${slotType} variable, but "${variableId}" is a ${variableType} variable`,
          })
        }
      }
    }
    checkBindings('reads')
    checkBindings('writes')

    if (!layoutIds.has(widget.id)) {
      errors.push({ path: base, message: `Widget "${widget.id}" has no layout entry` })
    }
  })

  doc.layout.forEach((item, index) => {
    if (!widgetIds.has(item.i)) {
      errors.push({
        path: `layout.${index}.i`,
        message: `Layout entry refers to missing widget "${item.i}"`,
      })
    }
  })

  return errors.length > 0 ? { ok: false, errors } : { ok: true, document: doc }
}
