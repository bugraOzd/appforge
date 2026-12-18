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
}

export const propHints = z.registry<PropHint>()

/** A string field holding a dataset id. */
export const datasetProp = () => z.string().register(propHints, { control: 'dataset' })

/** A string field holding a column name of the widget's dataset. */
export const columnProp = (label?: string) =>
  z
    .string()
    .register(propHints, label === undefined ? { control: 'column' } : { control: 'column', label })
