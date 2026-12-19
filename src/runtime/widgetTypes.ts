import type { ComponentType } from 'react'
import type { FilterOp, Row, VariableValue, WidgetContract } from '../schema/index.ts'

/**
 * What a widget component receives. A widget never sees the store or other
 * widgets: it gets the current values of the variables bound to its slots and
 * a `write` callback, and the host maps slots to variables.
 */
export interface WidgetComponentProps<P> {
  props: P
  /**
   * Rows of the widget's `props.dataset`, or empty if it has none. For a
   * filterable widget, only the rows that pass its filters.
   */
  rows: readonly Row[]
  /** How many rows the dataset has before the widget's filters. */
  unfilteredRowCount: number
  /** Values of the variables bound to the read slots. Unbound slots are absent. */
  inputs: Readonly<Record<string, VariableValue>>
  /** Current values of the variables bound to the write slots. */
  outputs: Readonly<Record<string, VariableValue>>
  /** Read slot name to variable id. */
  reads: Readonly<Record<string, string>>
  write: (slot: string, value: VariableValue) => void
}

/** Props the host passes before the widget's own props are parsed. */
export type HostedWidgetProps = WidgetComponentProps<Readonly<Record<string, unknown>>>

/** A registry entry with its props type erased, so entries fit in one map. */
export interface RegisteredWidget extends WidgetContract {
  label: string
  defaultProps: () => Record<string, unknown>
  /** Size in grid cells when the widget is added in the editor. */
  defaultSize: { w: number; h: number }
  Component: ComponentType<HostedWidgetProps>
  /**
   * Proposes a name when the editor creates a variable for one of this
   * widget's slots. Returns undefined to let the editor choose.
   */
  suggestVariableName?: (
    slot: string,
    props: Readonly<Record<string, unknown>>,
  ) => string | undefined
  /**
   * Proposes the column and operator for a data widget's new filter on the
   * variable this widget writes from `slot`: a Filter proposes its field with
   * `equals`, a Search box any column with `contains`.
   */
  suggestFilter?: (
    slot: string,
    props: Readonly<Record<string, unknown>>,
  ) => FilterSuggestion | undefined
}

export interface FilterSuggestion {
  field: string
  op: FilterOp
}
