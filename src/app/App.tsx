import { AppRuntime } from '../runtime/AppRuntime.tsx'
import { sampleDocument } from './sampleDocument.ts'

export function App() {
  return (
    <main className="app-shell">
      <header className="app-header">
        <h1>AppForge</h1>
        <p>Earthquake explorer, rendered by the runtime from a hard-coded app document.</p>
      </header>
      <AppRuntime document={sampleDocument} />
    </main>
  )
}
