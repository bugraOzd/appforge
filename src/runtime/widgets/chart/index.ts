import { z } from 'zod'
import { groupBySchema, measureSchema } from '../../aggregate.ts'
import { defineWidget } from '../../defineWidget.tsx'
import { ChartWidget } from './ChartWidget.tsx'

const propsSchema = z.object({
  dataset: z.string(),
  groupBy: groupBySchema,
  measure: measureSchema,
  filterField: z.string().optional(),
})

export type ChartProps = z.infer<typeof propsSchema>

export const chartWidget = defineWidget({
  label: 'Chart',
  propsSchema,
  defaultProps: (): ChartProps => ({ dataset: '', groupBy: { field: '' }, measure: 'count' }),
  component: ChartWidget,
  reads: { filter: 'string' },
  writes: {},
})
