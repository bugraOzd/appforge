import { FormGroup, HTMLSelect } from '@blueprintjs/core'
import { useId, useMemo } from 'react'
import { distinctValues } from '../../filter.ts'
import type { WidgetComponentProps } from '../../widgetTypes.ts'
import { ConfigureHint } from '../ConfigureHint.tsx'
import type { FilterProps } from './index.ts'

/** Value of the "All" option. Safe because distinct values never include ''. */
const ALL = ''

export function FilterWidget({ props, rows, outputs, write }: WidgetComponentProps<FilterProps>) {
  const id = useId()
  const options = useMemo(() => distinctValues(rows, props.field), [rows, props.field])
  const current = outputs['value']
  if (props.field === '') return <ConfigureHint title="Choose a field to filter by" />
  return (
    <FormGroup label={props.field} labelFor={id}>
      <HTMLSelect
        id={id}
        fill
        value={typeof current === 'string' ? current : ALL}
        onChange={(event) =>
          write('value', event.currentTarget.value === ALL ? null : event.currentTarget.value)
        }
      >
        <option value={ALL}>All</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </HTMLSelect>
    </FormGroup>
  )
}
