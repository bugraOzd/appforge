import { z } from 'zod'
import { groupBySchema, groupKeyFilter } from '../../aggregate.ts'
import { defineWidget } from '../../defineWidget.tsx'
import { columnProp, datasetProp, propHints } from '../../propHints.ts'
import { PivotWidget } from './PivotWidget.tsx'

/** How each value column is summed up per group. */
export const pivotSummarySchema = z
  .enum(['sum', 'avg', 'min', 'max'])
  .register(propHints, { label: 'Summary' })

const propsSchema = z.object({
  dataset: datasetProp(),
  groupBy: groupBySchema,
  /** Number columns to summarise; each group always shows its row count too. */
  values: z.array(columnProp()),
  summary: pivotSummarySchema.default('sum'),
})

export type PivotSummary = z.infer<typeof pivotSummarySchema>
export type PivotProps = z.infer<typeof propsSchema>

export const pivotWidget = defineWidget({
  label: 'Pivot',
  propsSchema,
  defaultProps: (): PivotProps => ({
    dataset: '',
    groupBy: { field: '' },
    values: [],
    summary: 'sum',
  }),
  defaultSize: { w: 6, h: 6 },
  component: PivotWidget,
  reads: {},
  writes: { selected: 'string' },
  filterable: true,
  suggestFilter: (slot, props) => (slot === 'selected' ? groupKeyFilter(props.groupBy) : undefined),
})
