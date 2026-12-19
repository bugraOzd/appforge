import { z } from 'zod'

/** The document version this build reads and writes. */
export const CURRENT_VERSION = 3

const idSchema = z.string().min(1, 'Must not be empty')

/** One dataset row: a flat object of cell values, as parsed from CSV. */
export const cellValueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()])
export const rowSchema = z.record(z.string(), cellValueSchema)

const urlSchema = z.string().min(1, 'Must not be empty')

/**
 * How to read CSV text. Every field is optional; a missing field means the
 * plain default, so `{}` reads an ordinary UTF-8, comma-separated file.
 */
export const parseOptionsSchema = z
  .object({
    /** The column separator. Missing: detected from the text. */
    delimiter: z.enum([',', ';', '\t', '|']).optional(),
    /** The decimal mark of numbers: `1234.56` or `1234,56`. Missing: `.`. */
    decimal: z.enum(['.', ',']).optional(),
    /** Lines above the header row to drop, such as a title or account details. */
    skipLines: z.number().int('Must be a whole number').min(0, 'Must be 0 or more').optional(),
    /** The text encoding of the file's bytes. Missing: UTF-8. */
    encoding: z.enum(['utf-8', 'windows-1254', 'windows-1252', 'iso-8859-1']).optional(),
    /**
     * The order of day, month and year in dates such as `18.12.2026`. When
     * set, such dates become ISO text (`2026-12-18`), so charts can bucket
     * them by day. Missing: dates are left as written.
     */
    dateOrder: z.enum(['ymd', 'dmy', 'mdy']).optional(),
  })
  .strict()

/** A CSV file with a header row. A `url` starting with `/` is relative to the app. */
export const csvSourceSchema = z
  .object({ type: z.literal('csv'), url: urlSchema, options: parseOptionsSchema.optional() })
  .strict()

/**
 * A GraphQL endpoint. The first field of the query's result must be a list of
 * flat objects; each object becomes one row.
 */
export const graphqlSourceSchema = z
  .object({ type: z.literal('graphql'), url: urlSchema, query: z.string().min(1) })
  .strict()

/**
 * A CSV file uploaded or pasted in the editor. Its bytes stay in the
 * browser's file store; the document only names them, so exports never
 * contain the file's rows.
 */
export const fileSourceSchema = z
  .object({
    type: z.literal('file'),
    fileId: idSchema,
    name: z.string().min(1, 'Must not be empty'),
    options: parseOptionsSchema.optional(),
  })
  .strict()

/**
 * A URL that returns JSON. `path` is a dotted path to the array of rows,
 * such as `data.items`; without it the whole response must be the array.
 */
export const jsonSourceSchema = z
  .object({ type: z.literal('json'), url: urlSchema, path: z.string().min(1).optional() })
  .strict()

/** The source types, in the order the editor offers them. */
export const sourceTypes = ['csv', 'file', 'json', 'graphql'] as const

/**
 * The `type` is checked on its own first, so an unknown type gets a message
 * that lists the allowed types instead of a generic "no match".
 */
export const datasetSourceSchema = z
  .object({ type: z.enum(sourceTypes) })
  .loose()
  .pipe(
    z.discriminatedUnion('type', [
      csvSourceSchema,
      fileSourceSchema,
      jsonSourceSchema,
      graphqlSourceSchema,
    ]),
  )

export const datasetSchema = z.object({
  id: idSchema,
  source: datasetSourceSchema,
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
export type ParseOptions = z.infer<typeof parseOptionsSchema>
export type DatasetSource = z.infer<typeof datasetSourceSchema>
export type Dataset = z.infer<typeof datasetSchema>
export type VariableType = z.infer<typeof variableTypeSchema>
export type VariableValue = z.infer<typeof variableValueSchema>
export type Variable = z.infer<typeof variableSchema>
export type LayoutItem = z.infer<typeof layoutItemSchema>
export type Widget = z.infer<typeof widgetSchema>
export type AppDocument = z.infer<typeof appDocumentSchema>
