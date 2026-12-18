import { Callout, Card, Spinner } from '@blueprintjs/core'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Provider, shallowEqual } from 'react-redux'
import { createCsvLoader } from '../data/csv.ts'
import type { DatasetLoader } from '../data/types.ts'
import {
  validateDocument,
  type AppDocument,
  type ValidationError,
  type VariableValue,
  type Widget,
} from '../schema/index.ts'
import { GRID_COLUMNS, GRID_GAP, ROW_HEIGHT, gridItemStyle } from './grid.ts'
import { RuntimeContext, useRuntimeDispatch, useRuntimeSelector } from './hooks.ts'
import { registry } from './registry.ts'
import { createRuntimeStore, initializeVariables, loadDataset, setVariable } from './store.ts'
import type { RegisteredWidget } from './widgetTypes.ts'
import './runtime.css'

const defaultLoader = createCsvLoader()

export interface AppRuntimeProps {
  /** The app document. Validated here, so any JSON value is accepted. */
  document: unknown
  /** How datasets are loaded. Read once on mount. Defaults to the CSV loader. */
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
      <ul>
        {errors.map((error, index) => (
          <li key={index}>
            {error.path ? <code>{error.path}</code> : null}
            {error.path ? ': ' : null}
            {error.message}
          </li>
        ))}
      </ul>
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
        {document.widgets.map((widget) => {
          const layout = layoutById.get(widget.id)
          const definition = registry[widget.type]
          // Validation guarantees both exist; the checks keep the types honest.
          if (!layout || !definition) return null
          return (
            <Card key={widget.id} className="af-widget" style={gridItemStyle(layout)}>
              <WidgetHost widget={widget} definition={definition} />
            </Card>
          )
        })}
      </div>
    </Provider>
  )
}

const EMPTY_BINDINGS: Readonly<Record<string, string>> = {}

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

/** Connects one widget to the variable store and its dataset. */
function WidgetHost({ widget, definition }: { widget: Widget; definition: RegisteredWidget }) {
  const dispatch = useRuntimeDispatch()
  const reads = widget.reads ?? EMPTY_BINDINGS
  const writes = widget.writes ?? EMPTY_BINDINGS
  const inputs = useBoundValues(reads)
  const outputs = useBoundValues(writes)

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

  const rows = dataset?.status === 'ready' ? dataset.rows : []
  const { Component } = definition
  return (
    <Component
      props={widget.props}
      rows={rows}
      inputs={inputs}
      outputs={outputs}
      reads={reads}
      write={write}
    />
  )
}
