import { render } from '@testing-library/react'
import { createRef, type ReactNode } from 'react'
import { vi } from 'vitest'
import { Provider } from 'react-redux'
import { createMemoryFileStore, type FileStore } from '../data/fileStore.ts'
import type { PdfReader } from '../data/pdf/readPdf.ts'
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
  /** Reads PDFs; by default it fails, as pdf.js does not run in jsdom. */
  readPdf?: PdfReader
}

const noPdfReader: PdfReader = async () => {
  throw new Error('No PDF reader in this test')
}

/** Renders editor UI with its own store and a fake dataset loader. */
export function renderWithEditor(
  ui: ReactNode,
  {
    document = fixtureDocument(),
    loader = async () => fixtureRows,
    storage = null,
    fileStore = createMemoryFileStore(),
    readPdf = noPdfReader,
  }: Options = {},
) {
  const store = createEditorStore(document, { autosave: storage === null ? 'off' : 'on' })
  const result = render(
    <Provider store={store}>
      <EditorServicesContext value={{ loader, fileStore, storage, readPdf }}>
        <PaletteDragContext value={createRef<string | null>()}>{ui}</PaletteDragContext>
      </EditorServicesContext>
    </Provider>,
  )
  return { store, ...result }
}

/**
 * Catches browser downloads (jsdom cannot save files): each started
 * download is recorded with its file name and contents.
 */
export function captureDownloads(): { name: string; blob: Blob }[] {
  const downloads: { name: string; blob: Blob }[] = []
  let pending: Blob | undefined
  URL.createObjectURL = vi.fn((blob: Blob) => {
    pending = blob
    return 'blob:download'
  })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    if (pending) downloads.push({ name: this.download, blob: pending })
    pending = undefined
  })
  return downloads
}
