import { Editor } from '../editor/Editor.tsx'
import { Workspace } from './Workspace.tsx'

/** The app without accounts: only the editor. */
export function App() {
  return <Workspace>{(startup) => <Editor {...startup} />}</Workspace>
}
