import { useState } from 'react'
import { Provider } from 'react-redux'
import { withCache } from '../data/cache.ts'
import { createCsvLoader } from '../data/csv.ts'
import { Editor } from '../editor/Editor.tsx'
import { getStorage, loadSavedDocument } from '../editor/persistence.ts'
import { EditorServicesContext, type EditorServices } from '../editor/services.ts'
import { createEditorStore } from '../editor/store.ts'
import { sampleDocument } from './sampleDocument.ts'

/** One loader for the whole app, so the editor and preview share each fetch. */
const loader = withCache(createCsvLoader())

/**
 * Opens the autosaved app, or the sample app on the first visit or when the
 * saved data cannot be used (the editor then explains why).
 */
function start() {
  const storage = getStorage()
  const loaded = loadSavedDocument(storage, sampleDocument)
  const services: EditorServices = { loader, storage: loaded.autosave === 'on' ? storage : null }
  const store = createEditorStore(loaded.document, { autosave: loaded.autosave })
  return { services, store, notice: loaded.notice }
}

export function App() {
  const [{ services, store, notice }] = useState(start)
  return (
    <Provider store={store}>
      <EditorServicesContext value={services}>
        <Editor startupNotice={notice} />
      </EditorServicesContext>
    </Provider>
  )
}
