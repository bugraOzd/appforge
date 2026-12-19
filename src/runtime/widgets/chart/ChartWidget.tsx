import { HTMLSelect } from '@blueprintjs/core'
import { useId, useMemo } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  aggregate,
  describeMeasure,
  measureParts,
  type Group,
  type GroupBy,
  type Measure,
} from '../../aggregate.ts'
import type { WidgetComponentProps } from '../../widgetTypes.ts'
import { ConfigureHint } from '../ConfigureHint.tsx'
import { EmptyState } from '../EmptyState.tsx'
import { formatMeasure } from './format.ts'
import type { ChartProps, ChartType } from './index.ts'
import { pieSlices, SLICE_COLORS } from './pieSlices.ts'

const SERIES_COLOR = SLICE_COLORS[0]
/** How faded the groups that are not selected are. */
const UNSELECTED_OPACITY = 0.35
/** Value of the "All" option of the selection list. Group keys are never empty. */
const ALL = ''

function describe(groupBy: GroupBy, measure: Measure): string {
  const per = groupBy.bucket === undefined ? groupBy.field : `${groupBy.bucket} of ${groupBy.field}`
  return `${describeMeasure(measure)} per ${per}`
}

interface PlotProps {
  type: ChartType
  data: readonly Group[]
  title: string
  measure: Measure
  selected: string | null
  /** Called with a clicked group's key, or undefined when the chart is not selectable. */
  onSelect: ((key: string) => void) | undefined
}

/**
 * A bar, line, area or pie chart of one measure per group. With its
 * `selected` output connected, clicking a group (or picking it in the list
 * above the chart) writes the group's key; picking it again writes `null`.
 */
export function ChartWidget({
  props,
  rows,
  unfilteredRowCount,
  outputs,
  write,
}: WidgetComponentProps<ChartProps>) {
  const id = useId()
  const data = useMemo(
    () => aggregate(rows, props.groupBy, props.measure),
    [rows, props.groupBy, props.measure],
  )
  const narrowed = rows.length < unfilteredRowCount
  const selectable = 'selected' in outputs
  const current = outputs['selected']
  const selected = typeof current === 'string' ? current : null

  if (props.groupBy.field === '') return <ConfigureHint title="Choose a column to group by" />
  const { kind, field } = measureParts(props.measure)
  if (field === '') return <ConfigureHint title="Choose a column to measure" />
  if (props.chartType === 'pie' && kind !== 'count' && kind !== 'sum') {
    return <ConfigureHint title="A pie chart needs a count or a sum" />
  }

  const title = describe(props.groupBy, props.measure)
  const onSelect = selectable
    ? (key: string) => write('selected', key === selected ? null : key)
    : undefined
  return (
    <figure className="af-chart" aria-label={title}>
      <div className="af-chart-header">
        <figcaption className="af-chart-caption">{title}</figcaption>
        {selectable && data.length > 0 ? (
          <div className="af-chart-select">
            <label className="af-visually-hidden" htmlFor={id}>
              {`Selected ${props.groupBy.field}`}
            </label>
            <HTMLSelect
              id={id}
              minimal
              value={selected ?? ALL}
              onChange={(event) =>
                write(
                  'selected',
                  event.currentTarget.value === ALL ? null : event.currentTarget.value,
                )
              }
            >
              <option value={ALL}>All</option>
              {data.map((group) => (
                <option key={group.key} value={group.key}>
                  {group.key}
                </option>
              ))}
            </HTMLSelect>
          </div>
        ) : null}
      </div>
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
            {props.chartType === 'pie' ? (
              <PiePlot
                type="pie"
                data={data}
                title={title}
                measure={props.measure}
                selected={selected}
                onSelect={onSelect}
              />
            ) : (
              <CartesianPlot
                type={props.chartType}
                data={data}
                title={title}
                measure={props.measure}
                selected={selected}
                onSelect={onSelect}
              />
            )}
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  )
}

function CartesianPlot({ type, data, title, measure, selected, onSelect }: PlotProps) {
  const format = (value: unknown) => formatMeasure(value, measure)
  const axes = [
    <CartesianGrid key="grid" strokeDasharray="3 3" vertical={false} />,
    <XAxis key="x" dataKey="key" />,
    <YAxis key="y" allowDecimals={measure !== 'count'} tickFormatter={format} />,
    <Tooltip key="tooltip" formatter={format} />,
  ]
  const marker =
    selected === null ? null : <ReferenceLine x={selected} stroke="#5f6b7c" strokeDasharray="4 4" />
  // Line and area charts report the group under the pointer for the whole chart.
  const chartClick = onSelect
    ? (state: { activeLabel?: string | number | undefined }) => {
        if (state.activeLabel !== undefined) onSelect(String(state.activeLabel))
      }
    : undefined
  const common = { data: [...data] }
  // A click anywhere on a line or area chart picks the group under the pointer.
  const pickAnywhere = onSelect ? 'af-chart-clickable af-chart-pick-anywhere' : undefined

  if (type === 'line') {
    return (
      <LineChart {...common} className={pickAnywhere} onClick={chartClick}>
        {axes}
        {marker}
        <Line
          dataKey="value"
          name={title}
          stroke={SERIES_COLOR}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
          isAnimationActive={false}
        />
      </LineChart>
    )
  }
  if (type === 'area') {
    return (
      <AreaChart {...common} className={pickAnywhere} onClick={chartClick}>
        {axes}
        {marker}
        <Area
          dataKey="value"
          name={title}
          stroke={SERIES_COLOR}
          strokeWidth={2}
          fill={SERIES_COLOR}
          fillOpacity={0.2}
          activeDot={{ r: 4 }}
          isAnimationActive={false}
        />
      </AreaChart>
    )
  }
  return (
    <BarChart {...common} className={onSelect ? 'af-chart-clickable' : undefined}>
      {axes}
      <Bar
        dataKey="value"
        name={title}
        fill={SERIES_COLOR}
        radius={[4, 4, 0, 0]}
        isAnimationActive={false}
        onClick={onSelect ? (_, index) => onSelect(data[index]?.key ?? '') : undefined}
      >
        {data.map((group) => (
          <Cell
            key={group.key}
            fillOpacity={selected === null || selected === group.key ? 1 : UNSELECTED_OPACITY}
          />
        ))}
      </Bar>
    </BarChart>
  )
}

function PiePlot({ data, title, measure, selected, onSelect }: PlotProps) {
  const slices = useMemo(() => pieSlices(data), [data])
  const format = (value: unknown) => formatMeasure(value, measure)
  return (
    <PieChart className={onSelect ? 'af-chart-clickable' : undefined}>
      <Tooltip formatter={format} />
      <Legend />
      <Pie
        data={slices}
        dataKey="value"
        nameKey="key"
        name={title}
        innerRadius="45%"
        outerRadius="80%"
        stroke="#ffffff"
        strokeWidth={2}
        isAnimationActive={false}
        onClick={
          onSelect
            ? (_, index) => {
                const slice = slices[index]
                if (slice && !slice.other) onSelect(slice.key)
              }
            : undefined
        }
      >
        {slices.map((slice) => (
          <Cell
            key={slice.key}
            fill={slice.color}
            fillOpacity={selected === null || selected === slice.key ? 1 : UNSELECTED_OPACITY}
          />
        ))}
      </Pie>
    </PieChart>
  )
}
