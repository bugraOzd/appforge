import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTOSAVE_KEY, UNREADABLE_BACKUP_KEY } from '../editor/persistence.ts'
import { createEditorStore } from '../editor/store.ts'
import { registry } from '../runtime/registry.ts'
import { validateDocument } from '../schema/index.ts'
import { App } from './App.tsx'
import { sampleDocument } from './sampleDocument.ts'

const csv = [
  'time,place,mag,depth,magType,latitude,longitude,type',
  '2026-11-18T22:15:24.904Z,"44 km N of Kintinku, Tanzania",4.2,10,mb,-5.48,35.2,earthquake',
  '2026-11-18T23:39:21.280Z,"18 km ENE of Borrego Springs, CA",3.36,11.79,ml,33.3,-116.19,earthquake',
].join('\n')

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(csv)),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const sampleCards = [
  'Filter magTypeFilter',
  'Chart quakesPerDay',
  'Detail quakeDetail',
  'Table quakeTable',
]

describe('sampleDocument', () => {
  it('is a valid document', () => {
    expect(validateDocument(sampleDocument, registry).ok).toBe(true)
  })

  it('is already compact, so the editor shows it exactly as written', () => {
    expect(createEditorStore(sampleDocument).getState().document.layout).toEqual(
      sampleDocument.layout,
    )
  })
})

describe('App', () => {
  it('opens the sample app in the editor and previews it with the sample dataset', async () => {
    const fetchMock = vi.fn(async () => new Response(csv))
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)

    expect(screen.getByRole('heading', { level: 1, name: 'AppForge' })).toBeInTheDocument()
    for (const name of [
      'Filter magTypeFilter',
      'Chart quakesPerDay',
      'Detail quakeDetail',
      'Table quakeTable',
    ]) {
      expect(screen.getByRole('group', { name })).toBeInTheDocument()
    }

    fireEvent.click(screen.getByRole('radio', { name: 'Preview' }))
    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(fetchMock).toHaveBeenCalledWith('/data/earthquakes.csv')
    expect(screen.getByRole('combobox', { name: 'magType' })).toBeInTheDocument()
    expect(screen.getByRole('figure', { name: 'Count per day of time' })).toBeInTheDocument()
  })
})

describe('autosave', () => {
  it('restores the work after a reload', async () => {
    const first = render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete quakeDetail' }))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Saved in this browser'),
    )
    expect(localStorage.getItem(AUTOSAVE_KEY)).not.toContain('quakeDetail')
    first.unmount()

    render(<App />)
    expect(screen.getByRole('group', { name: 'Table quakeTable' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Detail quakeDetail' })).not.toBeInTheDocument()
    expect(screen.queryByText('Your saved app could not be opened')).not.toBeInTheDocument()
  })

  it('opens the sample app, explains, and keeps a copy when the saved data is corrupt', async () => {
    localStorage.setItem(AUTOSAVE_KEY, '{"savedAt": "x", "document": {"version": 1, "widgets": 5}}')
    render(<App />)

    expect(screen.getByText('Your saved app could not be opened')).toBeInTheDocument()
    expect(screen.getByText(/The document: "datasets" is missing\./)).toBeInTheDocument()
    for (const name of sampleCards) expect(screen.getByRole('group', { name })).toBeInTheDocument()
    expect(localStorage.getItem(UNREADABLE_BACKUP_KEY)).toBe(
      '{"savedAt": "x", "document": {"version": 1, "widgets": 5}}',
    )

    // Autosave goes on in the normal key; the copy stays as it was.
    fireEvent.click(screen.getByRole('button', { name: 'Delete quakeDetail' }))
    await waitFor(() => expect(localStorage.getItem(AUTOSAVE_KEY)).toContain('"quakeTable"'))
    expect(localStorage.getItem(UNREADABLE_BACKUP_KEY)).toContain('"widgets": 5')

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('Your saved app could not be opened')).not.toBeInTheDocument()
  })

  it('works without storage and says autosave is off', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    render(<App />)
    expect(screen.getByText('Autosave is off')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Autosave off')
    for (const name of sampleCards) expect(screen.getByRole('group', { name })).toBeInTheDocument()
  })
})
