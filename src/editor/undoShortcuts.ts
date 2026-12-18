import { useEffect } from 'react'
import { redo, undo } from './history.ts'
import { useEditorDispatch } from './hooks.ts'

export type UndoCommand = 'undo' | 'redo'

interface KeyLike {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/** Ctrl/Cmd+Z undoes; Ctrl/Cmd+Shift+Z and Ctrl+Y redo. */
export function undoCommand(event: KeyLike): UndoCommand | null {
  if (event.altKey || !(event.ctrlKey || event.metaKey)) return null
  const key = event.key.toLowerCase()
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo'
  if (key === 'y' && event.ctrlKey && !event.shiftKey) return 'redo'
  return null
}

const NON_TEXT_INPUTS = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file'])

/** Fields that have their own undo, which the editor's shortcut must not take over. */
export function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(target.type)
  return (
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable === true
  )
}

/** Listens for the undo and redo shortcuts on the whole page while `enabled`. */
export function useUndoShortcuts(enabled: boolean) {
  const dispatch = useEditorDispatch()
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTextField(event.target)) return
      const command = undoCommand(event)
      if (command === null) return
      event.preventDefault()
      dispatch(command === 'undo' ? undo() : redo())
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dispatch, enabled])
}

/** "⌘Z" on Apple devices, "Ctrl+Z" elsewhere, for tooltips. */
export function shortcutLabel(command: UndoCommand): string {
  const apple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)
  if (command === 'undo') return apple ? '⌘Z' : 'Ctrl+Z'
  return apple ? '⇧⌘Z' : 'Ctrl+Shift+Z'
}
