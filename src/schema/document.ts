import { z } from 'zod'

/** The document version this build reads and writes. */
export const CURRENT_VERSION = 4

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

/**
 * `string`: one text value. `list`: several text values (empty means none).
 * `range`: a `{ from, to }` pair of numbers or ISO dates. `row`: one dataset row.
 */
export const variableTypeSchema = z.enum(['string', 'list', 'range', 'row'])

/** One end of a range: a number, an ISO date text, or `null` for an open end. */
const rangeEndSchema = z.union([z.number(), z.string(), z.null()])
export const rangeValueSchema = z.object({ from: rangeEndSchema, to: rangeEndSchema }).strict()

/** The value a variable can hold at runtime. `null` means "no value". */
export const variableValueSchema = z.union([
  z.string(),
  z.array(z.string()),
  rangeValueSchema,
  rowSchema,
  z.null(),
])

/** A variable value as a row (any plain object), or `null` if it is not one. */
export function asRow(value: VariableValue | undefined): Row | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : null
}

/** Whether a non-null value fits a variable type. */
export function valueMatchesType(type: VariableType, value: VariableValue): boolean {
  switch (type) {
    case 'string':
      return typeof value === 'string'
    case 'list':
      return Array.isArray(value)
    case 'range':
      return rangeValueSchema.safeParse(value).success
    case 'row':
      return asRow(value) !== null
  }
}

export const variableSchema = z
  .object({
    id: idSchema,
    type: variableTypeSchema,
    default: variableValueSchema,
  })
  .superRefine((variable, ctx) => {
    const value = variable.default
    if (value === null) return
    if (!valueMatchesType(variable.type, value)) {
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

/** How a filter compares its column with its variable's value. */
export const filterOps = ['equals', 'contains', 'in', 'between'] as const

/** The variable type each filter operator reads. */
export const filterOpVariableType = {
  equals: 'string',
  contains: 'string',
  in: 'list',
  between: 'range',
} as const satisfies Record<(typeof filterOps)[number], VariableType>

/** The `field` of a `contains` filter that searches every column. */
export const ANY_COLUMN = '*'

/**
 * One filter of a data widget: keep the rows whose `field` matches the value
 * of `variable` under `op`. A widget's filters combine with AND.
 */
export const widgetFilterSchema = z
  .object({ variable: idSchema, field: z.string(), op: z.enum(filterOps) })
  .strict()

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
  filters: z.array(widgetFilterSchema).optional(),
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
export type RangeValue = z.infer<typeof rangeValueSchema>
export type FilterOp = (typeof filterOps)[number]
export type WidgetFilter = z.infer<typeof widgetFilterSchema>
export type Variable = z.infer<typeof variableSchema>
export type LayoutItem = z.infer<typeof layoutItemSchema>
export type Widget = z.infer<typeof widgetSchema>
export type AppDocument = z.infer<typeof appDocumentSchema>
