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
})
