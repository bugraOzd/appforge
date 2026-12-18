import { z } from 'zod'

/**
 * Optional editor hints attached to fields of a widget's props schema.
 * `control: 'dataset'` means the value is a dataset id; `control: 'column'`
 * means it is a column of the widget's dataset. The editor builds its
 * property panel from the schema plus these hints, so it never needs to know
 * a widget type by name.
 */
export interface PropHint {
  label?: string
  control?: 'dataset' | 'column'
  /**
   * For an optional column: when it is empty, the runtime uses the id of the
   * variable bound to this read slot instead (SPEC section 4, `filterField`).
   */
  defaultsToSlot?: string
}

export const propHints = z.registry<PropHint>()

/** A string field holding a dataset id. */
export const datasetProp = () => z.string().register(propHints, { control: 'dataset' })

/** The optional column a data widget's `filter` slot compares; defaults to the variable id. */
export const filterFieldProp = () =>
  z.string().register(propHints, { control: 'column', defaultsToSlot: 'filter' }).optional()

/** A string field holding a column name of the widget's dataset. */
export const columnProp = (label?: string) =>
  z
    .string()
    .register(propHints, label === undefined ? { control: 'column' } : { control: 'column', label })
