import { describe, expect, it } from 'vitest'
import { registry } from '../../runtime/registry.ts'
import { describeProps } from './describeProps.ts'
import { slotColumns } from './slotColumns.ts'

const fields = describeProps(registry.table!.propsSchema)
const props = { dataset: 'earthquakes', columns: ['mag'] }

describe('slotColumns', () => {
  it('uses the variable id when the setting is empty', () => {
    expect(slotColumns(fields, props, { filter: 'magType' }, ['mag', 'magType'])).toEqual([
      { slot: 'filter', column: 'magType', setting: 'Filter field', inDataset: true },
    ])
  })

  it('uses the setting when it is set, and flags a column the dataset lacks', () => {
    expect(
      slotColumns(fields, { ...props, filterField: 'kind' }, { filter: 'magType' }, ['mag']),
    ).toEqual([{ slot: 'filter', column: 'kind', setting: 'Filter field', inDataset: false }])
  })

  it('says nothing for an unbound slot, and does not guess while columns are unknown', () => {
    expect(slotColumns(fields, props, {}, ['mag'])).toEqual([])
    expect(slotColumns(fields, props, { filter: 'x' }, null)[0]?.inDataset).toBeNull()
  })
})
