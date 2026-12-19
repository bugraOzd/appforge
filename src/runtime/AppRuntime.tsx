import { Callout, Card, Spinner } from '@blueprintjs/core'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Provider, shallowEqual } from 'react-redux'
import { createDefaultLoader } from '../data/loader.ts'
import type { DatasetLoader } from '../data/types.ts'
import {
  validateDocument,
  type AppDocument,
  type Row,
  type ValidationError,
  type VariableValue,
  type Widget,
  type WidgetFilter,
} from '../schema/index.ts'
import { applyFilters } from './filter.ts'
import { ProblemList } from './ProblemList.tsx'
import { GRID_COLUMNS, GRID_GAP, ROW_HEIGHT, gridItemStyle, inReadingOrder } from './grid.ts'
import { RuntimeContext, useRuntimeDispatch, useRuntimeSelector } from './hooks.ts'
import { registry } from './registry.ts'
import { createRuntimeStore, initializeVariables, loadDataset, setVariable } from './store.ts'
import type { RegisteredWidget } from './widgetTypes.ts'
import './runtime.css'

const defaultLoader = createDefaultLoader()

export interface AppRuntimeProps {
  /** The app document. Validated here, so any JSON value is accepted. */
  document: unknown
  /** How datasets are loaded. Read once on mount. Defaults to CSV and GraphQL over the network. */
  loader?: DatasetLoader
}

/** Renders an app document. Shows a list of problems if the document is invalid. */
export function AppRuntime({ document, loader = defaultLoader }: AppRuntimeProps) {
  const result = useMemo(() => validateDocument(document, registry), [document])
  if (!result.ok) return <ValidationErrors errors={result.errors} />
  return <RuntimeView document={result.document} loader={loader} />
}

function ValidationErrors({ errors }: { errors: readonly ValidationError[] }) {
  return (
    <Callout intent="danger" title="This app document has problems">
      <ProblemList problems={errors} />
    </Callout>
  )
}

function RuntimeView({ document, loader }: { document: AppDocument; loader: DatasetLoader }) {
  const [store] = useState(() => {
    const created = createRuntimeStore(loader)
    created.dispatch(initializeVariables(document.variables))
    return created
  })

  useEffect(() => {
    for (const dataset of document.datasets) void store.dispatch(loadDataset(dataset))
  }, [store, document.datasets])

  const layoutById = new Map(document.layout.map((item) => [item.i, item]))
  // Reading order (top to bottom, left to right), so Tab follows the layout.

  return (
    <Provider store={store} context={RuntimeContext}>
      <div
        className="af-grid"
        style={{
          gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
          gridAutoRows: `${ROW_HEIGHT}px`,
          gap: `${GRID_GAP}px`,
        }}
      >
        {inReadingOrder(document.widgets, (widget) => layoutById.get(widget.id)).map((widget) => {
          const layout = layoutById.get(widget.id)
          const definition = registry[widget.type]
          // Validation guarantees both exist; the checks keep the types honest.
          if (!layout || !definition) return null
          return (
            <Card
              key={widget.id}
              className="af-widget"
              data-widget-id={widget.id}
              style={gridItemStyle(layout)}
            >
              <WidgetHost widget={widget} definition={definition} />
            </Card>
          )
        })}
      </div>
    </Provider>
  )
}

const EMPTY_BINDINGS: Readonly<Record<string, string>> = {}
const NO_FILTERS: readonly WidgetFilter[] = []
const NO_ROWS: readonly Row[] = []

function useBoundValues(bindings: Readonly<Record<string, string>>): Record<string, VariableValue> {
  return useRuntimeSelector(
    (state) =>
      Object.fromEntries(
        Object.entries(bindings).map(([slot, variableId]) => [
          slot,
          state.variables[variableId] ?? null,
        ]),
      ),
    shallowEqual,
  )
}

/** The current values of the filters' variables, in filter order. */
function useFilterValues(filters: readonly WidgetFilter[]): VariableValue[] {
  return useRuntimeSelector(
    (state) => filters.map((filter) => state.variables[filter.variable] ?? null),
    shallowEqual,
  )
}

/** Connects one widget to the variable store and its dataset. */
function WidgetHost({ widget, definition }: { widget: Widget; definition: RegisteredWidget }) {
  const dispatch = useRuntimeDispatch()
  const reads = widget.reads ?? EMPTY_BINDINGS
  const writes = widget.writes ?? EMPTY_BINDINGS
  const inputs = useBoundValues(reads)
  const outputs = useBoundValues(writes)
  const filters = definition.filterable === true ? (widget.filters ?? NO_FILTERS) : NO_FILTERS
  const filterValues = useFilterValues(filters)

  const datasetId =
    typeof widget.props['dataset'] === 'string' ? widget.props['dataset'] : undefined
  const dataset = useRuntimeSelector((state) =>
    datasetId === undefined ? undefined : state.datasets[datasetId],
  )

  const write = useCallback(
    (slot: string, value: VariableValue) => {
      const variableId = writes[slot]
      if (variableId !== undefined) dispatch(setVariable({ id: variableId, value }))
    },
    [dispatch, writes],
  )

  const allRows = dataset?.status === 'ready' ? dataset.rows : NO_ROWS
  const rows = useMemo(
    () =>
      applyFilters(
        allRows,
        filters.map((filter, index) => ({ ...filter, value: filterValues[index] ?? null })),
      ),
    [allRows, filters, filterValues],
  )

  if (datasetId !== undefined) {
    if (dataset === undefined || dataset.status === 'loading') {
      return <Spinner aria-label={`Loading ${datasetId}`} size={24} />
    }
    if (dataset.status === 'error') {
      return (
        <Callout intent="danger" title={`Could not load dataset "${datasetId}"`}>
          {dataset.error}
        </Callout>
      )
    }
  }

  const { Component } = definition
  return (
    <Component
      props={widget.props}
      rows={rows}
      unfilteredRowCount={allRows.length}
      inputs={inputs}
      outputs={outputs}
      reads={reads}
      write={write}
    />
  )
}
