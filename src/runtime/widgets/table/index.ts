import { z } from 'zod'
import { defineWidget } from '../../defineWidget.tsx'
import { TableWidget } from './TableWidget.tsx'

const propsSchema = z.object({
  dataset: z.string(),
  columns: z.array(z.string()),
  filterField: z.string().optional(),
})

export type TableProps = z.infer<typeof propsSchema>

export const tableWidget = defineWidget({
  label: 'Table',
  propsSchema,
  defaultProps: (): TableProps => ({ dataset: '', columns: [] }),
  component: TableWidget,
  reads: { filter: 'string' },
  writes: { selectedRow: 'row' },
})
