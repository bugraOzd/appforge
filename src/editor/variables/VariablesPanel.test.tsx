import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { fixtureDocument } from '../../runtime/testFixtures.ts'
import { emptyDocument } from '../store.ts'
import { renderWithEditor } from '../testUtils.tsx'
import { VariablesPanel } from './VariablesPanel.tsx'

describe('VariablesPanel', () => {
  it('lists variables with their type and how many widgets use them', () => {
    renderWithEditor(<VariablesPanel />)
    const items = within(screen.getByRole('region', { name: 'Variables' })).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'magTypetextused by 3 widgets',
      'selectedQuakerowused by 2 widgets',
    ])
  })

  it('says how to create one when there are none', () => {
    renderWithEditor(<VariablesPanel />, { document: emptyDocument([]) })
    expect(screen.getByText(/None yet/)).toBeInTheDocument()
  })

  it('deletes an unused variable right away', () => {
    const document = fixtureDocument()
    document.variables.push({ id: 'spare', type: 'string', default: null })
    const { store } = renderWithEditor(<VariablesPanel />, { document })
    expect(screen.getByText('unused')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete variable spare' }))
    expect(store.getState().document.variables.map((variable) => variable.id)).toEqual([
      'magType',
      'selectedQuake',
    ])
  })

  it('asks before deleting a variable in use, then disconnects it', async () => {
    const { store } = renderWithEditor(<VariablesPanel />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete variable selectedQuake' }))
    expect(
      await screen.findByText('Disconnect "selectedQuake" from 2 widgets and delete it?'),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(store.getState().document.variables).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: 'Delete variable selectedQuake' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    const { document } = store.getState()
    expect(document.variables.map((variable) => variable.id)).toEqual(['magType'])
    expect(document.widgets.find((widget) => widget.id === 'detail')).not.toHaveProperty('reads')
  })
})
