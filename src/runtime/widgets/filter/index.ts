import { z } from 'zod'
import { defineWidget } from '../../defineWidget.tsx'
import { FilterWidget } from './FilterWidget.tsx'

const propsSchema = z.object({ dataset: z.string(), field: z.string() })

export type FilterProps = z.infer<typeof propsSchema>

export const filterWidget = defineWidget({
  label: 'Filter',
  propsSchema,
  defaultProps: (): FilterProps => ({ dataset: '', field: '' }),
  component: FilterWidget,
  reads: {},
  writes: { value: 'string' },
})
