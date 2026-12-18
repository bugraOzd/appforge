import { z } from 'zod'
import { defineWidget } from '../../defineWidget.tsx'
import { columnProp } from '../../propHints.ts'
import { DetailWidget } from './DetailWidget.tsx'

const propsSchema = z.object({ fields: z.array(columnProp()) })

export type DetailProps = z.infer<typeof propsSchema>

export const detailWidget = defineWidget({
  label: 'Detail',
  propsSchema,
  defaultProps: (): DetailProps => ({ fields: [] }),
  defaultSize: { w: 3, h: 6 },
  component: DetailWidget,
  reads: { row: 'row' },
  writes: {},
})
