import { GridLayout, useContainerWidth, type EventCallback, type Layout } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import { GRID_COLUMNS, GRID_GAP, ROW_HEIGHT } from '../../runtime/grid.ts'
import { registry } from '../../runtime/registry.ts'
import { useEditorDispatch, useEditorSelector } from '../hooks.ts'
import { usePaletteDrag } from '../paletteDrag.ts'
import { useDocumentProblems } from '../problems.ts'
import { addWidget, layoutChanged, widgetDeleted, widgetSelected } from '../store.ts'
import { WidgetCard } from './WidgetCard.tsx'

/** The id react-grid-layout gives the drop preview while a palette item hovers. */
const DROPPING_ID = '__dropping-elem__'

// The same cell size and gaps as the runtime's CSS grid, so a card sits
// exactly where the widget will render in preview.
const gridConfig = {
  cols: GRID_COLUMNS,
  rowHeight: ROW_HEIGHT,
  margin: [GRID_GAP, GRID_GAP] as [number, number],
  containerPadding: [0, 0] as [number, number],
}
// Buttons inside a card (such as Delete) are clicked, not dragged.
const dragConfig = { cancel: 'button' }

/** The editing canvas: widgets as cards on a draggable, resizable grid. */
export function Canvas() {
  const dispatch = useEditorDispatch()
  const layout = useEditorSelector((state) => state.document.layout)
  const widgets = useEditorSelector((state) => state.document.widgets)
  const selectedId = useEditorSelector((state) => state.editor.selectedWidgetId)
  const draggedTypeRef = usePaletteDrag()
  const { width, containerRef, mounted } = useContainerWidth()
  const problems = useDocumentProblems()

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
    <section
      ref={containerRef}
      className="af-canvas"
      aria-label="Canvas"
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
          {widgets.map((widget) => {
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
                  onSelect={() => dispatch(widgetSelected(widget.id))}
                  onDelete={() => dispatch(widgetDeleted(widget.id))}
                />
              </div>
            )
          })}
        </GridLayout>
      ) : null}
    </section>
  )
}
