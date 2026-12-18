import { createContext, useContext, type RefObject } from 'react'

/**
 * The widget type being dragged from the palette, shared with the canvas.
 * A ref, not state: the canvas only needs it inside drag events, and
 * `dataTransfer` data cannot be read during `dragover`, so the canvas could
 * not size the drop preview from the event alone.
 */
export const PaletteDragContext = createContext<RefObject<string | null> | null>(null)

export function usePaletteDrag(): RefObject<string | null> {
  const ref = useContext(PaletteDragContext)
  if (!ref) throw new Error('usePaletteDrag needs a PaletteDragContext provider')
  return ref
}
