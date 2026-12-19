import type { VariableType } from '../../schema/index.ts'

/** Short names of variable types for the editor's lists and pickers. */
export const variableTypeLabels: Record<VariableType, string> = {
  string: 'text',
  list: 'list',
  range: 'range',
  row: 'row',
}
