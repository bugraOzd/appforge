import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

afterEach(() => {
  vi.unstubAllGlobals()
})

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
