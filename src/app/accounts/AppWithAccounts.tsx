import type { ReactNode } from 'react'
import { BrowserRouter, useRoutes } from 'react-router'
import { authRoutes, NotFound } from '../../auth'
import { Workspace } from '../Workspace.tsx'
import { AccountFrame } from './AccountFrame.tsx'
import { EditorPage } from './EditorPage.tsx'

/** The app with accounts: the editor for everyone at `/`, and the account pages next to it. */
export function AppWithAccounts() {
  return (
    <BrowserRouter>
      {/* Outside the routes, so the open app survives a visit to the login page. */}
      <Workspace>{(startup) => <Pages editor={<EditorPage {...startup} />} />}</Workspace>
    </BrowserRouter>
  )
}

function Pages({ editor }: { editor: ReactNode }) {
  return useRoutes([
    { path: '/', element: editor },
    {
      element: <AccountFrame />,
      children: [...authRoutes, { path: '*', element: <NotFound /> }],
    },
  ])
}
