import { Button } from '@blueprintjs/core'
import { useMemo } from 'react'
import type { Widget } from '../../schema/index.ts'
import { registry } from '../../runtime/registry.ts'
import type { RegisteredWidget } from '../../runtime/widgetTypes.ts'
import { EmptyState } from '../../runtime/widgets/EmptyState.tsx'
import { useEditorDispatch, useEditorSelector } from '../hooks.ts'
import { widgetDeleted, widgetPropsChanged } from '../store.ts'
import { describeProps } from './describeProps.ts'
import { BindingsSection } from './BindingsSection.tsx'
import { PropertyForm } from './PropertyForm.tsx'
import { slotColumns } from './slotColumns.ts'
import { useDatasetColumns } from './useDatasetColumns.ts'

const NO_BINDINGS: Readonly<Record<string, string>> = {}

/** Settings of the selected widget, generated from its registry schema. */
export function PropertyPanel() {
  const widget = useEditorSelector((state) =>
    state.document.widgets.find((candidate) => candidate.id === state.editor.selectedWidgetId),
  )
  const definition = widget ? registry[widget.type] : undefined

  return (
    <aside className="af-panel af-properties" aria-label="Properties">
      {widget && definition ? (
        <WidgetProperties key={widget.id} widget={widget} definition={definition} />
      ) : (
        <EmptyState
          icon="widget"
          title="No widget selected"
          description="Select a widget on the canvas to edit its settings."
        />
      )}
    </aside>
  )
}

function WidgetProperties({
  widget,
  definition,
}: {
  widget: Widget
  definition: RegisteredWidget
}) {
  const dispatch = useEditorDispatch()
  const datasets = useEditorSelector((state) => state.document.datasets)
  const fields = useMemo(() => describeProps(definition.propsSchema), [definition])

  // Column pickers list the widget's own dataset. A widget without one (such
  // as Detail, which shows a row from a variable) gets every dataset's columns.
  const datasetField = fields.find((field) => field.kind === 'dataset')
  const ownDataset = datasetField ? widget.props[datasetField.key] : undefined
  const columnSource = useMemo(
    () => (datasetField ? datasets.filter((dataset) => dataset.id === ownDataset) : datasets),
    [datasetField, datasets, ownDataset],
  )
  const columns = useDatasetColumns(columnSource)
  const reads = widget.reads ?? NO_BINDINGS

  return (
    <>
      <header className="af-panel-header">
        <h2>{definition.label}</h2>
        <code>{widget.id}</code>
      </header>
      <PropertyForm
        fields={fields}
        value={widget.props}
        datasets={datasets}
        columns={columns}
        reads={reads}
        onChange={(next) => {
          const parsed = definition.propsSchema.safeParse(next)
          if (parsed.success) {
            dispatch(
              widgetPropsChanged({ id: widget.id, props: parsed.data as Record<string, unknown> }),
            )
          }
        }}
      />
      <BindingsSection
        widget={widget}
        definition={definition}
        slotColumns={slotColumns(fields, widget.props, reads, columns)}
      />
      <Button
        intent="danger"
        variant="outlined"
        icon="trash"
        text="Delete widget"
        onClick={() => dispatch(widgetDeleted(widget.id))}
      />
    </>
  )
}
