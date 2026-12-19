import { z } from 'zod'
import { groupBySchema, groupKeyFilter, measureSchema } from '../../aggregate.ts'
import { defineWidget } from '../../defineWidget.tsx'
import { datasetProp, propHints } from '../../propHints.ts'
import { ChartWidget } from './ChartWidget.tsx'

export const chartTypeSchema = z
  .enum(['bar', 'line', 'area', 'pie'])
  .register(propHints, { label: 'Chart type' })

const propsSchema = z.object({
  dataset: datasetProp(),
  /** Documents made before chart types were added have none: they are bar charts. */
  chartType: chartTypeSchema.default('bar'),
  groupBy: groupBySchema,
  measure: measureSchema,
})

export type ChartType = z.infer<typeof chartTypeSchema>
export type ChartProps = z.infer<typeof propsSchema>

export const chartWidget = defineWidget({
  label: 'Chart',
  propsSchema,
  defaultProps: (): ChartProps => ({
    dataset: '',
    chartType: 'bar',
    groupBy: { field: '' },
    measure: 'count',
  }),
  defaultSize: { w: 6, h: 5 },
  component: ChartWidget,
  reads: {},
  writes: { selected: 'string' },
  filterable: true,
  suggestFilter: (slot, props) => (slot === 'selected' ? groupKeyFilter(props.groupBy) : undefined),
})
