import { Button, Classes, Menu, MenuDivider, MenuItem, Popover } from '@blueprintjs/core'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { errorMessage, session, useSession } from '../../auth'
import './accounts.css'

/** A link to the login for guests, and a menu with the profile and the logout for users. */
export function AccountMenu() {
  const { user, unavailable } = useSession()
  const navigate = useNavigate()
  const [logoutError, setLogoutError] = useState('')

  // Not known yet. The editor is usable meanwhile.
  if (user === undefined && !unavailable) return null
  if (!user) {
    // Also when the API cannot be reached: the login page says so and can try again.
    return (
      <Link className={`${Classes.BUTTON} ${Classes.MINIMAL} af-account-button`} to="/login">
        Log in
      </Link>
    )
  }

  const logout = async () => {
    setLogoutError('')
    try {
      await session.logout()
    } catch (error) {
      setLogoutError(errorMessage(error))
    }
  }

  return (
    <>
      <Popover
        placement="bottom-end"
        content={
          <Menu>
            <MenuDivider title={user.email} />
            <MenuItem icon="user" text="Profile" onClick={() => void navigate('/profile')} />
            <MenuItem icon="log-out" text="Log out" onClick={() => void logout()} />
          </Menu>
        }
      >
        <Button
          className="af-account-button"
          variant="minimal"
          icon="user"
          endIcon="caret-down"
          aria-label={`Account of ${user.displayName}`}
          text={<span className="af-account-name">{user.displayName}</span>}
        />
      </Popover>
      <span className="af-account-error" role="alert">
        {logoutError && `You are still logged in. ${logoutError}`}
      </span>
    </>
  )
}
