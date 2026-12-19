import { z } from 'zod'
import { propHints } from '../../runtime/propHints.ts'
import { registry } from '../../runtime/registry.ts'
import type { AppDocument, Widget } from '../../schema/index.ts'

/** The top-level props of a widget schema that hold a dataset id. */
export function datasetKeys(schema: z.ZodType): string[] {
  if (!(schema instanceof z.ZodObject)) return []
  return Object.entries(schema.shape as Record<string, z.ZodType>)
    .filter(([, field]) => propHints.get(field)?.control === 'dataset')
    .map(([key]) => key)
}

function widgetDatasetKeys(widget: Widget): string[] {
  const definition = registry[widget.type]
  return definition ? datasetKeys(definition.propsSchema) : []
}

/** The ids of the widgets that read the dataset `datasetId`. */
export function datasetUsers(document: AppDocument, datasetId: string): string[] {
  return document.widgets
    .filter((widget) => widgetDatasetKeys(widget).some((key) => widget.props[key] === datasetId))
    .map((widget) => widget.id)
}

/** Points every widget prop that names dataset `from` at `to`. Changes `document` in place. */
export function renameDatasetRefs(document: AppDocument, from: string, to: string): void {
  for (const widget of document.widgets) {
    for (const key of widgetDatasetKeys(widget)) {
      if (widget.props[key] === from) widget.props[key] = to
    }
  }
}

/** Why `name` cannot be the id of a dataset (other than `currentId`), or null if it can. */
export function datasetNameProblem(
  document: AppDocument,
  name: string,
  currentId?: string,
): string | null {
  const trimmed = name.trim()
  if (trimmed === '') return 'Enter a name.'
  if (trimmed !== currentId && document.datasets.some((dataset) => dataset.id === trimmed)) {
    return `A dataset called "${trimmed}" already exists.`
  }
  return null
}

/**
 * A free dataset id made from a file name or URL: `Bank export 2026.csv`
 * becomes `bank_export_2026`, or `bank_export_2026_2` if that is taken.
 */
export function datasetIdFrom(name: string, document: AppDocument): string {
  const last =
    name
      .replace(/[?#].*$/, '')
      .split('/')
      .filter(Boolean)
      .at(-1) ?? ''
  const base =
    last
      .replace(/\.[a-z0-9]{1,5}$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'data'
  const taken = new Set(document.datasets.map((dataset) => dataset.id))
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}_${n}`)) n += 1
  return `${base}_${n}`
}
