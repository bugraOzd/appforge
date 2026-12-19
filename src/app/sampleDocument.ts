import type { AppDocument } from '../schema/index.ts'

/**
 * The hard-coded earthquake explorer. A magType filter drives the table and
 * the chart; the row selected in the table drives the detail panel.
 */
export const sampleDocument: AppDocument = {
  version: 4,
  datasets: [{ id: 'earthquakes', source: { type: 'csv', url: '/data/earthquakes.csv' } }],
  variables: [
    { id: 'magType', type: 'string', default: null },
    { id: 'selectedQuake', type: 'row', default: null },
  ],
  layout: [
    { i: 'magTypeFilter', x: 0, y: 0, w: 3, h: 2 },
    { i: 'quakesPerDay', x: 3, y: 0, w: 9, h: 5 },
    { i: 'quakeDetail', x: 0, y: 2, w: 3, h: 11 },
    { i: 'quakeTable', x: 3, y: 5, w: 9, h: 8 },
  ],
  widgets: [
    {
      id: 'magTypeFilter',
      type: 'filter',
      props: { dataset: 'earthquakes', field: 'magType' },
      writes: { value: 'magType' },
    },
    {
      id: 'quakesPerDay',
      type: 'chart',
      props: {
        dataset: 'earthquakes',
        groupBy: { field: 'time', bucket: 'day' },
        measure: 'count',
      },
      filters: [{ variable: 'magType', field: 'magType', op: 'equals' }],
    },
    {
      id: 'quakeDetail',
      type: 'detail',
      props: {
        fields: ['time', 'place', 'mag', 'magType', 'depth', 'latitude', 'longitude', 'type'],
      },
      reads: { row: 'selectedQuake' },
    },
    {
      id: 'quakeTable',
      type: 'table',
      props: { dataset: 'earthquakes', columns: ['time', 'place', 'mag', 'depth', 'magType'] },
      filters: [{ variable: 'magType', field: 'magType', op: 'equals' }],
      writes: { selectedRow: 'selectedQuake' },
    },
  ],
}
