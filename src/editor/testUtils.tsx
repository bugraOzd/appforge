import { render } from '@testing-library/react'
import { createRef, type ReactNode } from 'react'
import { Provider } from 'react-redux'
import type { DatasetLoader } from '../data/types.ts'
import { fixtureDocument, fixtureRows } from '../runtime/testFixtures.ts'
import type { AppDocument } from '../schema/index.ts'
import { PaletteDragContext } from './paletteDrag.ts'
import { EditorServicesContext } from './services.ts'
import { createEditorStore } from './store.ts'

interface Options {
  document?: AppDocument
  loader?: DatasetLoader
}

/** Renders editor UI with its own store and a fake dataset loader. */
export function renderWithEditor(
  ui: ReactNode,
  { document = fixtureDocument(), loader = async () => fixtureRows }: Options = {},
) {
  const store = createEditorStore(document)
  const result = render(
    <Provider store={store}>
      <EditorServicesContext value={{ loader }}>
        <PaletteDragContext value={createRef<string | null>()}>{ui}</PaletteDragContext>
      </EditorServicesContext>
    </Provider>,
  )
  return { store, ...result }
}
