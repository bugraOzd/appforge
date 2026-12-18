import { z } from 'zod'
import { defineWidget } from '../../defineWidget.tsx'
import { DetailWidget } from './DetailWidget.tsx'

const propsSchema = z.object({ fields: z.array(z.string()) })

export type DetailProps = z.infer<typeof propsSchema>

export const detailWidget = defineWidget({
  label: 'Detail',
  propsSchema,
  defaultProps: (): DetailProps => ({ fields: [] }),
  component: DetailWidget,
  reads: { row: 'row' },
  writes: {},
})
