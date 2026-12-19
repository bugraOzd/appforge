import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Editor } from './Editor.tsx'
import { renderWithEditor } from './testUtils.tsx'

const properties = () => screen.getByRole('complementary', { name: 'Properties' })

function choose(select: HTMLElement, value: string) {
  fireEvent.change(select, { target: { value } })
}

/** Picks "New variable…" for a slot and creates it under `name`. */
function createVariable(slotLabel: string, name: string) {
  choose(within(properties()).getByRole('combobox', { name: slotLabel }), '\u0000new')
  const input = within(properties()).getByRole('textbox', { name: /^New .* variable for/ })
  fireEvent.change(input, { target: { value: name } })
  fireEvent.click(within(properties()).getByRole('button', { name: 'Create' }))
}

async function check(...columns: string[]) {
  for (const column of columns) {
    fireEvent.click(await within(properties()).findByRole('checkbox', { name: column }))
  }
}

describe('building the earthquake explorer from an empty canvas', () => {
  it('works with the UI alone', async () => {
    const { store } = renderWithEditor(<Editor />)

    fireEvent.click(screen.getByRole('button', { name: 'New app' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Start new app' }))

    // Filter on magType, writing a new variable that gets the same name.
    fireEvent.click(screen.getByRole('button', { name: 'Add Filter' }))
    choose(await within(properties()).findByRole('combobox', { name: 'Field' }), 'magType')
    createVariable('Value', 'magType')

    // Table: three columns, filtered by magType, writing the selected row.
    fireEvent.click(screen.getByRole('button', { name: 'Add Table' }))
    await check('place', 'mag', 'magType')
    // The Filter writes magType, so the new filter compares its column.
    fireEvent.click(within(properties()).getByRole('button', { name: 'Add filter' }))
    const tableFilter = within(properties()).getByRole('group', { name: 'Filter 1' })
    expect(within(tableFilter).getByRole('combobox', { name: 'Column' })).toHaveValue('magType')
    createVariable('Selected row', 'selectedQuake')

    // Chart: count per day of time, filtered by magType.
    fireEvent.click(screen.getByRole('button', { name: 'Add Chart' }))
    const groupBy = within(properties()).getByRole('group', { name: 'Group by' })
    choose(await within(groupBy).findByRole('combobox', { name: 'Column' }), 'time')
    choose(within(groupBy).getByRole('combobox', { name: 'Bucket' }), 'day')
    fireEvent.click(within(properties()).getByRole('button', { name: 'Add filter' }))

    // Detail: shows the selected quake.
    fireEvent.click(screen.getByRole('button', { name: 'Add Detail' }))
    await check('place', 'mag')
    choose(within(properties()).getByRole('combobox', { name: 'Row' }), 'selectedQuake')

    expect(screen.queryByText(/problems? in this app/)).not.toBeInTheDocument()
    expect(store.getState().document.variables.map((variable) => variable.id)).toEqual([
      'magType',
      'selectedQuake',
    ])

    // The preview behaves like the hand-written sample app.
    fireEvent.click(screen.getByRole('radio', { name: 'Preview' }))
    const table = await screen.findByRole('table')
    const bodyRows = () => within(table).getAllByRole('row').slice(1)
    expect(bodyRows()).toHaveLength(4)
    expect(screen.getByRole('figure', { name: 'Count per day of time' })).toBeInTheDocument()

    choose(screen.getByRole('combobox', { name: 'magType' }), 'ml')
    expect(bodyRows().map((row) => row.textContent)).toEqual([
      'Borrego Springs, CA3.36ml',
      'Anchorage, AK2.1ml',
    ])

    expect(screen.getByText('Nothing selected')).toBeInTheDocument()
    fireEvent.click(bodyRows()[1]!)
    const detail = screen.getByText('place', { selector: 'dt' }).closest('dl') as HTMLElement
    expect(within(detail).getByText('Anchorage, AK')).toBeInTheDocument()
    expect(within(detail).getByText('2.1')).toBeInTheDocument()
  })
})
