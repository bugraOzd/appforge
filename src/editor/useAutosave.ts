import { useEffect, useRef } from 'react'
import { useEditorDispatch, useEditorSelector } from './hooks.ts'
import { saveDocument } from './persistence.ts'
import { useEditorServices } from './services.ts'
import { saveStatusChanged } from './store.ts'

/** How long the document must stay unchanged before it is written. */
export const AUTOSAVE_DELAY_MS = 500

/**
 * Saves the document to browser storage shortly after it stops changing, and
 * right away when the page is being closed. Does nothing while autosave is off.
 */
export function useAutosave() {
  const dispatch = useEditorDispatch()
  const { storage } = useEditorServices()
  const document = useEditorSelector((state) => state.document)
  const off = useEditorSelector((state) => state.editor.save.status === 'off')
  // The document that was loaded or last saved; it needs no saving.
  const savedRef = useRef(document)

  useEffect(() => {
    if (off || storage === null || document === savedRef.current) return
    dispatch(saveStatusChanged({ status: 'pending' }))

    const save = () => {
      if (document === savedRef.current) return
      const result = saveDocument(storage, document)
      savedRef.current = document
      dispatch(
        saveStatusChanged(
          result.ok ? { status: 'saved' } : { status: 'error', reason: result.reason },
        ),
      )
    }
    const timer = window.setTimeout(save, AUTOSAVE_DELAY_MS)
    window.addEventListener('pagehide', save)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', save)
    }
  }, [dispatch, document, off, storage])
}
