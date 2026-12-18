import { z } from 'zod'

/** The document version this build reads and writes. */
export const CURRENT_VERSION = 1

const idSchema = z.string().min(1, 'Must not be empty')

/** One dataset row: a flat object of cell values, as parsed from CSV. */
export const cellValueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()])
export const rowSchema = z.record(z.string(), cellValueSchema)

export const datasetSchema = z.object({
  id: idSchema,
  source: z.string().min(1, 'Must not be empty'),
})

export const variableTypeSchema = z.enum(['string', 'row'])

/** The value a variable can hold at runtime. `null` means "no value". */
export const variableValueSchema = z.union([z.string(), rowSchema, z.null()])

export const variableSchema = z
  .object({
    id: idSchema,
    type: variableTypeSchema,
    default: variableValueSchema,
  })
  .superRefine((variable, ctx) => {
    const value = variable.default
    if (value === null) return
    const matches =
      variable.type === 'string' ? typeof value === 'string' : typeof value === 'object'
    if (!matches) {
      ctx.addIssue({
        code: 'custom',
        path: ['default'],
        message: `the default value does not match the variable type "${variable.type}"`,
      })
    }
  })

const gridInt = z.number().int('Must be a whole number')

/** Same shape as a react-grid-layout item. `i` is the widget id. */
export const layoutItemSchema = z.object({
  i: idSchema,
  x: gridInt.min(0, 'Must be 0 or more'),
  y: gridInt.min(0, 'Must be 0 or more'),
  w: gridInt.min(1, 'Must be at least 1'),
  h: gridInt.min(1, 'Must be at least 1'),
})

/** Maps a widget's slot name to a variable id. */
export const slotBindingsSchema = z.record(z.string(), idSchema)

/**
 * The widget envelope. `props` stays a generic object here: each widget type's
 * props schema lives in the runtime registry and is checked by
 * `validateDocument`, which receives the registry as an argument.
 */
export const widgetSchema = z.object({
  id: idSchema,
  type: idSchema,
  props: z.record(z.string(), z.unknown()),
  reads: slotBindingsSchema.optional(),
  writes: slotBindingsSchema.optional(),
})

export const appDocumentSchema = z.object({
  version: z.literal(CURRENT_VERSION),
  datasets: z.array(datasetSchema),
  variables: z.array(variableSchema),
  layout: z.array(layoutItemSchema),
  widgets: z.array(widgetSchema),
})

export type CellValue = z.infer<typeof cellValueSchema>
export type Row = z.infer<typeof rowSchema>
export type Dataset = z.infer<typeof datasetSchema>
export type VariableType = z.infer<typeof variableTypeSchema>
export type VariableValue = z.infer<typeof variableValueSchema>
export type Variable = z.infer<typeof variableSchema>
export type LayoutItem = z.infer<typeof layoutItemSchema>
export type Widget = z.infer<typeof widgetSchema>
export type AppDocument = z.infer<typeof appDocumentSchema>
