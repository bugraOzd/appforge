import { useMemo } from 'react'
import { describeMeasure, measureParts, measureRows } from '../../aggregate.ts'
import type { WidgetComponentProps } from '../../widgetTypes.ts'
import { ConfigureHint } from '../ConfigureHint.tsx'
import { formatMetric } from './format.ts'
import type { MetricProps } from './index.ts'

const countFormat = new Intl.NumberFormat('en-US')

/** One number computed over the rows that pass the widget's filters. */
export function MetricWidget({
  props,
  rows,
  unfilteredRowCount,
}: WidgetComponentProps<MetricProps>) {
  const value = useMemo(() => measureRows(rows, props.measure), [rows, props.measure])
  const { field } = measureParts(props.measure)
  if (field === '') return <ConfigureHint title="Choose a column to measure" />

  const label = props.label?.trim() || describeMeasure(props.measure)
  const note =
    value === null && field !== null
      ? `No numbers in "${field}"`
      : rows.length < unfilteredRowCount
        ? `${countFormat.format(rows.length)} of ${countFormat.format(unfilteredRowCount)} rows`
        : `${countFormat.format(rows.length)} rows`
  return (
    <figure className="af-metric" aria-label={label}>
      <figcaption className="af-metric-label">{label}</figcaption>
      <p className="af-metric-value">{formatMetric(value, props.format, props.decimals)}</p>
      <p className="af-metric-note">{note}</p>
    </figure>
  )
}
