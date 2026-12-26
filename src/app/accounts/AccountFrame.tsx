import { useEffect, useRef } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { useSession } from '../../auth'
import { AccountMenu } from './AccountMenu.tsx'
import './accounts.css'

/** The frame around the account pages, with the way back to the editor. */
export function AccountFrame() {
  const { user } = useSession()
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)

  // Otherwise keyboard and screen reader users stay at a link that is gone.
  useEffect(() => {
    mainRef.current?.focus()
  }, [pathname])

  return (
    <div className="af-account-frame">
      <header className="af-account-header">
        <Link className="af-account-back" to="/">
          ← Back to the editor
        </Link>
        {user ? <AccountMenu /> : null}
      </header>
      <main ref={mainRef} className="af-account-main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  )
}
