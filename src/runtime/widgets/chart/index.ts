import { z } from 'zod'
import { groupBySchema, measureSchema } from '../../aggregate.ts'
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
  // A group key equals the cell text when the chart is not bucketed. A day
  // or month key (2026-11-05, 2026-11) starts the ISO dates it groups, so
  // "contains" finds them; a week key (its Monday) has no such match.
  suggestFilter: (slot, props) => {
    if (slot !== 'selected' || props.groupBy.field === '') return undefined
    const { field, bucket } = props.groupBy
    if (bucket === undefined) return { field, op: 'equals' }
    return bucket === 'week' ? undefined : { field, op: 'contains' }
  },
})
