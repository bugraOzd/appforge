import { z } from 'zod'
import { groupBySchema, measureSchema } from '../../aggregate.ts'
import { defineWidget } from '../../defineWidget.tsx'
import { columnProp, datasetProp } from '../../propHints.ts'
import { ChartWidget } from './ChartWidget.tsx'

const propsSchema = z.object({
  dataset: datasetProp(),
  groupBy: groupBySchema,
  measure: measureSchema,
  filterField: columnProp().optional(),
})

export type ChartProps = z.infer<typeof propsSchema>

export const chartWidget = defineWidget({
  label: 'Chart',
  propsSchema,
  defaultProps: (): ChartProps => ({ dataset: '', groupBy: { field: '' }, measure: 'count' }),
  defaultSize: { w: 6, h: 5 },
  component: ChartWidget,
  reads: { filter: 'string' },
  writes: {},
})
