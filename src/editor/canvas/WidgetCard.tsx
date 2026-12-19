import { Button, Icon } from '@blueprintjs/core'
import { useId, useMemo, type KeyboardEvent } from 'react'
import type { Widget } from '../../schema/index.ts'
import type { RegisteredWidget } from '../../runtime/widgetTypes.ts'
import { isArrowKey, type ArrowKey } from '../layout.ts'
import { describeProps } from '../properties/describeProps.ts'
import { summarizeWidget } from './summary.ts'

interface WidgetCardProps {
  widget: Widget
  definition: RegisteredWidget
  selected: boolean
  /** Validation problems of this widget, in plain language. */
  problems: readonly string[]
  /** Id of the element that explains the keyboard controls. */
  keyboardHintId: string
  onSelect: () => void
  onDelete: () => void
  /** An arrow key: move the widget, or resize it with `resize`. */
  onArrowKey: (key: ArrowKey, resize: boolean) => void
}

/** A widget's placeholder on the canvas: its type, id and a summary of its settings. */
export function WidgetCard({
  widget,
  definition,
  selected,
  problems,
  keyboardHintId,
  onSelect,
  onDelete,
  onArrowKey,
}: WidgetCardProps) {
  const problemsId = useId()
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
    } else if (isArrowKey(event.key) && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      onArrowKey(event.key, event.shiftKey)
    }
  }

  return (
    <div
      className={selected ? 'af-card af-card-selected' : 'af-card'}
      role="group"
      aria-label={`${definition.label} ${widget.id}`}
      aria-current={selected ? 'true' : undefined}
      aria-describedby={problems.length > 0 ? `${problemsId} ${keyboardHintId}` : keyboardHintId}
      data-widget-id={widget.id}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={handleKeyDown}
    >
      <header className="af-card-header">
        {problems.length > 0 ? (
          <Icon icon="warning-sign" intent="warning" title="This widget has problems" />
        ) : null}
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
      {problems.length > 0 ? (
        <span id={problemsId} className="af-visually-hidden">
          {problems.join(' ')}
        </span>
      ) : null}
      <ul className="af-card-summary">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  )
}
