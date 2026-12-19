import { Checkbox, FormGroup, HTMLSelect, InputGroup } from '@blueprintjs/core'
import { useId } from 'react'
import type { Dataset } from '../../schema/index.ts'
import {
  defaultVariantValue,
  matchVariant,
  setKey,
  type ChoiceOption,
  type PropField,
} from './describeProps.ts'

interface FormContext {
  datasets: readonly Dataset[]
  /** Columns for the pickers, or `null` if unknown (free text is shown instead). */
  columns: readonly string[] | null
}

interface PropertyFormProps extends FormContext {
  fields: readonly PropField[]
  value: Readonly<Record<string, unknown>>
  onChange: (value: Record<string, unknown>) => void
}

/** A form generated from a widget's described props. */
export function PropertyForm({ fields, value, onChange, ...context }: PropertyFormProps) {
  return <FieldList fields={fields} value={value} onChange={onChange} context={context} />
}

interface FieldListProps {
  fields: readonly PropField[]
  value: unknown
  onChange: (value: Record<string, unknown>) => void
  context: FormContext
}

function FieldList({ fields, value, onChange, context }: FieldListProps) {
  const object =
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  return fields.map((field) => (
    <FieldControl
      key={field.key}
      field={field}
      value={object[field.key]}
      onChange={(next) => onChange(setKey(object, field.key, next))}
      context={context}
    />
  ))
}

interface FieldControlProps {
  field: PropField
  value: unknown
  onChange: (value: unknown) => void
  context: FormContext
}

function FieldControl({ field, value, onChange, context }: FieldControlProps) {
  const id = useId()
  const text = typeof value === 'string' ? value : ''
  const emptyOption = { value: '', label: field.optional ? 'None' : 'Choose…' }
  const fromSelect = (next: string) => (next === '' && field.optional ? undefined : next)

  switch (field.kind) {
    case 'text':
      return (
        <TextField
          id={id}
          label={field.label}
          value={text}
          onChange={(next) => onChange(fromSelect(next))}
        />
      )
    case 'dataset':
    case 'column': {
      const names =
        field.kind === 'dataset' ? context.datasets.map((dataset) => dataset.id) : context.columns
      if (names === null) {
        return (
          <TextField
            id={id}
            label={field.label}
            value={text}
            onChange={(next) => onChange(fromSelect(next))}
          />
        )
      }
      return (
        <SelectField
          id={id}
          label={field.label}
          value={text}
          options={withCurrent(names, text, emptyOption)}
          onChange={(next) => onChange(fromSelect(next))}
        />
      )
    }
    case 'number':
      return (
        <FormGroup label={field.label} labelFor={id}>
          <InputGroup
            id={id}
            type="number"
            min={field.min ?? undefined}
            max={field.max ?? undefined}
            value={typeof value === 'number' ? String(value) : ''}
            onValueChange={(next) => {
              if (next.trim() === '') {
                if (field.optional) onChange(undefined)
                return
              }
              const number = Number(next)
              if (Number.isFinite(number)) onChange(number)
            }}
          />
        </FormGroup>
      )
    case 'choice':
      return (
        <SelectField
          id={id}
          label={field.label}
          value={text}
          options={field.optional ? [emptyOption, ...field.options] : field.options}
          onChange={(next) => onChange(fromSelect(next))}
        />
      )
    case 'columns':
      return (
        <ColumnsField
          id={id}
          label={field.label}
          value={Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []}
          columns={context.columns}
          onChange={onChange}
        />
      )
    case 'group':
      return (
        <fieldset className="af-prop-group">
          <legend>{field.label}</legend>
          <FieldList fields={field.fields} value={value} onChange={onChange} context={context} />
        </fieldset>
      )
    case 'variant': {
      const selected = matchVariant(field.variants, value)
      const variant = field.variants[selected]
      return (
        <fieldset className="af-prop-group">
          <legend>{field.label}</legend>
          <SelectField
            id={id}
            label="Type"
            value={String(selected)}
            options={field.variants.map((option, index) => ({
              value: String(index),
              label: option.label,
            }))}
            onChange={(next) => {
              const chosen = field.variants[Number(next)]
              if (chosen) onChange(defaultVariantValue(chosen))
            }}
          />
          {variant && variant.fields.length > 0 ? (
            <FieldList
              fields={variant.fields}
              value={value}
              onChange={onChange}
              context={context}
            />
          ) : null}
        </fieldset>
      )
    }
  }
}

/** The options plus an empty entry, and the current value if it is not listed. */
function withCurrent(
  names: readonly string[],
  current: string,
  empty: ChoiceOption,
): ChoiceOption[] {
  const options = names.map((name) => ({ value: name, label: name }))
  if (current !== '' && !names.includes(current))
    options.unshift({ value: current, label: current })
  return [empty, ...options]
}

interface TextFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
}

function TextField({ id, label, value, onChange }: TextFieldProps) {
  return (
    <FormGroup label={label} labelFor={id}>
      <InputGroup id={id} value={value} onValueChange={onChange} />
    </FormGroup>
  )
}

interface SelectFieldProps extends TextFieldProps {
  options: readonly ChoiceOption[]
}

function SelectField({ id, label, value, options, onChange }: SelectFieldProps) {
  return (
    <FormGroup label={label} labelFor={id}>
      <HTMLSelect
        id={id}
        fill
        value={value}
        options={options.map((option) => ({ value: option.value, label: option.label }))}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </FormGroup>
  )
}

interface ColumnsFieldProps {
  id: string
  label: string
  value: readonly string[]
  columns: readonly string[] | null
  onChange: (value: string[]) => void
}

/**
 * Checkboxes in dataset column order. Checking appends and unchecking removes,
 * so the order the widget shows its columns in is kept.
 */
function ColumnsField({ id, label, value, columns, onChange }: ColumnsFieldProps) {
  if (columns === null) {
    return (
      <TextField
        id={id}
        label={`${label} (comma separated)`}
        value={value.join(', ')}
        onChange={(next) =>
          onChange(
            next
              .split(',')
              .map((name) => name.trim())
              .filter(Boolean),
          )
        }
      />
    )
  }
  const listed = [...columns, ...value.filter((name) => !columns.includes(name))]
  return (
    <fieldset className="af-prop-group">
      <legend>{label}</legend>
      {listed.map((name) => (
        <Checkbox
          key={name}
          label={name}
          checked={value.includes(name)}
          onChange={(event) =>
            onChange(
              event.currentTarget.checked
                ? [...value, name]
                : value.filter((selected) => selected !== name),
            )
          }
        />
      ))}
    </fieldset>
  )
}
