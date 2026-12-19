import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFileLoader } from '../data/file.ts'
import { createMemoryFileStore } from '../data/fileStore.ts'
import type { DatasetSource } from '../schema/index.ts'
import { Editor } from './Editor.tsx'
import { emptyDocument } from './store.ts'
import { renderWithEditor } from './testUtils.tsx'

/**
 * A synthetic card statement (made-up shops and amounts): a title line,
 * semicolons, decimal commas, thousands dots and day-first dates.
 */
const statementCsv = [
  'Card statement',
  '',
  'Date;Merchant;Category;Amount',
  '05.11.2026;Corner Grocer;Food;535,00',
  '06.11.2026;Kiosk;Food;123,00',
  '07.11.2026;Flower Shop;Gifts;500,00',
  '11.11.2026;City Taxi;Transport;326,25',
  '02.12.2026;Corner Grocer;Food;140,00',
  '05.12.2026;Bistro;Eating out;1.227,00',
  '09.12.2026;City Taxi;Transport;120,00',
].join('\n')

const properties = () => screen.getByRole('complementary', { name: 'Properties' })

function choose(select: HTMLElement, value: string) {
  fireEvent.change(select, { target: { value } })
}

function inProperties(role: string, name: string) {
  return within(properties()).getByRole(role, { name })
}

/** Picks "New variable…" for a slot and creates it under `name`. */
function createVariable(slotLabel: string, name: string) {
  choose(inProperties('combobox', slotLabel), '\u0000new')
  const input = within(properties()).getByRole('textbox', { name: /^New .* variable for/ })
  fireEvent.change(input, { target: { value: name } })
  fireEvent.click(inProperties('button', 'Create'))
}

/** Adds one filter per variable; each takes its column from the widget that writes it. */
function addFilters(count: number) {
  for (let i = 0; i < count; i += 1) fireEvent.click(inProperties('button', 'Add filter'))
}

function add(widget: string) {
  fireEvent.click(screen.getByRole('button', { name: `Add ${widget}` }))
}

/** Sets a measure group to Sum of a column (Count is variant 0, Sum variant 1). */
async function sumOf(groupName: string, column: string) {
  const group = within(properties()).getByRole('group', { name: groupName })
  choose(within(group).getByRole('combobox', { name: 'Type' }), '1')
  choose(await within(group).findByRole('combobox', { name: 'Column' }), column)
}

async function setup() {
  const fileStore = createMemoryFileStore()
  const fileId = await fileStore.put('statement.csv', new TextEncoder().encode(statementCsv))
  const file = createFileLoader(fileStore)
  const loader = (source: DatasetSource) =>
    source.type === 'file' ? file(source) : Promise.reject(new Error('unexpected source'))
  const document = emptyDocument([
    {
      id: 'spending',
      source: {
        type: 'file',
        fileId,
        name: 'statement.csv',
        options: { delimiter: ';', skipLines: 2, decimal: ',', dateOrder: 'dmy' },
      },
    },
  ])
  return renderWithEditor(<Editor />, { document, loader, fileStore })
}

describe('building a spending dashboard from a bank-style CSV', () => {
  it('works with the UI alone, and every widget filters the others', async () => {
    const { store } = await setup()

    // Inputs: a search box, a date range and a pie of spending per category.
    add('Search')
    createVariable('Value', 'search')

    add('Range')
    choose(await within(properties()).findByRole('combobox', { name: 'Field' }), 'Date')
    choose(inProperties('combobox', 'Values'), 'date')
    createVariable('Value', 'dateRange')

    add('Chart')
    choose(inProperties('combobox', 'Chart type'), 'pie')
    const groupBy = within(properties()).getByRole('group', { name: 'Group by' })
    choose(await within(groupBy).findByRole('combobox', { name: 'Column' }), 'Category')
    await sumOf('Measure', 'Amount')
    addFilters(2)
    createVariable('Selected', 'category')

    // Outputs: the total spent, a pivot per merchant and the transactions.
    add('Metric')
    await sumOf('Measure', 'Amount')
    fireEvent.change(inProperties('textbox', 'Label'), { target: { value: 'Total spent' } })
    addFilters(3)

    add('Pivot')
    const pivotGroup = within(properties()).getByRole('group', { name: 'Group by' })
    choose(await within(pivotGroup).findByRole('combobox', { name: 'Column' }), 'Merchant')
    fireEvent.click(inProperties('checkbox', 'Amount'))
    addFilters(3)

    add('Table')
    for (const column of ['Date', 'Merchant', 'Amount']) {
      fireEvent.click(await within(properties()).findByRole('checkbox', { name: column }))
    }
    addFilters(3)

    expect(screen.queryByText(/problems? in this app/)).not.toBeInTheDocument()
    const table = store.getState().document.widgets.find((widget) => widget.type === 'table')
    expect(table?.filters).toEqual([
      { variable: 'search', field: '*', op: 'contains' },
      { variable: 'dateRange', field: 'Date', op: 'between' },
      { variable: 'category', field: 'Category', op: 'equals' },
    ])

    // The preview.
    fireEvent.click(screen.getByRole('radio', { name: 'Preview' }))
    const total = await screen.findByRole('figure', { name: 'Total spent' })
    expect(within(total).getByText('2,971.25')).toBeInTheDocument()

    // Search: "grocer" finds both Corner Grocer rows.
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), {
      target: { value: 'grocer' },
    })
    await waitFor(() => expect(within(total).getByText('675')).toBeInTheDocument())
    fireEvent.keyDown(screen.getByRole('searchbox', { name: 'Search' }), { key: 'Escape' })

    // Range: December only.
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-31' } })
    expect(within(total).getByText('1,487')).toBeInTheDocument()

    // The pie's selection: Food in December is one grocery payment.
    choose(screen.getByRole('combobox', { name: 'Selected Category' }), 'Food')
    expect(within(total).getByText('140')).toBeInTheDocument()
    expect(within(total).getByText('1 of 7 rows')).toBeInTheDocument()
    const transactions = screen
      .getAllByRole('table')
      .find((candidate) => within(candidate).queryByRole('columnheader', { name: 'Date' }))!
    expect(
      within(transactions)
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.textContent),
    ).toEqual(['2026-12-02Corner Grocer140'])
  })
})
