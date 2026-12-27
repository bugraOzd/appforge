import { useState, type ReactNode } from 'react'
import { Provider } from 'react-redux'
import { referencedFileIds } from '../data/file.ts'
import { createBrowserFileStore, pruneFiles } from '../data/fileStore.ts'
import { createDefaultLoader } from '../data/loader.ts'
import { readPdf } from '../data/pdf/readPdf.ts'
import { getStorage, loadSavedDocument, type StartupNotice } from '../editor/persistence.ts'
import { EditorServicesContext, type EditorServices } from '../editor/services.ts'
import { createEditorStore } from '../editor/store.ts'
import { sampleDocument } from './sampleDocument.ts'

/** Uploaded and pasted files, kept in this browser. */
const fileStore = createBrowserFileStore()
/** One loader for the whole app, so the editor and preview share each fetch. */
const loader = createDefaultLoader(fileStore)

/**
 * Opens the autosaved app, or the sample app on the first visit or when the
 * saved data cannot be used (the editor then explains why).
 */
function start() {
  const storage = getStorage()
  const loaded = loadSavedDocument(storage, sampleDocument)
  // Only when the saved app really opened: an unreadable saved copy may still
  // refer to files, and the sample app that replaced it refers to none.
  if (loaded.autosave === 'on' && loaded.notice === null) {
    void pruneFiles(fileStore, referencedFileIds(loaded.document.datasets))
  }
  const services: EditorServices = {
    loader,
    fileStore,
    storage: loaded.autosave === 'on' ? storage : null,
    readPdf,
  }
  const store = createEditorStore(loaded.document, { autosave: loaded.autosave })
  return { services, store, notice: loaded.notice }
}

/** What the editor has to show about the start, until the user dismisses it. */
interface StartupProps {
  startupNotice: StartupNotice | null
  onDismissNotice: () => void
}

/**
 * Holds the open app: its document, undo history and files. It stays mounted
 * while another page, such as the login, takes the place of the editor, so
 * nothing is lost on the way there and back.
 */
export function Workspace({ children }: { children: (startup: StartupProps) => ReactNode }) {
  const [{ services, store, notice }] = useState(start)
  const [startupNotice, setStartupNotice] = useState(notice)
  return (
    <Provider store={store}>
      <EditorServicesContext value={services}>
        {children({ startupNotice, onDismissNotice: () => setStartupNotice(null) })}
      </EditorServicesContext>
    </Provider>
  )
}
