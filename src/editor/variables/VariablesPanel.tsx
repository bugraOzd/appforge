import { Alert, Button, Tag } from '@blueprintjs/core'
import { useState } from 'react'
import type { AppDocument } from '../../schema/index.ts'
import { useEditorDispatch, useEditorSelector } from '../hooks.ts'
import { variableDeleted } from '../store.ts'
import { variableTypeLabels } from './typeLabels.ts'

/** How many widgets read, write or filter on the variable. */
function usageCount(document: AppDocument, variableId: string): number {
  return document.widgets.filter((widget) =>
    [
      ...Object.values(widget.reads ?? {}),
      ...Object.values(widget.writes ?? {}),
      ...(widget.filters ?? []).map((filter) => filter.variable),
    ].includes(variableId),
  ).length
}

function widgetsText(count: number): string {
  return `${count} ${count === 1 ? 'widget' : 'widgets'}`
}

/** The document's variables, with how often each is used, and a way to delete them. */
export function VariablesPanel() {
  const dispatch = useEditorDispatch()
  const document = useEditorSelector((state) => state.document)
  const [pending, setPending] = useState<{ id: string; uses: number } | null>(null)

  const remove = (id: string) => {
    const uses = usageCount(document, id)
    if (uses === 0) dispatch(variableDeleted(id))
    else setPending({ id, uses })
  }

  return (
    <section className="af-panel af-variables" aria-label="Variables">
      <h2>Variables</h2>
      {document.variables.length === 0 ? (
        <p className="af-muted">
          None yet. Create one from a widget's "Writes to" or "Reads from" settings.
        </p>
      ) : (
        <ul>
          {document.variables.map((variable) => {
            const uses = usageCount(document, variable.id)
            return (
              <li key={variable.id} className="af-variable">
                <code>{variable.id}</code>
                <Tag minimal>{variableTypeLabels[variable.type]}</Tag>
                <span className="af-muted">
                  {uses === 0 ? 'unused' : `used by ${widgetsText(uses)}`}
                </span>
                <Button
                  className="af-variable-delete"
                  variant="minimal"
                  size="small"
                  icon="trash"
                  aria-label={`Delete variable ${variable.id}`}
                  onClick={() => remove(variable.id)}
                />
              </li>
            )
          })}
        </ul>
      )}
      <Alert
        isOpen={pending !== null}
        intent="danger"
        icon="trash"
        confirmButtonText="Delete"
        cancelButtonText="Cancel"
        canEscapeKeyCancel
        onConfirm={() => {
          if (pending) dispatch(variableDeleted(pending.id))
          setPending(null)
        }}
        onCancel={() => setPending(null)}
      >
        {pending
          ? `Disconnect "${pending.id}" from ${widgetsText(pending.uses)} and delete it?`
          : null}
      </Alert>
    </section>
  )
}
