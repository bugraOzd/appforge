import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { aggregate, type GroupBy, type Measure } from '../../aggregate.ts'
import type { WidgetComponentProps } from '../../widgetTypes.ts'
import { filterBySlot } from '../filterInput.ts'
import type { ChartProps } from './index.ts'

function describe(groupBy: GroupBy, measure: Measure): string {
  const what = measure === 'count' ? 'Count' : `Average ${measure.avg}`
  return `${what} per ${groupBy.bucket === 'day' ? `day of ${groupBy.field}` : groupBy.field}`
}

export function ChartWidget({ props, rows, inputs, reads }: WidgetComponentProps<ChartProps>) {
  const data = useMemo(
    () =>
      aggregate(filterBySlot(rows, inputs, reads, props.filterField), props.groupBy, props.measure),
    [rows, inputs, reads, props.filterField, props.groupBy, props.measure],
  )
  const title = describe(props.groupBy, props.measure)
  return (
    <figure className="af-chart" aria-label={title}>
      <figcaption className="af-chart-caption">{title}</figcaption>
      <div className="af-chart-body">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="key" />
            <YAxis allowDecimals={props.measure !== 'count'} />
            <Tooltip />
            <Bar dataKey="value" name={title} fill="#2d72d2" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}
