import { FormGroup, HTMLSelect, NumericInput } from '@blueprintjs/core'
import { useId } from 'react'
import type { ParseOptions } from '../../schema/index.ts'

/** One choice of a select: the shown label and the option value, `undefined` for the default. */
type Choice<Value> = readonly [label: string, value: Value | undefined]

const delimiters: Choice<NonNullable<ParseOptions['delimiter']>>[] = [
  ['Detect', undefined],
  ['Comma ,', ','],
  ['Semicolon ;', ';'],
  ['Tab', '\t'],
  ['Pipe |', '|'],
]
const decimals: Choice<NonNullable<ParseOptions['decimal']>>[] = [
  ['Point: 1234.56', undefined],
  ['Comma: 1234,56', ','],
]
const dateOrders: Choice<NonNullable<ParseOptions['dateOrder']>>[] = [
  ['Leave as written', undefined],
  ['Day first: 31.12.2026', 'dmy'],
  ['Month first: 12/31/2026', 'mdy'],
  ['Year first: 2026/12/31', 'ymd'],
]
const encodings: Choice<NonNullable<ParseOptions['encoding']>>[] = [
  ['UTF-8', undefined],
  ['Turkish (Windows-1254)', 'windows-1254'],
  ['Western (Windows-1252)', 'windows-1252'],
  ['Western (ISO-8859-1)', 'iso-8859-1'],
]

function OptionSelect<Value extends string>({
  label,
  choices,
  value,
  onChange,
}: {
  label: string
  choices: readonly Choice<Value>[]
  value: Value | undefined
  onChange: (value: Value | undefined) => void
}) {
  const id = useId()
  // A select's values are strings: the index stands for each choice.
  const index = Math.max(
    0,
    choices.findIndex(([, choice]) => choice === value),
  )
  return (
    <FormGroup label={label} labelFor={id}>
      <HTMLSelect
        id={id}
        fill
        value={String(index)}
        options={choices.map(([text], i) => ({ label: text, value: String(i) }))}
        onChange={(event) => onChange(choices[Number(event.currentTarget.value)]?.[1])}
      />
    </FormGroup>
  )
}

/**
 * The settings for reading a CSV file. Each change is reported at once, so
 * a preview next to the form can follow it.
 */
export function ParseOptionsForm({
  options,
  onChange,
  showEncoding = true,
}: {
  options: ParseOptions
  onChange: (options: ParseOptions) => void
  /** Pasted text is already text, so it has no encoding to choose. */
  showEncoding?: boolean
}) {
  const skipId = useId()
  const set = <Key extends keyof ParseOptions>(key: Key, value: ParseOptions[Key]) =>
    onChange({ ...options, [key]: value })
  return (
    <div className="af-parse-options">
      <OptionSelect
        label="Separator"
        choices={delimiters}
        value={options.delimiter}
        onChange={(value) => set('delimiter', value)}
      />
      <OptionSelect
        label="Decimal mark"
        choices={decimals}
        value={options.decimal}
        onChange={(value) => set('decimal', value)}
      />
      <OptionSelect
        label="Dates"
        choices={dateOrders}
        value={options.dateOrder}
        onChange={(value) => set('dateOrder', value)}
      />
      {showEncoding ? (
        <OptionSelect
          label="Text encoding"
          choices={encodings}
          value={options.encoding}
          onChange={(value) => set('encoding', value)}
        />
      ) : null}
      <FormGroup
        label="Lines above the header"
        labelFor={skipId}
        helperText="Skips title or account lines."
      >
        <NumericInput
          id={skipId}
          fill
          min={0}
          max={1000}
          minorStepSize={null}
          value={options.skipLines ?? 0}
          onValueChange={(value) =>
            set('skipLines', Number.isInteger(value) && value > 0 ? value : undefined)
          }
        />
      </FormGroup>
    </div>
  )
}
