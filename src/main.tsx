import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@blueprintjs/core/lib/css/blueprint.css'
import { App } from './app/App.tsx'
import './index.css'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root element #root not found in index.html')
}

let app = <App />
// The build replaces this condition. When it is false, the import is removed,
// and with it the router, the account pages and every request to the API.
if (import.meta.env.VITE_ACCOUNTS === 'true') {
  const { AppWithAccounts, startSession } = await import('./app/accounts/index.ts')
  // Does not wait for the API: the editor opens in any case.
  startSession()
  app = <AppWithAccounts />
}

createRoot(rootElement).render(<StrictMode>{app}</StrictMode>)
