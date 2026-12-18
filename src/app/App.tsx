import { useState } from 'react'
import { Provider } from 'react-redux'
import { withCache } from '../data/cache.ts'
import { createCsvLoader } from '../data/csv.ts'
import { Editor } from '../editor/Editor.tsx'
import { EditorServicesContext } from '../editor/services.ts'
import { createEditorStore } from '../editor/store.ts'
import { sampleDocument } from './sampleDocument.ts'

/** One loader for the whole app, so the editor and preview share each fetch. */
const services = { loader: withCache(createCsvLoader()) }

export function App() {
  const [store] = useState(() => createEditorStore(sampleDocument))
  return (
    <Provider store={store}>
      <EditorServicesContext value={services}>
        <Editor />
      </EditorServicesContext>
    </Provider>
  )
}
