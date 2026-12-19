import { createContext, useContext } from 'react'
import type { FileStore } from '../data/fileStore.ts'
import type { PdfReader } from '../data/pdf/readPdf.ts'
import type { DatasetLoader } from '../data/types.ts'
import type { StorageLike } from './persistence.ts'

/** Services the editor needs from the app shell. */
export interface EditorServices {
  /** Shared with preview, so a dataset is fetched once. */
  loader: DatasetLoader
  /** Where uploaded and pasted files are kept; the loader reads `file` sources from it. */
  fileStore: FileStore
  /** Where autosave writes, or null for no autosave (storage unavailable, or tests). */
  storage: StorageLike | null
  /** Reads the text of a PDF on this device, for converting it to a table. */
  readPdf: PdfReader
}

export const EditorServicesContext = createContext<EditorServices | null>(null)

export function useEditorServices(): EditorServices {
  const services = useContext(EditorServicesContext)
  if (!services) throw new Error('useEditorServices needs an EditorServicesContext provider')
  return services
}
