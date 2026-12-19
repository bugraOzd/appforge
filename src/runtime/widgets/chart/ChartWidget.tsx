import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  aggregate,
  describeMeasure,
  measureParts,
  type GroupBy,
  type Measure,
} from '../../aggregate.ts'
import type { WidgetComponentProps } from '../../widgetTypes.ts'
import { ConfigureHint } from '../ConfigureHint.tsx'
import { EmptyState } from '../EmptyState.tsx'
import { formatMeasure } from './format.ts'
import type { ChartProps } from './index.ts'

function describe(groupBy: GroupBy, measure: Measure): string {
  const per = groupBy.bucket === undefined ? groupBy.field : `${groupBy.bucket} of ${groupBy.field}`
  return `${describeMeasure(measure)} per ${per}`
}

export function ChartWidget({ props, rows, unfilteredRowCount }: WidgetComponentProps<ChartProps>) {
  const data = useMemo(
    () => aggregate(rows, props.groupBy, props.measure),
    [rows, props.groupBy, props.measure],
  )
  const narrowed = rows.length < unfilteredRowCount

  if (props.groupBy.field === '') return <ConfigureHint title="Choose a column to group by" />
  if (measureParts(props.measure).field === '') {
    return <ConfigureHint title="Choose a column to measure" />
  }

  const title = describe(props.groupBy, props.measure)
  const format = (value: unknown) => formatMeasure(value, props.measure)
  return (
    <figure className="af-chart" aria-label={title}>
      <figcaption className="af-chart-caption">{title}</figcaption>
      {data.length === 0 ? (
        <EmptyState
          icon="search"
          title={narrowed ? 'No data for this filter' : 'No data to show'}
          description={
            narrowed
              ? 'No rows match the current filter.'
              : `No rows have a value in "${props.groupBy.field}".`
          }
        />
      ) : (
        <div className="af-chart-body">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="key" />
              <YAxis allowDecimals={props.measure !== 'count'} tickFormatter={format} />
              <Tooltip formatter={format} />
              <Bar dataKey="value" name={title} fill="#2d72d2" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  )
}
