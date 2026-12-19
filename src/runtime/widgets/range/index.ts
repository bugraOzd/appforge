import { z } from 'zod'
import { defineWidget } from '../../defineWidget.tsx'
import { columnProp, datasetProp, propHints } from '../../propHints.ts'
import { RangeWidget } from './RangeWidget.tsx'

const propsSchema = z.object({
  dataset: datasetProp(),
  field: columnProp(),
  kind: z.enum(['number', 'date']).register(propHints, { label: 'Values' }),
})

export type RangeProps = z.infer<typeof propsSchema>

export const rangeWidget = defineWidget({
  label: 'Range',
  propsSchema,
  defaultProps: (): RangeProps => ({ dataset: '', field: '', kind: 'number' }),
  defaultSize: { w: 3, h: 3 },
  component: RangeWidget,
  reads: {},
  writes: { value: 'range' },
  suggestVariableName: (slot, props) =>
    slot === 'value' && props.field !== '' ? `${props.field}Range` : undefined,
  // Tables and charts filtering on this range compare the same column.
  suggestFilter: (slot, props) =>
    slot === 'value' && props.field !== '' ? { field: props.field, op: 'between' } : undefined,
})
