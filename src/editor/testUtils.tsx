import { render } from '@testing-library/react'
import { createRef, type ReactNode } from 'react'
import { Provider } from 'react-redux'
import { createMemoryFileStore, type FileStore } from '../data/fileStore.ts'
import type { DatasetLoader } from '../data/types.ts'
import { fixtureDocument, fixtureRows } from '../runtime/testFixtures.ts'
import type { AppDocument } from '../schema/index.ts'
import { PaletteDragContext } from './paletteDrag.ts'
import type { StorageLike } from './persistence.ts'
import { EditorServicesContext } from './services.ts'
import { createEditorStore } from './store.ts'

interface Options {
  document?: AppDocument
  loader?: DatasetLoader
  /** Autosave target; none by default. */
  storage?: StorageLike | null
  /** Uploaded files; an empty in-memory store by default. */
  fileStore?: FileStore
}

/** Renders editor UI with its own store and a fake dataset loader. */
export function renderWithEditor(
  ui: ReactNode,
  {
    document = fixtureDocument(),
    loader = async () => fixtureRows,
    storage = null,
    fileStore = createMemoryFileStore(),
  }: Options = {},
) {
  const store = createEditorStore(document, { autosave: storage === null ? 'off' : 'on' })
  const result = render(
    <Provider store={store}>
      <EditorServicesContext value={{ loader, fileStore, storage }}>
        <PaletteDragContext value={createRef<string | null>()}>{ui}</PaletteDragContext>
      </EditorServicesContext>
    </Provider>,
  )
  return { store, ...result }
}
