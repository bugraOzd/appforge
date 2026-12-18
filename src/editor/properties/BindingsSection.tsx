import { Button, Callout, FormGroup, HTMLSelect, InputGroup } from '@blueprintjs/core'
import { useId, useState, type FormEvent } from 'react'
import type { RegisteredWidget } from '../../runtime/widgetTypes.ts'
import { humanize, type VariableType, type Widget } from '../../schema/index.ts'
import { useEditorDispatch, useEditorSelector } from '../hooks.ts'
import {
  slotBound,
  suggestVariableName,
  variableCreated,
  variableNameProblem,
  type SlotKind,
} from '../store.ts'
import type { SlotColumn } from './slotColumns.ts'

/** Select value for "New variable…". Variable ids are typed by users, so a NUL can't clash. */
const NEW_VARIABLE = '\u0000new'

const typeLabel: Record<VariableType, string> = { string: 'text', row: 'row' }

interface BindingsSectionProps {
  widget: Widget
  definition: RegisteredWidget
  /** Columns that bound read slots compare, to explain or warn about them. */
  slotColumns: readonly SlotColumn[]
}

/**
 * Which variable each of the widget's slots reads or writes. Built from the
 * registry entry's `reads` and `writes`, so a new widget needs no editor change.
 */
export function BindingsSection({ widget, definition, slotColumns }: BindingsSectionProps) {
  const groups = [
    { kind: 'reads' as const, title: 'Reads from', slots: definition.reads },
    { kind: 'writes' as const, title: 'Writes to', slots: definition.writes },
  ].filter((group) => Object.keys(group.slots).length > 0)

  if (groups.length === 0) return null
  return (
    <section className="af-bindings" aria-label="Connections">
      {groups.map((group) => (
        <fieldset key={group.kind} className="af-prop-group">
          <legend>{group.title}</legend>
          {Object.entries(group.slots).map(([slot, type]) => (
            <SlotBinding
              key={slot}
              widget={widget}
              kind={group.kind}
              slot={slot}
              type={type}
              column={
                group.kind === 'reads'
                  ? slotColumns.find((candidate) => candidate.slot === slot)
                  : undefined
              }
            />
          ))}
        </fieldset>
      ))}
    </section>
  )
}

interface SlotBindingProps {
  widget: Widget
  kind: SlotKind
  slot: string
  type: VariableType
  column: SlotColumn | undefined
}

function SlotBinding({ widget, kind, slot, type, column }: SlotBindingProps) {
  const dispatch = useEditorDispatch()
  const document = useEditorSelector((state) => state.document)
  const id = useId()
  const [newName, setNewName] = useState<string | null>(null)
  const current = widget[kind]?.[slot] ?? ''
  const label = humanize(slot)
  const ref = { widgetId: widget.id, kind, slot }

  const matching = document.variables.filter((variable) => variable.type === type)
  const listed = matching.some((variable) => variable.id === current) || current === ''

  if (newName !== null) {
    const problem = variableNameProblem(document, newName)
    const create = (event: FormEvent) => {
      event.preventDefault()
      if (problem !== null) return
      dispatch(variableCreated({ id: newName.trim(), type, bindTo: ref }))
      setNewName(null)
    }
    return (
      <form onSubmit={create}>
        <FormGroup
          label={`New ${typeLabel[type]} variable for "${label}"`}
          labelFor={id}
          intent={problem && newName !== '' ? 'danger' : 'none'}
          helperText={problem ?? undefined}
        >
          <InputGroup id={id} value={newName} onValueChange={setNewName} autoFocus />
        </FormGroup>
        <div className="af-inline-actions">
          <Button
            type="submit"
            intent="primary"
            size="small"
            text="Create"
            disabled={problem !== null}
          />
          <Button size="small" variant="minimal" text="Cancel" onClick={() => setNewName(null)} />
        </div>
      </form>
    )
  }

  return (
    <FormGroup label={label} labelFor={id}>
      <HTMLSelect
        id={id}
        fill
        value={current}
        onChange={(event) => {
          const value = event.currentTarget.value
          if (value === NEW_VARIABLE) setNewName(suggestVariableName(document, widget, slot))
          else dispatch(slotBound({ ...ref, variableId: value === '' ? null : value }))
        }}
      >
        <option value="">Not connected</option>
        {listed ? null : <option value={current}>{current} (missing)</option>}
        {matching.map((variable) => (
          <option key={variable.id} value={variable.id}>
            {`${variable.id} (${typeLabel[variable.type]})`}
          </option>
        ))}
        <option value={NEW_VARIABLE}>New variable…</option>
      </HTMLSelect>
      {column ? <ColumnNote column={column} /> : null}
    </FormGroup>
  )
}

function ColumnNote({ column }: { column: SlotColumn }) {
  if (column.inDataset === false) {
    return (
      <Callout intent="warning" className="af-slot-note" compact>
        This dataset has no column "{column.column}", so the filter will match no rows. Choose the
        column in {column.setting}.
      </Callout>
    )
  }
  return <p className="af-slot-note af-muted">Compares the column "{column.column}".</p>
}
