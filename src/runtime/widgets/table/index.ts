import { z } from 'zod'
import { defineWidget } from '../../defineWidget.tsx'
import { columnProp, datasetProp, filterFieldProp } from '../../propHints.ts'
import { TableWidget } from './TableWidget.tsx'

const propsSchema = z.object({
  dataset: datasetProp(),
  columns: z.array(columnProp()),
  filterField: filterFieldProp(),
})

export type TableProps = z.infer<typeof propsSchema>

export const tableWidget = defineWidget({
  label: 'Table',
  propsSchema,
  defaultProps: (): TableProps => ({ dataset: '', columns: [] }),
  defaultSize: { w: 6, h: 6 },
  component: TableWidget,
  reads: { filter: 'string' },
  writes: { selectedRow: 'row' },
})
