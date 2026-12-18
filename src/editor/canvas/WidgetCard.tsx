import { Button } from '@blueprintjs/core'
import { useMemo, type KeyboardEvent } from 'react'
import type { Widget } from '../../schema/index.ts'
import type { RegisteredWidget } from '../../runtime/widgetTypes.ts'
import { describeProps } from '../properties/describeProps.ts'
import { summarizeWidget } from './summary.ts'

interface WidgetCardProps {
  widget: Widget
  definition: RegisteredWidget
  selected: boolean
  onSelect: () => void
  onDelete: () => void
}

/** A widget's placeholder on the canvas: its type, id and a summary of its settings. */
export function WidgetCard({ widget, definition, selected, onSelect, onDelete }: WidgetCardProps) {
  const lines = useMemo(
    () => summarizeWidget(widget, describeProps(definition.propsSchema)),
    [widget, definition],
  )

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect()
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      onDelete()
    }
  }

  return (
    <div
      className={selected ? 'af-card af-card-selected' : 'af-card'}
      role="group"
      aria-label={`${definition.label} ${widget.id}`}
      aria-current={selected ? 'true' : undefined}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={handleKeyDown}
    >
      <header className="af-card-header">
        <strong>{definition.label}</strong>
        <code>{widget.id}</code>
        <Button
          className="af-card-delete"
          variant="minimal"
          size="small"
          icon="cross"
          aria-label={`Delete ${widget.id}`}
          onClick={(event) => {
            event.stopPropagation()
            onDelete()
          }}
        />
      </header>
      <ul className="af-card-summary">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  )
}
