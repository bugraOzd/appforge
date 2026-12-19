import { Button, Spinner } from '@blueprintjs/core'
import { useState } from 'react'
import type { Dataset, DatasetSource, ParseOptions } from '../../schema/index.ts'
import { useEditorDispatch, useEditorSelector } from '../hooks.ts'
import { datasetRemoved, datasetRenamed, datasetSourceChanged } from '../store.ts'
import { AddDatasetDialog } from './AddDatasetDialog.tsx'
import { datasetNameProblem, datasetUsers } from './datasetRefs.ts'
import { DraftInput } from './DraftInput.tsx'
import { ParseOptionsForm } from './ParseOptionsForm.tsx'
import { LOCAL_GRAPHQL_URL } from './sourceDefaults.ts'
import { cleanOptions } from './sourceDraft.ts'
import { FileSourceFields, JsonSourceFields, RemoteSourceFields } from './SourceFields.tsx'
import { useDatasetStatus, type DatasetStatus } from './useDatasetStatus.ts'

/** The app's datasets: where each one's rows come from, and adding, renaming and removing them. */
export function DatasetsPanel() {
  const datasets = useEditorSelector((state) => state.document.datasets)
  const [adding, setAdding] = useState(false)
  return (
    <section className="af-panel af-datasets" aria-label="Datasets">
      <h2>Datasets</h2>
      {datasets.map((dataset) => (
        <DatasetEditor key={dataset.id} dataset={dataset} />
      ))}
      <Button
        className="af-add-dataset-button"
        icon="add"
        size="small"
        variant="minimal"
        text="Add dataset"
        onClick={() => setAdding(true)}
      />
      <AddDatasetDialog isOpen={adding} onClose={() => setAdding(false)} />
    </section>
  )
}

/** "a", "a and b", "a, b and c" */
function listOf(items: readonly string[]): string {
  return items.length <= 1
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`
}

function DatasetEditor({ dataset }: { dataset: Dataset }) {
  const dispatch = useEditorDispatch()
  const document = useEditorSelector((state) => state.document)
  const { status, retry } = useDatasetStatus(dataset.source)
  const [removeProblem, setRemoveProblem] = useState<string | null>(null)
  const { id, source } = dataset

  const change = (next: DatasetSource) => dispatch(datasetSourceChanged({ id, source: next }))
  const remove = () => {
    const users = datasetUsers(document, id)
    if (users.length === 0) {
      dispatch(datasetRemoved(id))
      return
    }
    const subject = users.length === 1 ? 'widget' : 'widgets'
    setRemoveProblem(
      `The ${subject} ${listOf(users)} ${users.length === 1 ? 'reads' : 'read'} this dataset. Point ${users.length === 1 ? 'it' : 'them'} at another dataset or delete ${users.length === 1 ? 'it' : 'them'} first.`,
    )
  }
  const changeOptions = (options: ParseOptions) => {
    if (source.type !== 'csv' && source.type !== 'file') return
    const cleaned = cleanOptions(options)
    const next = { ...source, options: cleaned }
    // No options at all is the plain default: leave the field out rather than empty.
    if (cleaned === undefined) delete next.options
    change(next)
  }

  return (
    <fieldset className="af-dataset">
      <legend className="af-visually-hidden">{id}</legend>
      <div className="af-dataset-header">
        <DraftInput
          label="Name"
          value={id}
          problemOf={(draft) => datasetNameProblem(document, draft, id)}
          onCommit={(to) => dispatch(datasetRenamed({ from: id, to }))}
        />
        <Button
          size="small"
          variant="minimal"
          icon="trash"
          aria-label={`Remove dataset ${id}`}
          onClick={remove}
        />
      </div>
      {removeProblem ? (
        <p className="af-dataset-error" role="alert">
          {removeProblem}
        </p>
      ) : null}

      {source.type === 'csv' || source.type === 'graphql' ? (
        <RemoteSourceFields name={id} source={source} onChange={change} />
      ) : null}
      {source.type === 'json' ? <JsonSourceFields source={source} onChange={change} /> : null}
      {source.type === 'file' ? (
        <FileSourceFields
          source={source}
          missing={status.state === 'failed' && status.missingFile}
          onChange={change}
        />
      ) : null}

      {source.type === 'csv' || source.type === 'file' ? (
        <details className="af-dataset-options">
          <summary>Reading settings</summary>
          <ParseOptionsForm options={source.options ?? {}} onChange={changeOptions} />
        </details>
      ) : null}
      <DatasetStatusLine source={source} status={status} retry={retry} />
    </fieldset>
  )
}

function DatasetStatusLine({
  source,
  status,
  retry,
}: {
  source: DatasetSource
  status: DatasetStatus
  retry: () => void
}) {
  return (
    <div className="af-dataset-status" role="status">
      {status.state === 'loading' ? (
        <>
          <Spinner size={12} /> Loading…
        </>
      ) : null}
      {status.state === 'loaded'
        ? `${status.rows.toLocaleString('en-US')} rows, ${status.columns} columns`
        : null}
      {status.state === 'failed' ? (
        <>
          <span className="af-dataset-error">
            {status.message}
            {source.type === 'graphql' && source.url === LOCAL_GRAPHQL_URL
              ? ' Is the local server running? Start it with npm run server.'
              : null}
          </span>
          {status.missingFile ? null : (
            <Button
              size="small"
              variant="minimal"
              icon="refresh"
              text="Try again"
              onClick={retry}
            />
          )}
        </>
      ) : null}
    </div>
  )
}
