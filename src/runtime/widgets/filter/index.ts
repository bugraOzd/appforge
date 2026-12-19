import { z } from 'zod'
import { defineWidget } from '../../defineWidget.tsx'
import { columnProp, datasetProp } from '../../propHints.ts'
import { FilterWidget } from './FilterWidget.tsx'

const propsSchema = z.object({ dataset: datasetProp(), field: columnProp() })

export type FilterProps = z.infer<typeof propsSchema>

export const filterWidget = defineWidget({
  label: 'Filter',
  propsSchema,
  defaultProps: (): FilterProps => ({ dataset: '', field: '' }),
  defaultSize: { w: 3, h: 2 },
  component: FilterWidget,
  reads: {},
  writes: { value: 'string' },
  // Tables and charts compare the column named like the filter variable, so
  // naming the variable after the filtered field makes them match by default.
  suggestVariableName: (slot, props) =>
    slot === 'value' && props.field !== '' ? props.field : undefined,
  // A table or chart filtering on this value compares the same column.
  suggestFilter: (slot, props) =>
    slot === 'value' && props.field !== '' ? { field: props.field, op: 'equals' } : undefined,
})
