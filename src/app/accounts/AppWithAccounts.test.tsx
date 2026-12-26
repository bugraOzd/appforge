import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DONE, fakeApi, logInAs, UNAUTHORIZED, userWith } from '../../auth/testing'
import { AUTOSAVE_KEY } from '../../editor/persistence.ts'
import { AppWithAccounts } from './AppWithAccounts.tsx'

const noProviders = { 'GET /api/auth/providers': { status: 200, body: { providers: [] } } }

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
  document.title = 'Another page'
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function openAs(user: Parameters<typeof logInAs>[0]) {
  await act(() => logInAs(user))
  fakeApi(noProviders)
  render(<AppWithAccounts />)
}

const pick = async (item: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Account of Ada' }))
  fireEvent.click(await screen.findByRole('menuitem', { name: item }))
}

describe('AppWithAccounts', () => {
  it('keeps the open app, its undo history and unsaved changes on the way to the login and back', async () => {
    await openAs(null)
    expect(document.title).not.toBe('Another page')
    fireEvent.click(screen.getByRole('button', { name: 'Delete quakeDetail' }))
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBeNull()

    fireEvent.click(screen.getByRole('link', { name: 'Log in' }))
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(document.title).toMatch(/^Log in/)
    expect(localStorage.getItem(AUTOSAVE_KEY)).toContain('"quakeTable"')
    expect(localStorage.getItem(AUTOSAVE_KEY)).not.toContain('"quakeDetail"')

    fireEvent.click(screen.getByRole('link', { name: /Back to the editor/ }))
    expect(document.title).not.toMatch(/^Log in/)
    expect(screen.queryByRole('group', { name: 'Detail quakeDetail' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByRole('group', { name: 'Detail quakeDetail' })).toBeInTheDocument()
  })

  it('shows a notice about the saved app only until it is dismissed', async () => {
    localStorage.setItem(AUTOSAVE_KEY, 'not JSON')
    await openAs(null)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    fireEvent.click(screen.getByRole('link', { name: 'Log in' }))
    fireEvent.click(screen.getByRole('link', { name: /Back to the editor/ }))
    expect(screen.queryByText('Your saved app could not be opened')).not.toBeInTheDocument()
  })

  it('opens the profile and says when a logout did not work', async () => {
    await openAs(userWith([]))
    await pick('Profile')
    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: /Back to the editor/ }))

    fakeApi({ 'POST /api/auth/logout': 'offline' })
    await pick('Log out')
    expect(await screen.findByText(/You are still logged in/)).toBeInTheDocument()

    fakeApi({ 'POST /api/auth/logout': DONE, 'GET /api/auth/me': UNAUTHORIZED })
    await pick('Log out')
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument()
    expect(screen.getByRole('main', { name: 'Editor' })).toBeInTheDocument()
  })

  it('answers an unknown address with a way back', async () => {
    window.history.replaceState(null, '', '/nowhere')
    await openAs(null)
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})
