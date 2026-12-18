import { createContext, useContext } from 'react'
import type { DatasetLoader } from '../data/types.ts'

/** Services the editor needs from the app shell. */
export interface EditorServices {
  /** Shared with preview, so a dataset is fetched once. */
  loader: DatasetLoader
}

export const EditorServicesContext = createContext<EditorServices | null>(null)

export function useEditorServices(): EditorServices {
  const services = useContext(EditorServicesContext)
  if (!services) throw new Error('useEditorServices needs an EditorServicesContext provider')
  return services
}
