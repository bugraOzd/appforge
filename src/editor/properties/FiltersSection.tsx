import { Button, Callout, FormGroup, HTMLSelect, InputGroup } from '@blueprintjs/core'
import { useId } from 'react'
import {
  ANY_COLUMN,
  filterOps,
  filterOpVariableType,
  type FilterOp,
  type Variable,
  type Widget,
  type WidgetFilter,
} from '../../schema/index.ts'
import { useEditorDispatch, useEditorSelector } from '../hooks.ts'
import {
  filterAdded,
  filterChanged,
  filterRemoved,
  isFilterableType,
  suggestFilter,
} from '../store.ts'

const opLabels: Record<FilterOp, string> = {
  equals: 'is',
  contains: 'contains',
  in: 'is one of',
  between: 'is between',
}

interface FiltersSectionProps {
  widget: Widget
  /** Columns of the widget's dataset, or `null` while unknown (free text is shown). */
  columns: readonly string[] | null
}

/**
 * The filters of a data widget: each keeps the rows whose column matches a
 * variable's value, and all of them must match. Variables are written by
 * other widgets (Filter, Search, Range), so widgets stay independent.
 */
export function FiltersSection({ widget, columns }: FiltersSectionProps) {
  const dispatch = useEditorDispatch()
  const document = useEditorSelector((state) => state.document)
  const filters = widget.filters ?? []
  const candidates = document.variables.filter((variable) => isFilterableType(variable.type))
  const unused = candidates.find(
    (variable) => !filters.some((filter) => filter.variable === variable.id),
  )

  return (
    <fieldset className="af-prop-group" aria-label="Filters">
      <legend>Filters</legend>
      {filters.length === 0 ? (
        <p className="af-muted">No filters: every row is used.</p>
      ) : (
        filters.map((filter, index) => (
          <FilterRow
            // Filters have no id; the position is their identity in the list.
            key={index}
            index={index}
            filter={filter}
            variables={candidates}
            columns={columns}
            onChange={(next) =>
              dispatch(filterChanged({ widgetId: widget.id, index, filter: next }))
            }
            onRemove={() => dispatch(filterRemoved({ widgetId: widget.id, index }))}
          />
        ))
      )}
      {candidates.length === 0 ? (
        <p className="af-muted">
          To filter, first connect the output of a Filter, Search or Range widget to a new variable.
        </p>
      ) : (
        <Button
          icon="add"
          size="small"
          text="Add filter"
          onClick={() => {
            const variable = (unused ?? candidates[0])?.id
            if (variable === undefined) return
            dispatch(
              filterAdded({ widgetId: widget.id, filter: suggestFilter(document, variable) }),
            )
          }}
        />
      )}
    </fieldset>
  )
}

interface FilterRowProps {
  index: number
  filter: WidgetFilter
  variables: readonly Variable[]
  columns: readonly string[] | null
  onChange: (filter: WidgetFilter) => void
  onRemove: () => void
}

function FilterRow({ index, filter, variables, columns, onChange, onRemove }: FilterRowProps) {
  const document = useEditorSelector((state) => state.document)
  const id = useId()
  const variable = variables.find((candidate) => candidate.id === filter.variable)
  const ops = filterOps.filter((op) => variable && filterOpVariableType[op] === variable.type)
  const fieldMissing =
    columns !== null &&
    filter.field !== '' &&
    filter.field !== ANY_COLUMN &&
    !columns.includes(filter.field)

  const setOp = (op: FilterOp) =>
    onChange({
      ...filter,
      op,
      // Only "contains" can look at every column.
      field: op !== 'contains' && filter.field === ANY_COLUMN ? '' : filter.field,
    })

  return (
    <div role="group" aria-label={`Filter ${index + 1}`} className="af-filter-row">
      <FormGroup label="Variable" labelFor={`${id}-variable`}>
        <HTMLSelect
          id={`${id}-variable`}
          fill
          value={filter.variable}
          onChange={(event) => onChange(suggestFilter(document, event.currentTarget.value))}
        >
          {variable ? null : <option value={filter.variable}>{filter.variable} (missing)</option>}
          {variables.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.id}
            </option>
          ))}
        </HTMLSelect>
      </FormGroup>
      <FormGroup label="Match" labelFor={`${id}-op`}>
        <HTMLSelect
          id={`${id}-op`}
          fill
          value={filter.op}
          onChange={(event) => setOp(event.currentTarget.value as FilterOp)}
        >
          {(ops.includes(filter.op) ? ops : [filter.op, ...ops]).map((op) => (
            <option key={op} value={op}>
              {opLabels[op]}
            </option>
          ))}
        </HTMLSelect>
      </FormGroup>
      <FormGroup label="Column" labelFor={`${id}-field`}>
        {columns === null ? (
          <InputGroup
            id={`${id}-field`}
            value={filter.field}
            onValueChange={(field) => onChange({ ...filter, field })}
          />
        ) : (
          <HTMLSelect
            id={`${id}-field`}
            fill
            value={filter.field}
            onChange={(event) => onChange({ ...filter, field: event.currentTarget.value })}
          >
            <option value="">Choose…</option>
            {filter.op === 'contains' ? <option value={ANY_COLUMN}>Any column</option> : null}
            {fieldMissing ? <option value={filter.field}>{filter.field} (missing)</option> : null}
            {columns.map((column) => (
              <option key={column} value={column}>
                {column}
              </option>
            ))}
          </HTMLSelect>
        )}
      </FormGroup>
      {fieldMissing ? (
        <Callout intent="warning" className="af-slot-note" compact>
          This dataset has no column "{filter.field}", so the filter will match no rows.
        </Callout>
      ) : null}
      <Button size="small" variant="minimal" icon="trash" text="Remove filter" onClick={onRemove} />
    </div>
  )
}
