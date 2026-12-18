import { NonIdealState } from '@blueprintjs/core'
import { cellToText } from '../../filter.ts'
import type { WidgetComponentProps } from '../../widgetTypes.ts'
import { ConfigureHint } from '../ConfigureHint.tsx'
import type { DetailProps } from './index.ts'

export function DetailWidget({ props, inputs }: WidgetComponentProps<DetailProps>) {
  if (props.fields.length === 0) return <ConfigureHint title="Choose fields to show" />
  const row = inputs['row']
  if (row === null || row === undefined || typeof row !== 'object') {
    return <NonIdealState title="Nothing selected" description="Select a row to see its details." />
  }
  return (
    <dl className="af-detail">
      {props.fields.map((field) => (
        <div key={field} className="af-detail-item">
          <dt>{field}</dt>
          <dd>{cellToText(row[field]) || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}
