import { describe, expect, it } from 'vitest'
import { registry } from '../../runtime/registry.ts'
import { fixtureDocument } from '../../runtime/testFixtures.ts'
import { describeProps } from '../properties/describeProps.ts'
import { summarizeWidget } from './summary.ts'

function summary(id: string) {
  const widget = fixtureDocument().widgets.find((candidate) => candidate.id === id)
  if (!widget) throw new Error(`No widget ${id}`)
  return summarizeWidget(widget, describeProps(registry[widget.type]!.propsSchema))
}

describe('summarizeWidget', () => {
  it('summarizes props and bindings', () => {
    expect(summary('table')).toEqual([
      'Dataset: earthquakes',
      'Columns: 3 columns',
      'Filter: magType = magType',
      'Writes selectedQuake',
    ])
    expect(summary('filter')).toEqual(['Dataset: earthquakes', 'Field: magType', 'Writes magType'])
  })

  it('summarizes nested groups and variants', () => {
    expect(summary('chart')).toEqual([
      'Dataset: earthquakes',
      'Group by: time, day',
      'Measure: Count',
      'Filter: magType = magType',
    ])
  })

  it('skips empty values', () => {
    const fields = describeProps(registry.chart!.propsSchema)
    const widget = {
      id: 'chart1',
      type: 'chart',
      props: { dataset: '', groupBy: { field: '' }, measure: { avg: 'mag' } },
    }
    expect(summarizeWidget(widget, fields)).toEqual(['Measure: Average mag'])
  })
})
