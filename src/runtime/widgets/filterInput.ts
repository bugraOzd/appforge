import type { Row, VariableValue } from '../../schema/index.ts'
import { applyFilter } from '../filter.ts'

/**
 * Applies a data widget's `filter` slot. The compared column is
 * `filterField`, or the bound variable's id when not set. An unbound slot or
 * a `null` value means "no filter".
 */
export function filterBySlot(
  rows: readonly Row[],
  inputs: Readonly<Record<string, VariableValue>>,
  reads: Readonly<Record<string, string>>,
  filterField: string | undefined,
): readonly Row[] {
  const variableId = reads['filter']
  if (variableId === undefined) return rows
  const value = inputs['filter']
  return applyFilter(rows, filterField ?? variableId, typeof value === 'string' ? value : null)
}
