import type { z } from 'zod'
import {
  ANY_COLUMN,
  appDocumentSchema,
  filterOpVariableType,
  type AppDocument,
  type VariableType,
} from './document.ts'
import { migrate } from './migrate.ts'
import { humanize, plainIssue, variableNoun } from './plain.ts'
import type { WidgetContract, WidgetContracts } from './widgetContract.ts'

export interface ValidationError {
  /** Dotted location in the document, e.g. `widgets.1.reads.filter`. Empty for the root. */
  path: string
  /** A plain-language sentence that says where the problem is and what it is. */
  message: string
  /** The widget the problem belongs to, if any, so an editor can point at it. */
  widgetId?: string
}

export type ValidationResult =
  { ok: true; document: AppDocument } | { ok: false; errors: ValidationError[] }

const collectionNames: Record<string, string> = {
  datasets: 'Dataset',
  variables: 'Variable',
  layout: 'Layout entry',
  widgets: 'Widget',
}

function formatPath(path: readonly PropertyKey[]): string {
  return path.map(String).join('.')
}

function sentence(text: string): string {
  return text.endsWith('.') ? text : `${text}.`
}

/** Errors from parsing the document envelope, e.g. `Dataset 2: "source" is missing.` */
function envelopeErrors(issues: readonly z.core.$ZodIssue[]): ValidationError[] {
  return issues.map((issue) => {
    const [collection, index, ...rest] = issue.path
    const name = typeof collection === 'string' ? collectionNames[collection] : undefined
    let where = 'The document'
    let keys: PropertyKey[] = [...issue.path]
    if (name !== undefined && typeof index === 'number') {
      where = `${name} ${index + 1}`
      keys = rest
    }
    const subject = keys.length > 0 ? `"${keys.map(String).join('.')}"` : 'it'
    return {
      path: formatPath(issue.path),
      message: sentence(`${where}: ${plainIssue(issue, subject)}`),
    }
  })
}

/** `the setting "Group by → Field"` for a props path. */
function settingSubject(keys: readonly PropertyKey[]): string {
  if (keys.length === 0) return 'the settings'
  return `the setting "${keys.map((key) => (typeof key === 'number' ? String(key + 1) : humanize(String(key)))).join(' → ')}"`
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

const slotNoun = { reads: 'input', writes: 'output' } as const

/**
 * Migrates, parses and cross-checks a document. Returns every error found,
 * not just the first, so the UI can show a complete list.
 */
export function validateDocument(input: unknown, contracts: WidgetContracts): ValidationResult {
  const migrated = migrate(input)
  if (!migrated.ok) {
    return { ok: false, errors: [{ path: 'version', message: migrated.message }] }
  }

  const parsed = appDocumentSchema.safeParse(migrated.document, { reportInput: true })
  if (!parsed.success) return { ok: false, errors: envelopeErrors(parsed.error.issues) }

  const doc = parsed.data
  const errors: ValidationError[] = []

  const reportDuplicates = (ids: string[], collection: string, text: (id: string) => string) => {
    for (const id of findDuplicates(ids)) errors.push({ path: collection, message: text(id) })
  }
  reportDuplicates(
    doc.datasets.map((d) => d.id),
    'datasets',
    (id) => `Two datasets share the id "${id}".`,
  )
  reportDuplicates(
    doc.variables.map((v) => v.id),
    'variables',
    (id) => `Two variables share the name "${id}".`,
  )
  reportDuplicates(
    doc.widgets.map((w) => w.id),
    'widgets',
    (id) => `Two widgets share the id "${id}".`,
  )
  reportDuplicates(
    doc.layout.map((l) => l.i),
    'layout',
    (id) => `The widget "${id}" has more than one place on the canvas.`,
  )

  const datasetIds = new Set(doc.datasets.map((d) => d.id))
  const variableTypes = new Map<string, VariableType>(doc.variables.map((v) => [v.id, v.type]))
  const widgetIds = new Set(doc.widgets.map((w) => w.id))
  const layoutIds = new Set(doc.layout.map((l) => l.i))

  doc.widgets.forEach((widget, index) => {
    const base = `widgets.${index}`
    const contract: WidgetContract | undefined = Object.hasOwn(contracts, widget.type)
      ? contracts[widget.type]
      : undefined
    const name = `${contract?.label ?? 'Widget'} "${widget.id}"`
    const report = (path: string, text: string) =>
      errors.push({ path, message: sentence(`${name}: ${text}`), widgetId: widget.id })

    if (!contract) {
      report(`${base}.type`, `the widget type "${widget.type}" is not known`)
      return
    }

    const props = contract.propsSchema.safeParse(widget.props, { reportInput: true })
    if (!props.success) {
      for (const issue of props.error.issues) {
        report(
          formatPath(['widgets', index, 'props', ...issue.path]),
          plainIssue(issue, settingSubject(issue.path)),
        )
      }
    }

    const dataset = widget.props['dataset']
    if (dataset === '') {
      report(`${base}.props.dataset`, 'no dataset is chosen')
    } else if (typeof dataset === 'string' && !datasetIds.has(dataset)) {
      report(`${base}.props.dataset`, `the dataset "${dataset}" does not exist`)
    }

    const checkBindings = (kind: 'reads' | 'writes') => {
      const slots = contract[kind]
      for (const [slot, variableId] of Object.entries(widget[kind] ?? {})) {
        const path = `${base}.${kind}.${slot}`
        const slotType = Object.hasOwn(slots, slot) ? slots[slot] : undefined
        const slotName = `the "${humanize(slot)}" ${slotNoun[kind]}`
        if (!slotType) {
          report(path, `there is no ${slotNoun[kind]} called "${slot}"`)
          continue
        }
        const variableType = variableTypes.get(variableId)
        if (!variableType) {
          report(path, `${slotName} uses the variable "${variableId}", which does not exist`)
        } else if (variableType !== slotType) {
          report(
            path,
            `${slotName} needs a variable that holds ${variableNoun(slotType)}, but "${variableId}" holds ${variableNoun(variableType)}`,
          )
        }
      }
    }
    checkBindings('reads')
    checkBindings('writes')

    const filters = widget.filters ?? []
    if (filters.length > 0 && contract.filterable !== true) {
      report(`${base}.filters`, 'this kind of widget cannot have filters')
    } else {
      filters.forEach((filter, filterIndex) => {
        const path = `${base}.filters.${filterIndex}`
        const which = `filter ${filterIndex + 1}`
        const needed = filterOpVariableType[filter.op]
        const variableType = variableTypes.get(filter.variable)
        if (!variableType) {
          report(
            `${path}.variable`,
            `${which} uses the variable "${filter.variable}", which does not exist`,
          )
        } else if (variableType !== needed) {
          report(
            `${path}.variable`,
            `${which} ("${filter.op}") needs a variable that holds ${variableNoun(needed)}, but "${filter.variable}" holds ${variableNoun(variableType)}`,
          )
        }
        if (filter.field === '') {
          report(`${path}.field`, `${which} has no column chosen`)
        } else if (filter.field === ANY_COLUMN && filter.op !== 'contains') {
          report(`${path}.field`, `${which} can only search every column with "contains"`)
        }
      })
    }

    if (!layoutIds.has(widget.id)) report(base, 'it has no place on the canvas')
  })

  doc.layout.forEach((item, index) => {
    if (!widgetIds.has(item.i)) {
      errors.push({
        path: `layout.${index}.i`,
        message: `A canvas position refers to the widget "${item.i}", which does not exist.`,
      })
    }
  })

  return errors.length > 0 ? { ok: false, errors } : { ok: true, document: doc }
}
