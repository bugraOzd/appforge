import { Button, FormGroup, InputGroup } from '@blueprintjs/core'
import { useId, useMemo, useState } from 'react'
import { profileColumns } from '../../../data/profile.ts'
import type { WidgetComponentProps } from '../../widgetTypes.ts'
import { ConfigureHint } from '../ConfigureHint.tsx'
import type { RangeProps } from './index.ts'
import { rangeToText, textToRange, type RangeText } from './rangeValue.ts'

/** Smallest and largest value of the column, as input text, for hints. */
function bounds(
  rows: WidgetComponentProps<RangeProps>['rows'],
  props: RangeProps,
): RangeText | null {
  const profile = profileColumns(rows, [props.field])[0]
  if (profile?.kind !== props.kind || profile.min === undefined || profile.max === undefined) {
    return null
  }
  const text = (value: unknown) =>
    props.kind === 'date' ? String(value).slice(0, 10) : String(value)
  return { from: text(profile.min), to: text(profile.max) }
}

/**
 * Two inputs, "From" and "To", that write a `{ from, to }` range of numbers
 * or dates. Either end can be left empty; both empty writes `null` (no filter).
 */
export function RangeWidget({ props, rows, outputs, write }: WidgetComponentProps<RangeProps>) {
  const id = useId()
  const written = outputs['value']
  const [text, setText] = useState(() => rangeToText(written))
  const hints = useMemo(() => (props.field === '' ? null : bounds(rows, props)), [rows, props])

  // Follow the variable when something else changes it.
  const [seen, setSeen] = useState(written)
  if (written !== seen) {
    setSeen(written)
    const next = textToRange(text, props.kind)
    if (JSON.stringify(next) !== JSON.stringify(written ?? null)) setText(rangeToText(written))
  }

  if (props.field === '') return <ConfigureHint title="Choose a column for the range" />

  const update = (next: RangeText) => {
    setText(next)
    write('value', textToRange(next, props.kind))
  }
  const type = props.kind === 'date' ? 'date' : 'number'

  return (
    <fieldset className="af-range" aria-label={props.field}>
      <legend>{props.field}</legend>
      <div className="af-range-inputs">
        <FormGroup label="From" labelFor={`${id}-from`}>
          <InputGroup
            id={`${id}-from`}
            type={type}
            value={text.from}
            placeholder={hints?.from}
            onValueChange={(from) => update({ ...text, from })}
          />
        </FormGroup>
        <FormGroup label="To" labelFor={`${id}-to`}>
          <InputGroup
            id={`${id}-to`}
            type={type}
            value={text.to}
            placeholder={hints?.to}
            onValueChange={(to) => update({ ...text, to })}
          />
        </FormGroup>
      </div>
      {text.from !== '' || text.to !== '' ? (
        <Button
          size="small"
          variant="minimal"
          text="Clear"
          onClick={() => update({ from: '', to: '' })}
        />
      ) : null}
    </fieldset>
  )
}
