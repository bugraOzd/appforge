import { Button } from '@blueprintjs/core'
import { registry } from '../../runtime/registry.ts'
import { useEditorDispatch } from '../hooks.ts'
import { usePaletteDrag } from '../paletteDrag.ts'
import { addWidget } from '../store.ts'

/**
 * Every registered widget type. Drag one onto the canvas, or press Add to
 * place it below the existing widgets (the keyboard-friendly way).
 */
export function Palette() {
  const dispatch = useEditorDispatch()
  const draggedTypeRef = usePaletteDrag()

  return (
    <nav className="af-panel af-palette" aria-label="Widget palette">
      <h2>Widgets</h2>
      <ul>
        {Object.entries(registry).map(([type, definition]) => (
          <li
            key={type}
            className="af-palette-item"
            draggable
            onDragStart={(event) => {
              draggedTypeRef.current = type
              // Some browsers only start a drag when data is set.
              event.dataTransfer.setData('text/plain', type)
              event.dataTransfer.effectAllowed = 'copy'
            }}
            onDragEnd={() => {
              draggedTypeRef.current = null
            }}
          >
            <span>{definition.label}</span>
            <Button
              size="small"
              icon="plus"
              text="Add"
              aria-label={`Add ${definition.label}`}
              onClick={() => dispatch(addWidget(type))}
            />
          </li>
        ))}
      </ul>
    </nav>
  )
}
