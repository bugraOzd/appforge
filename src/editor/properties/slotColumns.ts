import type { PropField } from './describeProps.ts'

/** The column a bound read slot compares, such as the one a `filter` slot filters on. */
export interface SlotColumn {
  slot: string
  column: string
  /** Label of the setting that overrides the column, e.g. "Filter field". */
  setting: string
  /** Whether the dataset has the column; null while the columns are unknown. */
  inDataset: boolean | null
}

/**
 * For each bound slot whose column comes from a setting that defaults to the
 * variable id (`filterField`), works out the column actually used.
 */
export function slotColumns(
  fields: readonly PropField[],
  props: Readonly<Record<string, unknown>>,
  reads: Readonly<Record<string, string>>,
  columns: readonly string[] | null,
): SlotColumn[] {
  return fields.flatMap((field) => {
    if (field.defaultsToSlot === undefined) return []
    const variableId = reads[field.defaultsToSlot]
    if (variableId === undefined) return []
    const own = props[field.key]
    const column = typeof own === 'string' && own !== '' ? own : variableId
    return [
      {
        slot: field.defaultsToSlot,
        column,
        setting: field.label,
        inDataset: columns === null ? null : columns.includes(column),
      },
    ]
  })
}
