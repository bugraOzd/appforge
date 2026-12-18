import { useEffect, useState, type RefObject, type UIEvent } from 'react'
import { FALLBACK_VIEWPORT_HEIGHT, TABLE_ROW_HEIGHT } from './virtualRows.ts'

/**
 * Tracks a scroll area for virtual rows: which row is at the top and how tall
 * the area is. The top row is stored instead of the pixel offset, so
 * scrolling re-renders only when the rendered window actually moves.
 */
export function useScrollViewport(ref: RefObject<HTMLElement | null>) {
  const [firstVisibleRow, setFirstVisibleRow] = useState(0)
  const [height, setHeight] = useState(FALLBACK_VIEWPORT_HEIGHT)

  useEffect(() => {
    const element = ref.current
    // jsdom has no ResizeObserver (and no layout); keep the fallback height there.
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (element.clientHeight > 0) setHeight(element.clientHeight)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])

  const onScroll = (event: UIEvent<HTMLElement>) =>
    setFirstVisibleRow(Math.floor(event.currentTarget.scrollTop / TABLE_ROW_HEIGHT))

  /**
   * Scrolls the area and moves the rendered window in the same render, instead
   * of waiting for the browser's scroll event, so a row scrolled to by the
   * keyboard exists in time to be focused.
   */
  const scrollTo = (top: number) => {
    if (ref.current) ref.current.scrollTop = top
    setFirstVisibleRow(Math.floor(top / TABLE_ROW_HEIGHT))
  }

  return { firstVisibleRow, height, onScroll, scrollTo }
}
