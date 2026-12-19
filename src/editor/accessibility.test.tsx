import { fireEvent, screen } from '@testing-library/react'
import axe from 'axe-core'
import { describe, expect, it } from 'vitest'
import { Editor } from './Editor.tsx'
import { renderWithEditor } from './testUtils.tsx'

/**
 * Runs axe on the page and returns its violations as readable lines.
 * jsdom does not lay out or paint, so rules that need rendering (colour
 * contrast) cannot run here; everything else (names, labels, roles, ARIA
 * attributes, landmarks) can.
 */
async function violations(): Promise<string[]> {
  const result = await axe.run(document.body, {
    rules: { 'color-contrast': { enabled: false } },
  })
  return result.violations.flatMap((violation) =>
    violation.nodes.map((node) => `${violation.id}: ${node.target.join(' ')}`),
  )
}

describe('Accessibility (axe)', () => {
  it('finds no violations in the editor with nothing selected', async () => {
    renderWithEditor(<Editor />)
    expect(screen.getByText('No widget selected')).toBeInTheDocument()
    expect(await violations()).toEqual([])
  })

  it('finds no violations in the editor with a widget selected', async () => {
    renderWithEditor(<Editor />)
    fireEvent.click(screen.getByRole('group', { name: 'Table table' }))
    await screen.findByRole('checkbox', { name: 'place' })
    expect(await violations()).toEqual([])
  })

  it('finds no violations in data mode, on both tabs', async () => {
    renderWithEditor(<Editor />)
    fireEvent.click(screen.getByRole('radio', { name: 'Data' }))
    await screen.findByRole('table')
    expect(await violations()).toEqual([])
    fireEvent.click(screen.getByRole('tab', { name: 'Column summary' }))
    await screen.findByRole('region', { name: 'Column summary' })
    expect(await violations()).toEqual([])
  })

  it('finds no violations in preview', async () => {
    renderWithEditor(<Editor />)
    fireEvent.click(screen.getByRole('radio', { name: 'Preview' }))
    await screen.findByRole('table')
    expect(await violations()).toEqual([])
  })

  it('starts with a skip link to the canvas, or to the app in preview', () => {
    renderWithEditor(<Editor />)
    const link = screen.getByRole('link', { name: 'Skip to canvas' })
    expect(document.querySelector(link.getAttribute('href') ?? '')).toBe(
      screen.getByRole('region', { name: 'Canvas' }),
    )
    expect(screen.getByRole('radiogroup', { name: 'Mode' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: 'Preview' }))
    const toApp = screen.getByRole('link', { name: 'Skip to app' })
    expect(document.querySelector(toApp.getAttribute('href') ?? '')).toBe(
      screen.getByRole('main', { name: 'Preview' }),
    )
  })
})
