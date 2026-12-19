import { z } from 'zod'
import { ANY_COLUMN } from '../../../schema/index.ts'
import { defineWidget } from '../../defineWidget.tsx'
import { SearchWidget } from './SearchWidget.tsx'

const propsSchema = z.object({
  /** The visible label of the box; defaults to "Search". */
  label: z.string().optional(),
})

export type SearchProps = z.infer<typeof propsSchema>

export const searchWidget = defineWidget({
  label: 'Search',
  propsSchema,
  defaultProps: (): SearchProps => ({}),
  defaultSize: { w: 3, h: 2 },
  component: SearchWidget,
  reads: {},
  writes: { value: 'string' },
  suggestVariableName: (slot) => (slot === 'value' ? 'search' : undefined),
  // Searching usually means "any column contains the words typed".
  suggestFilter: (slot) => (slot === 'value' ? { field: ANY_COLUMN, op: 'contains' } : undefined),
})
