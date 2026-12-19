import type { z } from 'zod'
import type { VariableType } from './document.ts'

/**
 * What document validation needs to know about one widget type. The runtime
 * registry satisfies this shape and is passed to `validateDocument`, so the
 * schema never imports the runtime.
 */
export interface WidgetContract {
  /** Name shown to users, e.g. "Table". */
  label: string
  propsSchema: z.ZodType
  /** Input slots and the variable type each one accepts. */
  reads: Readonly<Record<string, VariableType>>
  /** Output slots and the variable type each one produces. */
  writes: Readonly<Record<string, VariableType>>
  /** Whether the widget reads a `filters` list (data widgets such as Table and Chart). */
  filterable?: boolean
}

export type WidgetContracts = Readonly<Record<string, WidgetContract>>
