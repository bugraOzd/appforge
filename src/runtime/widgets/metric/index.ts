import { z } from 'zod'
import { measureSchema } from '../../aggregate.ts'
import { defineWidget } from '../../defineWidget.tsx'
import { datasetProp, propHints } from '../../propHints.ts'
import { metricFormatSchema } from './format.ts'
import { MetricWidget } from './MetricWidget.tsx'

const propsSchema = z.object({
  dataset: datasetProp(),
  measure: measureSchema,
  /** Shown above the number; defaults to a description of the measure. */
  label: z.string().optional(),
  format: metricFormatSchema,
  decimals: z.number().int().min(0).max(6).register(propHints, { label: 'Decimals' }).optional(),
})

export type MetricProps = z.infer<typeof propsSchema>

export const metricWidget = defineWidget({
  label: 'Metric',
  propsSchema,
  defaultProps: (): MetricProps => ({ dataset: '', measure: 'count', format: 'number' }),
  defaultSize: { w: 3, h: 3 },
  component: MetricWidget,
  reads: {},
  writes: {},
  filterable: true,
})
