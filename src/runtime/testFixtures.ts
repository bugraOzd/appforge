import type { AppDocument, Row } from '../schema/index.ts'

export const fixtureRows: Row[] = [
  { time: '2026-11-18T22:15:24.904Z', place: 'Kintinku, Tanzania', mag: 4.2, magType: 'mb' },
  { time: '2026-11-18T23:39:21.280Z', place: 'Borrego Springs, CA', mag: 3.36, magType: 'ml' },
  { time: '2026-11-19T01:02:03.000Z', place: 'Anchorage, AK', mag: 2.1, magType: 'ml' },
  { time: '2026-11-20T04:05:06.000Z', place: 'Ridgecrest, CA', mag: 5.5, magType: 'mww' },
]

export function fixtureDocument(): AppDocument {
  return {
    version: 4,
    datasets: [{ id: 'earthquakes', source: { type: 'csv', url: '/data/earthquakes.csv' } }],
    variables: [
      { id: 'magType', type: 'string', default: null },
      { id: 'selectedQuake', type: 'row', default: null },
    ],
    layout: [
      { i: 'filter', x: 0, y: 0, w: 3, h: 2 },
      { i: 'table', x: 0, y: 2, w: 9, h: 8 },
      { i: 'chart', x: 3, y: 0, w: 6, h: 2 },
      { i: 'detail', x: 9, y: 0, w: 3, h: 10 },
    ],
    widgets: [
      {
        id: 'filter',
        type: 'filter',
        props: { dataset: 'earthquakes', field: 'magType' },
        writes: { value: 'magType' },
      },
      {
        id: 'table',
        type: 'table',
        props: { dataset: 'earthquakes', columns: ['place', 'mag', 'magType'] },
        filters: [{ variable: 'magType', field: 'magType', op: 'equals' }],
        writes: { selectedRow: 'selectedQuake' },
      },
      {
        id: 'chart',
        type: 'chart',
        props: {
          dataset: 'earthquakes',
          groupBy: { field: 'time', bucket: 'day' },
          measure: 'count',
        },
        filters: [{ variable: 'magType', field: 'magType', op: 'equals' }],
      },
      {
        id: 'detail',
        type: 'detail',
        props: { fields: ['place', 'mag'] },
        reads: { row: 'selectedQuake' },
      },
    ],
  }
}
