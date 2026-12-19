import { useEffect, useId, useRef, useState } from 'react'
import { GridLayout, useContainerWidth, type EventCallback, type Layout } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import { GRID_COLUMNS, GRID_GAP, ROW_HEIGHT, inReadingOrder } from '../../runtime/grid.ts'
import { registry } from '../../runtime/registry.ts'
import type { LayoutItem } from '../../schema/index.ts'
import { useEditorDispatch, useEditorSelector } from '../hooks.ts'
import { usePaletteDrag } from '../paletteDrag.ts'
import { useDocumentProblems } from '../problems.ts'
import { dropAreaHeight, type ArrowKey } from '../layout.ts'
import { addWidget, layoutChanged, nudgeWidget, widgetDeleted, widgetSelected } from '../store.ts'
import { WidgetCard } from './WidgetCard.tsx'

/** The id react-grid-layout gives the drop preview while a palette item hovers. */
const DROPPING_ID = '__dropping-elem__'

/** What to focus after the next render: a card, or the canvas when no card is left. */
type FocusRequest = { widgetId: string } | 'canvas'

// The same cell size and gaps as the runtime's CSS grid, so a card sits
// exactly where the widget will render in preview.
const gridConfig = {
  cols: GRID_COLUMNS,
  rowHeight: ROW_HEIGHT,
  margin: [GRID_GAP, GRID_GAP] as [number, number],
  containerPadding: [0, 0] as [number, number],
}
// Free rows kept below the widgets, so the tallest widget can be dropped there.
const DROP_ROOM_ROWS = Math.max(
  ...Object.values(registry).map((definition) => definition.defaultSize.h),
)
// Buttons inside a card (such as Delete) are clicked, not dragged.
const dragConfig = { cancel: 'button' }

/** What a screen reader hears after an arrow key moved or resized a widget. */
function describeNudge(name: string, item: LayoutItem | null, resize: boolean): string {
  if (!item) return `${name} cannot ${resize ? 'change size' : 'move'} further that way.`
  return resize
    ? `${name} is now ${item.w} columns wide and ${item.h} rows high.`
    : `${name} moved to column ${item.x + 1}, row ${item.y + 1}.`
}

/**
 * The editing canvas: widgets as cards on a draggable, resizable grid.
 * Keyboard users move a focused card with the arrow keys and resize it with
 * Shift and the arrow keys. Cards are in reading order, so Tab follows the
 * layout on screen.
 */
export function Canvas() {
  const dispatch = useEditorDispatch()
  const layout = useEditorSelector((state) => state.document.layout)
  const widgets = useEditorSelector((state) => state.document.widgets)
  const selectedId = useEditorSelector((state) => state.editor.selectedWidgetId)
  const draggedTypeRef = usePaletteDrag()
  const { width, containerRef, mounted } = useContainerWidth()
  const problems = useDocumentProblems()
  const keyboardHintId = useId()
  const [announcement, setAnnouncement] = useState('')
  // Moving a card reorders the DOM and deleting one removes the focused
  // element, so focus is restored after the render.
  const focusRequestRef = useRef<FocusRequest | null>(null)
  const ordered = inReadingOrder(widgets, (widget) => layout.find((item) => item.i === widget.id))

  useEffect(() => {
    const request = focusRequestRef.current
    const container = containerRef.current
    if (request === null || !container) return
    focusRequestRef.current = null
    const target =
      request === 'canvas'
        ? container
        : container.querySelector<HTMLElement>(`[data-widget-id="${CSS.escape(request.widgetId)}"]`)
    if (target && target !== document.activeElement) target.focus()
  })

  const nudge = (id: string, name: string, key: ArrowKey, resize: boolean) => {
    const item = dispatch(nudgeWidget(id, key, resize))
    focusRequestRef.current = { widgetId: id }
    setAnnouncement(describeNudge(name, item, resize))
  }

  const remove = (id: string) => {
    // Focus the next card in reading order, else the previous one, else the canvas.
    const index = ordered.findIndex((widget) => widget.id === id)
    const neighbour = ordered[index + 1] ?? ordered[index - 1]
    focusRequestRef.current = neighbour ? { widgetId: neighbour.id } : 'canvas'
    dispatch(widgetDeleted(id))
  }

  // Called once when a move or resize ends, not on every pixel.
  const commitLayout: EventCallback = (next: Layout) => {
    dispatch(layoutChanged(next.filter((item) => item.i !== DROPPING_ID)))
  }

  const dropConfig = {
    enabled: true,
    // Size the drop preview like the widget being dragged; refuse other drags.
    onDragOver: () => {
      const type = draggedTypeRef.current
      return type !== null && registry[type] ? registry[type].defaultSize : false
    },
  }

  return (
    <>
      <section
        ref={containerRef}
        id="af-canvas"
        className="af-canvas"
        aria-label="Canvas"
        tabIndex={-1}
        onClick={(event) => {
          if (!(event.target as HTMLElement).closest('.af-card')) dispatch(widgetSelected(null))
        }}
      >
        {widgets.length === 0 ? (
          <p className="af-canvas-empty">
            Drag a widget here from the palette, or use its Add button.
          </p>
        ) : null}
        {mounted ? (
          <GridLayout
            width={width}
            style={{ minHeight: dropAreaHeight(layout, DROP_ROOM_ROWS) }}
            layout={layout}
            gridConfig={gridConfig}
            dragConfig={dragConfig}
            dropConfig={dropConfig}
            onDragStop={commitLayout}
            onResizeStop={commitLayout}
            onDrop={(_layout, item) => {
              const type = draggedTypeRef.current
              draggedTypeRef.current = null
              if (item && type !== null) dispatch(addWidget(type, { x: item.x, y: item.y }))
            }}
          >
            {ordered.map((widget) => {
              const definition = registry[widget.type]
              if (!definition) return null
              return (
                <div key={widget.id}>
                  <WidgetCard
                    widget={widget}
                    definition={definition}
                    selected={widget.id === selectedId}
                    problems={problems
                      .filter((problem) => problem.widgetId === widget.id)
                      .map((problem) => problem.message)}
                    keyboardHintId={keyboardHintId}
                    onSelect={() => dispatch(widgetSelected(widget.id))}
                    onDelete={() => remove(widget.id)}
                    onArrowKey={(key, resize) =>
                      nudge(widget.id, `${definition.label} ${widget.id}`, key, resize)
                    }
                  />
                </div>
              )
            })}
          </GridLayout>
        ) : null}
      </section>
      <p id={keyboardHintId} className="af-canvas-hint">
        Keyboard: Tab to a widget, then use the arrow keys to move it, Shift + arrow keys to resize
        it, Enter to select it and Delete to remove it.
      </p>
      <div className="af-visually-hidden" role="status">
        {announcement}
      </div>
    </>
  )
}
